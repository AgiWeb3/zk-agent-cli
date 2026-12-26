// Local journal used by protected native/token workflow submissions.
// Local cooperating processes only. No automatic lock recovery or legacy import.
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import { AgentError } from './errors.js';
import { syncLocalDirectory } from './local-file-persistence.js';
import { loadEncryptedStorageRecord, loadWorkflowCheckpoint, storageDir, writeEncryptedStorageRecordDurably } from './storage.js';
import { assertWorkflowExecutionInput } from './workflow-validation.js';
import type { SendNativeWorkflowGoalInput, SendTokenWorkflowGoalInput } from './workflow-run.js';

import type { WorkflowExecutionRequest, SignedHashWorkflowExecutionStore, WorkflowSignedHashSubmissionContext, WorkflowPaymentExecutionBinding } from './workflow-execution.js';

const collection = 'workflow-executions';
const requestsCollection = 'workflow-execution-requests';
const states = new Set(['prepared', 'submitting', 'submitted', 'unknown']);
const txHashPattern = /^0x[a-fA-F0-9]{64}$/;

export interface LocalWorkflowPaymentAction {
  requestId: string;
  phase: 'goal';
  walletName: string;
  walletAddress: string;
  chainId: number;
  /** Public approval fingerprint, or explicit unsigned-evaluation sentinel; never authorization by itself. */
  approvalReference: string;
  goal: SendNativeWorkflowGoalInput | SendTokenWorkflowGoalInput;
  /** Required in v2/v3; never backfilled into v1. */
  execution?: WorkflowPaymentExecutionBinding;
  /** Offline bytes binding, NOT approval, a signed tx hash or submission evidence. */
  unsignedEvaluation?: {
    kind: 'evm-eip1559-unsigned-v1';
    unsignedTransactionHash: string;
  };
}

export interface LocalWorkflowExecutionRecord {
  format: 'zk-agent-local-workflow-execution';
  version: 1 | 2 | 3;
  action: LocalWorkflowPaymentAction;
  state: 'prepared' | 'submitting' | 'submitted' | 'unknown';
  createdAt: string;
  updatedAt: string;
  txHash?: string;
}

function refuse(code: string, message: string, requestId?: string): never {
  throw new AgentError(code, message, { requestId });
}

function recordKey(requestId: string): string {
  if (typeof requestId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(requestId)) {
    refuse('WORKFLOW_EXECUTION_ID_INVALID', 'Execution request ID must be a bounded local identifier.');
  }
  return `${requestId}.goal`;
}

function executionSnapshot(input: WorkflowPaymentExecutionBinding): WorkflowPaymentExecutionBinding {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      !['eoa', 'smart-account', 'session-key'].includes(input.accountKind) ||
      (input.profile !== null && (typeof input.profile !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(input.profile))) ||
      typeof input.executionAddress !== 'string' || !/^0x[a-fA-F0-9]{40}$/.test(input.executionAddress) ||
      typeof input.encoding !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$/.test(input.encoding) ||
      (input.accountKind === 'eoa' && input.profile !== null) ||
      (input.encoding === 'eoa-direct-v1' && input.accountKind !== 'eoa') ||
      (['eravm-native-direct-v1', 'eravm-native-self-call-v1'].includes(input.encoding) && input.accountKind !== 'smart-account')) {
    refuse('WORKFLOW_EXECUTION_BINDING_INVALID', 'A well-formed explicit execution binding is required; no fields are inferred.');
  }
  return { accountKind: input.accountKind, profile: input.profile,
    executionAddress: input.executionAddress, encoding: input.encoding };
}

/** Select public action fields; never persist arbitrary wallet/session objects. */
function actionSnapshot(action: LocalWorkflowPaymentAction): LocalWorkflowPaymentAction {
  recordKey(action?.requestId);
  if (action.phase !== 'goal' || typeof action.walletName !== 'string' || !action.walletName.trim() ||
      typeof action.walletAddress !== 'string' || !/^0x[a-fA-F0-9]{40}$/.test(action.walletAddress) ||
      !Number.isSafeInteger(action.chainId) || action.chainId <= 0 ||
      typeof action.approvalReference !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/.test(action.approvalReference) ||
      !['send-native', 'send-token'].includes(action.goal?.intent)) {
    refuse('WORKFLOW_EXECUTION_ACTION_INVALID', 'A payment action and explicit approval reference are required.', action.requestId);
  }
  assertWorkflowExecutionInput({ intent: action.goal.intent, goal: action.goal });
  const source = action.goal;
  if ((source.paymaster !== undefined && (source.paymaster === null || typeof source.paymaster !== 'object' || Array.isArray(source.paymaster))) ||
      (source.intent === 'send-token' && source.symbol !== undefined && typeof source.symbol !== 'string')) {
    refuse('WORKFLOW_EXECUTION_ACTION_INVALID', 'Invalid payment metadata.', action.requestId);
  }
  // Whitelist fee-selection fields too; never serialize a whole supplied object.
  const paymaster = source.paymaster === undefined ? undefined : {
    mode: source.paymaster.mode, address: source.paymaster.address, token: source.paymaster.token
  };
  if (paymaster && (
    (paymaster.mode !== undefined && !['none', 'sponsored', 'approval-based'].includes(paymaster.mode)) ||
    [paymaster.address, paymaster.token].some((value) => value !== undefined &&
      (typeof value !== 'string' || !/^0x[a-fA-F0-9]{40}$/.test(value)))
  )) refuse('WORKFLOW_EXECUTION_ACTION_INVALID', 'Invalid payment fee selection.', action.requestId);
  const goal = source.intent === 'send-native'
    ? { intent: source.intent, to: source.to, amount: source.amount, paymaster }
    : { intent: source.intent, to: source.to, amount: source.amount, tokenAddress: source.tokenAddress,
      decimals: source.decimals, symbol: source.symbol, paymaster };
  const execution = action.execution === undefined ? undefined : executionSnapshot(action.execution);
  const evaluation = action.unsignedEvaluation;
  if (evaluation !== undefined && (!evaluation || typeof evaluation !== 'object' || Array.isArray(evaluation) ||
      Object.keys(evaluation).some((key) => !['kind', 'unsignedTransactionHash'].includes(key)) ||
      evaluation.kind !== 'evm-eip1559-unsigned-v1' ||
      typeof evaluation.unsignedTransactionHash !== 'string' || !/^0x[a-f0-9]{64}$/.test(evaluation.unsignedTransactionHash) ||
      action.approvalReference !== 'unsigned-evaluation:not-authorization' ||
      execution?.accountKind !== 'eoa' || execution.profile !== null ||
      execution.encoding !== 'evm-eip1559-direct-v1' ||
      execution.executionAddress.toLowerCase() !== action.walletAddress.toLowerCase() ||
      (paymaster !== undefined && (paymaster.mode !== 'none' || paymaster.address !== undefined || paymaster.token !== undefined)))) {
    refuse('WORKFLOW_EXECUTION_ACTION_INVALID', 'Invalid unsigned evaluation binding; it is not payment authorization.', action.requestId);
  }
  // Match persisted JSON representation; exact strings are intentionally bound.
  return JSON.parse(JSON.stringify({ requestId: action.requestId, phase: action.phase,
    walletName: action.walletName, walletAddress: action.walletAddress, chainId: action.chainId,
    approvalReference: action.approvalReference, goal,
    ...(execution === undefined ? {} : { execution }),
    ...(evaluation === undefined ? {} : { unsignedEvaluation: {
      kind: evaluation.kind, unsignedTransactionHash: evaluation.unsignedTransactionHash
    } }) })) as LocalWorkflowPaymentAction;
}

function executionDirectory(): string {
  const root = storageDir();
  const directory = path.join(root, collection);
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  syncLocalDirectory(path.dirname(root));
  syncLocalDirectory(root);
  return directory;
}

async function withRequestLock<T>(requestId: string, run: () => Promise<T>): Promise<T> {
  const key = recordKey(requestId);
  const directory = executionDirectory();
  const lockPath = path.join(directory, `${key}.lock`);
  const owner = JSON.stringify({ version: 1, owner: randomUUID() });
  let fd: number;
  try {
    fd = fs.openSync(lockPath, 'wx', 0o600);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      refuse('WORKFLOW_EXECUTION_LOCKED', 'Request is locked. Do not clear stale locks or create a new request to retry an uncertain payment.', requestId);
    }
    refuse('WORKFLOW_EXECUTION_STORAGE_FAILED', 'Unable to acquire local execution storage.', requestId);
  }
  // If creation/flush fails, deliberately leave the lock for explicit inspection.
  try {
    fs.writeFileSync(fd, owner);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  syncLocalDirectory(directory);
  try {
    return await run();
  } finally {
    if (fs.readFileSync(lockPath, 'utf8') !== owner) {
      refuse('WORKFLOW_EXECUTION_LOCK_CHANGED', 'Execution lock ownership changed; refusing to remove it.', requestId);
    }
    fs.unlinkSync(lockPath);
    syncLocalDirectory(directory);
  }
}

export async function loadLocalWorkflowExecution(requestId: string): Promise<LocalWorkflowExecutionRecord | null> {
  const key = recordKey(requestId);
  try {
    const record = await loadEncryptedStorageRecord<LocalWorkflowExecutionRecord>(collection, key);
    if (!record) return null;
    if (record.format !== 'zk-agent-local-workflow-execution' || ![1, 2, 3].includes(record.version) ||
        (record.version >= 2) !== (record.action?.execution !== undefined) ||
        !states.has(record.state) || record.action?.requestId !== requestId ||
        (record.action?.unsignedEvaluation !== undefined && (record.txHash !== undefined || record.state === 'submitted')) ||
        !isDeepStrictEqual(record.action, actionSnapshot(record.action)) ||
        !Number.isFinite(Date.parse(record.createdAt)) || !Number.isFinite(Date.parse(record.updatedAt)) ||
        (record.txHash !== undefined && !txHashPattern.test(record.txHash)) ||
        (record.state === 'submitted' && !record.txHash) ||
        ((record.state === 'prepared' || (record.state === 'submitting' && record.version !== 3)) && record.txHash !== undefined)) {
      throw new Error('Invalid local execution record');
    }
    const request = await loadRequest(requestId);
    if (request && request.version !== record.version) throw new Error('Mixed execution revisions');
    if (record.version === 3) {
      assertSignedHashAction(record.action);
      if (!request) throw new Error('Missing v3 request');
      boundRequestAction(request.request, record.action);
    }
    return record;
  } catch {
    refuse('WORKFLOW_EXECUTION_CORRUPT', 'Execution record is unreadable or invalid; never replace it to retry.', requestId);
  }
}

function assertSameAction(record: LocalWorkflowExecutionRecord, action: LocalWorkflowPaymentAction): void {
  if (!isDeepStrictEqual(record.action, action)) {
    refuse('WORKFLOW_EXECUTION_ACTION_MISMATCH', 'Request action or approval changed; existing execution evidence is immutable.', action.requestId);
  }
}

async function prepareUnlocked(action: LocalWorkflowPaymentAction, signedHash = false): Promise<LocalWorkflowExecutionRecord> {
  const existing = await loadLocalWorkflowExecution(action.requestId);
  const version = signedHash ? 3 : action.execution === undefined ? 1 : 2;
  const request = await loadRequest(action.requestId);
  if (request && request.version !== version) refuse('WORKFLOW_EXECUTION_BINDING_REQUIRED',
    'The action/submission protocol must match the original request; no revision upgrade, downgrade or migration is allowed.', action.requestId);
  if (existing) { assertSameAction(existing, action); return existing; }
  const now = new Date().toISOString();
  const record: LocalWorkflowExecutionRecord = {
    format: 'zk-agent-local-workflow-execution', version, action,
    state: 'prepared', createdAt: now, updatedAt: now
  };
  if (!await writeEncryptedStorageRecordDurably(collection, recordKey(action.requestId), record, true)) {
    refuse('WORKFLOW_EXECUTION_STORAGE_FAILED', 'Execution record already exists; refusing to replace it.', action.requestId);
  }
  return record;
}

/** Low-level foundation primitive; does not establish new-request provenance. */
export async function prepareLocalWorkflowExecution(input: LocalWorkflowPaymentAction): Promise<LocalWorkflowExecutionRecord> {
  const action = actionSnapshot(input);
  return withRequestLock(action.requestId, () => prepareUnlocked(action));
}

function assertSubmittableAction(action: LocalWorkflowPaymentAction): void {
  if (action.unsignedEvaluation !== undefined) refuse('WORKFLOW_UNSIGNED_EVALUATION_ONLY',
    'Unsigned evaluation records cannot be signed or submitted. Preserve the original journal; this identity is not payment authorization.', action.requestId);
}

function assertSignedHashAction(action: LocalWorkflowPaymentAction): void {
  assertSubmittableAction(action);
  const binding = action.execution;
  const fees = action.goal.paymaster;
  if (binding?.accountKind !== 'eoa' || binding.profile !== null ||
      binding.encoding !== 'evm-eip1559-direct-v1' ||
      binding.executionAddress.toLowerCase() !== action.walletAddress.toLowerCase() ||
      !/^approval-v1:[a-f0-9]{64}$/.test(action.approvalReference) ||
      (fees !== undefined && (fees.mode !== 'none' || fees.address !== undefined || fees.token !== undefined))) {
    refuse('WORKFLOW_SIGNED_HASH_ACTION_UNSUPPORTED',
      'The v3 signed-hash protocol requires an explicit direct EVM EOA payment binding with native fees.', action.requestId);
  }
}

async function submitUnlocked<T extends { txHash?: string }>(
  action: LocalWorkflowPaymentAction,
  submit: (context: WorkflowSignedHashSubmissionContext) => Promise<T>,
  signedHash = false
): Promise<T> {
  assertSubmittableAction(action);
  const record = await loadLocalWorkflowExecution(action.requestId);
  if (!record) refuse('WORKFLOW_EXECUTION_NOT_PREPARED', 'No execution provenance exists. Legacy absence is not proof of no earlier submission.', action.requestId);
  assertSameAction(record, action);
  if ((record.version === 3) !== signedHash) refuse('WORKFLOW_SIGNED_HASH_PROTOCOL_REQUIRED',
    'The submission protocol must match the original journal revision. No upgrade or downgrade is allowed.', action.requestId);
  if (record.state !== 'prepared') {
    throw new AgentError(record.state === 'submitted' ? 'WORKFLOW_GOAL_ALREADY_SUBMITTED' : 'WORKFLOW_EXECUTION_UNCERTAIN',
      'This request may already have been submitted. Reconcile the original action; do not resend.',
      { requestId: action.requestId, state: record.state, txHash: record.txHash });
  }
  const submitting: LocalWorkflowExecutionRecord = { ...record, state: 'submitting', updatedAt: new Date().toISOString() };
  // Deliberately OUTSIDE the submit try: no provider call after any write/flush failure.
  await writeEncryptedStorageRecordDurably(collection, recordKey(action.requestId), submitting);
  let txHash: string | undefined;
  let active = true;
  let hashFailed = false;
  let hashWrite: Promise<void> | undefined;
  const context: WorkflowSignedHashSubmissionContext = Object.freeze({ persistSignedTransactionHash(hash: string) {
    if (!active || !signedHash || typeof hash !== 'string' || !txHashPattern.test(hash) ||
        (txHash !== undefined && hash.toLowerCase() !== txHash)) {
      hashFailed = true;
      const rejected = Promise.reject(new AgentError('WORKFLOW_SIGNED_HASH_INVALID',
        'A single immutable local signed hash may be persisted only inside its active v3 callback.'));
      void rejected.catch(() => {});
      return rejected;
    }
    // Bind before awaiting: concurrent/conflicting calls cannot replace the first hash.
    if (hashWrite) return hashWrite;
    txHash = hash.toLowerCase();
    hashWrite = writeEncryptedStorageRecordDurably(collection, recordKey(action.requestId), {
      ...submitting, txHash, updatedAt: new Date().toISOString()
    }).then(() => {}, () => {
      throw new AgentError('WORKFLOW_SIGNED_HASH_PERSISTENCE_FAILED',
        'Unable to durably persist the original signed hash. Do not broadcast or retry this payment.');
    });
    void hashWrite.catch(() => { hashFailed = true; });
    return hashWrite;
  } });
  try {
    const result = await submit(context);
    active = false;
    // Drain even an unawaited commit before any terminal write; no late submitting overwrite.
    if (hashWrite) await hashWrite;
    if (typeof result?.txHash !== 'string' || !txHashPattern.test(result.txHash) ||
        (signedHash && (!hashWrite || hashFailed || result.txHash.toLowerCase() !== txHash))) {
      throw new Error('Submission returned no consistently persisted signed hash');
    }
    if (!signedHash) txHash = result.txHash;
    await writeEncryptedStorageRecordDurably(collection, recordKey(action.requestId), {
      ...submitting, state: 'submitted', txHash, updatedAt: new Date().toISOString()
    });
    return result;
  } catch {
    active = false;
    if (hashWrite) try { await hashWrite; } catch { /* Retain the first local hash, never a conflicting ack. */ }
    try {
      await writeEncryptedStorageRecordDurably(collection, recordKey(action.requestId), {
        ...submitting, state: 'unknown', txHash, updatedAt: new Date().toISOString()
      });
    } catch { /* The flushed submitting record (and any flushed hash) remain the replay barrier. */ }
    throw new AgentError('WORKFLOW_EXECUTION_UNCERTAIN',
      'Submission or result persistence is uncertain; reconcile the original request, never retry automatically.',
      { requestId: action.requestId, txHash });
  } finally { active = false; }
}

export async function executeLocalWorkflowSubmission<T extends { txHash: string }>(
  input: LocalWorkflowPaymentAction, submit: () => Promise<T>
): Promise<T> {
  const action = actionSnapshot(input);
  return withRequestLock(action.requestId, () => submitUnlocked(action, () => submit()));
}

function requestSnapshot(input: WorkflowExecutionRequest): WorkflowExecutionRequest {
  // Reuse public-action validation only; this placeholder is NOT an approval.
  const { phase, approvalReference, execution, unsignedEvaluation, ...request } = actionSnapshot({
    ...input, unsignedEvaluation: undefined, phase: 'goal', approvalReference: 'unbound-request'
  });
  return request;
}

interface StoredExecutionRequest {
  format: 'zk-agent-workflow-execution-request';
  version: 1 | 2 | 3;
  request: WorkflowExecutionRequest;
}

async function loadRequest(requestId: string): Promise<StoredExecutionRequest | null> {
  const key = recordKey(requestId);
  try {
    const saved = await loadEncryptedStorageRecord<StoredExecutionRequest>(requestsCollection, key);
    if (!saved) return null;
    if (saved.format !== 'zk-agent-workflow-execution-request' || ![1, 2, 3].includes(saved.version) ||
        saved.request?.requestId !== requestId ||
        !isDeepStrictEqual(saved.request, requestSnapshot(saved.request))) throw new Error('Invalid provenance');
    return saved;
  } catch {
    refuse('WORKFLOW_EXECUTION_CORRUPT', 'New-request provenance is unreadable or invalid; never recreate it to retry.', requestId);
  }
}

async function assertRequest(input: WorkflowExecutionRequest): Promise<void> {
  const request = requestSnapshot(input);
  const saved = await loadRequest(request.requestId);
  if (!saved) refuse('WORKFLOW_EXECUTION_PROVENANCE_REQUIRED',
    'No trusted new-request provenance exists. Legacy checkpoints remain inspectable but cannot broadcast; do not recreate or rename an uncertain payment to retry.', request.requestId);
  if (!isDeepStrictEqual(saved.request, request)) refuse('WORKFLOW_EXECUTION_ACTION_MISMATCH',
    'Original request, wallet or network changed; provenance is immutable.', request.requestId);
}

/** @internal Shared request/action match for preparation, execution and read-only evidence. */
export function boundRequestAction(input: WorkflowExecutionRequest, boundAction: LocalWorkflowPaymentAction) {
  // Capture before the first await: callers cannot bind a moving object.
  const request = requestSnapshot(input);
  const action = actionSnapshot(boundAction);
  const { paymaster: requestedFees, ...requestedGoal } = request.goal;
  const { paymaster: boundFees, ...boundGoal } = action.goal;
  if (!isDeepStrictEqual(requestedGoal, boundGoal) ||
      !isDeepStrictEqual(request, requestSnapshot({ ...action, goal: request.goal })) ||
      Object.entries(requestedFees ?? {}).some(([key, value]) => value !== undefined &&
        value !== boundFees?.[key as keyof typeof boundFees])) {
    refuse('WORKFLOW_EXECUTION_ACTION_MISMATCH', 'Bound action differs from the original request.', request.requestId);
  }
  return { request, action };
}

/** Internal local-only preparation: existing reservation/lock/store, never a submit callback. */
export async function prepareLocalUnsignedWorkflowEvaluation(
  input: WorkflowExecutionRequest, boundAction: LocalWorkflowPaymentAction
): Promise<LocalWorkflowExecutionRecord> {
  const { request, action } = boundRequestAction(input, boundAction);
  if (action.unsignedEvaluation === undefined) refuse('WORKFLOW_UNSIGNED_EVALUATION_REQUIRED',
    'This preparation entrypoint requires an explicit unsigned evaluation marker.', request.requestId);
  return withRequestLock(request.requestId, async () => {
    await assertRequest(request);
    const record = await prepareUnlocked(action);
    if (record.state !== 'prepared') refuse('WORKFLOW_EXECUTION_UNCERTAIN',
      'Existing execution is not an unsigned preparation. Preserve its evidence; never retry or reset it.', request.requestId);
    return record;
  });
}

async function reserveRequest(input: WorkflowExecutionRequest, version: 2 | 3): Promise<void> {
  const request = requestSnapshot(input);
  await withRequestLock(request.requestId, async () => {
    if (await loadWorkflowCheckpoint(request.requestId) || await loadLocalWorkflowExecution(request.requestId)) {
      refuse('WORKFLOW_EXECUTION_REQUEST_EXISTS', 'Cannot import or replace an existing request. Inspect its original evidence.', request.requestId);
    }
    if (!await writeEncryptedStorageRecordDurably(requestsCollection, recordKey(request.requestId), {
      format: 'zk-agent-workflow-execution-request', version, request
    }, true)) refuse('WORKFLOW_EXECUTION_REQUEST_EXISTS', 'Execution identity is already reserved; never reuse it.', request.requestId);
  });
}

export function createLocalExecutionStore(): SignedHashWorkflowExecutionStore {
  return {
    requestSchemaVersion: 2,
    signedHashSubmissionVersion: 1,
    createRequest: (input) => reserveRequest(input, 2),
    createSignedHashRequest: (input) => reserveRequest(input, 3),
    assertRequest,
    async inspect(requestId) {
      const key = recordKey(requestId);
      const request = await loadRequest(requestId);
      const record = await loadLocalWorkflowExecution(requestId);
      if (!request && !record) return null;
      return { schemaVersion: request?.version ?? record!.version,
        provenance: request ? 'new-request' : 'absent', state: record?.state ?? 'reserved',
        request: request?.request, action: record?.action, txHash: record?.txHash,
        locked: fs.existsSync(path.join(storageDir(false), collection, `${key}.lock`)) };
    },
    async executeWithSignedHash(input, boundAction, submit) {
      const { request, action } = boundRequestAction(input, boundAction);
      assertSignedHashAction(action);
      return withRequestLock(request.requestId, async () => {
        await assertRequest(request);
        await prepareUnlocked(action, true);
        return submitUnlocked(action, submit, true);
      });
    },
    async execute(input, boundAction, submit) {
      const { request, action } = boundRequestAction(input, boundAction);
      assertSubmittableAction(action);
      return withRequestLock(request.requestId, async () => {
        await assertRequest(request);
        await prepareUnlocked(action);
        return submitUnlocked(action, () => submit());
      });
    }
  };
}
