import { AgentError } from '@zk-agent/agent-core';
import { keccak256 } from 'ethers';

import type { buildUnsignedEvmPayment } from './evm-payment-candidate.js';
import type { EvmPaymentTransport } from './evm-payment-submission.js';

/** Explicit host read access, independent of signer/broadcast configuration. */
export type EvmPaymentReadTransport = Pick<EvmPaymentTransport,
  'getNetwork' | 'getCode' | 'getTransactionCount' | 'getBalance'>;

const messages = {
  EVM_PAYMENT_CHECK_CHAIN_MISMATCH: 'The observed chain differs from the original payment. No journal change or submission occurred.',
  EVM_PAYMENT_CHECK_NOT_EOA: 'The sender is not an undelegated EOA in the pending view. No journal change or submission occurred.',
  EVM_PAYMENT_CHECK_NONCE_MISMATCH: 'The pending nonce differs from the explicit payment nonce. Review fresh parameters; no journal change or submission occurred.',
  EVM_PAYMENT_CHECK_BALANCE_INSUFFICIENT: 'Pending native balance does not cover value plus maximum gas exposure. No journal change or submission occurred.',
  EVM_PAYMENT_CHECK_RUNTIME_MISMATCH: 'Pending token runtime code does not match the host pin. Review the asset; no journal change or submission occurred.',
  EVM_PAYMENT_CHECK_QUERY_FAILED: 'Read-only payment checks failed or returned invalid data. No retry, journal change, signing or submission occurred.'
};
function fail(code: keyof typeof messages): never { throw new AgentError(code, messages[code]); }

/** @internal Discard all dependency error details, including forged error messages. */
export function paymentReadCheckError(error: unknown): AgentError {
  const code = error instanceof AgentError && Object.hasOwn(messages, error.code)
    ? error.code as keyof typeof messages : 'EVM_PAYMENT_CHECK_QUERY_FAILED';
  return new AgentError(code, messages[code]);
}

/** @internal Same pending preflight as submission, not a reservation or signer check. */
export async function inspectPendingEvmPayment(
  candidate: ReturnType<typeof buildUnsignedEvmPayment>, transport: EvmPaymentReadTransport
) {
  const { declaredSender: sender, transaction: tx } = candidate;
  if ((await transport.getNetwork())?.chainId !== BigInt(tx.chainId)) fail('EVM_PAYMENT_CHECK_CHAIN_MISMATCH');
  if (await transport.getCode(sender, 'pending') !== '0x') fail('EVM_PAYMENT_CHECK_NOT_EOA');
  const nonce = await transport.getTransactionCount(sender, 'pending');
  if (!Number.isSafeInteger(nonce) || nonce !== tx.nonce) fail('EVM_PAYMENT_CHECK_NONCE_MISMATCH');
  const balance = await transport.getBalance(sender, 'pending');
  if (typeof balance !== 'bigint' || balance < 0n || balance >= 1n << 256n) fail('EVM_PAYMENT_CHECK_QUERY_FAILED');
  const required = tx.value + tx.gasLimit * tx.maxFeePerGas;
  if (balance < required) fail('EVM_PAYMENT_CHECK_BALANCE_INSUFFICIENT');
  return { pendingNonce: nonce, pendingNativeBalanceWei: balance.toString(), requiredNativeBalanceWei: required.toString() };
}

/** @internal Pending runtime is not proxy/storage/asset semantics or inclusion-time code. */
export async function inspectPendingAssetCode(
  pin: { address: string; runtimeCodeHash: string }, transport: EvmPaymentReadTransport
) {
  const code = await transport.getCode(pin.address, 'pending');
  if (code === '0x' || keccak256(code).toLowerCase() !== pin.runtimeCodeHash.toLowerCase()) fail('EVM_PAYMENT_CHECK_RUNTIME_MISMATCH');
}
