import assert from 'node:assert/strict';
import test from 'node:test';

import type { WalletSessionRecord } from '@zk-agent/agent-core';
import { ZkSyncDefiProvider } from '../src/index.js';

test('default chain-312 DeFi provider fails before signer/key access pending dedicated route acceptance', async () => {
  const provider = new ZkSyncDefiProvider();
  const wallet: WalletSessionRecord = {
    walletName: 'public-readonly', walletAddress: `0x${'11'.repeat(20)}`,
    chain: 'zksync-era-testnet', chainId: 312, provider: 'zksync-sso', accountKind: 'eoa',
    createdAt: '2026-12-24T00:00:00.000Z'
  };
  await assert.rejects(() => provider.previewWithdraw({ wallet, amount: '0.001' }), {
    code: 'ERA_TESTNET_DEFI_NOT_VALIDATED', details: { chain: 'zksync-era-testnet', chainId: 312 }
  });
  await assert.rejects(() => provider.deposit({ wallet, amount: '0.001', broadcast: true }), {
    code: 'ERA_TESTNET_DEFI_NOT_VALIDATED'
  });
});
