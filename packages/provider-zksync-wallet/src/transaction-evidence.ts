import { AgentError, type TransactionObservation, type TransactionReceiptQuery } from '@zk-agent/agent-core';

import { readTransactionObservation } from './transaction-observation.js';
import { readTransactionReceiptEvidence, type ReceiptEvidenceSnapshot, type ReceiptRpc } from './transaction-receipt.js';

export interface ReadonlyTransactionEvidence {
  source: 'single-rpc-readonly';
  consistency: 'matched-bookends';
  evidence: ReceiptEvidenceSnapshot & { transactionObservation: TransactionObservation };
  writable: false;
  authorizationVerified: false;
  assetIdentityVerified: false;
  paymentVerified: false;
  finality: 'not-assessed';
  resubmissionAllowed: false;
}

function inconsistent(): never {
  throw new AgentError('WORKFLOW_EVIDENCE_INCONSISTENT',
    'Receipt, transaction or complete logs changed or disagree. No execution state was changed.');
}

/** Internal bounded read-only adapter, not registered on a provider, CLI, SDK or MCP.
 * Query must come from the original journal; the offline evaluator rechecks that binding.
 * Matching bookends detect observed changes, not atomicity, node honesty or finality.
 */
export async function readTransactionEvidence(input: TransactionReceiptQuery, rpc: ReceiptRpc): Promise<ReadonlyTransactionEvidence> {
  const query = { chainId: input.chainId, txHash: input.txHash };
  const first = await readTransactionReceiptEvidence(query, rpc);
  const transactionObservation = await readTransactionObservation(query, rpc);
  const last = await readTransactionReceiptEvidence(query, rpc);
  // Whitelisted fields only, deterministic order; hex casing is not an identity change.
  if (JSON.stringify(first).toLowerCase() !== JSON.stringify(last).toLowerCase()) inconsistent();
  const receipt = first.observation.receipt;
  const transaction = transactionObservation.transaction;
  if (receipt === null) {
    if (transaction?.blockNumber != null) inconsistent();
  } else if (!transaction || transaction.blockNumber !== receipt.blockNumber ||
      transaction.blockHash?.toLowerCase() !== receipt.blockHash.toLowerCase()) inconsistent();
  return { source: 'single-rpc-readonly', consistency: 'matched-bookends',
    evidence: { ...first, transactionObservation }, writable: false, authorizationVerified: false,
    assetIdentityVerified: false, paymentVerified: false, finality: 'not-assessed', resubmissionAllowed: false };
}
