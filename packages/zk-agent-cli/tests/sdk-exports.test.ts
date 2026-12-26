import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildZkAgentRecommendedSequence,
  createZkAgentMcpServer,
  createLocalWorkflowExecutionStore,
  reconcileWorkflowExecution,
  createZkAgentToolContext,
  listZkAgentTools,
  runZkAgentTool
} from '../src/sdk.ts';
import { buildMcpToolDescription } from '../src/mcp.ts';

test('sdk exports expose the standard tool catalog and recommended sequence', () => {
  const context = createZkAgentToolContext();
  const tools = listZkAgentTools(context);
  const recommendedSequence = buildZkAgentRecommendedSequence(context);

  assert.equal(tools.length > 0, true);
  assert.equal(recommendedSequence.length > 0, true);
  assert.equal(tools.some((entry) => entry.name === 'workflowPayTool'), true);
  assert.equal(
    recommendedSequence.some((entry) => entry.primaryToolName === 'workflowPayTool'),
    true
  );

  const workflowPayTool = tools.find((entry) => entry.name === 'workflowPayTool');
  assert.notEqual(workflowPayTool, undefined);
  assert.match(buildMcpToolDescription(workflowPayTool!), /CLI equivalent:/);
});

test('sdk runZkAgentTool normalizes unknown-tool errors', async () => {
  const context = createZkAgentToolContext();
  const result = await runZkAgentTool('notARealTool', {}, context);

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'UNKNOWN_TOOL');
});

test('sdk re-exports can build an MCP server on top of an injected tool context', () => {
  const context = createZkAgentToolContext();
  const server = createZkAgentMcpServer({ context, profile: 'trusted' }) as unknown as {
    _registeredTools: Record<string, { enabled: boolean }>;
  };

  assert.equal(server._registeredTools.workflowPayTool.enabled, true);
  assert.equal(server._registeredTools.zkAgentRecommendedSequence.enabled, true);
});

test('sdk exports the explicit local execution-store factory and default context capability', () => {
  const local = createLocalWorkflowExecutionStore();
  const context = createZkAgentToolContext();
  assert.equal(local.requestSchemaVersion, 2);
  assert.equal(context.executionStore?.requestSchemaVersion, 2);
  for (const method of ['createRequest', 'assertRequest', 'inspect', 'execute'] as const) {
    assert.equal(typeof local[method], 'function');
    assert.equal(typeof context.executionStore?.[method], 'function');
  }
});

test('sdk exports the shared read-only reconciler and catalogs its standard tool', () => {
  assert.equal(typeof reconcileWorkflowExecution, 'function');
  const context = createZkAgentToolContext();
  assert.equal(listZkAgentTools(context).some((entry) => entry.name === 'workflowReconcileTool'), true);
});
