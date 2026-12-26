import { defineWorkflowPaymentPolicy, assessWorkflowPaymentPolicy, type WorkflowPaymentPolicy, type WorkflowPaymentPolicyAssessment } from './workflow-payment-policy.js';
import { boundRequestAction } from './workflow-execution-store.js';
import { assessWorkflowPaymentEvidence, type OfflineWorkflowPaymentEvidence } from './workflow-payment-evidence.js';
import { captureTransactionEvidence, checkCollectedTransactionEvidence, type TransactionEvidenceObservation } from './transaction-evidence.js';
import { AgentError } from './errors.js';
import { reconcileWorkflowExecution, type WorkflowReconciliation } from './workflow-reconcile.js';
import { requireWorkflowExecutionStore, workflowExecutionSchemaVersion, type WorkflowExecutionInspection } from './workflow-execution.js';

export interface WorkflowRecoveryPlanInput {
  requestId: string;
  queryReceipt?: boolean;
  includeTransaction?: boolean;
  includePaymentEvidence?: boolean;
}

/** Advice only. Approval is required before RPC reads or manual intervention. */
export type WorkflowRecoveryNextAction = {
  kind: 'tool';
  toolName: 'workflowRecoveryPlanTool';
  arguments: { requestId: string; queryReceipt: true };
  effect: 'rpc-read';
  readOnly: true;
  requiresApproval: true;
  automaticRetry: false;
} | {
  kind: 'manual';
  reason: 'original-evidence-required' | 'review-original-request' | 'submission-uncertain' |
    'wait-before-query' | 'settlement-evidence-required' | 'receipt-review-required' | 'unsigned-evaluation-only';
  requiresApproval: true;
  automaticRetry: false;
};

export interface WorkflowRecoveryPlan {
  /** Optional current trusted-host pins, not proof of the policy used when signing. */
  paymentPolicy?: WorkflowPaymentPolicyAssessment;
  requestId: string;
  observedAt: string;
  status: 'no-evidence' | 'untrusted-evidence' | 'awaiting-authorization' | 'manual-review' |
    'receipt-check-available' | 'receipt-not-found' | 'included-success' | 'included-reverted' | 'inconsistent';
  execution: WorkflowExecutionInspection | null;
  receiptOutcome?: WorkflowReconciliation['outcome'];
  observation?: WorkflowReconciliation['observation'];
  transactionObservation?: WorkflowReconciliation['transactionObservation'];
  paymentEvidence?: Omit<OfflineWorkflowPaymentEvidence, 'recovery' | 'requestId' | 'scope' | 'source'> & {
    collection: 'collected' | 'not-applicable';
    source: 'single-rpc-readonly' | 'not-collected';
    consistency: 'matched-bookends' | 'not-assessed';
    logCount?: number;
  };
  nextActions: WorkflowRecoveryNextAction[];
  resubmissionAllowed: false;
  finality: 'not-assessed';
  paymentVerified: false;
  guidance: string;
}

function checkEvidence(requestId: string, execution: WorkflowExecutionInspection): void {
  if (!['reserved', 'prepared', 'submitting', 'submitted', 'unknown'].includes(execution.state) ||
      typeof execution.locked !== 'boolean' || !['new-request', 'absent'].includes(execution.provenance) ||
      (execution.provenance === 'new-request' && (!execution.request || execution.request.requestId !== requestId ||
        !Number.isSafeInteger(execution.request.chainId) || execution.request.chainId <= 0 ||
        (execution.action && (execution.action.requestId !== requestId || execution.action.chainId !== execution.request.chainId)) ||
        (execution.txHash !== undefined && (!execution.action || !/^0x[a-fA-F0-9]{64}$/.test(execution.txHash)))))) {
    throw new AgentError('WORKFLOW_RECOVERY_EVIDENCE_INVALID',
      'Original execution evidence is inconsistent. Preserve the journal and locks; do not replace the identity or resend.');
  }
}

/** Local inspection by default; optional RPC queries use the existing read-only reconciler. */
export async function planWorkflowRecovery(
  input: WorkflowRecoveryPlanInput,
  deps: Parameters<typeof reconcileWorkflowExecution>[1] & {
    paymentPolicy?: WorkflowPaymentPolicy;
    getTransactionEvidence?: (query: { chainId: number; txHash: string }) => Promise<TransactionEvidenceObservation>;
  }
): Promise<WorkflowRecoveryPlan> {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some((key) => !['requestId', 'queryReceipt', 'includeTransaction', 'includePaymentEvidence'].includes(key)) ||
      typeof input.requestId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(input.requestId) ||
      (input.queryReceipt !== undefined && typeof input.queryReceipt !== 'boolean') ||
      (input.includeTransaction !== undefined && typeof input.includeTransaction !== 'boolean') ||
      (input.includeTransaction === true && input.queryReceipt !== true) ||
      (input.includePaymentEvidence !== undefined && typeof input.includePaymentEvidence !== 'boolean') ||
      (input.includePaymentEvidence === true && (input.queryReceipt !== true || input.includeTransaction === false))) {
    throw new AgentError('WORKFLOW_RECOVERY_INPUT_INVALID',
      'Recovery planning accepts only the original bounded requestId and explicit read flags. Transaction/payment evidence requires queryReceipt; payment evidence includes the envelope. Overrides, unlocking and broadcast are not allowed.');
  }
  const policy = deps.paymentPolicy === undefined ? undefined : defineWorkflowPaymentPolicy(deps.paymentPolicy);
  const { requestId, queryReceipt, includeTransaction, includePaymentEvidence } = input;
  const store = requireWorkflowExecutionStore(deps.executionStore);
  // Capture once, then let reconciliation inspect this immutable snapshot. Never
  // reread a newer identity between planning and querying the original evidence.
  const execution = structuredClone(await store.inspect(requestId));
  if (execution) {
    checkEvidence(requestId, execution);
    workflowExecutionSchemaVersion(store, execution);
  }
  let collected: TransactionEvidenceObservation['evidence'] | undefined;
  if (includePaymentEvidence && execution?.provenance === 'new-request' &&
      execution.txHash && execution.action?.unsignedEvaluation === undefined) {
    boundRequestAction(execution.request!, execution.action!);
    if (!deps.getTransactionEvidence) throw new AgentError('WORKFLOW_EVIDENCE_PROVIDER_REQUIRED',
      'No complete read-only evidence provider exists. No partial fallback or resubmission is permitted.');
    try {
      collected = captureTransactionEvidence(await deps.getTransactionEvidence({
        chainId: execution.request!.chainId, txHash: execution.txHash
      }));
    } catch (error) {
      const code = error instanceof AgentError && [
        'WORKFLOW_EVIDENCE_INVALID', 'WORKFLOW_EVIDENCE_INCONSISTENT', 'WORKFLOW_EVIDENCE_CHAIN_UNSUPPORTED',
        'WORKFLOW_RECEIPT_INVALID', 'WORKFLOW_RECEIPT_CHAIN_MISMATCH',
        'WORKFLOW_TRANSACTION_INVALID', 'WORKFLOW_TRANSACTION_CHAIN_MISMATCH'
      ].includes(error.code) ? error.code : 'WORKFLOW_EVIDENCE_QUERY_FAILED';
      throw new AgentError(code, 'Complete read-only evidence lookup failed. Preserve the original journal; no retry is authorized.', { requestId });
    }
  }
  const reconciliation = queryReceipt === true
    ? await reconcileWorkflowExecution({ requestId, includeTransaction: includePaymentEvidence || includeTransaction }, {
        ...deps, ...(collected ? { getTransactionReceipt: async () => collected.observation,
          getTransaction: async () => collected.transactionObservation } : {}), executionStore: {
          inspect: async () => execution,
          requestSchemaVersion: store.requestSchemaVersion,
          signedHashSubmissionVersion: store.signedHashSubmissionVersion,
          createRequest: store.createRequest.bind(store),
          assertRequest: store.assertRequest.bind(store),
          execute: store.execute.bind(store)
        }
      })
    : undefined;
  let status: WorkflowRecoveryPlan['status'];
  let reason: Extract<WorkflowRecoveryNextAction, { kind: 'manual' }>['reason'];
  if (!execution) { status = 'no-evidence'; reason = 'original-evidence-required'; }
  else if (execution.provenance !== 'new-request') { status = 'untrusted-evidence'; reason = 'original-evidence-required'; }
  else if (execution.action?.unsignedEvaluation !== undefined) { status = 'manual-review'; reason = 'unsigned-evaluation-only'; }
  else if (!execution.txHash) {
    const awaiting = !execution.locked && ['reserved', 'prepared'].includes(execution.state);
    status = awaiting ? 'awaiting-authorization' : 'manual-review';
    reason = awaiting ? 'review-original-request' : 'submission-uncertain';
  } else if (!reconciliation) { status = 'receipt-check-available'; reason = 'receipt-review-required'; }
  else if (reconciliation.outcome === 'not-found') { status = 'receipt-not-found'; reason = 'wait-before-query'; }
  else if (reconciliation.outcome === 'included-success') { status = 'included-success'; reason = 'settlement-evidence-required'; }
  else if (reconciliation.outcome === 'included-reverted') { status = 'included-reverted'; reason = 'receipt-review-required'; }
  else { status = 'inconsistent'; reason = 'receipt-review-required'; }
  const result: WorkflowRecoveryPlan = {
    requestId, observedAt: reconciliation?.observedAt ?? new Date().toISOString(), status, execution,
    ...(reconciliation ? { receiptOutcome: reconciliation.outcome,
      ...(reconciliation.observation ? { observation: reconciliation.observation } : {}),
      ...(reconciliation.transactionObservation ? { transactionObservation: reconciliation.transactionObservation } : {}) } : {}),
    nextActions: status === 'receipt-check-available' ? [{
      kind: 'tool', toolName: 'workflowRecoveryPlanTool', arguments: { requestId, queryReceipt: true },
      effect: 'rpc-read', readOnly: true, requiresApproval: true, automaticRetry: false
    }] : [{ kind: 'manual', reason, requiresApproval: true, automaticRetry: false }],
    resubmissionAllowed: false, finality: 'not-assessed', paymentVerified: false,
    guidance: execution?.action?.unsignedEvaluation !== undefined
      ? 'This identity is an unsigned offline evaluation only. Its transaction digest is not a submitted transaction hash; it cannot be signed, submitted or promoted in place. ' +
        'This is not authorization, payment settlement or finality. Preserve the original journal and locks; do not query the digest, retry or replace the identity to bypass this boundary.'
      : 'This recovery plan is not authorization to broadcast, not payment settlement and not finality. ' +
      'Obtain approval before RPC reads. Review the original request before any separately authorized first submission. ' +
      'Missing, reverted or inconsistent receipts never authorize resubmission. Preserve the original journal and locks; ' +
      'do not clear locks, create a replacement request or automatically poll/retry an uncertain payment.'
  };
  if (includePaymentEvidence) {
    const logCount = collected ? checkCollectedTransactionEvidence(
      reconciliation!.observation!, reconciliation!.transactionObservation!, collected.logs) : undefined;
    const assessment = assessWorkflowPaymentEvidence(result, collected?.logs);
    result.paymentEvidence = { collection: collected ? 'collected' : 'not-applicable',
      source: collected ? 'single-rpc-readonly' : 'not-collected',
      consistency: collected ? 'matched-bookends' : 'not-assessed',
      ...(logCount !== undefined ? { logCount } : {}),
      inclusion: assessment.inclusion, action: assessment.action, asset: assessment.asset,
      confirmation: assessment.confirmation,
      ...(assessment.amountBaseUnits !== undefined ? { amountBaseUnits: assessment.amountBaseUnits } : {}),
      writable: false, authorizationVerified: false, assetIdentityVerified: false,
      paymentVerified: false, finality: 'not-assessed', resubmissionAllowed: false };
  }
  if (policy) result.paymentPolicy = assessWorkflowPaymentPolicy(policy, result);
  return result;
}
