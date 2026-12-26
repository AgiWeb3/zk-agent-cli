// Internal, offline-only evidence projection over the existing journal/recovery path.
// Not a provider, signer, settlement verifier or source of retry permission.
import { AgentError } from './errors.js';
import { OS_EVM_PAYMENT_CANDIDATE } from './payment-capabilities.js';
import { boundRequestAction } from './workflow-execution-store.js';
import type { WorkflowExecutionStore } from './workflow-execution.js';
import { planWorkflowRecovery, type WorkflowRecoveryPlan } from './workflow-recovery-plan.js';
import type { TransactionObservation } from './transaction-observation.js';
import type { TransactionReceiptObservation } from './workflow-reconcile.js';

export interface OfflinePaymentLog {
  txHash: string;
  blockNumber: string;
  blockHash: string;
  logIndex: string;
  address: string;
  topics: string[];
  data: string;
  removed: boolean;
}

export interface OfflineWorkflowPaymentEvidenceInput {
  requestId: string;
  evidence?: {
    observation?: TransactionReceiptObservation;
    transactionObservation?: TransactionObservation;
    logs?: {
      chainId: number;
      txHash: string;
      blockNumber: string;
      blockHash: string;
      /** A caller declaration only, not independently established completeness. */
      complete: boolean;
      entries: OfflinePaymentLog[];
    };
  };
}

export interface OfflineWorkflowPaymentEvidence {
  scope: 'offline-only';
  source: 'caller-supplied-offline';
  requestId: string;
  recovery: WorkflowRecoveryPlan;
  inclusion: 'no-evidence' | 'untrusted-evidence' | 'no-hash' | 'not-observed' |
    'not-found' | 'included-success' | 'included-reverted' | 'inconsistent';
  action: 'not-assessed' | 'unsigned-evaluation-only' | 'unsupported-execution-binding' |
    'missing-transaction' | 'unsupported-transaction-type' | 'matched-envelope' | 'mismatch';
  asset: 'not-assessed' | 'zero-amount' | 'self-transfer' | 'native-call-observed' |
    'incomplete-token-logs' | 'token-event-missing' | 'token-event-observed' | 'ambiguous-token-events';
  confirmation: { status: 'not-assessed'; reason: 'network-policy-not-selected' };
  amountBaseUnits?: string;
  writable: false;
  authorizationVerified: false;
  assetIdentityVerified: false;
  paymentVerified: false;
  finality: 'not-assessed';
  resubmissionAllowed: false;
}

// Same strict direct-transfer semantics as the retained offline settlement contract.
const transferTopic = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const hashPattern = /^0x[a-fA-F0-9]{64}$/;
const addressPattern = /^0x[a-fA-F0-9]{40}$/;
const bytesPattern = /^0x(?:[a-fA-F0-9]{2})*$/;
const maxUint256 = (1n << 256n) - 1n;

function invalid(): never {
  throw new AgentError('WORKFLOW_PAYMENT_EVIDENCE_INVALID',
    'Offline payment evidence is malformed or differs from the original identity. No execution decision is authorized.');
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function matches(value: unknown, pattern: RegExp): value is string {
  return typeof value === 'string' && pattern.test(value);
}

function sameHex(left: string, right: string): boolean {
  return left.toLowerCase() === right.toLowerCase();
}

function unsigned(value: unknown): bigint {
  if (!matches(value, /^(0|[1-9][0-9]*)$/) || value.length > 78) invalid();
  const parsed = BigInt(value);
  if (parsed > maxUint256) invalid();
  return parsed;
}

/** Snapshot caller data before awaiting the existing store; no RPC or writes are added. */
export async function inspectOfflineWorkflowPaymentEvidence(
  original: OfflineWorkflowPaymentEvidenceInput, deps: { executionStore?: WorkflowExecutionStore }
): Promise<OfflineWorkflowPaymentEvidence> {
  if (!record(original) || Object.keys(original).some((key) => !['requestId', 'evidence'].includes(key)) ||
      !matches(original.requestId, /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/) ||
      (original.evidence !== undefined && (!record(original.evidence) ||
        Object.keys(original.evidence).some((key) => !['observation', 'transactionObservation', 'logs'].includes(key))))) invalid();
  let input: OfflineWorkflowPaymentEvidenceInput;
  try { input = structuredClone(original); } catch { invalid(); }
  const { requestId } = input;
  const evidence = input.evidence ?? {};
  if (evidence.transactionObservation !== undefined && evidence.observation === undefined) invalid();
  // Reuse one original-ID inspection and all existing receipt/envelope identity checks.
  const recovery = await planWorkflowRecovery({ requestId,
    queryReceipt: evidence.observation !== undefined,
    includeTransaction: evidence.transactionObservation !== undefined
  }, { executionStore: deps.executionStore,
    getTransactionReceipt: async () => evidence.observation!,
    getTransaction: async () => evidence.transactionObservation!
  });
  return assessWorkflowPaymentEvidence(recovery, evidence.logs);
}

/** Internal projection over an already validated original recovery snapshot; no I/O. */
export function assessWorkflowPaymentEvidence(
  recovery: WorkflowRecoveryPlan, logs?: NonNullable<OfflineWorkflowPaymentEvidenceInput['evidence']>['logs']
): OfflineWorkflowPaymentEvidence {
  const { requestId } = recovery;
  const result: OfflineWorkflowPaymentEvidence = { scope: 'offline-only', source: 'caller-supplied-offline',
    requestId, recovery, inclusion: 'no-evidence', action: 'not-assessed', asset: 'not-assessed',
    confirmation: { status: 'not-assessed', reason: 'network-policy-not-selected' },
    writable: false, authorizationVerified: false, assetIdentityVerified: false,
    paymentVerified: false, finality: 'not-assessed', resubmissionAllowed: false };
  const execution = recovery.execution;
  if (!execution) return result;
  if (execution.provenance !== 'new-request') return { ...result, inclusion: 'untrusted-evidence' };
  if (execution.action?.unsignedEvaluation !== undefined) {
    if (execution.txHash !== undefined || execution.state === 'submitted') invalid();
    return { ...result, inclusion: 'no-hash', action: 'unsigned-evaluation-only' };
  }
  if (!execution.txHash) return { ...result, inclusion: 'no-hash' };
  if (!execution.request || !execution.action) invalid();
  // Do not infer identity or goal from a transaction, caller accountPath or log.
  const { action } = boundRequestAction(execution.request, execution.action);
  result.inclusion = 'not-observed';
  const receipt = recovery.observation?.receipt;
  if (receipt === undefined) return result;
  if (receipt === null) return { ...result, inclusion: 'not-found' };
  result.inclusion = recovery.receiptOutcome === 'inconsistent' ? 'inconsistent' :
    receipt.status === 'success' ? 'included-success' : 'included-reverted';
  if (result.inclusion !== 'included-success') return result;
  const binding = action.execution;
  const fees = action.goal.paymaster;
  if ((execution.schemaVersion !== 2 && execution.schemaVersion !== 3) || action.chainId !== OS_EVM_PAYMENT_CANDIDATE.chainId ||
      binding?.accountKind !== 'eoa' || binding.profile !== null ||
      binding.encoding !== OS_EVM_PAYMENT_CANDIDATE.encoding ||
      !sameHex(binding.executionAddress, action.walletAddress) ||
      (fees !== undefined && (fees.mode !== 'none' || fees.address !== undefined || fees.token !== undefined))) {
    return { ...result, action: 'unsupported-execution-binding' };
  }
  const tx = recovery.transactionObservation?.transaction;
  if (!tx) return { ...result, action: 'missing-transaction' };
  if (tx.type !== '2') return { ...result, action: 'unsupported-transaction-type' };
  const goal = action.goal;
  const decimals = goal.intent === 'send-native' ? 18 : goal.decimals;
  const amountText = goal.amount.trim();
  if (amountText.length > 335) invalid();
  const [whole, fraction = ''] = amountText.split('.');
  const amount = BigInt(whole + fraction.padEnd(decimals, '0'));
  if (amount > maxUint256) invalid();
  result.amountBaseUnits = amount.toString();
  const data = goal.intent === 'send-native' ? '0x' :
    `0xa9059cbb${goal.to.slice(2).padStart(64, '0')}${amount.toString(16).padStart(64, '0')}`;
  const target = goal.intent === 'send-native' ? goal.to : goal.tokenAddress;
  if (!sameHex(tx.from, action.walletAddress) || tx.to === null || !sameHex(tx.to, target) ||
      !sameHex(tx.input, data) || unsigned(tx.value) !== (goal.intent === 'send-native' ? amount : 0n)) {
    return { ...result, action: 'mismatch' };
  }
  result.action = 'matched-envelope';
  if (amount === 0n) return { ...result, asset: 'zero-amount' };
  if (sameHex(goal.to, action.walletAddress)) return { ...result, asset: 'self-transfer' };
  if (goal.intent === 'send-native') return { ...result, asset: 'native-call-observed' };
  if (logs === undefined) return { ...result, asset: 'incomplete-token-logs' };
  if (!record(logs) || logs.chainId !== action.chainId || !matches(logs.txHash, hashPattern) ||
      !sameHex(logs.txHash, execution.txHash) || logs.blockNumber !== receipt.blockNumber ||
      !matches(logs.blockHash, hashPattern) || !sameHex(logs.blockHash, receipt.blockHash) ||
      typeof logs.complete !== 'boolean' || !Array.isArray(logs.entries)) invalid();
  const seen = new Set<string>();
  const transfers: OfflinePaymentLog[] = [];
  for (const log of logs.entries) {
    if (!record(log) || !matches(log.address, addressPattern) || !matches(log.txHash, hashPattern) ||
        !matches(log.data, bytesPattern) || !Array.isArray(log.topics) ||
        !log.topics.every((topic: unknown) => matches(topic, hashPattern)) ||
        log.removed !== false || log.blockNumber !== receipt.blockNumber ||
        !matches(log.blockHash, hashPattern) || !sameHex(log.blockHash, receipt.blockHash) ||
        !sameHex(log.txHash, execution.txHash)) invalid();
    unsigned(log.logIndex);
    if (seen.has(log.logIndex)) invalid();
    seen.add(log.logIndex);
    if (sameHex(log.address, goal.tokenAddress) && log.topics[0]?.toLowerCase() === transferTopic) {
      if (log.topics.length !== 3 || !matches(log.data, hashPattern) ||
          !log.topics.slice(1).every((topic) => /^0x0{24}[a-fA-F0-9]{40}$/.test(topic))) invalid();
      transfers.push(log);
    }
  }
  if (!logs.complete) return { ...result, asset: 'incomplete-token-logs' };
  if (transfers.length > 1) return { ...result, asset: 'ambiguous-token-events' };
  const transfer = transfers[0];
  const matched = transfer && sameHex(`0x${transfer.topics[1]!.slice(-40)}`, action.walletAddress) &&
    sameHex(`0x${transfer.topics[2]!.slice(-40)}`, goal.to) && BigInt(transfer.data) === amount;
  return { ...result, asset: matched ? 'token-event-observed' : 'token-event-missing' };
}
