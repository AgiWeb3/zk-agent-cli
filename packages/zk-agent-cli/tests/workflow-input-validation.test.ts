import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { AgentError, createWorkflowCheckpointRecord, loadWorkflowCheckpoint, saveWalletSession, saveWorkflowCheckpoint,
  type WalletSessionRecord, type WalletProvider, type DefiProvider } from '@zk-agent/agent-core';
import { createAgentToolContext } from '../../agent-tools/src/create-toolset.js';
import { createPayCommand, createWorkflowCommand } from '../src/commands/workflow.js';
import { createZkAgentMcpServer } from '../src/mcp-server.js';
import { runZkAgentTool } from '../src/sdk.js';

const wallet: WalletSessionRecord = {
  walletName: 'mock-only', walletAddress: `0x${'11'.repeat(20)}`, chain: 'zksync-sepolia', chainId: 300,
  provider: 'zksync-sso', accountKind: 'smart-account', createdAt: '2026-12-22T00:00:00.000Z'
};
const goal = { intent: 'send-native' as const, to: `0x${'22'.repeat(20)}`, amount: '0.001' };
const cases = [
  { label: 'mismatched intent', input: { intent: 'send-token', goal }, code: 'WORKFLOW_GOAL_INTENT_MISMATCH' },
  { label: 'missing recipient', input: { intent: 'send-native', goal: { ...goal, to: undefined } }, code: 'WORKFLOW_INPUT_INVALID' },
  { label: 'missing amount', input: { intent: 'send-native', goal: { ...goal, amount: undefined } }, code: 'WORKFLOW_INPUT_INVALID' }
];

for (const scenario of cases) {
  test(`SDK and registered MCP handler both reject ${scenario.label} without provider access`, async () => {
    let accesses = 0;
    const provider = new Proxy({}, { get() { accesses++; throw new Error('Provider must not be accessed'); } }) as WalletProvider;
    const context = createAgentToolContext({ provider, defiProvider: {} as DefiProvider, loadWallet: async () => wallet });
    const input = { walletName: wallet.walletName, broadcast: true, ...scenario.input };
    const sdk = await runZkAgentTool('workflowRunTool', input, context);
    assert.equal(sdk.ok, false);
    if (!sdk.ok) assert.equal(sdk.error.code, scenario.code);
    const server = createZkAgentMcpServer({ context, profile: 'trusted' });
    try {
      // Call the registered handler directly to prove it is safe even without
      // relying on the transport/schema rejection. This is not a host E2E test.
      const registered = (server as any)._registeredTools.workflowRunTool;
      assert.equal(registered.inputSchema.safeParse(input).success, false);
      const response = await registered.handler(input);
      assert.equal(response.isError, true);
      assert.equal(response.structuredContent.result.error.code, scenario.code);
    } finally { await server.close(); }
    assert.equal(accesses, 0);
  });

  for (const commandName of ['run', 'resume', 'auto', 'pay', 'top-level-pay']) {
    test(`CLI ${commandName} rejects stored ${scenario.label} before provider access or checkpoint mutation`, async () => {
      const previous = process.env.ZK_AGENT_STORAGE_DIR;
      const root = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-cli-input-'));
      process.env.ZK_AGENT_STORAGE_DIR = root;
      try {
        await saveWalletSession(wallet);
        const checkpoint = createWorkflowCheckpointRecord({
          requestId: 'wf-invalid-input', walletName: wallet.walletName, broadcast: true,
          ...scenario.input
        } as Parameters<typeof createWorkflowCheckpointRecord>[0]);
        await saveWorkflowCheckpoint(checkpoint);
        let accesses = 0;
        const provider = new Proxy({}, { get() { accesses++; throw new Error('Provider must not be accessed'); } }) as WalletProvider;
        const deps = { provider, defiProvider: {} as DefiProvider };
        const topLevel = commandName === 'top-level-pay';
        const command = topLevel ? createPayCommand(deps) : createWorkflowCommand(deps);
        command.exitOverride();
        const args = ['node', 'test'];
        if (!topLevel) args.push(commandName);
        args.push('--request-id', checkpoint.requestId);
        if (commandName === 'auto') args.push('--execute-when-ready');
        await assert.rejects(() => command.parseAsync(args), (error) => {
          assert.ok(error instanceof AgentError);
          assert.equal(error.code, scenario.code);
          return true;
        });
        assert.equal(accesses, 0);
        // JSON storage omits undefined fields, so compare to the persisted input.
        assert.deepEqual(await loadWorkflowCheckpoint(checkpoint.requestId), JSON.parse(JSON.stringify(checkpoint)));
      } finally {
        if (previous === undefined) delete process.env.ZK_AGENT_STORAGE_DIR;
        else process.env.ZK_AGENT_STORAGE_DIR = previous;
        await rm(root, { recursive: true, force: true });
      }
    });
  }
}
