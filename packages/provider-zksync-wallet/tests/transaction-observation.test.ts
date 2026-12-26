import assert from 'node:assert/strict';
import test from 'node:test';
import { Provider } from 'zksync-ethers';

import { ZkSyncWalletProvider } from '../src/provider.js';
import { readTransactionObservation } from '../src/transaction-observation.js';

const txHash = `0x${'aa'.repeat(32)}`;
const blockHash = `0x${'bb'.repeat(32)}`;
const query = { chainId: 300, txHash };
const rawTransaction = () => ({ hash: txHash, chainId: '0x12c', from: `0x${'11'.repeat(20)}`,
  to: `0x${'22'.repeat(20)}`, value: '0x20000000000001', input: '0x1234', type: '0x71',
  blockNumber: '0x20000000000001', blockHash, extra: 'private-sentinel', signature: 'private-sentinel' });
function rpc(transaction: unknown = rawTransaction(), chain: unknown = '0x12c') {
  const calls: { method: string; params: unknown[] }[] = [];
  return { calls, async send(method: string, params: unknown[]) {
    calls.push({ method, params });
    if (method === 'eth_chainId') return chain;
    if (method === 'eth_getTransactionByHash') return transaction;
    throw new Error('Unexpected non-read-only RPC method');
  } };
}

test('envelope RPC is two allowlisted reads; quantities preserve precision and extra fields are discarded', async () => {
  const stub = rpc();
  const result = await readTransactionObservation(query, stub);
  assert.deepEqual(result, { ...query, transaction: { txHash, from: rawTransaction().from, to: rawTransaction().to,
    value: '9007199254740993', input: '0x1234', type: '113', blockNumber: '9007199254740993', blockHash } });
  assert.deepEqual(stub.calls, [{ method: 'eth_chainId', params: [] }, { method: 'eth_getTransactionByHash', params: [txHash] }]);
  assert.doesNotMatch(JSON.stringify(result), /private-sentinel|signature|reserved/);
});

test('missing transaction returns explicit absence without a wait, signer, receipt or trace read', async () => {
  const stub = rpc(null);
  assert.deepEqual(await readTransactionObservation(query, stub), { ...query, transaction: null });
  assert.equal(stub.calls.length, 2);
});

test('pending transaction and missing legacy type remain explicit null, not invented inclusion/type', async () => {
  const raw: Record<string, unknown> = { ...rawTransaction(), blockNumber: null, blockHash: null };
  delete raw.type;
  const result = await readTransactionObservation(query, rpc(raw));
  assert.equal(result.transaction!.type, null);
  assert.equal(result.transaction!.blockNumber, null);
  assert.equal(result.transaction!.blockHash, null);
});

test('contract creation is represented as to=null, never rewritten to a payment target', async () => {
  assert.equal((await readTransactionObservation(query, rpc({ ...rawTransaction(), to: null }))).transaction!.to, null);
});

test('wrong RPC network fails before a transaction read', async () => {
  const stub = rpc(rawTransaction(), '0x144');
  await assert.rejects(() => readTransactionObservation(query, stub), { code: 'WORKFLOW_TRANSACTION_CHAIN_MISMATCH' });
  assert.equal(stub.calls.length, 1);
});

test('conflicting transaction chain is not accepted on an otherwise correct RPC', async () => {
  await assert.rejects(() => readTransactionObservation(query, rpc({ ...rawTransaction(), chainId: '0x144' })),
    { code: 'WORKFLOW_TRANSACTION_CHAIN_MISMATCH' });
});

const malformed: [string, unknown][] = [
  ['missing response', undefined], ['array response', []], ['scalar response', '0x'],
  ...Object.entries({ hash: blockHash, from: '0x1234', to: undefined, value: '0x00', input: '0x1',
    type: '113', blockNumber: undefined, blockHash: null, chainId: '0x012c' })
    .map(([field, value]): [string, unknown] => [field, { ...rawTransaction(), [field]: value }])
];
for (const [label, raw] of malformed) {
  test(`malformed ${label} is an error, never a missing transaction`, async () => {
    // Pass undefined through an explicit transport instead of the fixture default argument.
    const stub = rpc();
    await assert.rejects(() => readTransactionObservation(query, { send: (method, params) =>
      method === 'eth_getTransactionByHash' ? Promise.resolve(raw) : stub.send(method, params) }),
    { code: 'WORKFLOW_TRANSACTION_INVALID' });
  });
}

test('invalid query and malformed chain quantity fail before transaction lookup', async () => {
  for (const input of [{ chainId: 0, txHash }, { chainId: 300, txHash: '../replacement' }]) {
    const stub = rpc();
    await assert.rejects(() => readTransactionObservation(input, stub), { code: 'WORKFLOW_TRANSACTION_INVALID' });
    assert.equal(stub.calls.length, 0);
  }
  for (const chain of ['0x012c', 300, null]) {
    const stub = rpc(rawTransaction(), chain);
    await assert.rejects(() => readTransactionObservation(query, stub), { code: 'WORKFLOW_TRANSACTION_INVALID' });
    assert.equal(stub.calls.length, 1);
  }
});

for (const failed of ['eth_chainId', 'eth_getTransactionByHash']) {
  test(`transport failure at ${failed} is sanitized and not null`, async () => {
    const stub = rpc();
    await assert.rejects(() => readTransactionObservation(query, { async send(method, params) {
      if (method === failed) throw new Error('private-rpc-error-sentinel');
      return stub.send(method, params);
    } }), (error: any) => {
      assert.equal(error.code, 'WORKFLOW_TRANSACTION_QUERY_FAILED');
      assert.doesNotMatch(JSON.stringify(error) + String(error), /private-rpc-error-sentinel/);
      return true;
    });
  });
}

test('query identity is captured before awaiting the RPC network', async () => {
  const input = { ...query };
  const stub = rpc();
  const result = await readTransactionObservation(input, { async send(method, params) {
    if (method === 'eth_chainId') { input.chainId = 324; input.txHash = blockHash; }
    return stub.send(method, params);
  } });
  assert.deepEqual({ chainId: result.chainId, txHash: result.txHash }, query);
  assert.deepEqual(stub.calls[1].params, [txHash]);
});

test('default wallet provider exposes read-only envelopes and rejects unsupported chains without a signer', async () => {
  const original = Provider.prototype.send;
  const stub = rpc();
  Provider.prototype.send = stub.send.bind(stub);
  try {
    const provider = new ZkSyncWalletProvider();
    assert.equal((await provider.getTransaction(query)).transaction!.type, '113');
    await assert.rejects(() => provider.getTransaction({ ...query, chainId: 1 }), { code: 'WORKFLOW_TRANSACTION_CHAIN_UNSUPPORTED' });
    assert.equal(stub.calls.length, 2);
  } finally { Provider.prototype.send = original; }
});


test('312 envelopes retain both RPC and transaction chain checks independently of legacy 300', async (t) => {
  let transaction = { ...rawTransaction(), chainId: '0x138' };
  const stub = rpc(transaction, '0x138');
  t.mock.method(Provider.prototype, 'send', (method: string, params: unknown[]) =>
    method === 'eth_getTransactionByHash' ? Promise.resolve(transaction) : stub.send(method, params));
  const provider = new ZkSyncWalletProvider();
  const current = await provider.getTransaction({ ...query, chainId: 312 });
  assert.equal(current.chainId, 312);
  assert.equal(current.transaction!.type, '113');
  await assert.rejects(() => provider.getTransaction(query), { code: 'WORKFLOW_TRANSACTION_CHAIN_MISMATCH' });
  transaction = rawTransaction();
  await assert.rejects(() => provider.getTransaction({ ...query, chainId: 312 }), { code: 'WORKFLOW_TRANSACTION_CHAIN_MISMATCH' });
});
