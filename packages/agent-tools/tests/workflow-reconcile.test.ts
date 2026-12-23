import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { createAgentToolContext } from '../src/create-toolset.js';
import { listStandardAgentTools, runStandardAgentTool } from '../src/run-standard-tool.js';
import { createLocalWorkflowExecutionStore, createWorkflowCheckpointRecord, saveWorkflowCheckpoint, deleteWorkflowCheckpoint, type WalletProvider } from '@zk-agent/agent-core';
import { CHECKPOINT_ID, createWorkflowEvaluationFixture, withEvaluationStorage, withoutEvaluationNetwork } from '../evals/workflow-fixture.mjs';
import { submittedFixture, receiptObservation, snapshotFiles, assertFilesUnchanged } from './fixtures/workflow-reconciliation.mjs';

for (const token of [false, true]) {
  test(`receipt lookup for ${token ? 'token' : 'native'} uses original evidence and leaves all local files unchanged`, async () => {
    await withoutEvaluationNetwork(async (network: any) => withEvaluationStorage(async () => {
      const f = await submittedFixture({ token });
      const calls: unknown[] = [];
      (f.provider as unknown as WalletProvider).getTransactionReceipt = async (input) => { calls.push(input); return receiptObservation(); };
      const before = snapshotFiles();
      const result = await runStandardAgentTool(f.context, 'workflowReconcileTool', { requestId: CHECKPOINT_ID });
      assert.equal(result.ok, true);
      if (result.ok) {
        assert.equal((result.data as any).outcome, 'included-success');
        assert.equal((result.data as any).resubmissionAllowed, false);
        assert.equal((result.data as any).paymentVerified, false);
        assert.equal((result.data as any).execution.state, 'submitted');
      }
      assert.deepEqual(calls, [{ chainId: 300, txHash: receiptObservation().txHash }]);
      assertFilesUnchanged(before);
      assert.equal(await f.call().then((result) => result.ok ? undefined : result.error.code), 'WORKFLOW_GOAL_ALREADY_SUBMITTED');
      assert.equal(f.metrics.mockSubmissions, 1);
      assert.equal(network.attempts, 0);
    }));
  });
}

test('orphaned unknown-with-hash under a stale lock is inspectable, never repaired or retryable', async () => {
  await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
    const f = await submittedFixture({ unknownWithHash: true });
    await deleteWorkflowCheckpoint(CHECKPOINT_ID);
    const lock = path.join(process.env.ZK_AGENT_STORAGE_DIR!, 'workflow-executions', `${CHECKPOINT_ID}.goal.lock`);
    fs.writeFileSync(lock, 'test-only-stale-owner', { mode: 0o600 });
    (f.provider as unknown as WalletProvider).getTransactionReceipt = async () => receiptObservation();
    const before = snapshotFiles();
    const result = await runStandardAgentTool(f.context, 'workflowReconcileTool', { requestId: CHECKPOINT_ID });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal((result.data as any).outcome, 'included-success');
      assert.equal((result.data as any).execution.state, 'unknown');
      assert.equal((result.data as any).execution.locked, true);
      assert.equal((result.data as any).resubmissionAllowed, false);
    }
    assertFilesUnchanged(before);
    const store = createLocalWorkflowExecutionStore();
    const evidence = await store.inspect(CHECKPOINT_ID);
    await assert.rejects(() => store.execute(evidence!.request!, evidence!.action!, async () => {
      throw new Error('Reconciliation must never allow provider re-entry');
    }), { code: 'WORKFLOW_EXECUTION_LOCKED' });
    assert.equal(f.metrics.mockSubmissions, 1);
    assertFilesUnchanged(before);
  }));
});

test('changing receipt snapshots, revert, absence and RPC errors never reopen an unknown execution', async () => {
  await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
    const f = await submittedFixture({ unknownWithHash: true });
    const before = snapshotFiles();
    const values = [receiptObservation(), { ...receiptObservation(), receipt: { ...receiptObservation().receipt, status: 'reverted' } },
      { ...receiptObservation(), receipt: null },
      { ...receiptObservation(), receipt: { ...receiptObservation().receipt, canonical: false } }, new Error('private-provider-error')];
    const expected = ['included-success', 'included-reverted', 'not-found', 'inconsistent', 'WORKFLOW_RECEIPT_QUERY_FAILED'];
    for (const [index, value] of values.entries()) {
      (f.provider as unknown as WalletProvider).getTransactionReceipt = async () => { if (value instanceof Error) throw value; return value as any; };
      const result = await runStandardAgentTool(f.context, 'workflowReconcileTool', { requestId: CHECKPOINT_ID });
      assert.equal(result.ok ? (result.data as any).outcome : result.error.code, expected[index]);
      assertFilesUnchanged(before);
      assert.equal(await f.call().then((result) => result.ok ? undefined : result.error.code), 'WORKFLOW_EXECUTION_UNCERTAIN');
    }
    assert.equal(f.metrics.mockSubmissions, 1);
    assertFilesUnchanged(before);
  }));
});

test('custom storage without execution capability cannot silently query an existing default journal', async () => {
  await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
    const f = await submittedFixture();
    (f.provider as unknown as WalletProvider).getTransactionReceipt = async () => { throw new Error('No fallback RPC'); };
    const context = createAgentToolContext({ provider: f.provider as unknown as WalletProvider,
      loadWallet: async () => { throw new Error('No wallet reads'); } });
    const before = snapshotFiles();
    const result = await runStandardAgentTool(context, 'workflowReconcileTool', { requestId: CHECKPOINT_ID });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.error.code, 'WORKFLOW_EXECUTION_STORE_REQUIRED');
    assertFilesUnchanged(before);
  }));
});

test('legacy checkpoint hashes cannot be imported as reconciliation evidence', async () => {
  await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
    const f = await createWorkflowEvaluationFixture({ seed: false });
    await saveWorkflowCheckpoint({ ...createWorkflowCheckpointRecord({ requestId: CHECKPOINT_ID,
      walletName: f.wallet.walletName, intent: f.goal.intent, goal: f.goal, broadcast: true }), lastRun: f.recordedGoal() });
    const before = snapshotFiles();
    (f.provider as unknown as WalletProvider).getTransactionReceipt = async () => { throw new Error('Legacy cannot query'); };
    const context = f.createContext();
    context.loadWorkflowCheckpoint = async () => { throw new Error('Do not trust mutable checkpoint hashes'); };
    const result = await runStandardAgentTool(context, 'workflowReconcileTool', { requestId: CHECKPOINT_ID });
    assert.equal(result.ok, true);
    if (result.ok) assert.equal((result.data as any).outcome, 'no-evidence');
    assertFilesUnchanged(before);
  }));
});

test('reconciliation tool metadata and strict runtime inputs describe a read, not retry or broadcast', async () => {
  await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
    const f = await createWorkflowEvaluationFixture();
    const entry = listStandardAgentTools(f.createContext()).find((tool) => tool.name === 'workflowReconcileTool')!;
    assert.equal(entry.group, 'read');
    assert.equal(entry.cliCommand, 'zk-agent workflow reconcile --request-id <id>');
    assert.match(entry.description, /read-only|Read-only/);
    const result = await f.call('workflowReconcileTool', { requestId: CHECKPOINT_ID, ...{ txHash: receiptObservation().txHash } });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.error.code, 'WORKFLOW_RECONCILE_INPUT_INVALID');
  }));
});

test('accepted-then-timeout without a saved hash cannot be repaired using a receipt query', async () => {
  await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
    const f = await createWorkflowEvaluationFixture();
    f.faults.acceptedThenTimeout = true;
    assert.equal(await f.call().then((result) => result.ok ? undefined : result.error.code), 'WORKFLOW_EXECUTION_UNCERTAIN');
    (f.provider as unknown as WalletProvider).getTransactionReceipt = async () => { throw new Error('No saved hash: do not query'); };
    const before = snapshotFiles();
    const result = await f.call('workflowReconcileTool', { requestId: CHECKPOINT_ID });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal((result.data as any).outcome, 'no-hash');
      assert.equal((result.data as any).execution.state, 'unknown');
    }
    assertFilesUnchanged(before);
    assert.equal(await f.call().then((result) => result.ok ? undefined : result.error.code), 'WORKFLOW_EXECUTION_UNCERTAIN');
    assert.equal(f.metrics.mockSubmissions, 1);
  }));
});

test('corrupt execution evidence is an error, never a missing receipt or automatic repair', async () => {
  await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
    const f = await submittedFixture();
    const file = path.join(process.env.ZK_AGENT_STORAGE_DIR!, 'workflow-executions', `${CHECKPOINT_ID}.goal.json`);
    fs.writeFileSync(file, '{broken-test-only');
    (f.provider as unknown as WalletProvider).getTransactionReceipt = async () => { throw new Error('No lookup after corruption'); };
    const before = snapshotFiles();
    const result = await runStandardAgentTool(f.context, 'workflowReconcileTool', { requestId: CHECKPOINT_ID });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.error.code, 'WORKFLOW_EXECUTION_CORRUPT');
    assertFilesUnchanged(before);
  }));
});

test('missing decryption key never causes reconciliation to create a replacement key', async () => {
  await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
    const f = await submittedFixture();
    const key = path.join(process.env.ZK_AGENT_STORAGE_DIR!, '.encryption-key');
    fs.unlinkSync(key); // Only this test's temporary generated key.
    const before = snapshotFiles();
    const result = await runStandardAgentTool(f.context, 'workflowReconcileTool', { requestId: CHECKPOINT_ID });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.error.code, 'WORKFLOW_EXECUTION_CORRUPT');
    assertFilesUnchanged(before);
    assert.equal(fs.existsSync(key), false);
  }));
});

test('orphan reconciliation never recreates absent wallet/request/checkpoint directories', async () => {
  await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
    const f = await submittedFixture();
    const root = process.env.ZK_AGENT_STORAGE_DIR!;
    for (const name of ['wallets', 'requests', 'workflows']) fs.rmSync(path.join(root, name), { recursive: true, force: true });
    const entries = fs.readdirSync(root).sort();
    const before = snapshotFiles();
    (f.provider as unknown as WalletProvider).getTransactionReceipt = async () => receiptObservation();
    const result = await runStandardAgentTool(f.context, 'workflowReconcileTool', { requestId: CHECKPOINT_ID });
    assert.equal(result.ok, true);
    if (result.ok) assert.equal((result.data as any).outcome, 'included-success');
    assertFilesUnchanged(before);
    assert.deepEqual(fs.readdirSync(root).sort(), entries);
  }));
});
