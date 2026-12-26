import { AgentError, prepareLocalUnsignedWorkflowEvaluation,
  type LocalWorkflowExecutionRecord, type LocalWorkflowPaymentAction, type WorkflowExecutionRequest } from '@zk-agent/agent-core';
import { Transaction } from 'ethers';

import { buildUnsignedEvmPayment, type UnsignedEvmPaymentInput } from './evm-payment-candidate.js';

export interface UnsignedEvmWorkflowPreparation extends ReturnType<typeof buildUnsignedEvmPayment> {
  unsignedTransactionHash: string;
  execution: LocalWorkflowExecutionRecord;
  writable: false;
  authorizationVerified: false;
}

/** Internal local-only adapter. Caller must explicitly reserve an unused v2 request first.
 * No wallet/session objects, submit callback, signer, RPC, or default network selection.
 */
export async function prepareLocalUnsignedEvmWorkflow(
  originalRequest: WorkflowExecutionRequest, originalInput: UnsignedEvmPaymentInput
): Promise<UnsignedEvmWorkflowPreparation> {
  // Capture before the first await; never bind a caller's subsequently mutated object.
  const request = structuredClone(originalRequest);
  const input = structuredClone(originalInput);
  const candidate = buildUnsignedEvmPayment(input);
  if (request.chainId !== input.capability.chainId ||
      typeof request.walletAddress !== 'string' || request.walletAddress.toLowerCase() !== candidate.declaredSender.toLowerCase()) {
    throw new AgentError('WORKFLOW_EXECUTION_ACTION_MISMATCH',
      'The unsigned candidate must use the original request network and declared sender. No signing or submission was performed.');
  }
  const unsignedTransactionHash = Transaction.from(candidate.unsignedSerialized).unsignedHash;
  const action: LocalWorkflowPaymentAction = {
    requestId: request.requestId, phase: 'goal', walletName: request.walletName,
    walletAddress: request.walletAddress, chainId: request.chainId,
    approvalReference: 'unsigned-evaluation:not-authorization', goal: input.goal,
    execution: { accountKind: 'eoa', profile: null, executionAddress: candidate.declaredSender,
      encoding: input.capability.encoding },
    unsignedEvaluation: { kind: 'evm-eip1559-unsigned-v1', unsignedTransactionHash }
  };
  const record = await prepareLocalUnsignedWorkflowEvaluation(request, action);
  return { ...candidate, unsignedTransactionHash, execution: record, writable: false as const,
    authorizationVerified: false as const };
}
