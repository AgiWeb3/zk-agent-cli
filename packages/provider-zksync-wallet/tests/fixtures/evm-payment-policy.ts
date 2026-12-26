import { keccak256 } from 'ethers';
import type { WorkflowPaymentPolicy } from '@zk-agent/agent-core';
import type { EvmPaymentWorkflowStartInput } from '../../src/evm-payment-workflow.js';

// Synthetic mock code only; not a deployed token or evidence of token semantics.
export const mockTokenCode = '0x60006000';
export function policyFor(start: EvmPaymentWorkflowStartInput): WorkflowPaymentPolicy {
  const goal = start.goal;
  return { id: 'synthetic-policy', requestId: start.requestId, chainId: start.chainId,
    sender: start.from, recipient: goal.to, amount: goal.amount,
    asset: goal.intent === 'send-native' ? { kind: 'native' } : { kind: 'erc20',
      address: goal.tokenAddress, decimals: goal.decimals, runtimeCodeHash: keccak256(mockTokenCode) },
    maxGasFeeWei: (BigInt(start.gasLimit) * BigInt(start.maxFeePerGas)).toString(),
    confirmation: 'testnet-inclusion-only' };
}
