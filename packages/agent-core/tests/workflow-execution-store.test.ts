import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { AgentError } from '../src/errors.js';
import { loadEncryptedStorageRecord, writeEncryptedStorageRecordDurably } from '../src/storage.js';
import { executeLocalWorkflowSubmission, loadLocalWorkflowExecution, prepareLocalWorkflowExecution,
  type LocalWorkflowPaymentAction } from '../src/workflow-execution-store.js';
import { workerAction } from './fixtures/workflow-execution-action.mjs';

const action = workerAction as LocalWorkflowPaymentAction;
const txHash = `0x${'aa'.repeat(32)}`;
const workerFile = fileURLToPath(new URL('./fixtures/workflow-execution-worker.mjs', import.meta.url));
const packageRoot = fileURLToPath(new URL('..', import.meta.url));
const errorCode = (code: string) => (error: unknown) => error instanceof AgentError && error.code === code;

async function isolated(run: (root: string, children: ChildProcess[]) => Promise<void>) {
  const previous = process.env.ZK_AGENT_STORAGE_DIR;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-agent-execution-store-'));
  const children: ChildProcess[] = [];
  process.env.ZK_AGENT_STORAGE_DIR = root;
  try { await run(root, children); } finally {
    for (const child of children) {
      if (child.exitCode === null && child.signalCode === null) {
        const closed = new Promise((resolve) => child.once('close', resolve));
        child.kill('SIGKILL');
        await closed;
      }
    }
    if (previous === undefined) delete process.env.ZK_AGENT_STORAGE_DIR;
    else process.env.ZK_AGENT_STORAGE_DIR = previous;
    fs.rmSync(root, { recursive: true, force: true });
  }
}

function startWorker(root: string, children: ChildProcess[], mode: string, id = '') {
  const child = spawn(process.execPath, ['--import', 'tsx', workerFile, mode, id], {
    cwd: packageRoot,
    env: { PATH: process.env.PATH, HOME: root, USERPROFILE: root,
      ZK_AGENT_STORAGE_DIR: root, ZK_AGENT_ENFORCE_TEST_STORAGE: '1' },
    stdio: ['ignore', 'ignore', 'pipe', 'ipc']
  });
  children.push(child);
  child.stderr?.resume();
  const messages: any[] = [];
  const waiters = new Set<() => void>();
  let closed = false;
  let failed: Error | undefined;
  child.on('message', (message) => { messages.push(message); for (const notify of waiters) notify(); });
  child.on('error', (error) => { failed = error; for (const notify of waiters) notify(); });
  const exit = new Promise<void>((resolve) => child.once('close', () => {
    closed = true; for (const notify of waiters) notify(); resolve();
  }));
  const next = (type: string): Promise<any> => new Promise((resolve, reject) => {
    const timer = setTimeout(() => { waiters.delete(check); reject(new Error(`Worker timed out waiting for ${type}`)); }, 15_000);
    function check() {
      const index = messages.findIndex((message) => message.type === type);
      if (index >= 0 || failed || closed) {
        clearTimeout(timer); waiters.delete(check);
        if (index >= 0) resolve(messages.splice(index, 1)[0]);
        else reject(failed ?? new Error(`Worker exited before ${type}`));
      }
    }
    waiters.add(check); check();
  });
  return { child, next, exit, begin: async () => { await next('ready'); child.send({ type: 'begin' }); } };
}

const countAcceptances = (root: string) => {
  const file = path.join(root, 'mock-acceptances.log');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n').length : 0;
};

test('submission requires explicit provenance, never an empty legacy history', async () => isolated(async () => {
  let calls = 0;
  await assert.rejects(() => executeLocalWorkflowSubmission(action, async () => { calls++; return { txHash }; }), errorCode('WORKFLOW_EXECUTION_NOT_PREPARED'));
  assert.equal(calls, 0);
}));

test('prepared → submitting is persisted before provider access; submitted prevents replay', async () => isolated(async () => {
  const prepared = await prepareLocalWorkflowExecution(action);
  assert.equal(prepared.state, 'prepared');
  let calls = 0;
  const submit = async () => {
    calls++;
    assert.equal((await loadLocalWorkflowExecution(action.requestId))?.state, 'submitting');
    return { txHash };
  };
  await executeLocalWorkflowSubmission(action, submit);
  assert.equal((await loadLocalWorkflowExecution(action.requestId))?.state, 'submitted');
  await assert.rejects(() => executeLocalWorkflowSubmission(action, submit), errorCode('WORKFLOW_GOAL_ALREADY_SUBMITTED'));
  assert.equal((await prepareLocalWorkflowExecution(action)).state, 'submitted');
  assert.equal(calls, 1);
}));

for (const field of ['recipient', 'amount', 'network', 'wallet', 'approval', 'token', 'fee-selection'] as const) {
  test(`changing ${field} cannot reuse an existing execution identity`, async () => isolated(async () => {
    await prepareLocalWorkflowExecution(action);
    const changed = structuredClone(action);
    if (field === 'recipient') changed.goal.to = `0x${'33'.repeat(20)}`;
    if (field === 'amount') changed.goal.amount = '0.002';
    if (field === 'network') changed.chainId = 324;
    if (field === 'wallet') changed.walletAddress = `0x${'44'.repeat(20)}`;
    if (field === 'approval') changed.approvalReference = 'test-approval:v2';
    if (field === 'fee-selection') changed.goal.paymaster = { mode: 'sponsored' };
    if (field === 'token') changed.goal = { ...changed.goal, intent: 'send-token', tokenAddress: `0x${'55'.repeat(20)}`, decimals: 18 };
    await assert.rejects(() => prepareLocalWorkflowExecution(changed), errorCode('WORKFLOW_EXECUTION_ACTION_MISMATCH'));
    await assert.rejects(() => executeLocalWorkflowSubmission(changed, async () => { throw new Error('Must not submit'); }), errorCode('WORKFLOW_EXECUTION_ACTION_MISMATCH'));
  }));
}

test('untrusted record identifiers fail before creating files outside the collection', async () => isolated(async () => {
  for (const requestId of ['../outside', '/absolute', '.', 'a/b', 'a\\b', 'x'.repeat(129)]) {
    await assert.rejects(() => prepareLocalWorkflowExecution({ ...action, requestId }), errorCode('WORKFLOW_EXECUTION_ID_INVALID'));
  }
}));

test('corrupt/truncated encrypted record and invalid state fail closed', async () => isolated(async (root) => {
  await prepareLocalWorkflowExecution(action);
  const file = path.join(root, 'workflow-executions', `${action.requestId}.goal.json`);
  const original = fs.readFileSync(file);
  fs.writeFileSync(file, '{');
  await assert.rejects(() => executeLocalWorkflowSubmission(action, async () => ({ txHash })), errorCode('WORKFLOW_EXECUTION_CORRUPT'));
  assert.equal(fs.readFileSync(file, 'utf8'), '{');
  fs.writeFileSync(file, original);
  const record = await loadLocalWorkflowExecution(action.requestId);
  await writeEncryptedStorageRecordDurably('workflow-executions', `${action.requestId}.goal`, { ...record, state: 'retry-me' });
  await assert.rejects(() => executeLocalWorkflowSubmission(action, async () => ({ txHash })), errorCode('WORKFLOW_EXECUTION_CORRUPT'));
}));

test('accepted-then-timeout stays unknown and is not retried', async () => isolated(async () => {
  await prepareLocalWorkflowExecution(action);
  let calls = 0;
  const submit = async () => { calls++; throw new Error('mock accepted, then timeout'); };
  await assert.rejects(() => executeLocalWorkflowSubmission(action, submit), errorCode('WORKFLOW_EXECUTION_UNCERTAIN'));
  assert.equal((await loadLocalWorkflowExecution(action.requestId))?.state, 'unknown');
  await assert.rejects(() => executeLocalWorkflowSubmission(action, submit), errorCode('WORKFLOW_EXECUTION_UNCERTAIN'));
  assert.equal(calls, 1);
}));

test('invalid provider hash cannot turn unknown acceptance into a retryable result', async () => isolated(async () => {
  await prepareLocalWorkflowExecution(action);
  await assert.rejects(() => executeLocalWorkflowSubmission(action, async () => ({ txHash: 'invalid' })), errorCode('WORKFLOW_EXECUTION_UNCERTAIN'));
  assert.equal((await loadLocalWorkflowExecution(action.requestId))?.state, 'unknown');
}));

test('failure before submitting persistence prevents any provider call', async (t) => isolated(async () => {
  await prepareLocalWorkflowExecution(action);
  let calls = 0;
  const mocked = t.mock.method(fs, 'renameSync', () => { throw new Error('injected write failure'); });
  try {
    await assert.rejects(() => executeLocalWorkflowSubmission(action, async () => { calls++; return { txHash }; }), /injected/);
  } finally { mocked.mock.restore(); }
  assert.equal(calls, 0);
  assert.equal((await loadLocalWorkflowExecution(action.requestId))?.state, 'prepared');
}));

test('hash-save and unknown-save failures preserve the durable submitting barrier', async (t) => isolated(async () => {
  await prepareLocalWorkflowExecution(action);
  const original = fs.renameSync;
  let replacements = 0;
  const mocked = t.mock.method(fs, 'renameSync', (...args: Parameters<typeof fs.renameSync>) => {
    if (++replacements > 1) throw new Error('injected result persistence failure');
    return original(...args);
  });
  let calls = 0;
  const submit = async () => { calls++; return { txHash }; };
  try { await assert.rejects(() => executeLocalWorkflowSubmission(action, submit), errorCode('WORKFLOW_EXECUTION_UNCERTAIN')); }
  finally { mocked.mock.restore(); }
  assert.equal((await loadLocalWorkflowExecution(action.requestId))?.state, 'submitting');
  await assert.rejects(() => executeLocalWorkflowSubmission(action, submit), errorCode('WORKFLOW_EXECUTION_UNCERTAIN'));
  assert.equal(calls, 1);
}));

test('changed lock ownership is never silently removed', async () => isolated(async (root) => {
  await prepareLocalWorkflowExecution(action);
  const lock = path.join(root, 'workflow-executions', `${action.requestId}.goal.lock`);
  await assert.rejects(() => executeLocalWorkflowSubmission(action, async () => {
    fs.writeFileSync(lock, 'changed');
    return { txHash };
  }), errorCode('WORKFLOW_EXECUTION_LOCK_CHANGED'));
  assert.equal(fs.readFileSync(lock, 'utf8'), 'changed');
}));

test('same-process concurrent callers are excluded, then the persisted barrier takes over', async () => isolated(async () => {
  await prepareLocalWorkflowExecution(action);
  let release!: () => void;
  let entered!: () => void;
  const ready = new Promise<void>((resolve) => { entered = resolve; });
  const hold = new Promise<void>((resolve) => { release = resolve; });
  const first = executeLocalWorkflowSubmission(action, async () => { entered(); await hold; return { txHash }; });
  await ready;
  try { await assert.rejects(() => executeLocalWorkflowSubmission(action, async () => ({ txHash })), errorCode('WORKFLOW_EXECUTION_LOCKED')); }
  finally { release(); await first; }
}));

test('eight processes initialize one compatible encryption key without overwriting existing records', { timeout: 30_000 }, async () => isolated(async (root, children) => {
  const workers = Array.from({ length: 8 }, (_, index) => startWorker(root, children, 'initialize-key', `record-${index}`));
  await Promise.all(workers.map((worker) => worker.begin()));
  const deadline = Date.now() + 15_000;
  while (fs.readdirSync(root).filter((entry) => entry.startsWith('key-ready-')).length < 8) {
    if (Date.now() > deadline) throw new Error('Workers did not reach missing-key barrier');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  fs.writeFileSync(path.join(root, 'release-key-startup'), 'go', { mode: 0o600 });
  const results = await Promise.all(workers.map((worker) => worker.next('result')));
  assert.ok(results.every((result) => result.ok), JSON.stringify(results));
  await Promise.all(workers.map((worker) => worker.exit));
  const keyBefore = fs.readFileSync(path.join(root, '.encryption-key'));
  assert.equal(keyBefore.length, 32);
  for (let index = 0; index < 8; index++) {
    assert.deepEqual(await loadEncryptedStorageRecord('startup-race', `record-${index}`), { id: `record-${index}`, marker: 'mock-only' });
  }
  await prepareLocalWorkflowExecution(action);
  assert.deepEqual(fs.readFileSync(path.join(root, '.encryption-key')), keyBefore);
}));

test('two actual processes cannot submit the same prepared request concurrently', { timeout: 30_000 }, async () => isolated(async (root, children) => {
  await prepareLocalWorkflowExecution(action);
  const first = startWorker(root, children, 'hold-after-accept');
  await first.begin(); await first.next('boundary');
  const second = startWorker(root, children, 'submit');
  await second.begin();
  assert.deepEqual(await second.next('result'), { type: 'result', ok: false, code: 'WORKFLOW_EXECUTION_LOCKED' });
  await second.exit;
  assert.equal(countAcceptances(root), 1);
  assert.equal(first.child.kill('SIGKILL'), true); await first.exit;
  assert.equal(first.child.signalCode, 'SIGKILL');
}));

for (const mode of ['hold-prepared', 'hold-before-accept', 'hold-after-accept', 'hold-after-persist']) {
  test(`fresh-process recovery after SIGKILL at ${mode} never blindly resubmits`, { timeout: 30_000 }, async () => isolated(async (root, children) => {
    await prepareLocalWorkflowExecution(action);
    const first = startWorker(root, children, mode);
    await first.begin(); await first.next('boundary');
    assert.equal(first.child.kill('SIGKILL'), true); await first.exit;
    assert.equal(first.child.signalCode, 'SIGKILL');
    const retry = startWorker(root, children, 'submit');
    await retry.begin();
    const result = await retry.next('result'); await retry.exit;
    if (mode === 'hold-prepared') {
      assert.equal(result.ok, true); assert.equal(countAcceptances(root), 1);
    } else if (mode === 'hold-after-persist') {
      assert.equal(result.code, 'WORKFLOW_GOAL_ALREADY_SUBMITTED'); assert.equal(countAcceptances(root), 1);
    } else {
      assert.equal(result.code, 'WORKFLOW_EXECUTION_LOCKED');
      const before = countAcceptances(root);
      // TEST ONLY: prove the submitting record is a second barrier even if an
      // operator removes the abandoned lock. Production provides no such cleanup.
      fs.unlinkSync(path.join(root, 'workflow-executions', `${action.requestId}.goal.lock`));
      const withoutLock = startWorker(root, children, 'submit');
      await withoutLock.begin();
      assert.equal((await withoutLock.next('result')).code, 'WORKFLOW_EXECUTION_UNCERTAIN'); await withoutLock.exit;
      assert.equal(countAcceptances(root), before);
      assert.equal(before, mode === 'hold-after-accept' ? 1 : 0);
    }
  }));
}

test('existing malformed encryption key is never overwritten or silently regenerated', async () => isolated(async (root) => {
  const keyFile = path.join(root, '.encryption-key');
  fs.writeFileSync(keyFile, 'invalid-key', { mode: 0o600 });
  await assert.rejects(() => prepareLocalWorkflowExecution(action), /invalid length/);
  assert.equal(fs.readFileSync(keyFile, 'utf8'), 'invalid-key');
}));

test('directory flush failure after submitting replacement still prevents provider access and retry', async (t) => isolated(async () => {
  await prepareLocalWorkflowExecution(action);
  const rename = fs.renameSync;
  const sync = fs.fsyncSync;
  let published = false;
  const replaceMock = t.mock.method(fs, 'renameSync', (...args: Parameters<typeof fs.renameSync>) => {
    const result = rename(...args); published = true; return result;
  });
  const syncMock = t.mock.method(fs, 'fsyncSync', (fd: number) => {
    if (published) throw new Error('injected flush failure after publication');
    return sync(fd);
  });
  let calls = 0;
  const submit = async () => { calls++; return { txHash }; };
  try { await assert.rejects(() => executeLocalWorkflowSubmission(action, submit), /injected/); }
  finally { replaceMock.mock.restore(); syncMock.mock.restore(); }
  assert.equal(calls, 0);
  assert.equal((await loadLocalWorkflowExecution(action.requestId))?.state, 'submitting');
  await assert.rejects(() => executeLocalWorkflowSubmission(action, submit), errorCode('WORKFLOW_EXECUTION_UNCERTAIN'));
}));

test('whitelisted action persistence does not copy arbitrary session or private-key properties', async () => isolated(async (root) => {
  const extra = { ...action, sessionPayload: { secret: 'mock-redaction-sentinel' },
    goal: { ...action.goal, privateKey: 'mock-redaction-sentinel' } };
  const record = await prepareLocalWorkflowExecution(extra);
  assert.equal(JSON.stringify(record).includes('mock-redaction-sentinel'), false);
  const raw = fs.readFileSync(path.join(root, 'workflow-executions', `${action.requestId}.goal.json`), 'utf8');
  assert.equal(raw.includes('test-approval'), false);
  assert.equal(fs.statSync(path.join(root, 'workflow-executions')).mode & 0o777, 0o700);
}));
