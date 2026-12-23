import assert from 'node:assert/strict';
import test from 'node:test';

import { deleteWalletSession, deleteWorkflowCheckpoint, type WalletProvider, type DefiProvider } from '@zk-agent/agent-core';
import { createWorkflowCommand } from '../src/commands/workflow.ts';
import { createZkAgentMcpServer, reconcileWorkflowExecution, runZkAgentTool, type TransactionObservation } from '../src/sdk.ts';
import { CHECKPOINT_ID, withEvaluationStorage, withoutEvaluationNetwork } from '../../agent-tools/evals/workflow-fixture.mjs';
import { submittedFixture, receiptObservation, transactionObservation, snapshotFiles, assertFilesUnchanged } from '../../agent-tools/tests/fixtures/workflow-reconciliation.mjs';

async function capture(run: () => Promise<unknown>) {
  const write = process.stdout.write;
  let output = '';
  process.stdout.write = ((chunk: any) => { output += String(chunk); return true; }) as typeof write;
  try { await run(); } finally { process.stdout.write = write; }
  return JSON.parse(output);
}

for (const token of [false, true]) {
  test(`CLI opt-in ${token ? 'token' : 'native'} envelope query uses original hash without wallet/checkpoint or file writes`, async () => {
    await withoutEvaluationNetwork(async (network: any) => withEvaluationStorage(async () => {
      const f = await submittedFixture({ token });
      await deleteWalletSession(f.wallet.walletName);
      await deleteWorkflowCheckpoint(CHECKPOINT_ID);
      const calls: unknown[] = [];
      const provider = f.provider as unknown as WalletProvider;
      provider.getTransactionReceipt = async () => receiptObservation();
      provider.getTransaction = async (query) => { calls.push(query); return transactionObservation(); };
      const before = snapshotFiles();
      const command = createWorkflowCommand({ provider, defiProvider: {} as DefiProvider });
      const result = await capture(() => command.parseAsync(['node', 'test', 'reconcile', '--request-id', CHECKPOINT_ID, '--include-transaction']));
      assert.equal(result.ok, true);
      assert.deepEqual(result.transactionObservation, transactionObservation());
      assert.deepEqual(calls, [{ chainId: 300, txHash: receiptObservation().txHash }]);
      assert.equal(result.resubmissionAllowed, false); assert.equal(result.paymentVerified, false);
      assert.equal(result.finality, 'not-assessed');
      assert.equal(result.execution.state, 'submitted');
      assertFilesUnchanged(before); assert.equal(network.attempts, 0); assert.equal(f.metrics.mockSubmissions, 1);
    }));
  });
}

test('direct SDK, standard tool and MCP opt-in share the same envelope and cannot reopen a locked unknown request', async () => {
  await withoutEvaluationNetwork(async (network: any) => withEvaluationStorage(async () => {
    const f = await submittedFixture({ unknownWithHash: true });
    const provider = f.provider as unknown as WalletProvider;
    provider.getTransactionReceipt = async () => receiptObservation();
    provider.getTransaction = async () => transactionObservation();
    const before = snapshotFiles();
    const direct = await reconcileWorkflowExecution({ requestId: CHECKPOINT_ID, includeTransaction: true }, {
      executionStore: f.context.executionStore, getTransactionReceipt: provider.getTransactionReceipt!.bind(provider),
      getTransaction: provider.getTransaction.bind(provider)
    });
    const observation: TransactionObservation = direct.transactionObservation!;
    assert.deepEqual(observation, transactionObservation());
    const tool = await runZkAgentTool('workflowReconcileTool', { requestId: CHECKPOINT_ID, includeTransaction: true }, f.context);
    assert.equal(tool.ok, true);
    if (tool.ok) assert.deepEqual((tool.data as any).transactionObservation, observation);
    const server = createZkAgentMcpServer({ context: f.context });
    try {
      const registered = (server as any)._registeredTools.workflowReconcileTool;
      for (const includeTransaction of [true, false]) {
        assert.equal(registered.inputSchema.safeParse({ requestId: CHECKPOINT_ID, includeTransaction }).success, true);
      }
      for (const includeTransaction of ['true', 1, null]) {
        assert.equal(registered.inputSchema.safeParse({ requestId: CHECKPOINT_ID, includeTransaction }).success, false);
      }
      assert.equal(registered.inputSchema.safeParse({ requestId: CHECKPOINT_ID, includeTransaction: true, chainId: 324 }).success, false);
      const result = await registered.handler({ requestId: CHECKPOINT_ID, includeTransaction: true });
      assert.notEqual(result.isError, true);
      const payload = JSON.parse(result.content[0].text).result.data;
      assert.deepEqual(payload.transactionObservation, observation);
      assert.equal(payload.paymentVerified, false); assert.equal(payload.resubmissionAllowed, false);
      assert.equal(payload.execution.state, 'unknown');
      assert.equal(payload.finality, 'not-assessed');
      assertFilesUnchanged(before);
      const retry = await f.call();
      assert.equal(retry.ok, false);
      if (!retry.ok) assert.equal(retry.error.code, 'WORKFLOW_EXECUTION_UNCERTAIN');
      assert.equal(f.metrics.mockSubmissions, 1); assert.equal(network.attempts, 0);
    } finally { await server.close(); }
  }));
});

test('CLI default remains receipt-only even if the provider implements transaction observations', async () => {
  await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
    const f = await submittedFixture();
    const provider = f.provider as unknown as WalletProvider;
    provider.getTransactionReceipt = async () => receiptObservation();
    provider.getTransaction = async () => { throw new Error('Unexpected non-opt-in query'); };
    const before = snapshotFiles();
    const command = createWorkflowCommand({ provider, defiProvider: {} as DefiProvider });
    const result = await capture(() => command.parseAsync(['node', 'test', 'reconcile', '--request-id', CHECKPOINT_ID]));
    assert.equal('transactionObservation' in result, false);
    assert.equal(result.outcome, 'included-success');
    assertFilesUnchanged(before);
  }));
});

test('CLI and tool explicitly reject missing custom transaction capability without querying or writing', async () => {
  await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
    const f = await submittedFixture();
    const provider = f.provider as unknown as WalletProvider;
    let receiptCalls = 0;
    provider.getTransactionReceipt = async () => { receiptCalls++; return receiptObservation(); };
    const before = snapshotFiles();
    const command = createWorkflowCommand({ provider, defiProvider: {} as DefiProvider });
    await assert.rejects(() => command.parseAsync(['node', 'test', 'reconcile', '--request-id', CHECKPOINT_ID, '--include-transaction']),
      { code: 'WORKFLOW_TRANSACTION_PROVIDER_REQUIRED' });
    const tool = await runZkAgentTool('workflowReconcileTool', { requestId: CHECKPOINT_ID, includeTransaction: true }, f.context);
    assert.equal(tool.ok, false);
    if (!tool.ok) assert.equal(tool.error.code, 'WORKFLOW_TRANSACTION_PROVIDER_REQUIRED');
    assert.equal(receiptCalls, 0); assertFilesUnchanged(before);
  }));
});

test('envelope RPC failure is sanitized through CLI and MCP without converting uncertainty into absence', async () => {
  await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
    const f = await submittedFixture({ unknownWithHash: true });
    const provider = f.provider as unknown as WalletProvider;
    provider.getTransactionReceipt = async () => receiptObservation();
    provider.getTransaction = async () => { throw new Error('private-error-sentinel'); };
    const before = snapshotFiles();
    const command = createWorkflowCommand({ provider, defiProvider: {} as DefiProvider });
    await assert.rejects(() => command.parseAsync(['node', 'test', 'reconcile', '--request-id', CHECKPOINT_ID, '--include-transaction']),
      (error: any) => { assert.equal(error.code, 'WORKFLOW_TRANSACTION_QUERY_FAILED'); assert.doesNotMatch(String(error), /private-error-sentinel/); return true; });
    const server = createZkAgentMcpServer({ context: f.context });
    try {
      const result = await (server as any)._registeredTools.workflowReconcileTool.handler({ requestId: CHECKPOINT_ID, includeTransaction: true });
      assert.equal(result.isError, true);
      assert.doesNotMatch(JSON.stringify(result), /private-error-sentinel/);
      assertFilesUnchanged(before);
      const retry = await f.call();
      assert.equal(retry.ok, false);
      if (!retry.ok) assert.equal(retry.error.code, 'WORKFLOW_EXECUTION_UNCERTAIN');
      assert.equal(f.metrics.mockSubmissions, 1);
    } finally { await server.close(); }
  }));
});
