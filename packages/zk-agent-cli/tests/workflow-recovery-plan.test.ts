import assert from 'node:assert/strict';
import test from 'node:test';

import { deleteWalletSession, deleteWorkflowCheckpoint, type WalletProvider, type DefiProvider,
  type WorkflowRecoveryPlan } from '@zk-agent/agent-core';
import { createWorkflowCommand } from '../src/commands/workflow.ts';
import { createZkAgentMcpServer, planWorkflowRecovery, runZkAgentTool, listZkAgentTools } from '../src/sdk.ts';
import { CHECKPOINT_ID, withEvaluationStorage, withoutEvaluationNetwork } from '../../agent-tools/evals/workflow-fixture.mjs';
import { submittedFixture, receiptObservation, transactionObservation, snapshotFiles, assertFilesUnchanged } from '../../agent-tools/tests/fixtures/workflow-reconciliation.mjs';

async function capture(run: () => Promise<unknown>) {
  const write = process.stdout.write;
  let output = '';
  process.stdout.write = ((chunk: string) => { output += String(chunk); return true; }) as typeof write;
  try { await run(); } finally { process.stdout.write = write; }
  return JSON.parse(output) as WorkflowRecoveryPlan & { ok: true };
}
function stable(result: WorkflowRecoveryPlan & { ok?: boolean }) {
  const { observedAt, ok, ...rest } = result;
  return rest;
}

for (const token of [false, true]) {
  test(`orphaned ${token ? 'token' : 'native'} request: CLI/SDK/MCP share the complete safe recovery loop`, async () => {
    await withoutEvaluationNetwork(async (network: { attempts: number }) => withEvaluationStorage(async () => {
      const f = await submittedFixture({ token, unknownWithHash: true });
      await deleteWalletSession(f.wallet.walletName);
      await deleteWorkflowCheckpoint(CHECKPOINT_ID);
      let receiptReads = 0;
      let transactionReads = 0;
      (f.provider as unknown as WalletProvider).getTransactionReceipt = async () => { receiptReads++; return receiptObservation(); };
      (f.provider as unknown as WalletProvider).getTransaction = async () => { transactionReads++; return transactionObservation(); };
      const before = snapshotFiles();
      const deps = { executionStore: f.context.executionStore, getTransactionReceipt: f.context.provider.getTransactionReceipt!.bind(f.context.provider) };
      const input = { requestId: CHECKPOINT_ID };
      const direct = await planWorkflowRecovery(input, deps);
      const cli = await capture(() => createWorkflowCommand({ provider: f.provider as unknown as WalletProvider,
        defiProvider: {} as DefiProvider }).parseAsync(['node', 'test', 'recovery-plan', '--request-id', CHECKPOINT_ID]));
      const sdk = await runZkAgentTool('workflowRecoveryPlanTool', input, f.context);
      assert.equal(sdk.ok, true);
      assert.deepEqual(stable(cli), stable(direct));
      assert.deepEqual(stable(sdk.data as WorkflowRecoveryPlan), stable(direct));
      assert.equal(direct.status, 'receipt-check-available');
      assert.equal(receiptReads, 0);
      const server = createZkAgentMcpServer({ context: f.context });
      try {
        const registered = (server as any)._registeredTools.workflowRecoveryPlanTool;
        assert.ok(listZkAgentTools(f.context).some((entry) => entry.name === 'workflowRecoveryPlanTool'));
        const mcp = await registered.handler(input);
        assert.notEqual(mcp.isError, true);
        assert.deepEqual(stable(JSON.parse(mcp.content[0].text).result.data), stable(direct));
        assert.equal(receiptReads, 0);
        // Execute exactly the advertised read-only next action, not an inferred shell command.
        const next = direct.nextActions[0]!;
        assert.equal(next.kind, 'tool');
        if (next.kind !== 'tool') throw new Error('Expected typed follow-up');
        const followed = await runZkAgentTool(next.toolName, next.arguments, f.context);
        assert.equal(followed.ok, true);
        const observed = followed.data as WorkflowRecoveryPlan;
        assert.equal(observed.status, 'included-success');
        assert.equal(observed.paymentVerified, false);
        assert.equal(observed.resubmissionAllowed, false);
        assert.equal(observed.finality, 'not-assessed');
        assert.ok(observed.nextActions.every((action) => action.kind === 'manual'));
        assert.equal(receiptReads, 1);
        assert.equal(transactionReads, 0);
        const queriedCli = await capture(() => createWorkflowCommand({ provider: f.provider as unknown as WalletProvider,
          defiProvider: {} as DefiProvider }).parseAsync(['node', 'test', 'recovery-plan', '--request-id', CHECKPOINT_ID,
          '--query-receipt', '--include-transaction']));
        const queriedMcp = await registered.handler({ ...input, queryReceipt: true, includeTransaction: true });
        assert.notEqual(queriedMcp.isError, true);
        assert.deepEqual(stable(queriedCli), stable(JSON.parse(queriedMcp.content[0].text).result.data));
        assert.equal(transactionReads, 2);
        assertFilesUnchanged(before);
        assert.equal(network.attempts, 0);
        assert.equal(f.metrics.mockSubmissions, 1);
        assert.equal(observed.execution!.state, 'unknown');
        await assert.rejects(() => f.context.executionStore!.execute(direct.execution!.request!, direct.execution!.action!,
          async () => { throw new Error('Recovery must not permit resubmission'); }), { code: 'WORKFLOW_EXECUTION_UNCERTAIN' });
        assertFilesUnchanged(before);
        assert.equal(f.metrics.mockSubmissions, 1);
      } finally { await server.close(); }
    }));
  });
}

test('CLI/SDK/MCP reject overrides and implicit envelope reads without writes or queries', async () => {
  await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
    const f = await submittedFixture();
    (f.provider as unknown as WalletProvider).getTransactionReceipt = async () => { throw new Error('No query for invalid inputs'); };
    const before = snapshotFiles();
    const server = createZkAgentMcpServer({ context: f.context });
    try {
      const registered = (server as any)._registeredTools.workflowRecoveryPlanTool;
      for (const fields of [{ txHash: receiptObservation().txHash }, { chainId: 324 }, { broadcast: true },
        { unlock: true }, { requestId: '../other' }, { queryReceipt: 'true' }, { includeTransaction: true }]) {
        const input = { requestId: CHECKPOINT_ID, ...fields };
        const sdk = await runZkAgentTool('workflowRecoveryPlanTool', input, f.context);
        assert.equal(sdk.ok, false);
        if (!sdk.ok) assert.equal(sdk.error.code, 'WORKFLOW_RECOVERY_INPUT_INVALID');
        const mcp = await registered.handler(input);
        assert.equal(mcp.isError, true);
      }
      for (const extra of [['--tx-hash', receiptObservation().txHash], ['--chain', 'zksync-era'], ['--broadcast'], ['--unlock']]) {
        const command = createWorkflowCommand({ provider: f.provider as unknown as WalletProvider, defiProvider: {} as DefiProvider });
        command.commands.find((entry) => entry.name() === 'recovery-plan')!.exitOverride().configureOutput({ writeErr: () => {} });
        await assert.rejects(() => command.parseAsync(['node', 'test', 'recovery-plan', '--request-id', CHECKPOINT_ID, ...extra]),
          { code: 'commander.unknownOption' });
      }
      await assert.rejects(() => createWorkflowCommand({ provider: f.provider as unknown as WalletProvider, defiProvider: {} as DefiProvider })
        .parseAsync(['node', 'test', 'recovery-plan', '--request-id', CHECKPOINT_ID, '--include-transaction']),
      { code: 'WORKFLOW_RECOVERY_INPUT_INVALID' });
      assertFilesUnchanged(before);
      assert.equal(f.metrics.mockSubmissions, 1);
    } finally { await server.close(); }
  }));
});
