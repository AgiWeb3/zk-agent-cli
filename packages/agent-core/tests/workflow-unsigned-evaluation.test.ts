import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { assertWorkflowBroadcastProvenance, createLocalWorkflowExecutionStore,
  prepareLocalUnsignedWorkflowEvaluation, type WorkflowExecutionRequest } from '../src/workflow-execution.js';
import { executeLocalWorkflowSubmission, loadLocalWorkflowExecution, prepareLocalWorkflowExecution,
  type LocalWorkflowPaymentAction } from '../src/workflow-execution-store.js';
import { planWorkflowRecovery } from '../src/workflow-recovery-plan.js';
import { reconcileWorkflowExecution } from '../src/workflow-reconcile.js';
import { writeEncryptedStorageRecordDurably } from '../src/storage.js';
import type { WalletSessionRecord } from '../src/providers.js';
import { runWorkflow, type WorkflowRunDeps } from '../src/workflow-run.js';

const from = `0x${'11'.repeat(20)}`;
const to = `0x${'22'.repeat(20)}`;
const action = (): LocalWorkflowPaymentAction => ({
  requestId: 'unsigned-evaluation-test', phase: 'goal', walletName: 'offline-fixture',
  walletAddress: from, chainId: 8022833, approvalReference: 'unsigned-evaluation:not-authorization',
  goal: { intent: 'send-native', to, amount: '0.001', paymaster: { mode: 'none' } },
  execution: { accountKind: 'eoa', profile: null, executionAddress: from, encoding: 'evm-eip1559-direct-v1' },
  unsignedEvaluation: { kind: 'evm-eip1559-unsigned-v1', unsignedTransactionHash: `0x${'aa'.repeat(32)}` }
});
function request(a = action()): WorkflowExecutionRequest {
  return { requestId: a.requestId, walletName: a.walletName, walletAddress: a.walletAddress,
    chainId: a.chainId, goal: structuredClone(a.goal) };
}
async function isolated(run: (root: string) => Promise<void>) {
  const previous = process.env.ZK_AGENT_STORAGE_DIR;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-unsigned-evaluation-'));
  process.env.ZK_AGENT_STORAGE_DIR = root;
  try { await run(root); } finally {
    if (previous === undefined) delete process.env.ZK_AGENT_STORAGE_DIR;
    else process.env.ZK_AGENT_STORAGE_DIR = previous;
    fs.rmSync(root, { recursive: true, force: true });
  }
}
const code = (expected: string) => (error: unknown) =>
  error instanceof Error && 'code' in error && error.code === expected;

test('requires explicit v2 reservation; never creates provenance from an action', async () => isolated(async () => {
  await assert.rejects(() => prepareLocalUnsignedWorkflowEvaluation(request(), action()), code('WORKFLOW_EXECUTION_PROVENANCE_REQUIRED'));
  assert.equal(await createLocalWorkflowExecutionStore().inspect(action().requestId), null);
}));

test('same preparation is immutable and byte-for-byte read-only on repeat', async () => isolated(async (root) => {
  const store = createLocalWorkflowExecutionStore();
  await store.createRequest(request());
  const record = await prepareLocalUnsignedWorkflowEvaluation(request(), action());
  assert.equal(record.version, 2);
  assert.equal(record.state, 'prepared');
  assert.equal(record.txHash, undefined);
  const file = path.join(root, 'workflow-executions', `${action().requestId}.goal.json`);
  const before = fs.readFileSync(file);
  const mtime = fs.statSync(file).mtimeMs;
  assert.deepEqual(await prepareLocalUnsignedWorkflowEvaluation(request(), action()), record);
  assert.deepEqual(fs.readFileSync(file), before);
  assert.equal(fs.statSync(file).mtimeMs, mtime);
  assert.deepEqual((await store.inspect(action().requestId))?.action?.unsignedEvaluation, action().unsignedEvaluation);
}));

for (const [label, change] of [
  ['unsigned digest', (a: LocalWorkflowPaymentAction) => { a.unsignedEvaluation!.unsignedTransactionHash = `0x${'bb'.repeat(32)}`; }],
  ['goal', (a: LocalWorkflowPaymentAction) => { a.goal.amount = '0.002'; }],
  ['sender', (a: LocalWorkflowPaymentAction) => { a.walletAddress = to; a.execution!.executionAddress = to; }],
  ['network', (a: LocalWorkflowPaymentAction) => { a.chainId = 312; }]
] as const) {
  test(`cannot replace the original ${label}`, async () => isolated(async () => {
    await createLocalWorkflowExecutionStore().createRequest(request());
    const before = await prepareLocalUnsignedWorkflowEvaluation(request(), action());
    const changed = action(); change(changed);
    await assert.rejects(() => prepareLocalUnsignedWorkflowEvaluation(request(), changed), code('WORKFLOW_EXECUTION_ACTION_MISMATCH'));
    assert.deepEqual(await loadLocalWorkflowExecution(action().requestId), before);
  }));
}

for (const [label, change] of [
  ['missing marker', (a: LocalWorkflowPaymentAction) => { delete a.unsignedEvaluation; }],
  ['wrong kind', (a: any) => { a.unsignedEvaluation.kind = 'signed'; }],
  ['invalid digest', (a: any) => { a.unsignedEvaluation.unsignedTransactionHash = 'secret-sentinel'; }],
  ['unknown marker data', (a: any) => { a.unsignedEvaluation.privateKey = 'secret-sentinel'; }],
  ['claimed approval', (a: LocalWorkflowPaymentAction) => { a.approvalReference = 'approval-v1:claimed'; }],
  ['AA account', (a: LocalWorkflowPaymentAction) => { a.execution!.accountKind = 'smart-account'; }],
  ['wrong encoding', (a: LocalWorkflowPaymentAction) => { a.execution!.encoding = 'eoa-direct-v1'; }],
  ['different execution sender', (a: LocalWorkflowPaymentAction) => { a.execution!.executionAddress = to; }],
  ['invalid execution address', (a: any) => { a.execution.executionAddress = null; }],
  ['paymaster', (a: LocalWorkflowPaymentAction) => { a.goal.paymaster = { mode: 'sponsored' }; }]
] as const) {
  test(`rejects ${label} without persisting an evaluation`, async () => isolated(async () => {
    const store = createLocalWorkflowExecutionStore();
    await store.createRequest(request());
    const changed = action(); change(changed);
    await assert.rejects(() => prepareLocalUnsignedWorkflowEvaluation(request(), changed), (error: unknown) => {
      assert.ok(error instanceof Error && 'code' in error);
      assert.ok(['WORKFLOW_EXECUTION_ACTION_INVALID', 'WORKFLOW_EXECUTION_BINDING_INVALID',
        'WORKFLOW_UNSIGNED_EVALUATION_REQUIRED'].includes(String(error.code)));
      assert.ok(!error.message.includes('secret-sentinel'));
      return true;
    });
    assert.equal((await store.inspect(action().requestId))?.state, 'reserved');
  }));
}

test('both store.execute and the low-level submission primitive block evaluation callbacks', async () => isolated(async () => {
  const store = createLocalWorkflowExecutionStore();
  await store.createRequest(request());
  const before = await prepareLocalUnsignedWorkflowEvaluation(request(), action());
  let calls = 0;
  const submit = async () => { calls++; return { txHash: `0x${'cc'.repeat(32)}` }; };
  await assert.rejects(() => store.execute(request(), action(), submit), code('WORKFLOW_UNSIGNED_EVALUATION_ONLY'));
  await assert.rejects(() => executeLocalWorkflowSubmission(action(), submit), code('WORKFLOW_UNSIGNED_EVALUATION_ONLY'));
  // Removing the marker cannot repurpose the same identity as a real payment.
  const stripped = action(); delete stripped.unsignedEvaluation;
  await assert.rejects(() => store.execute(request(), stripped, submit), code('WORKFLOW_EXECUTION_ACTION_MISMATCH'));
  await assert.rejects(() => executeLocalWorkflowSubmission(stripped, submit), code('WORKFLOW_EXECUTION_ACTION_MISMATCH'));
  assert.equal(calls, 0);
  assert.deepEqual(await loadLocalWorkflowExecution(action().requestId), before);
}));

test('public workflow guard refuses offline identities before readiness/approval side effects', async () => isolated(async () => {
  const store = createLocalWorkflowExecutionStore();
  const req = request();
  await store.createRequest(req);
  await prepareLocalUnsignedWorkflowEvaluation(req, action());
  const wallet = { walletName: req.walletName, walletAddress: req.walletAddress, chainId: req.chainId } as WalletSessionRecord;
  await assert.rejects(() => assertWorkflowBroadcastProvenance({ broadcast: true, requestId: req.requestId,
    wallet, goal: req.goal }, store), code('WORKFLOW_UNSIGNED_EVALUATION_ONLY'));
  let accesses = 0;
  const forbidden = new Proxy({}, { get() { accesses++; throw new Error('No provider access'); } });
  await assert.rejects(() => runWorkflow({ broadcast: true, requestId: req.requestId, wallet,
    intent: req.goal.intent, goal: req.goal, autoSync: true }, {
    executionStore: store, provider: forbidden as WorkflowRunDeps['provider'],
    defiProvider: forbidden as WorkflowRunDeps['defiProvider'], syncWallet: async () => { accesses++; throw new Error('No sync'); }
  }), code('WORKFLOW_UNSIGNED_EVALUATION_ONLY'));
  assert.equal(accesses, 0);
}));

for (const state of ['submitting', 'unknown'] as const) {
  test(`preserves ${state} as a barrier, including after local restart`, async () => isolated(async () => {
    const store = createLocalWorkflowExecutionStore();
    await store.createRequest(request());
    const record = await prepareLocalUnsignedWorkflowEvaluation(request(), action());
    const uncertain = { ...record, state };
    await writeEncryptedStorageRecordDurably('workflow-executions', `${action().requestId}.goal`, uncertain);
    await assert.rejects(() => prepareLocalUnsignedWorkflowEvaluation(request(), action()), code('WORKFLOW_EXECUTION_UNCERTAIN'));
    assert.equal((await createLocalWorkflowExecutionStore().inspect(action().requestId))?.state, state);
    assert.deepEqual(await loadLocalWorkflowExecution(action().requestId), uncertain);
  }));
}

test('recovery and reconcile stay read-only and never query an unsigned digest as a transaction hash', async () => isolated(async () => {
  const store = createLocalWorkflowExecutionStore();
  await store.createRequest(request());
  const before = await prepareLocalUnsignedWorkflowEvaluation(request(), action());
  let reads = 0;
  const deps = { executionStore: store, getTransactionReceipt: async () => { reads++; throw new Error('No RPC'); },
    getTransaction: async () => { reads++; throw new Error('No RPC'); } };
  const plan = await planWorkflowRecovery({ requestId: action().requestId, queryReceipt: true, includeTransaction: true }, deps);
  assert.equal(plan.status, 'manual-review');
  assert.equal(plan.nextActions[0].kind, 'manual');
  assert.equal('reason' in plan.nextActions[0] && plan.nextActions[0].reason, 'unsigned-evaluation-only');
  assert.match(plan.guidance, /cannot be signed, submitted or promoted in place/);
  const reconciled = await reconcileWorkflowExecution({ requestId: action().requestId, includeTransaction: true }, deps);
  assert.equal(reconciled.outcome, 'no-hash');
  for (const result of [plan, reconciled]) {
    assert.equal(result.paymentVerified, false); assert.equal(result.finality, 'not-assessed');
    assert.equal(result.resubmissionAllowed, false);
  }
  assert.equal(reads, 0);
  assert.deepEqual(await loadLocalWorkflowExecution(action().requestId), before);
}));

test('unsigned evaluation cannot acquire a synthetic submitted hash through stored evidence', async () => isolated(async () => {
  await createLocalWorkflowExecutionStore().createRequest(request());
  const record = await prepareLocalUnsignedWorkflowEvaluation(request(), action());
  await writeEncryptedStorageRecordDurably('workflow-executions', `${action().requestId}.goal`, {
    ...record, state: 'submitted', txHash: record.action.unsignedEvaluation!.unsignedTransactionHash
  });
  await assert.rejects(() => loadLocalWorkflowExecution(action().requestId), code('WORKFLOW_EXECUTION_CORRUPT'));
}));

test('low-level preparation cannot remove the evaluation marker from an existing action', async () => isolated(async () => {
  await createLocalWorkflowExecutionStore().createRequest(request());
  const before = await prepareLocalUnsignedWorkflowEvaluation(request(), action());
  const stripped = action(); delete stripped.unsignedEvaluation;
  await assert.rejects(() => prepareLocalWorkflowExecution(stripped), code('WORKFLOW_EXECUTION_ACTION_MISMATCH'));
  assert.deepEqual(await loadLocalWorkflowExecution(action().requestId), before);
}));

test('v1 reservations are not upgraded or backfilled by unsigned preparation', async () => isolated(async (root) => {
  await writeEncryptedStorageRecordDurably('workflow-execution-requests', `${action().requestId}.goal`, {
    format: 'zk-agent-workflow-execution-request', version: 1, request: request()
  });
  const file = path.join(root, 'workflow-execution-requests', `${action().requestId}.goal.json`);
  const bytes = fs.readFileSync(file);
  await assert.rejects(() => prepareLocalUnsignedWorkflowEvaluation(request(), action()), code('WORKFLOW_EXECUTION_BINDING_REQUIRED'));
  assert.deepEqual(fs.readFileSync(file), bytes);
  assert.equal((await createLocalWorkflowExecutionStore().inspect(action().requestId))?.schemaVersion, 1);
}));

test('preparation publication failure does not fabricate a prepared or submitted action', async (t) => isolated(async () => {
  const store = createLocalWorkflowExecutionStore(); await store.createRequest(request());
  const link = t.mock.method(fs, 'linkSync', () => { throw new Error('injected preparation publication failure'); });
  try { await assert.rejects(() => prepareLocalUnsignedWorkflowEvaluation(request(), action()), /injected preparation publication failure/); }
  finally { link.mock.restore(); }
  assert.equal((await store.inspect(action().requestId))?.state, 'reserved');
  assert.equal(await loadLocalWorkflowExecution(action().requestId), null);
}));

test('same-ID concurrent preparations use the existing lock, not last-writer-wins', async () => isolated(async () => {
  const store = createLocalWorkflowExecutionStore(); await store.createRequest(request());
  const outcomes = await Promise.allSettled(Array.from({ length: 8 }, () => prepareLocalUnsignedWorkflowEvaluation(request(), action())));
  assert.equal(outcomes.filter((o) => o.status === 'fulfilled').length, 1);
  for (const outcome of outcomes) if (outcome.status === 'rejected') assert.ok(code('WORKFLOW_EXECUTION_LOCKED')(outcome.reason));
  assert.equal((await store.inspect(action().requestId))?.state, 'prepared');
}));

test('custom inspection cannot turn an unsigned digest into an RPC lookup', async () => isolated(async () => {
  const store = createLocalWorkflowExecutionStore(); await store.createRequest(request());
  await prepareLocalUnsignedWorkflowEvaluation(request(), action());
  const inspection = (await store.inspect(action().requestId))!;
  const forged = { ...store, inspect: async () => ({ ...inspection, txHash: action().unsignedEvaluation!.unsignedTransactionHash }) };
  let calls = 0;
  await assert.rejects(() => reconcileWorkflowExecution({ requestId: action().requestId }, {
    executionStore: forged, getTransactionReceipt: async () => { calls++; throw new Error('No RPC'); }
  }), code('WORKFLOW_RECEIPT_EVIDENCE_INVALID'));
  assert.equal(calls, 0);
}));
