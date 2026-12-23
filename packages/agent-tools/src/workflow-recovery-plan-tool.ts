import { planWorkflowRecovery, type WorkflowRecoveryPlan, type WorkflowRecoveryPlanInput } from '@zk-agent/agent-core';

import { createAgentTool } from './tool-helpers.js';
import type { AgentToolContext } from './types.js';

export function createWorkflowRecoveryPlanTool(context: AgentToolContext) {
  return createAgentTool<WorkflowRecoveryPlanInput, WorkflowRecoveryPlan>({
    name: 'workflowRecoveryPlanTool',
    description: 'Plan safe follow-up for an original protected payment request, without wallet/checkpoint or RPC by default. queryReceipt explicitly reads the original receipt; includeTransaction also reads its envelope. Returns typed next actions or a manual stop, never unlocks, retries, broadcasts or verifies settlement.',
    execute: (input) => planWorkflowRecovery(input, {
      executionStore: context.executionStore,
      getTransactionReceipt: context.provider.getTransactionReceipt?.bind(context.provider),
      getTransaction: context.provider.getTransaction?.bind(context.provider)
    })
  });
}
