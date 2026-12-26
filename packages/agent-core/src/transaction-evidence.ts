import { AgentError } from './errors.js';
import type { OfflineWorkflowPaymentEvidenceInput } from './workflow-payment-evidence.js';
import type { TransactionObservation } from './transaction-observation.js';
import type { TransactionReceiptObservation } from './workflow-reconcile.js';

/** A bounded single-source snapshot, never proof of source honesty or settlement. */
export interface TransactionEvidenceObservation {
  source: 'single-rpc-readonly';
  consistency: 'matched-bookends';
  evidence: {
    observation: TransactionReceiptObservation;
    transactionObservation: TransactionObservation;
    logs?: NonNullable<OfflineWorkflowPaymentEvidenceInput['evidence']>['logs'];
  };
  writable: false;
  authorizationVerified: false;
  assetIdentityVerified: false;
  paymentVerified: false;
  finality: 'not-assessed';
  resubmissionAllowed: false;
}

function invalid(): never {
  throw new AgentError('WORKFLOW_EVIDENCE_INVALID',
    'Complete read-only evidence is malformed or inconsistent. Preserve the original journal; no retry is authorized.');
}
function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
const hashPattern = /^0x[a-fA-F0-9]{64}$/;
const quantityPattern = /^(0|[1-9][0-9]*)$/;
function matches(value: unknown, pattern: RegExp): value is string {
  return typeof value === 'string' && pattern.test(value);
}
function sameHex(left: unknown, right: string): left is string {
  return matches(left, hashPattern) && left.toLowerCase() === right.toLowerCase();
}

/** Internal: capture before another await; never forward arbitrary adapter metadata. */
export function captureTransactionEvidence(value: TransactionEvidenceObservation): TransactionEvidenceObservation['evidence'] {
  let captured: TransactionEvidenceObservation;
  try { captured = structuredClone(value); } catch { invalid(); }
  if (!record(captured) || captured.source !== 'single-rpc-readonly' || captured.consistency !== 'matched-bookends' ||
      captured.writable !== false || captured.authorizationVerified !== false || captured.assetIdentityVerified !== false ||
      captured.paymentVerified !== false || captured.finality !== 'not-assessed' || captured.resubmissionAllowed !== false ||
      !record(captured.evidence) || !record(captured.evidence.observation) || !record(captured.evidence.transactionObservation)) invalid();
  return { observation: captured.evidence.observation, transactionObservation: captured.evidence.transactionObservation,
    ...(captured.evidence.logs !== undefined ? { logs: captured.evidence.logs } : {}) };
}

/** Internal: receipt/envelope already passed the existing reconciler's whitelist checks.
 * Validate the complete log claim even for native, reverted and unsupported bindings.
 */
export function checkCollectedTransactionEvidence(
  observation: TransactionReceiptObservation, transaction: TransactionObservation,
  logs: TransactionEvidenceObservation['evidence']['logs']
): number | undefined {
  const receipt = observation.receipt;
  const envelope = transaction.transaction;
  if (receipt === null) {
    if (logs !== undefined || envelope?.blockNumber != null) invalid();
    return undefined;
  }
  if (!envelope || envelope.blockNumber !== receipt.blockNumber || !sameHex(envelope.blockHash, receipt.blockHash) ||
      !record(logs) || logs.chainId !== observation.chainId || !sameHex(logs.txHash, observation.txHash) ||
      logs.blockNumber !== receipt.blockNumber || !sameHex(logs.blockHash, receipt.blockHash) ||
      logs.complete !== true || !Array.isArray(logs.entries)) invalid();
  const indices = new Set<string>();
  for (const log of logs.entries) {
    if (!record(log) || !sameHex(log.txHash, observation.txHash) || log.blockNumber !== receipt.blockNumber ||
        !sameHex(log.blockHash, receipt.blockHash) || !matches(log.logIndex, quantityPattern) ||
        log.logIndex.length > 78 || BigInt(log.logIndex) >= (1n << 256n) || indices.has(log.logIndex) ||
        !matches(log.address, /^0x[a-fA-F0-9]{40}$/) || !matches(log.data, /^0x(?:[a-fA-F0-9]{2})*$/) ||
        !Array.isArray(log.topics) || log.topics.length > 4 ||
        !Array.from(log.topics).every((topic) => matches(topic, hashPattern)) || log.removed !== false) invalid();
    indices.add(log.logIndex);
  }
  return logs.entries.length;
}
