import { OS_EVM_PAYMENT_CANDIDATE, type WorkflowExecutionRequest } from '@zk-agent/agent-core';
import type { UnsignedEvmPaymentInput } from '../../src/evm-payment-candidate.js';

// Public synthetic identities only; these tests never instantiate a signer.
export function candidateInput(token = false): UnsignedEvmPaymentInput {
  const to = `0x${'22'.repeat(20)}`;
  return {
    capability: { ...OS_EVM_PAYMENT_CANDIDATE }, from: `0x${'11'.repeat(20)}`,
    goal: token ? { intent: 'send-token', to, amount: '1.25', tokenAddress: `0x${'33'.repeat(20)}`,
      decimals: 6, symbol: 'SYNTHETIC', paymaster: { mode: 'none' } }
      : { intent: 'send-native', to, amount: '0.001', paymaster: { mode: 'none' } },
    nonce: 0, gasLimit: '60000', maxFeePerGas: '1000000000', maxPriorityFeePerGas: '1000000'
  };
}

export function candidateRequest(input = candidateInput()): WorkflowExecutionRequest {
  return { requestId: 'e2-unsigned-fixture', walletName: 'offline-fixture',
    walletAddress: input.from, chainId: input.capability.chainId, goal: structuredClone(input.goal) };
}
