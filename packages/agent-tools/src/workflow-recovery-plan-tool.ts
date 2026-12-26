import { planWorkflowRecovery, type WorkflowRecoveryPlan, type WorkflowRecoveryPlanInput } from '@zk-agent/agent-core';

import { createAgentTool } from './tool-helpers.js';
import type { AgentToolContext } from './types.js';

export function createWorkflowRecoveryPlanTool(context: AgentToolContext) {
  return createAgentTool<WorkflowRecoveryPlanInput, WorkflowRecoveryPlan>({
    name: 'workflowRecoveryPlanTool',
    description: 'Plan safe follow-up for an original protected payment request, without wallet/checkpoint or RPC by default. An explicit host recovery reader takes precedence with no provider fallback. queryReceipt explicitly reads the original receipt; includeTransaction also reads its envelope; includePaymentEvidence collects a bounded complete-log snapshot and unverified payment observations. Returns typed next actions or a manual stop, never unlocks, retries, broadcasts or verifies settlement.',
    execute: (input) => {
      const reader = context.evmPaymentRecoveryReader ?? context.provider;
      return planWorkflowRecovery(input, {
        executionStore: context.executionStore,
        paymentPolicy: context.evmPaymentPolicy,
        getTransactionReceipt: reader.getTransactionReceipt?.bind(reader),
        getTransaction: reader.getTransaction?.bind(reader),
        getTransactionEvidence: reader.getTransactionEvidence?.bind(reader)
      });
    }
  });
}
