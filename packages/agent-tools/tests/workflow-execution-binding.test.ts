import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { createLocalWorkflowExecutionStore, createWorkflowCheckpointRecord, loadEncryptedStorageRecord,
  runWorkflow, saveWalletSession, saveWorkflowCheckpoint, workflowExecutionRequest, workflowPaymentAction,
  writeEncryptedStorageRecordDurably } from '@zk-agent/agent-core';
import { loadLocalWorkflowExecution, prepareLocalWorkflowExecution } from '../../agent-core/src/workflow-execution-store.js';
import { ZkSyncWalletProvider } from '@zk-agent/provider-zksync-wallet';
import { runStandardAgentTool } from '../src/run-standard-tool.js';
import { CHECKPOINT_ID, createWorkflowEvaluationFixture, withEvaluationStorage, withoutEvaluationNetwork } from '../evals/workflow-fixture.mjs';

const sender = `0x${'bb'.repeat(20)}`;
const key = `${CHECKPOINT_ID}.goal`;
async function isolated(run: (fixture: any, root: string) => Promise<void>, options = {}) {
  await withoutEvaluationNetwork(async (network: any) => withEvaluationStorage(async () => {
    await run(await createWorkflowEvaluationFixture(options), process.env.ZK_AGENT_STORAGE_DIR!);
    assert.equal(network.attempts, 0);
  }));
}
function declareDefault(f: any) {
  f.wallet.smartAccountProfileId = 'sed-lite';
  f.provider.describePaymentExecution = new ZkSyncWalletProvider().describePaymentExecution;
}
async function legacy(f: any, prepared: boolean) {
  await saveWalletSession(f.wallet);
  const request = workflowExecutionRequest(CHECKPOINT_ID, f.wallet, f.goal);
  await writeEncryptedStorageRecordDurably('workflow-execution-requests', key,
    { format: 'zk-agent-workflow-execution-request', version: 1, request }, true);
  await saveWorkflowCheckpoint(createWorkflowCheckpointRecord({ requestId: CHECKPOINT_ID,
    walletName: f.wallet.walletName, intent: f.goal.intent, goal: f.goal, broadcast: true }));
  if (prepared) await prepareLocalWorkflowExecution(workflowPaymentAction(CHECKPOINT_ID, f.wallet, f.goal));
}

for (const token of [false, true]) for (const name of [
  'workflowRunByCheckpointTool', 'workflowAutoTool', 'workflowOrchestratorTool', ...(token ? [] : ['workflowPayTool'])
]) {
  test(`${name} binds new v2 ${token ? 'token' : 'native'} using the actual resolved AA address before submission`, async () => isolated(async (f) => {
    declareDefault(f);
    f.wallet.sessionPayload.account = { kind: 'smart-account', address: sender };
    f.faults.inspection.executionAddress = sender;
    await saveWalletSession(f.wallet);
    const method = token ? 'sendToken' : 'sendNative'; const original = f.provider[method];
    f.provider[method] = async (input: any) => {
      const record = (await loadLocalWorkflowExecution(CHECKPOINT_ID))!;
      assert.equal(record.version, 2); assert.equal(record.state, 'submitting');
      assert.equal(input.wallet.sessionPayload.account.address, sender);
      assert.deepEqual(record.action.execution, { accountKind: 'smart-account', profile: 'sed-lite',
        executionAddress: sender, encoding: 'eravm-native-direct-v1' });
      return original(input);
    };
    const result = await f.call(name, { requestId: CHECKPOINT_ID, executeWhenReady: true, to: f.goal.to, amount: f.goal.amount });
    assert.equal(result.ok, true, JSON.stringify(result));
    assert.equal((await createLocalWorkflowExecutionStore().inspect(CHECKPOINT_ID))?.schemaVersion, 2);
    assert.equal(f.metrics.mockSubmissions, 1);
  }, { token }));
}

test('custom provider without a descriptor records unknown profile/encoding instead of claiming sed-lite', async () => isolated(async (f) => {
  assert.equal((await f.call()).ok, true);
  assert.deepEqual((await loadLocalWorkflowExecution(CHECKPOINT_ID))?.action.execution,
    { accountKind: 'smart-account', profile: null, executionAddress: f.wallet.walletAddress, encoding: 'unspecified' });
}));

for (const change of ['sender', 'accountKind', 'profile', 'approval-kind', 'malformed-encoding', 'missing-descriptor-result', 'inspection-kind', 'inspection-chain']) {
  test(`inconsistent provider/approval declaration ${change} cannot be bound or submitted`, async () => isolated(async (f) => {
    declareDefault(f);
    const descriptor = f.provider.describePaymentExecution;
    f.provider.describePaymentExecution = (input: any) => {
      if (change === 'missing-descriptor-result') return undefined;
      const value = descriptor(input);
      if (change === 'sender') value.executionAddress = sender;
      if (change === 'accountKind') value.accountKind = 'eoa';
      if (change === 'profile') value.profile = 'daily-spend-limit';
      if (change === 'malformed-encoding') value.encoding = '';
      return value;
    };
    if (change === 'inspection-kind') f.faults.inspection.accountKind = 'eoa';
    if (change === 'inspection-chain') f.faults.inspection.chainId = 324;
    if (change === 'approval-kind') f.wallet.sessionPayload.account = { kind: 'eoa', address: f.wallet.walletAddress };
    await saveWalletSession(f.wallet);
    const result = await f.call();
    assert.equal(result.error?.code, change === 'malformed-encoding' ? 'WORKFLOW_EXECUTION_BINDING_INVALID' : 'WORKFLOW_EXECUTION_ACTION_MISMATCH');
    assert.equal(f.metrics.writeCalls, 0);
    assert.equal(await loadLocalWorkflowExecution(CHECKPOINT_ID), null);
  }));
}

test('execution/profile binding is resolved from the post-sync wallet, not the pre-sync metadata', async () => isolated(async (f) => {
  declareDefault(f);
  let synced = false;
  const inspect = f.provider.inspectWallet;
  f.provider.inspectWallet = async () => ({ ...await inspect(), executionAddress: synced ? sender : f.wallet.walletAddress });
  const original = f.provider.sendNative;
  f.provider.sendNative = async (input: any) => {
    assert.equal(input.wallet.smartAccountProfileId, 'daily-spend-limit');
    assert.equal(input.wallet.sessionPayload.account.address, sender);
    const bound = (await loadLocalWorkflowExecution(CHECKPOINT_ID))!.action.execution!;
    assert.equal(bound.executionAddress, sender); assert.equal(bound.profile, 'daily-spend-limit');
    return original(input);
  };
  await runWorkflow({ requestId: CHECKPOINT_ID, wallet: f.wallet, intent: f.goal.intent, goal: f.goal, broadcast: true, autoSync: true },
    { provider: f.provider, defiProvider: {} as any, executionStore: createLocalWorkflowExecutionStore(),
      syncWallet: async (wallet) => { synced = true; return { wallet: { ...wallet, syncedAt: '2026-12-22T00:01:00.000Z',
        smartAccountProfileId: 'daily-spend-limit', sessionPayload: { ...wallet.sessionPayload!, account: { kind: 'smart-account', address: sender } } } }; } });
  assert.equal(f.metrics.mockSubmissions, 1);
}));

test('mutation after action preparation cannot change the captured submission wallet or goal', async () => isolated(async (f) => {
  declareDefault(f);
  const local = createLocalWorkflowExecutionStore();
  const store = { ...local, async execute<T extends { txHash?: string }>(request: any, action: any, submit: () => Promise<T>) {
    f.wallet.smartAccountProfileId = 'changed-after-binding';
    f.wallet.sessionPayload.account = { kind: 'smart-account', address: sender };
    f.goal.amount = '99';
    return local.execute(request, action, submit);
  } };
  const original = f.provider.sendNative;
  f.provider.sendNative = async (input: any) => {
    assert.equal(input.wallet.smartAccountProfileId, 'sed-lite');
    assert.equal(input.wallet.sessionPayload.account, undefined);
    assert.equal(input.amount, '0.001');
    assert.equal((await loadLocalWorkflowExecution(CHECKPOINT_ID))!.action.execution!.profile, 'sed-lite');
    return original(input);
  };
  await runWorkflow({ requestId: CHECKPOINT_ID, wallet: f.wallet, intent: f.goal.intent, goal: f.goal, broadcast: true },
    { provider: f.provider, defiProvider: {} as any, executionStore: store });
  assert.equal(f.metrics.mockSubmissions, 1);
}));

for (const token of [false, true]) for (const prepared of [false, true]) {
  test(`shared wrapper preserves v1 ${token ? 'token' : 'native'} ${prepared ? 'prepared' : 'reserved'} broadcasting without binding/backfill`, async () => isolated(async (f, root) => {
    await legacy(f, prepared);
    const file = path.join(root, 'workflow-execution-requests', `${key}.json`); const before = fs.readFileSync(file);
    f.provider.describePaymentExecution = () => { throw new Error('v1 must not resolve or attach new bindings'); };
    const context = f.createContext(); const { requestSchemaVersion, ...oldAdapter } = context.executionStore;
    context.executionStore = oldAdapter;
    const result = await runStandardAgentTool(context, 'workflowRunByCheckpointTool', { requestId: CHECKPOINT_ID });
    assert.equal(result.ok, true, JSON.stringify(result));
    const journal = (await loadLocalWorkflowExecution(CHECKPOINT_ID))!;
    assert.equal(journal.version, 1); assert.equal(journal.action.execution, undefined);
    assert.deepEqual(fs.readFileSync(file), before); assert.equal(f.metrics.mockSubmissions, 1);
  }, { seed: false, token }));
}

test('v1 keeps its existing sender mismatch refusal instead of silently adopting new AA semantics', async () => isolated(async (f) => {
  f.wallet.sessionPayload.account = { kind: 'smart-account', address: sender };
  f.faults.inspection.executionAddress = sender;
  await legacy(f, false);
  assert.equal((await f.call()).error?.code, 'WORKFLOW_EXECUTION_ACTION_MISMATCH');
  assert.equal(f.metrics.writeCalls, 0);
}, { seed: false }));

for (const name of ['startWorkflowCheckpointTool', 'workflowAutoTool', 'workflowPayTool']) {
  test(`${name} refuses new-request allocation through an old adapter before readiness/storage side effects`, async () => isolated(async (f) => {
    const context = f.createContext();
    const { requestSchemaVersion, ...oldAdapter } = context.executionStore;
    context.executionStore = oldAdapter;
    let inspections = 0;
    f.provider.inspectWallet = async () => { inspections++; throw new Error('Must negotiate before readiness'); };
    const result = await runStandardAgentTool(context, name, { requestId: 'new-v2-only', walletName: f.wallet.walletName,
      intent: f.goal.intent, goal: f.goal, broadcast: true, executeWhenReady: true, createCheckpoint: true,
      to: f.goal.to, amount: f.goal.amount });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.error.code, 'WORKFLOW_EXECUTION_ADAPTER_INCOMPATIBLE');
    assert.equal(inspections, 0); assert.equal(f.metrics.writeCalls, 0);
    assert.equal(await loadEncryptedStorageRecord('workflow-execution-requests', 'new-v2-only.goal'), null);
  }));
}

test('v2-capable adapter cannot omit inspected revision to downgrade execution', async () => isolated(async (f) => {
  const context = f.createContext(); const local = context.executionStore;
  context.executionStore = { ...local, async inspect(id: string) {
    const evidence = await local.inspect(id); delete evidence.schemaVersion; return evidence;
  } };
  const result = await runStandardAgentTool(context, 'workflowRunByCheckpointTool', { requestId: CHECKPOINT_ID });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error.code, 'WORKFLOW_EXECUTION_ADAPTER_INCOMPATIBLE');
  assert.equal(f.metrics.writeCalls, 0);
}));

test('v2-capable adapter stripping execution cannot make the local journal fall back to v1', async () => isolated(async (f) => {
  const context = f.createContext(); const local = context.executionStore;
  context.executionStore = { ...local, async execute<T extends { txHash?: string }>(request: any, action: any, submit: () => Promise<T>) {
    const { execution, ...stripped } = action; return local.execute(request, stripped, submit);
  } };
  const result = await runStandardAgentTool(context, 'workflowRunByCheckpointTool', { requestId: CHECKPOINT_ID });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error.code, 'WORKFLOW_EXECUTION_BINDING_REQUIRED');
  assert.equal(f.metrics.writeCalls, 0); assert.equal(await loadLocalWorkflowExecution(CHECKPOINT_ID), null);
}));
