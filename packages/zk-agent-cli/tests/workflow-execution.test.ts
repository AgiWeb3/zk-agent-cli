import assert from 'node:assert/strict';
import test from 'node:test';

import { createWorkflowCheckpointRecord, saveWalletSession, saveWorkflowCheckpoint, workflowExecutionRequest,
  workflowPaymentAction, writeEncryptedStorageRecordDurably, type DefiProvider, type WalletProvider } from '@zk-agent/agent-core';
import { prepareLocalWorkflowExecution } from '../../agent-core/src/workflow-execution-store.js';
import { createPayCommand, createWorkflowCommand } from '../src/commands/workflow.ts';
import { createLocalWorkflowExecutionStore, runZkAgentTool } from '../src/sdk.ts';
import { createZkAgentMcpServer } from '../src/mcp-server.ts';
import { CHECKPOINT_ID, createWorkflowEvaluationFixture, withEvaluationStorage, withoutEvaluationNetwork } from '../../agent-tools/evals/workflow-fixture.mjs';

async function capture(run: () => Promise<unknown>) {
  const write = process.stdout.write;
  let output = '';
  process.stdout.write = ((chunk: any) => { output += String(chunk); return true; }) as typeof write;
  try { await run(); } finally { process.stdout.write = write; }
  return JSON.parse(output);
}

for (const commandName of ['run', 'resume', 'auto', 'pay', 'top-level-pay']) {
  test(`CLI ${commandName} shares the submission barrier after accepted-then-timeout`, async () => {
    await withoutEvaluationNetwork(async (network: any) => withEvaluationStorage(async () => {
      const f = await createWorkflowEvaluationFixture();
      const deps = { provider: f.provider as unknown as WalletProvider, defiProvider: {} as DefiProvider };
      const invoke = async () => {
        const topLevel = commandName === 'top-level-pay';
        const command = topLevel ? createPayCommand(deps) : createWorkflowCommand(deps);
        const args = ['node', 'test', ...(topLevel ? [] : [commandName]), '--request-id', CHECKPOINT_ID];
        if (commandName === 'auto') args.push('--execute-when-ready');
        await command.parseAsync(args);
      };
      f.faults.acceptedThenTimeout = true;
      await assert.rejects(invoke, { code: 'WORKFLOW_EXECUTION_UNCERTAIN' });
      f.provider.inspectWallet = async () => { throw new Error('Uncertain request must refuse before approval/readiness'); };
      await assert.rejects(invoke, { code: 'WORKFLOW_EXECUTION_UNCERTAIN' });
      assert.equal(f.metrics.mockSubmissions, 1);
      const shown = await capture(() => createWorkflowCommand(deps).parseAsync(['node', 'test', 'show', '--request-id', CHECKPOINT_ID]));
      assert.equal(shown.execution.state, 'unknown');
      assert.equal(shown.execution.provenance, 'new-request');
      assert.equal(shown.execution.schemaVersion, 2);
      assert.equal(shown.execution.action.execution.encoding, 'unspecified');
      assert.equal(network.attempts, 0);
    }));
  });
}

test('CLI pay creates provenance through its real entrypoint and persists submitted before checkpoint output', async () => {
  await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
    const f = await createWorkflowEvaluationFixture();
    const command = createPayCommand({ provider: f.provider as unknown as WalletProvider, defiProvider: {} as DefiProvider });
    const id = 'new-cli-payment';
    await capture(() => command.parseAsync(['node', 'test', '--wallet', f.wallet.walletName,
      '--request-id', id, '--to', f.goal.to, '--amount', f.goal.amount, '--paymaster-mode', 'none', '--broadcast']));
    const state = await createLocalWorkflowExecutionStore().inspect(id);
    assert.equal(state?.state, 'submitted');
    assert.equal(state?.schemaVersion, 2);
    assert.deepEqual(state?.action?.execution, { accountKind: 'smart-account', profile: null,
      executionAddress: f.wallet.walletAddress, encoding: 'unspecified' });
    assert.equal(f.metrics.mockSubmissions, 1);
  }));
});

test('SDK and registered MCP handler share the same journal, not independent safety flags', async () => {
  await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
    const f = await createWorkflowEvaluationFixture();
    const context = f.createContext();
    const server = createZkAgentMcpServer({ context, profile: 'trusted' });
    try {
      const input = { requestId: CHECKPOINT_ID };
      const registered = (server as any)._registeredTools.workflowRunByCheckpointTool;
      assert.equal(registered.inputSchema.safeParse(input).success, true);
      const response = await registered.handler(input);
      assert.notEqual(response.isError, true);
      const bound = await context.executionStore!.inspect(CHECKPOINT_ID);
      assert.equal(bound?.schemaVersion, 2);
      assert.equal(bound?.action?.execution?.encoding, 'unspecified');
      const retry = await runZkAgentTool('workflowRunByCheckpointTool', input, f.createContext());
      assert.equal(retry.ok, false);
      if (!retry.ok) assert.equal(retry.error.code, 'WORKFLOW_GOAL_ALREADY_SUBMITTED');
      assert.equal(f.metrics.mockSubmissions, 1);
    } finally { await server.close(); }
  }));
});

for (const commandName of ['run', 'resume', 'auto', 'pay', 'top-level-pay']) {
  test(`CLI ${commandName} cannot broadcast a legacy checkpoint lacking provenance`, async () => {
    await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
      const f = await createWorkflowEvaluationFixture({ seed: false });
      await saveWalletSession(f.wallet);
      await saveWorkflowCheckpoint(createWorkflowCheckpointRecord({ requestId: CHECKPOINT_ID,
        walletName: f.wallet.walletName, intent: f.goal.intent, goal: f.goal, broadcast: true }));
      f.provider.inspectWallet = async () => { throw new Error('Legacy request must refuse before approval/readiness'); };
      const deps = { provider: f.provider as unknown as WalletProvider, defiProvider: {} as DefiProvider };
      const topLevel = commandName === 'top-level-pay';
      const command = topLevel ? createPayCommand(deps) : createWorkflowCommand(deps);
      const args = ['node', 'test', ...(topLevel ? [] : [commandName]), '--request-id', CHECKPOINT_ID];
      if (commandName === 'auto') args.push('--execute-when-ready');
      await assert.rejects(() => command.parseAsync(args), { code: 'WORKFLOW_EXECUTION_PROVENANCE_REQUIRED' });
      assert.equal(f.metrics.mockSubmissions, 0);
      assert.equal(await createLocalWorkflowExecutionStore().inspect(CHECKPOINT_ID), null);
    }));
  });
}

test('CLI token shortcut executes its original request and refuses a native-intent substitution', async () => {
  await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
    const f = await createWorkflowEvaluationFixture({ token: true });
    const deps = { provider: f.provider as unknown as WalletProvider, defiProvider: {} as DefiProvider };
    await assert.rejects(() => createWorkflowCommand(deps).parseAsync(['node', 'test', 'send-native',
      '--request-id', CHECKPOINT_ID]), { code: 'WORKFLOW_GOAL_INTENT_MISMATCH' });
    assert.equal(f.metrics.writeCalls, 0);
    await capture(() => createWorkflowCommand(deps).parseAsync(['node', 'test', 'send-token', '--request-id', CHECKPOINT_ID]));
    assert.equal(f.metrics.mockSubmissions, 1);
  }));
});

test('MCP refuses an unsupported custom adapter without silently falling back to the existing disk journal', async () => {
  await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
    const f = await createWorkflowEvaluationFixture();
    const context = f.createContext();
    delete context.executionStore;
    const server = createZkAgentMcpServer({ context, profile: 'trusted' });
    try {
      const response = await (server as any)._registeredTools.workflowRunByCheckpointTool.handler({ requestId: CHECKPOINT_ID });
      assert.equal(response.isError, true);
      assert.equal(response.structuredContent.result.error.code, 'WORKFLOW_EXECUTION_STORE_REQUIRED');
      assert.equal(f.metrics.mockSubmissions, 0);
    } finally { await server.close(); }
  }));
});

for (const commandName of ['resume', 'auto', 'top-level-pay']) for (const prepared of [false, true]) {
  test(`CLI ${commandName} continues trusted v1 ${prepared ? 'prepared' : 'reserved'} without allocating/upgrading v2`, async () => {
    await withoutEvaluationNetwork(async (network: any) => withEvaluationStorage(async () => {
      const f = await createWorkflowEvaluationFixture({ seed: false });
      await saveWalletSession(f.wallet);
      await writeEncryptedStorageRecordDurably('workflow-execution-requests', `${CHECKPOINT_ID}.goal`, {
        format: 'zk-agent-workflow-execution-request', version: 1,
        request: workflowExecutionRequest(CHECKPOINT_ID, f.wallet as any, f.goal as any)
      }, true);
      await saveWorkflowCheckpoint(createWorkflowCheckpointRecord({ requestId: CHECKPOINT_ID,
        walletName: f.wallet.walletName, intent: f.goal.intent as any, goal: f.goal as any, broadcast: true }));
      if (prepared) await prepareLocalWorkflowExecution(workflowPaymentAction(CHECKPOINT_ID, f.wallet as any, f.goal as any));
      const deps = { provider: f.provider as unknown as WalletProvider, defiProvider: {} as DefiProvider };
      const topLevel = commandName === 'top-level-pay';
      const command = topLevel ? createPayCommand(deps) : createWorkflowCommand(deps);
      await capture(() => command.parseAsync(['node', 'test', ...(topLevel ? [] : [commandName]),
        '--request-id', CHECKPOINT_ID, ...(commandName === 'auto' ? ['--execute-when-ready'] : [])]));
      const evidence = await createLocalWorkflowExecutionStore().inspect(CHECKPOINT_ID);
      assert.equal(evidence?.schemaVersion, 1); assert.equal(evidence?.state, 'submitted');
      assert.equal(evidence?.action?.execution, undefined);
      assert.equal(f.metrics.mockSubmissions, 1); assert.equal(network.attempts, 0);
    }));
  });
}
