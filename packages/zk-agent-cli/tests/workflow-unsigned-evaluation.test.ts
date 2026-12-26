import assert from 'node:assert/strict';
import test from 'node:test';
import { createLocalWorkflowExecutionStore, planWorkflowRecovery,
  type DefiProvider, type WalletProvider, type WorkflowRecoveryPlan } from '@zk-agent/agent-core';
import { createAgentToolContext } from '../../agent-tools/src/create-toolset.js';
import { withEvaluationStorage, withoutEvaluationNetwork } from '../../agent-tools/evals/workflow-fixture.mjs';
import { snapshotFiles, assertFilesUnchanged } from '../../agent-tools/tests/fixtures/workflow-reconciliation.mjs';
import { prepareLocalUnsignedEvmWorkflow } from '../../provider-zksync-wallet/src/evm-workflow-candidate.js';
import { candidateInput, candidateRequest } from '../../provider-zksync-wallet/tests/fixtures/evm-workflow-input.js';
import { createWorkflowCommand } from '../src/commands/workflow.js';
import { createZkAgentMcpServer, runZkAgentTool } from '../src/sdk.js';
import * as sdk from '../src/sdk.js';
import * as walletExports from '../../provider-zksync-wallet/src/index.js';

async function capture(run: () => Promise<unknown>) {
  const write = process.stdout.write;
  let output = '';
  process.stdout.write = ((chunk: string) => { output += String(chunk); return true; }) as typeof write;
  try { await run(); } finally { process.stdout.write = write; }
  return JSON.parse(output) as WorkflowRecoveryPlan & { ok: true };
}
function stable(result: WorkflowRecoveryPlan & { ok?: boolean }) {
  const { observedAt, ok, ...rest } = result;
  return JSON.parse(JSON.stringify(rest));
}

for (const token of [false, true]) {
  test(`${token ? 'ERC20' : 'native'} unsigned journal: CLI/SDK/MCP return the same manual stop without wallet or RPC`, async () => {
    await withoutEvaluationNetwork(async (network: { attempts: number }) => withEvaluationStorage(async () => {
      const input = candidateInput(token); const req = candidateRequest(input);
      const executionStore = createLocalWorkflowExecutionStore(); await executionStore.createRequest(req);
      await prepareLocalUnsignedEvmWorkflow(req, input);
      let accesses = 0;
      const forbid = async (): Promise<never> => { accesses++; throw new Error('Unsigned recovery must not read a wallet, sign or query RPC'); };
      const provider = { getTransactionReceipt: forbid, getTransaction: forbid, inspectWallet: forbid,
        sendNative: forbid, sendToken: forbid } as unknown as WalletProvider;
      const context = createAgentToolContext({ provider, executionStore,
        loadWallet: forbid, saveWallet: forbid, loadWorkflowCheckpoint: forbid, saveWorkflowCheckpoint: forbid });
      const before = snapshotFiles();
      const query = { requestId: req.requestId, queryReceipt: true, includeTransaction: true };
      const direct = await planWorkflowRecovery(query, { executionStore, getTransactionReceipt: forbid, getTransaction: forbid });
      assert.equal(direct.status, 'manual-review');
      assert.ok(direct.nextActions.every((next) => next.kind === 'manual' && next.reason === 'unsigned-evaluation-only'));
      const cli = await capture(() => createWorkflowCommand({ provider, defiProvider: {} as DefiProvider })
        .parseAsync(['node', 'test', 'recovery-plan', '--request-id', req.requestId, '--query-receipt', '--include-transaction']));
      assert.deepEqual(stable(cli), stable(direct));
      const result = await runZkAgentTool('workflowRecoveryPlanTool', query, context);
      assert.equal(result.ok, true);
      assert.deepEqual(stable(result.data as WorkflowRecoveryPlan), stable(direct));
      const server = createZkAgentMcpServer({ context });
      try {
        const registered = (server as any)._registeredTools.workflowRecoveryPlanTool;
        assert.equal(registered.inputSchema.safeParse(query).success, true);
        const mcp = await registered.handler(query);
        assert.notEqual(mcp.isError, true);
        assert.deepEqual(stable(JSON.parse(mcp.content[0].text).result.data), stable(direct));
      } finally { await server.close(); }
      assert.equal(direct.execution?.txHash, undefined);
      assert.equal(direct.paymentVerified, false); assert.equal(direct.finality, 'not-assessed');
      assert.equal(direct.resubmissionAllowed, false);
      assert.equal(accesses, 0); assert.equal(network.attempts, 0);
      assertFilesUnchanged(before);
    }));
  });
}

test('offline candidate remains absent from wallet and public SDK exports', () => {
  for (const exports of [walletExports, sdk]) {
    assert.equal('prepareLocalUnsignedEvmWorkflow' in exports, false);
    assert.equal('buildUnsignedEvmPayment' in exports, false);
  }
});
