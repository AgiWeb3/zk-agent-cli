import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { Transaction, type TransactionLike, type TransactionRequest } from 'ethers';
import { createLocalWorkflowExecutionStore, planWorkflowRecovery,
  type LocalWorkflowPaymentAction, type WorkflowExecutionStore } from '@zk-agent/agent-core';

import { buildUnsignedEvmPayment } from '../src/evm-payment-candidate.js';
import { readTransactionEvidence } from '../src/transaction-evidence.js';
import { prepareLocalUnsignedEvmWorkflow } from '../src/evm-workflow-candidate.js';
import { submitProtectedEvmPayment, type EvmPaymentTransport, type ProtectedEvmPaymentInput } from '../src/evm-payment-submission.js';
import { candidateInput, candidateRequest } from './fixtures/evm-workflow-input.js';

const secret = 'SYNTHETIC_SIGNER_RPC_ERROR_MUST_NOT_ESCAPE';
const code = (expected: string) => (error: unknown) =>
  error instanceof Error && 'code' in error && error.code === expected;

// No key or signing algorithm: attach a fixed public synthetic signature and use
// ethers' normal parser/recovery to determine its fixture-only declared sender.
function signedFixture(unsignedSerialized: string, patch: TransactionLike<string> = {}, parity: 0 | 1 = 0) {
  const transaction = Transaction.from(unsignedSerialized);
  Object.assign(transaction, patch);
  transaction.signature = {
    r: '0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798',
    s: `0x${'22'.repeat(32)}`, yParity: parity
  };
  return transaction;
}

async function isolated(run: (root: string) => Promise<void>) {
  const keys = ['ZK_AGENT_STORAGE_DIR', 'HOME', 'ZK_AGENT_ENFORCE_TEST_STORAGE'] as const;
  const saved = keys.map((key) => process.env[key]);
  const previousFetch = globalThis.fetch;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-protected-evm-'));
  process.env.ZK_AGENT_STORAGE_DIR = root; process.env.HOME = root;
  process.env.ZK_AGENT_ENFORCE_TEST_STORAGE = '1';
  globalThis.fetch = async () => { throw new Error('No actual network is permitted'); };
  try { await run(root); } finally {
    for (const [index, key] of keys.entries()) {
      if (saved[index] === undefined) delete process.env[key]; else process.env[key] = saved[index];
    }
    globalThis.fetch = previousFetch;
    fs.rmSync(root, { recursive: true, force: true });
  }
}

async function fixture(token = false, reserve = true) {
  const payment = candidateInput(token);
  const signed = signedFixture(buildUnsignedEvmPayment(payment).unsignedSerialized);
  payment.from = signed.from!;
  const request = candidateRequest(payment); request.requestId = 'e25-first-submit';
  const action: LocalWorkflowPaymentAction = { ...structuredClone(request), phase: 'goal',
    approvalReference: `approval-v1:${'ab'.repeat(32)}`,
    execution: { accountKind: 'eoa', profile: null, executionAddress: payment.from,
      encoding: payment.capability.encoding } };
  const input: ProtectedEvmPaymentInput = { request, action, payment, broadcast: true };
  const store = createLocalWorkflowExecutionStore();
  if (reserve) await store.createRequest(request);
  const calls: string[] = [];
  const touched = async (label: string) => {
    calls.push(label);
    const record = await store.inspect(request.requestId);
    assert.equal(record?.state, 'submitting', 'every injected call must be behind the durable barrier');
    assert.equal(record?.locked, true);
  };
  const chainId = BigInt(request.chainId); const sender = payment.from;
  const transport: EvmPaymentTransport = {
    async getNetwork() { await touched('chain'); return { chainId }; },
    async getCode(address, block) { await touched('code'); assert.equal(address, sender); assert.equal(block, 'pending'); return '0x'; },
    async getTransactionCount(address, block) { await touched('nonce'); assert.equal(address, sender); assert.equal(block, 'pending'); return 0; },
    async getBalance(address, block) { await touched('balance'); assert.equal(address, sender); assert.equal(block, 'pending'); return 10n ** 20n; },
    async broadcastTransaction(raw) { await touched('broadcast'); assert.equal(raw, signed.serialized); return { hash: signed.hash! }; }
  };
  const signer = {
    async getAddress() { await touched('signer-address'); return sender; },
    async signTransaction(tx: TransactionRequest) {
      await touched('signer-bytes');
      const { from, ...fields } = tx;
      assert.equal(from, sender);
      assert.equal(Transaction.from(fields as TransactionLike<string>).unsignedSerialized, signed.unsignedSerialized);
      return signed.serialized;
    }
  };
  const dependencies = { executionStore: store, signer, transport };
  return { input, store, calls, transport, signer, dependencies, signed };
}

for (const token of [false, true]) {
  test(`${token ? 'ERC20' : 'native'} exact bytes pass through the existing v2 barrier once, then recover by original ID`, async () => isolated(async () => {
    const f = await fixture(token);
    const result = await submitProtectedEvmPayment(f.input, f.dependencies);
    assert.equal(result.txHash, f.signed.hash);
    assert.deepEqual(f.calls, ['chain', 'code', 'nonce', 'balance', 'signer-address', 'signer-bytes', 'chain', 'broadcast']);
    assert.equal(result.paymentVerified, false); assert.equal(result.authorizationVerified, false);
    assert.equal(result.assetIdentityVerified, false); assert.equal(result.resubmissionAllowed, false);
    assert.equal(result.finality, 'not-assessed');
    const record = await f.store.inspect(f.input.request.requestId);
    assert.equal(record?.state, 'submitted'); assert.equal(record?.txHash, f.signed.hash);
    assert.deepEqual(record?.action, f.input.action);
    let readCalls = 0;
    const blockHash = `0x${'bb'.repeat(32)}`;
    const topic = (address: string) => `0x${address.slice(2).padStart(64, '0')}`;
    const recovery = await planWorkflowRecovery({ requestId: f.input.request.requestId,
      queryReceipt: true, includePaymentEvidence: true }, { executionStore: f.store,
      getTransactionEvidence: (query) => {
        assert.equal(query.txHash, result.txHash); assert.equal(query.chainId, result.chainId);
        return readTransactionEvidence(query, { async send(method, params) {
          readCalls++;
          const membership = { blockHash, blockNumber: '0x10' };
          switch (method) {
            case 'eth_chainId': return `0x${result.chainId.toString(16)}`;
            case 'eth_getBlockByNumber': return { number: '0x10', hash: blockHash, transactions: [result.txHash] };
            case 'eth_getTransactionByHash': return { hash: result.txHash, chainId: `0x${result.chainId.toString(16)}`,
              from: result.from, to: result.to, value: `0x${BigInt(result.value).toString(16)}`,
              input: result.data, type: '0x2', ...membership };
            case 'eth_getTransactionReceipt':
              assert.deepEqual(params, [result.txHash]);
              return { transactionHash: result.txHash, ...membership, status: '0x1', logs: token ? [{
                transactionHash: result.txHash, ...membership, logIndex: '0x0', address: result.to,
                topics: ['0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',
                  topic(result.from), topic(f.input.payment.goal.to)],
                data: `0x${result.data.slice(-64)}`, removed: false
              }] : [] };
            default: assert.fail('Unexpected recovery RPC');
          }
        } });
      } });
    assert.equal(readCalls, 8);
    assert.equal(recovery.resubmissionAllowed, false);
    assert.equal(recovery.paymentEvidence?.action, 'matched-envelope');
    assert.equal(recovery.paymentEvidence?.asset, token ? 'token-event-observed' : 'native-call-observed');
    assert.equal(recovery.paymentEvidence?.paymentVerified, false);
    assert.deepEqual(await f.store.inspect(f.input.request.requestId), record);
    f.calls.length = 0;
    await assert.rejects(submitProtectedEvmPayment(f.input, { ...f.dependencies,
      executionStore: createLocalWorkflowExecutionStore() }), code('WORKFLOW_GOAL_ALREADY_SUBMITTED'));
    assert.deepEqual(f.calls, []);
  }));
}

for (const [label, change] of Object.entries({
  'broadcast omitted': (i: ProtectedEvmPaymentInput) => { delete (i as Partial<ProtectedEvmPaymentInput>).broadcast; },
  'broadcast false': (i: ProtectedEvmPaymentInput) => { Object.assign(i, { broadcast: false }); },
  'sender changed': (i: ProtectedEvmPaymentInput) => { i.payment.from = `0x${'44'.repeat(20)}`; },
  'action chain changed': (i: ProtectedEvmPaymentInput) => { i.action.chainId = 312; },
  'request chain changed': (i: ProtectedEvmPaymentInput) => { i.request.chainId = 312; },
  'goal changed': (i: ProtectedEvmPaymentInput) => { i.payment.goal.amount = '2'; },
  'execution sender changed': (i: ProtectedEvmPaymentInput) => { i.action.execution!.executionAddress = `0x${'44'.repeat(20)}`; },
  'smart account': (i: ProtectedEvmPaymentInput) => { i.action.execution!.accountKind = 'smart-account'; },
  'profile': (i: ProtectedEvmPaymentInput) => { i.action.execution!.profile = 'sed-lite'; },
  'legacy encoding': (i: ProtectedEvmPaymentInput) => { i.action.execution!.encoding = 'eoa-direct-v1'; },
  'unidentified approval': (i: ProtectedEvmPaymentInput) => { i.action.approvalReference = 'readiness-only'; },
  'unsigned approval sentinel': (i: ProtectedEvmPaymentInput) => { i.action.approvalReference = 'unsigned-evaluation:not-authorization'; },
  'unsigned marker': (i: ProtectedEvmPaymentInput) => { i.action.unsignedEvaluation = { kind: 'evm-eip1559-unsigned-v1', unsignedTransactionHash: `0x${'aa'.repeat(32)}` }; }
})) {
  test(`invalid input has zero callbacks: ${label}`, async () => isolated(async () => {
    const f = await fixture(); change(f.input);
    await assert.rejects(submitProtectedEvmPayment(f.input, f.dependencies), code('EVM_PAYMENT_SUBMISSION_INPUT_INVALID'));
    assert.deepEqual(f.calls, []);
    assert.equal((await f.store.inspect('e25-first-submit'))?.state, 'reserved');
  }));
}

for (const patch of [{ chainId: 312 }, { vm: 'eravm' }, { accountKind: 'session-key' }, { feeModel: 'eravm-paymaster' }]) {
  test(`unsupported capability cannot reach dependencies: ${JSON.stringify(patch)}`, async () => isolated(async () => {
    const f = await fixture(); Object.assign(f.input.payment.capability, patch);
    await assert.rejects(submitProtectedEvmPayment(f.input, f.dependencies), code('PAYMENT_CAPABILITY_UNVERIFIED'));
    assert.deepEqual(f.calls, []);
  }));
}

test('requires explicit v2 store and complete injected dependencies without default fallbacks', async () => isolated(async () => {
  const f = await fixture();
  await assert.rejects(submitProtectedEvmPayment(f.input, { ...f.dependencies, executionStore: undefined! }), code('WORKFLOW_EXECUTION_STORE_REQUIRED'));
  await assert.rejects(submitProtectedEvmPayment(f.input, { ...f.dependencies,
    executionStore: { ...f.store, requestSchemaVersion: undefined } }), code('WORKFLOW_EXECUTION_ADAPTER_INCOMPATIBLE'));
  for (const key of ['getNetwork', 'getCode', 'getTransactionCount', 'getBalance', 'broadcastTransaction'] as const) {
    await assert.rejects(submitProtectedEvmPayment(f.input, { ...f.dependencies,
      transport: { ...f.transport, [key]: undefined } }), code('EVM_PAYMENT_SUBMISSION_INPUT_INVALID'));
  }
  await assert.rejects(submitProtectedEvmPayment(f.input, { ...f.dependencies, signer: undefined! }), code('EVM_PAYMENT_SUBMISSION_INPUT_INVALID'));
  assert.deepEqual(f.calls, []);
}));

test('absent provenance and changed original request cannot reach a signer or RPC', async () => isolated(async () => {
  const f = await fixture(false, false);
  await assert.rejects(submitProtectedEvmPayment(f.input, f.dependencies), code('WORKFLOW_EXECUTION_PROVENANCE_REQUIRED'));
  await f.store.createRequest(f.input.request);
  f.input.request.goal.amount = '7';
  await assert.rejects(submitProtectedEvmPayment(f.input, f.dependencies), code('WORKFLOW_EXECUTION_ACTION_MISMATCH'));
  assert.deepEqual(f.calls, []);
}));

test('removing the evaluation marker cannot promote an existing unsigned identity', async () => isolated(async () => {
  const f = await fixture();
  await prepareLocalUnsignedEvmWorkflow(f.input.request, f.input.payment);
  await assert.rejects(submitProtectedEvmPayment(f.input, f.dependencies), code('WORKFLOW_EXECUTION_ACTION_MISMATCH'));
  assert.deepEqual(f.calls, []);
  assert.ok((await f.store.inspect(f.input.request.requestId))?.action?.unsignedEvaluation);
}));

test('orphan locks and corrupt journals are preserved with zero callbacks', async () => isolated(async (root) => {
  const f = await fixture();
  const lock = path.join(root, 'workflow-executions', 'e25-first-submit.goal.lock');
  fs.writeFileSync(lock, 'synthetic-orphan-lock');
  await assert.rejects(submitProtectedEvmPayment(f.input, f.dependencies), code('WORKFLOW_EXECUTION_LOCKED'));
  assert.equal(fs.readFileSync(lock, 'utf8'), 'synthetic-orphan-lock');
  fs.unlinkSync(lock); // Test-created fixture only, not a recovery path.
  const journal = path.join(root, 'workflow-executions', 'e25-first-submit.goal.json');
  fs.writeFileSync(journal, '{');
  await assert.rejects(submitProtectedEvmPayment(f.input, f.dependencies), code('WORKFLOW_EXECUTION_CORRUPT'));
  assert.equal(fs.readFileSync(journal, 'utf8'), '{'); assert.deepEqual(f.calls, []);
}));

for (const [label, install] of Object.entries({
  'wrong initial chain': (f: Awaited<ReturnType<typeof fixture>>) => { f.transport.getNetwork = async () => ({ chainId: 312n }); },
  'untyped chain': (f: Awaited<ReturnType<typeof fixture>>) => { f.transport.getNetwork = async () => ({ chainId: 8022833 as unknown as bigint }); },
  'nonempty EOA code': (f: Awaited<ReturnType<typeof fixture>>) => { f.transport.getCode = async () => '0xef0100'; },
  'changed nonce': (f: Awaited<ReturnType<typeof fixture>>) => { f.transport.getTransactionCount = async () => 1; },
  'fractional nonce': (f: Awaited<ReturnType<typeof fixture>>) => { f.transport.getTransactionCount = async () => 0.5; },
  'insufficient fee balance': (f: Awaited<ReturnType<typeof fixture>>) => { f.transport.getBalance = async () => 1n; },
  'untyped balance': (f: Awaited<ReturnType<typeof fixture>>) => { f.transport.getBalance = async () => '100000000000000000000' as unknown as bigint; },
  'overflow balance': (f: Awaited<ReturnType<typeof fixture>>) => { f.transport.getBalance = async () => 1n << 256n; },
  'wrong signer': (f: Awaited<ReturnType<typeof fixture>>) => { f.signer.getAddress = async () => `0x${'44'.repeat(20)}`; }
})) {
  test(`failed preflight is a conservative unknown without signing/broadcast/retry: ${label}`, async () => isolated(async () => {
    const f = await fixture(); install(f);
    await assert.rejects(submitProtectedEvmPayment(f.input, f.dependencies), code('WORKFLOW_EXECUTION_UNCERTAIN'));
    assert.ok(!f.calls.includes('signer-bytes')); assert.ok(!f.calls.includes('broadcast'));
    assert.equal((await f.store.inspect(f.input.request.requestId))?.state, 'unknown');
    const before = [...f.calls];
    await assert.rejects(submitProtectedEvmPayment(f.input, f.dependencies), code('WORKFLOW_EXECUTION_UNCERTAIN'));
    assert.deepEqual(f.calls, before);
  }));
}

for (const [label, patch] of Object.entries({
  chain: { chainId: 312 }, nonce: { nonce: 1 }, recipient: { to: `0x${'44'.repeat(20)}` },
  amount: { value: 1n }, data: { data: '0x1234' }, gas: { gasLimit: 70000n },
  fee: { maxFeePerGas: 2000000000n }, tip: { maxPriorityFeePerGas: 1n },
  accessList: { accessList: [{ address: `0x${'44'.repeat(20)}`, storageKeys: [] }] }
})) {
  test(`substituted signed ${label} is rejected before broadcast`, async () => isolated(async () => {
    const f = await fixture();
    f.signer.signTransaction = async () => signedFixture(f.signed.unsignedSerialized, patch).serialized;
    await assert.rejects(submitProtectedEvmPayment(f.input, f.dependencies), code('WORKFLOW_EXECUTION_UNCERTAIN'));
    assert.ok(!f.calls.includes('broadcast'));
    assert.equal((await f.store.inspect(f.input.request.requestId))?.state, 'unknown');
  }));
}

for (const [label, raw] of Object.entries({
  'malformed bytes': () => secret,
  'unsigned bytes': (f: Awaited<ReturnType<typeof fixture>>) => f.signed.unsignedSerialized,
  'different recovered sender': (f: Awaited<ReturnType<typeof fixture>>) => signedFixture(f.signed.unsignedSerialized, {}, 1).serialized
})) {
  test(`invalid signer response is sanitized/non-resubmittable: ${label}`, async () => isolated(async () => {
    const f = await fixture(); f.signer.signTransaction = async () => raw(f);
    await assert.rejects(submitProtectedEvmPayment(f.input, f.dependencies), (error: unknown) => {
      assert.ok(code('WORKFLOW_EXECUTION_UNCERTAIN')(error)); assert.ok(!JSON.stringify(error).includes(secret)); return true;
    });
    assert.ok(!f.calls.includes('broadcast'));
    assert.equal((await f.store.inspect(f.input.request.requestId))?.state, 'unknown');
  }));
}

test('chain changing after signed-byte validation prevents dispatch', async () => isolated(async () => {
  const f = await fixture(); let chains = 0;
  f.transport.getNetwork = async () => ({ chainId: ++chains === 1 ? 8022833n : 312n });
  await assert.rejects(submitProtectedEvmPayment(f.input, f.dependencies), code('WORKFLOW_EXECUTION_UNCERTAIN'));
  assert.equal(chains, 2); assert.ok(f.calls.includes('signer-bytes')); assert.ok(!f.calls.includes('broadcast'));
}));

for (const stage of ['getNetwork', 'getCode', 'getTransactionCount', 'getBalance', 'getAddress', 'signTransaction', 'broadcastTransaction'] as const) {
  test(`injected ${stage} failure is sanitized and cannot reopen the ID`, async () => isolated(async () => {
    const f = await fixture(); let failures = 0;
    const fail = async () => { failures++; throw new Error(secret); };
    if (stage === 'getAddress' || stage === 'signTransaction') f.signer[stage] = fail;
    else f.transport[stage] = fail;
    await assert.rejects(submitProtectedEvmPayment(f.input, f.dependencies), (error: unknown) => {
      assert.ok(code('WORKFLOW_EXECUTION_UNCERTAIN')(error)); assert.ok(!String(error).includes(secret));
      assert.ok(!JSON.stringify(error).includes(secret)); return true;
    });
    const record = await f.store.inspect(f.input.request.requestId);
    assert.equal(record?.state, 'unknown'); assert.equal(record?.txHash, undefined);
    await assert.rejects(submitProtectedEvmPayment(f.input, { ...f.dependencies,
      executionStore: createLocalWorkflowExecutionStore() }), code('WORKFLOW_EXECUTION_UNCERTAIN'));
    assert.equal(failures, 1);
  }));
}

test('inconsistent broadcast acknowledgment remains unknown without pretending the computed hash was persisted', async () => isolated(async () => {
  const f = await fixture(); let broadcasts = 0;
  f.transport.broadcastTransaction = async () => { broadcasts++; return { hash: `0x${'ab'.repeat(32)}` }; };
  await assert.rejects(submitProtectedEvmPayment(f.input, f.dependencies), code('WORKFLOW_EXECUTION_UNCERTAIN'));
  const record = await f.store.inspect(f.input.request.requestId);
  assert.equal(record?.state, 'unknown'); assert.equal(record?.txHash, undefined);
  await assert.rejects(submitProtectedEvmPayment(f.input, f.dependencies), code('WORKFLOW_EXECUTION_UNCERTAIN'));
  assert.equal(broadcasts, 1);
}));

test('captures all inputs and dependency methods before awaiting storage', async () => isolated(async () => {
  const f = await fixture(); let begin!: () => void;
  const gate = new Promise<void>((resolve) => { begin = resolve; });
  const executionStore: WorkflowExecutionStore = { ...f.store,
    async execute(request, action, submit) { await gate; return f.store.execute(request, action, submit); } };
  const pending = submitProtectedEvmPayment(f.input, { ...f.dependencies, executionStore });
  f.input.payment.nonce = 99; f.input.payment.goal.to = `0x${'44'.repeat(20)}`;
  f.input.request.goal.amount = '77'; f.input.action.goal.amount = '88';
  f.signer.signTransaction = async () => { throw new Error('Changed signer must not be used'); };
  f.transport.broadcastTransaction = async () => { throw new Error('Changed transport must not be used'); };
  begin();
  const result = await pending; assert.equal(result.txHash, f.signed.hash);
}));

test('concurrent attempts use the existing exclusion and broadcast at most once', async () => isolated(async () => {
  const f = await fixture();
  const attempts = await Promise.allSettled([
    submitProtectedEvmPayment(f.input, f.dependencies), submitProtectedEvmPayment(f.input, f.dependencies)
  ]);
  assert.equal(attempts.filter((a) => a.status === 'fulfilled').length, 1);
  assert.equal(f.calls.filter((c) => c === 'broadcast').length, 1);
  assert.equal((await f.store.inspect(f.input.request.requestId))?.state, 'submitted');
}));

test('worst-case native balance includes both transferred value and the exact fee cap', async () => isolated(async () => {
  const f = await fixture();
  f.transport.getBalance = async () => BigInt(f.input.payment.gasLimit) * BigInt(f.input.payment.maxFeePerGas);
  await assert.rejects(submitProtectedEvmPayment(f.input, f.dependencies), code('WORKFLOW_EXECUTION_UNCERTAIN'));
  assert.ok(!f.calls.includes('signer-bytes')); assert.ok(!f.calls.includes('broadcast'));
}));

test('a storage flush failure occurs before every signer/transport callback and preserves its lock', async (t) => isolated(async (root) => {
  const f = await fixture();
  const lock = path.join(root, 'workflow-executions', 'e25-first-submit.goal.lock');
  const originalFlush = fs.fsyncSync;
  const flush = t.mock.method(fs, 'fsyncSync', (fd: number) => {
    if (fs.existsSync(lock) && fs.fstatSync(fd).ino === fs.statSync(lock).ino) throw new Error('Synthetic lock flush failure');
    return originalFlush(fd);
  });
  await assert.rejects(submitProtectedEvmPayment(f.input, f.dependencies));
  flush.mock.restore();
  assert.deepEqual(f.calls, []);
  assert.ok(fs.existsSync(path.join(root, 'workflow-executions', 'e25-first-submit.goal.lock')));
  await assert.rejects(submitProtectedEvmPayment(f.input, f.dependencies), code('WORKFLOW_EXECUTION_LOCKED'));
  assert.deepEqual(f.calls, []);
}));

test('adapter is not exported or auto-registered by core, provider or public SDK', async () => {
  for (const module of [await import('@zk-agent/agent-core'), await import('../src/index.js'),
    await import('../../zk-agent-cli/src/sdk.js')]) {
    assert.equal('submitProtectedEvmPayment' in module, false);
  }
});
