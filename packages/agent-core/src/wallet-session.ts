import { createHash } from 'node:crypto';

import { deriveEthereumAddressFromPrivateKey } from '@zk-agent/agent-session-protocol';

import type { LocalExecutionAuthorityRecord, WalletSessionRecord } from './providers.js';

/** Same public sender resolution used by default zkSync inspection/transaction construction. */
export function resolveWalletExecutionAddress(wallet: WalletSessionRecord): string {
  return wallet.sessionPayload?.account?.address || wallet.walletAddress;
}

function isHexPrivateKey(value: string): boolean {
  return /^0x[a-fA-F0-9]{64}$/.test(value);
}

export function deriveStableWalletId(
  wallet: Pick<WalletSessionRecord, 'walletAddress' | 'chainId' | 'createdAt'>
): string {
  const seed = `${wallet.walletAddress.trim().toLowerCase()}:${wallet.chainId}:${wallet.createdAt.trim()}`;
  return `wal_${createHash('sha256').update(seed).digest('hex').slice(0, 24)}`;
}

export function deriveLocalExecutionSignerAddress(privateKey?: string): string | undefined {
  if (!privateKey || !isHexPrivateKey(privateKey)) return undefined;

  try {
    return deriveEthereumAddressFromPrivateKey(privateKey);
  } catch {
    return undefined;
  }
}

export function buildLocalExecutionAuthority(input: {
  privateKey?: string;
  signerType?: 'local' | 'connector' | 'external';
  source?: LocalExecutionAuthorityRecord['source'];
  attachedAt?: string;
}): LocalExecutionAuthorityRecord | undefined {
  if (!input.privateKey) return undefined;

  return {
    privateKey: input.privateKey,
    signerAddress: deriveLocalExecutionSignerAddress(input.privateKey),
    signerType: input.signerType || 'local',
    source: input.source,
    attachedAt: input.attachedAt
  };
}

export function resolveLocalExecutionPrivateKey(
  wallet: Pick<WalletSessionRecord, 'localExecutionAuthority' | 'sessionPayload'>
): string | undefined {
  return wallet.localExecutionAuthority?.privateKey || wallet.sessionPayload?.sessionPrivateKey;
}

export function migrateWalletSessionRecord(wallet: WalletSessionRecord): WalletSessionRecord {
  const legacyPrivateKey = wallet.sessionPayload?.sessionPrivateKey;
  const existingAuthority = wallet.localExecutionAuthority;
  const walletId = wallet.walletId || deriveStableWalletId(wallet);

  if (!existingAuthority && !legacyPrivateKey) {
    if (wallet.walletId === walletId) return wallet;
    return {
      ...wallet,
      walletId
    };
  }

  const privateKey = existingAuthority?.privateKey || legacyPrivateKey;
  if (!privateKey) {
    if (wallet.walletId === walletId) return wallet;
    return {
      ...wallet,
      walletId
    };
  }

  return {
    ...wallet,
    walletId,
    localExecutionAuthority: {
      privateKey,
      signerAddress:
        existingAuthority?.signerAddress || deriveLocalExecutionSignerAddress(privateKey),
      signerType:
        existingAuthority?.signerType ||
        wallet.sessionPayload?.account?.signerType ||
        'local',
      source:
        existingAuthority?.source ||
        (legacyPrivateKey ? 'legacy-session-payload' : undefined),
      attachedAt: existingAuthority?.attachedAt || wallet.createdAt
    }
  };
}
