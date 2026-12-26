import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { createLocalWorkflowExecutionStore, requireSignedHashWorkflowExecutionStore,
  workflowExecutionSchemaVersion, assertWorkflowBroadcastProvenance,
  type LocalWorkflowPaymentAction, type WorkflowExecutionRequest, type WorkflowExecutionStore,
  type WorkflowSignedHashSubmissionContext } from '../src/workflow-execution.js';
import { executeLocalWorkflowSubmission, prepareLocalWorkflowExecution } from '../src/workflow-execution-store.js';
import { planWorkflowRecovery } from '../src/workflow-recovery-plan.js';
import { reconcileWorkflowExecution } from '../src/workflow-reconcile.js';
import { loadEncryptedStorageRecord, writeEncryptedStorageRecordDurably } from '../src/storage.js';
import { signedAction, signedRequest, signedHash } from './fixtures/workflow-signed-hash.mjs';

const request = signedRequest as WorkflowExecutionRequest;
const action = signedAction as LocalWorkflowPaymentAction;
const hash = signedHash;
const otherHash = `0x${'bb'.repeat(32)}`;
const code = (expected: string) => (error: unknown) => error instanceof Error && 'code' in error && error.code === expected;
async function isolated(run: (root: string, children: ChildProcess[]) => Promise<void>) {
  const keys = ['ZK_AGENT_STORAGE_DIR', 'ZK_AGENT_ENFORCE_TEST_STORAGE', 'HOME'] as const;
  const saved = keys.map((key) => process.env[key]);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-v3-store-')); const children: ChildProcess[] = [];
  const fetch = globalThis.fetch;
  process.env.ZK_AGENT_STORAGE_DIR = root; process.env.ZK_AGENT_ENFORCE_TEST_STORAGE = '1'; process.env.HOME = root;
  globalThis.fetch = async () => assert.fail('No real network');
  try { await run(root, children); } finally {
    for (const child of children) if (child.exitCode === null && child.signalCode === null) {
      const closed = new Promise((resolve) => child.once('close', resolve)); child.kill('SIGKILL'); await closed;
    }
    for (const [i, key] of keys.entries()) { if (saved[i] === undefined) delete process.env[key]; else process.env[key] = saved[i]; }
    globalThis.fetch = fetch; fs.rmSync(root, { recursive: true, force: true });
  }
}
async function fixture() { const store = createLocalWorkflowExecutionStore(); await store.createSignedHashRequest(request); return store; }
const recordPath = (root: string) => path.join(root, 'workflow-executions', `${request.requestId}.goal.json`);
const inspected = () => createLocalWorkflowExecutionStore().inspect(request.requestId);

test('v2 remains the default allocation; v3 is explicit and coexists in the same store', async () => isolated(async () => {
  const store = await fixture(); const legacy = { ...request, requestId: 'existing-default-v2' };
  await store.createRequest(legacy);
  assert.equal(store.requestSchemaVersion, 2); assert.equal(store.signedHashSubmissionVersion, 1);
  assert.equal((await inspected())?.schemaVersion, 3); assert.equal((await store.inspect(legacy.requestId))?.schemaVersion, 2);
  await store.execute(legacy, { ...action, requestId: legacy.requestId }, async function () {
    assert.equal(arguments.length, 0); return { txHash: hash };
  });
  await store.executeWithSignedHash(request, action, async (context) => {
    assert.equal((await inspected())?.state, 'submitting'); assert.equal((await inspected())?.txHash, undefined);
    await context.persistSignedTransactionHash(hash);
    const record = await inspected(); assert.equal(record?.state, 'submitting'); assert.equal(record.txHash, hash); assert.equal(record.locked, true);
    return { txHash: hash };
  });
  assert.equal((await inspected())?.state, 'submitted');
  assert.equal((await store.inspect(legacy.requestId))?.schemaVersion, 2);
}));

for (const version of [2,3] as const) test(`an existing v${version} identity cannot be reallocated or migrated`, async () => isolated(async () => {
  const store = createLocalWorkflowExecutionStore();
  await (version === 2 ? store.createRequest(request) : store.createSignedHashRequest(request));
  for (const allocate of [store.createRequest, store.createSignedHashRequest]) {
    await assert.rejects(allocate(request), code('WORKFLOW_EXECUTION_REQUEST_EXISTS'));
  }
  let calls = 0;
  await assert.rejects(version === 2 ? store.executeWithSignedHash(request, action, async () => { calls++; return { txHash: hash }; })
    : store.execute(request, action, async () => { calls++; return { txHash: hash }; }), code('WORKFLOW_EXECUTION_BINDING_REQUIRED'));
  assert.equal(calls, 0); assert.equal((await inspected())?.state, 'reserved');
  assert.equal((await inspected())?.schemaVersion, version);
}));

test('missing provenance and legacy low-level paths never invoke a v3 callback', async () => isolated(async () => {
  const store = createLocalWorkflowExecutionStore(); let calls = 0;
  await assert.rejects(store.executeWithSignedHash(request, action, async () => { calls++; return { txHash: hash }; }), code('WORKFLOW_EXECUTION_PROVENANCE_REQUIRED'));
  await store.createSignedHashRequest(request);
  await assert.rejects(prepareLocalWorkflowExecution(action), code('WORKFLOW_EXECUTION_BINDING_REQUIRED'));
  await store.executeWithSignedHash(request, action, async (context) => { await context.persistSignedTransactionHash(hash); return { txHash: hash }; });
  await assert.rejects(executeLocalWorkflowSubmission(action, async () => { calls++; return { txHash: hash }; }), code('WORKFLOW_SIGNED_HASH_PROTOCOL_REQUIRED'));
  assert.equal(calls, 0);
}));

for (const missing of ['signedHashSubmissionVersion','createSignedHashRequest','executeWithSignedHash']) {
  test(`v3 submission negotiation requires ${missing}, not just a version label`, () => {
    const store = { ...createLocalWorkflowExecutionStore(), [missing]: undefined };
    assert.throws(() => requireSignedHashWorkflowExecutionStore(store as WorkflowExecutionStore), code('WORKFLOW_EXECUTION_ADAPTER_INCOMPATIBLE'));
  });
}

for (const [label, change] of Object.entries({
  unsigned: (a: LocalWorkflowPaymentAction) => { a.approvalReference = 'unsigned-evaluation:not-authorization'; a.unsignedEvaluation = { kind: 'evm-eip1559-unsigned-v1', unsignedTransactionHash: hash }; },
  sentinel: (a: LocalWorkflowPaymentAction) => { a.approvalReference = 'unsigned-evaluation:not-authorization'; },
  account: (a: LocalWorkflowPaymentAction) => { a.execution!.accountKind = 'smart-account'; },
  encoding: (a: LocalWorkflowPaymentAction) => { a.execution!.encoding = 'eoa-direct-v1'; },
  sender: (a: LocalWorkflowPaymentAction) => { a.execution!.executionAddress = a.goal.to; },
  fee: (a: LocalWorkflowPaymentAction) => { a.goal.paymaster = { mode: 'sponsored' }; }
})) test(`v3 rejects unsupported ${label} without preparing or invoking a callback`, async () => isolated(async () => {
  const store = await fixture(); const changed = structuredClone(action); change(changed); let calls = 0;
  await assert.rejects(store.executeWithSignedHash(request, changed, async () => { calls++; return { txHash: hash }; }));
  assert.equal(calls, 0); assert.equal((await inspected())?.state, 'reserved');
}));

for (const scenario of ['no-hash','invalid-hash','result-mismatch','commit-conflict','swallowed-conflict','throw-after-hash','unawaited-commit'] as const) {
  test(`v3 callback ${scenario} cannot lose/replace the first hash or permit replay`, async () => isolated(async () => {
    const store = await fixture(); let calls = 0;
    const run = store.executeWithSignedHash(request, action, async (context) => {
      calls++;
      if (scenario === 'no-hash') return { txHash: hash };
      if (scenario === 'invalid-hash') { await context.persistSignedTransactionHash('0x1234'); return { txHash: hash }; }
      if (scenario === 'unawaited-commit') { void context.persistSignedTransactionHash(hash); return { txHash: hash }; }
      await context.persistSignedTransactionHash(hash);
      if (scenario === 'commit-conflict') await context.persistSignedTransactionHash(otherHash);
      if (scenario === 'swallowed-conflict') await assert.rejects(context.persistSignedTransactionHash(otherHash), code('WORKFLOW_SIGNED_HASH_INVALID'));
      if (scenario === 'throw-after-hash') throw new Error('SYNTHETIC_RPC_ERROR');
      return { txHash: scenario === 'result-mismatch' ? otherHash : hash };
    });
    if (scenario === 'unawaited-commit') await run; else await assert.rejects(run, code('WORKFLOW_EXECUTION_UNCERTAIN'));
    const record = await inspected();
    assert.equal(record?.txHash, ['no-hash','invalid-hash'].includes(scenario) ? undefined : hash);
    assert.equal(record?.state, scenario === 'unawaited-commit' ? 'submitted' : 'unknown');
    await assert.rejects(createLocalWorkflowExecutionStore().executeWithSignedHash(request, action, async () => { calls++; return { txHash: hash }; }));
    assert.equal(calls, 1);
  }));
}

test('same hash is idempotent while active; escaped contexts cannot write after return', async () => isolated(async (root) => {
  const store = await fixture(); let escaped!: WorkflowSignedHashSubmissionContext;
  await store.executeWithSignedHash(request, action, async (context) => {
    escaped = context;
    const first = context.persistSignedTransactionHash(hash);
    const duplicate = context.persistSignedTransactionHash(`0x${hash.slice(2).toUpperCase()}`);
    assert.equal(first, duplicate); await first;
    const before = fs.readFileSync(recordPath(root));
    await context.persistSignedTransactionHash(hash); assert.deepEqual(fs.readFileSync(recordPath(root)), before);
    return { txHash: hash };
  });
  const before = fs.readFileSync(recordPath(root));
  await assert.rejects(escaped.persistSignedTransactionHash(otherHash), code('WORKFLOW_SIGNED_HASH_INVALID'));
  assert.deepEqual(fs.readFileSync(recordPath(root)), before); assert.equal((await inspected())?.txHash, hash);
}));

test('input mutation during submission never changes persisted request/action/hash', async () => isolated(async () => {
  const store = await fixture(); const movingRequest = structuredClone(request); const movingAction = structuredClone(action);
  await store.executeWithSignedHash(movingRequest, movingAction, async (context) => {
    movingRequest.goal.amount = '99'; movingAction.walletAddress = movingAction.goal.to;
    await context.persistSignedTransactionHash(hash); return { txHash: hash };
  });
  const record = await inspected(); assert.deepEqual(record?.request, request); assert.deepEqual(record.action, action);
  const saved = await loadEncryptedStorageRecord<Record<string, unknown>>('workflow-executions', `${request.requestId}.goal`);
  assert.deepEqual(Object.keys(saved!).sort(), ['action','createdAt','format','state','txHash','updatedAt','version']);
}));

for (const stage of ['hash-rename','hash-file-flush','hash-directory-flush','final-writes'] as const) {
  test(`${stage} failure never permits a broadcast before durable hash, or loses an already flushed hash`, async (t) => isolated(async (root) => {
    const store = await fixture(); let mockBroadcasts = 0; let injected = false;
    await assert.rejects(store.executeWithSignedHash(request, action, async (context) => {
      const rename = fs.renameSync; const fsync = fs.fsyncSync; const open = fs.openSync;
      const paths = new Map<number, string>(); let published = false;
      const openMock = t.mock.method(fs, 'openSync', (...args: Parameters<typeof fs.openSync>) => {
        const fd = open(...args); paths.set(fd, String(args[0])); return fd;
      });
      const renameMock = t.mock.method(fs, 'renameSync', (from: fs.PathLike, to: fs.PathLike) => {
        if (String(to) === recordPath(root)) {
          if (stage === 'hash-rename' && !injected) { injected = true; throw new Error('SYNTHETIC_RENAME'); }
          if (stage === 'final-writes' && published) { injected = true; throw new Error('SYNTHETIC_FINAL_WRITE'); }
          published = true;
        }
        return rename(from, to);
      });
      const syncMock = t.mock.method(fs, 'fsyncSync', (fd: number) => {
        const file = paths.get(fd) ?? '';
        if (!injected && ((stage === 'hash-file-flush' && file.endsWith('.tmp') && file.includes('/workflow-executions/')) ||
            (stage === 'hash-directory-flush' && published && file === path.dirname(recordPath(root))))) {
          injected = true; throw new Error('SYNTHETIC_FLUSH');
        }
        return fsync(fd);
      });
      try {
        await context.persistSignedTransactionHash(hash); mockBroadcasts++;
        assert.equal((await inspected())?.txHash, hash);
        if (stage === 'final-writes') return { txHash: hash };
        assert.fail('Hash persistence should have failed');
      } finally {
        // Leave final-write injection active across the store terminal writes.
        if (stage !== 'final-writes') renameMock.mock.restore();
        syncMock.mock.restore(); openMock.mock.restore();
      }
    }), code('WORKFLOW_EXECUTION_UNCERTAIN'));
    assert.equal(injected, true); assert.equal(mockBroadcasts, stage === 'final-writes' ? 1 : 0);
    const record = await inspected(); assert.equal(record?.txHash, hash);
    assert.equal(record?.state, stage === 'final-writes' ? 'submitting' : 'unknown');
  }));
}

for (const corruption of ['prepared-hash','revision','orphan','unsigned','action-mismatch'] as const) {
  test(`v3 loader rejects ${corruption} instead of querying or repairing it`, async () => isolated(async () => {
    const store = await fixture();
    await assert.rejects(store.executeWithSignedHash(request, action, async (context) => { await context.persistSignedTransactionHash(hash); throw new Error('stop'); }));
    const saved = await loadEncryptedStorageRecord<any>('workflow-executions', `${request.requestId}.goal`);
    if (corruption === 'prepared-hash') saved.state = 'prepared';
    if (corruption === 'revision') saved.version = 2;
    if (corruption === 'action-mismatch') saved.action.goal.amount = '42';
    if (corruption === 'unsigned') {
      saved.action.approvalReference = 'unsigned-evaluation:not-authorization';
      saved.action.unsignedEvaluation = { kind: 'evm-eip1559-unsigned-v1', unsignedTransactionHash: hash };
    }
    if (corruption === 'orphan') {
      fs.unlinkSync(path.join(process.env.ZK_AGENT_STORAGE_DIR!, 'workflow-execution-requests', `${request.requestId}.goal.json`));
    }
    await writeEncryptedStorageRecordDurably('workflow-executions', `${request.requestId}.goal`, saved);
    await assert.rejects(planWorkflowRecovery({ requestId: request.requestId, queryReceipt: true }, {
      executionStore: store, getTransactionReceipt: async () => assert.fail('No query')
    }), code('WORKFLOW_EXECUTION_CORRUPT'));
  }));
}

test('v2 custom adapters cannot claim v3 recovery; generic workflow refuses before readiness', async () => isolated(async () => {
  const store = await fixture(); const evidence = await inspected();
  const legacy: WorkflowExecutionStore = { requestSchemaVersion: 2, createRequest: store.createRequest,
    assertRequest: store.assertRequest, execute: store.execute, inspect: store.inspect };
  assert.throws(() => workflowExecutionSchemaVersion(legacy, evidence!), code('WORKFLOW_EXECUTION_ADAPTER_INCOMPATIBLE'));
  await assert.rejects(reconcileWorkflowExecution({ requestId: request.requestId }, { executionStore: legacy }), code('WORKFLOW_EXECUTION_ADAPTER_INCOMPATIBLE'));
  await assert.rejects(assertWorkflowBroadcastProvenance({ broadcast: true, requestId: request.requestId,
    goal: request.goal, wallet: { walletName: request.walletName, walletAddress: request.walletAddress, chainId: request.chainId } as never
  }, store), code('WORKFLOW_SIGNED_HASH_PROTOCOL_REQUIRED'));
}));

function startWorker(root: string, children: ChildProcess[], mode: string) {
  const worker = fileURLToPath(new URL('./fixtures/workflow-signed-hash-worker.mjs', import.meta.url));
  const child = spawn(process.execPath, ['--import', 'tsx', worker, mode], { env: {
    PATH: process.env.PATH, NODE_OPTIONS: process.env.NODE_OPTIONS, HOME: root, USERPROFILE: root,
    ZK_AGENT_STORAGE_DIR: root, ZK_AGENT_ENFORCE_TEST_STORAGE: '1'
  }, stdio: ['ignore','ignore','pipe','ipc'] });
  children.push(child); child.stderr?.resume();
  const messages: any[] = []; const listeners = new Set<() => void>(); let ended = false; let failed: Error | undefined;
  child.on('message', (message) => { messages.push(message); for (const fn of listeners) fn(); });
  child.on('error', (error) => { failed = error; for (const fn of listeners) fn(); });
  const exit = new Promise<void>((resolve) => child.once('close', () => { ended = true; for (const fn of listeners) fn(); resolve(); }));
  const next = (type: string): Promise<any> => new Promise((resolve, reject) => {
    const timer = setTimeout(() => { listeners.delete(check); reject(new Error(`Worker timeout: ${type}`)); }, 15_000);
    function check() {
      const index = messages.findIndex((m) => m.type === type);
      if (index >= 0 || failed || ended) {
        clearTimeout(timer); listeners.delete(check);
        if (index >= 0) resolve(messages.splice(index, 1)[0]); else reject(failed ?? new Error(`Worker ended: ${type}`));
      }
    }
    listeners.add(check); check();
  });
  return { child, next, exit, begin: async () => { await next('ready'); child.send({ type: 'begin' }); } };
}
for (const stage of ['before-hash','after-hash','after-broadcast','submitted'] as const) {
  test(`SIGKILL at ${stage} preserves the original evidence/lock and never authorizes replay`, async () => isolated(async (root, children) => {
    const store = await fixture(); const worker = startWorker(root, children, stage); await worker.begin(); await worker.next('boundary');
    const before = await inspected(); assert.equal(before?.locked, stage !== 'submitted');
    assert.equal(before.txHash, stage === 'before-hash' ? undefined : hash);
    worker.child.kill('SIGKILL'); await worker.exit;
    assert.deepEqual(await inspected(), before);
    let queries = 0;
    const recovery = await planWorkflowRecovery({ requestId: request.requestId, queryReceipt: true }, {
      executionStore: createLocalWorkflowExecutionStore(), getTransactionReceipt: async (query) => {
        queries++; assert.deepEqual(query, { chainId: request.chainId, txHash: hash }); return { ...query, receipt: null };
      }
    });
    assert.equal(queries, stage === 'before-hash' ? 0 : 1); assert.equal(recovery.resubmissionAllowed, false);
    assert.equal(recovery.execution?.locked, stage !== 'submitted'); assert.equal(recovery.paymentVerified, false);
    await assert.rejects(store.executeWithSignedHash(request, action, async () => assert.fail('No replay')), code(stage === 'submitted' ? 'WORKFLOW_GOAL_ALREADY_SUBMITTED' : 'WORKFLOW_EXECUTION_LOCKED'));
    assert.deepEqual(await inspected(), before);
    const counter = path.join(root, 'v3-mock-acceptances.log');
    const count = fs.existsSync(counter) ? fs.readFileSync(counter, 'utf8').trim().split('\n').length : 0;
    assert.equal(count, ['after-broadcast','submitted'].includes(stage) ? 1 : 0);
  }));
}

test('two independent processes with the same v3 ID produce at most one mock acceptance', async () => isolated(async (root, children) => {
  await fixture(); const a = startWorker(root, children, 'complete'); const b = startWorker(root, children, 'complete');
  await Promise.all([a.next('ready'),b.next('ready')]); a.child.send({ type: 'begin' }); b.child.send({ type: 'begin' });
  const results = await Promise.all([a.next('result'),b.next('result')]); await Promise.all([a.exit,b.exit]);
  assert.equal(results.filter((r) => r.ok).length, 1);
  assert.ok(['WORKFLOW_EXECUTION_LOCKED','WORKFLOW_GOAL_ALREADY_SUBMITTED'].includes(results.find((r) => !r.ok).code));
  assert.equal(fs.readFileSync(path.join(root, 'v3-mock-acceptances.log'), 'utf8'), 'accepted\n');
  assert.equal((await inspected())?.txHash, hash); assert.equal((await inspected())?.state, 'submitted');
}));
