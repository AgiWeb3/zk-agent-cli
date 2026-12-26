import { AgentError, assertEvmPaymentCapability, assertWorkflowExecutionInput,
  type PaymentCapability, type WorkflowPaymentGoal } from '@zk-agent/agent-core';
import { Interface, Transaction, getAddress, parseUnits } from 'ethers';

const erc20 = new Interface(['function transfer(address,uint256) returns (bool)']);
const maxUint256 = (1n << 256n) - 1n;

export interface UnsignedEvmPaymentInput {
  capability: PaymentCapability;
  from: string;
  goal: WorkflowPaymentGoal;
  nonce: number;
  gasLimit: string;
  maxFeePerGas: string;
  maxPriorityFeePerGas: string;
}

function invalid(): never {
  throw new AgentError('EVM_PAYMENT_CANDIDATE_INPUT_INVALID',
    'Invalid unsigned EVM payment candidate. No signing, submission or settlement verification was performed.');
}

function quantity(value: string): bigint {
  if (typeof value !== 'string' || !/^(0|[1-9][0-9]*)$/.test(value) || value.length > 78) invalid();
  const parsed = BigInt(value);
  if (parsed > maxUint256) invalid();
  return parsed;
}

function address(value: string): string {
  try {
    const normalized = getAddress(value);
    if (BigInt(normalized) === 0n) invalid();
    return normalized;
  } catch { return invalid(); }
}

/** Pure E1 construction, not a WalletProvider or a public CLI/SDK export. No signer or RPC. */
export function buildUnsignedEvmPayment(input: UnsignedEvmPaymentInput) {
  // Reject unsupported capabilities before reading payment input. This module has no signer.
  assertEvmPaymentCapability(input?.capability, 'prepare-unsigned');
  const goal = input.goal;
  assertWorkflowExecutionInput({ intent: goal?.intent, goal, broadcast: false });
  if (!['send-native', 'send-token'].includes(goal.intent) ||
      (goal.paymaster !== undefined && (!goal.paymaster || goal.paymaster.mode !== 'none' ||
        goal.paymaster.address !== undefined || goal.paymaster.token !== undefined)) ||
      !Number.isSafeInteger(input.nonce) || input.nonce < 0) invalid();
  const from = address(input.from);
  const to = address(goal.to);
  const gasLimit = quantity(input.gasLimit);
  const maxFeePerGas = quantity(input.maxFeePerGas);
  const maxPriorityFeePerGas = quantity(input.maxPriorityFeePerGas);
  if (gasLimit === 0n || maxFeePerGas === 0n || maxPriorityFeePerGas > maxFeePerGas ||
      gasLimit * maxFeePerGas > maxUint256) invalid();
  let amount: bigint;
  try { amount = parseUnits(goal.amount.trim(), goal.intent === 'send-token' ? goal.decimals : 18); }
  catch { return invalid(); }
  if (amount <= 0n || amount > maxUint256) invalid();
  const transaction = {
    type: 2, chainId: input.capability.chainId, nonce: input.nonce, gasLimit,
    maxFeePerGas, maxPriorityFeePerGas,
    to: goal.intent === 'send-token' ? address(goal.tokenAddress) : to,
    value: goal.intent === 'send-token' ? 0n : amount,
    data: goal.intent === 'send-token' ? erc20.encodeFunctionData('transfer', [to, amount]) : '0x'
  };
  // Real installed SDK serialization, not a hand-written encoding or a signed transaction.
  const unsignedSerialized = Transaction.from(transaction).unsignedSerialized;
  return { scope: 'offline-only' as const, declaredSender: from, transaction, unsignedSerialized,
    paymentVerified: false as const, finality: 'not-assessed' as const, resubmissionAllowed: false as const };
}
