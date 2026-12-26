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
  type McpToolProfile,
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
  type McpToolProfile,
  type CreateZkAgentMcpServerOptions
};

export {
  defineWorkflowPaymentPolicy,
  type WorkflowPaymentPolicy,
  type WorkflowPaymentPolicyBinding,
  type WorkflowPaymentPolicyAssessment,
  createLocalWorkflowExecutionStore,
  reconcileWorkflowExecution,
  planWorkflowRecovery,
  type WorkflowRecoveryPlan,
  type WorkflowRecoveryPlanInput,
  type WorkflowRecoveryNextAction,
  type WorkflowReconciliation,
  type TransactionReceiptQuery,
  type TransactionReceiptObservation,
  type TransactionEvidenceObservation,
  type TransactionObservation,
  type TransactionEnvelopeObservation,
  type WorkflowExecutionStore,
  type SignedHashWorkflowExecutionStore,
  type WorkflowSignedHashSubmissionContext,
  type WorkflowExecutionInspection,
  type WorkflowPaymentExecutionBinding
} from '@zk-agent/agent-core';

export { createEvmPaymentWorkflow, createEvmPaymentTransport, createEvmPaymentRecoveryReader,
  type EvmPaymentRecoveryReader,
  type EvmPaymentWorkflowStartInput, type EvmPaymentWorkflowRunInput,
  type EvmPaymentWorkflowPreview, type EvmPaymentWorkflowCheckInput, type EvmPaymentWorkflowCheck,
  type EvmPaymentSubmissionDependencies, type EvmPaymentReadTransport,
  type EvmPaymentTransport } from '@zk-agent/provider-zksync-wallet';
