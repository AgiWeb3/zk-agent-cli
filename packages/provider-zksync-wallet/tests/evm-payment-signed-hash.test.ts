import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { createLocalWorkflowExecutionStore, planWorkflowRecovery,
  type LocalWorkflowPaymentAction, type WorkflowExecutionStore } from '@zk-agent/agent-core';
import { Transaction, type TransactionLike, type TransactionRequest } from 'ethers';
import { buildUnsignedEvmPayment } from '../src/evm-payment-candidate.js';
import { submitProtectedEvmPayment, type ProtectedEvmPaymentInput } from '../src/evm-payment-submission.js';
import { createEvmPaymentTransport } from '../src/evm-payment-transport.js';
import { readTransactionEvidence } from '../src/transaction-evidence.js';
import { candidateInput, candidateRequest } from './fixtures/evm-workflow-input.js';

const secret = 'SYNTHETIC_RPC_SIGNER_SECRET';
const rpcUrl = 'https://fixture.invalid/?token=SYNTHETIC_ENDPOINT_SECRET';
const otherHash = `0x${'bb'.repeat(32)}`;
const code = (expected: string) => (error: unknown) => error instanceof Error && 'code' in error && error.code === expected;
async function isolated(run: (root: string) => Promise<void>) {
  const keys = ['ZK_AGENT_STORAGE_DIR','HOME','ZK_AGENT_ENFORCE_TEST_STORAGE'] as const;
  const saved = keys.map((key) => process.env[key]); const fetch = globalThis.fetch;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-v3-payment-'));
  process.env.ZK_AGENT_STORAGE_DIR = root; process.env.HOME = root; process.env.ZK_AGENT_ENFORCE_TEST_STORAGE = '1';
  globalThis.fetch = async () => assert.fail('No real network');
  try { await run(root); } finally {
    for (const [i,key] of keys.entries()) { if (saved[i] === undefined) delete process.env[key]; else process.env[key] = saved[i]; }
    globalThis.fetch = fetch; fs.rmSync(root, { recursive: true, force: true });
  }
}
async function fixture(token: boolean, version: 2 | 3 = 3) {
  const payment = candidateInput(token);
  const signed = Transaction.from(buildUnsignedEvmPayment(payment).unsignedSerialized);
  // Fixed public synthetic signature: no private key or signing algorithm.
  signed.signature = { r: '0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798',
    s: `0x${'22'.repeat(32)}`, yParity: 0 };
  payment.from = signed.from!;
  const request = candidateRequest(payment); request.requestId = 'v3-injected-payment';
  const action: LocalWorkflowPaymentAction = { ...structuredClone(request), phase: 'goal',
    approvalReference: `approval-v1:${'ab'.repeat(32)}`, execution: { accountKind: 'eoa', profile: null,
      executionAddress: payment.from, encoding: payment.capability.encoding } };
  const store = createLocalWorkflowExecutionStore();
  await (version === 3 ? store.createSignedHashRequest(request) : store.createRequest(request));
  const signer = { async getAddress() { return payment.from; }, async signTransaction(tx: TransactionRequest) {
    const { from, ...fields } = tx; assert.equal(from, payment.from);
    assert.equal(Transaction.from(fields as TransactionLike<string>).unsignedSerialized, signed.unsignedSerialized);
    assert.equal((await store.inspect(request.requestId))?.txHash, undefined);
    return signed.serialized;
  } };
  const input: ProtectedEvmPaymentInput = { request, action, payment, broadcast: true, signedHashBeforeBroadcast: true };
  return { input, store, signer, signed };
}

for (const token of [false,true]) {
  for (const fault of ['none','broadcast-error','ack-mismatch','chain-changed','contract-sender','nonce-changed','low-balance','bad-signature','signer-error'] as const) {
    test(`v3 ${token ? 'ERC20' : 'native'} exact-byte HTTP submission and original-hash recovery: ${fault}`, async () => isolated(async (root) => {
      const f = await fixture(token); const calls: string[] = []; let broadcasts = 0; let chainReads = 0; let signatures = 0;
      const inspect = () => createLocalWorkflowExecutionStore().inspect(f.input.request.requestId);
      if (fault === 'bad-signature') f.signer.signTransaction = async () => '0xdead';
      if (fault === 'signer-error') f.signer.signTransaction = async () => { throw new Error(secret); };
      const sign = f.signer.signTransaction;
      f.signer.signTransaction = async (tx) => { signatures++; return sign(tx); };
      const transport = createEvmPaymentTransport({ rpcUrl, fetch: async (_url, init) => {
        const body = JSON.parse(String(init?.body)); calls.push(body.method);
        const record = await inspect(); assert.equal(record?.state, 'submitting'); assert.equal(record.locked, true);
        assert.equal(record.txHash, calls.length >= 5 ? f.signed.hash : undefined);
        let result: unknown;
        switch (body.method) {
          case 'eth_chainId': chainReads++; result = fault === 'chain-changed' && chainReads === 2 ? '0x138' : '0x7a6b31'; break;
          case 'eth_getCode': result = fault === 'contract-sender' ? '0xef0100' : '0x'; break;
          case 'eth_getTransactionCount': result = fault === 'nonce-changed' ? '0x1' : '0x0'; break;
          case 'eth_getBalance': result = fault === 'low-balance' ? '0x0' : '0xffffffffffffffff'; break;
          case 'eth_sendRawTransaction':
            broadcasts++; assert.deepEqual(body.params, [f.signed.serialized]);
            if (fault === 'broadcast-error') throw new Error(`${secret} ${f.signed.serialized}`);
            result = fault === 'ack-mismatch' ? otherHash : f.signed.hash; break;
          default: assert.fail('Unexpected write-path method');
        }
        return Response.json({ jsonrpc: '2.0', id: body.id, result });
      } });
      const dependencies = { executionStore: f.store, signer: f.signer, transport };
      if (fault === 'none') {
        const result = await submitProtectedEvmPayment(f.input, dependencies);
        assert.equal(result.txHash, f.signed.hash); assert.equal(result.authorizationVerified, false);
        assert.equal(result.assetIdentityVerified, false); assert.equal(result.paymentVerified, false);
        assert.equal(result.finality, 'not-assessed'); assert.equal(result.resubmissionAllowed, false);
      } else {
        await assert.rejects(submitProtectedEvmPayment(f.input, dependencies), (error: unknown) => {
          assert.ok(code('WORKFLOW_EXECUTION_UNCERTAIN')(error));
          for (const text of [secret, f.signed.serialized, 'SYNTHETIC_ENDPOINT_SECRET']) assert.ok(!JSON.stringify(error).includes(text));
          return true;
        });
      }
      const record = await inspect(); assert.equal(record?.schemaVersion, 3);
      const hasHash = ['none','broadcast-error','ack-mismatch','chain-changed'].includes(fault);
      assert.equal(record.txHash, hasHash ? f.signed.hash : undefined);
      assert.equal(record.state, fault === 'none' ? 'submitted' : 'unknown');
      assert.equal(broadcasts, ['none','broadcast-error','ack-mismatch'].includes(fault) ? 1 : 0);
      const file = path.join(root, 'workflow-executions', `${f.input.request.requestId}.goal.json`);
      const before = fs.readFileSync(file); let receiptReads = 0;
      const recovery = await planWorkflowRecovery({ requestId: f.input.request.requestId, queryReceipt: true }, {
        executionStore: createLocalWorkflowExecutionStore(), getTransactionReceipt: async (query) => {
          receiptReads++; assert.deepEqual(query, { chainId: 8022833, txHash: f.signed.hash }); return { ...query, receipt: null };
        }
      });
      assert.equal(receiptReads, hasHash ? 1 : 0);
      assert.equal(recovery.status, hasHash ? 'receipt-not-found' : 'manual-review');
      assert.equal(recovery.resubmissionAllowed, false); assert.deepEqual(fs.readFileSync(file), before);
      const savedCalls = [...calls]; const savedSignatures = signatures;
      await assert.rejects(submitProtectedEvmPayment(f.input, { ...dependencies, executionStore: createLocalWorkflowExecutionStore() }),
        code(fault === 'none' ? 'WORKFLOW_GOAL_ALREADY_SUBMITTED' : 'WORKFLOW_EXECUTION_UNCERTAIN'));
      assert.deepEqual(calls, savedCalls); assert.equal(signatures, savedSignatures);
    }));
  }
}

for (const token of [false,true]) test(`v3 ${token ? 'ERC20' : 'native'} unknown hash feeds complete evidence without changing the journal`, async () => isolated(async (root) => {
  const f = await fixture(token);
  await assert.rejects(f.store.executeWithSignedHash(f.input.request, f.input.action, async (context) => {
    await context.persistSignedTransactionHash(f.signed.hash!); throw new Error('SYNTHETIC_ACCEPTED_NO_ACK');
  }));
  const file = path.join(root, 'workflow-executions', `${f.input.request.requestId}.goal.json`); const before = fs.readFileSync(file);
  let reads = 0; const blockHash = `0x${'cc'.repeat(32)}`;
  const tx = f.signed; const topic = (a: string) => `0x${a.slice(2).padStart(64,'0')}`;
  const plan = await planWorkflowRecovery({ requestId: f.input.request.requestId, queryReceipt: true, includePaymentEvidence: true }, {
    executionStore: createLocalWorkflowExecutionStore(), getTransactionEvidence: (query) => {
      assert.deepEqual(query, { chainId: 8022833, txHash: tx.hash });
      return readTransactionEvidence(query, { async send(method) {
        reads++; const block = { blockHash, blockNumber: '0x2a' };
        switch (method) {
          case 'eth_chainId': return '0x7a6b31';
          case 'eth_getBlockByNumber': return { number: '0x2a', hash: blockHash, transactions: [tx.hash] };
          case 'eth_getTransactionByHash': return { ...block, hash: tx.hash, chainId: '0x7a6b31', type: '0x2',
            from: f.input.payment.from, to: tx.to, value: `0x${tx.value.toString(16)}`, input: tx.data };
          case 'eth_getTransactionReceipt': return { ...block, transactionHash: tx.hash, status: '0x1', logs: token ? [{
            ...block, transactionHash: tx.hash, logIndex: '0x0', address: tx.to,
            topics: ['0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',
              topic(f.input.payment.from), topic(f.input.payment.goal.to)], data: `0x${tx.data.slice(-64)}`, removed: false
          }] : [] };
          default: assert.fail('Read-only methods only');
        }
      } });
    }
  });
  assert.equal(reads, 8); assert.equal(plan.status, 'included-success'); assert.equal(plan.execution?.state, 'unknown');
  assert.equal(plan.paymentEvidence?.action, 'matched-envelope');
  assert.equal(plan.paymentEvidence?.asset, token ? 'token-event-observed' : 'native-call-observed');
  assert.equal(plan.paymentEvidence?.paymentVerified, false); assert.equal(plan.finality, 'not-assessed');
  assert.equal(plan.resubmissionAllowed, false); assert.deepEqual(fs.readFileSync(file), before);
}));

for (const fault of ['hash-publication','final-persistence'] as const) test(`v3 adapter ${fault} failure preserves the barrier/hash without a second broadcast`, async (t) => isolated(async (root) => {
  const f = await fixture(false); let broadcasts = 0; let injected = false;
  const recordFile = path.join(root,'workflow-executions',`${f.input.request.requestId}.goal.json`);
  const rename = fs.renameSync;
  const inject = () => t.mock.method(fs,'renameSync',(from: fs.PathLike,to: fs.PathLike) => {
    if (String(to) === recordFile && (fault === 'final-persistence' || !injected)) { injected = true; throw new Error(secret); }
    return rename(from,to);
  });
  const originalSign = f.signer.signTransaction;
  f.signer.signTransaction = async (tx) => { const raw = await originalSign(tx); if (fault === 'hash-publication') inject(); return raw; };
  const transport = createEvmPaymentTransport({ rpcUrl, fetch: async (_url, init) => {
    const body = JSON.parse(String(init?.body)); let result: unknown;
    if (body.method === 'eth_sendRawTransaction') {
      broadcasts++; assert.equal((await f.store.inspect(f.input.request.requestId))?.txHash,f.signed.hash);
      if (fault === 'final-persistence') inject(); result = f.signed.hash;
    } else result = body.method === 'eth_chainId' ? '0x7a6b31' : body.method === 'eth_getBalance' ? '0xffffffffffffffff'
      : body.method === 'eth_getTransactionCount' ? '0x0' : '0x';
    return Response.json({ jsonrpc: '2.0',id: body.id,result });
  } });
  await assert.rejects(submitProtectedEvmPayment(f.input, { executionStore:f.store, signer:f.signer,transport }), code('WORKFLOW_EXECUTION_UNCERTAIN'));
  assert.equal(injected,true); assert.equal(broadcasts,fault === 'hash-publication' ? 0 : 1);
  const record = await f.store.inspect(f.input.request.requestId); assert.equal(record?.txHash,f.signed.hash);
  assert.equal(record.state, fault === 'hash-publication' ? 'unknown' : 'submitting');
}));

for (const missing of ['signedHashSubmissionVersion','createSignedHashRequest','executeWithSignedHash']) {
  test(`v3 adapter refuses missing ${missing} before any signer/RPC callback`, async () => isolated(async () => {
    const f = await fixture(false); let calls = 0;
    const store = { ...f.store,[missing]:undefined } as WorkflowExecutionStore;
    await assert.rejects(submitProtectedEvmPayment(f.input, { executionStore:store,
      signer:{ getAddress:async () => { calls++; return ''; },signTransaction:async () => { calls++; return ''; } },
      transport:{ getNetwork:async () => { calls++; return { chainId:8022833n }; }, getCode:async () => '',
        getBalance:async () => 0n,getTransactionCount:async () => 0,broadcastTransaction:async () => { calls++; return { hash:otherHash }; } }
    }),code('WORKFLOW_EXECUTION_ADAPTER_INCOMPATIBLE'));
    assert.equal(calls,0); assert.equal((await f.store.inspect(f.input.request.requestId))?.state,'reserved');
  }));
}

for (const version of [2,3] as const) test(`v${version} input never upgrades/downgrades based on the opt-in flag`, async () => isolated(async () => {
  const f = await fixture(false,version); if (version === 3) delete f.input.signedHashBeforeBroadcast;
  const transport = createEvmPaymentTransport({ rpcUrl,fetch:async () => assert.fail('Must not fetch') });
  await assert.rejects(submitProtectedEvmPayment(f.input,{ executionStore:f.store,signer:f.signer,transport }),code('WORKFLOW_EXECUTION_BINDING_REQUIRED'));
  assert.equal((await f.store.inspect(f.input.request.requestId))?.schemaVersion,version);
  assert.equal((await f.store.inspect(f.input.request.requestId))?.state,'reserved');
}));
