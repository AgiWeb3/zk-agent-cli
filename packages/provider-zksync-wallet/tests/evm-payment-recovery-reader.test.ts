import assert from 'node:assert/strict';
import test from 'node:test';
import { createEvmPaymentRecoveryReader } from '../src/evm-payment-recovery-reader.js';

const query = { chainId: 8022833, txHash: `0x${'aa'.repeat(32)}` };
function fixture(fault?: string) {
  const calls: { method: string; params: unknown[] }[] = [];
  const fetch = (async (url, options) => {
    assert.equal(url, 'https://synthetic.invalid/');
    assert.equal(options?.redirect, 'error');
    const request = JSON.parse(String(options?.body)); calls.push(request);
    if (fault === 'throw') throw new Error('SYNTHETIC_SECRET_MUST_NOT_ESCAPE');
    return { ok: fault !== 'http', async json() {
      return { jsonrpc: '2.0', id: request.id, result: request.method === 'eth_chainId'
        ? `0x${(fault === 'chain' ? 312 : query.chainId).toString(16)}` : null };
    } };
  }) as typeof globalThis.fetch;
  return { calls, fetch };
}
test('explicit recovery reader collects original-ID null bookends and exposes only read methods', async () => {
  const f = fixture(), reader = createEvmPaymentRecoveryReader({ rpcUrl: 'https://synthetic.invalid', fetch: f.fetch });
  assert.deepEqual(Object.keys(reader), ['getTransactionReceipt', 'getTransaction', 'getTransactionEvidence']);
  const result = await reader.getTransactionEvidence(query);
  assert.equal(result.consistency, 'matched-bookends'); assert.equal(result.writable, false); assert.equal(result.paymentVerified, false);
  assert.deepEqual(f.calls.map(c => c.method), ['eth_chainId', 'eth_getTransactionReceipt', 'eth_chainId',
    'eth_getTransactionByHash', 'eth_chainId', 'eth_getTransactionReceipt']);
  for (const call of f.calls.filter(c => c.method !== 'eth_chainId')) assert.deepEqual(call.params, [query.txHash]);
});
test('explicit recovery reader captures endpoint/fetch and supports receipt and envelope independently', async () => {
  const f = fixture(), options = { rpcUrl: 'https://synthetic.invalid/', fetch: f.fetch };
  const reader = createEvmPaymentRecoveryReader(options);
  options.rpcUrl = 'https://changed.invalid/'; options.fetch = async () => assert.fail('Changed fetch must not be used');
  assert.equal((await reader.getTransactionReceipt(query)).receipt, null);
  assert.equal((await reader.getTransaction(query)).transaction, null);
  assert.equal(f.calls.length, 4);
});
for (const fault of ['throw', 'http', 'chain']) test(`recovery reader ${fault} refuses without retry or leaking raw errors`, async () => {
  const f = fixture(fault), reader = createEvmPaymentRecoveryReader({ rpcUrl: 'https://synthetic.invalid/', fetch: f.fetch });
  await assert.rejects(reader.getTransactionEvidence(query), (error: Error) => {
    assert.ok(!String(error).includes('SYNTHETIC_SECRET')); return true;
  });
  assert.equal(f.calls.length, 1);
});
for (const rpcUrl of ['http://synthetic.invalid/', 'https://user:password@synthetic.invalid/', 'https://synthetic.invalid/#fragment', 'not-a-url']) {
  test(`recovery reader invalid source ${rpcUrl.split(':')[0]} refuses before fetch`, () => {
    assert.throws(() => createEvmPaymentRecoveryReader({ rpcUrl, fetch: async () => assert.fail('No fetch') }),
      { code: 'OS_PAYMENT_RECOVERY_SOURCE_INVALID' });
  });
}
