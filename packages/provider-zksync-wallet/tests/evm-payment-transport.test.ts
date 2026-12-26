import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { createLocalWorkflowExecutionStore, listBuiltinChains, planWorkflowRecovery,
  type LocalWorkflowPaymentAction } from '@zk-agent/agent-core';
import { Transaction, type TransactionLike, type TransactionRequest } from 'ethers';

import { buildUnsignedEvmPayment } from '../src/evm-payment-candidate.js';
import { submitProtectedEvmPayment } from '../src/evm-payment-submission.js';
import { createEvmPaymentTransport } from '../src/evm-payment-transport.js';
import { candidateInput, candidateRequest } from './fixtures/evm-workflow-input.js';

const rpcUrl = 'https://fixture.invalid/rpc?token=SYNTHETIC_ENDPOINT_SECRET';
const secret = 'SYNTHETIC_PRIVATE_ERROR';
const address = `0x${'11'.repeat(20)}`;
const hash = `0x${'aa'.repeat(32)}`;
const raw = '0x02abcd';
const failure = (code: string) => (error: unknown) => {
  assert.ok(error instanceof Error && 'code' in error);
  assert.equal(error.code, code);
  const printed = `${String(error)} ${error.stack} ${JSON.stringify(error)}`;
  for (const value of [secret, 'SYNTHETIC_ENDPOINT_SECRET', rpcUrl, raw]) assert.ok(!printed.includes(value));
  return true;
};

test('construction is inert; every method sends one exact JSON-RPC request and network is never cached', async () => {
  const calls: { url: string; body: { id: number; method: string; params: unknown[] } }[] = [];
  const results = ['0x7a6b31', '0x', '0x0', '0xffff', hash, '0x138'];
  const transport = createEvmPaymentTransport({ rpcUrl, fetch: async (url, init) => {
    assert.equal(init?.method, 'POST'); assert.equal(init.redirect, 'error');
    assert.equal(init.credentials, 'omit'); assert.equal(init.cache, 'no-store');
    assert.deepEqual(init.headers, { 'content-type': 'application/json' });
    assert.ok(init.signal instanceof AbortSignal && !init.signal.aborted);
    const body = JSON.parse(String(init.body)); calls.push({ url: String(url), body });
    assert.equal(body.jsonrpc, '2.0');
    return Response.json({ jsonrpc: '2.0', id: body.id, result: results[calls.length - 1] });
  } });
  assert.equal(calls.length, 0);
  assert.deepEqual(await transport.getNetwork(), { chainId: 8022833n });
  assert.equal(await transport.getCode(address, 'pending'), '0x');
  assert.equal(await transport.getTransactionCount(address, 'pending'), 0);
  assert.equal(await transport.getBalance(address, 'pending'), 65535n);
  assert.deepEqual(await transport.broadcastTransaction(raw), { hash });
  assert.deepEqual(await transport.getNetwork(), { chainId: 312n });
  assert.ok(calls.every((call) => call.url === rpcUrl));
  assert.deepEqual(calls.map((call) => call.body.id), [1,2,3,4,5,6]);
  assert.deepEqual(calls.map((call) => [call.body.method, call.body.params]), [
    ['eth_chainId', []], ['eth_getCode', [address, 'pending']],
    ['eth_getTransactionCount', [address, 'pending']], ['eth_getBalance', [address, 'pending']],
    ['eth_sendRawTransaction', [raw]], ['eth_chainId', []]
  ]);
  assert.deepEqual(Object.keys(transport).sort(),
    ['broadcastTransaction', 'getBalance', 'getCode', 'getNetwork', 'getTransactionCount']);
});

for (const url of ['', 'not a URL', 'http://fixture.invalid', 'file:///tmp/fixture',
  'https://name:password@fixture.invalid', 'https://fixture.invalid/#fragment']) {
  test(`invalid endpoint ${url.split(':')[0] || 'empty'} is refused without fetching`, () => {
    let calls = 0;
    assert.throws(() => createEvmPaymentTransport({ rpcUrl: url, fetch: async () => {
      calls++; assert.fail('No fetch');
    } }), failure('EVM_PAYMENT_TRANSPORT_INPUT_INVALID'));
    assert.equal(calls, 0);
  });
}

test('neither missing dependencies nor ambient global fetch is used', (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => assert.fail('No ambient fetch'));
  for (const input of [undefined, {}, { rpcUrl }, { rpcUrl, fetch: null }, { fetch: globalThis.fetch }]) {
    assert.throws(() => createEvmPaymentTransport(input as never), failure('EVM_PAYMENT_TRANSPORT_INPUT_INVALID'));
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('source and fetch are captured synchronously, including later mutation during HTTP', async () => {
  let calls = 0;
  const options = { rpcUrl, fetch: (async (url, init) => {
    calls++; assert.equal(String(url), rpcUrl);
    options.rpcUrl = 'https://changed.invalid';
    options.fetch = async () => assert.fail('Must retain original fetch');
    const body = JSON.parse(String(init?.body));
    return Response.json({ jsonrpc: '2.0', id: body.id, result: '0x138' });
  }) as typeof fetch };
  const transport = createEvmPaymentTransport(options);
  options.rpcUrl = 'https://changed-before-call.invalid';
  await transport.getNetwork(); await transport.getNetwork();
  assert.equal(calls, 2);
});

for (const [label, invoke] of Object.entries({
  'invalid address': (t: ReturnType<typeof createEvmPaymentTransport>) => t.getCode('0x123', 'pending'),
  'latest block': (t: ReturnType<typeof createEvmPaymentTransport>) => t.getTransactionCount(address, 'latest' as never),
  'numeric block': (t: ReturnType<typeof createEvmPaymentTransport>) => t.getBalance(address, 1 as never),
  'empty raw bytes': (t: ReturnType<typeof createEvmPaymentTransport>) => t.broadcastTransaction('0x'),
  'odd raw bytes': (t: ReturnType<typeof createEvmPaymentTransport>) => t.broadcastTransaction('0xabc'),
  'nonhex raw bytes': (t: ReturnType<typeof createEvmPaymentTransport>) => t.broadcastTransaction('0xsecret')
})) {
  test(`${label} is rejected before HTTP`, async () => {
    let calls = 0;
    const transport = createEvmPaymentTransport({ rpcUrl, fetch: async () => { calls++; assert.fail('No fetch'); } });
    await assert.rejects(invoke(transport), failure('EVM_PAYMENT_TRANSPORT_INPUT_INVALID'));
    assert.equal(calls, 0);
  });
}

const invalidEnvelopes: Record<string, (id: number) => Response> = {
  HTTP: () => new Response(secret, { status: 503 }),
  JSON: () => new Response(secret),
  null: () => Response.json(null),
  batch: () => Response.json([]),
  version: (id) => Response.json({ jsonrpc: '1.0', id, result: hash }),
  'string ID': (id) => Response.json({ jsonrpc: '2.0', id: String(id), result: hash }),
  'mismatched ID': (id) => Response.json({ jsonrpc: '2.0', id: id + 1, result: hash }),
  missing: (id) => Response.json({ jsonrpc: '2.0', id }),
  'already known': (id) => Response.json({ jsonrpc: '2.0', id, error: { code: -32000, message: `already known ${secret}` } }),
  'nonce too low': (id) => Response.json({ jsonrpc: '2.0', id, error: { code: -32000, message: `nonce too low ${secret}` } }),
  'result and error': (id) => Response.json({ jsonrpc: '2.0', id, result: hash, error: null })
};
for (const [label, response] of Object.entries(invalidEnvelopes)) {
  test(`${label} response is sanitized and never retried, including broadcast`, async () => {
    let calls = 0;
    const transport = createEvmPaymentTransport({ rpcUrl, fetch: async (_url, init) => {
      calls++; return response(JSON.parse(String(init?.body)).id);
    } });
    await assert.rejects(transport.broadcastTransaction(raw), failure('EVM_PAYMENT_TRANSPORT_FAILED'));
    assert.equal(calls, 1);
  });
}

for (const value of [null, 0, '0x', '0x00', '0x01', '-0x1', '123', `0x1${'0'.repeat(64)}`]) {
  test(`malformed/out-of-range quantity ${String(value).slice(0, 12)} is refused for all numeric reads`, async () => {
    let calls = 0;
    const transport = createEvmPaymentTransport({ rpcUrl, fetch: async (_url, init) => {
      calls++; return Response.json({ jsonrpc: '2.0', id: JSON.parse(String(init?.body)).id, result: value });
    } });
    await assert.rejects(transport.getNetwork(), failure('EVM_PAYMENT_TRANSPORT_FAILED'));
    await assert.rejects(transport.getTransactionCount(address, 'pending'), failure('EVM_PAYMENT_TRANSPORT_FAILED'));
    await assert.rejects(transport.getBalance(address, 'pending'), failure('EVM_PAYMENT_TRANSPORT_FAILED'));
    assert.equal(calls, 3);
  });
}

test('zero chain, unsafe nonce and invalid code/hash are not coerced', async () => {
  for (const value of [null, 0, {}, '0x0', '0xgg', '0x1', '0x20000000000000']) {
    const transport = createEvmPaymentTransport({ rpcUrl, fetch: async (_url, init) => {
      return Response.json({ jsonrpc: '2.0', id: JSON.parse(String(init?.body)).id, result: value });
    } });
    await assert.rejects(transport.broadcastTransaction(raw), failure('EVM_PAYMENT_TRANSPORT_FAILED'));
    if (value !== '0x20000000000000') await assert.rejects(transport.getCode(address, 'pending'), failure('EVM_PAYMENT_TRANSPORT_FAILED'));
    if (value === '0x0') await assert.rejects(transport.getNetwork(), failure('EVM_PAYMENT_TRANSPORT_FAILED'));
    if (value === '0x20000000000000') await assert.rejects(transport.getTransactionCount(address, 'pending'), failure('EVM_PAYMENT_TRANSPORT_FAILED'));
  }
});

test('canonical max uint256 and safe integer nonce round-trip without precision loss', async () => {
  const transport = createEvmPaymentTransport({ rpcUrl, fetch: async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    return Response.json({ jsonrpc: '2.0', id: body.id,
      result: body.method === 'eth_getTransactionCount' ? '0x1fffffffffffff' : `0x${'F'.repeat(64)}` });
  } });
  assert.equal(await transport.getTransactionCount(address, 'pending'), Number.MAX_SAFE_INTEGER);
  assert.equal(await transport.getBalance(address, 'pending'), (1n << 256n) - 1n);
});

test('HTTP abort deadline is explicit and abort/rejection never triggers retry or data leakage', async (t) => {
  const timeout = t.mock.method(AbortSignal, 'timeout', (ms: number) => {
    assert.equal(ms, 15_000); return AbortSignal.abort(new Error(secret));
  });
  let calls = 0;
  const transport = createEvmPaymentTransport({ rpcUrl, fetch: async (_url, init) => {
    calls++; init?.signal?.throwIfAborted(); throw new Error(secret);
  } });
  await assert.rejects(transport.broadcastTransaction(raw), failure('EVM_PAYMENT_TRANSPORT_FAILED'));
  assert.equal(calls, 1); assert.equal(timeout.mock.callCount(), 1);
});

test('ordinary network/body failures are sanitized without retry', async () => {
  for (const fetch of [
    (async () => { throw new Error(`${secret} ${rpcUrl} ${raw}`); }) as typeof globalThis.fetch,
    (async () => new Response(new ReadableStream({ start(controller) { controller.error(new Error(secret)); } }))) as typeof globalThis.fetch
  ]) {
    const transport = createEvmPaymentTransport({ rpcUrl, fetch });
    await assert.rejects(transport.broadcastTransaction(raw), failure('EVM_PAYMENT_TRANSPORT_FAILED'));
  }
});

async function isolated(run: () => Promise<void>) {
  const keys = ['ZK_AGENT_STORAGE_DIR', 'HOME', 'ZK_AGENT_ENFORCE_TEST_STORAGE'] as const;
  const saved = keys.map((key) => process.env[key]);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-payment-http-'));
  const ambientFetch = globalThis.fetch;
  process.env.ZK_AGENT_STORAGE_DIR = root; process.env.HOME = root;
  process.env.ZK_AGENT_ENFORCE_TEST_STORAGE = '1';
  globalThis.fetch = async () => assert.fail('No real network');
  try { await run(); } finally {
    for (const [index, key] of keys.entries()) {
      if (saved[index] === undefined) delete process.env[key]; else process.env[key] = saved[index];
    }
    globalThis.fetch = ambientFetch;
    fs.rmSync(root, { recursive: true, force: true });
  }
}

async function integrationFixture(token: boolean) {
  const payment = candidateInput(token);
  const signed = Transaction.from(buildUnsignedEvmPayment(payment).unsignedSerialized);
  // Public synthetic signature only, no private key or actual signing operation.
  signed.signature = { r: '0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798',
    s: `0x${'22'.repeat(32)}`, yParity: 0 };
  payment.from = signed.from!;
  const request = candidateRequest(payment); request.requestId = 'e26-http-fixture';
  const action: LocalWorkflowPaymentAction = { ...structuredClone(request), phase: 'goal',
    approvalReference: `approval-v1:${'ab'.repeat(32)}`, execution: { accountKind: 'eoa', profile: null,
      executionAddress: payment.from, encoding: payment.capability.encoding } };
  const store = createLocalWorkflowExecutionStore(); await store.createRequest(request);
  const signer = {
    async getAddress() { return payment.from; },
    async signTransaction(transaction: TransactionRequest) {
      const { from, ...fields } = transaction; assert.equal(from, payment.from);
      assert.equal(Transaction.from(fields as TransactionLike<string>).unsignedSerialized, signed.unsignedSerialized);
      assert.equal((await store.inspect(request.requestId))?.state, 'submitting');
      return signed.serialized;
    }
  };
  return { payment, request, action, signed, store, signer };
}

for (const token of [false, true]) {
  for (const fault of ['none', 'broadcast-error', 'hash-mismatch', 'chain-changed'] as const) {
    test(`${token ? 'ERC20' : 'native'} durable submission through HTTP adapter: ${fault}`, async () => isolated(async () => {
      const f = await integrationFixture(token);
      const calls: string[] = []; let broadcasts = 0; let chainReads = 0;
      const transport = createEvmPaymentTransport({ rpcUrl, fetch: async (url, init) => {
        assert.equal(String(url), rpcUrl);
        const inspection = await f.store.inspect(f.request.requestId);
        assert.equal(inspection?.state, 'submitting'); assert.equal(inspection.locked, true);
        const body = JSON.parse(String(init?.body)); calls.push(body.method);
        assert.equal(body.id, calls.length);
        let result: unknown;
        switch (body.method) {
          case 'eth_chainId':
            chainReads++; result = fault === 'chain-changed' && chainReads === 2 ? '0x138' : '0x7a6b31'; break;
          case 'eth_getCode': result = '0x'; break;
          case 'eth_getTransactionCount': result = '0x0'; break;
          case 'eth_getBalance': result = '0xffffffffffffffff'; break;
          case 'eth_sendRawTransaction':
            broadcasts++; assert.deepEqual(body.params, [f.signed.serialized]);
            if (fault === 'broadcast-error') throw new Error(`${secret} ${f.signed.serialized}`);
            result = fault === 'hash-mismatch' ? hash : f.signed.hash; break;
          default: assert.fail('No other RPC method is allowed');
        }
        if (body.method !== 'eth_chainId' && body.method !== 'eth_sendRawTransaction') {
          assert.deepEqual(body.params, [f.payment.from, 'pending']);
        }
        return Response.json({ jsonrpc: '2.0', id: body.id, result });
      } });
      const input = { request: f.request, action: f.action, payment: f.payment, broadcast: true as const };
      const dependencies = { executionStore: f.store, signer: f.signer, transport };
      if (fault === 'none') {
        const result = await submitProtectedEvmPayment(input, dependencies);
        assert.equal(result.txHash, f.signed.hash); assert.equal(result.paymentVerified, false);
        assert.equal(result.authorizationVerified, false); assert.equal(result.resubmissionAllowed, false);
        assert.equal((await f.store.inspect(f.request.requestId))?.txHash, f.signed.hash);
      } else {
        await assert.rejects(submitProtectedEvmPayment(input, dependencies), failure('WORKFLOW_EXECUTION_UNCERTAIN'));
        const execution = await f.store.inspect(f.request.requestId);
        assert.equal(execution?.state, 'unknown'); assert.equal(execution.txHash, undefined);
        let queries = 0;
        const recovery = await planWorkflowRecovery({ requestId: f.request.requestId, queryReceipt: true }, {
          executionStore: f.store, getTransactionReceipt: async () => { queries++; assert.fail('No original hash'); }
        });
        assert.equal(recovery.status, 'manual-review'); assert.equal(queries, 0);
        assert.equal(recovery.resubmissionAllowed, false);
      }
      assert.equal(broadcasts, fault === 'chain-changed' ? 0 : 1);
      assert.deepEqual(calls, ['eth_chainId', 'eth_getCode', 'eth_getTransactionCount',
        'eth_getBalance', 'eth_chainId', ...(fault === 'chain-changed' ? [] : ['eth_sendRawTransaction'])]);
      const previousCalls = [...calls];
      await assert.rejects(submitProtectedEvmPayment(input, { ...dependencies, executionStore: createLocalWorkflowExecutionStore() }),
        failure(fault === 'none' ? 'WORKFLOW_GOAL_ALREADY_SUBMITTED' : 'WORKFLOW_EXECUTION_UNCERTAIN'));
      assert.deepEqual(calls, previousCalls);
      assert.deepEqual(listBuiltinChains().map((chain) => chain.chainId).sort((a,b) => a-b), [300,312,324]);
    }));
  }
}
