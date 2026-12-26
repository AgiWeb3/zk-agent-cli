import { createHash } from 'node:crypto';

import { AgentError } from './errors.js';
import type { WalletSessionRecord } from './providers.js';
import { createLocalExecutionStore, type LocalWorkflowPaymentAction, type LocalWorkflowExecutionRecord } from './workflow-execution-store.js';
import type { SendNativeWorkflowGoalInput, SendTokenWorkflowGoalInput, WorkflowGoalInput } from './workflow-run.js';
import { resolveEffectivePaymasterSelection } from './wallet-next.js';

export type WorkflowPaymentGoal = SendNativeWorkflowGoalInput | SendTokenWorkflowGoalInput;

/** Public execution declarations, NOT deployed-profile or authorization verification. */
export interface WorkflowPaymentExecutionBinding {
  accountKind: WalletSessionRecord['accountKind'];
  profile: string | null;
  executionAddress: string;
  /** Unknown/custom encodings remain uninterpreted; never infer from a receipt. */
  encoding: string;
}

/** Immutable new-request provenance; approval/fees are bound after wallet approval/sync. */
export interface WorkflowExecutionRequest {
  requestId: string;
  walletName: string;
  walletAddress: string;
  chainId: number;
  goal: WorkflowPaymentGoal;
}

export interface WorkflowExecutionInspection {
  /** Absent only for pre-v2 custom adapters continuing existing v1 requests. */
  schemaVersion?: 1 | 2 | 3;
  provenance: 'new-request' | 'absent';
  state: 'reserved' | LocalWorkflowExecutionRecord['state'];
  request?: WorkflowExecutionRequest;
  action?: LocalWorkflowPaymentAction;
  txHash?: string;
  locked: boolean;
}

/** Valid only during the locked v3 submission callback. Await before broadcasting.
 * Supply only the locally validated signed hash, never raw signed bytes or an RPC guess.
 */
export interface WorkflowSignedHashSubmissionContext {
  persistSignedTransactionHash(txHash: string): Promise<void>;
}

/**
 * Adapter contract, not a feature flag. Implementations must provide durable,
 * cross-process exclusion and an irreversible write-before-submit barrier.
 * createRequest must exclusively allocate an UNUSED identity, never import legacy.
 * execute must reload under exclusion and bind the complete action before submit.
 * Throw/timeout/invalid hash/persistence error must never make the identity retryable.
 */
export interface WorkflowExecutionStore {
  /** Opt-in contract: new allocations are v2 and inspect reports their revision. */
  readonly requestSchemaVersion?: 2;
  /** Independent opt-in protocol: durable local signed hash before broadcast. */
  readonly signedHashSubmissionVersion?: 1;
  createSignedHashRequest?(request: WorkflowExecutionRequest): Promise<void>;
  executeWithSignedHash?<T extends { txHash?: string }>(
    request: WorkflowExecutionRequest,
    action: LocalWorkflowPaymentAction,
    submit: (context: WorkflowSignedHashSubmissionContext) => Promise<T>
  ): Promise<T>;
  createRequest(request: WorkflowExecutionRequest): Promise<void>;
  assertRequest(request: WorkflowExecutionRequest): Promise<void>;
  inspect(requestId: string): Promise<WorkflowExecutionInspection | null>;
  execute<T extends { txHash?: string }>(
    request: WorkflowExecutionRequest,
    action: LocalWorkflowPaymentAction,
    submit: () => Promise<T>
  ): Promise<T>;
}

export type SignedHashWorkflowExecutionStore = WorkflowExecutionStore & Required<Pick<
  WorkflowExecutionStore, 'signedHashSubmissionVersion' | 'createSignedHashRequest' | 'executeWithSignedHash'
>>;

/** A capability declaration alone is insufficient; every protocol method is required. */
export function requireSignedHashWorkflowExecutionStore(store?: WorkflowExecutionStore): SignedHashWorkflowExecutionStore {
  const adapter = requireWorkflowExecutionStore(store, true);
  if (adapter.signedHashSubmissionVersion !== 1 || typeof adapter.createSignedHashRequest !== 'function' ||
      typeof adapter.executeWithSignedHash !== 'function') {
    throw new AgentError('WORKFLOW_EXECUTION_ADAPTER_INCOMPATIBLE',
      'This payment requires the negotiated v3 signed-hash submission protocol. No downgrade, migration or default-store fallback is permitted.');
  }
  return adapter as SignedHashWorkflowExecutionStore;
}

export function isWorkflowPaymentGoal(goal: WorkflowGoalInput): goal is WorkflowPaymentGoal {
  return goal.intent === 'send-native' || goal.intent === 'send-token';
}

export function workflowExecutionRequest(
  requestId: string, wallet: WalletSessionRecord, goal: WorkflowPaymentGoal
): WorkflowExecutionRequest {
  return structuredClone({ requestId, walletName: wallet.walletName,
    walletAddress: wallet.walletAddress, chainId: wallet.chainId, goal });
}

export function requireWorkflowExecutionStore(store?: WorkflowExecutionStore, newRequest = false): WorkflowExecutionStore {
  if (!store || typeof store.createRequest !== 'function' || typeof store.assertRequest !== 'function' ||
      typeof store.execute !== 'function' || typeof store.inspect !== 'function') {
    throw new AgentError('WORKFLOW_EXECUTION_STORE_REQUIRED',
      'Protected native/token broadcast or reconciliation requires an execution-store adapter with durable cross-process exclusion. Preview remains available; no default-storage fallback is used.');
  }
  if (newRequest && store.requestSchemaVersion !== 2) throw new AgentError('WORKFLOW_EXECUTION_ADAPTER_INCOMPATIBLE',
    'New payment requests require a v2 execution-store adapter. Existing v1 requests remain supported; no default-storage fallback or migration is performed.');
  return store;
}

export function workflowExecutionSchemaVersion(
  store: WorkflowExecutionStore, evidence: WorkflowExecutionInspection
): 1 | 2 | 3 {
  const version = evidence.schemaVersion ?? (store.requestSchemaVersion === undefined ? 1 : undefined);
  if ((version !== 1 && version !== 2 && version !== 3) ||
      (version === 2 && store.requestSchemaVersion !== 2) ||
      (version === 3 && store.signedHashSubmissionVersion !== 1)) {
    throw new AgentError('WORKFLOW_EXECUTION_ADAPTER_INCOMPATIBLE',
      'Execution-store schema negotiation failed. Do not downgrade, backfill or switch storage to retry.');
  }
  return version;
}

/** Early refusal before readiness/approval side effects; execute still rechecks under exclusion. */
export async function assertWorkflowBroadcastProvenance(input: {
  broadcast: boolean;
  requestId?: string;
  wallet: WalletSessionRecord;
  goal: WorkflowGoalInput;
}, executionStore?: WorkflowExecutionStore): Promise<void> {
  if (!input.broadcast || !isWorkflowPaymentGoal(input.goal)) return;
  const store = requireWorkflowExecutionStore(executionStore);
  if (!input.requestId) throw new AgentError('WORKFLOW_EXECUTION_REQUEST_REQUIRED',
    'Native/token workflow broadcast requires a persisted new request ID. Create a workflow checkpoint first and reuse its ID for follow-up, not a new payment.');
  await store.assertRequest(workflowExecutionRequest(input.requestId, input.wallet, input.goal));
  const evidence = await store.inspect(input.requestId);
  if (!evidence || evidence.provenance !== 'new-request') throw new AgentError('WORKFLOW_EXECUTION_PROVENANCE_REQUIRED',
    'No trusted new-request evidence is available. Inspect the original request; do not recreate it to retry.');
  const version = workflowExecutionSchemaVersion(store, evidence);
  if (evidence.action?.unsignedEvaluation !== undefined) throw new AgentError('WORKFLOW_UNSIGNED_EVALUATION_ONLY',
    'This identity contains only an unsigned offline evaluation, not payment authorization. It cannot enter the broadcast workflow.');
  if (evidence.locked || ['submitting', 'submitted', 'unknown'].includes(evidence.state)) {
    throw new AgentError(evidence.locked ? 'WORKFLOW_EXECUTION_LOCKED' :
      evidence.state === 'submitted' ? 'WORKFLOW_GOAL_ALREADY_SUBMITTED' : 'WORKFLOW_EXECUTION_UNCERTAIN',
    'The original request is locked or may already have been submitted. Stop automatic execution and reconcile it before any further approval or payment.',
    { requestId: input.requestId, state: evidence.state, txHash: evidence.txHash,
      suggestedAction: 'Inspect the original request and transaction; never clear locks, change roots or create a new identity to retry an uncertain payment.' });
  }
  if (version === 3) throw new AgentError('WORKFLOW_SIGNED_HASH_PROTOCOL_REQUIRED',
    'This v3 request requires an explicit signed-hash submission adapter; the legacy workflow cannot submit it.');
}

/** A fingerprint of public approval material, NOT a signature or authorization check. */
function approvalReference(wallet: WalletSessionRecord): string {
  const payload = wallet.sessionPayload;
  const authority = wallet.localExecutionAuthority;
  const explicitAuthority = authority?.signerAddress && authority.attachedAt &&
    ['approved-payload', 'explicit-local-approval'].includes(authority.source ?? '');
  const identifiedPayload = typeof payload?.sessionPublicKey === 'string' && payload.sessionPublicKey.trim();
  if (!payload?.permissions || typeof payload.permissions !== 'object' || Array.isArray(payload.permissions) ||
      (!identifiedPayload && !explicitAuthority) || typeof payload.walletAddress !== 'string' ||
      payload.chainId !== wallet.chainId || payload.chain !== wallet.chain ||
      payload.walletAddress.toLowerCase() !== wallet.walletAddress.toLowerCase()) {
    throw new AgentError('WORKFLOW_EXECUTION_APPROVAL_REQUIRED',
      'Protected payment requires identifiable approval material matching the current wallet/network. Readiness alone is not approval; inspect or explicitly reapprove the wallet.');
  }
  // Whitelist public approval fields. Never include a private key, arbitrary
  // metadata, or the whole wallet/session object in a journal or fingerprint.
  const account = payload.account;
  const material = {
    chain: wallet.chain, chainId: wallet.chainId, walletAddress: wallet.walletAddress,
    accountKind: wallet.accountKind, ownerAddress: wallet.ownerAddress,
    validatorAddress: wallet.validatorAddress, validationHookAddresses: wallet.validationHookAddresses,
    smartAccountProfileId: wallet.smartAccountProfileId,
    sessionAddress: wallet.sessionAddress, sessionExpiresAt: wallet.sessionExpiresAt,
    sessionScope: wallet.sessionScope, capabilities: wallet.capabilities,
    payload: { sessionPublicKey: payload.sessionPublicKey, sessionAddress: payload.sessionAddress,
      sessionExpiresAt: payload.sessionExpiresAt, permissions: payload.permissions,
      sessionScope: payload.sessionScope, capabilities: payload.capabilities,
      account: account && { kind: account.kind, address: account.address,
        ownerAddress: account.ownerAddress, sessionAddress: account.sessionAddress,
        validatorAddress: account.validatorAddress, signerType: account.signerType } },
    authority: authority && { signerAddress: authority.signerAddress, signerType: authority.signerType,
      source: authority.source, attachedAt: authority.attachedAt }
  };
  const canonical = (value: unknown): unknown => Array.isArray(value) ? value.map(canonical) :
    value && typeof value === 'object' ? Object.fromEntries(Object.entries(value)
      .filter(([, item]) => item !== undefined).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
      .map(([key, item]) => [key, canonical(item)])) : value;
  return `approval-v1:${createHash('sha256').update(JSON.stringify(canonical(material))).digest('hex')}`;
}

export function workflowPaymentAction(
  requestId: string, wallet: WalletSessionRecord, goal: WorkflowPaymentGoal,
  execution?: WorkflowPaymentExecutionBinding
): LocalWorkflowPaymentAction {
  // Pass the same explicit fee selection to the provider that the journal binds;
  // never bind undefined then let the provider silently choose wallet defaults.
  const mode = goal.paymaster?.mode ?? wallet.sessionPayload?.paymaster?.mode ?? wallet.paymasterMode ?? 'none';
  const selection = resolveEffectivePaymasterSelection(wallet, { ...goal.paymaster, mode })!;
  const paymaster = { mode: selection.mode,
    ...(selection.address !== undefined ? { address: selection.address } : {}),
    ...(selection.token !== undefined ? { token: selection.token } : {}) };
  if (paymaster.mode !== 'none' && (!paymaster.address ||
      (paymaster.mode === 'approval-based' && !paymaster.token))) {
    throw new AgentError('WORKFLOW_EXECUTION_FEES_UNRESOLVED',
      'Resolve the effective paymaster address/token before protected payment submission.');
  }
  return { ...workflowExecutionRequest(requestId, wallet, { ...goal, paymaster }),
    phase: 'goal', approvalReference: approvalReference(wallet),
    ...(execution === undefined ? {} : { execution: structuredClone(execution) }) };
}

/** Explicit selection for callers whose checkpoint callbacks still use this local store. */
export function createLocalWorkflowExecutionStore(): SignedHashWorkflowExecutionStore {
  return createLocalExecutionStore();
}

export type { LocalWorkflowPaymentAction, LocalWorkflowExecutionRecord };

export { prepareLocalUnsignedWorkflowEvaluation } from './workflow-execution-store.js';
