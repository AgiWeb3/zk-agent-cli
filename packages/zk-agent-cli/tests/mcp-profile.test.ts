import assert from 'node:assert/strict';
import test from 'node:test';

import { createZkAgentMcpServer, createZkAgentToolContext } from '../src/sdk.js';
import { buildMcpStdioConfig, createMcpCommand } from '../src/commands/mcp.js';
import type { CreateZkAgentMcpServerOptions } from '../src/mcp.js';

const readOnlyNames = ['getDefaultsTool', 'getWorkflowCheckpointTool', 'listWorkflowCheckpointsTool',
  'getAgentProfileTool', 'exportAgentProfileTool', 'workflowEvmCheckTool',
  'workflowRecoveryPlanTool', 'workflowReconcileTool', 'zkAgentRecommendedSequence'].sort();
function registered(server: ReturnType<typeof createZkAgentMcpServer>) {
  return (server as unknown as { _registeredTools: Record<string, {
    handler(input: unknown): Promise<{ structuredContent: { recommendedSequence: {
      primaryToolName: string; toolNames: string[];
    }[] } }>;
  }> })._registeredTools;
}

test('MCP default allowlist is fixed even for a host with submission capability', async () => {
  const context = createZkAgentToolContext();
  context.evmPaymentSubmission = new Proxy({} as NonNullable<typeof context.evmPaymentSubmission>, {
    get() { assert.fail('Default MCP must not inspect or use signer/submission capability'); }
  });
  const options: CreateZkAgentMcpServerOptions = { context };
  const server = createZkAgentMcpServer(options);
  try {
    options.profile = 'trusted'; // Startup choice is captured, not read from a mutable options object per call.
    const tools = registered(server);
    assert.deepEqual(Object.keys(tools).sort(), readOnlyNames);
    const response = await tools.zkAgentRecommendedSequence!.handler({});
    for (const stage of response.structuredContent.recommendedSequence) {
      assert.ok(readOnlyNames.includes(stage.primaryToolName));
      assert.ok(stage.toolNames.every(name => readOnlyNames.includes(name)));
    }
  } finally { await server.close(); }
});

test('invalid MCP host profiles fail closed, never fall back to trusted', () => {
  for (const profile of ['', 'all', 'Trusted', null, false, {}, ['trusted']]) {
    assert.throws(() => createZkAgentMcpServer({ profile } as unknown as CreateZkAgentMcpServerOptions),
      /MCP profile must be either read-only or trusted/);
  }
});

test('printed MCP launchers retain explicit trusted choice and do not conflate legacy protocol', () => {
  for (const launcher of ['npx', 'global', 'workspace'] as const) {
    const minimal = buildMcpStdioConfig(launcher);
    assert.deepEqual(minimal.args.slice(-2), ['--profile', 'read-only']);
    assert.ok(!minimal.args.includes('trusted'));
    const trusted = buildMcpStdioConfig(launcher, 'trusted');
    assert.deepEqual(trusted.args, [...minimal.args.slice(0, -2), '--profile', 'trusted']);
    assert.ok(!trusted.args.includes('--legacy'));
  }
});

test('MCP CLI rejects invalid profile before launching stdio', async () => {
  await assert.rejects(createMcpCommand().parseAsync(['node', 'test', '--profile', 'all']),
    /MCP profile must be either read-only or trusted/);
});
