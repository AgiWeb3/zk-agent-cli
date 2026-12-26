import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createAgentToolContext, type AgentToolContext } from '@zk-agent/agent-tools';
import { createWorkflowCommand } from '../src/commands/workflow.js';
import { buildMcpInputSchema } from '../src/mcp-server.js';
import { createEvmPaymentWorkflow, createLocalWorkflowExecutionStore, createZkAgentMcpServer,
  createZkAgentToolContext, listZkAgentTools, runZkAgentTool } from '../src/sdk.js';
import { workflowFixture } from '../../provider-zksync-wallet/tests/fixtures/evm-payment-workflow.js';
import { policyFor, mockTokenCode } from '../../provider-zksync-wallet/tests/fixtures/evm-payment-policy.js';
import { createWorkflowEvaluationFixture, withEvaluationStorage, withoutEvaluationNetwork } from '../../agent-tools/evals/workflow-fixture.mjs';
import { snapshotFiles, assertFilesUnchanged } from '../../agent-tools/tests/fixtures/workflow-reconciliation.mjs';

async function invoke(surface: string, input: unknown, context: AgentToolContext): Promise<unknown> {
  if (surface === 'direct') return createEvmPaymentWorkflow({ executionStore: context.executionStore,
    paymentPolicy: context.evmPaymentPolicy, readTransport: context.evmPaymentReadTransport }).check(input as never);
  if (surface === 'cli') {
    const write = process.stdout.write; let output = '';
    process.stdout.write = ((chunk: string) => { output += String(chunk); return true; }) as typeof write;
    try {
      await createWorkflowCommand({ provider: context.provider, evmPaymentPolicy: context.evmPaymentPolicy,
        evmPaymentReadTransport: context.evmPaymentReadTransport, evmPaymentSubmission: context.evmPaymentSubmission
      }).parseAsync(['node', 'test', 'evm-check', '--input', JSON.stringify(input)]);
    } finally { process.stdout.write = write; }
    const { ok, ...result } = JSON.parse(output); assert.equal(ok, true); return result;
  }
  let result;
  if (surface === 'tool') result = await runZkAgentTool('workflowEvmCheckTool', input, context);
  else {
    const server = createZkAgentMcpServer({ context });
    try {
      const registered = (server as unknown as { _registeredTools: Record<string, {
        handler(input: unknown): Promise<{ content: { text: string }[] }>;
      }> })._registeredTools;
      const response = await registered.workflowEvmCheckTool!.handler(input); result = JSON.parse(response.content[0]!.text).result;
    } finally { await server.close(); }
  }
  if (!result.ok) throw Object.assign(new Error(result.error.message), { code: result.error.code });
  return result.data;
}
for (const token of [false, true]) test(`read-only ${token ? 'ERC20' : 'native'} check has identical direct SDK/tool/MCP/CLI output without wallet or approval`, async () => {
  const results: unknown[] = [];
  await withoutEvaluationNetwork(async (network: { attempts: number }) => {
    for (const surface of ['direct', 'tool', 'mcp', 'cli']) await withEvaluationStorage(async () => {
      const store = createLocalWorkflowExecutionStore(), f = workflowFixture(store, token), policy = policyFor(f.start);
      await createEvmPaymentWorkflow({ executionStore: store }).start(f.start);
      const base = (await createWorkflowEvaluationFixture({ seed: false })).createContext();
      const getCode = f.submission.transport.getCode;
      const readTransport = { ...f.submission.transport, getCode: (address: string, tag: 'pending') =>
        token && f.start.goal.intent === 'send-token' && address.toLowerCase() === f.start.goal.tokenAddress.toLowerCase()
          ? Promise.resolve(mockTokenCode) : getCode(address, tag) };
      const context = createAgentToolContext({ ...base, executionStore: store, evmPaymentPolicy: policy,
        evmPaymentReadTransport: readTransport });
      for (const key of ['loadWallet', 'saveWallet', 'loadWalletRequest', 'saveWalletRequest', 'loadWorkflowCheckpoint', 'saveWorkflowCheckpoint'] as const) {
        context[key] = async () => assert.fail('Read checks cannot access wallets or approvals');
      }
      const { broadcast: _broadcast, ...input } = f.run; const before = snapshotFiles();
      const result = await invoke(surface, input, context) as Awaited<ReturnType<ReturnType<typeof createEvmPaymentWorkflow>['check']>>;
      assert.equal(result.mode, 'check'); assert.equal(result.readOnly, true); assert.equal(result.paymentVerified, false);
      assert.equal(result.signerChecked, false); assert.equal(result.resubmissionAllowed, false);
      assert.ok(!f.events.some(event => ['authorize', 'address', 'sign', 'broadcast'].includes(event)));
      assertFilesUnchanged(before); results.push(JSON.parse(JSON.stringify(result)));
    });
    assert.equal(network.attempts, 0);
  });
  for (const result of results.slice(1)) assert.deepEqual(result, results[0]);
});
for (const surface of ['direct', 'tool', 'mcp', 'cli']) test(`${surface} never derives read access from configured submission dependencies`, async () => {
  await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
    const store = createLocalWorkflowExecutionStore(), f = workflowFixture(store);
    await createEvmPaymentWorkflow({ executionStore: store }).start(f.start);
    const base = (await createWorkflowEvaluationFixture({ seed: false })).createContext();
    const context = createAgentToolContext({ ...base, executionStore: store, evmPaymentSubmission: f.submission });
    const { broadcast: _broadcast, ...input } = f.run; const before = snapshotFiles();
    await assert.rejects(invoke(surface, input, context), { code: 'EVM_PAYMENT_READ_TRANSPORT_REQUIRED' });
    assertFilesUnchanged(before); assert.equal(f.events.length, 0);
  }));
});
test('MCP check schema is strict and cannot inject RPC, signing, authority, policy or verification', () => {
  const f = workflowFixture(createLocalWorkflowExecutionStore()), { broadcast: _broadcast, ...input } = f.run;
  const schema = buildMcpInputSchema(undefined, 'workflowEvmCheckTool'); assert.equal(schema.safeParse(input).success, true);
  for (const field of ['broadcast', 'readTransport', 'evmPaymentReadTransport', 'rpcUrl', 'approved', 'signer', 'privateKey', 'paymentPolicy', 'paymentVerified', 'chainId', 'txHash']) {
    assert.equal(schema.safeParse({ ...input, [field]: true }).success, false);
  }
  for (const field of ['requestId', 'nonce', 'gasLimit', 'maxFeePerGas', 'maxPriorityFeePerGas']) {
    const missing = { ...input } as Record<string, unknown>; delete missing[field]; assert.equal(schema.safeParse(missing).success, false);
  }
});
test('SDK context forwards only explicit host read transport and catalogs the new tool as read-only', () => {
  const store = createLocalWorkflowExecutionStore(), f = workflowFixture(store);
  const context = createZkAgentToolContext({ executionStore: store, evmPaymentReadTransport: f.submission.transport });
  assert.equal(context.evmPaymentReadTransport, f.submission.transport);
  assert.equal(createZkAgentToolContext({ executionStore: store, evmPaymentSubmission: f.submission }).evmPaymentReadTransport, undefined);
  const tool = listZkAgentTools(context).find(entry => entry.name === 'workflowEvmCheckTool');
  assert.equal(tool?.group, 'read'); assert.equal(tool?.cliCommand, 'zk-agent workflow evm-check --config <operator-config> --input <json>');
});
test('built stock CLI check fails closed without host read configuration under a network guard', async () => withEvaluationStorage(async (home: string) => {
  const guard = path.join(home, 'deny-network.mjs');
  await writeFile(guard, "import { Socket } from 'node:net'; const deny = () => { throw new Error('OFFLINE_TEST_NETWORK_FORBIDDEN'); }; Socket.prototype.connect = deny; globalThis.fetch = async () => deny();\n");
  const f = workflowFixture(createLocalWorkflowExecutionStore()), { broadcast: _broadcast, ...input } = f.run;
  const entry = fileURLToPath(new URL('../dist/index.js', import.meta.url));
  const child = spawnSync(process.execPath, ['--import', guard, entry, '--json', 'workflow', 'evm-check', '--input', JSON.stringify(input)], {
    cwd: home, env: { ...process.env, HOME: home }, encoding: 'utf8'
  });
  assert.equal(child.status, 1); assert.equal(child.stderr, ''); assert.equal(child.error, undefined);
  const result = JSON.parse(child.stdout); assert.equal(result.ok, false); assert.equal(result.code, 'EVM_PAYMENT_READ_TRANSPORT_REQUIRED');
  assert.doesNotMatch(child.stdout, /OFFLINE_TEST_NETWORK_FORBIDDEN/);
}));
