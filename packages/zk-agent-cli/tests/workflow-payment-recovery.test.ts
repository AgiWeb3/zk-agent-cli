import assert from 'node:assert/strict';
import test from 'node:test';

import { createLocalWorkflowExecutionStore, prepareLocalUnsignedWorkflowEvaluation,
  type LocalWorkflowPaymentAction, type WorkflowExecutionRequest, type WorkflowRecoveryPlan } from '@zk-agent/agent-core';
import { ZkSyncWalletProvider } from '@zk-agent/provider-zksync-wallet';
import { createWorkflowCommand } from '../src/commands/workflow.js';
import { createZkAgentMcpServer, planWorkflowRecovery, runZkAgentTool } from '../src/sdk.js';
import { createWorkflowEvaluationFixture, withEvaluationStorage, withoutEvaluationNetwork } from '../../agent-tools/evals/workflow-fixture.mjs';
import { snapshotFiles, assertFilesUnchanged } from '../../agent-tools/tests/fixtures/workflow-reconciliation.mjs';

const from = `0x${'11'.repeat(20)}`;
const to = `0x${'22'.repeat(20)}`;
const tokenAddress = `0x${'33'.repeat(20)}`;
const txHash = `0x${'aa'.repeat(32)}`;
const blockHash = `0x${'bb'.repeat(32)}`;
const topic = (address: string) => `0x${address.slice(2).padStart(64, '0')}`;
const word = (value: bigint) => value.toString(16).padStart(64, '0');
async function capture(run: () => Promise<unknown>) {
  const write = process.stdout.write; let output = '';
  process.stdout.write = ((chunk: string) => { output += String(chunk); return true; }) as typeof write;
  try { await run(); } finally { process.stdout.write = write; }
  return JSON.parse(output) as WorkflowRecoveryPlan & { ok: true };
}
function stable(value: WorkflowRecoveryPlan & { ok?: boolean }) {
  const { observedAt, ok, ...rest } = value; return JSON.parse(JSON.stringify(rest));
}
async function fixture(token: boolean, unsigned = false) {
  const f = await createWorkflowEvaluationFixture();
  const provider = new ZkSyncWalletProvider(); const store = createLocalWorkflowExecutionStore();
  const request: WorkflowExecutionRequest = { requestId: 'live-read-preparation', walletName: 'synthetic-only', walletAddress: from,
    chainId: 8022833, goal: token ? { intent: 'send-token', to, tokenAddress, decimals: 6, amount: '1' }
      : { intent: 'send-native', to, amount: '0.001' } };
  const action: LocalWorkflowPaymentAction = { ...structuredClone(request), phase: 'goal', approvalReference: 'fixture:not-authorization',
    execution: { accountKind: 'eoa', profile: null, executionAddress: from, encoding: 'evm-eip1559-direct-v1' } };
  await store.createRequest(request);
  if (unsigned) {
    action.approvalReference = 'unsigned-evaluation:not-authorization';
    action.unsignedEvaluation = { kind: 'evm-eip1559-unsigned-v1', unsignedTransactionHash: txHash };
    await prepareLocalUnsignedWorkflowEvaluation(request, action);
  } else await store.execute(request, action, async () => ({ txHash })); // Synthetic submission callback only.
  const context = { ...f.createContext(), executionStore: store, provider };
  for (const key of ['loadWallet', 'saveWallet', 'loadWorkflowCheckpoint', 'saveWorkflowCheckpoint'] as const) {
    context[key] = async () => assert.fail('Read-only recovery must not load a wallet/checkpoint');
  }
  return { request, action, store, context, provider };
}
for (const token of [false, true]) {
  test(`CLI/direct SDK/tool SDK/MCP share the complete ${token ? 'ERC20' : 'native'} read-only HTTP recovery path`, async (t) => {
    await withoutEvaluationNetwork(async (network: { attempts: number }) => withEvaluationStorage(async () => {
      const f = await fixture(token); const before = snapshotFiles();
      const http = t.mock.method(globalThis, 'fetch', async (_url: unknown, init: RequestInit) => {
        const body = JSON.parse(String(init.body)); const block = { blockHash, blockNumber: '0x2a' };
        let result: unknown;
        if (body.method === 'eth_chainId') result = '0x7a6b31';
        else if (body.method === 'eth_getTransactionReceipt') result = { ...block, transactionHash: txHash, status: '0x1', logs: token
          ? [{ ...block, transactionHash: txHash, logIndex: '0x0', address: tokenAddress, topics: [
            '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef', topic(from), topic(to)
          ], data: `0x${word(1000000n)}`, removed: false }] : [] };
        else if (body.method === 'eth_getBlockByNumber') result = { hash: blockHash, number: '0x2a', transactions: [txHash] };
        else if (body.method === 'eth_getTransactionByHash') result = { ...block, hash: txHash, from, to: token ? tokenAddress : to,
          value: token ? '0x0' : '0x38d7ea4c68000', input: token ? `0xa9059cbb${topic(to).slice(2)}${word(1000000n)}` : '0x', type: '0x2' };
        else assert.fail(`Forbidden RPC method ${body.method}`);
        return Response.json({ jsonrpc: '2.0', id: body.id, result });
      });
      const input = { requestId: f.request.requestId, queryReceipt: true, includePaymentEvidence: true };
      const direct = await planWorkflowRecovery(input, { executionStore: f.store, getTransactionEvidence: f.provider.getTransactionEvidence.bind(f.provider) });
      const cli = await capture(() => createWorkflowCommand({ provider: f.provider }).parseAsync(['node', 'test', 'recovery-plan',
        '--request-id', f.request.requestId, '--query-receipt', '--include-payment-evidence']));
      const sdk = await runZkAgentTool('workflowRecoveryPlanTool', input, f.context);
      assert.equal(sdk.ok, true);
      const server = createZkAgentMcpServer({ context: f.context });
      try {
        const mcp = await (server as any)._registeredTools.workflowRecoveryPlanTool.handler(input);
        assert.notEqual(mcp.isError, true);
        for (const other of [cli, sdk.data as WorkflowRecoveryPlan, JSON.parse(mcp.content[0].text).result.data]) {
          assert.deepEqual(stable(other), stable(direct));
        }
      } finally { await server.close(); }
      assert.equal(direct.paymentEvidence!.asset, token ? 'token-event-observed' : 'native-call-observed');
      assert.equal(direct.paymentEvidence!.confirmation.reason, 'network-policy-not-selected');
      assert.equal(direct.paymentEvidence!.authorizationVerified, false); assert.equal(direct.paymentEvidence!.assetIdentityVerified, false);
      assert.equal(direct.paymentVerified, false); assert.equal(direct.resubmissionAllowed, false); assert.equal(direct.finality, 'not-assessed');
      assert.equal(http.mock.callCount(), 32); assert.equal(network.attempts, 0); assertFilesUnchanged(before);
      await assert.rejects(() => f.store.execute(f.request, f.action, async () => assert.fail('Must not resend')),
        { code: 'WORKFLOW_GOAL_ALREADY_SUBMITTED' }); assertFilesUnchanged(before);
    }));
  });
}
test('new CLI/MCP flags cannot implicitly approve reads or supply network/transaction overrides', async () => {
  await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
    const f = await fixture(false); const before = snapshotFiles();
    await assert.rejects(() => createWorkflowCommand({ provider: f.provider }).parseAsync(['node', 'test', 'recovery-plan',
      '--request-id', f.request.requestId, '--include-payment-evidence']), { code: 'WORKFLOW_RECOVERY_INPUT_INVALID' });
    const server = createZkAgentMcpServer({ context: f.context });
    try {
      const handler = (server as any)._registeredTools.workflowRecoveryPlanTool.handler;
      for (const extra of [{ includePaymentEvidence: true }, { queryReceipt: true, includePaymentEvidence: true, chainId: 324 },
        { queryReceipt: true, includePaymentEvidence: true, includeTransaction: false }]) {
        const result = await handler({ requestId: f.request.requestId, ...extra }); assert.equal(result.isError, true);
      }
    } finally { await server.close(); }
    assertFilesUnchanged(before);
  }));
});
test('unsigned evaluation is a zero-RPC manual stop across CLI, SDK and MCP', async () => {
  await withoutEvaluationNetwork(async (network: { attempts: number }) => withEvaluationStorage(async () => {
    const f = await fixture(false, true); const before = snapshotFiles();
    const input = { requestId: f.request.requestId, queryReceipt: true, includePaymentEvidence: true };
    const cli = await capture(() => createWorkflowCommand({ provider: f.provider }).parseAsync(['node', 'test', 'recovery-plan',
      '--request-id', f.request.requestId, '--query-receipt', '--include-payment-evidence']));
    const sdk = await runZkAgentTool('workflowRecoveryPlanTool', input, f.context); assert.equal(sdk.ok, true);
    const server = createZkAgentMcpServer({ context: f.context });
    try {
      const mcp = await (server as any)._registeredTools.workflowRecoveryPlanTool.handler(input); assert.notEqual(mcp.isError, true);
      assert.deepEqual(stable(cli), stable(sdk.data as WorkflowRecoveryPlan));
      assert.deepEqual(stable(cli), stable(JSON.parse(mcp.content[0].text).result.data));
    } finally { await server.close(); }
    assert.equal(cli.paymentEvidence!.collection, 'not-applicable'); assert.equal(cli.paymentEvidence!.action, 'unsigned-evaluation-only');
    assert.equal(network.attempts, 0); assertFilesUnchanged(before);
    await assert.rejects(() => f.store.execute(f.request, f.action, async () => assert.fail('Must not submit')),
      { code: 'WORKFLOW_UNSIGNED_EVALUATION_ONLY' }); assertFilesUnchanged(before);
  }));
});
