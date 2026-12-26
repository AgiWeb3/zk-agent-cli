import { createEvmPaymentWorkflow, type EvmPaymentWorkflowRunInput,
  type EvmPaymentWorkflowStartInput, type EvmPaymentWorkflowCheckInput } from '@zk-agent/provider-zksync-wallet';

import { createAgentTool } from './tool-helpers.js';
import type { AgentToolContext } from './types.js';

export function createWorkflowEvmStartTool(context: AgentToolContext) {
  return createAgentTool({ name: 'workflowEvmStartTool',
    description: 'Reserve a genuinely new OS EOA native/ERC20 v3 payment and return an unsigned preview. Explicit chain/sender/nonce/gas/fees only; no wallet reads, RPC, authorization or signing. Never use a new ID to retry an uncertain payment.',
    execute: (input: EvmPaymentWorkflowStartInput) => createEvmPaymentWorkflow({
      paymentPolicy: context.evmPaymentPolicy, executionStore: context.executionStore
    }).start(input) });
}

export function createWorkflowEvmRunTool(context: AgentToolContext) {
  return createAgentTool({ name: 'workflowEvmRunTool',
    description: 'Preview an original OS EOA v3 payment with explicit nonce/gas/fees. Broadcast requires host-injected signer, single-attempt transport and exact-payment authorization; JSON cannot grant authority. Durable hash before broadcast; never retries or verifies settlement.',
    execute: (input: EvmPaymentWorkflowRunInput) => createEvmPaymentWorkflow({
      paymentPolicy: context.evmPaymentPolicy, executionStore: context.executionStore, submission: context.evmPaymentSubmission
    }).run(input) });
}

export function createWorkflowEvmCheckTool(context: AgentToolContext) {
  return createAgentTool({ name: 'workflowEvmCheckTool',
    description: 'Explicit read-only pending preflight of an original unattempted OS EOA v3 payment. Requires host read transport and exact nonce/gas/fees; checks chain, EOA, nonce, native affordability and configured token code pin. No journal change, signing or approval; not token balance, gas estimation or settlement. Submission repeats checks.',
    execute: (input: EvmPaymentWorkflowCheckInput) => createEvmPaymentWorkflow({
      paymentPolicy: context.evmPaymentPolicy, executionStore: context.executionStore,
      readTransport: context.evmPaymentReadTransport
    }).check(input) });
}
