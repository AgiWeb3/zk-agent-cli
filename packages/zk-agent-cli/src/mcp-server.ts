import { OS_EVM_PAYMENT_CANDIDATE } from '@zk-agent/agent-core';
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio, type ServeStdioOptions } from '@modelcontextprotocol/server/stdio';
import {
  buildRecommendedOperatorSequence,
  createZkSyncAgentToolContext,
  listStandardAgentTools,
  runStandardAgentTool,
  type AgentToolContext,
  type StandardAgentToolListEntry,
  type StandardAgentToolName
} from '@zk-agent/agent-tools';
import { z } from 'zod';

import packageJson from '../package.json' with { type: 'json' };

export type McpToolProfile = 'read-only' | 'trusted';

// Host policy, never a tool argument. Add tools only after reviewing their full
// call graph: preview/status names do not guarantee freedom from local writes.
const readOnlyToolNames: ReadonlySet<StandardAgentToolName> = new Set([
  'getDefaultsTool', 'getWorkflowCheckpointTool', 'listWorkflowCheckpointsTool',
  'getAgentProfileTool', 'exportAgentProfileTool', 'workflowEvmCheckTool',
  'workflowRecoveryPlanTool', 'workflowReconcileTool'
]);

export interface CreateZkAgentMcpServerOptions {
  context?: AgentToolContext;
  /** Defaults to read-only. trusted permits legacy signing, writes and secret exports. */
  profile?: McpToolProfile;
}

export function parseMcpToolProfile(value: string): McpToolProfile {
  if (value === 'read-only' || value === 'trusted') return value;
  throw new Error('MCP profile must be either read-only or trusted.');
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

const nonEmptyStringSchema = z.string().trim().min(1);
const addressSchema = z.string().regex(/^0x[a-fA-F0-9]{40}$/);
const txHashSchema = z.string().regex(/^0x[a-fA-F0-9]{64}$/);
const hexStringSchema = z.string().regex(/^0x[0-9a-fA-F]*$/);
const approvalCodeSchema = z.string().regex(/^\d{6}$/);
const paymasterModeSchema = z.enum(['none', 'sponsored', 'approval-based']);
const accountKindSchema = z.enum(['eoa', 'smart-account', 'session-key']);
const workflowSwapProtocolSchema = z.enum([
  'uniswap-v3-exact-input-single',
  'syncswap-classic'
]);
const workflowIntentSchema = z.enum([
  'send-native',
  'send-token',
  'call-write',
  'swap',
  'bridge',
  'deposit',
  'withdraw'
]);
const workflowSessionPolicyPresetSchema = z.enum([
  'full-access',
  'transfer-only',
  'contract-only',
  'readonly',
  'intent'
]);
const sessionPolicyPresetSchema = z.enum([
  'full-access',
  'transfer-only',
  'contract-only',
  'readonly'
]);
const tokenRegistryRoleSchema = z.enum([
  'swap-token-a',
  'swap-token-b',
  'paymaster-fee-token'
]);
const tokenRegistrySourceSchema = z.enum(['local-deployments', 'token-directory']);
const smartAccountDeploymentTypeSchema = z.enum(['createAccount', 'create2Account']);

const evmPaymentFeesShape = {
  nonce: z.number().int().nonnegative(),
  gasLimit: z.string().regex(/^(0|[1-9][0-9]*)$/),
  maxFeePerGas: z.string().regex(/^(0|[1-9][0-9]*)$/),
  maxPriorityFeePerGas: z.string().regex(/^(0|[1-9][0-9]*)$/)
};
const evmPaymentGoalShape = { to: addressSchema, amount: nonEmptyStringSchema,
  paymaster: z.object({ mode: z.literal('none') }).strict().optional() };
const evmPaymentGoalSchema = z.discriminatedUnion('intent', [
  z.object({ ...evmPaymentGoalShape, intent: z.literal('send-native') }).strict(),
  z.object({ ...evmPaymentGoalShape, intent: z.literal('send-token'), tokenAddress: addressSchema,
    decimals: z.number().int().min(0).max(255), symbol: z.string().optional() }).strict()
]);

const sessionPoliciesSchema = z
  .object({
    expiresAt: nonEmptyStringSchema.optional(),
    transfers: z
      .array(
        z
          .object({
            to: addressSchema,
            token: addressSchema.optional()
          })
          .passthrough()
      )
      .optional(),
    contractCalls: z
      .array(
        z
          .object({
            address: addressSchema
          })
          .passthrough()
      )
      .optional()
  })
  .passthrough();

const sessionPayloadSchema = z
  .object({
    version: z.literal(1).optional(),
    provider: z.enum(['zksync-sso', 'manual']).optional(),
    chain: nonEmptyStringSchema.optional(),
    chainId: z.number().int().positive().optional(),
    walletAddress: addressSchema.optional(),
    permissions: sessionPoliciesSchema.optional()
  })
  .passthrough();

const encryptedPayloadSchema = z
  .object({
    wallet_pk_hex: hexStringSchema,
    nonce_hex: hexStringSchema,
    ciphertext_b64url: nonEmptyStringSchema,
    code_hash_hex: hexStringSchema
  })
  .passthrough();

const paymasterSelectionSchema = z
  .object({
    mode: paymasterModeSchema,
    address: addressSchema.nullable().optional(),
    token: addressSchema.optional()
  })
  .passthrough();

const workflowGoalSchema = z.discriminatedUnion('intent', [
  z
    .object({
      intent: z.literal('send-native'),
      to: addressSchema,
      amount: nonEmptyStringSchema,
      paymaster: paymasterSelectionSchema.optional()
    })
    .passthrough(),
  z
    .object({
      intent: z.literal('send-token'),
      to: addressSchema,
      amount: nonEmptyStringSchema,
      tokenAddress: addressSchema,
      decimals: z.number().int().nonnegative(),
      symbol: nonEmptyStringSchema.optional(),
      paymaster: paymasterSelectionSchema.optional()
    })
    .passthrough(),
  z
    .object({
      intent: z.literal('call-write'),
      to: addressSchema,
      data: hexStringSchema,
      value: nonEmptyStringSchema.optional(),
      paymaster: paymasterSelectionSchema.optional()
    })
    .passthrough(),
  z
    .object({
      intent: z.literal('swap'),
      protocol: workflowSwapProtocolSchema.optional(),
      routerAddress: addressSchema,
      factoryAddress: addressSchema.optional(),
      tokenInAddress: addressSchema,
      tokenOutAddress: addressSchema,
      amountIn: nonEmptyStringSchema,
      amountOutMin: nonEmptyStringSchema,
      tokenInDecimals: z.number().int().nonnegative(),
      tokenOutDecimals: z.number().int().nonnegative(),
      tokenInSymbol: nonEmptyStringSchema.optional(),
      tokenOutSymbol: nonEmptyStringSchema.optional(),
      recipient: addressSchema.optional(),
      feeTier: z.number().int().nonnegative(),
      sqrtPriceLimitX96: nonEmptyStringSchema.optional(),
      autoApprove: z.boolean().optional(),
      approveMax: z.boolean().optional(),
      paymaster: paymasterSelectionSchema.optional()
    })
    .passthrough(),
  z
    .object({
      intent: z.literal('bridge'),
      amount: nonEmptyStringSchema,
      toChain: nonEmptyStringSchema.optional(),
      fromChain: nonEmptyStringSchema.optional(),
      to: addressSchema.optional(),
      tokenAddress: addressSchema.optional(),
      symbol: nonEmptyStringSchema.optional(),
      decimals: z.number().int().nonnegative().optional(),
      bridgeAddress: addressSchema.optional()
    })
    .passthrough(),
  z
    .object({
      intent: z.literal('deposit'),
      amount: nonEmptyStringSchema,
      to: addressSchema.optional(),
      tokenAddress: addressSchema.optional(),
      symbol: nonEmptyStringSchema.optional(),
      decimals: z.number().int().nonnegative().optional(),
      bridgeAddress: addressSchema.optional()
    })
    .passthrough(),
  z
    .object({
      intent: z.literal('withdraw'),
      amount: nonEmptyStringSchema,
      to: addressSchema.optional(),
      tokenAddress: addressSchema.optional(),
      symbol: nonEmptyStringSchema.optional(),
      decimals: z.number().int().nonnegative().optional(),
      bridgeAddress: addressSchema.optional()
    })
    .passthrough()
]);

const workflowRunFundInputSchema = z
  .object({
    amount: nonEmptyStringSchema,
    tokenAddress: addressSchema.optional(),
    symbol: nonEmptyStringSchema.optional(),
    decimals: z.number().int().nonnegative().optional(),
    to: addressSchema.optional(),
    bridgeAddress: addressSchema.optional(),
    via: z.enum(['deposit', 'bridge']).optional()
  })
  .passthrough();

const workflowFundingStatusCheckSchema = z
  .object({
    kind: z.enum(['deposit', 'bridge']),
    txHash: txHashSchema
  })
  .passthrough();

const smartAccountArtifactSchema = z
  .object({
    contractName: nonEmptyStringSchema.optional(),
    abi: z.array(z.unknown()),
    bytecode: hexStringSchema,
    factoryDeps: z.array(hexStringSchema).optional()
  })
  .passthrough();

const workflowGoalExecutionInputSchema = z
  .object({
    walletName: nonEmptyStringSchema,
    intent: workflowIntentSchema,
    goal: workflowGoalSchema,
    fundingCheck: workflowFundingStatusCheckSchema.optional()
  })
  .passthrough()
  .superRefine((value, ctx) => {
    if (value.goal.intent !== value.intent) {
      ctx.addIssue({
        code: 'custom',
        message: 'goal.intent must match intent.',
        path: ['goal', 'intent']
      });
    }
  });

const workflowOrchestratorInputSchema = z
  .object({
    requestId: nonEmptyStringSchema.optional(),
    walletName: nonEmptyStringSchema.optional(),
    intent: workflowIntentSchema.optional(),
    goal: workflowGoalSchema.optional(),
    fund: workflowRunFundInputSchema.nullable().optional(),
    fundingCheck: workflowFundingStatusCheckSchema.nullable().optional(),
    broadcast: z.boolean().optional(),
    autoSync: z.boolean().optional(),
    createCheckpoint: z.boolean().optional(),
    executeWhenReady: z.boolean().optional(),
    ensureWalletSession: z.boolean().optional(),
    approvalConnectorUrl: nonEmptyStringSchema.optional(),
    approvalRelayUrl: nonEmptyStringSchema.optional(),
    approvalPolicyPreset: workflowSessionPolicyPresetSchema.optional(),
    approvalPolicies: sessionPoliciesSchema.optional(),
    approvalPayload: sessionPayloadSchema.optional(),
    approvalEncryptedPayload: encryptedPayloadSchema.optional(),
    approvalCode: approvalCodeSchema.optional(),
    approvalWaitForRelayApproval: z.boolean().optional(),
    approvalRelayWaitTimeoutMs: z.number().int().positive().optional(),
    approvalRelayWaitIntervalMs: z.number().int().positive().optional()
  })
  .passthrough()
  .superRefine((value, ctx) => {
    const hasRequestId = typeof value.requestId === 'string' && value.requestId.trim().length > 0;
    if (hasRequestId) {
      return;
    }

    if (!value.walletName) {
      ctx.addIssue({
        code: 'custom',
        message: 'walletName is required when requestId is not supplied.',
        path: ['walletName']
      });
    }

    if (!value.intent) {
      ctx.addIssue({
        code: 'custom',
        message: 'intent is required when requestId is not supplied.',
        path: ['intent']
      });
    }

    if (!value.goal) {
      ctx.addIssue({
        code: 'custom',
        message: 'goal is required when requestId is not supplied.',
        path: ['goal']
      });
      return;
    }

    if (value.intent && value.goal.intent !== value.intent) {
      ctx.addIssue({
        code: 'custom',
        message: 'goal.intent must match intent.',
        path: ['goal', 'intent']
      });
    }
  });

const resolveTokenInputSchema = z
  .object({
    walletName: nonEmptyStringSchema.optional(),
    chain: nonEmptyStringSchema.optional(),
    symbol: nonEmptyStringSchema.optional(),
    address: addressSchema.optional(),
    role: tokenRegistryRoleSchema.optional(),
    source: tokenRegistrySourceSchema.optional()
  })
  .passthrough()
  .superRefine((value, ctx) => {
    if (!value.walletName && !value.chain) {
      ctx.addIssue({
        code: 'custom',
        message: 'chain or walletName is required.',
        path: ['chain']
      });
    }

    if (!value.symbol && !value.address) {
      ctx.addIssue({
        code: 'custom',
        message: 'symbol or address is required.',
        path: ['symbol']
      });
    }

    if (value.symbol && value.address) {
      ctx.addIssue({
        code: 'custom',
        message: 'Pass symbol or address, not both.',
        path: ['address']
      });
    }
  });

const listTokensInputSchema = z
  .object({
    walletName: nonEmptyStringSchema.optional(),
    chain: nonEmptyStringSchema.optional(),
    symbol: nonEmptyStringSchema.optional(),
    role: tokenRegistryRoleSchema.optional(),
    source: tokenRegistrySourceSchema.optional(),
    owned: z.boolean().optional()
  })
  .passthrough()
  .superRefine((value, ctx) => {
    if (value.owned && !value.walletName) {
      ctx.addIssue({
        code: 'custom',
        message: 'walletName is required when owned=true.',
        path: ['walletName']
      });
    }
  });

const stringArraySchema = z.array(nonEmptyStringSchema);
const stringRecordSchema = z.record(z.string(), z.string());
const emptyObjectSchema = z.object({}).passthrough();

const workflowPlanInputSchema = z
  .object({
    walletName: nonEmptyStringSchema,
    intent: workflowIntentSchema,
    protocol: workflowSwapProtocolSchema.optional(),
    toChain: nonEmptyStringSchema.optional()
  })
  .passthrough();

const workflowRunToolInputSchema = workflowGoalExecutionInputSchema.and(
  z
    .object({
      broadcast: z.boolean().optional(),
      autoSync: z.boolean().optional(),
      fund: workflowRunFundInputSchema.optional()
    })
    .passthrough()
);

const workflowCheckpointStartInputSchema = workflowGoalExecutionInputSchema.and(
  z
    .object({
      requestId: nonEmptyStringSchema.optional(),
      fund: workflowRunFundInputSchema.optional(),
      broadcast: z.boolean().optional(),
      autoSync: z.boolean().optional()
    })
    .passthrough()
);

const workflowCheckpointUpdateInputSchema = z
  .object({
    requestId: nonEmptyStringSchema,
    fund: workflowRunFundInputSchema.nullable().optional(),
    fundingCheck: workflowFundingStatusCheckSchema.nullable().optional(),
    broadcast: z.boolean().optional(),
    autoSync: z.boolean().optional()
  })
  .passthrough()
  .superRefine((value, ctx) => {
    const hasOverride =
      Object.prototype.hasOwnProperty.call(value, 'fund') ||
      Object.prototype.hasOwnProperty.call(value, 'fundingCheck') ||
      typeof value.broadcast === 'boolean' ||
      typeof value.autoSync === 'boolean';

    if (!hasOverride) {
      ctx.addIssue({
        code: 'custom',
        message: 'At least one checkpoint override must be supplied.',
        path: ['requestId']
      });
    }
  });

const smartAccountDeploymentToolInputSchema = z
  .object({
    walletName: nonEmptyStringSchema,
    artifact: smartAccountArtifactSchema,
    deploymentType: smartAccountDeploymentTypeSchema,
    constructorArgs: z.array(z.unknown()).optional(),
    salt: nonEmptyStringSchema.optional()
  })
  .passthrough();

const setAgentProfileInputSchema = z
  .object({
    agentId: nonEmptyStringSchema.optional(),
    name: nonEmptyStringSchema.optional(),
    description: nonEmptyStringSchema.optional(),
    uri: nonEmptyStringSchema.optional(),
    walletName: nonEmptyStringSchema.optional(),
    clearWalletLink: z.boolean().optional(),
    tags: stringArraySchema.optional(),
    capabilities: stringArraySchema.optional(),
    metadata: stringRecordSchema.optional(),
    replaceTags: z.boolean().optional(),
    replaceCapabilities: z.boolean().optional(),
    replaceMetadata: z.boolean().optional()
  })
  .passthrough();

const explicitMcpInputSchemas: Partial<Record<StandardAgentToolName, z.ZodTypeAny>> = {
  createWalletTool: z
    .object({
      walletName: nonEmptyStringSchema,
      chain: nonEmptyStringSchema,
      connectorUrl: nonEmptyStringSchema,
      policies: sessionPoliciesSchema,
      accountKind: accountKindSchema.optional(),
      paymasterMode: paymasterModeSchema.optional()
    })
    .passthrough(),
  topLevelNextTool: z
    .object({
      walletName: nonEmptyStringSchema.optional(),
      requestId: nonEmptyStringSchema.optional(),
      paymasterMode: paymasterModeSchema.optional()
    })
    .passthrough(),
  createWalletRequestTool: z
    .object({
      walletName: nonEmptyStringSchema,
      chain: nonEmptyStringSchema,
      connectorUrl: nonEmptyStringSchema,
      policies: sessionPoliciesSchema,
      accountKind: accountKindSchema.optional(),
      paymasterMode: paymasterModeSchema.optional()
    })
    .passthrough(),
  approveWalletRequestTool: z
    .object({
      requestId: nonEmptyStringSchema,
      payload: sessionPayloadSchema.optional(),
      encryptedPayload: encryptedPayloadSchema.optional(),
      relayUrl: nonEmptyStringSchema.optional(),
      waitForRelayApproval: z.boolean().optional(),
      relayWaitTimeoutMs: z.number().int().positive().optional(),
      relayWaitIntervalMs: z.number().int().positive().optional(),
      code: approvalCodeSchema.optional()
    })
    .passthrough(),
  walletApprovalOrchestratorTool: z
    .object({
      mode: z.enum(['create', 'reapprove', 'approve']),
      walletName: nonEmptyStringSchema.optional(),
      chain: nonEmptyStringSchema.optional(),
      connectorUrl: nonEmptyStringSchema.optional(),
      relayUrl: nonEmptyStringSchema.optional(),
      waitForRelayApproval: z.boolean().optional(),
      relayWaitTimeoutMs: z.number().int().positive().optional(),
      relayWaitIntervalMs: z.number().int().positive().optional(),
      accountKind: accountKindSchema.optional(),
      paymasterMode: paymasterModeSchema.optional(),
      policyPreset: workflowSessionPolicyPresetSchema.optional(),
      policies: sessionPoliciesSchema.optional(),
      goal: workflowGoalSchema.optional(),
      requestId: nonEmptyStringSchema.optional(),
      payload: sessionPayloadSchema.optional(),
      encryptedPayload: encryptedPayloadSchema.optional(),
      code: approvalCodeSchema.optional()
    })
    .passthrough(),
  walletReapproveTool: z
    .object({
      walletName: nonEmptyStringSchema,
      connectorUrl: nonEmptyStringSchema.optional(),
      policyPreset: sessionPolicyPresetSchema.optional(),
      policies: sessionPoliciesSchema.optional()
    })
    .passthrough(),
  walletStatusTool: z
    .object({
      walletName: nonEmptyStringSchema
    })
    .passthrough(),
  walletNextTool: z
    .object({
      walletName: nonEmptyStringSchema
    })
    .passthrough(),
  workflowPlanTool: workflowPlanInputSchema,
  workflowPayTool: z
    .object({
      walletName: nonEmptyStringSchema.optional(),
      requestId: nonEmptyStringSchema.optional(),
      to: addressSchema,
      amount: nonEmptyStringSchema,
      paymaster: paymasterSelectionSchema.optional(),
      broadcast: z.boolean().optional(),
      autoSync: z.boolean().optional(),
      approvalConnectorUrl: nonEmptyStringSchema.optional(),
      approvalRelayUrl: nonEmptyStringSchema.optional(),
      approvalPolicyPreset: workflowSessionPolicyPresetSchema.optional(),
      approvalPolicies: sessionPoliciesSchema.optional(),
      approvalPayload: sessionPayloadSchema.optional(),
      approvalEncryptedPayload: encryptedPayloadSchema.optional(),
      approvalCode: approvalCodeSchema.optional(),
      approvalWaitForRelayApproval: z.boolean().optional(),
      approvalRelayWaitTimeoutMs: z.number().int().positive().optional(),
      approvalRelayWaitIntervalMs: z.number().int().positive().optional()
    })
    .passthrough(),
  workflowAutoTool: workflowOrchestratorInputSchema,
  workflowOrchestratorTool: workflowOrchestratorInputSchema,
  workflowStatusTool: workflowGoalExecutionInputSchema,
  workflowNextTool: workflowGoalExecutionInputSchema,
  workflowRunTool: workflowRunToolInputSchema,
  workflowSendNativeTool: z
    .object({
      walletName: nonEmptyStringSchema,
      to: addressSchema,
      amount: nonEmptyStringSchema,
      paymaster: paymasterSelectionSchema.optional(),
      broadcast: z.boolean().optional(),
      autoSync: z.boolean().optional(),
      fund: workflowRunFundInputSchema.optional()
    })
    .passthrough(),
  workflowSendTokenTool: z
    .object({
      walletName: nonEmptyStringSchema,
      to: addressSchema,
      tokenAddress: addressSchema,
      amount: nonEmptyStringSchema,
      decimals: z.number().int().nonnegative(),
      symbol: nonEmptyStringSchema.optional(),
      paymaster: paymasterSelectionSchema.optional(),
      broadcast: z.boolean().optional(),
      autoSync: z.boolean().optional(),
      fund: workflowRunFundInputSchema.optional()
    })
    .passthrough(),
  workflowCallWriteTool: z
    .object({
      walletName: nonEmptyStringSchema,
      to: addressSchema,
      data: hexStringSchema,
      value: nonEmptyStringSchema.optional(),
      paymaster: paymasterSelectionSchema.optional(),
      broadcast: z.boolean().optional(),
      autoSync: z.boolean().optional(),
      fund: workflowRunFundInputSchema.optional()
    })
    .passthrough(),
  workflowSwapTool: z
    .object({
      walletName: nonEmptyStringSchema,
      protocol: workflowSwapProtocolSchema.optional(),
      routerAddress: addressSchema,
      factoryAddress: addressSchema.optional(),
      tokenInAddress: addressSchema,
      tokenOutAddress: addressSchema,
      amountIn: nonEmptyStringSchema,
      amountOutMin: nonEmptyStringSchema,
      tokenInDecimals: z.number().int().nonnegative(),
      tokenOutDecimals: z.number().int().nonnegative(),
      tokenInSymbol: nonEmptyStringSchema.optional(),
      tokenOutSymbol: nonEmptyStringSchema.optional(),
      recipient: addressSchema.optional(),
      feeTier: z.number().int().nonnegative(),
      sqrtPriceLimitX96: nonEmptyStringSchema.optional(),
      autoApprove: z.boolean().optional(),
      approveMax: z.boolean().optional(),
      paymaster: paymasterSelectionSchema.optional(),
      broadcast: z.boolean().optional(),
      autoSync: z.boolean().optional(),
      fund: workflowRunFundInputSchema.optional()
    })
    .passthrough(),
  workflowBridgeTool: z
    .object({
      walletName: nonEmptyStringSchema,
      amount: nonEmptyStringSchema,
      toChain: nonEmptyStringSchema.optional(),
      fromChain: nonEmptyStringSchema.optional(),
      to: addressSchema.optional(),
      tokenAddress: addressSchema.optional(),
      symbol: nonEmptyStringSchema.optional(),
      decimals: z.number().int().nonnegative().optional(),
      bridgeAddress: addressSchema.optional(),
      broadcast: z.boolean().optional(),
      autoSync: z.boolean().optional(),
      fund: workflowRunFundInputSchema.optional()
    })
    .passthrough(),
  workflowDepositTool: z
    .object({
      walletName: nonEmptyStringSchema,
      amount: nonEmptyStringSchema,
      to: addressSchema.optional(),
      tokenAddress: addressSchema.optional(),
      symbol: nonEmptyStringSchema.optional(),
      decimals: z.number().int().nonnegative().optional(),
      bridgeAddress: addressSchema.optional(),
      broadcast: z.boolean().optional(),
      autoSync: z.boolean().optional(),
      fund: workflowRunFundInputSchema.optional()
    })
    .passthrough(),
  workflowWithdrawTool: z
    .object({
      walletName: nonEmptyStringSchema,
      amount: nonEmptyStringSchema,
      to: addressSchema.optional(),
      tokenAddress: addressSchema.optional(),
      symbol: nonEmptyStringSchema.optional(),
      decimals: z.number().int().nonnegative().optional(),
      bridgeAddress: addressSchema.optional(),
      broadcast: z.boolean().optional(),
      autoSync: z.boolean().optional(),
      fund: workflowRunFundInputSchema.optional()
    })
    .passthrough(),
  startWorkflowCheckpointTool: workflowCheckpointStartInputSchema,
  listWorkflowCheckpointsTool: z
    .object({
      walletName: nonEmptyStringSchema.optional(),
      intent: workflowIntentSchema.optional()
    })
    .passthrough(),
  getWorkflowCheckpointTool: z
    .object({
      requestId: nonEmptyStringSchema
    })
    .passthrough(),
  workflowEvmStartTool: z.object({ ...evmPaymentFeesShape,
    requestId: nonEmptyStringSchema, walletName: nonEmptyStringSchema,
    from: addressSchema, chainId: z.literal(OS_EVM_PAYMENT_CANDIDATE.chainId), goal: evmPaymentGoalSchema }).strict(),
  workflowEvmCheckTool: z.object({ ...evmPaymentFeesShape, requestId: nonEmptyStringSchema }).strict(),
  workflowEvmRunTool: z.object({ ...evmPaymentFeesShape,
    requestId: nonEmptyStringSchema, broadcast: z.boolean().optional() }).strict(),
  workflowRecoveryPlanTool: z
    .object({ requestId: nonEmptyStringSchema, queryReceipt: z.boolean().optional(), includeTransaction: z.boolean().optional(),
      includePaymentEvidence: z.boolean().optional() })
    .strict(),
  workflowReconcileTool: z
    .object({ requestId: nonEmptyStringSchema, includeTransaction: z.boolean().optional() })
    .strict(),
  updateWorkflowCheckpointTool: workflowCheckpointUpdateInputSchema,
  deleteWorkflowCheckpointTool: z
    .object({
      requestId: nonEmptyStringSchema
    })
    .passthrough(),
  workflowStatusByCheckpointTool: z
    .object({
      requestId: nonEmptyStringSchema
    })
    .passthrough(),
  workflowNextByCheckpointTool: z
    .object({
      requestId: nonEmptyStringSchema
    })
    .passthrough(),
  workflowRunByCheckpointTool: z
    .object({
      requestId: nonEmptyStringSchema,
      broadcast: z.boolean().optional()
    })
    .passthrough(),
  walletSyncTool: z
    .object({
      walletName: nonEmptyStringSchema,
      profileId: nonEmptyStringSchema.optional()
    })
    .passthrough(),
  walletExportTool: z
    .object({
      walletName: nonEmptyStringSchema,
      includeSensitiveData: z.boolean().optional()
    })
    .passthrough(),
  walletRestoreTool: z
    .object({
      exportRecord: z.unknown(),
      walletName: nonEmptyStringSchema.optional(),
      profileId: nonEmptyStringSchema.optional(),
      sync: z.boolean().optional(),
      overwrite: z.boolean().optional()
    })
    .passthrough(),
  exportAgentProfileTool: emptyObjectSchema,
  getAgentProfileTool: z
    .object({
      walletName: nonEmptyStringSchema.optional()
    })
    .passthrough(),
  importAgentProfileTool: z
    .object({
      exportRecord: z.unknown(),
      walletName: nonEmptyStringSchema.optional(),
      clearWalletLink: z.boolean().optional(),
      overwrite: z.boolean().optional()
    })
    .passthrough(),
  getAssetsTool: z
    .object({
      walletName: nonEmptyStringSchema,
      chain: nonEmptyStringSchema.optional()
    })
    .passthrough(),
  getBalancesTool: z
    .object({
      walletName: nonEmptyStringSchema,
      chain: nonEmptyStringSchema.optional(),
      chains: z.array(nonEmptyStringSchema).optional(),
      ownedTokens: z.boolean().optional()
    })
    .passthrough(),
  getDefaultsTool: emptyObjectSchema,
  getFundingInfoTool: z
    .object({
      walletName: nonEmptyStringSchema,
      amount: nonEmptyStringSchema.optional(),
      tokenAddress: addressSchema.optional(),
      symbol: nonEmptyStringSchema.optional(),
      decimals: z.number().int().nonnegative().optional()
    })
    .passthrough(),
  listTokensTool: listTokensInputSchema,
  resolveTokenTool: resolveTokenInputSchema,
  workflowFundTool: z
    .object({
      walletName: nonEmptyStringSchema,
      amount: nonEmptyStringSchema.optional(),
      tokenAddress: addressSchema.optional(),
      symbol: nonEmptyStringSchema.optional(),
      decimals: z.number().int().nonnegative().optional(),
      to: addressSchema.optional(),
      bridgeAddress: addressSchema.optional(),
      via: z.enum(['deposit', 'bridge']).optional(),
      execute: z.boolean().optional(),
      broadcast: z.boolean().optional()
    })
    .passthrough()
    .superRefine((value, ctx) => {
      if (value.broadcast && !value.execute) {
        ctx.addIssue({
          code: 'custom',
          message: 'broadcast=true requires execute=true.',
          path: ['broadcast']
        });
      }
    }),
  callContractTool: z
    .object({
      chain: nonEmptyStringSchema,
      to: addressSchema,
      data: hexStringSchema,
      from: addressSchema.optional(),
      value: nonEmptyStringSchema.optional()
    })
    .passthrough(),
  swapPreviewTool: z
    .object({
      walletName: nonEmptyStringSchema,
      protocol: workflowSwapProtocolSchema.optional(),
      routerAddress: addressSchema,
      factoryAddress: addressSchema.optional(),
      tokenInAddress: addressSchema,
      tokenOutAddress: addressSchema,
      amountIn: nonEmptyStringSchema,
      amountOutMin: nonEmptyStringSchema,
      tokenInDecimals: z.number().int().nonnegative(),
      tokenOutDecimals: z.number().int().nonnegative(),
      tokenInSymbol: nonEmptyStringSchema.optional(),
      tokenOutSymbol: nonEmptyStringSchema.optional(),
      recipient: addressSchema.optional(),
      feeTier: z.number().int().nonnegative(),
      sqrtPriceLimitX96: nonEmptyStringSchema.optional(),
      autoApprove: z.boolean().optional(),
      approveMax: z.boolean().optional(),
      broadcast: z.boolean().optional(),
      paymaster: paymasterSelectionSchema.optional()
    })
    .passthrough(),
  bridgePreviewTool: z
    .object({
      walletName: nonEmptyStringSchema,
      amount: nonEmptyStringSchema,
      fromChain: nonEmptyStringSchema.optional(),
      toChain: nonEmptyStringSchema,
      to: addressSchema.optional(),
      tokenAddress: addressSchema.optional(),
      symbol: nonEmptyStringSchema.optional(),
      decimals: z.number().int().nonnegative().optional(),
      bridgeAddress: addressSchema.optional(),
      broadcast: z.boolean().optional()
    })
    .passthrough(),
  bridgeStatusTool: z
    .object({
      walletName: nonEmptyStringSchema,
      txHash: txHashSchema,
      fromChain: nonEmptyStringSchema.optional(),
      toChain: nonEmptyStringSchema
    })
    .passthrough(),
  depositPreviewTool: z
    .object({
      walletName: nonEmptyStringSchema,
      amount: nonEmptyStringSchema,
      to: addressSchema.optional(),
      tokenAddress: addressSchema.optional(),
      symbol: nonEmptyStringSchema.optional(),
      decimals: z.number().int().nonnegative().optional(),
      bridgeAddress: addressSchema.optional(),
      broadcast: z.boolean().optional()
    })
    .passthrough(),
  depositStatusTool: z
    .object({
      walletName: nonEmptyStringSchema,
      txHash: txHashSchema,
      chain: nonEmptyStringSchema.optional(),
      wait: z.boolean().optional(),
      pollIntervalMs: z.number().int().positive().optional(),
      timeoutMs: z.number().int().positive().optional()
    })
    .passthrough(),
  sendNativeTool: z
    .object({
      walletName: nonEmptyStringSchema,
      to: addressSchema,
      amount: nonEmptyStringSchema,
      broadcast: z.boolean(),
      paymaster: paymasterSelectionSchema.optional()
    })
    .passthrough(),
  sendTokenTool: z
    .object({
      walletName: nonEmptyStringSchema,
      to: addressSchema,
      tokenAddress: addressSchema,
      amount: nonEmptyStringSchema,
      decimals: z.number().int().nonnegative(),
      symbol: nonEmptyStringSchema.optional(),
      broadcast: z.boolean(),
      paymaster: paymasterSelectionSchema.optional()
    })
    .passthrough(),
  setAgentProfileTool: setAgentProfileInputSchema,
  withdrawPreviewTool: z
    .object({
      walletName: nonEmptyStringSchema,
      amount: nonEmptyStringSchema,
      to: addressSchema.optional(),
      tokenAddress: addressSchema.optional(),
      symbol: nonEmptyStringSchema.optional(),
      decimals: z.number().int().nonnegative().optional(),
      bridgeAddress: addressSchema.optional(),
      broadcast: z.boolean().optional()
    })
    .passthrough(),
  withdrawFinalizePreviewTool: z
    .object({
      walletName: nonEmptyStringSchema,
      txHash: txHashSchema,
      chain: nonEmptyStringSchema.optional(),
      index: z.number().int().nonnegative().optional(),
      broadcast: z.boolean().optional()
    })
    .passthrough(),
  withdrawStatusTool: z
    .object({
      walletName: nonEmptyStringSchema,
      txHash: txHashSchema,
      chain: nonEmptyStringSchema.optional()
    })
    .passthrough(),
  writeContractTool: z
    .object({
      walletName: nonEmptyStringSchema,
      to: addressSchema,
      data: hexStringSchema,
      value: nonEmptyStringSchema.optional(),
      broadcast: z.boolean(),
      paymaster: paymasterSelectionSchema.optional()
    })
    .passthrough(),
  planSmartAccountDeploymentTool: smartAccountDeploymentToolInputSchema,
  deploySmartAccountTool: smartAccountDeploymentToolInputSchema
};

function resolveExplicitMcpInputSchema(
  toolName?: StandardAgentToolName
): z.ZodTypeAny | undefined {
  if (!toolName) {
    return undefined;
  }

  return explicitMcpInputSchemas[toolName];
}

export function listExplicitMcpInputSchemaToolNames(): StandardAgentToolName[] {
  return Object.keys(explicitMcpInputSchemas).sort() as StandardAgentToolName[];
}

function inferSchemaFromExample(value: unknown): z.ZodTypeAny {
  if (value === null) {
    return z.null();
  }

  if (typeof value === 'string') {
    return z.string();
  }

  if (typeof value === 'number') {
    return z.number();
  }

  if (typeof value === 'boolean') {
    return z.boolean();
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return z.array(z.unknown());
    }

    return z.array(inferSchemaFromExample(value[0]));
  }

  if (isPlainObject(value)) {
    const shape = Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, inferSchemaFromExample(child).optional()])
    );

    return z.object(shape).partial().passthrough();
  }

  return z.unknown();
}

export function buildMcpInputSchema(
  exampleInput?: Record<string, unknown>,
  toolName?: StandardAgentToolName
): z.ZodTypeAny {
  const explicitSchema = resolveExplicitMcpInputSchema(toolName);
  if (explicitSchema) {
    return explicitSchema;
  }

  if (!exampleInput || Object.keys(exampleInput).length === 0) {
    return z.object({}).passthrough();
  }

  const inferred = inferSchemaFromExample(exampleInput);
  if (inferred instanceof z.ZodObject) {
    return inferred.passthrough();
  }

  return z.object({}).passthrough();
}

export function buildMcpToolDescription(entry: StandardAgentToolListEntry): string {
  const parts = [entry.description];

  if (entry.cliCommand) {
    parts.push(`CLI equivalent: ${entry.cliCommand}.`);
  }

  if (['workflowEvmStartTool', 'workflowEvmCheckTool', 'workflowEvmRunTool', 'workflowRecoveryPlanTool'].includes(entry.name)) {
    parts.push('Local CLI --config is not an MCP argument. Host policy/readers/signing dependencies stay outside Agent JSON; MCP does not unlock operator Keystores.');
  }

  if (entry.operatorPathStage) {
    parts.push(`Operator path stage: ${entry.operatorPathStage}.`);
  }

  if (entry.aliasOf) {
    parts.push(`Compatibility alias of: ${entry.aliasOf}.`);
  }

  return parts.join(' ');
}

// Hints describe effects, not authorization. Unknown/legacy paths stay conservative:
// checkpoint-backed status/next and preview-named tools may persist state.
export function buildMcpToolAnnotations(toolName: StandardAgentToolName) {
  const localRead = ['getDefaultsTool', 'getWorkflowCheckpointTool',
    'listWorkflowCheckpointsTool', 'getAgentProfileTool', 'exportAgentProfileTool'].includes(toolName);
  const readOnly = localRead || ['workflowEvmCheckTool', 'workflowRecoveryPlanTool',
    'workflowReconcileTool'].includes(toolName);
  return {
    readOnlyHint: readOnly,
    destructiveHint: !readOnly,
    idempotentHint: readOnly,
    openWorldHint: !localRead && toolName !== 'workflowEvmStartTool'
  };
}

function buildMcpToolContent(payload: unknown): Array<{ type: 'text'; text: string }> {
  return [
    {
      type: 'text',
      text: JSON.stringify(payload, null, 2)
    }
  ];
}

export function createZkAgentMcpServer(
  options: CreateZkAgentMcpServerOptions = {}
): McpServer {
  const profile = parseMcpToolProfile(options.profile === undefined ? 'read-only' : options.profile);
  const context = options.context ?? createZkSyncAgentToolContext();
  // Register only authorized tools. The SDK rejects tools/call for unregistered
  // names too; hiding entries from tools/list alone would not enforce policy.
  const toolEntries = listStandardAgentTools(context).filter(
    entry => profile === 'trusted' || readOnlyToolNames.has(entry.name)
  );
  const availableNames = new Set(toolEntries.map(entry => entry.name));
  const recommendedSequence = buildRecommendedOperatorSequence(toolEntries)
    .filter(stage => availableNames.has(stage.primaryToolName));

  const server = new McpServer(
    {
      name: 'zk-agent-cli',
      version: packageJson.version
    },
    {
      capabilities: {
        tools: {}
      }
    }
  );

  for (const entry of toolEntries) {
    server.registerTool(
      entry.name,
      {
        title: entry.name,
        description: buildMcpToolDescription(entry),
        inputSchema: buildMcpInputSchema(entry.exampleInput, entry.name),
        annotations: buildMcpToolAnnotations(entry.name)
      },
      async (input) => {
        const result = await runStandardAgentTool(context, entry.name, input);
        const responsePayload: Record<string, unknown> = {
          ok: result.ok,
          toolName: entry.name,
          result
        };

        return {
          content: buildMcpToolContent(responsePayload),
          structuredContent: responsePayload,
          ...(result.ok ? {} : { isError: true })
        };
      }
    );
  }

  server.registerTool(
    'zkAgentRecommendedSequence',
    {
      title: 'zkAgentRecommendedSequence',
      description:
        'Return available legacy Era operator stages for this host profile; may be empty in read-only mode. Not OS/B2B guidance.',
      inputSchema: z.object({}).strict(),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async () => {
      const responsePayload: Record<string, unknown> = {
        ok: true,
        toolName: 'zkAgentRecommendedSequence',
        recommendedSequence
      };

      return {
        content: buildMcpToolContent(responsePayload),
        structuredContent: responsePayload
      };
    }
  );

  return server;
}

export function serveZkAgentMcpServer(
  options: Pick<ServeStdioOptions, 'legacy' | 'onerror'> & CreateZkAgentMcpServerOptions = {}
): void {
  serveStdio(() => createZkAgentMcpServer({ context: options.context, profile: options.profile }), {
    legacy: options.legacy,
    onerror: options.onerror
  });
}
