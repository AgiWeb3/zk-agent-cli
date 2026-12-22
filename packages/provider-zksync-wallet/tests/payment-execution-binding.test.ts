import assert from 'node:assert/strict';
import test from 'node:test';

import type { WalletSessionRecord } from '@zk-agent/agent-core';
import { Provider } from 'zksync-ethers';
import { ZkSyncWalletProvider } from '../src/provider.js';

const address = `0x${'11'.repeat(20)}`;
const sender = `0x${'22'.repeat(20)}`;
const recipient = `0x${'33'.repeat(20)}`;
function wallet(kind: WalletSessionRecord['accountKind'] = 'smart-account'): WalletSessionRecord {
  return { walletName: 'binding-only', walletAddress: address, accountKind: kind, chain: 'zksync-sepolia',
    chainId: 300, provider: 'zksync-sso', smartAccountProfileId: 'sed-lite', createdAt: '2026-12-22T00:00:00.000Z' };
}

for (const intent of ['send-native', 'send-token'] as const) {
  test(`${intent} descriptor uses the same resolved AA sender and explicit profile without provider access`, () => {
    const input = wallet();
    input.sessionPayload = { account: { kind: 'smart-account', address: sender } } as WalletSessionRecord['sessionPayload'];
    const before = structuredClone(input);
    const original = Provider.prototype.send;
    Provider.prototype.send = async () => { throw new Error('Descriptor must not use RPC'); };
    try {
      assert.deepEqual(new ZkSyncWalletProvider().describePaymentExecution({ wallet: input, target: recipient, intent }),
        { accountKind: 'smart-account', profile: 'sed-lite', executionAddress: sender, encoding: 'eravm-native-direct-v1' });
      assert.deepEqual(input, before);
    } finally { Provider.prototype.send = original; }
  });
}

test('native empty-data self target stays native-direct; token self target records the manual self-call path', () => {
  const provider = new ZkSyncWalletProvider(); const input = wallet();
  assert.equal(provider.describePaymentExecution({ wallet: input, target: address, intent: 'send-native' }).encoding, 'eravm-native-direct-v1');
  assert.equal(provider.describePaymentExecution({ wallet: input, target: address, intent: 'send-token' }).encoding, 'eravm-native-self-call-v1');
});

test('missing/other profile metadata is never relabeled sed-lite and does not claim deployed verification', () => {
  const provider = new ZkSyncWalletProvider(); const input = wallet();
  delete input.smartAccountProfileId;
  assert.equal(provider.describePaymentExecution({ wallet: input, target: recipient, intent: 'send-native' }).profile, null);
  input.smartAccountProfileId = 'daily-spend-limit';
  const result = provider.describePaymentExecution({ wallet: input, target: recipient, intent: 'send-native' });
  assert.equal(result.profile, 'daily-spend-limit');
  assert.deepEqual(Object.keys(result).sort(), ['accountKind', 'encoding', 'executionAddress', 'profile']);
});

for (const kind of ['eoa', 'session-key'] as const) {
  test(`${kind} descriptor cannot be interpreted as native smart-account execution`, () => {
    const result = new ZkSyncWalletProvider().describePaymentExecution({ wallet: wallet(kind), target: recipient, intent: 'send-native' });
    assert.equal(result.accountKind, kind);
    assert.equal(result.encoding, kind === 'eoa' ? 'eoa-direct-v1' : 'unspecified');
    assert.equal(result.profile, kind === 'eoa' ? null : 'sed-lite');
  });
}
