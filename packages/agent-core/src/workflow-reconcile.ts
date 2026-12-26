import { checkedTransactionObservation, type TransactionObservation } from './transaction-observation.js';
import { AgentError } from './errors.js';
import { requireWorkflowExecutionStore, workflowExecutionSchemaVersion, type WorkflowExecutionInspection, type WorkflowExecutionStore } from './workflow-execution.js';

export interface TransactionReceiptQuery {
  chainId: number;
  txHash: string;
}

/** A single RPC observation, not finality or verification of payment semantics. */
export interface TransactionReceiptObservation extends TransactionReceiptQuery {
  receipt: {
    txHash: string;
    blockNumber: string;
    blockHash: string;
    status: 'success' | 'reverted';
    canonical: boolean;
  } | null;
}

export interface WorkflowReconciliation {
  requestId: string;
  observedAt: string;
  outcome: 'no-evidence' | 'untrusted-evidence' | 'no-hash' | 'not-found' |
    'included-success' | 'included-reverted' | 'inconsistent';
  execution: WorkflowExecutionInspection | null;
  observation?: TransactionReceiptObservation;
  transactionObservation?: TransactionObservation;
  resubmissionAllowed: false;
  finality: 'not-assessed';
  paymentVerified: false;
  guidance: string;
}

const hashPattern = /^0x[a-fA-F0-9]{64}$/;

function checkedObservation(query: TransactionReceiptQuery, value: TransactionReceiptObservation): TransactionReceiptObservation {
  const receipt = value?.receipt;
  if (value?.chainId !== query.chainId || typeof value?.txHash !== 'string' ||
      value.txHash.toLowerCase() !== query.txHash.toLowerCase() || receipt === undefined ||
      (receipt !== null && (typeof receipt.txHash !== 'string' || !hashPattern.test(receipt.txHash) ||
        receipt.txHash.toLowerCase() !== query.txHash.toLowerCase() ||
        typeof receipt.blockNumber !== 'string' || !/^(0|[1-9][0-9]*)$/.test(receipt.blockNumber) ||
        typeof receipt.blockHash !== 'string' || !hashPattern.test(receipt.blockHash) || !['success', 'reverted'].includes(receipt.status) ||
        typeof receipt.canonical !== 'boolean'))) {
    throw new AgentError('WORKFLOW_RECEIPT_INVALID', 'Receipt observation does not match the original transaction or has invalid fields. No execution state was changed.');
  }
  // Whitelist output instead of forwarding arbitrary RPC/adapter fields.
  return { ...query, receipt: receipt === null ? null : {
    txHash: receipt.txHash, blockNumber: receipt.blockNumber, blockHash: receipt.blockHash,
    status: receipt.status, canonical: receipt.canonical
  } };
}

/** Read-only even for locked/orphaned requests. Never loads or saves a wallet/checkpoint. */
export async function reconcileWorkflowExecution(
  input: { requestId: string; includeTransaction?: boolean },
  deps: {
    executionStore?: WorkflowExecutionStore;
    getTransactionReceipt?: (query: TransactionReceiptQuery) => Promise<TransactionReceiptObservation>;
    getTransaction?: (query: TransactionReceiptQuery) => Promise<TransactionObservation>;
  }
): Promise<WorkflowReconciliation> {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some((key) => !['requestId', 'includeTransaction'].includes(key)) ||
      (input.includeTransaction !== undefined && typeof input.includeTransaction !== 'boolean') ||
      typeof input.requestId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(input.requestId)) {
    throw new AgentError('WORKFLOW_RECONCILE_INPUT_INVALID', 'Reconciliation accepts only the original bounded requestId; transaction/network overrides are not allowed.');
  }
  const requestId = input.requestId;
  const includeTransaction = input.includeTransaction === true;
  const store = requireWorkflowExecutionStore(deps.executionStore);
  const execution = structuredClone(await store.inspect(requestId));
  if (execution?.schemaVersion === 3) workflowExecutionSchemaVersion(store, execution);
  if (execution?.action?.unsignedEvaluation !== undefined && execution.txHash !== undefined) {
    throw new AgentError('WORKFLOW_RECEIPT_EVIDENCE_INVALID',
      'Unsigned evaluation cannot contain a submitted transaction hash. No RPC query or state change is permitted.');
  }
  let outcome: WorkflowReconciliation['outcome'];
  let observation: TransactionReceiptObservation | undefined;
  let transactionObservation: TransactionObservation | undefined;
  if (!execution) outcome = 'no-evidence';
  else if (execution.provenance !== 'new-request') outcome = 'untrusted-evidence';
  else if (!execution.txHash) outcome = 'no-hash';
  else {
    const action = execution.action;
    if (!action || action.requestId !== requestId || execution.request?.requestId !== requestId ||
        action.chainId !== execution.request.chainId || !Number.isSafeInteger(action.chainId) || action.chainId <= 0 ||
        !hashPattern.test(execution.txHash)) {
      throw new AgentError('WORKFLOW_RECEIPT_EVIDENCE_INVALID', 'Original execution evidence is inconsistent; no replacement hash or network may be supplied.');
    }
    if (!deps.getTransactionReceipt) throw new AgentError('WORKFLOW_RECEIPT_PROVIDER_REQUIRED',
      'This provider has no read-only receipt capability. Do not retry the payment or switch execution storage.');
    if (includeTransaction && !deps.getTransaction) throw new AgentError('WORKFLOW_TRANSACTION_PROVIDER_REQUIRED',
      'This provider has no read-only transaction envelope capability. No fallback or resubmission is allowed.');
    const query = { chainId: action.chainId, txHash: execution.txHash };
    let value: TransactionReceiptObservation;
    try { value = await deps.getTransactionReceipt({ ...query }); }
    catch (error) {
      // Do not leak provider URLs, credentials or arbitrary adapter error text.
      const code = error instanceof AgentError && ['WORKFLOW_RECEIPT_CHAIN_MISMATCH', 'WORKFLOW_RECEIPT_INVALID',
        'WORKFLOW_RECEIPT_CHAIN_UNSUPPORTED'].includes(error.code) ? error.code : 'WORKFLOW_RECEIPT_QUERY_FAILED';
      throw new AgentError(code, 'Receipt lookup failed; this is not evidence that the transaction was never submitted. No execution state was changed.', { requestId });
    }
    observation = checkedObservation(query, value);
    outcome = !observation.receipt ? 'not-found' : !observation.receipt.canonical ? 'inconsistent' :
      observation.receipt.status === 'success' ? 'included-success' : 'included-reverted';
    if (includeTransaction) {
      let transaction: TransactionObservation;
      try { transaction = await deps.getTransaction!({ ...query }); }
      catch (error) {
        const code = error instanceof AgentError && ['WORKFLOW_TRANSACTION_CHAIN_MISMATCH',
          'WORKFLOW_TRANSACTION_INVALID', 'WORKFLOW_TRANSACTION_CHAIN_UNSUPPORTED'].includes(error.code)
          ? error.code : 'WORKFLOW_TRANSACTION_QUERY_FAILED';
        throw new AgentError(code, 'Transaction envelope lookup failed; this is not evidence that the transaction was never submitted. No execution state was changed.', { requestId });
      }
      transactionObservation = checkedTransactionObservation(query, transaction);
      const envelope = transactionObservation.transaction;
      if (envelope && observation.receipt && (envelope.blockNumber !== observation.receipt.blockNumber ||
          envelope.blockHash?.toLowerCase() !== observation.receipt.blockHash.toLowerCase())) outcome = 'inconsistent';
    }
  }
  return { requestId, observedAt: new Date().toISOString(), outcome, execution, observation,
    ...(transactionObservation ? { transactionObservation } : {}),
    resubmissionAllowed: false, finality: 'not-assessed', paymentVerified: false,
    guidance: 'This is a read-only snapshot, not payment settlement or finality. Missing, reverted or inconsistent receipts never authorize resubmission. Preserve the original request, journal and locks; do not create a new identity to retry an uncertain payment.' };
}
