import { AgentError } from './errors.js';
import type { WalletSessionRecord } from './providers.js';
import osPreview from './os-preview-target.json' with { type: 'json' };

/** Evaluation declaration, not observed VM identity, authorization or network support. */
export interface PaymentCapability {
  chainId: number;
  vm: 'evm' | 'eravm' | 'unknown';
  accountKind: WalletSessionRecord['accountKind'] | 'erc4337' | 'unknown';
  encoding: string;
  feeModel: 'native' | 'eravm-paymaster' | 'erc4337-paymaster' | 'unknown';
}

/** Separate from the built-in chain registry and from existing EraVM execution bindings. */
export const OS_EVM_PAYMENT_CANDIDATE: Readonly<PaymentCapability> = Object.freeze({
  chainId: osPreview.chainId, vm: 'evm', accountKind: 'eoa',
  encoding: 'evm-eip1559-direct-v1', feeModel: 'native'
});

/** Internal E1 boundary: only unsigned offline evaluation; never a write capability. */
export function assertEvmPaymentCapability(
  capability: PaymentCapability, operation: 'prepare-unsigned' | 'broadcast'
): void {
  if (operation !== 'prepare-unsigned' || !capability || typeof capability !== 'object' ||
      Array.isArray(capability) || !Number.isSafeInteger(capability.chainId) ||
      capability.chainId !== OS_EVM_PAYMENT_CANDIDATE.chainId || capability.vm !== 'evm' ||
      capability.accountKind !== 'eoa' || capability.encoding !== OS_EVM_PAYMENT_CANDIDATE.encoding ||
      capability.feeModel !== 'native') {
    throw new AgentError('PAYMENT_CAPABILITY_UNVERIFIED',
      'This EVM candidate only permits unsigned offline evaluation with an explicit compatible capability tuple. No signer, authorization issuance or broadcast is permitted.');
  }
}

/** Fixed public read-only source only; not a built-in chain, write capability or finality policy. */
export const OS_EVM_PAYMENT_READONLY_SOURCE = Object.freeze({ chainId: osPreview.chainId,
  rpcUrl: osPreview.rpcUrl, sourceCheckedOn: osPreview.sourceCheckedOn });
