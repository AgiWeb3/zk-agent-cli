import {
  buildRecommendedOperatorSequence,
  createZkSyncAgentToolContext,
  listStandardAgentTools,
  runStandardAgentTool,
  type AgentToolContext,
  type AgentToolResult,
  type RecommendedOperatorSequenceEntry,
  type StandardAgentToolListEntry
} from '@zk-agent/agent-tools';

import {
  createZkAgentMcpServer,
  serveZkAgentMcpServer,
  type CreateZkAgentMcpServerOptions
} from './mcp-server.js';

export type ZkAgentToolContext = AgentToolContext;
export type ZkAgentToolResult<Output> = AgentToolResult<Output>;
export type ZkAgentToolCatalogEntry = StandardAgentToolListEntry;
export type ZkAgentRecommendedSequenceEntry = RecommendedOperatorSequenceEntry;
export type CreateZkAgentToolContextOptions = Parameters<typeof createZkSyncAgentToolContext>[0];

export function createZkAgentToolContext(
  options: CreateZkAgentToolContextOptions = {}
): ZkAgentToolContext {
  return createZkSyncAgentToolContext(options);
}

export function listZkAgentTools(
  context: ZkAgentToolContext = createZkAgentToolContext()
): ZkAgentToolCatalogEntry[] {
  return listStandardAgentTools(context);
}

export function buildZkAgentRecommendedSequence(
  context: ZkAgentToolContext = createZkAgentToolContext()
): ZkAgentRecommendedSequenceEntry[] {
  return buildRecommendedOperatorSequence(listZkAgentTools(context));
}

export async function runZkAgentTool(
  toolName: string,
  input: unknown,
  context: ZkAgentToolContext = createZkAgentToolContext()
): Promise<ZkAgentToolResult<unknown>> {
  return await runStandardAgentTool(context, toolName, input);
}

export {
  createZkAgentMcpServer,
  serveZkAgentMcpServer,
  type CreateZkAgentMcpServerOptions
};

export {
  createLocalWorkflowExecutionStore,
  reconcileWorkflowExecution,
  planWorkflowRecovery,
  type WorkflowRecoveryPlan,
  type WorkflowRecoveryPlanInput,
  type WorkflowRecoveryNextAction,
  type WorkflowReconciliation,
  type TransactionReceiptQuery,
  type TransactionReceiptObservation,
  type TransactionObservation,
  type TransactionEnvelopeObservation,
  type WorkflowExecutionStore,
  type WorkflowExecutionInspection,
  type WorkflowPaymentExecutionBinding
} from '@zk-agent/agent-core';
