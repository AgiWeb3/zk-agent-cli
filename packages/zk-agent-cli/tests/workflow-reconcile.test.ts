import assert from 'node:assert/strict';
import test from 'node:test';

import { deleteWalletSession, deleteWorkflowCheckpoint, type WalletProvider, type DefiProvider } from '@zk-agent/agent-core';
import { createWorkflowCommand } from '../src/commands/workflow.ts';
import { createZkAgentMcpServer, reconcileWorkflowExecution, runZkAgentTool } from '../src/sdk.ts';
import { CHECKPOINT_ID, withEvaluationStorage, withoutEvaluationNetwork } from '../../agent-tools/evals/workflow-fixture.mjs';
import { submittedFixture, receiptObservation, snapshotFiles, assertFilesUnchanged } from '../../agent-tools/tests/fixtures/workflow-reconciliation.mjs';

async function capture(run: () => Promise<unknown>) {
  const write = process.stdout.write;
  let output = '';
  process.stdout.write = ((chunk: any) => { output += String(chunk); return true; }) as typeof write;
  try { await run(); } finally { process.stdout.write = write; }
  return JSON.parse(output);
}

for (const token of [false, true]) {
  test(`CLI reconcile ${token ? 'token' : 'native'} works without wallet/checkpoint and performs no local writes`, async () => {
    await withoutEvaluationNetwork(async (network: any) => withEvaluationStorage(async () => {
      const f = await submittedFixture({ token });
      await deleteWalletSession(f.wallet.walletName);
      await deleteWorkflowCheckpoint(CHECKPOINT_ID);
      (f.provider as unknown as WalletProvider).getTransactionReceipt = async () => receiptObservation();
      const before = snapshotFiles();
      const command = createWorkflowCommand({ provider: f.provider as unknown as WalletProvider, defiProvider: {} as DefiProvider });
      const result = await capture(() => command.parseAsync(['node', 'test', 'reconcile', '--request-id', CHECKPOINT_ID]));
      assert.equal(result.ok, true);
      assert.equal(result.outcome, 'included-success');
      assert.equal(result.execution.state, 'submitted');
      assert.equal(result.resubmissionAllowed, false);
      assert.equal(result.paymentVerified, false);
      assert.equal(result.finality, 'not-assessed');
      assertFilesUnchanged(before);
      assert.equal(network.attempts, 0);
      assert.equal(f.metrics.mockSubmissions, 1);
    }));
  });
}

test('SDK direct export, standard tool and registered MCP handler share the same read-only observation', async () => {
  await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
    const f = await submittedFixture({ unknownWithHash: true });
    (f.provider as unknown as WalletProvider).getTransactionReceipt = async () => receiptObservation();
    const before = snapshotFiles();
    const direct = await reconcileWorkflowExecution({ requestId: CHECKPOINT_ID }, {
      executionStore: f.context.executionStore, getTransactionReceipt: f.context.provider.getTransactionReceipt!.bind(f.context.provider)
    });
    const sdk = await runZkAgentTool('workflowReconcileTool', { requestId: CHECKPOINT_ID }, f.context);
    assert.equal(sdk.ok, true);
    if (sdk.ok) assert.equal((sdk.data as any).outcome, direct.outcome);
    const server = createZkAgentMcpServer({ context: f.context });
    try {
      const tool = (server as any)._registeredTools.workflowReconcileTool;
      assert.equal(tool.inputSchema.safeParse({ requestId: CHECKPOINT_ID }).success, true);
      for (const fields of [{ txHash: receiptObservation().txHash }, { chainId: 324 }, { broadcast: true }, { unlock: true }]) {
        assert.equal(tool.inputSchema.safeParse({ requestId: CHECKPOINT_ID, ...fields }).success, false);
      }
      const result = await tool.handler({ requestId: CHECKPOINT_ID });
      assert.notEqual(result.isError, true);
      const payload = JSON.parse(result.content[0].text);
      assert.equal(payload.result.data.outcome, direct.outcome);
      assert.equal(payload.result.data.execution.state, 'unknown');
      assert.equal(payload.result.data.resubmissionAllowed, false);
      const invalid = await tool.handler({ requestId: CHECKPOINT_ID, txHash: receiptObservation().txHash });
      assert.equal(invalid.isError, true);
      assertFilesUnchanged(before);
      assert.equal(await f.call().then((result) => result.ok ? undefined : result.error.code), 'WORKFLOW_EXECUTION_UNCERTAIN');
      assert.equal(f.metrics.mockSubmissions, 1);
    } finally { await server.close(); }
  }));
});

test('CLI reconcile reports lookup failures instead of claiming no receipt or changing execution', async () => {
  await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
    const f = await submittedFixture();
    (f.provider as unknown as WalletProvider).getTransactionReceipt = async () => { throw new Error('private-error'); };
    const before = snapshotFiles();
    const command = createWorkflowCommand({ provider: f.provider as unknown as WalletProvider, defiProvider: {} as DefiProvider });
    await assert.rejects(() => command.parseAsync(['node', 'test', 'reconcile', '--request-id', CHECKPOINT_ID]),
      { code: 'WORKFLOW_RECEIPT_QUERY_FAILED' });
    assertFilesUnchanged(before);
    assert.equal(await f.call().then((result) => result.ok ? undefined : result.error.code), 'WORKFLOW_GOAL_ALREADY_SUBMITTED');
    assert.equal(f.metrics.mockSubmissions, 1);
  }));
});

test('CLI reconcile rejects hash, network, broadcast and unlock overrides before lookup', async () => {
  await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
    const f = await submittedFixture();
    (f.provider as unknown as WalletProvider).getTransactionReceipt = async () => { throw new Error('No lookup for invalid input'); };
    for (const extra of [['--tx-hash', receiptObservation().txHash], ['--chain', 'zksync-era'], ['--broadcast'], ['--unlock']]) {
      const command = createWorkflowCommand({ provider: f.provider as unknown as WalletProvider, defiProvider: {} as DefiProvider });
      command.commands.find((entry) => entry.name() === 'reconcile')!.exitOverride().configureOutput({ writeErr: () => {} });
      await assert.rejects(() => command.parseAsync(['node', 'test', 'reconcile', '--request-id', CHECKPOINT_ID, ...extra]),
        { code: 'commander.unknownOption' });
    }
  }));
});
