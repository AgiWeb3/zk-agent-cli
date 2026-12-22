import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { reconcileWorkflowExecution } from '../src/workflow-reconcile.js';
import { loadEncryptedStorageRecord, writeEncryptedStorageRecordDurably } from '../src/storage.js';
import { createLocalWorkflowExecutionStore, requireWorkflowExecutionStore, workflowExecutionSchemaVersion,
  type WorkflowExecutionRequest, type WorkflowPaymentExecutionBinding } from '../src/workflow-execution.js';
import { loadLocalWorkflowExecution, prepareLocalWorkflowExecution,
  type LocalWorkflowPaymentAction } from '../src/workflow-execution-store.js';
import { workerAction } from './fixtures/workflow-execution-action.mjs';

const txHash = `0x${'aa'.repeat(32)}`;
const binding: WorkflowPaymentExecutionBinding = { accountKind: 'smart-account', profile: 'sed-lite',
  executionAddress: `0x${'bb'.repeat(20)}`, encoding: 'eravm-native-direct-v1' };
const legacyAction = (): LocalWorkflowPaymentAction => structuredClone(workerAction) as LocalWorkflowPaymentAction;
const action = (): LocalWorkflowPaymentAction => ({ ...legacyAction(), execution: { ...binding } });
function request(input = action()): WorkflowExecutionRequest {
  const { phase, approvalReference, execution, ...value } = input;
  return value;
}
const key = `${workerAction.requestId}.goal`;
async function isolated(run: (root: string) => Promise<void>) {
  const previous = process.env.ZK_AGENT_STORAGE_DIR;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-agent-binding-'));
  process.env.ZK_AGENT_STORAGE_DIR = root;
  try { await run(root); } finally {
    if (previous === undefined) delete process.env.ZK_AGENT_STORAGE_DIR;
    else process.env.ZK_AGENT_STORAGE_DIR = previous;
    fs.rmSync(root, { recursive: true, force: true });
  }
}
async function seedRequest(version: number, input = request()) {
  await writeEncryptedStorageRecordDurably('workflow-execution-requests', key,
    { format: 'zk-agent-workflow-execution-request', version, request: input }, true);
}
async function seedJournal(version: number, input: unknown, state = 'prepared') {
  await writeEncryptedStorageRecordDurably('workflow-executions', key,
    { format: 'zk-agent-local-workflow-execution', version, action: input, state,
      createdAt: '2026-12-22T00:00:00.000Z', updatedAt: '2026-12-22T00:00:00.000Z',
      ...(state === 'submitted' ? { txHash } : {}) }, true);
}

test('new allocation declares v2 provenance without inventing a pre-approval binding', async () => isolated(async () => {
  const store = createLocalWorkflowExecutionStore();
  assert.equal(requireWorkflowExecutionStore(store, true), store);
  await store.createRequest(request());
  assert.deepEqual(await loadEncryptedStorageRecord('workflow-execution-requests', key),
    { format: 'zk-agent-workflow-execution-request', version: 2, request: request() });
  const evidence = await store.inspect(workerAction.requestId);
  assert.equal(evidence?.schemaVersion, 2);
  assert.equal(evidence?.state, 'reserved');
  assert.equal(evidence?.action, undefined);
  assert.equal(await loadLocalWorkflowExecution(workerAction.requestId), null);
}));

test('v2 cannot omit its binding or be prepared as v1; provenance bytes stay unchanged', async () => isolated(async (root) => {
  const store = createLocalWorkflowExecutionStore();
  await store.createRequest(request());
  const file = path.join(root, 'workflow-execution-requests', `${key}.json`);
  const before = fs.readFileSync(file);
  let calls = 0;
  await assert.rejects(() => store.execute(request(), legacyAction(), async () => { calls++; return { txHash }; }),
    { code: 'WORKFLOW_EXECUTION_BINDING_REQUIRED' });
  await assert.rejects(() => prepareLocalWorkflowExecution(legacyAction()), { code: 'WORKFLOW_EXECUTION_BINDING_REQUIRED' });
  assert.equal(calls, 0);
  assert.equal(await loadLocalWorkflowExecution(workerAction.requestId), null);
  assert.deepEqual(fs.readFileSync(file), before);
}));

test('v2 public binding is durably submitting under lock before access, with no arbitrary fields persisted', async () => isolated(async () => {
  const store = createLocalWorkflowExecutionStore();
  await store.createRequest(request());
  const input = action();
  Object.assign(input.execution!, { privateFixtureMetadata: 'must-not-persist' });
  let calls = 0;
  await store.execute(request(), input, async () => {
    calls++;
    const record = (await loadLocalWorkflowExecution(input.requestId))!;
    assert.equal(record.version, 2); assert.equal(record.state, 'submitting');
    assert.deepEqual(record.action.execution, binding);
    assert.equal((await store.inspect(input.requestId))?.locked, true);
    assert.doesNotMatch(JSON.stringify(record), /must-not-persist|privateFixtureMetadata/);
    return { txHash };
  });
  await assert.rejects(() => store.execute(request(), input, async () => { calls++; return { txHash }; }),
    { code: 'WORKFLOW_GOAL_ALREADY_SUBMITTED' });
  assert.equal(calls, 1);
}));

test('binding is captured before the first adapter await, not from a moving caller object', async () => isolated(async () => {
  const store = createLocalWorkflowExecutionStore();
  await store.createRequest(request());
  const input = action();
  const pending = store.execute(request(), input, async () => {
    assert.deepEqual((await loadLocalWorkflowExecution(input.requestId))?.action.execution, binding);
    return { txHash };
  });
  input.execution!.executionAddress = `0x${'cc'.repeat(20)}`;
  await pending;
}));

for (const field of ['accountKind', 'profile', 'executionAddress', 'encoding'] as const) {
  test(`prepared v2 cannot change ${field}; unchanged binding can continue after a pre-submit write failure`, async () => isolated(async () => {
    const store = createLocalWorkflowExecutionStore();
    await store.createRequest(request());
    const rename = fs.renameSync;
    fs.renameSync = ((source, dest) => {
      if (String(dest).includes(`${path.sep}workflow-executions${path.sep}`)) throw new Error('injected pre-submit write failure');
      return rename(source, dest);
    }) as typeof fs.renameSync;
    let calls = 0;
    try { await assert.rejects(() => store.execute(request(), action(), async () => { calls++; return { txHash }; })); }
    finally { fs.renameSync = rename; }
    assert.equal((await loadLocalWorkflowExecution(workerAction.requestId))?.state, 'prepared');
    const changed = action();
    if (field === 'accountKind') Object.assign(changed.execution!, { accountKind: 'eoa', profile: null, encoding: 'eoa-direct-v1' });
    if (field === 'profile') changed.execution!.profile = 'daily-spend-limit';
    if (field === 'executionAddress') changed.execution!.executionAddress = `0x${'cc'.repeat(20)}`;
    if (field === 'encoding') changed.execution!.encoding = 'unspecified';
    await assert.rejects(() => store.execute(request(), changed, async () => { calls++; return { txHash }; }),
      { code: 'WORKFLOW_EXECUTION_ACTION_MISMATCH' });
    assert.equal(calls, 0);
    await store.execute(request(), action(), async () => { calls++; return { txHash }; });
    assert.equal(calls, 1);
  }));
}

const malformed: unknown[] = [null, [], {}, ...[
  { accountKind: 'other' }, { profile: undefined }, { profile: '' }, { profile: 'x'.repeat(65) },
  { executionAddress: '0x1234' }, { executionAddress: null }, { encoding: undefined }, { encoding: '' },
  { encoding: 'x'.repeat(97) }, { encoding: 'private fixture text' }, { encoding: 'eoa-direct-v1' },
  { accountKind: 'eoa', encoding: 'eoa-direct-v1' }
].map((fields) => ({ ...binding, ...fields }))];
for (const [index, value] of malformed.entries()) {
  test(`malformed v2 binding ${index + 1} is rejected before any journal or submit`, async () => isolated(async () => {
    const store = createLocalWorkflowExecutionStore(); await store.createRequest(request());
    const input = { ...action(), execution: value } as LocalWorkflowPaymentAction;
    let calls = 0;
    await assert.rejects(() => store.execute(request(), input, async () => { calls++; return { txHash }; }),
      { code: 'WORKFLOW_EXECUTION_BINDING_INVALID' });
    assert.equal(calls, 0); assert.equal(await loadLocalWorkflowExecution(workerAction.requestId), null);
  }));
}

for (const token of [false, true]) for (const prepared of [false, true]) {
  test(`old v1 ${token ? 'token' : 'native'} ${prepared ? 'prepared' : 'reserved'} keeps its version and existing submission behavior`, async () => isolated(async (root) => {
    const legacy = legacyAction() as LocalWorkflowPaymentAction;
    if (token) legacy.goal = { ...legacy.goal, intent: 'send-token', tokenAddress: `0x${'dd'.repeat(20)}`, decimals: 18 };
    const original = request(legacy); await seedRequest(1, original);
    if (prepared) await seedJournal(1, legacy);
    const file = path.join(root, 'workflow-execution-requests', `${key}.json`);
    const before = fs.readFileSync(file);
    const store = createLocalWorkflowExecutionStore();
    const inspection = await store.inspect(legacy.requestId);
    assert.equal(inspection?.schemaVersion, 1); assert.equal(inspection?.action?.execution, undefined);
    assert.deepEqual(fs.readFileSync(file), before);
    await assert.rejects(() => store.execute(original, { ...legacy, execution: binding }, async () => ({ txHash })),
      { code: 'WORKFLOW_EXECUTION_BINDING_REQUIRED' });
    await store.execute(original, legacy, async () => {
      const record = (await loadLocalWorkflowExecution(legacy.requestId))!;
      assert.equal(record.version, 1); assert.equal(record.action.execution, undefined);
      return { txHash };
    });
    assert.deepEqual(fs.readFileSync(file), before);
  }));
}

for (const [requestVersion, journalVersion] of [[1, 2], [2, 1], [3, 2], [2, 3]]) {
  test(`mixed/unknown request v${requestVersion} and journal v${journalVersion} never submit or migrate`, async () => isolated(async (root) => {
    await seedRequest(requestVersion);
    await seedJournal(journalVersion, journalVersion === 1 ? legacyAction() : action());
    const file = path.join(root, 'workflow-executions', `${key}.json`); const before = fs.readFileSync(file);
    const store = createLocalWorkflowExecutionStore(); let calls = 0;
    await assert.rejects(() => store.inspect(workerAction.requestId), { code: 'WORKFLOW_EXECUTION_CORRUPT' });
    await assert.rejects(() => store.execute(request(), journalVersion === 1 ? legacyAction() : action(),
      async () => { calls++; return { txHash }; }), { code: 'WORKFLOW_EXECUTION_CORRUPT' });
    assert.equal(calls, 0); assert.deepEqual(fs.readFileSync(file), before);
  }));
}

for (const version of [1, 2]) {
  test(`v${version} journal cannot add/drop execution to masquerade as another revision`, async () => isolated(async () => {
    await seedRequest(version);
    await seedJournal(version, version === 1 ? action() : legacyAction());
    await assert.rejects(() => createLocalWorkflowExecutionStore().inspect(workerAction.requestId), { code: 'WORKFLOW_EXECUTION_CORRUPT' });
  }));
  for (const state of ['submitting', 'submitted', 'unknown']) {
    test(`v${version} ${state} is still an irreversible submission barrier`, async () => isolated(async () => {
      const input = version === 1 ? legacyAction() : action();
      await seedRequest(version); await seedJournal(version, input, state);
      let calls = 0;
      await assert.rejects(() => createLocalWorkflowExecutionStore().execute(request(), input, async () => { calls++; return { txHash }; }),
        { code: state === 'submitted' ? 'WORKFLOW_GOAL_ALREADY_SUBMITTED' : 'WORKFLOW_EXECUTION_UNCERTAIN' });
      assert.equal(calls, 0);
    }));
  }
}

test('adapter negotiation preserves old v1 continuation but forbids silent v2 allocation/downgrade', () => {
  const store = createLocalWorkflowExecutionStore();
  const { requestSchemaVersion, ...old } = store;
  assert.equal(requireWorkflowExecutionStore(old), old);
  assert.throws(() => requireWorkflowExecutionStore(old, true), { code: 'WORKFLOW_EXECUTION_ADAPTER_INCOMPATIBLE' });
  const evidence = { provenance: 'new-request', state: 'reserved', locked: false } as const;
  assert.equal(workflowExecutionSchemaVersion(old, evidence), 1);
  assert.throws(() => workflowExecutionSchemaVersion(store, evidence), { code: 'WORKFLOW_EXECUTION_ADAPTER_INCOMPATIBLE' });
  assert.throws(() => workflowExecutionSchemaVersion(old, { ...evidence, schemaVersion: 2 }), { code: 'WORKFLOW_EXECUTION_ADAPTER_INCOMPATIBLE' });
});

for (const version of [1, 2]) {
  test(`v${version} inspect/reconcile remain read-only without wallet/checkpoint or state upgrade`, async () => isolated(async (root) => {
    await seedRequest(version); await seedJournal(version, version === 1 ? legacyAction() : action(), 'submitted');
    const files = ['workflow-execution-requests', 'workflow-executions'].map((name) => path.join(root, name, `${key}.json`));
    const before = files.map((file) => fs.readFileSync(file));
    const store = createLocalWorkflowExecutionStore(); let calls = 0;
    const result = await reconcileWorkflowExecution({ requestId: workerAction.requestId }, { executionStore: store,
      getTransactionReceipt: async (query) => { calls++; assert.deepEqual(query, { chainId: 300, txHash }); return { ...query, receipt: null }; } });
    assert.equal(result.outcome, 'not-found'); assert.equal(result.execution?.schemaVersion, version);
    assert.equal(result.paymentVerified, false); assert.equal(result.finality, 'not-assessed');
    assert.equal(result.resubmissionAllowed, false); assert.equal(calls, 1);
    assert.equal(result.execution?.action?.execution?.profile, version === 1 ? undefined : 'sed-lite');
    files.forEach((file, index) => assert.deepEqual(fs.readFileSync(file), before[index]));
  }));
}

test('v2 stored extra binding fields are corruption, not silently stripped and rewritten', async () => isolated(async (root) => {
  await seedRequest(2);
  await seedJournal(2, { ...action(), execution: { ...binding, privateFixtureMetadata: 'do-not-erase-evidence' } });
  const file = path.join(root, 'workflow-executions', `${key}.json`); const before = fs.readFileSync(file);
  await assert.rejects(() => createLocalWorkflowExecutionStore().inspect(workerAction.requestId), { code: 'WORKFLOW_EXECUTION_CORRUPT' });
  assert.deepEqual(fs.readFileSync(file), before);
}));
