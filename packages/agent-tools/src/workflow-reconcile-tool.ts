import { reconcileWorkflowExecution, type WorkflowReconciliation } from '@zk-agent/agent-core';

import { createAgentTool } from './tool-helpers.js';
import type { AgentToolContext } from './types.js';

export function createWorkflowReconcileTool(context: AgentToolContext) {
  return createAgentTool<{ requestId: string; includeTransaction?: boolean }, WorkflowReconciliation>({
    name: 'workflowReconcileTool',
    description: 'Read-only receipt snapshot for the original protected request/hash (RPC read when a hash exists); includeTransaction optionally adds the RPC envelope, not internal AA calls. Works without a wallet/checkpoint; never unlocks, retries, verifies settlement or changes execution state.',
    execute: (input) => reconcileWorkflowExecution(input, {
      executionStore: context.executionStore,
      getTransactionReceipt: context.provider.getTransactionReceipt?.bind(context.provider),
      getTransaction: context.provider.getTransaction?.bind(context.provider)
    })
  });
}
