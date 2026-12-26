import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync } from 'node:fs';

import type { WalletSessionRecord, WalletExportRecord } from '@zk-agent/agent-core';
import { createAgentToolContext, createStandardAgentTools, createZkSyncAgentToolContext,
  createZkSyncAgentTools, listStandardAgentToolNames } from '@zk-agent/agent-tools';
import { createEvmPaymentRecoveryReader, createEvmPaymentWorkflow, createLocalWorkflowExecutionStore,
  createZkAgentMcpServer, createZkAgentToolContext, listZkAgentTools, runZkAgentTool,
  type ZkAgentToolContext } from '../src/sdk.js';
import { buildMcpInputSchema, buildMcpToolAnnotations, listExplicitMcpInputSchemaToolNames } from '../src/mcp-server.js';
import { workflowFixture } from '../../provider-zksync-wallet/tests/fixtures/evm-payment-workflow.js';
import { withEvaluationStorage, withoutEvaluationNetwork } from '../../agent-tools/evals/workflow-fixture.mjs';
import { snapshotFiles, assertFilesUnchanged } from '../../agent-tools/tests/fixtures/workflow-reconciliation.mjs';

// Tests use the existing public synthetic signature fixture, never a funded key.
for (const factory of [createZkAgentToolContext, createZkSyncAgentToolContext]) {
  test(`${factory.name} forwards an explicit recovery reader without a signing capability or provider fallback`, async () => {
    await withoutEvaluationNetwork(async (network: { attempts: number }) => withEvaluationStorage(async () => {
      const store = createLocalWorkflowExecutionStore(), f = workflowFixture(store);
      const workflow = createEvmPaymentWorkflow({ executionStore: store, submission: f.submission });
      await workflow.start(f.start); await workflow.run(f.run);
      const calls: string[] = [];
      const reader = createEvmPaymentRecoveryReader({ rpcUrl: 'https://synthetic.invalid/', fetch: (async (url, init) => {
        assert.equal(url, 'https://synthetic.invalid/');
        const body = JSON.parse(String(init?.body)); calls.push(body.method);
        if (body.method !== 'eth_chainId') assert.deepEqual(body.params, [f.signed.hash]);
        return Response.json({ jsonrpc: '2.0', id: body.id, result: body.method === 'eth_chainId' ? '0x7a6b31' : null });
      }) as typeof globalThis.fetch });
      const context = factory({ executionStore: store, evmPaymentRecoveryReader: reader });
      assert.equal(context.evmPaymentRecoveryReader, reader);
      assert.equal(context.evmPaymentSubmission, undefined);
      for (const method of ['getTransactionReceipt', 'getTransaction', 'getTransactionEvidence'] as const) {
        context.provider[method] = async () => assert.fail('Must never fall back to the wallet provider');
      }
      for (const method of ['loadWallet', 'saveWallet', 'loadWorkflowCheckpoint', 'saveWorkflowCheckpoint'] as const) {
        context[method] = async () => assert.fail('Recovery must not read or update wallets/checkpoints');
      }
      const before = snapshotFiles();
      const local = await runZkAgentTool('workflowRecoveryPlanTool', { requestId: f.start.requestId }, context);
      assert.equal(local.ok, true); assert.deepEqual(calls, []);
      const server = createZkAgentMcpServer({ context, profile: 'trusted' });
      try {
        const tools = (server as unknown as { _registeredTools: Record<string, {
          handler(input: unknown): Promise<{ structuredContent: { result: { ok: boolean; data: Record<string, unknown> } } }>;
        }> })._registeredTools;
        const response = await tools.workflowRecoveryPlanTool!.handler({ requestId: f.start.requestId,
          queryReceipt: true, includePaymentEvidence: true });
        assert.equal(response.structuredContent.result.ok, true);
        const result = response.structuredContent.result.data;
        assert.equal(result.status, 'receipt-not-found'); assert.equal(result.paymentVerified, false);
        assert.equal(result.resubmissionAllowed, false); assert.equal(result.finality, 'not-assessed');
      } finally { await server.close(); }
      assert.deepEqual(calls, ['eth_chainId', 'eth_getTransactionReceipt', 'eth_chainId',
        'eth_getTransactionByHash', 'eth_chainId', 'eth_getTransactionReceipt']);
      assert.equal(network.attempts, 0); assertFilesUnchanged(before);
      const beforeFailure = snapshotFiles();
      // A broken explicitly selected source cannot trigger an alternate source.
      const broken = createAgentToolContext({ ...context, evmPaymentRecoveryReader: {
        ...reader, async getTransactionReceipt() { throw new Error('SYNTHETIC_RECOVERY_SECRET'); }
      } });
      const failure = await runZkAgentTool('workflowRecoveryPlanTool', { requestId: f.start.requestId, queryReceipt: true }, broken);
      assert.equal(failure.ok, false); assert.ok(!JSON.stringify(failure).includes('SYNTHETIC_RECOVERY_SECRET'));
      assertFilesUnchanged(beforeFailure);
    }));
  });
}

test('all tool factories, SDK catalog, MCP registrations and explicit schemas agree; supplied examples validate', async () => {
  const context = createZkAgentToolContext();
  const entries = listZkAgentTools(context), names = entries.map(entry => entry.name).sort();
  assert.deepEqual([...listStandardAgentToolNames()].sort(), names);
  assert.deepEqual(Object.keys(createStandardAgentTools(context)).sort(), names);
  assert.deepEqual(Object.keys(createZkSyncAgentTools()).sort(), names);
  assert.deepEqual(listExplicitMcpInputSchemaToolNames(), names);
  const server = createZkAgentMcpServer({ context, profile: 'trusted' });
  try {
    const tools = (server as unknown as { _registeredTools: Record<string, { annotations: unknown }> })._registeredTools;
    assert.deepEqual(Object.keys(tools).sort(), [...names, 'zkAgentRecommendedSequence'].sort());
    for (const entry of entries) {
      if (entry.exampleInput) assert.equal(buildMcpInputSchema(entry.exampleInput, entry.name).safeParse(entry.exampleInput).success,
        true, `${entry.name} example is rejected by its advertised schema`);
      assert.deepEqual(tools[entry.name]!.annotations, buildMcpToolAnnotations(entry.name));
    }
  } finally { await server.close(); }
});

test('MCP effect hints do not call conditional broadcast or checkpoint-mutating status/next read-only', () => {
  for (const name of ['workflowEvmRunTool', 'workflowPayTool', 'workflowStatusByCheckpointTool',
    'workflowNextByCheckpointTool', 'topLevelNextTool'] as const) {
    assert.deepEqual(buildMcpToolAnnotations(name), { readOnlyHint: false, destructiveHint: true,
      idempotentHint: false, openWorldHint: true });
  }
  assert.deepEqual(buildMcpToolAnnotations('workflowEvmStartTool'), { readOnlyHint: false,
    destructiveHint: true, idempotentHint: false, openWorldHint: false });
  for (const name of ['workflowEvmCheckTool', 'workflowRecoveryPlanTool', 'workflowReconcileTool'] as const) {
    assert.deepEqual(buildMcpToolAnnotations(name), { readOnlyHint: true, destructiveHint: false,
      idempotentHint: true, openWorldHint: true });
  }
});

test('recovery reader is host configuration, never part of MCP or direct tool input', async () => {
  await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
    const context: ZkAgentToolContext = createZkAgentToolContext();
    const input = { requestId: 'review-invalid-authority', evmPaymentRecoveryReader: { rpcUrl: 'https://synthetic.invalid/' } };
    assert.equal(buildMcpInputSchema(undefined, 'workflowRecoveryPlanTool').safeParse(input).success, false);
    assert.equal(existsSync(process.env.ZK_AGENT_STORAGE_DIR!), false);
    const result = await runZkAgentTool('workflowRecoveryPlanTool', input, context);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.error.code, 'WORKFLOW_RECOVERY_INPUT_INVALID');
    assert.equal(existsSync(process.env.ZK_AGENT_STORAGE_DIR!), false);
  }));
});

for (const surface of ['sdk', 'mcp']) test(`${surface} default wallet responses redact both execution and legacy session secrets without mutating internal records`, async () => {
  await withoutEvaluationNetwork(async (network: { attempts: number }) => withEvaluationStorage(async () => {
    // Deliberately invalid as signing keys: this test must never process a real credential.
    const executionMarker = 'SYNTHETIC_NON_KEY_EXECUTION_MARKER';
    const sessionMarker = 'SYNTHETIC_NON_KEY_SESSION_MARKER';
    const original: WalletSessionRecord = {
      walletName: 'synthetic-redaction-only', walletAddress: `0x${'11'.repeat(20)}`,
      chain: 'zksync-era-testnet', chainId: 312, provider: 'manual', accountKind: 'eoa',
      createdAt: '2026-12-26T00:00:00.000Z',
      localExecutionAuthority: { privateKey: executionMarker, signerType: 'local', signerAddress: `0x${'22'.repeat(20)}` },
      sessionPayload: { version: 1, provider: 'manual', chain: 'zksync-era-testnet', chainId: 312,
        walletAddress: `0x${'11'.repeat(20)}`, sessionPublicKey: `0x${'33'.repeat(32)}`,
        permissions: {}, sessionPrivateKey: sessionMarker }
    };
    const wallets = new Map([[original.walletName, structuredClone(original)]]);
    const context = createAgentToolContext({ provider: {} as ZkAgentToolContext['provider'],
      loadWallet: async name => wallets.get(name) ?? null,
      saveWallet: async wallet => { wallets.set(wallet.walletName, wallet); } });
    const server = createZkAgentMcpServer({ context, profile: 'trusted' });
    try {
      const registered = (server as unknown as { _registeredTools: Record<string, {
        handler(input: unknown): Promise<{ content: { text: string }[]; structuredContent: { result: unknown } }>;
      }> })._registeredTools;
      const invoke = async (name: string, input: unknown) => {
        if (surface === 'sdk') return runZkAgentTool(name, input, context);
        const result = await registered[name]!.handler(input);
        assert.deepEqual(JSON.parse(result.content[0]!.text), JSON.parse(JSON.stringify(result.structuredContent)));
        return result.structuredContent.result as Awaited<ReturnType<typeof runZkAgentTool>>;
      };
      // Untyped SDK callers must not disclose secrets through truthy coercion.
      // MCP wire schema separately rejects every non-boolean value.
      for (const includeSensitiveData of [undefined, false, 'false', 'true', 1, {}, []]) {
        const schema = buildMcpInputSchema(undefined, 'walletExportTool');
        assert.equal(schema.safeParse({ walletName: original.walletName, includeSensitiveData }).success,
          includeSensitiveData === undefined || includeSensitiveData === false);
        const result = await invoke('walletExportTool', { walletName: original.walletName, includeSensitiveData });
        assert.equal(result.ok, true);
        if (!result.ok) continue;
        const bundle = result.data as WalletExportRecord;
        assert.equal(bundle.sensitiveDataIncluded, false);
        assert.equal(bundle.wallet.localExecutionAuthority?.privateKey, undefined);
        assert.equal(bundle.wallet.sessionPayload?.sessionPrivateKey, undefined);
        assert.equal(bundle.wallet.localExecutionAuthority?.signerAddress, original.localExecutionAuthority!.signerAddress);
        assert.ok(!JSON.stringify(result).includes(executionMarker));
        assert.ok(!JSON.stringify(result).includes(sessionMarker));
      }
      // Preserve the explicit legacy backup contract; its host-policy risk is recorded in the review.
      const sensitive = await invoke('walletExportTool', { walletName: original.walletName, includeSensitiveData: true });
      assert.equal(sensitive.ok, true);
      if (!sensitive.ok) return;
      const full = sensitive.data as WalletExportRecord;
      assert.equal(full.sensitiveDataIncluded, true);
      assert.equal(full.wallet.localExecutionAuthority?.privateKey, executionMarker);
      const restored = await invoke('walletRestoreTool', { exportRecord: full, walletName: 'synthetic-restored-only' });
      assert.equal(restored.ok, true);
      assert.ok(!JSON.stringify(restored).includes(executionMarker)); assert.ok(!JSON.stringify(restored).includes(sessionMarker));
      assert.equal(wallets.get('synthetic-restored-only')?.localExecutionAuthority?.privateKey, executionMarker);
      assert.equal(wallets.get('synthetic-restored-only')?.sessionPayload?.sessionPrivateKey, sessionMarker);
      assert.deepEqual(wallets.get(original.walletName), original);
      assert.equal(network.attempts, 0); assert.equal(existsSync(process.env.ZK_AGENT_STORAGE_DIR!), false);
    } finally { await server.close(); }
  }));
});
