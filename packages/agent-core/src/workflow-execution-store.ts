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

import type { WorkflowExecutionRequest, WorkflowExecutionStore, WorkflowPaymentExecutionBinding } from './workflow-execution.js';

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
  /** Bound public approval-material fingerprint; not authorization by itself. */
  approvalReference: string;
  goal: SendNativeWorkflowGoalInput | SendTokenWorkflowGoalInput;
  /** Required only in v2; never backfilled into v1. */
  execution?: WorkflowPaymentExecutionBinding;
}

export interface LocalWorkflowExecutionRecord {
  format: 'zk-agent-local-workflow-execution';
  version: 1 | 2;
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
  // Match persisted JSON representation; exact strings are intentionally bound.
  return JSON.parse(JSON.stringify({ requestId: action.requestId, phase: action.phase,
    walletName: action.walletName, walletAddress: action.walletAddress, chainId: action.chainId,
    approvalReference: action.approvalReference, goal,
    ...(action.execution === undefined ? {} : { execution: executionSnapshot(action.execution) }) })) as LocalWorkflowPaymentAction;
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
    if (record.format !== 'zk-agent-local-workflow-execution' || ![1, 2].includes(record.version) ||
        (record.version === 2) !== (record.action?.execution !== undefined) ||
        !states.has(record.state) || record.action?.requestId !== requestId ||
        !isDeepStrictEqual(record.action, actionSnapshot(record.action)) ||
        !Number.isFinite(Date.parse(record.createdAt)) || !Number.isFinite(Date.parse(record.updatedAt)) ||
        (record.txHash !== undefined && !txHashPattern.test(record.txHash)) ||
        (record.state === 'submitted' && !record.txHash) ||
        (['prepared', 'submitting'].includes(record.state) && record.txHash !== undefined)) {
      throw new Error('Invalid local execution record');
    }
    const request = await loadRequest(requestId);
    if (request && request.version !== record.version) throw new Error('Mixed execution revisions');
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

async function prepareUnlocked(action: LocalWorkflowPaymentAction): Promise<LocalWorkflowExecutionRecord> {
  const existing = await loadLocalWorkflowExecution(action.requestId);
  const version = action.execution === undefined ? 1 : 2;
  const request = await loadRequest(action.requestId);
  if (request && request.version !== version) refuse('WORKFLOW_EXECUTION_BINDING_REQUIRED',
    'The action revision must match the original request; no binding downgrade or v1 upgrade is allowed.', action.requestId);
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

async function submitUnlocked<T extends { txHash?: string }>(action: LocalWorkflowPaymentAction, submit: () => Promise<T>): Promise<T> {
  const record = await loadLocalWorkflowExecution(action.requestId);
  if (!record) refuse('WORKFLOW_EXECUTION_NOT_PREPARED', 'No execution provenance exists. Legacy absence is not proof of no earlier submission.', action.requestId);
  assertSameAction(record, action);
  if (record.state !== 'prepared') {
    throw new AgentError(record.state === 'submitted' ? 'WORKFLOW_GOAL_ALREADY_SUBMITTED' : 'WORKFLOW_EXECUTION_UNCERTAIN',
      'This request may already have been submitted. Reconcile the original action; do not resend.',
      { requestId: action.requestId, state: record.state, txHash: record.txHash });
  }
  const submitting: LocalWorkflowExecutionRecord = { ...record, state: 'submitting', updatedAt: new Date().toISOString() };
  // Deliberately OUTSIDE the submit try: no provider call after any write/flush failure.
  await writeEncryptedStorageRecordDurably(collection, recordKey(action.requestId), submitting);
  let txHash: string | undefined;
  try {
    const result = await submit();
    if (typeof result?.txHash !== 'string' || !txHashPattern.test(result.txHash)) throw new Error('Submission returned no valid transaction hash');
    txHash = result.txHash;
    await writeEncryptedStorageRecordDurably(collection, recordKey(action.requestId), {
      ...submitting, state: 'submitted', txHash, updatedAt: new Date().toISOString()
    });
    return result;
  } catch {
    try {
      await writeEncryptedStorageRecordDurably(collection, recordKey(action.requestId), {
        ...submitting, state: 'unknown', txHash, updatedAt: new Date().toISOString()
      });
    } catch { /* The flushed submitting record is already an irreversible replay barrier. */ }
    throw new AgentError('WORKFLOW_EXECUTION_UNCERTAIN',
      'Submission or result persistence is uncertain; reconcile the original request, never retry automatically.',
      { requestId: action.requestId, txHash });
  }
}

export async function executeLocalWorkflowSubmission<T extends { txHash: string }>(
  input: LocalWorkflowPaymentAction, submit: () => Promise<T>
): Promise<T> {
  const action = actionSnapshot(input);
  return withRequestLock(action.requestId, () => submitUnlocked(action, submit));
}

function requestSnapshot(input: WorkflowExecutionRequest): WorkflowExecutionRequest {
  // Reuse public-action validation only; this placeholder is NOT an approval.
  const { phase, approvalReference, execution, ...request } = actionSnapshot({ ...input, phase: 'goal', approvalReference: 'unbound-request' });
  return request;
}

interface StoredExecutionRequest {
  format: 'zk-agent-workflow-execution-request';
  version: 1 | 2;
  request: WorkflowExecutionRequest;
}

async function loadRequest(requestId: string): Promise<StoredExecutionRequest | null> {
  const key = recordKey(requestId);
  try {
    const saved = await loadEncryptedStorageRecord<StoredExecutionRequest>(requestsCollection, key);
    if (!saved) return null;
    if (saved.format !== 'zk-agent-workflow-execution-request' || ![1, 2].includes(saved.version) ||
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

export function createLocalExecutionStore(): WorkflowExecutionStore {
  return {
    requestSchemaVersion: 2,
    async createRequest(input) {
      const request = requestSnapshot(input);
      await withRequestLock(request.requestId, async () => {
        if (await loadWorkflowCheckpoint(request.requestId) || await loadLocalWorkflowExecution(request.requestId)) {
          refuse('WORKFLOW_EXECUTION_REQUEST_EXISTS', 'Cannot import or replace an existing request. Inspect its original evidence.', request.requestId);
        }
        if (!await writeEncryptedStorageRecordDurably(requestsCollection, recordKey(request.requestId), {
          format: 'zk-agent-workflow-execution-request', version: 2, request
        }, true)) refuse('WORKFLOW_EXECUTION_REQUEST_EXISTS', 'Execution identity is already reserved; never reuse it.', request.requestId);
      });
    },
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
    async execute(input, boundAction, submit) {
      // Capture before the first await: adapters must not bind a moving object.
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
      return withRequestLock(request.requestId, async () => {
        await assertRequest(request);
        await prepareUnlocked(action);
        return submitUnlocked(action, submit);
      });
    }
  };
}
