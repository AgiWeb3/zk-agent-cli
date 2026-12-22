import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  createLocalWorkflowExecutionStore, createWorkflowCheckpointRecord, deleteWorkflowCheckpoint,
  loadWorkflowCheckpoint, saveWalletSession, saveWorkflowCheckpoint, runWorkflow, workflowPaymentAction
} from '@zk-agent/agent-core';
import { loadLocalWorkflowExecution } from '../../agent-core/src/workflow-execution-store.ts';
import { createAgentToolContext } from '../src/create-toolset.ts';
import { runStandardAgentTool } from '../src/run-standard-tool.ts';
import { CHECKPOINT_ID, createWorkflowEvaluationFixture, withEvaluationStorage, withoutEvaluationNetwork } from '../evals/workflow-fixture.mjs';

async function isolated(run: (fixture: any, root: string) => Promise<void>, options = {}) {
  await withoutEvaluationNetwork(async (network: any) => withEvaluationStorage(async () => {
    await run(await createWorkflowEvaluationFixture(options), process.env.ZK_AGENT_STORAGE_DIR!);
    assert.equal(network.attempts, 0);
  }));
}

for (const token of [false, true]) {
  for (const name of ['workflowRunByCheckpointTool', 'workflowAutoTool', 'workflowOrchestratorTool', ...(token ? [] : ['workflowPayTool'])]) {
    test(`${name} ${token ? 'token' : 'native'} uses the shared journal before its first mock acceptance`, async () => isolated(async (f) => {
      const original = token ? f.provider.sendToken : f.provider.sendNative;
      const method = token ? 'sendToken' : 'sendNative';
      f.provider[method] = async (input: any) => {
        assert.equal((await loadLocalWorkflowExecution(CHECKPOINT_ID))?.state, 'submitting');
        return original(input);
      };
      const result = await f.call(name, { requestId: CHECKPOINT_ID, executeWhenReady: true, to: f.goal.to, amount: f.goal.amount });
      assert.equal(result.ok, true, JSON.stringify(result));
      assert.equal((await loadLocalWorkflowExecution(CHECKPOINT_ID))?.state, 'submitted');
      assert.equal((await f.call(name, { requestId: CHECKPOINT_ID, executeWhenReady: true, to: f.goal.to, amount: f.goal.amount })).ok, false);
      assert.equal(f.metrics.mockSubmissions, 1);
    }, { token }));
  }
}

test('custom persistence without the capability cannot broadcast; preview and read-only access survive', async () => isolated(async (f) => {
  const context = f.createContext();
  delete context.executionStore;
  const run = (name: string, input: any) => runStandardAgentTool(context, name, input);
  const result = await run('workflowRunByCheckpointTool', { requestId: CHECKPOINT_ID });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error.code, 'WORKFLOW_EXECUTION_STORE_REQUIRED');
  assert.equal((await run('getWorkflowCheckpointTool', { requestId: CHECKPOINT_ID })).ok, true);
  await f.updateCheckpoint({ broadcast: false });
  assert.equal((await run('workflowRunByCheckpointTool', { requestId: CHECKPOINT_ID })).ok, true);
  assert.equal(f.metrics.mockSubmissions, 0);
  assert.equal(f.metrics.previewCalls, 1);
}));

test('default context chooses local execution, but custom wallet/checkpoint storage never silently does', () => {
  const provider = {} as any;
  assert.ok(createAgentToolContext({ provider }).executionStore);
  assert.equal(createAgentToolContext({ provider, loadWallet: async () => null }).executionStore, undefined);
  assert.equal(createAgentToolContext({ provider, saveWorkflowCheckpoint: async () => {} }).executionStore, undefined);
  const explicit = createLocalWorkflowExecutionStore();
  assert.equal(createAgentToolContext({ provider, loadWallet: async () => null, executionStore: explicit }).executionStore, explicit);
});

test('legacy v1 empty history stays readable/previewable but is never auto-seeded for broadcast', async () => isolated(async (f) => {
  await saveWalletSession(f.wallet);
  await saveWorkflowCheckpoint(createWorkflowCheckpointRecord({ requestId: CHECKPOINT_ID,
    walletName: f.wallet.walletName, intent: f.goal.intent, goal: f.goal, broadcast: true }));
  const denied = await f.call();
  assert.equal(denied.error?.code, 'WORKFLOW_EXECUTION_PROVENANCE_REQUIRED');
  assert.equal(await loadLocalWorkflowExecution(CHECKPOINT_ID), null);
  assert.equal(f.metrics.writeCalls, 0);
  await f.updateCheckpoint({ broadcast: false });
  assert.equal((await f.call()).ok, true);
  assert.equal((await f.call('getWorkflowCheckpointTool', { requestId: CHECKPOINT_ID })).ok, true);
}, { seed: false }));

test('direct native workflow broadcast requires a saved request, not an anonymous retry identity', async () => isolated(async (f) => {
  const result = await f.call('workflowRunTool', { walletName: f.wallet.walletName, intent: f.goal.intent, goal: f.goal, broadcast: true });
  assert.equal(result.error?.code, 'WORKFLOW_EXECUTION_REQUEST_REQUIRED');
  assert.equal(f.metrics.writeCalls, 0);
}));

test('checkpoint deletion cannot remove provenance or make a submitted identity reusable', async () => isolated(async (f) => {
  assert.equal((await f.call()).ok, true);
  await deleteWorkflowCheckpoint(CHECKPOINT_ID);
  const recreated = await f.call('startWorkflowCheckpointTool', { requestId: CHECKPOINT_ID,
    walletName: f.wallet.walletName, intent: f.goal.intent, goal: f.goal, broadcast: true });
  assert.equal(recreated.error?.code, 'WORKFLOW_EXECUTION_REQUEST_EXISTS');
  assert.equal(await loadWorkflowCheckpoint(CHECKPOINT_ID), null);
  assert.equal((await loadLocalWorkflowExecution(CHECKPOINT_ID))?.state, 'submitted');
  assert.equal(f.metrics.mockSubmissions, 1);
}));

for (const change of ['amount', 'recipient', 'token', 'wallet', 'network']) {
  test(`changing ${change} cannot repurpose new-request provenance`, async () => isolated(async (f) => {
    if (change === 'amount') await f.updateCheckpoint({ goal: { ...f.goal, amount: '0.002' } });
    if (change === 'recipient') await f.updateCheckpoint({ goal: { ...f.goal, to: `0x${'44'.repeat(20)}` } });
    if (change === 'token') await f.updateCheckpoint({ intent: 'send-token', goal: { ...f.goal, intent: 'send-token', tokenAddress: `0x${'33'.repeat(20)}`, decimals: 18 } });
    if (change === 'wallet') await saveWalletSession({ ...f.wallet, walletAddress: `0x${'55'.repeat(20)}` });
    if (change === 'network') await saveWalletSession({ ...f.wallet, chainId: 324 });
    assert.equal((await f.call()).error?.code, 'WORKFLOW_EXECUTION_ACTION_MISMATCH');
    assert.equal(f.metrics.writeCalls, 0);
  }));
}

test('readiness flags alone cannot fabricate the approval binding', async () => isolated(async (f) => {
  await saveWalletSession({ ...f.wallet, sessionPayload: undefined });
  assert.equal((await f.call()).error?.code, 'WORKFLOW_EXECUTION_APPROVAL_REQUIRED');
  assert.equal(f.metrics.mockSubmissions, 0);
}));

test('implicit funding broadcast is refused rather than borrowing goal protection', async () => isolated(async (f) => {
  f.faults.nativeBalance = '0';
  await f.updateCheckpoint({ fund: { amount: '0.01', via: 'deposit' } });
  assert.equal((await f.call()).error?.code, 'WORKFLOW_FUNDING_BROADCAST_UNPROTECTED');
  assert.equal(f.metrics.writeCalls, 0);
}));

test('timeout and checkpoint-save error are durable replay barriers through new contexts', async () => {
  for (const fault of ['acceptedThenTimeout', 'saveAfterSubmissionFailure']) await isolated(async (f) => {
    f.faults[fault] = true;
    assert.equal((await f.call()).ok, false);
    assert.equal((await f.call()).ok, false);
    assert.equal(f.metrics.mockSubmissions, 1);
    assert.equal((await loadLocalWorkflowExecution(CHECKPOINT_ID))?.state, fault === 'acceptedThenTimeout' ? 'unknown' : 'submitted');
  });
});

test('result journal persistence failure leaves submitting even when unknown cannot be saved', async () => isolated(async (f) => {
  const rename = fs.renameSync;
  fs.renameSync = ((source: fs.PathLike, dest: fs.PathLike) => {
    if (f.metrics.mockSubmissions && String(dest).includes(`${path.sep}workflow-executions${path.sep}`)) throw new Error('injected journal result failure');
    return rename(source, dest);
  }) as typeof fs.renameSync;
  try { assert.equal((await f.call()).error?.code, 'WORKFLOW_EXECUTION_UNCERTAIN'); }
  finally { fs.renameSync = rename; }
  assert.equal((await loadLocalWorkflowExecution(CHECKPOINT_ID))?.state, 'submitting');
  assert.equal((await f.call()).error?.code, 'WORKFLOW_EXECUTION_UNCERTAIN');
  assert.equal(f.metrics.mockSubmissions, 1);
}));

test('prepared journal publication failure never reaches the provider', async () => isolated(async (f) => {
  const link = fs.linkSync;
  fs.linkSync = ((source: fs.PathLike, dest: fs.PathLike) => {
    if (String(dest).includes(`${path.sep}workflow-executions${path.sep}`)) throw new Error('injected prepared publication failure');
    return link(source, dest);
  }) as typeof fs.linkSync;
  try { assert.equal((await f.call()).ok, false); } finally { fs.linkSync = link; }
  assert.equal(f.metrics.mockSubmissions, 0);
}));

for (const changed of ['approval', 'fees']) {
  test(`a bound prepared request cannot adopt changed ${changed} on retry`, async () => isolated(async (f) => {
    const rename = fs.renameSync;
    fs.renameSync = ((source: fs.PathLike, dest: fs.PathLike) => {
      if (String(dest).includes(`${path.sep}workflow-executions${path.sep}`)) throw new Error('injected submitting write refusal');
      return rename(source, dest);
    }) as typeof fs.renameSync;
    try { assert.equal((await f.call()).ok, false); } finally { fs.renameSync = rename; }
    assert.equal((await loadLocalWorkflowExecution(CHECKPOINT_ID))?.state, 'prepared');
    if (changed === 'approval') f.wallet.sessionPayload.permissions = { expiresAt: '2099-01-01T00:00:00.000Z' };
    if (changed === 'fees') f.wallet.sessionPayload.paymaster = { mode: 'sponsored', address: `0x${'66'.repeat(20)}` };
    await saveWalletSession(f.wallet);
    assert.equal((await f.call()).error?.code, 'WORKFLOW_EXECUTION_ACTION_MISMATCH');
    assert.equal(f.metrics.writeCalls, 0);
  }, { goalOverrides: { paymaster: undefined } }));
}

test('provider and journal receive the same resolved fees, including payload-default precedence', async () => isolated(async (f) => {
  f.wallet.sessionPayload.paymaster = { mode: 'sponsored', address: `0x${'66'.repeat(20)}` };
  f.wallet.paymasterMode = 'none';
  await saveWalletSession(f.wallet);
  const original = f.provider.sendNative;
  let sentFees: unknown;
  f.provider.sendNative = async (input: any) => { sentFees = input.paymaster; return original(input); };
  assert.equal((await f.call()).ok, true);
  assert.deepEqual(sentFees, f.wallet.sessionPayload.paymaster);
  assert.deepEqual((await loadLocalWorkflowExecution(CHECKPOINT_ID))?.action.goal.paymaster, sentFees);
  const inspection = await createLocalWorkflowExecutionStore().inspect(CHECKPOINT_ID);
  assert.equal(inspection?.state, 'submitted');
  assert.equal(inspection?.provenance, 'new-request');
  assert.equal(inspection?.locked, false);
}, { goalOverrides: { paymaster: undefined } }));

test('corrupt provenance is a refusal, never absence that can be recreated', async () => isolated(async (f, root) => {
  const file = path.join(root, 'workflow-execution-requests', `${CHECKPOINT_ID}.goal.json`);
  fs.writeFileSync(file, '{broken-test-only');
  assert.equal((await f.call()).error?.code, 'WORKFLOW_EXECUTION_CORRUPT');
  assert.equal(f.metrics.writeCalls, 0);
  await assert.rejects(() => createLocalWorkflowExecutionStore().inspect(CHECKPOINT_ID), { code: 'WORKFLOW_EXECUTION_CORRUPT' });
}));

test('failed checkpoint creation leaves an inspectable but non-reusable request reservation', async () => isolated(async (f) => {
  f.faults.saveFailure = true;
  const input = { requestId: 'creation-save-failure', walletName: f.wallet.walletName,
    intent: f.goal.intent, goal: f.goal, broadcast: true };
  assert.equal((await f.call('startWorkflowCheckpointTool', input)).ok, false);
  const evidence = await createLocalWorkflowExecutionStore().inspect(input.requestId);
  assert.equal(evidence?.state, 'reserved');
  assert.equal(evidence?.locked, false);
  f.faults.saveFailure = false;
  assert.equal((await f.call('startWorkflowCheckpointTool', input)).error?.code, 'WORKFLOW_EXECUTION_REQUEST_EXISTS');
  assert.equal(f.metrics.mockSubmissions, 0);
}));

test('the approval fingerprint is resolved after auto-sync, using the wallet actually passed to submission', async () => isolated(async (f) => {
  const before = workflowPaymentAction(CHECKPOINT_ID, f.wallet, f.goal).approvalReference;
  let synced: any;
  let syncCalls = 0;
  const original = f.provider.sendNative;
  f.provider.sendNative = async (input: any) => {
    assert.equal(input.wallet.sessionPayload.sessionPublicKey, 'offline-reapproved-after-sync');
    return original(input);
  };
  await runWorkflow({ requestId: CHECKPOINT_ID, wallet: f.wallet, intent: f.goal.intent,
    goal: f.goal, broadcast: true, autoSync: true }, {
    provider: f.provider, defiProvider: {} as any, executionStore: createLocalWorkflowExecutionStore(),
    syncWallet: async (wallet) => {
      syncCalls++;
      synced = { ...wallet, syncedAt: '2026-12-22T00:01:00.000Z',
        sessionPayload: { ...wallet.sessionPayload!, sessionPublicKey: 'offline-reapproved-after-sync' } };
      return { wallet: synced };
    }
  });
  assert.equal(syncCalls, 1);
  const bound = (await loadLocalWorkflowExecution(CHECKPOINT_ID))?.action.approvalReference;
  assert.notEqual(bound, before);
  assert.equal(bound, workflowPaymentAction(CHECKPOINT_ID, synced, f.goal).approvalReference);
  assert.equal(f.metrics.mockSubmissions, 1);
}));

test('legacy and uncertain requests refuse before orchestration can start new approval/readiness side effects', async () => {
  for (const legacy of [false, true]) await isolated(async (f) => {
    if (legacy) {
      await saveWalletSession(f.wallet);
      await saveWorkflowCheckpoint(createWorkflowCheckpointRecord({ requestId: CHECKPOINT_ID,
        walletName: f.wallet.walletName, intent: f.goal.intent, goal: f.goal, broadcast: true }));
    } else {
      f.faults.acceptedThenTimeout = true;
      assert.equal((await f.call()).ok, false);
    }
    let inspections = 0;
    f.provider.inspectWallet = async () => { inspections++; throw new Error('Must refuse before approval/readiness'); };
    const result = await f.call('workflowPayTool', { requestId: CHECKPOINT_ID, to: f.goal.to, amount: f.goal.amount });
    assert.equal(result.error?.code, legacy ? 'WORKFLOW_EXECUTION_PROVENANCE_REQUIRED' : 'WORKFLOW_EXECUTION_UNCERTAIN');
    assert.equal(inspections, 0);
    assert.equal(f.metrics.mockSubmissions, legacy ? 0 : 1);
  }, { seed: !legacy });
});
