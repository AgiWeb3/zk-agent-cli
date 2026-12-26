import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Transaction } from 'ethers';
import { createLocalWorkflowExecutionStore, planWorkflowRecovery } from '@zk-agent/agent-core';

import { prepareLocalUnsignedEvmWorkflow } from '../src/evm-workflow-candidate.js';
import { buildUnsignedEvmPayment, type UnsignedEvmPaymentInput } from '../src/evm-payment-candidate.js';
import { candidateInput, candidateRequest } from './fixtures/evm-workflow-input.js';

const worker = fileURLToPath(new URL('./fixtures/evm-workflow-worker.mjs', import.meta.url));
const code = (expected: string) => (error: unknown) =>
  error instanceof Error && 'code' in error && error.code === expected;
async function isolated(run: (root: string, children: ChildProcess[]) => Promise<void>) {
  const previous = { storage: process.env.ZK_AGENT_STORAGE_DIR, home: process.env.HOME, fetch: globalThis.fetch };
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-evm-workflow-'));
  const children: ChildProcess[] = [];
  process.env.ZK_AGENT_STORAGE_DIR = root; process.env.HOME = root;
  fs.writeFileSync(path.join(root, '.env'), 'PRIVATE_KEY=synthetic-secret-sentinel\n');
  globalThis.fetch = async () => { throw new Error('Offline candidate must never perform RPC'); };
  try { await run(root, children); } finally {
    for (const child of children) {
      if (child.exitCode === null && child.signalCode === null) {
        const closed = new Promise((resolve) => child.once('close', resolve)); child.kill('SIGKILL'); await closed;
      }
    }
    if (previous.storage === undefined) delete process.env.ZK_AGENT_STORAGE_DIR;
    else process.env.ZK_AGENT_STORAGE_DIR = previous.storage;
    if (previous.home === undefined) delete process.env.HOME; else process.env.HOME = previous.home;
    globalThis.fetch = previous.fetch;
    fs.rmSync(root, { recursive: true, force: true });
  }
}

for (const token of [false, true]) {
  test(`${token ? 'ERC20' : 'native'} uses E1 bytes and the existing v2 journal, never a submitted tx hash`, async () => isolated(async () => {
    const input = candidateInput(token); const req = candidateRequest(input);
    const store = createLocalWorkflowExecutionStore();
    await store.createRequest(req);
    const result = await prepareLocalUnsignedEvmWorkflow(req, input);
    const tx = Transaction.from(result.unsignedSerialized);
    assert.equal(result.unsignedSerialized, buildUnsignedEvmPayment(input).unsignedSerialized);
    assert.equal(result.unsignedTransactionHash, tx.unsignedHash);
    assert.equal(tx.signature, null); assert.equal(tx.from, null);
    assert.equal(result.execution.state, 'prepared'); assert.equal(result.execution.version, 2);
    assert.equal(result.execution.txHash, undefined);
    assert.equal(result.execution.action.unsignedEvaluation?.unsignedTransactionHash, tx.unsignedHash);
    assert.equal(result.execution.action.execution?.executionAddress, input.from);
    assert.equal(result.execution.action.execution?.encoding, input.capability.encoding);
    assert.equal(result.execution.action.approvalReference, 'unsigned-evaluation:not-authorization');
    assert.equal(result.paymentVerified, false); assert.equal(result.authorizationVerified, false);
    assert.equal(result.writable, false); assert.equal(result.resubmissionAllowed, false);
    assert.equal(result.finality, 'not-assessed');
    assert.deepEqual((await store.inspect(req.requestId))?.action, result.execution.action);
  }));
}

test('does not silently allocate an execution identity or read environment/wallet files', async (t) => isolated(async (root) => {
  const reads = t.mock.method(fs, 'readFileSync');
  await assert.rejects(() => prepareLocalUnsignedEvmWorkflow(candidateRequest(), candidateInput()), code('WORKFLOW_EXECUTION_PROVENANCE_REQUIRED'));
  assert.equal(await createLocalWorkflowExecutionStore().inspect(candidateRequest().requestId), null);
  assert.deepEqual(fs.readdirSync(path.join(root, 'wallets')), []);
  assert.ok(reads.mock.calls.every((call) => {
    const name = String(call.arguments[0]);
    return name !== path.join(root, '.env') && !name.includes(`${path.sep}wallets${path.sep}`);
  }));
  reads.mock.restore();
  assert.equal(fs.readFileSync(path.join(root, '.env'), 'utf8'), 'PRIVATE_KEY=synthetic-secret-sentinel\n');
}));

for (const [label, change] of [
  ['nonce', (i: UnsignedEvmPaymentInput) => { i.nonce++; }],
  ['gas limit', (i: UnsignedEvmPaymentInput) => { i.gasLimit = '60001'; }],
  ['fee ceiling', (i: UnsignedEvmPaymentInput) => { i.maxFeePerGas = '1000000001'; }],
  ['priority fee', (i: UnsignedEvmPaymentInput) => { i.maxPriorityFeePerGas = '1000001'; }]
] as const) {
  test(`binds ${label}: changed unsigned bytes cannot reuse the same request`, async () => isolated(async (root) => {
    const input = candidateInput(); const req = candidateRequest(input);
    await createLocalWorkflowExecutionStore().createRequest(req);
    const before = await prepareLocalUnsignedEvmWorkflow(req, input);
    const file = path.join(root, 'workflow-executions', `${req.requestId}.goal.json`);
    const bytes = fs.readFileSync(file);
    const changed = structuredClone(input); change(changed);
    assert.notEqual(Transaction.from(buildUnsignedEvmPayment(changed).unsignedSerialized).unsignedHash, before.unsignedTransactionHash);
    await assert.rejects(() => prepareLocalUnsignedEvmWorkflow(req, changed), code('WORKFLOW_EXECUTION_ACTION_MISMATCH'));
    assert.deepEqual(fs.readFileSync(file), bytes);
  }));
}

for (const [label, change] of [
  ['receiver', (i: UnsignedEvmPaymentInput) => { i.goal.to = i.from; }],
  ['amount', (i: UnsignedEvmPaymentInput) => { i.goal.amount = '2'; }],
  ['token', (i: UnsignedEvmPaymentInput) => { if (i.goal.intent === 'send-token') i.goal.tokenAddress = i.from; }],
  ['decimals', (i: UnsignedEvmPaymentInput) => { if (i.goal.intent === 'send-token') i.goal.decimals = 18; }],
  ['asset label', (i: UnsignedEvmPaymentInput) => { if (i.goal.intent === 'send-token') i.goal.symbol = 'OTHER'; }],
  ['native/token substitution', (i: UnsignedEvmPaymentInput) => { i.goal = candidateInput().goal; }],
  ['declared sender', (i: UnsignedEvmPaymentInput) => { i.from = i.goal.to; }]
] as const) {
  test(`cannot prepare a different original ${label}`, async () => isolated(async () => {
    const input = candidateInput(true); const req = candidateRequest(input);
    const store = createLocalWorkflowExecutionStore(); await store.createRequest(req);
    change(input);
    await assert.rejects(() => prepareLocalUnsignedEvmWorkflow(req, input), code('WORKFLOW_EXECUTION_ACTION_MISMATCH'));
    assert.equal((await store.inspect(req.requestId))?.state, 'reserved');
  }));
}

for (const patch of [
  { chainId: 312 }, { chainId: 300 }, { chainId: 324 }, { vm: 'eravm' }, { vm: 'unknown' },
  { encoding: 'eoa-direct-v1' }, { encoding: 'eravm-native-direct-v1' },
  { accountKind: 'smart-account' }, { accountKind: 'session-key' }, { accountKind: 'erc4337' },
  { feeModel: 'eravm-paymaster' }
]) {
  test(`rejects unsupported capability before journal preparation: ${JSON.stringify(patch)}`, async () => isolated(async () => {
    const input = candidateInput(); const req = candidateRequest(input);
    const store = createLocalWorkflowExecutionStore(); await store.createRequest(req);
    Object.assign(input.capability, patch);
    await assert.rejects(() => prepareLocalUnsignedEvmWorkflow(req, input), code('PAYMENT_CAPABILITY_UNVERIFIED'));
    assert.equal((await store.inspect(req.requestId))?.state, 'reserved');
  }));
}

test('captures both request and constructor input before the first await', async () => isolated(async () => {
  const input = candidateInput(); const req = candidateRequest(input);
  const expected = structuredClone({ input, req });
  await createLocalWorkflowExecutionStore().createRequest(req);
  const pending = prepareLocalUnsignedEvmWorkflow(req, input);
  input.nonce = 99; input.goal.amount = '99'; input.capability.chainId = 324;
  req.goal.to = input.from; req.chainId = 324;
  const result = await pending;
  assert.equal(result.unsignedSerialized, buildUnsignedEvmPayment(expected.input).unsignedSerialized);
  assert.deepEqual(result.execution.action.goal, expected.req.goal);
  assert.equal(result.execution.action.chainId, expected.req.chainId);
}));

test('locked IDs and corrupt evidence remain barriers without resetting or overwriting them', async () => isolated(async (root) => {
  const input = candidateInput(); const req = candidateRequest(input);
  await createLocalWorkflowExecutionStore().createRequest(req);
  const lock = path.join(root, 'workflow-executions', `${req.requestId}.goal.lock`);
  fs.writeFileSync(lock, 'synthetic-orphan-lock');
  await assert.rejects(() => prepareLocalUnsignedEvmWorkflow(req, input), code('WORKFLOW_EXECUTION_LOCKED'));
  assert.equal(fs.readFileSync(lock, 'utf8'), 'synthetic-orphan-lock');
  // Only test-created synthetic lock is removed to exercise a separate corruption case.
  fs.unlinkSync(lock);
  await prepareLocalUnsignedEvmWorkflow(req, input);
  const file = path.join(root, 'workflow-executions', `${req.requestId}.goal.json`);
  fs.writeFileSync(file, '{');
  await assert.rejects(() => prepareLocalUnsignedEvmWorkflow(req, input), code('WORKFLOW_EXECUTION_CORRUPT'));
  assert.equal(fs.readFileSync(file, 'utf8'), '{');
}));

interface WorkerMessage { ready?: boolean; ok?: boolean; code?: string; record?: unknown }
function startWorker(root: string, children: ChildProcess[]) {
  const child = spawn(process.execPath, ['--import', 'tsx', worker], {
    env: { PATH: process.env.PATH, HOME: root, USERPROFILE: root,
      ZK_AGENT_STORAGE_DIR: root, ZK_AGENT_ENFORCE_TEST_STORAGE: '1' },
    stdio: ['ignore', 'ignore', 'pipe', 'ipc']
  });
  children.push(child);
  const ready = new Promise<void>((resolve, reject) => {
    child.once('error', reject);
    child.on('message', (message: WorkerMessage) => { if (message.ready) resolve(); });
    child.once('exit', () => reject(new Error('Worker exited before readiness')));
  });
  const result = new Promise<WorkerMessage>((resolve, reject) => {
    child.once('error', reject);
    child.on('message', (message: WorkerMessage) => { if (typeof message.ok === 'boolean') resolve(message); });
    child.once('exit', () => reject(new Error('Worker exited without a result')));
  });
  const exit = new Promise<number | null>((resolve) => child.once('exit', resolve));
  return { child, ready, result, exit };
}

test('independent processes share one prepared binding and restart without promoting it', { timeout: 30000 }, async () => isolated(async (root, children) => {
  const req = candidateRequest(); const store = createLocalWorkflowExecutionStore(); await store.createRequest(req);
  const workers = [startWorker(root, children), startWorker(root, children)];
  await Promise.all(workers.map((w) => w.ready)); workers.forEach((w) => w.child.send({ begin: true }));
  const results = await Promise.all(workers.map((w) => w.result));
  assert.ok(results.some((r) => r.ok));
  for (const result of results) if (!result.ok) assert.equal(result.code, 'WORKFLOW_EXECUTION_LOCKED');
  assert.deepEqual(await Promise.all(workers.map((w) => w.exit)), [0, 0]);
  const evidence = await store.inspect(req.requestId);
  assert.equal(evidence?.state, 'prepared'); assert.equal(evidence?.txHash, undefined);
  const file = path.join(root, 'workflow-executions', `${req.requestId}.goal.json`);
  const bytes = fs.readFileSync(file); const mtime = fs.statSync(file).mtimeMs;
  const restarted = startWorker(root, children); await restarted.ready; restarted.child.send({ begin: true });
  const repeated = await restarted.result;
  assert.equal(repeated.ok, true); assert.equal(await restarted.exit, 0);
  for (const result of results.filter((r) => r.ok)) assert.deepEqual(repeated.record, result.record);
  assert.deepEqual(fs.readFileSync(file), bytes); assert.equal(fs.statSync(file).mtimeMs, mtime);
  const recovery = await planWorkflowRecovery({ requestId: req.requestId }, { executionStore: store });
  assert.equal(recovery.status, 'manual-review'); assert.equal(recovery.paymentVerified, false);
  assert.equal(recovery.resubmissionAllowed, false); assert.equal(recovery.finality, 'not-assessed');
}));
