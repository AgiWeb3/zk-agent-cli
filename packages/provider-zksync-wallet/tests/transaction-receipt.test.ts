import assert from 'node:assert/strict';
import test from 'node:test';

import { Provider } from 'zksync-ethers';
import { ZkSyncWalletProvider } from '../src/provider.js';
import { readTransactionReceipt } from '../src/transaction-receipt.js';

const txHash = `0x${'aa'.repeat(32)}`;
const blockHash = `0x${'bb'.repeat(32)}`;
const query = { chainId: 300, txHash };
const rawReceipt = () => ({ transactionHash: txHash, blockHash, blockNumber: '0x14000000000000a', status: '0x1' });
const rawBlock = () => ({ hash: blockHash, number: rawReceipt().blockNumber, transactions: [txHash] });
function rpc(overrides: Record<string, unknown> = {}) {
  const calls: { method: string; params: unknown[] }[] = [];
  return { calls, async send(method: string, params: unknown[]) {
    calls.push({ method, params });
    if (Object.hasOwn(overrides, method)) return overrides[method];
    if (method === 'eth_chainId') return '0x12c';
    if (method === 'eth_getTransactionReceipt') return rawReceipt();
    if (method === 'eth_getBlockByNumber') return rawBlock();
    throw new Error('Unexpected RPC method');
  } };
}

for (const status of ['0x0', '0x1']) {
  test(`receipt ${status} validates chain/hash/block and preserves large block numbers`, async () => {
    const stub = rpc({ eth_getTransactionReceipt: { ...rawReceipt(), status } });
    const result = await readTransactionReceipt(query, stub);
    assert.deepEqual(result, { ...query, receipt: { txHash, blockHash,
      blockNumber: BigInt(rawReceipt().blockNumber).toString(), status: status === '0x1' ? 'success' : 'reverted', canonical: true } });
    assert.deepEqual(stub.calls, [{ method: 'eth_chainId', params: [] },
      { method: 'eth_getTransactionReceipt', params: [txHash] },
      { method: 'eth_getBlockByNumber', params: [rawReceipt().blockNumber, false] }]);
  });
}

test('null receipt is only not-found, without waiting or querying a block', async () => {
  const stub = rpc({ eth_getTransactionReceipt: null });
  assert.deepEqual(await readTransactionReceipt(query, stub), { ...query, receipt: null });
  assert.equal(stub.calls.length, 2);
});

test('wrong actual RPC network refuses before querying a receipt', async () => {
  const stub = rpc({ eth_chainId: '0x144' });
  await assert.rejects(() => readTransactionReceipt(query, stub), { code: 'WORKFLOW_RECEIPT_CHAIN_MISMATCH' });
  assert.equal(stub.calls.length, 1);
});

for (const block of [null, { ...rawBlock(), hash: `0x${'cc'.repeat(32)}` }, { ...rawBlock(), transactions: [] }]) {
  test(`noncanonical or missing block never implies successful reconciliation: ${JSON.stringify(block)}`, async () => {
    const result = await readTransactionReceipt(query, rpc({ eth_getBlockByNumber: block }));
    assert.equal(result.receipt!.canonical, false);
  });
}

test('malformed RPC chain/receipt/block fields fail explicitly, not null or success', async () => {
  const cases = [{ eth_chainId: '0x012c' }, { eth_chainId: 300 }, { eth_getTransactionReceipt: undefined },
    ...[{ transactionHash: blockHash }, { transactionHash: undefined }, { status: '0x2' },
      { blockNumber: '0x00' }, { blockHash: null }, { blockNumber: null }, { status: 1 }]
      .map((value) => ({ eth_getTransactionReceipt: { ...rawReceipt(), ...value } })),
    ...[{ number: '0x1' }, { hash: undefined }, { transactions: [null] }, { transactions: [{}] }, { transactions: null }]
      .map((value) => ({ eth_getBlockByNumber: { ...rawBlock(), ...value } }))];
  for (const value of cases) await assert.rejects(() => readTransactionReceipt(query, rpc(value)), { code: 'WORKFLOW_RECEIPT_INVALID' });
});

test('transport failures at every read boundary stay errors without leaking raw text', async () => {
  for (const failed of ['eth_chainId', 'eth_getTransactionReceipt', 'eth_getBlockByNumber']) {
    const stub = rpc();
    await assert.rejects(() => readTransactionReceipt(query, { async send(method, params) {
      if (method === failed) throw new Error('private-rpc-error-text');
      return stub.send(method, params);
    } }), (error: any) => {
      assert.equal(error.code, 'WORKFLOW_RECEIPT_QUERY_FAILED');
      assert.doesNotMatch(String(error), /private-rpc-error-text/); return true;
    });
  }
});

test('wallet provider exposes the optional receipt reader without a wallet, signer or external network', async () => {
  const original = Provider.prototype.send;
  const stub = rpc();
  Provider.prototype.send = stub.send.bind(stub);
  try {
    const provider = new ZkSyncWalletProvider();
    assert.equal((await provider.getTransactionReceipt(query)).receipt!.canonical, true);
    await assert.rejects(() => provider.getTransactionReceipt({ ...query, chainId: 1 }), { code: 'WORKFLOW_RECEIPT_CHAIN_UNSUPPORTED' });
    assert.equal(stub.calls.length, 3);
  } finally { Provider.prototype.send = original; }
});


test('312 receipts use the new registry identity while legacy queries still reject a 312 RPC', async (t) => {
  const stub = rpc({ eth_chainId: '0x138' });
  t.mock.method(Provider.prototype, 'send', stub.send.bind(stub));
  const provider = new ZkSyncWalletProvider();
  const current = await provider.getTransactionReceipt({ ...query, chainId: 312 });
  assert.equal(current.chainId, 312);
  assert.equal(current.receipt!.canonical, true);
  assert.equal(stub.calls.length, 3);
  await assert.rejects(() => provider.getTransactionReceipt(query), { code: 'WORKFLOW_RECEIPT_CHAIN_MISMATCH' });
  assert.equal(stub.calls.length, 4);
  assert.equal(stub.calls[3].method, 'eth_chainId');
});
