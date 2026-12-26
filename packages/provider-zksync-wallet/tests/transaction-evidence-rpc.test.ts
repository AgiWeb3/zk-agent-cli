import assert from 'node:assert/strict';
import test from 'node:test';

import { listBuiltinChains, OS_EVM_PAYMENT_READONLY_SOURCE, resolveChain } from '@zk-agent/agent-core';
import { ZkSyncWalletProvider } from '../src/provider.js';
import { createTransactionEvidenceRpc } from '../src/transaction-evidence-rpc.js';

const txHash = `0x${'aa'.repeat(32)}`;
const blockHash = `0x${'bb'.repeat(32)}`;
const from = `0x${'11'.repeat(20)}`;
const to = `0x${'22'.repeat(20)}`;
function result(method: string, chainId: number) {
  if (method === 'eth_chainId') return `0x${chainId.toString(16)}`;
  if (method === 'eth_getTransactionReceipt') return { transactionHash: txHash, blockHash, blockNumber: '0x2a', status: '0x1', logs: [] };
  if (method === 'eth_getBlockByNumber') return { hash: blockHash, number: '0x2a', transactions: [txHash] };
  if (method === 'eth_getTransactionByHash') return { hash: txHash, chainId: `0x${chainId.toString(16)}`, from, to,
    value: '0x1', input: '0x', type: '0x2', blockNumber: '0x2a', blockHash };
  assert.fail('Unexpected method');
}
for (const chainId of [300, 312, 324, 8022833]) {
  test(`default provider collects explicit original chain ${chainId} with exactly 8 bounded HTTP requests`, async (t) => {
    const calls: { url: unknown; body: any }[] = [];
    t.mock.method(globalThis, 'fetch', async (url: unknown, init: RequestInit) => {
      assert.equal(init.redirect, 'error'); assert.equal(init.method, 'POST');
      assert.ok(init.signal instanceof AbortSignal); assert.equal(init.signal.aborted, false);
      assert.deepEqual(init.headers, { 'content-type': 'application/json' });
      const body = JSON.parse(String(init.body)); calls.push({ url, body });
      return new Response(JSON.stringify({ jsonrpc: '2.0', id: body.id, result: result(body.method, chainId) }));
    });
    const response = await new ZkSyncWalletProvider().getTransactionEvidence({ chainId, txHash });
    const expectedUrl = chainId === 8022833 ? OS_EVM_PAYMENT_READONLY_SOURCE.rpcUrl
      : listBuiltinChains().find((chain) => chain.chainId === chainId)!.rpcUrl;
    assert.equal(calls.length, 8); assert.ok(calls.every((call) => call.url === expectedUrl));
    assert.deepEqual(calls.map((call) => call.body.id), [1,2,3,4,5,6,7,8]);
    assert.deepEqual(calls.map((call) => call.body.method), ['eth_chainId', 'eth_getTransactionReceipt', 'eth_getBlockByNumber',
      'eth_chainId', 'eth_getTransactionByHash', 'eth_chainId', 'eth_getTransactionReceipt', 'eth_getBlockByNumber']);
    assert.equal(response.evidence.observation.chainId, chainId); assert.equal(response.paymentVerified, false);
    assert.equal(response.finality, 'not-assessed'); assert.equal(response.resubmissionAllowed, false);
    assert.deepEqual(listBuiltinChains().map((chain) => chain.chainId).sort((a,b) => a-b), [300,312,324]);
    assert.throws(() => resolveChain(8022833)); // Read source does not register a writable/default chain.
  });
}
for (const chainId of [1, 11155111, -1, 0, 1.1, NaN]) {
  test(`unsupported evidence source ${chainId} does not fall back or touch HTTP`, async (t) => {
    const fetch = t.mock.method(globalThis, 'fetch', async () => assert.fail('Must not fetch'));
    await assert.rejects(() => new ZkSyncWalletProvider().getTransactionEvidence({ chainId, txHash }),
      { code: 'WORKFLOW_EVIDENCE_CHAIN_UNSUPPORTED' }); assert.equal(fetch.mock.callCount(), 0);
  });
}
for (const method of ['eth_sendRawTransaction', 'eth_sendTransaction', 'eth_sign', 'eth_estimateGas', 'eth_getLogs']) {
  test(`transport refuses ${method} before HTTP`, async (t) => {
    const fetch = t.mock.method(globalThis, 'fetch', async () => assert.fail('Must not fetch'));
    await assert.rejects(() => createTransactionEvidenceRpc('https://fixture.invalid').send(method, []),
      { code: 'WORKFLOW_EVIDENCE_METHOD_FORBIDDEN' }); assert.equal(fetch.mock.callCount(), 0);
  });
}
const badResponses: Record<string, (id: number) => Response> = {
  http: () => new Response('private-fixture', { status: 503 }),
  json: () => new Response('private-fixture'),
  null: () => Response.json(null),
  array: () => Response.json([]),
  version: (id) => Response.json({ jsonrpc: '1.0', id, result: '0x1' }),
  id: () => Response.json({ jsonrpc: '2.0', id: '1', result: '0x1' }),
  missing: (id) => Response.json({ jsonrpc: '2.0', id }),
  error: (id) => Response.json({ jsonrpc: '2.0', id, error: { message: 'private-fixture' } }),
  resultAndError: (id) => Response.json({ jsonrpc: '2.0', id, result: null, error: 'private-fixture' })
};
for (const [name, response] of Object.entries(badResponses)) {
  test(`HTTP/JSON-RPC ${name} is sanitized without retry`, async (t) => {
    const fetch = t.mock.method(globalThis, 'fetch', async (_url: unknown, init: RequestInit) => response(JSON.parse(String(init.body)).id));
    await assert.rejects(() => createTransactionEvidenceRpc('https://secret-fixture@fixture.invalid').send('eth_chainId', []),
      (error: unknown) => {
        assert.equal((error as any).code, 'WORKFLOW_EVIDENCE_QUERY_FAILED');
        assert.doesNotMatch(JSON.stringify(error) + String(error), /private-fixture|secret-fixture/); return true;
      });
    assert.equal(fetch.mock.callCount(), 1);
  });
}
test('fetch/timeout errors never leak endpoint/adapter text or trigger retries', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('https://secret-fixture@fixture.invalid'); });
  await assert.rejects(() => new ZkSyncWalletProvider().getTransactionEvidence({ chainId: 8022833, txHash }), (error: unknown) => {
    assert.equal((error as any).code, 'WORKFLOW_RECEIPT_QUERY_FAILED');
    assert.doesNotMatch(String(error), /secret-fixture/); return true;
  }); assert.equal(fetch.mock.callCount(), 1);
});
test('wrong actual network stops the public source after its first HTTP request', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ jsonrpc: '2.0', id: 1, result: '0x138' }));
  await assert.rejects(() => new ZkSyncWalletProvider().getTransactionEvidence({ chainId: 8022833, txHash }),
    { code: 'WORKFLOW_RECEIPT_CHAIN_MISMATCH' }); assert.equal(fetch.mock.callCount(), 1);
});
test('15 second timeout is configured once per bounded request', async (t) => {
  const signal = AbortSignal.abort();
  const timeout = t.mock.method(AbortSignal, 'timeout', (ms: number) => { assert.equal(ms, 15_000); return signal; });
  t.mock.method(globalThis, 'fetch', async (_url: unknown, init: RequestInit) => {
    assert.equal(init.signal, signal); return Response.json({ jsonrpc: '2.0', id: 1, result: '0x1' });
  });
  assert.equal(await createTransactionEvidenceRpc('https://fixture.invalid').send('eth_chainId', []), '0x1');
  assert.equal(timeout.mock.callCount(), 1);
});
