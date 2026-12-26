import assert from 'node:assert/strict';
import test from 'node:test';
import { createAgentToolContext, type AgentToolContext } from '@zk-agent/agent-tools';
import { createWorkflowCommand } from '../src/commands/workflow.js';
import { buildMcpInputSchema } from '../src/mcp-server.js';
import { createEvmPaymentWorkflow, createLocalWorkflowExecutionStore, createZkAgentMcpServer,
  createZkAgentToolContext, defineWorkflowPaymentPolicy, planWorkflowRecovery, runZkAgentTool } from '../src/sdk.js';
import { workflowFixture } from '../../provider-zksync-wallet/tests/fixtures/evm-payment-workflow.js';
import { policyFor, mockTokenCode } from '../../provider-zksync-wallet/tests/fixtures/evm-payment-policy.js';
import { createWorkflowEvaluationFixture, withEvaluationStorage, withoutEvaluationNetwork } from '../../agent-tools/evals/workflow-fixture.mjs';

type Operation = 'start' | 'run' | 'recovery';
async function invoke(surface: string, operation: Operation, input: unknown, context: AgentToolContext): Promise<unknown> {
  if (surface === 'direct') return operation === 'recovery'
    ? planWorkflowRecovery(input as never, { executionStore: context.executionStore, paymentPolicy: context.evmPaymentPolicy })
    : createEvmPaymentWorkflow({ executionStore: context.executionStore, paymentPolicy: context.evmPaymentPolicy,
      submission: context.evmPaymentSubmission })[operation](input as never);
  if (surface === 'cli') {
    const write = process.stdout.write; let output = '';
    process.stdout.write = ((chunk: string) => { output += String(chunk); return true; }) as typeof write;
    try {
      await createWorkflowCommand({ provider: context.provider, evmPaymentPolicy: context.evmPaymentPolicy,
        evmPaymentSubmission: context.evmPaymentSubmission }).parseAsync(['node', 'test',
        ...(operation === 'recovery' ? ['recovery-plan', '--request-id', (input as { requestId: string }).requestId]
          : [operation === 'start' ? 'evm-start' : 'evm-run', '--input', JSON.stringify(input)])]);
    } finally { process.stdout.write = write; }
    const { ok, ...result } = JSON.parse(output); assert.equal(ok, true); return result;
  }
  const name = operation === 'recovery' ? 'workflowRecoveryPlanTool' : operation === 'start' ? 'workflowEvmStartTool' : 'workflowEvmRunTool';
  let result;
  if (surface === 'tool') result = await runZkAgentTool(name, input, context);
  else {
    const server = createZkAgentMcpServer({ context, profile: 'trusted' });
    try {
      const registered = (server as unknown as { _registeredTools: Record<string, {
        handler(input: unknown): Promise<{ content: { text: string }[] }>;
      }> })._registeredTools;
      const response = await registered[name]!.handler(input); result = JSON.parse(response.content[0]!.text).result;
    } finally { await server.close(); }
  }
  if (!result.ok) throw Object.assign(new Error(result.error.message), { code: result.error.code });
  return result.data;
}
for (const token of [false, true]) test(`host ${token ? 'ERC20' : 'native'} policy is consistent on direct SDK/tool/MCP/programmatic CLI`, async () => {
  const outputs: unknown[] = [];
  await withoutEvaluationNetwork(async (network: { attempts: number }) => {
    for (const surface of ['direct', 'tool', 'mcp', 'cli']) await withEvaluationStorage(async () => {
      const store = createLocalWorkflowExecutionStore(), f = workflowFixture(store, token), policy = policyFor(f.start);
      if (token) {
        const original = f.submission.transport.getCode;
        f.submission.transport.getCode = (address, tag) => f.start.goal.intent === 'send-token' && address.toLowerCase() === f.start.goal.tokenAddress.toLowerCase()
          ? Promise.resolve(mockTokenCode) : original(address, tag);
      }
      const base = (await createWorkflowEvaluationFixture({ seed: false })).createContext();
      const context = createAgentToolContext({ ...base, executionStore: store, evmPaymentPolicy: policy, evmPaymentSubmission: f.submission });
      const start = await invoke(surface, 'start', f.start, context);
      const submitted = await invoke(surface, 'run', f.run, context);
      context.evmPaymentSubmission = undefined; // Recovery requires no signer/authorizer.
      const recovery = await invoke(surface, 'recovery', { requestId: f.start.requestId }, context) as Awaited<ReturnType<typeof planWorkflowRecovery>>;
      assert.equal(recovery.paymentPolicy?.requestMatch, 'matched-request-pins'); assert.equal(recovery.paymentPolicy?.approvalBindingVerified, false);
      assert.equal(recovery.paymentVerified, false); const { observedAt: _observedAt, ...stable } = recovery;
      outputs.push(JSON.parse(JSON.stringify({ start, submitted, recovery: stable })));
    });
    assert.equal(network.attempts, 0);
  });
  for (const result of outputs.slice(1)) assert.deepEqual(result, outputs[0]);
});
test('host policy blocks mismatching start on every surface before signer or transport', async () => withoutEvaluationNetwork(async () => {
  for (const surface of ['direct', 'tool', 'mcp', 'cli']) await withEvaluationStorage(async () => {
    const store = createLocalWorkflowExecutionStore(), f = workflowFixture(store); const policy = policyFor(f.start); policy.amount = '2';
    const base = (await createWorkflowEvaluationFixture({ seed: false })).createContext();
    const context = createAgentToolContext({ ...base, executionStore: store, evmPaymentPolicy: policy, evmPaymentSubmission: f.submission });
    await assert.rejects(invoke(surface, 'start', f.start, context), { code: 'WORKFLOW_PAYMENT_POLICY_MISMATCH' });
    assert.equal(await store.inspect(f.start.requestId), null); assert.deepEqual(f.events, []);
  });
}));
test('strict public schemas reject agent-supplied policy and verification settings', () => {
  const f = workflowFixture(createLocalWorkflowExecutionStore());
  for (const [name, input] of [['workflowEvmStartTool', f.start], ['workflowEvmRunTool', f.run],
    ['workflowRecoveryPlanTool', { requestId: f.start.requestId }]] as const) {
    const schema = buildMcpInputSchema(undefined, name); assert.equal(schema.safeParse(input).success, true);
    for (const field of ['paymentPolicy', 'evmPaymentPolicy', 'policy', 'confirmation', 'assetIdentityVerified']) {
      assert.equal(schema.safeParse({ ...input, [field]: policyFor(f.start) }).success, false);
    }
  }
});
test('SDK context forwards only explicitly supplied host policy; factory is exported', async () => withoutEvaluationNetwork(() => withEvaluationStorage(async () => {
  const store = createLocalWorkflowExecutionStore(), f = workflowFixture(store), policy = defineWorkflowPaymentPolicy(policyFor(f.start));
  const configured = createZkAgentToolContext({ executionStore: store, evmPaymentPolicy: policy });
  assert.deepEqual(configured.evmPaymentPolicy, policy);
  assert.equal(createZkAgentToolContext({ executionStore: store }).evmPaymentPolicy, undefined);
})));
