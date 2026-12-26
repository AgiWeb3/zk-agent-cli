import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createInterface } from 'node:readline/promises';

import { Command } from 'commander';
import {
  decodeSedLiteValidationHookRead,
  decodeSedLiteValidationHooksRead,
  decodeSedLiteModuleRead,
  decodeSedLiteNativeSpendCapRead,
  decodeSedLiteOwnerRead,
  decodeSedLiteValidatorRead,
  decodeTargetSelectorAllowlistHookSelectorRead,
  decodeTargetSelectorAllowlistHookStateRead,
  decodeTargetSelectorAllowlistHookTargetRead,
  decodeTargetAllowlistHookStateRead,
  decodeTargetAllowlistHookTargetRead,
  decodeNativePerTxLimitHookRead,
  decodeDailySpendLimitRead,
  encodeSedLiteAddValidationHook,
  encodeSedLiteAddModule,
  encodeSedLiteChangeOwner,
  encodeSedLiteModuleRead,
  encodeSedLiteNativeSpendCapRead,
  encodeSedLiteOwnerRead,
  encodeSedLiteRemoveValidationHook,
  encodeSedLiteRemoveNativeSpendCap,
  encodeSedLiteRemoveModule,
  encodeSedLiteSetNativeSpendCap,
  encodeSedLiteSetValidator,
  encodeSedLiteValidationHookRead,
  encodeSedLiteValidationHooksRead,
  encodeSedLiteValidatorRead,
  encodeTargetSelectorAllowlistHookAddSelector,
  encodeTargetSelectorAllowlistHookAddTarget,
  encodeTargetSelectorAllowlistHookInit,
  encodeTargetSelectorAllowlistHookRemoveSelector,
  encodeTargetSelectorAllowlistHookRemoveTarget,
  encodeTargetSelectorAllowlistHookSelectorRead,
  encodeTargetSelectorAllowlistHookStateRead,
  encodeTargetSelectorAllowlistHookTargetRead,
  encodeTargetAllowlistHookAdd,
  encodeTargetAllowlistHookInit,
  encodeTargetAllowlistHookRemove,
  encodeTargetAllowlistHookStateRead,
  encodeTargetAllowlistHookTargetRead,
  encodeDailySpendLimitRead,
  encodeDailySpendLimitRemove,
  encodeDailySpendLimitSet,
  encodeNativePerTxLimitHookRead,
  encodeNativePerTxLimitHookRemove,
  encodeNativePerTxLimitHookSet,
  listBuiltinSmartAccountProfiles,
  requireBuiltinSmartAccountProfile,
  resolveDailySpendLimitTokenAddress,
  type BuiltinSmartAccountProfileId,
  type BuiltinSmartAccountProfile,
  type SedLiteTargetSelectorAllowlistRule
} from '@zk-agent/account-profiles';

import {
  AgentError,
  DEFAULT_TESTNET_CHAIN,
  buildLocalExecutionAuthority,
  parseSessionPolicyPreset,
  migrateWalletSessionRecord,
  resolveSessionPolicyPresetOptions,
  resolveLocalExecutionPrivateKey,
  type PaymasterSelectionInput,
  deleteWalletRequest,
  deleteWalletSession,
  listWalletRequestIds,
  listWalletNames,
  renameWalletSession,
  loadProjectConfig,
  loadWalletRequest,
  loadWalletSession,
  resolveChain,
  saveWalletRequest,
  saveWalletSession,
  type SmartAccountArtifactInput,
  type SmartAccountDeploymentPlan,
  type SmartAccountDeploymentResult,
  type TransactionExecutionResult,
  type WalletExportRecord,
  type WalletInspectionResult,
  type WalletRequestRecord,
  type WalletSessionRecord
} from '@zk-agent/agent-core';
import { renamePaymentRequestWalletReferences } from '@zk-agent/agent-pay';
import {
  buildApprovedSessionPayload,
  decryptSession,
  type AccountKind,
  type CallPolicy,
  type EncryptedPayload,
  type Limit,
  type RelayCreateResponse,
  type RelayCreateRequest,
  type RelayStatusResponse,
  type SessionPayload,
  type SessionPolicies,
  type TransferPolicy,
  type PaymasterMode,
  hexToBytes
} from '@zk-agent/agent-session-protocol';
import { ethers } from 'ethers';
import { ZkSyncWalletProvider } from '@zk-agent/provider-zksync-wallet';
import { Wallet as ZkSyncWallet } from 'zksync-ethers';

import {
  formatErrorPayload,
  humanLine,
  parseJsonInput,
  printResult,
  shouldJsonOutput
} from '../lib/io.js';
import { buildWalletSubcommandPreviewNextCommand } from '../lib/preview-next-command.js';
import {
  buildRelayInspectRecommendedCommand,
  buildTopLevelNextRecommendedCommand,
  buildWalletRequestApproveRecommendedCommand,
  buildWalletRequestAwaitLocalRecommendedCommand,
  buildWalletCreateRecommendedCommand,
  buildWalletCreateRemoteRecommendedCommand,
  buildWalletListRecommendedCommand,
  buildWalletNextRecommendedCommand,
  buildWalletRequestRelayApproveRecommendedCommand,
  buildWalletRequestRelayPublishRecommendedCommand,
  buildWalletRequestRelayStatusRecommendedCommand,
  buildWalletRequestShowRecommendedCommand,
  buildWalletRestoreRecommendedCommand,
  buildWalletSignerAttachRecommendedCommand,
  buildWalletSignerRemoveRecommendedCommand,
  buildWalletSignerShowRecommendedCommand,
  buildWalletStatusRecommendedCommand,
  buildWalletReapproveRecommendedCommand,
  buildWalletReapproveRemoteRecommendedCommand
} from '../lib/recommended-commands.js';
import {
  fetchRelayApproval,
  fetchRelayStatus,
  publishRelayRequest,
  relayShareUrl,
  relayStatusUrl,
  waitForRelayApprovalReady
} from '../lib/relay.js';
import {
  buildWalletNextRecommendedCommands,
  buildWalletNextSummary,
  buildWalletTokenDiscoverySummary,
  resolveEffectivePaymasterSelection,
  walletNextLines
} from '../lib/wallet-next.js';
import {
  buildSuiteHandoffSummary,
  suiteHandoffLines
} from '../lib/suite-handoff.js';

const provider = new ZkSyncWalletProvider();
const NATIVE_TOKEN_DECIMALS = 18;
const LOCAL_APPROVAL_BODY_LIMIT_BYTES = 512 * 1024;
const LIVE_RPC_ENV_BY_CHAIN_KEY: Partial<Record<string, string>> = {
  'zksync-era': 'ZKSYNC_ERA_RPC_URL',
  'zksync-era-testnet': 'ZKSYNC_ERA_TESTNET_RPC_URL',
  'zksync-sepolia': 'ZKSYNC_SEPOLIA_RPC_URL'
};

interface WalletCommandDeps {
  provider: Pick<
    ZkSyncWalletProvider,
    'inspectWallet' | 'getBalances' | 'getFundingInfo' | 'call'
  >;
}

const WALLET_HELP_COMMAND_ORDER = [
  'create',
  'reapprove',
  'status',
  'next',
  'sync',
  'export',
  'restore',
  'import',
  'list',
  'address',
  'rename',
  'remove',
  'request',
  'signer',
  'paymaster',
  'smart-account'
] as const;

const WALLET_REQUEST_HELP_COMMAND_ORDER = [
  'list',
  'show',
  'await-local',
  'approve',
  'relay-publish',
  'relay-status',
  'approve-local'
] as const;

const WALLET_SMART_ACCOUNT_HELP_COMMAND_ORDER = [
  'profiles',
  'predict',
  'deploy',
  'sed-lite',
  'daily-spend-limit'
] as const;

const WALLET_SIGNER_HELP_COMMAND_ORDER = [
  'show',
  'attach',
  'remove'
] as const;

function applyCommandOrder(command: Command, orderedNames: readonly string[]): void {
  const order = new Map<string, number>(orderedNames.map((name, index) => [name, index]));
  const sortedCommands = [...command.commands].sort((left: Command, right: Command) => {
    const leftOrder = order.get(left.name()) ?? Number.MAX_SAFE_INTEGER;
    const rightOrder = order.get(right.name()) ?? Number.MAX_SAFE_INTEGER;
    if (leftOrder !== rightOrder) {
      return leftOrder - rightOrder;
    }

    return left.name().localeCompare(right.name());
  });
  ((command as unknown) as { commands: Command[] }).commands = sortedCommands;
}

export function sanitizeSessionPayload(payload?: SessionPayload): Record<string, unknown> | undefined {
  if (!payload) return undefined;
  const { sessionPrivateKey: _sessionPrivateKey, ...rest } = payload;
  return rest;
}

function stripSensitiveWalletRecord(wallet: WalletSessionRecord): WalletSessionRecord {
  return {
    ...wallet,
    localExecutionAuthority: wallet.localExecutionAuthority
      ? {
          ...wallet.localExecutionAuthority,
          privateKey: undefined
        }
      : wallet.localExecutionAuthority,
    sessionPayload: wallet.sessionPayload
      ? {
          ...wallet.sessionPayload,
          sessionPrivateKey: undefined
        }
      : wallet.sessionPayload
  };
}

export function sanitizeWalletRecord(wallet: WalletSessionRecord): Record<string, unknown> {
  const { walletId: _walletId, ...rest } = stripSensitiveWalletRecord(wallet);
  return {
    ...rest,
    sessionPayload: sanitizeSessionPayload(wallet.sessionPayload)
  };
}

function relayOutputAliases(relay: RelayCreateResponse | RelayStatusResponse | undefined) {
  const shareUrl = relay && 'share_url' in relay ? relay.share_url : undefined;
  const statusUrl = relay && 'status_url' in relay ? relay.status_url : undefined;
  const approvalUrl = relay?.approval_url;
  const shareLinkBaseUrl = shareUrl
    ? shareUrl.replace(/\/[^/]+$/, '')
    : approvalUrl
      ? approvalUrl.replace(/\/[^/]+$/, '')
      : undefined;
  const statusApiBaseUrl = statusUrl
    ? statusUrl.replace(/\/[^/]+$/, '')
    : approvalUrl && relay?.request_id
      ? `${approvalUrl.replace(/\/r\/[^/]+$/, '')}/api/requests`
      : undefined;
  return {
    relayRequestId: relay?.request_id,
    relayShareUrl: shareUrl,
    relayStatusUrl: statusUrl,
    relayApprovalUrl: approvalUrl,
    relayShareLinkBaseUrl: shareLinkBaseUrl,
    relayStatusApiBaseUrl: statusApiBaseUrl
  };
}

type RelayRecoveryMode =
  | 'status-poll'
  | 'approve'
  | 'reissue-remote-approval'
  | 'inspect-relay';

function determineRelayRecoveryMode(options: {
  nextAction: string;
  recommendedCommands: Record<string, string>;
}): RelayRecoveryMode {
  if (
    options.recommendedCommands.reissueRemoteApproval &&
    options.nextAction === options.recommendedCommands.reissueRemoteApproval
  ) {
    return 'reissue-remote-approval';
  }

  if (
    options.recommendedCommands.relayInspect &&
    options.nextAction === options.recommendedCommands.relayInspect
  ) {
    return 'inspect-relay';
  }

  if (
    options.recommendedCommands.approve &&
    options.nextAction === options.recommendedCommands.approve
  ) {
    return 'approve';
  }

  return 'status-poll';
}

function buildRelayRecoverySummary(options: {
  requestId: string;
  walletName?: string;
  relayUrl: string;
  relayStatus?: string | null;
  approvalReady?: boolean | null;
  nextAction: string;
  recommendedCommands: Record<string, string>;
  relay?: RelayCreateResponse | RelayStatusResponse;
}) {
  const aliases = relayOutputAliases(options.relay);

  return {
    requestId: options.requestId,
    walletName: options.walletName || null,
    relayUrl: options.relayUrl,
    relayStatus: options.relayStatus ?? options.relay?.status ?? null,
    approvalReady:
      typeof options.approvalReady === 'boolean'
        ? options.approvalReady
        : options.relay && 'approval_ready' in options.relay
          ? options.relay.approval_ready
          : null,
    nextAction: options.nextAction,
    shareLinkBaseUrl: aliases.relayShareLinkBaseUrl || null,
    statusApiBaseUrl: aliases.relayStatusApiBaseUrl || null,
    recoveryMode: determineRelayRecoveryMode({
      nextAction: options.nextAction,
      recommendedCommands: options.recommendedCommands
    }),
    includesStatusPoll: Boolean(options.recommendedCommands.status),
    includesApprove: Boolean(options.recommendedCommands.approve),
    includesRelayInspect: Boolean(options.recommendedCommands.relayInspect),
    includesRemoteReissue: Boolean(options.recommendedCommands.reissueRemoteApproval)
  };
}

export function sanitizeWalletRequestRecord(request: WalletRequestRecord): Record<string, unknown> {
  const { sessionSecretKey: _sessionSecretKey, ...rest } = request;
  return rest;
}

function exportWalletRecord(
  wallet: WalletSessionRecord,
  includeSensitiveData: boolean
): WalletExportRecord {
  return {
    format: 'zk-agent-wallet-export',
    version: 1,
    exportedAt: new Date().toISOString(),
    sensitiveDataIncluded: includeSensitiveData,
    wallet: includeSensitiveData ? { ...wallet } : stripSensitiveWalletRecord(wallet)
  };
}

function displayAccountKind(wallet: WalletSessionRecord): string {
  return wallet.accountKind || wallet.sessionPayload?.account?.kind || 'smart-account';
}

function displayPaymasterMode(wallet: WalletSessionRecord): string {
  return wallet.paymasterMode || wallet.sessionPayload?.paymaster?.mode || 'none';
}

function displayOwnerAddress(wallet: WalletSessionRecord): string | undefined {
  return wallet.ownerAddress || wallet.sessionPayload?.account?.ownerAddress;
}

function formatWalletSummary(wallet: WalletSessionRecord): string {
  const ownerAddress = displayOwnerAddress(wallet);
  const ownerSuffix =
    ownerAddress && ownerAddress.toLowerCase() !== wallet.walletAddress.toLowerCase()
      ? `  owner=${ownerAddress}`
      : '';
  return `${wallet.walletName}  ${wallet.walletAddress}  ${displayAccountKind(wallet)}  ${wallet.chain} (${wallet.chainId})${ownerSuffix}`;
}

function deriveAddressFromPrivateKey(value?: string): string | undefined {
  if (!value) return undefined;
  return new ZkSyncWallet(value).address;
}

function stripHexPrefix(value: string): string {
  return value.startsWith('0x') ? value.slice(2) : value;
}

function isAddress(value: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(value);
}

function parsePaymasterMode(value: string): PaymasterMode {
  if (value === 'none' || value === 'sponsored' || value === 'approval-based') {
    return value;
  }
  throw new Error(`Unsupported paymaster mode: ${value}`);
}

function withPaymasterOptions(command: Command): Command {
  return command
    .option('--paymaster-mode <mode>', 'none, sponsored, or approval-based')
    .option('--paymaster-address <address>', 'Explicit paymaster contract address override')
    .option('--paymaster-token <address>', 'ERC-20 token address for approval-based paymaster mode');
}

function resolvePaymasterInput(options: {
  paymasterMode?: string;
  paymasterAddress?: string;
  paymasterToken?: string;
}): PaymasterSelectionInput | undefined {
  if (!options.paymasterMode && !options.paymasterAddress && !options.paymasterToken) {
    return undefined;
  }

  return {
    mode: options.paymasterMode as PaymasterSelectionInput['mode'],
    address: options.paymasterAddress,
    token: options.paymasterToken
  };
}

function requireSmartAccountWallet(wallet: WalletSessionRecord): WalletSessionRecord {
  if (displayAccountKind(wallet) !== 'smart-account') {
    throw new Error(`Wallet ${wallet.walletName} is not a smart-account record.`);
  }

  return wallet;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function cloneWalletSessionRecord(wallet: WalletSessionRecord): WalletSessionRecord {
  return {
    ...wallet,
    localExecutionAuthority: wallet.localExecutionAuthority
      ? { ...wallet.localExecutionAuthority }
      : wallet.localExecutionAuthority,
    validationHookAddresses: wallet.validationHookAddresses
      ? [...wallet.validationHookAddresses]
      : wallet.validationHookAddresses,
    sessionScope: wallet.sessionScope
      ? {
          ...wallet.sessionScope,
          chainKeys: wallet.sessionScope.chainKeys ? [...wallet.sessionScope.chainKeys] : undefined,
          chainIds: wallet.sessionScope.chainIds ? [...wallet.sessionScope.chainIds] : undefined
        }
      : wallet.sessionScope,
    capabilities: wallet.capabilities ? { ...wallet.capabilities } : wallet.capabilities,
    sessionPayload: wallet.sessionPayload
      ? {
          ...wallet.sessionPayload,
          account: wallet.sessionPayload.account ? { ...wallet.sessionPayload.account } : wallet.sessionPayload.account,
          sessionScope: wallet.sessionPayload.sessionScope
            ? {
                ...wallet.sessionPayload.sessionScope,
                chainKeys: wallet.sessionPayload.sessionScope.chainKeys
                  ? [...wallet.sessionPayload.sessionScope.chainKeys]
                  : undefined,
                chainIds: wallet.sessionPayload.sessionScope.chainIds
                  ? [...wallet.sessionPayload.sessionScope.chainIds]
                  : undefined
              }
            : wallet.sessionPayload.sessionScope,
          capabilities: wallet.sessionPayload.capabilities
            ? { ...wallet.sessionPayload.capabilities }
            : wallet.sessionPayload.capabilities,
          paymaster: wallet.sessionPayload.paymaster
            ? { ...wallet.sessionPayload.paymaster }
            : wallet.sessionPayload.paymaster,
          permissions: {
            ...wallet.sessionPayload.permissions,
            transfers: wallet.sessionPayload.permissions.transfers
              ? [...wallet.sessionPayload.permissions.transfers]
              : wallet.sessionPayload.permissions.transfers,
            contractCalls: wallet.sessionPayload.permissions.contractCalls
              ? [...wallet.sessionPayload.permissions.contractCalls]
              : wallet.sessionPayload.permissions.contractCalls
          },
          metadata: wallet.sessionPayload.metadata
            ? { ...wallet.sessionPayload.metadata }
            : wallet.sessionPayload.metadata
        }
      : wallet.sessionPayload
  };
}

function isWalletExportRecord(value: unknown): value is WalletExportRecord {
  return (
    isRecord(value) &&
    value.format === 'zk-agent-wallet-export' &&
    value.version === 1 &&
    typeof value.exportedAt === 'string' &&
    typeof value.sensitiveDataIncluded === 'boolean' &&
    isRecord(value.wallet)
  );
}

function parseWalletExportRecord(value: string): WalletExportRecord {
  const raw = parseJsonInput<unknown>(value);
  const candidate =
    isRecord(raw) && isRecord(raw.export)
      ? raw.export
      : raw;

  if (!isWalletExportRecord(candidate)) {
    throw new Error(
      'Restore payload must be a wallet export bundle created by "wallet export". You can pass either the raw export bundle or the full JSON output from "wallet export --json".'
    );
  }

  const wallet = candidate.wallet as WalletSessionRecord;
  if (typeof wallet.walletName !== 'string' || wallet.walletName.trim().length === 0) {
    throw new Error('Restore payload walletName is missing.');
  }
  if (typeof wallet.walletAddress !== 'string' || !isAddress(wallet.walletAddress)) {
    throw new Error('Restore payload walletAddress must be a valid 20-byte hex address.');
  }
  if (wallet.ownerAddress && !isAddress(wallet.ownerAddress)) {
    throw new Error('Restore payload ownerAddress must be a valid 20-byte hex address.');
  }
  if (wallet.validatorAddress && !isAddress(wallet.validatorAddress)) {
    throw new Error('Restore payload validatorAddress must be a valid 20-byte hex address.');
  }
  if (
    wallet.localExecutionAuthority?.signerAddress &&
    !isAddress(wallet.localExecutionAuthority.signerAddress)
  ) {
    throw new Error('Restore payload localExecutionAuthority.signerAddress must be a valid 20-byte hex address.');
  }
  if (
    wallet.localExecutionAuthority?.privateKey &&
    !/^0x[a-fA-F0-9]{64}$/.test(wallet.localExecutionAuthority.privateKey)
  ) {
    throw new Error('Restore payload localExecutionAuthority.privateKey must be a valid 32-byte hex string.');
  }
  if (
    wallet.validationHookAddresses &&
    wallet.validationHookAddresses.some((hookAddress) => !isAddress(hookAddress))
  ) {
    throw new Error('Restore payload validationHookAddresses must contain valid 20-byte hex addresses.');
  }
  if (typeof wallet.chain !== 'string' || wallet.chain.trim().length === 0) {
    throw new Error('Restore payload chain is missing.');
  }
  if (!Number.isInteger(wallet.chainId)) {
    throw new Error('Restore payload chainId must be an integer.');
  }
  if (wallet.provider !== 'zksync-sso' && wallet.provider !== 'manual') {
    throw new Error('Restore payload provider is invalid.');
  }
  if (
    wallet.accountKind !== 'eoa' &&
    wallet.accountKind !== 'smart-account' &&
    wallet.accountKind !== 'session-key'
  ) {
    throw new Error('Restore payload accountKind is invalid.');
  }
  if (typeof wallet.createdAt !== 'string' || wallet.createdAt.trim().length === 0) {
    throw new Error('Restore payload createdAt is missing.');
  }
  if (
    wallet.sessionPayload?.walletAddress &&
    !isAddress(wallet.sessionPayload.walletAddress)
  ) {
    throw new Error('Restore payload sessionPayload.walletAddress must be a valid 20-byte hex address.');
  }
  if (
    wallet.sessionPayload?.account?.address &&
    !isAddress(wallet.sessionPayload.account.address)
  ) {
    throw new Error('Restore payload sessionPayload.account.address must be a valid 20-byte hex address.');
  }
  if (
    wallet.sessionPayload?.account?.ownerAddress &&
    !isAddress(wallet.sessionPayload.account.ownerAddress)
  ) {
    throw new Error('Restore payload sessionPayload.account.ownerAddress must be a valid 20-byte hex address.');
  }
  if (
    wallet.sessionPayload?.account?.validatorAddress &&
    !isAddress(wallet.sessionPayload.account.validatorAddress)
  ) {
    throw new Error('Restore payload sessionPayload.account.validatorAddress must be a valid 20-byte hex address.');
  }

  return {
    ...candidate,
    wallet: migrateWalletSessionRecord(cloneWalletSessionRecord(wallet))
  };
}

function normalizeHexString(value: string, label: string): string {
  const trimmed = value.trim();
  const prefixed = trimmed.startsWith('0x') ? trimmed : `0x${trimmed}`;
  if (!/^0x([a-fA-F0-9]{2})*$/.test(prefixed)) {
    throw new Error(`${label} must be a 0x-prefixed even-length hex string`);
  }
  return prefixed;
}

function normalizePrivateKey(value: string, label: string): string {
  const normalized = normalizeHexString(value, label);
  if (!/^0x[a-fA-F0-9]{64}$/.test(normalized)) {
    throw new Error(`${label} must be a valid 32-byte hex string.`);
  }
  return normalized;
}

function parseArtifactInput(value: string): SmartAccountArtifactInput {
  const raw = parseJsonInput<unknown>(value);
  if (!isRecord(raw)) throw new Error('Artifact must be a JSON object');
  if (!Array.isArray(raw.abi)) throw new Error('Artifact must include an abi array');

  const bytecodeCandidate =
    typeof raw.bytecode === 'string'
      ? raw.bytecode
      : isRecord(raw.evm) && isRecord(raw.evm.bytecode) && typeof raw.evm.bytecode.object === 'string'
        ? raw.evm.bytecode.object
        : undefined;

  if (!bytecodeCandidate) {
    throw new Error('Artifact must include bytecode or evm.bytecode.object');
  }

  let factoryDeps: string[] | undefined;
  if (Array.isArray(raw.factoryDeps)) {
    factoryDeps = raw.factoryDeps.map((entry, index) => {
      if (typeof entry !== 'string') {
        throw new Error(`factoryDeps[${index}] must be a hex string`);
      }
      return normalizeHexString(entry, `factoryDeps[${index}]`);
    });
  } else if (isRecord(raw.factoryDeps)) {
    factoryDeps = Object.values(raw.factoryDeps).map((entry, index) => {
      if (typeof entry !== 'string') {
        throw new Error(`factoryDeps value ${index} must be a hex string`);
      }
      return normalizeHexString(entry, `factoryDeps value ${index}`);
    });
  }

  return {
    contractName: typeof raw.contractName === 'string' ? raw.contractName : undefined,
    abi: raw.abi,
    bytecode: normalizeHexString(bytecodeCandidate, 'artifact bytecode'),
    factoryDeps
  };
}

function parseConstructorArgs(value?: string): unknown[] {
  if (!value) return [];
  const parsed = parseJsonInput<unknown>(value);
  if (!Array.isArray(parsed)) throw new Error('Constructor args must be a JSON array');
  return parsed;
}

function parseNativeAmount(value: string): bigint {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error('Amount is required');
  }

  return ethers.parseUnits(trimmed, NATIVE_TOKEN_DECIMALS);
}

export function collectOptionValue(value: string, previous: string[] = []): string[] {
  previous.push(value);
  return previous;
}

interface SessionPolicyOptionSource {
  sessionPreset?: string;
  sessionHours?: string;
  allowTransferTo?: string[];
  allowContract?: string[];
  disallowTransfers?: boolean;
  disallowContractCalls?: boolean;
}

function cloneLimit(limit?: Limit): Limit | undefined {
  return limit ? { ...limit } : undefined;
}

function cloneTransferPolicy(policy: TransferPolicy): TransferPolicy {
  return {
    ...policy,
    valueLimit: cloneLimit(policy.valueLimit)
  };
}

function cloneCallPolicy(policy: CallPolicy): CallPolicy {
  return {
    ...policy,
    valueLimit: cloneLimit(policy.valueLimit),
    constraints: policy.constraints
      ? policy.constraints.map((constraint) => ({
          ...constraint,
          limit: cloneLimit(constraint.limit)
        }))
      : policy.constraints
  };
}

function cloneSessionPolicies(policies?: SessionPolicies): SessionPolicies | undefined {
  if (!policies) return undefined;

  return {
    ...policies,
    feeLimit: cloneLimit(policies.feeLimit),
    transfers: policies.transfers?.map((policy) => cloneTransferPolicy(policy)),
    contractCalls: policies.contractCalls?.map((policy) => cloneCallPolicy(policy))
  };
}

function parsePositiveNumberOption(value: string | undefined, flag: string): number {
  const parsed = Number.parseFloat(String(value ?? '').trim());
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${flag} must be a positive number`);
  }

  return parsed;
}

function normalizeRequestedAddressList(values: string[] | undefined, flag: string): string[] {
  if (!values || values.length === 0) return [];

  return uniqueAddressList(
    values.map((value) => {
      const trimmed = value.trim();
      if (!isAddress(trimmed)) {
        throw new Error(`${flag} must contain valid 20-byte hex addresses`);
      }
      return ethers.getAddress(trimmed);
    })
  );
}

function mergeRequestedAddressLists(left: string[] | undefined, right: string[] | undefined): string[] {
  return [...(left || []), ...(right || [])];
}

function resolveReusableSessionExpiry(existingExpiresAt?: string): string | undefined {
  if (!existingExpiresAt) return undefined;
  const parsed = Date.parse(existingExpiresAt);
  if (!Number.isFinite(parsed) || parsed <= Date.now()) {
    return undefined;
  }
  return existingExpiresAt;
}

function resolveSessionPolicyExpiresAt(
  sessionHours?: string,
  existingExpiresAt?: string
): string {
  if (sessionHours) {
    const hours = parsePositiveNumberOption(sessionHours, '--session-hours');
    return new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
  }

  return (
    resolveReusableSessionExpiry(existingExpiresAt) ||
    new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
  );
}

function buildRequestedSessionPolicies(
  options: SessionPolicyOptionSource,
  fallbackPolicies?: SessionPolicies
): SessionPolicies {
  if (options.disallowTransfers && options.allowTransferTo && options.allowTransferTo.length > 0) {
    throw new Error('Choose either --disallow-transfers or --allow-transfer-to, not both.');
  }
  if (
    options.disallowContractCalls &&
    options.allowContract &&
    options.allowContract.length > 0
  ) {
    throw new Error('Choose either --disallow-contract-calls or --allow-contract, not both.');
  }

  const base = cloneSessionPolicies(fallbackPolicies) || {};
  const sessionPreset = parseSessionPolicyPreset(options.sessionPreset, {
    flag: '--session-preset'
  });
  const presetOptions = resolveSessionPolicyPresetOptions(sessionPreset);
  const allowedTransfers = normalizeRequestedAddressList(
    mergeRequestedAddressLists(undefined, options.allowTransferTo),
    '--allow-transfer-to'
  );
  const allowedContracts = normalizeRequestedAddressList(
    mergeRequestedAddressLists(undefined, options.allowContract),
    '--allow-contract'
  );

  return {
    ...base,
    expiresAt: resolveSessionPolicyExpiresAt(options.sessionHours, base.expiresAt),
    transfers: options.disallowTransfers
      ? []
      : allowedTransfers.length > 0
        ? allowedTransfers.map((to) => ({ to }))
        : presetOptions.disallowTransfers
          ? []
          : presetOptions.unrestrictedTransfers
            ? undefined
            : base.transfers,
    contractCalls: options.disallowContractCalls
      ? []
      : allowedContracts.length > 0
        ? allowedContracts.map((address) => ({ address }))
        : presetOptions.disallowContractCalls
          ? []
          : presetOptions.unrestrictedContractCalls
            ? undefined
            : base.contractCalls
  };
}

function formatSessionLimit(limit: Limit): string {
  if (limit.limitType === 'unlimited') return 'unlimited';
  if (limit.limitType === 'lifetime') return `lifetime:${limit.limit}`;
  return `allowance:${limit.limit}/${limit.periodSeconds}s`;
}

function formatTransferPolicy(policy: TransferPolicy): string {
  const parts = [policy.to];
  if (policy.token) parts.push(`token=${policy.token}`);
  if (policy.maxValuePerUse) parts.push(`max/use=${policy.maxValuePerUse}`);
  if (policy.valueLimit) parts.push(`limit=${formatSessionLimit(policy.valueLimit)}`);
  return parts.join(' ');
}

function formatCallPolicy(policy: CallPolicy): string {
  const parts = [policy.address];
  if (policy.functionName) parts.push(`fn=${policy.functionName}`);
  if (policy.maxValuePerUse) parts.push(`max/use=${policy.maxValuePerUse}`);
  if (policy.valueLimit) parts.push(`limit=${formatSessionLimit(policy.valueLimit)}`);
  return parts.join(' ');
}

function sessionPolicyLines(policies?: SessionPolicies): Array<[string, string]> {
  if (!policies) return [];

  const lines: Array<[string, string]> = [['session expires', policies.expiresAt || 'none']];
  if (policies.feeLimit) {
    lines.push(['fee limit', formatSessionLimit(policies.feeLimit)]);
  }

  lines.push([
    'transfers',
    policies.transfers === undefined
      ? 'unrestricted'
      : policies.transfers.length === 0
        ? 'disabled'
        : policies.transfers.map((policy) => formatTransferPolicy(policy)).join('; ')
  ]);
  lines.push([
    'contract calls',
    policies.contractCalls === undefined
      ? 'unrestricted'
      : policies.contractCalls.length === 0
        ? 'disabled'
        : policies.contractCalls.map((policy) => formatCallPolicy(policy)).join('; ')
  ]);

  return lines;
}

function normalizeFunctionSelector(value: string): string {
  const trimmed = value.trim();
  if (!/^0x[a-fA-F0-9]{8}$/.test(trimmed)) {
    throw new Error('Function selector must be a 4-byte hex value like 0xa9059cbb');
  }

  return trimmed.toLowerCase();
}

function normalizeAddressKey(value: string): string {
  return value.toLowerCase();
}

function uniqueAddressList(addresses: string[]): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];

  for (const address of addresses) {
    const key = normalizeAddressKey(address);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(address);
  }

  return unique;
}

interface ValidationHookMetadataComparison {
  savedHooks?: string[];
  onchainHooks: string[];
  status: 'missing' | 'synced' | 'stale';
  missingFromLocalMetadata: string[];
  missingOnchainMetadata: string[];
}

function compareValidationHookMetadata(
  savedHooks: string[] | undefined,
  onchainHooks: string[]
): ValidationHookMetadataComparison {
  const normalizedOnchainHooks = uniqueAddressList(onchainHooks);

  if (savedHooks === undefined) {
    return {
      savedHooks: undefined,
      onchainHooks: normalizedOnchainHooks,
      status: 'missing',
      missingFromLocalMetadata: [],
      missingOnchainMetadata: []
    };
  }

  const normalizedSavedHooks = uniqueAddressList(savedHooks);
  const savedHookSet = new Set(normalizedSavedHooks.map((address) => normalizeAddressKey(address)));
  const onchainHookSet = new Set(normalizedOnchainHooks.map((address) => normalizeAddressKey(address)));

  const missingFromLocalMetadata = normalizedOnchainHooks.filter(
    (address) => !savedHookSet.has(normalizeAddressKey(address))
  );
  const missingOnchainMetadata = normalizedSavedHooks.filter(
    (address) => !onchainHookSet.has(normalizeAddressKey(address))
  );

  return {
    savedHooks: normalizedSavedHooks,
    onchainHooks: normalizedOnchainHooks,
    status:
      missingFromLocalMetadata.length === 0 && missingOnchainMetadata.length === 0
        ? 'synced'
        : 'stale',
    missingFromLocalMetadata,
    missingOnchainMetadata
  };
}

function compareSingleValidationHookMetadata(
  savedHooks: string[] | undefined,
  hookAddress: string,
  enabled: boolean
): {
  savedLocally?: boolean;
  status: 'missing' | 'synced' | 'stale';
} {
  if (savedHooks === undefined) {
    return {
      savedLocally: undefined,
      status: 'missing'
    };
  }

  const savedLocally = savedHooks.some(
    (savedHookAddress) => normalizeAddressKey(savedHookAddress) === normalizeAddressKey(hookAddress)
  );

  return {
    savedLocally,
    status: savedLocally === enabled ? 'synced' : 'stale'
  };
}

function parseSelectorRuleValue(value: string): SedLiteTargetSelectorAllowlistRule {
  const [target, selector, ...rest] = value.split(':');
  if (!target || !selector || rest.length > 0) {
    throw new Error(
      `Selector rule "${value}" must use the format <target>:<selector>, for example 0xabc...:0xa9059cbb`
    );
  }
  if (!isAddress(target)) {
    throw new Error(`Invalid selector-rule target address: ${target}`);
  }

  return {
    target,
    selector: normalizeFunctionSelector(selector)
  };
}

function formatResetTime(resetTime: bigint): string {
  if (resetTime === 0n) return 'not scheduled';
  if (resetTime > BigInt(Number.MAX_SAFE_INTEGER)) return resetTime.toString();
  return new Date(Number(resetTime) * 1000).toISOString();
}

function dailySpendLimitStateLines(
  wallet: WalletSessionRecord,
  state: ReturnType<typeof decodeDailySpendLimitRead>
): Array<[string, string]> {
  return [
    ['wallet', wallet.walletName],
    ['address', wallet.walletAddress],
    ['chain', `${wallet.chain} (${wallet.chainId})`],
    ['token', state.tokenAddress],
    ['enabled', state.isEnabled ? 'yes' : 'no'],
    ['limit', ethers.formatUnits(state.limit, NATIVE_TOKEN_DECIMALS)],
    ['limit wei', state.limit.toString()],
    ['available', ethers.formatUnits(state.available, NATIVE_TOKEN_DECIMALS)],
    ['available wei', state.available.toString()],
    ['reset time', state.resetTime.toString()],
    ['resets at', formatResetTime(state.resetTime)]
  ];
}

function sedLiteOwnerLines(
  wallet: WalletSessionRecord,
  ownerAddress: string
): Array<[string, string]> {
  return [
    ['wallet', wallet.walletName],
    ['address', wallet.walletAddress],
    ['chain', `${wallet.chain} (${wallet.chainId})`],
    ['owner', ownerAddress]
  ];
}

function sedLiteValidatorLines(
  wallet: WalletSessionRecord,
  validatorAddress: string
): Array<[string, string]> {
  return [
    ['wallet', wallet.walletName],
    ['address', wallet.walletAddress],
    ['chain', `${wallet.chain} (${wallet.chainId})`],
    ['validator', validatorAddress]
  ];
}

function sedLiteModuleLines(
  wallet: WalletSessionRecord,
  moduleAddress: string,
  enabled: boolean
): Array<[string, string]> {
  return [
    ['wallet', wallet.walletName],
    ['address', wallet.walletAddress],
    ['chain', `${wallet.chain} (${wallet.chainId})`],
    ['module', moduleAddress],
    ['enabled', enabled ? 'yes' : 'no']
  ];
}

function sedLiteNativeSpendCapLines(
  wallet: WalletSessionRecord,
  state: ReturnType<typeof decodeSedLiteNativeSpendCapRead>
): Array<[string, string]> {
  return [
    ['wallet', wallet.walletName],
    ['address', wallet.walletAddress],
    ['chain', `${wallet.chain} (${wallet.chainId})`],
    ['enabled', state.enabled ? 'yes' : 'no'],
    ['max per tx', ethers.formatUnits(state.maxPerTx, NATIVE_TOKEN_DECIMALS)],
    ['max per tx wei', state.maxPerTx.toString()]
  ];
}

function requireNonEmptyCallResult(
  result: string,
  commandName: string,
  accountFeature: string
): string {
  if (result === '0x') {
    throw new Error(
      `${commandName} is not available on the currently deployed account bytecode. Redeploy the smart account to a newer sed-lite version that includes ${accountFeature}.`
    );
  }

  return result;
}

function sedLiteValidationHookLines(
  wallet: WalletSessionRecord,
  hookAddress: string,
  enabled: boolean,
  metadata: ReturnType<typeof compareSingleValidationHookMetadata>
): Array<[string, string]> {
  return [
    ['wallet', wallet.walletName],
    ['address', wallet.walletAddress],
    ['chain', `${wallet.chain} (${wallet.chainId})`],
    ['hook', hookAddress],
    ['enabled', enabled ? 'yes' : 'no'],
    [
      'saved locally',
      metadata.savedLocally === undefined ? 'missing metadata' : metadata.savedLocally ? 'yes' : 'no'
    ],
    [
      'metadata sync',
      metadata.status === 'missing' ? 'missing' : metadata.status === 'synced' ? 'yes' : 'no'
    ]
  ];
}

function sedLiteValidationHooksLines(
  wallet: WalletSessionRecord,
  metadata: ValidationHookMetadataComparison
): Array<[string, string]> {
  const lines: Array<[string, string]> = [
    ['wallet', wallet.walletName],
    ['address', wallet.walletAddress],
    ['chain', `${wallet.chain} (${wallet.chainId})`],
    ['onchain count', String(metadata.onchainHooks.length)],
    [
      'saved count',
      metadata.savedHooks === undefined ? 'missing metadata' : String(metadata.savedHooks.length)
    ],
    [
      'metadata sync',
      metadata.status === 'missing' ? 'missing' : metadata.status === 'synced' ? 'yes' : 'no'
    ],
    ['hooks', metadata.onchainHooks.length > 0 ? metadata.onchainHooks.join(', ') : 'none']
  ];

  if (metadata.missingFromLocalMetadata.length > 0) {
    lines.push(['onchain only', metadata.missingFromLocalMetadata.join(', ')]);
  }

  if (metadata.missingOnchainMetadata.length > 0) {
    lines.push(['saved only', metadata.missingOnchainMetadata.join(', ')]);
  }

  return lines;
}

function nativePerTxLimitHookLines(
  wallet: WalletSessionRecord,
  hookAddress: string,
  state: ReturnType<typeof decodeNativePerTxLimitHookRead>
): Array<[string, string]> {
  return [
    ['wallet', wallet.walletName],
    ['address', wallet.walletAddress],
    ['chain', `${wallet.chain} (${wallet.chainId})`],
    ['hook', hookAddress],
    ['enabled', state.enabled ? 'yes' : 'no'],
    ['max per tx', ethers.formatUnits(state.maxPerTx, NATIVE_TOKEN_DECIMALS)],
    ['max per tx wei', state.maxPerTx.toString()]
  ];
}

function targetAllowlistHookStateLines(
  wallet: WalletSessionRecord,
  hookAddress: string,
  state: ReturnType<typeof decodeTargetAllowlistHookStateRead>
): Array<[string, string]> {
  return [
    ['wallet', wallet.walletName],
    ['address', wallet.walletAddress],
    ['chain', `${wallet.chain} (${wallet.chainId})`],
    ['hook', hookAddress],
    ['enabled', state.enabled ? 'yes' : 'no'],
    ['count', String(state.targets.length)],
    ['targets', state.targets.length > 0 ? state.targets.join(', ') : 'none']
  ];
}

function targetAllowlistHookTargetLines(
  wallet: WalletSessionRecord,
  hookAddress: string,
  targetAddress: string,
  allowed: boolean
): Array<[string, string]> {
  return [
    ['wallet', wallet.walletName],
    ['address', wallet.walletAddress],
    ['chain', `${wallet.chain} (${wallet.chainId})`],
    ['hook', hookAddress],
    ['target', targetAddress],
    ['allowed', allowed ? 'yes' : 'no']
  ];
}

function selectorAllowlistHookStateLines(
  wallet: WalletSessionRecord,
  hookAddress: string,
  state: ReturnType<typeof decodeTargetSelectorAllowlistHookStateRead>
): Array<[string, string]> {
  return [
    ['wallet', wallet.walletName],
    ['address', wallet.walletAddress],
    ['chain', `${wallet.chain} (${wallet.chainId})`],
    ['hook', hookAddress],
    ['enabled', state.enabled ? 'yes' : 'no'],
    ['target count', String(state.targets.length)],
    ['targets', state.targets.length > 0 ? state.targets.join(', ') : 'none'],
    ['selector count', String(state.selectorRules.length)],
    [
      'selectors',
      state.selectorRules.length > 0
        ? state.selectorRules.map((rule) => `${rule.target}:${rule.selector}`).join(', ')
        : 'none'
    ]
  ];
}

function selectorAllowlistHookTargetLines(
  wallet: WalletSessionRecord,
  hookAddress: string,
  targetAddress: string,
  allowed: boolean
): Array<[string, string]> {
  return [
    ['wallet', wallet.walletName],
    ['address', wallet.walletAddress],
    ['chain', `${wallet.chain} (${wallet.chainId})`],
    ['hook', hookAddress],
    ['target', targetAddress],
    ['allowed', allowed ? 'yes' : 'no']
  ];
}

function selectorAllowlistHookSelectorLines(
  wallet: WalletSessionRecord,
  hookAddress: string,
  targetAddress: string,
  selector: string,
  allowed: boolean
): Array<[string, string]> {
  return [
    ['wallet', wallet.walletName],
    ['address', wallet.walletAddress],
    ['chain', `${wallet.chain} (${wallet.chainId})`],
    ['hook', hookAddress],
    ['target', targetAddress],
    ['selector', selector],
    ['allowed', allowed ? 'yes' : 'no']
  ];
}

function requireWalletOwnerAddress(wallet: WalletSessionRecord): string {
  const ownerAddress = displayOwnerAddress(wallet);
  if (!ownerAddress) {
    throw new Error(
      `Wallet ${wallet.walletName} is missing ownerAddress metadata. Re-import or re-approve it before using a built-in smart-account profile.`
    );
  }
  return ownerAddress;
}

interface SmartAccountCommandOptions {
  artifact?: string;
  profile?: string;
  constructorArgs?: string;
  deploymentType?: 'createAccount' | 'create2Account';
  salt?: string;
}

interface ResolvedSmartAccountCommandInput {
  artifact: SmartAccountArtifactInput;
  constructorArgs: unknown[];
  deploymentType: 'createAccount' | 'create2Account';
  salt?: string;
  profile?: BuiltinSmartAccountProfile;
}

interface SmartAccountCommandLineOptions extends SmartAccountCommandOptions {
  name: string;
  save?: boolean;
}

function pushCommandOption(parts: string[], flag: string, value: string | undefined): void {
  const trimmed = value?.trim();
  if (!trimmed) return;
  parts.push(flag, trimmed);
}

function buildSmartAccountPredictCommand(options: SmartAccountCommandLineOptions): string {
  const parts = ['zk-agent', 'wallet', 'smart-account', 'predict', '--name', options.name];
  pushCommandOption(parts, '--artifact', options.artifact);
  pushCommandOption(parts, '--profile', options.profile);
  pushCommandOption(parts, '--constructor-args', options.constructorArgs);
  pushCommandOption(parts, '--deployment-type', options.deploymentType);
  pushCommandOption(parts, '--salt', options.salt);
  return parts.join(' ');
}

function buildSmartAccountDeployCommand(options: SmartAccountCommandLineOptions): string {
  const parts = ['zk-agent', 'wallet', 'smart-account', 'deploy', '--name', options.name];
  pushCommandOption(parts, '--artifact', options.artifact);
  pushCommandOption(parts, '--profile', options.profile);
  pushCommandOption(parts, '--constructor-args', options.constructorArgs);
  pushCommandOption(parts, '--deployment-type', options.deploymentType);
  pushCommandOption(parts, '--salt', options.salt);
  if (options.save === false) {
    parts.push('--no-save');
  }
  return parts.join(' ');
}

function resolveSmartAccountCommandInput(
  wallet: WalletSessionRecord,
  options: SmartAccountCommandOptions
): ResolvedSmartAccountCommandInput {
  if (options.artifact && options.profile) {
    throw new Error('Choose either --artifact or --profile, not both.');
  }

  if (options.profile) {
    const profile = requireBuiltinSmartAccountProfile(options.profile);
    const deploymentType = options.deploymentType || profile.recommendedDeploymentType;
    const constructorArgs = options.constructorArgs
      ? parseConstructorArgs(options.constructorArgs)
      : profile.buildConstructorArgs({
          ownerAddress: requireWalletOwnerAddress(wallet)
        });

    return {
      profile,
      artifact: profile.resolveArtifact(),
      constructorArgs,
      deploymentType,
      salt: options.salt || (deploymentType === 'create2Account' ? profile.defaultSalt : undefined)
    };
  }

  if (!options.artifact) {
    throw new Error('Provide --artifact or --profile.');
  }

  return {
    artifact: parseArtifactInput(options.artifact),
    constructorArgs: parseConstructorArgs(options.constructorArgs),
    deploymentType: options.deploymentType || 'createAccount',
    salt: options.salt
  };
}

function profileDetailLines(profile: BuiltinSmartAccountProfile): Array<[string, string]> {
  const lines: Array<[string, string]> = [
    ['profile', profile.id],
    ['name', profile.displayName],
    ['status', profile.artifactReady ? 'artifact-ready' : 'source-only'],
    ['deployment', profile.recommendedDeploymentType],
    ['artifact', profile.artifactPath]
  ];

  if (profile.defaultSalt) {
    lines.push(['default salt', profile.defaultSalt]);
  }

  lines.push(['constructor args', profile.constructorArgsDescription.join(', ') || 'none']);

  for (const note of profile.notes) {
    lines.push(['note', note]);
  }

  return lines;
}

function deploymentPlanLines(
  plan: SmartAccountDeploymentPlan | SmartAccountDeploymentResult
): Array<[string, string]> {
  const lines: Array<[string, string]> = [
    ['wallet', plan.walletName],
    ['chain', `${plan.chain} (${plan.chainId})`],
    ['owner', plan.ownerAddress],
    ['deployer', plan.deployerAddress],
    ['deployment', plan.deploymentType],
    ['predicted', plan.predictedAddress],
    ['current address', plan.currentExecutionAddress],
    ['bytecode hash', plan.bytecodeHash],
    ['factory deps', String(plan.factoryDepsCount)]
  ];

  if (plan.artifactContractName) {
    lines.splice(5, 0, ['artifact', plan.artifactContractName]);
  }

  if (plan.deploymentNonce) lines.push(['deployment nonce', plan.deploymentNonce]);
  if (plan.salt) lines.push(['salt', plan.salt]);
  if ('txHash' in plan) {
    lines.push(['txHash', plan.txHash]);
    if (plan.explorerUrl) lines.push(['explorer', plan.explorerUrl]);
    lines.push(['deployed', plan.deployedAddress]);
  }

  for (const note of plan.notes) {
    lines.push(['note', note]);
  }

  return lines;
}

function applyExecutionAddress(wallet: WalletSessionRecord, executionAddress: string): WalletSessionRecord {
  return {
    ...wallet,
    walletAddress: executionAddress,
    sessionPayload: wallet.sessionPayload
      ? {
          ...wallet.sessionPayload,
          walletAddress: executionAddress,
          account: wallet.sessionPayload.account
            ? {
                ...wallet.sessionPayload.account,
                address: executionAddress
              }
            : wallet.sessionPayload.account
        }
      : wallet.sessionPayload
  };
}

interface WalletSyncMetadataUpdates {
  executionAddress?: string;
  ownerAddress?: string;
  validatorAddress?: string;
  validationHookAddresses?: string[];
  smartAccountProfileId?: BuiltinSmartAccountProfileId;
  syncedAt?: string;
}

interface WalletSyncResult {
  wallet: WalletSessionRecord;
  inspection: WalletInspectionResult;
  profileId?: BuiltinSmartAccountProfileId;
  notes: string[];
}

function resolveBuiltinProfileId(value?: string): BuiltinSmartAccountProfileId | undefined {
  if (!value) return undefined;
  return requireBuiltinSmartAccountProfile(value).id;
}

function tryResolveBuiltinProfileId(value?: string): BuiltinSmartAccountProfileId | undefined {
  if (!value) return undefined;

  try {
    return resolveBuiltinProfileId(value);
  } catch {
    return undefined;
  }
}

function applyWalletSyncMetadata(
  wallet: WalletSessionRecord,
  updates: WalletSyncMetadataUpdates
): WalletSessionRecord {
  const nextWallet =
    'executionAddress' in updates && updates.executionAddress
      ? applyExecutionAddress(wallet, updates.executionAddress)
      : {
          ...wallet
        };

  const nextAccount = nextWallet.sessionPayload?.account
    ? {
        ...nextWallet.sessionPayload.account
      }
    : nextWallet.sessionPayload?.account;

  if ('ownerAddress' in updates) {
    nextWallet.ownerAddress = updates.ownerAddress;
    if (nextAccount) {
      nextAccount.ownerAddress = updates.ownerAddress;
    }
  }

  if ('validatorAddress' in updates) {
    nextWallet.validatorAddress = updates.validatorAddress;
    if (nextAccount) {
      nextAccount.validatorAddress = updates.validatorAddress;
    }
  }

  if ('validationHookAddresses' in updates) {
    nextWallet.validationHookAddresses = updates.validationHookAddresses;
  }

  if ('smartAccountProfileId' in updates) {
    nextWallet.smartAccountProfileId = updates.smartAccountProfileId;
  }

  if ('syncedAt' in updates) {
    nextWallet.syncedAt = updates.syncedAt;
  }

  if (nextWallet.sessionPayload) {
    nextWallet.sessionPayload = {
      ...nextWallet.sessionPayload,
      walletAddress: nextWallet.walletAddress,
      account: nextAccount
    };
  }

  return nextWallet;
}

async function readWalletContract(
  wallet: WalletSessionRecord,
  data: string,
  syncProvider: Pick<ZkSyncWalletProvider, 'call'> = provider
): Promise<string | undefined> {
  const result = await syncProvider.call({
    chain: wallet.chain,
    to: wallet.walletAddress,
    data
  });

  return result.result === '0x' ? undefined : result.result;
}

export async function syncWalletRecord(
  wallet: WalletSessionRecord,
  profileOverride?: BuiltinSmartAccountProfileId,
  syncProvider: Pick<ZkSyncWalletProvider, 'inspectWallet' | 'call'> = provider
): Promise<WalletSyncResult> {
  const inspection = await syncProvider.inspectWallet(wallet);
  const notes: string[] = [];
  const syncedAt = new Date().toISOString();
  const storedProfileId = tryResolveBuiltinProfileId(wallet.smartAccountProfileId);

  if (wallet.smartAccountProfileId && !storedProfileId) {
    notes.push(
      `Stored smart-account profile "${wallet.smartAccountProfileId}" is not a known built-in profile, so profile-aware sync was skipped.`
    );
  }

  const profileId = profileOverride ?? storedProfileId;
  const baseUpdates: WalletSyncMetadataUpdates = {
    executionAddress: inspection.executionAddress,
    syncedAt
  };
  if (profileOverride) {
    baseUpdates.smartAccountProfileId = profileOverride;
  } else if (storedProfileId) {
    baseUpdates.smartAccountProfileId = storedProfileId;
  }

  let nextWallet = applyWalletSyncMetadata(wallet, baseUpdates);

  if (inspection.ownerAddress && wallet.accountKind === 'smart-account') {
    nextWallet = applyWalletSyncMetadata(nextWallet, {
      ownerAddress: inspection.ownerAddress
    });
  }

  if (wallet.accountKind !== 'smart-account') {
    if (wallet.accountKind === 'session-key') {
      notes.push('Session-key records currently only support generic sync metadata updates.');
    }

    return {
      wallet: nextWallet,
      inspection,
      profileId,
      notes
    };
  }

  if (inspection.deploymentStatus !== 'deployed') {
    notes.push('Smart-account profile reads were skipped because the account is not deployed yet.');

    return {
      wallet: nextWallet,
      inspection,
      profileId,
      notes
    };
  }

  if (!profileId) {
    notes.push('No smart-account profile is stored locally. Re-run wallet sync with --profile <id> to enable profile-aware reads.');

    return {
      wallet: nextWallet,
      inspection,
      notes
    };
  }

  const ownerResult = await readWalletContract(
    nextWallet,
    encodeSedLiteOwnerRead(),
    syncProvider
  );
  if (!ownerResult) {
    notes.push(`Profile-aware owner read returned empty data for ${profileId}.`);
  } else {
    nextWallet = applyWalletSyncMetadata(nextWallet, {
      ownerAddress: decodeSedLiteOwnerRead(ownerResult)
    });
  }

  if (profileId === 'sed-lite') {
    const validatorResult = await readWalletContract(
      nextWallet,
      encodeSedLiteValidatorRead(),
      syncProvider
    );
    const hooksResult = await readWalletContract(
      nextWallet,
      encodeSedLiteValidationHooksRead(),
      syncProvider
    );

    nextWallet = applyWalletSyncMetadata(nextWallet, {
      validatorAddress: validatorResult ? decodeSedLiteValidatorRead(validatorResult) : undefined,
      validationHookAddresses: hooksResult ? decodeSedLiteValidationHooksRead(hooksResult) : []
    });

    if (!validatorResult) {
      notes.push('sed-lite validator() returned empty data, so validator metadata was cleared locally.');
    }
    if (!hooksResult) {
      notes.push('sed-lite listValidationHooks() returned empty data, so hook metadata was reset locally.');
    }
  }

  if (profileId === 'daily-spend-limit') {
    nextWallet = applyWalletSyncMetadata(nextWallet, {
      validatorAddress: undefined,
      validationHookAddresses: undefined
    });
    notes.push('daily-spend-limit currently syncs owner metadata only; validator and hook fields are not used for this profile.');
  }

  return {
    wallet: nextWallet,
    inspection,
    profileId,
    notes
  };
}

interface WalletApprovalAutoSyncSummary {
  attempted: boolean;
  ok: boolean;
  syncedAt?: string;
  profileId?: BuiltinSmartAccountProfileId;
  notes: string[];
  error?: string;
}

function canAutoSyncApprovedWallet(
  walletRecord: WalletSessionRecord,
  syncProvider?: Pick<ZkSyncWalletProvider, 'inspectWallet' | 'call'>
): {
  ok: boolean;
  reason?: string;
} {
  if (syncProvider && syncProvider !== provider) {
    return { ok: true };
  }

  let chainKey = walletRecord.chain;
  try {
    chainKey = resolveChain(walletRecord.chain).key;
  } catch {}

  const envName = LIVE_RPC_ENV_BY_CHAIN_KEY[chainKey];
  if (!envName) {
    return {
      ok: false,
      reason:
        'Automatic post-approval wallet sync was skipped because this chain does not have a recognized RPC env override.'
    };
  }

  if (!process.env[envName]?.trim()) {
    return {
      ok: false,
      reason: `Automatic post-approval wallet sync was skipped because ${envName} is not configured.`
    };
  }

  return { ok: true };
}

async function tryAutoSyncApprovedWallet(options: {
  walletRecord: WalletSessionRecord;
  syncProvider?: Pick<ZkSyncWalletProvider, 'inspectWallet' | 'call'>;
}): Promise<{
  walletRecord: WalletSessionRecord;
  sync: WalletApprovalAutoSyncSummary;
}> {
  const eligibility = canAutoSyncApprovedWallet(options.walletRecord, options.syncProvider);
  if (!eligibility.ok) {
    return {
      walletRecord: options.walletRecord,
      sync: {
        attempted: false,
        ok: false,
        notes: eligibility.reason ? [eligibility.reason] : []
      }
    };
  }

  try {
    const result = await syncWalletRecord(
      options.walletRecord,
      undefined,
      options.syncProvider ?? provider
    );
    await saveWalletSession(result.wallet);

    return {
      walletRecord: result.wallet,
      sync: {
        attempted: true,
        ok: true,
        syncedAt: result.wallet.syncedAt,
        profileId: result.profileId,
        notes: result.notes
      }
    };
  } catch (error) {
    return {
      walletRecord: options.walletRecord,
      sync: {
        attempted: true,
        ok: false,
        notes: [],
        error:
          error instanceof Error && error.message
            ? error.message
            : 'Automatic post-approval wallet sync failed.'
      }
    };
  }
}

function formatDeploymentStatus(inspection: WalletInspectionResult): string {
  if (inspection.deploymentStatus === 'not-applicable') return 'n/a';
  return inspection.deploymentStatus;
}

function inspectionLines(inspection: WalletInspectionResult): Array<[string, string]> {
  const lines: Array<[string, string]> = [
    ['wallet', inspection.walletName],
    ['address', inspection.executionAddress],
    ['account', inspection.accountKind],
    ['chain', `${inspection.chain} (${inspection.chainId})`],
    ['deployment', formatDeploymentStatus(inspection)],
    ['bytecode', inspection.codeLength > 0 ? `${inspection.codeLength} bytes` : 'none'],
    ['write', inspection.writeReady ? 'ready' : 'blocked']
  ];

  if (inspection.ownerAddress) lines.splice(2, 0, ['owner', inspection.ownerAddress]);
  if (inspection.derivedSignerAddress) lines.push(['derived signer', inspection.derivedSignerAddress]);
  if (typeof inspection.signerMatchesStoredIdentity === 'boolean') {
    lines.push([
      'signer match',
      inspection.signerMatchesStoredIdentity ? 'yes' : 'no'
    ]);
  }

  if (typeof inspection.approvalReady === 'boolean') {
    lines.push(['approval', inspection.approvalReady ? 'present' : 'missing']);
  }
  if (typeof inspection.localExecutionKeyStored === 'boolean') {
    lines.push(['local signer', inspection.localExecutionKeyStored ? 'stored' : 'missing']);
  }
  lines.push(['session key', inspection.sessionPrivateKeyStored ? 'stored' : 'missing']);

  if (inspection.paymasterMode) {
    lines.push(['paymaster', inspection.paymasterMode]);
  }

  for (const blocker of inspection.blockers) {
    lines.push(['blocker', blocker]);
  }

  for (const note of inspection.notes) {
    lines.push(['note', note]);
  }

  return lines;
}

function resolveWalletCommandDeps(deps?: Partial<WalletCommandDeps>): WalletCommandDeps {
  return {
    provider: deps?.provider ?? provider
  };
}

async function loadWalletStatusSummary(
  walletRecord: WalletSessionRecord,
  deps?: Partial<WalletCommandDeps>
): Promise<{
  inspection: WalletInspectionResult;
  summary: ReturnType<typeof buildWalletNextSummary>;
}> {
  const resolvedDeps = resolveWalletCommandDeps(deps);
  const inspection = await resolvedDeps.provider.inspectWallet(walletRecord);
  const balances = await resolvedDeps.provider.getBalances({
    walletName: walletRecord.walletName,
    walletAddress: walletRecord.walletAddress,
    chain: walletRecord.chain
  });
  const nativeBalance = balances.balances.find((entry) => entry.type === 'native');
  const funding = nativeBalance && /^0*(\.0*)?$/.test(nativeBalance.balance.trim())
    ? await resolvedDeps.provider.getFundingInfo({
        walletName: walletRecord.walletName,
        walletAddress: walletRecord.walletAddress,
        chain: walletRecord.chain
      })
    : undefined;

  return {
    inspection,
    summary: buildWalletNextSummary({
      wallet: walletRecord,
      inspection,
      nativeBalance: nativeBalance?.balance,
      nativeSymbol: nativeBalance?.symbol,
      funding
    })
  };
}

function walletStatusLines(
  inspection: WalletInspectionResult,
  summary: ReturnType<typeof buildWalletNextSummary>
): Array<[string, string]> {
  const lines = inspectionLines(inspection);

  lines.push(['status', summary.status]);

  if (summary.nativeBalance) {
    lines.push(['native balance', `${summary.nativeBalance} ${summary.nativeSymbol || ''}`.trim()]);
  }

  if (summary.funding?.route) {
    lines.push(['funding route', summary.funding.route]);
  }

  if (summary.recommendedCommand) {
    lines.push(['next', summary.recommendedCommand]);
  }

  for (const note of summary.notes) {
    lines.push(['note', note]);
  }

  return lines;
}

function walletSyncLines(result: WalletSyncResult): Array<[string, string]> {
  const lines = inspectionLines(result.inspection);

  if (result.profileId) {
    lines.splice(3, 0, ['profile', result.profileId]);
  }

  if (result.wallet.validatorAddress) {
    lines.push(['validator', result.wallet.validatorAddress]);
  }

  if (result.wallet.validationHookAddresses) {
    lines.push(['hook count', String(result.wallet.validationHookAddresses.length)]);
    lines.push([
      'hooks',
      result.wallet.validationHookAddresses.length > 0
        ? result.wallet.validationHookAddresses.join(', ')
        : 'none'
    ]);
  }

  if (result.wallet.syncedAt) {
    lines.push(['synced', result.wallet.syncedAt]);
  }

  for (const note of result.notes) {
    lines.push(['sync note', note]);
  }

  lines.push(['next', buildWalletNextRecommendedCommand(result.wallet.walletName)]);

  return lines;
}

function walletExportLines(
  wallet: WalletSessionRecord,
  bundle: WalletExportRecord
): Array<[string, string]> {
  return [
    ['wallet', wallet.walletName],
    ['address', wallet.walletAddress],
    ...(displayOwnerAddress(wallet)
      ? [['owner', displayOwnerAddress(wallet) as string] as [string, string]]
      : []),
    ['account', displayAccountKind(wallet)],
    ['chain', `${wallet.chain} (${wallet.chainId})`],
    ['profile', wallet.smartAccountProfileId || 'none'],
    ['sensitive data', bundle.sensitiveDataIncluded ? 'included' : 'removed'],
    ['exported', bundle.exportedAt],
    ['restore', buildWalletRestoreRecommendedCommand(wallet.walletName)]
  ];
}

function walletRestoreLines(
  wallet: WalletSessionRecord,
  restoredFrom: WalletExportRecord,
  syncResult?: WalletSyncResult
): Array<[string, string]> {
  let nextCommand = buildWalletNextRecommendedCommand(wallet.walletName);
  let afterNextCommandLabel: string | undefined;
  const lines: Array<[string, string]> = [
    ['wallet', wallet.walletName],
    ['address', wallet.walletAddress],
    ...(displayOwnerAddress(wallet)
      ? [['owner', displayOwnerAddress(wallet) as string] as [string, string]]
      : []),
    ['account', displayAccountKind(wallet)],
    ['chain', `${wallet.chain} (${wallet.chainId})`],
    ['profile', wallet.smartAccountProfileId || 'none'],
    ['source export', restoredFrom.exportedAt],
    ['sensitive data', restoredFrom.sensitiveDataIncluded ? 'included in backup' : 'not included in backup']
  ];

  if (!resolveLocalExecutionPrivateKey(wallet)) {
    const attachSignerCommand = buildWalletSignerAttachRecommendedCommand(wallet.walletName);
    const reapproveCommand = buildWalletReapproveRecommendedCommand(wallet.walletName);
    lines.push([
      'note',
      wallet.sessionPayload
        ? `No local execution signer was present in the backup. The restored wallet can be inspected and synced, but local write execution will stay blocked until you attach a local signer or re-approve a writable session, for example: ${attachSignerCommand}`
        : `No local execution signer was present in the backup. The restored wallet can be inspected and synced, but local write execution will stay blocked until you re-import, attach a local signer, or re-approve a writable session, for example: ${reapproveCommand}`
    ]);
    nextCommand = wallet.sessionPayload ? attachSignerCommand : reapproveCommand;
    afterNextCommandLabel = wallet.sessionPayload ? 'after signer attach' : 'after reapprove';
  }

  if (syncResult) {
    lines.push(['sync', 'completed']);
    lines.push(['deployment', formatDeploymentStatus(syncResult.inspection)]);
    lines.push(['write', syncResult.inspection.writeReady ? 'ready' : 'blocked']);
    if (wallet.syncedAt) {
      lines.push(['synced', wallet.syncedAt]);
    }
    if (wallet.validatorAddress) {
      lines.push(['validator', wallet.validatorAddress]);
    }
    if (wallet.validationHookAddresses) {
      lines.push([
        'hooks',
        wallet.validationHookAddresses.length > 0
          ? wallet.validationHookAddresses.join(', ')
          : 'none'
      ]);
    }
    for (const note of syncResult.notes) {
      lines.push(['sync note', note]);
    }
  }

  lines.push(['next', nextCommand]);
  if (nextCommand !== buildWalletNextRecommendedCommand(wallet.walletName)) {
    lines.push([
      afterNextCommandLabel || 'after reapprove',
      buildWalletNextRecommendedCommand(wallet.walletName)
    ]);
  }
  lines.push(['status command', buildWalletStatusRecommendedCommand(wallet.walletName)]);

  return lines;
}

function preserveExistingWalletMetadata(
  importedWallet: WalletSessionRecord,
  existingWallet?: WalletSessionRecord | null
): WalletSessionRecord {
  if (!existingWallet) {
    return importedWallet;
  }

  if (
    existingWallet.chain !== importedWallet.chain ||
    existingWallet.chainId !== importedWallet.chainId ||
    existingWallet.walletAddress.toLowerCase() !== importedWallet.walletAddress.toLowerCase()
  ) {
    return importedWallet;
  }

  const sameAccountKind = existingWallet.accountKind === importedWallet.accountKind;
  const sameSmartAccountOwner =
    existingWallet.accountKind !== 'smart-account' ||
    (existingWallet.ownerAddress &&
      importedWallet.ownerAddress &&
      existingWallet.ownerAddress.toLowerCase() === importedWallet.ownerAddress.toLowerCase());
  const existingSessionPrivateKey = resolveLocalExecutionPrivateKey(existingWallet);
  const existingLocalExecutionAuthority =
    existingWallet.localExecutionAuthority ||
    buildLocalExecutionAuthority({
      privateKey: existingSessionPrivateKey,
      signerType: existingWallet.sessionPayload?.account?.signerType,
      source: existingSessionPrivateKey ? 'legacy-session-payload' : undefined,
      attachedAt: existingWallet.createdAt
    });
  const importedSessionPrivateKey = resolveLocalExecutionPrivateKey(importedWallet);
  const shouldPreserveWritableSession =
    sameAccountKind &&
    sameSmartAccountOwner &&
    Boolean(existingSessionPrivateKey) &&
    !importedSessionPrivateKey;

  const metadataUpdates: WalletSyncMetadataUpdates = {};

  if (existingWallet.smartAccountProfileId) {
    const profileId = tryResolveBuiltinProfileId(existingWallet.smartAccountProfileId);
    if (profileId) {
      metadataUpdates.smartAccountProfileId = profileId;
    }
  }

  if (existingWallet.syncedAt) {
    metadataUpdates.syncedAt = existingWallet.syncedAt;
  }

  if ('validationHookAddresses' in existingWallet) {
    metadataUpdates.validationHookAddresses = existingWallet.validationHookAddresses
      ? [...existingWallet.validationHookAddresses]
      : existingWallet.validationHookAddresses;
  }

  if (existingWallet.validatorAddress) {
    metadataUpdates.validatorAddress = existingWallet.validatorAddress;
  }

  const mergedWallet: WalletSessionRecord = shouldPreserveWritableSession && existingLocalExecutionAuthority
    ? {
        ...importedWallet,
        localExecutionAuthority: {
          ...existingLocalExecutionAuthority
        }
      }
    : importedWallet;

  return migrateWalletSessionRecord(applyWalletSyncMetadata(mergedWallet, metadataUpdates));
}

function linesForWriteResult(
  result: TransactionExecutionResult,
  nextCommand?: string
): Array<[string, string]> {
  const lines: Array<[string, string]> = [
    ['mode', result.mode],
    ['wallet', result.walletName],
    ['address', result.walletAddress],
    ['account', result.accountKind],
    ['chain', `${result.chain} (${result.chainId})`],
    ['to', result.to],
    ['value', result.value]
  ];

  lines.push(['paymaster', result.paymaster.mode]);
  if (result.paymaster.address) lines.push(['paymaster address', result.paymaster.address]);
  if (result.paymaster.token) lines.push(['paymaster token', result.paymaster.token]);
  if (result.paymaster.minimalAllowance) {
    lines.push(['paymaster allowance', result.paymaster.minimalAllowance]);
  }
  if (result.paymaster.note) lines.push(['paymaster note', result.paymaster.note]);
  if (result.txHash) lines.push(['txHash', result.txHash]);
  if (result.explorerUrl) lines.push(['explorer', result.explorerUrl]);
  if (result.mode === 'preview' && nextCommand) {
    lines.push(['next', nextCommand]);
  }

  return lines;
}

function linesForWalletSubcommandWriteResult(
  result: TransactionExecutionResult,
  options: {
    walletName: string;
    commandPath: string[];
    args?: Array<readonly [string, string | number | Array<string | number> | undefined]>;
  }
): Array<[string, string]> {
  return linesForWriteResult(
    result,
    buildWalletSubcommandPreviewNextCommand({
      commandPath: options.commandPath,
      walletName: options.walletName,
      args: options.args,
      paymaster: result.paymaster
    })
  );
}

function buildWalletSubcommandWriteRecommendedCommands(
  result: TransactionExecutionResult,
  options: {
    walletName: string;
    commandPath: string[];
    args?: Array<readonly [string, string | number | Array<string | number> | undefined]>;
  }
): {
  previewBroadcast?: string;
  walletStatus: string;
  walletNext: string;
} {
  const previewBroadcast = buildWalletSubcommandPreviewNextCommand({
    commandPath: options.commandPath,
    walletName: options.walletName,
    args: options.args,
    paymaster: result.paymaster
  });

  return {
    ...(result.mode === 'preview' && previewBroadcast
      ? {
          previewBroadcast
        }
      : {}),
    walletStatus: buildWalletStatusRecommendedCommand(options.walletName),
    walletNext: buildWalletNextRecommendedCommand(options.walletName)
  };
}

async function requireWalletRequest(requestId: string) {
  const request = await loadWalletRequest(requestId);
  if (!request) throw new Error(`Wallet request not found: ${requestId}`);
  return request;
}

export async function requireWalletRecord(walletName: string): Promise<WalletSessionRecord> {
  const walletRecord = await loadWalletSession(walletName);
  if (!walletRecord) throw new Error(`Wallet not found: ${walletName}`);
  return walletRecord;
}

function isRequestExpired(expiresAt: string): boolean {
  const expires = Date.parse(expiresAt);
  if (!Number.isFinite(expires)) return false;
  return Date.now() > expires;
}

function assertRequestActive(expiresAt: string): void {
  if (isRequestExpired(expiresAt)) throw new Error('Wallet request has expired');
}

function connectorOriginFromUrl(value?: string): string | undefined {
  if (!value) return undefined;

  try {
    return new URL(value).origin;
  } catch {
    return undefined;
  }
}

export function buildWalletApprovalLines(
  status: string,
  requestId: string,
  walletRecord: WalletSessionRecord
): Array<[string, string]> {
  return [
    ['status', status],
    ['request', requestId],
    ['wallet', walletRecord.walletName],
    ['address', walletRecord.walletAddress],
    ...(displayOwnerAddress(walletRecord)
      ? [['owner', displayOwnerAddress(walletRecord) as string] as [string, string]]
      : []),
    ['account', displayAccountKind(walletRecord)],
    ['chain', `${walletRecord.chain} (${walletRecord.chainId})`],
    ['paymaster', displayPaymasterMode(walletRecord)],
    ...(walletRecord.syncedAt ? [['synced', walletRecord.syncedAt] as [string, string]] : []),
    ...sessionPolicyLines(walletRecord.sessionPayload?.permissions),
    ['next', buildWalletNextRecommendedCommand(walletRecord.walletName)],
    ['status command', buildWalletStatusRecommendedCommand(walletRecord.walletName)]
  ];
}

function buildWalletFollowUpRecommendedCommands(
  walletRecord: WalletSessionRecord
): {
  next: string;
  status: string;
  attachSigner?: string;
  reapprove?: string;
} {
  const localExecutionReady = Boolean(resolveLocalExecutionPrivateKey(walletRecord));
  const approvalReady = Boolean(walletRecord.sessionPayload);

  return {
    next: buildWalletNextRecommendedCommand(walletRecord.walletName),
    status: buildWalletStatusRecommendedCommand(walletRecord.walletName),
    ...(!localExecutionReady && approvalReady
      ? {
          attachSigner: buildWalletSignerAttachRecommendedCommand(walletRecord.walletName),
          reapprove: buildWalletReapproveRecommendedCommand(walletRecord.walletName)
        }
      : !localExecutionReady
        ? { reapprove: buildWalletReapproveRecommendedCommand(walletRecord.walletName) }
        : {})
  };
}

function walletSignerSummary(walletRecord: WalletSessionRecord): {
  approvalReady: boolean;
  localExecutionKeyStored: boolean;
  legacySessionKeyStored: boolean;
  signerAddress?: string;
  signerType?: 'local' | 'connector' | 'external';
  source?: 'legacy-session-payload' | 'approved-payload' | 'explicit-local-approval';
  attachedAt?: string;
} {
  const authority = walletRecord.localExecutionAuthority;
  const localExecutionPrivateKey = resolveLocalExecutionPrivateKey(walletRecord);

  return {
    approvalReady: Boolean(walletRecord.sessionPayload),
    localExecutionKeyStored: Boolean(localExecutionPrivateKey),
    legacySessionKeyStored: Boolean(walletRecord.sessionPayload?.sessionPrivateKey),
    signerAddress: authority?.signerAddress || deriveAddressFromPrivateKey(localExecutionPrivateKey),
    signerType: authority?.signerType || walletRecord.sessionPayload?.account?.signerType,
    source:
      authority?.source ||
      (walletRecord.sessionPayload?.sessionPrivateKey ? 'legacy-session-payload' : undefined),
    attachedAt: authority?.attachedAt
  };
}

function walletSignerLines(walletRecord: WalletSessionRecord): Array<[string, string]> {
  const signer = walletSignerSummary(walletRecord);

  return [
    ['wallet', walletRecord.walletName],
    ['address', walletRecord.walletAddress],
    ...(displayOwnerAddress(walletRecord)
      ? [['owner', displayOwnerAddress(walletRecord) as string] as [string, string]]
      : []),
    ['account', displayAccountKind(walletRecord)],
    ['chain', `${walletRecord.chain} (${walletRecord.chainId})`],
    ['approval', signer.approvalReady ? 'present' : 'missing'],
    ['local signer', signer.localExecutionKeyStored ? 'stored' : 'missing'],
    ['legacy payload mirror', signer.legacySessionKeyStored ? 'present' : 'missing'],
    ...(signer.signerType ? [['signer type', signer.signerType] as [string, string]] : []),
    ...(signer.signerAddress ? [['signer address', signer.signerAddress] as [string, string]] : []),
    ...(signer.source ? [['source', signer.source] as [string, string]] : []),
    ...(signer.attachedAt ? [['attached', signer.attachedAt] as [string, string]] : []),
    ...walletFollowUpLines(walletRecord)
  ];
}

function walletSignerAttachResult(
  walletRecord: WalletSessionRecord,
  note?: string
): {
  ok: true;
  wallet: Record<string, unknown>;
  signer: ReturnType<typeof walletSignerSummary>;
  note?: string;
  nextAction: string;
  recommendedCommands: ReturnType<typeof buildWalletFollowUpRecommendedCommands>;
} {
  return {
    ok: true,
    wallet: sanitizeWalletRecord(walletRecord),
    signer: walletSignerSummary(walletRecord),
    ...(note ? { note } : {}),
    nextAction: buildWalletFollowUpNextAction(walletRecord),
    recommendedCommands: buildWalletFollowUpRecommendedCommands(walletRecord)
  };
}

function normalizeSignerType(
  value: string | undefined
): 'local' | 'connector' | 'external' {
  if (value === 'local' || value === 'connector' || value === 'external') {
    return value;
  }

  throw new Error(`Unsupported signer type: ${value}`);
}

function clearLegacySessionPrivateKey(
  payload: WalletSessionRecord['sessionPayload']
): WalletSessionRecord['sessionPayload'] {
  return payload
    ? {
        ...payload,
        sessionPrivateKey: undefined
      }
    : payload;
}

function walletFollowUpLines(walletRecord: WalletSessionRecord): Array<[string, string]> {
  const recommendedCommands = buildWalletFollowUpRecommendedCommands(walletRecord);
  const nextCommand =
    recommendedCommands.attachSigner ??
    recommendedCommands.reapprove ??
    recommendedCommands.next;

  return [
    ['next', nextCommand],
    ...(recommendedCommands.attachSigner
      ? [
          ['after signer attach', recommendedCommands.next] as [string, string],
          ['or reapprove', recommendedCommands.reapprove as string] as [string, string]
        ]
      : recommendedCommands.reapprove
        ? [['after reapprove', recommendedCommands.next] as [string, string]]
        : []),
    ['status command', recommendedCommands.status]
  ];
}

function buildWalletFollowUpNextAction(walletRecord: WalletSessionRecord): string {
  const recommendedCommands = buildWalletFollowUpRecommendedCommands(walletRecord);
  return (
    recommendedCommands.attachSigner ??
    recommendedCommands.reapprove ??
    recommendedCommands.next
  );
}

function buildPendingRequestRecommendedCommands(
  walletName: string,
  requestId: string,
  relayUrl?: string,
  paymasterMode?: PaymasterMode
): {
  awaitLocal: string;
  approve: string;
  relayStatus?: string;
  relayApprove?: string;
  afterApproval: string;
  afterApprovalStatus: string;
} {
  return {
    awaitLocal: buildWalletRequestAwaitLocalRecommendedCommand(requestId),
    approve: buildWalletRequestApproveRecommendedCommand(requestId),
    ...(relayUrl
      ? {
          relayStatus: buildWalletRequestRelayStatusRecommendedCommand(requestId, relayUrl),
          relayApprove: buildWalletRequestRelayApproveRecommendedCommand(requestId, relayUrl)
        }
      : {}),
    afterApproval: buildTopLevelNextRecommendedCommand(undefined, paymasterMode),
    afterApprovalStatus: buildWalletStatusRecommendedCommand(walletName)
  };
}

function buildPendingRequestNextAction(
  recommendedCommands: ReturnType<typeof buildPendingRequestRecommendedCommands>
): string {
  return recommendedCommands.relayStatus ?? recommendedCommands.awaitLocal;
}

export function buildRelayWaitGuidanceLines(options: {
  requestId: string;
  walletName: string;
  relay: RelayCreateResponse | RelayStatusResponse;
  expiresAt: string;
  codeEntry: 'prompt' | 'provided';
  statusCommand: string;
  approveCommand: string;
}): Array<[string, string]> {
  return [
    ['status', 'Waiting for relay approval'],
    ['request', options.requestId],
    ['wallet', options.walletName],
    ['share url', options.relay.share_url],
    ['status url', options.relay.status_url],
    ['approval url', options.relay.approval_url],
    ['expires', options.expiresAt],
    ['browser step', 'Open the share url in a browser and complete connector approval.'],
    [
      'terminal step',
      options.codeEntry === 'prompt'
        ? 'After the relay is ready, enter the 6-digit approval code in this terminal.'
        : 'The CLI will finalize automatically with the provided 6-digit approval code once the relay is ready.'
    ],
    ['fallback status', options.statusCommand],
    ['fallback approve', options.approveCommand]
  ];
}

function printRelayWaitGuidance(options: {
  requestId: string;
  walletName: string;
  relay: RelayCreateResponse | RelayStatusResponse;
  expiresAt: string;
  codeEntry: 'prompt' | 'provided';
  statusCommand: string;
  approveCommand: string;
}): void {
  if (shouldJsonOutput()) return;

  for (const [label, value] of buildRelayWaitGuidanceLines(options)) {
    humanLine(label, value);
  }
}

async function buildRelayStatusFollowUp(options: {
  relay: RelayStatusResponse;
  relayUrl: string;
}): Promise<{
  nextAction: string;
  recommendedCommands: Record<string, string>;
  note?: string;
}> {
  if (options.relay.status === 'expired') {
    return await buildRelayExpiredRecoveryCommands({
      walletName: options.relay.request?.walletName,
      relayUrl: options.relayUrl,
      paymasterMode: options.relay.request?.requestedPaymasterMode,
      accountKind: options.relay.request?.requestedAccountKind,
      sessionPolicies: options.relay.request?.policies,
      requestCreatedAt: options.relay.request?.createdAt
    });
  }

  if (options.relay.approval_ready) {
    const approve = buildWalletRequestRelayApproveRecommendedCommand(
      options.relay.request_id,
      options.relayUrl
    );
    return {
      nextAction: approve,
      recommendedCommands: {
        status: buildWalletRequestRelayStatusRecommendedCommand(
          options.relay.request_id,
          options.relayUrl
        ),
        approve
      }
    };
  }

  return {
    nextAction: buildWalletRequestRelayStatusRecommendedCommand(
      options.relay.request_id,
      options.relayUrl
    ),
    recommendedCommands: {
      status: buildWalletRequestRelayStatusRecommendedCommand(
        options.relay.request_id,
        options.relayUrl
      )
    }
  };
}

async function buildRelayExpiredRecoveryCommands(options: {
  walletName?: string;
  relayUrl: string;
  paymasterMode?: PaymasterMode;
  accountKind?: AccountKind;
  sessionPolicies?: SessionPolicies;
  requestCreatedAt?: string;
}): Promise<{
  nextAction: string;
  recommendedCommands: Record<string, string>;
  note: string;
}> {
  const relayInspect = buildRelayInspectRecommendedCommand(options.relayUrl);
  const walletName = options.walletName?.trim();

  if (!walletName) {
    return {
      nextAction: relayInspect,
      recommendedCommands: {
        relayInspect
      },
      note:
        'Relay approval expired. Inspect the hosted relay, then reissue the wallet request again.'
    };
  }

  const existingWallet = await loadWalletSession(walletName);
  const reissueRemoteApproval = existingWallet
    ? buildWalletReapproveRemoteRecommendedCommand(walletName, options.relayUrl, {
        sessionPolicies: options.sessionPolicies,
        requestCreatedAt: options.requestCreatedAt
      })
    : buildWalletCreateRemoteRecommendedCommand(
        options.relayUrl,
        options.paymasterMode,
        walletName,
        options.accountKind,
        {
          sessionPolicies: options.sessionPolicies,
          requestCreatedAt: options.requestCreatedAt
        }
      );

  return {
    nextAction: reissueRemoteApproval,
    recommendedCommands: {
      relayInspect,
      reissueRemoteApproval
    },
    note:
      'Relay approval expired. Reissue the remote request. The recovery command preserves any CLI-expressible session-policy flags from the expired request.'
  };
}

function buildRelayApprovalTimeoutError(options: {
  requestId: string;
  walletName?: string;
  relayUrl: string;
  timeoutMs: number;
  intervalMs: number;
}): AgentError {
  const statusCommand = buildWalletRequestRelayStatusRecommendedCommand(
    options.requestId,
    options.relayUrl
  );
  const approveCommand = buildWalletRequestRelayApproveRecommendedCommand(
    options.requestId,
    options.relayUrl
  );

  return new AgentError(
    'RELAY_APPROVAL_TIMEOUT',
    `Timed out waiting for relay approval after ${Math.ceil(options.timeoutMs / 1000)} seconds.`,
    {
      requestId: options.requestId,
      relayUrl: options.relayUrl,
      timeoutMs: options.timeoutMs,
      intervalMs: options.intervalMs,
      retryable: true,
      statusCommand,
      approveCommand,
      relayRecoverySummary: buildRelayRecoverySummary({
        requestId: options.requestId,
        walletName: options.walletName,
        relayUrl: options.relayUrl,
        relayStatus: null,
        approvalReady: null,
        nextAction: statusCommand,
        recommendedCommands: {
          status: statusCommand,
          approve: approveCommand
        }
      }),
      suggestedAction:
        'Check the current relay status, then finalize the wallet approval once approval_ready=true.'
    }
  );
}

async function buildRelayApprovalExpiredError(options: {
  requestId: string;
  relayUrl: string;
  walletName?: string;
  paymasterMode?: PaymasterMode;
  accountKind?: AccountKind;
  sessionPolicies?: SessionPolicies;
  requestCreatedAt?: string;
}): Promise<AgentError> {
  const recovery = await buildRelayExpiredRecoveryCommands({
    walletName: options.walletName,
    relayUrl: options.relayUrl,
    paymasterMode: options.paymasterMode,
    accountKind: options.accountKind,
    sessionPolicies: options.sessionPolicies,
    requestCreatedAt: options.requestCreatedAt
  });

  return new AgentError(
    'RELAY_APPROVAL_EXPIRED',
    `Relay approval expired before the encrypted payload was ready for request ${options.requestId}.`,
    {
      requestId: options.requestId,
      relayUrl: options.relayUrl,
      retryable: true,
      note: recovery.note,
      relayInspectCommand: recovery.recommendedCommands.relayInspect,
      reissueRemoteApprovalCommand: recovery.recommendedCommands.reissueRemoteApproval,
      relayRecoverySummary: buildRelayRecoverySummary({
        requestId: options.requestId,
        walletName: options.walletName,
        relayUrl: options.relayUrl,
        relayStatus: 'expired',
        approvalReady: false,
        nextAction: recovery.nextAction,
        recommendedCommands: recovery.recommendedCommands
      }),
      suggestedAction:
        'Inspect the hosted relay, then reissue the remote approval request.'
    }
  );
}

function buildRelayApprovalNotReadyError(options: {
  requestId: string;
  relayUrl: string;
  status: string;
  approvalReady: boolean;
}): AgentError {
  const statusCommand = buildWalletRequestRelayStatusRecommendedCommand(
    options.requestId,
    options.relayUrl
  );
  const approveCommand = buildWalletRequestRelayApproveRecommendedCommand(
    options.requestId,
    options.relayUrl
  );

  return new AgentError(
    'RELAY_APPROVAL_NOT_READY',
    `Relay approval is not ready yet for request ${options.requestId}.`,
    {
      requestId: options.requestId,
      relayUrl: options.relayUrl,
      status: options.status,
      approvalReady: options.approvalReady,
      retryable: true,
      statusCommand,
      approveCommand,
      relayRecoverySummary: buildRelayRecoverySummary({
        requestId: options.requestId,
        relayUrl: options.relayUrl,
        relayStatus: options.status,
        approvalReady: options.approvalReady,
        nextAction: statusCommand,
        recommendedCommands: {
          status: statusCommand,
          approve: approveCommand
        }
      }),
      suggestedAction:
        'Check the current relay status, then retry approval once approval_ready=true.'
    }
  );
}

function buildRequestListEntryRecommendedCommands(
  walletName: string,
  requestId: string,
  paymasterMode?: PaymasterMode
): {
  show: string;
  afterApproval: string;
  afterApprovalStatus: string;
} {
  return {
    show: buildWalletRequestShowRecommendedCommand(requestId),
    afterApproval: buildTopLevelNextRecommendedCommand(undefined, paymasterMode),
    afterApprovalStatus: buildWalletStatusRecommendedCommand(walletName)
  };
}

function buildRequestListEntryNextAction(
  walletName: string,
  requestId: string
): string {
  return buildRequestListEntryRecommendedCommands(walletName, requestId).show;
}

function buildRelayCreateRequest(walletRequest: WalletRequestRecord): RelayCreateRequest {
  return {
    approval_url: walletRequest.approvalUrl,
    request: {
      requestId: walletRequest.requestId,
      walletName: walletRequest.walletName,
      chain: walletRequest.chain,
      chainId: walletRequest.chainId,
      provider: walletRequest.provider,
      createdAt: walletRequest.createdAt,
      expiresAt: walletRequest.expiresAt,
      connectorUrl: walletRequest.connectorUrl,
      requestedAccountKind: walletRequest.requestedAccountKind,
      requestedPaymasterMode: walletRequest.requestedPaymasterMode,
      requestedSessionScope: walletRequest.requestedSessionScope,
      requestedCapabilities: walletRequest.requestedCapabilities,
      policies: walletRequest.policies,
      sessionPublicKey: walletRequest.sessionPublicKey
    }
  };
}

export async function publishWalletRequestToRelay(
  walletRequest: WalletRequestRecord,
  relayUrl: string
): Promise<Awaited<ReturnType<typeof publishRelayRequest>>> {
  return publishRelayRequest(relayUrl, buildRelayCreateRequest(walletRequest));
}

async function importApprovedWalletSession(
  walletName: string,
  payload: SessionPayload
): Promise<WalletSessionRecord> {
  const existingWallet = await loadWalletSession(walletName);
  const importedWallet = await provider.importSession(walletName, payload);
  const walletRecord = preserveExistingWalletMetadata(importedWallet, existingWallet);
  await saveWalletSession(walletRecord);
  return walletRecord;
}

export async function createWalletReapprovalRequest(options: {
  walletRecord: WalletSessionRecord;
  connectorUrl?: string;
  paymasterMode?: PaymasterMode;
  sessionPreset?: string;
  sessionHours?: string;
  allowTransferTo?: string[];
  allowContract?: string[];
  disallowTransfers?: boolean;
  disallowContractCalls?: boolean;
}): Promise<WalletRequestRecord> {
  const config = await loadProjectConfig();
  const connectorUrl =
    options.connectorUrl ||
    options.walletRecord.sessionPayload?.connectorUrl ||
    config?.connectorUrl ||
    'http://localhost:4444';
  const policies = buildRequestedSessionPolicies(
    {
      sessionPreset: options.sessionPreset,
      sessionHours: options.sessionHours,
      allowTransferTo: options.allowTransferTo,
      allowContract: options.allowContract,
      disallowTransfers: options.disallowTransfers,
      disallowContractCalls: options.disallowContractCalls
    },
    options.walletRecord.sessionPayload?.permissions
  );

  await loadPendingWalletRequests();

  const request = await provider.createSessionRequest({
    walletName: options.walletRecord.walletName,
    chain: options.walletRecord.chain,
    connectorUrl,
    accountKind: displayAccountKind(options.walletRecord) as AccountKind,
    paymasterMode: options.paymasterMode || (displayPaymasterMode(options.walletRecord) as PaymasterMode),
    policies
  });

  await saveWalletRequest(request);
  return request;
}

function ensureSessionPayload(value: unknown): SessionPayload {
  if (!isRecord(value)) {
    throw new Error('Approved callback payload must include a payload object.');
  }

  return value as unknown as SessionPayload;
}

function requestStatusLabel(request: WalletRequestRecord): 'pending' | 'expired' {
  return isRequestExpired(request.expiresAt) ? 'expired' : 'pending';
}

function formatWalletRequestSummary(request: WalletRequestRecord): string {
  return `${request.requestId}  ${request.walletName}  ${request.requestedAccountKind}  ${request.chain} (${request.chainId})  ${requestStatusLabel(request)}  expires=${request.expiresAt}`;
}

async function loadPendingWalletRequests(): Promise<{
  requests: WalletRequestRecord[];
  removedExpiredRequestIds: string[];
}> {
  const requestIds = await listWalletRequestIds();
  const requests: WalletRequestRecord[] = [];
  const removedExpiredRequestIds: string[] = [];

  for (const requestId of requestIds) {
    const request = await loadWalletRequest(requestId);
    if (!request) continue;

    if (isRequestExpired(request.expiresAt)) {
      await deleteWalletRequest(request.requestId);
      removedExpiredRequestIds.push(request.requestId);
      continue;
    }

    requests.push(request);
  }

  requests.sort((left, right) => left.createdAt.localeCompare(right.createdAt));

  return {
    requests,
    removedExpiredRequestIds
  };
}

async function requireActiveWalletRequest(requestId: string): Promise<WalletRequestRecord> {
  const request = await requireWalletRequest(requestId);
  if (!isRequestExpired(request.expiresAt)) {
    return request;
  }

  await deleteWalletRequest(request.requestId);
  throw new Error(`Wallet request has expired and was removed from local storage: ${requestId}`);
}

function assertApprovedPayloadMatchesRequest(
  payload: SessionPayload,
  walletRequest: Awaited<ReturnType<typeof requireWalletRequest>>
): void {
  if (payload.chain !== walletRequest.chain || payload.chainId !== walletRequest.chainId) {
    throw new Error('Approved callback payload does not match the requested chain.');
  }

  if (payload.account?.kind !== walletRequest.requestedAccountKind) {
    throw new Error('Approved callback payload does not match the requested account kind.');
  }

  const paymasterMode = payload.paymaster?.mode || 'none';
  if (paymasterMode !== walletRequest.requestedPaymasterMode) {
    throw new Error('Approved callback payload does not match the requested paymaster mode.');
  }

  if (payload.sessionPublicKey !== walletRequest.sessionPublicKey) {
    throw new Error('Approved callback payload does not match the active session request.');
  }
}

function decryptApprovedPayloadForWalletRequest(
  walletRequest: WalletRequestRecord,
  encryptedPayload: EncryptedPayload,
  code: string
): SessionPayload {
  if (!walletRequest.sessionSecretKey) {
    throw new Error(
      `Stored wallet request is missing the session secret needed to decrypt encrypted approval data: ${walletRequest.requestId}`
    );
  }

  return decryptSession(
    encryptedPayload,
    hexToBytes(stripHexPrefix(walletRequest.sessionSecretKey)),
    code,
    walletRequest.requestId
  );
}

async function fetchEncryptedRelayApprovalPayload(
  relayUrl: string,
  requestId: string,
  options?: {
    wait?: boolean;
    timeoutMs?: number;
    intervalMs?: number;
  }
): Promise<EncryptedPayload> {
  if (options?.wait) {
    const relay = await waitForRelayApprovalReady(relayUrl, requestId, {
      timeoutMs: options.timeoutMs ?? 600_000,
      intervalMs: options.intervalMs ?? 2_000
    });
    if (!relay.approval_ready) {
      throw await buildRelayApprovalExpiredError({
        requestId,
        relayUrl
      });
    }
  }

  const approval = await fetchRelayApproval(relayUrl, requestId);
  if (!approval.approval_ready || !approval.encrypted_payload) {
    throw buildRelayApprovalNotReadyError({
      requestId,
      relayUrl,
      status: approval.status,
      approvalReady: approval.approval_ready
    });
  }

  return approval.encrypted_payload;
}

async function finalizePublishedRelayWalletRequest(options: {
  walletRequest: WalletRequestRecord;
  relayUrl: string;
  code?: string;
  promptCode: boolean;
  timeoutMs: number;
  intervalMs: number;
  syncProvider?: Pick<ZkSyncWalletProvider, 'inspectWallet' | 'call'>;
}): Promise<{
  payload: SessionPayload;
  walletRecord: WalletSessionRecord;
  sync: WalletApprovalAutoSyncSummary;
}> {
  let encryptedPayload: EncryptedPayload;
  try {
    encryptedPayload = await fetchEncryptedRelayApprovalPayload(
      options.relayUrl,
      options.walletRequest.requestId,
      {
        wait: true,
        timeoutMs: options.timeoutMs,
        intervalMs: options.intervalMs
      }
    );
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.startsWith('Timed out waiting for relay approval after ')
    ) {
      throw buildRelayApprovalTimeoutError({
        requestId: options.walletRequest.requestId,
        walletName: options.walletRequest.walletName,
        relayUrl: options.relayUrl,
        timeoutMs: options.timeoutMs,
        intervalMs: options.intervalMs
      });
    }

    if (error instanceof AgentError && error.code === 'RELAY_APPROVAL_EXPIRED') {
      throw await buildRelayApprovalExpiredError({
        requestId: options.walletRequest.requestId,
        walletName: options.walletRequest.walletName,
        relayUrl: options.relayUrl,
        paymasterMode: options.walletRequest.requestedPaymasterMode,
        accountKind: options.walletRequest.requestedAccountKind,
        sessionPolicies: options.walletRequest.policies,
        requestCreatedAt: options.walletRequest.createdAt
      });
    }

    throw error;
  }
  const code = options.code || (options.promptCode ? await readApprovalCodeFromStdin() : undefined);
  if (!code) {
    throw new Error('Missing relay approval code.');
  }
  const payload = decryptApprovedPayloadForWalletRequest(
    options.walletRequest,
    encryptedPayload,
    code
  );
  assertApprovedPayloadMatchesRequest(payload, options.walletRequest);
  const walletRecord = await importApprovedWalletSession(options.walletRequest.walletName, payload);
  await deleteWalletRequest(options.walletRequest.requestId);
  const synced = await tryAutoSyncApprovedWallet({
    walletRecord,
    syncProvider: options.syncProvider
  });

  return {
    payload,
    walletRecord: synced.walletRecord,
    sync: synced.sync
  };
}

function writeLocalApprovalJson(
  response: ServerResponse,
  statusCode: number,
  payload: unknown
): void {
  response.statusCode = statusCode;
  response.setHeader('Connection', 'close');
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.end(JSON.stringify(payload, null, 2));
}

async function closeLocalApprovalServer(server: ReturnType<typeof createServer>): Promise<void> {
  if (!server.listening) return;

  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });

    server.closeIdleConnections?.();
    server.closeAllConnections?.();
  });
}

async function readLocalApprovalBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  return new Promise<unknown>((resolve, reject) => {
    request.on('data', (chunk: Buffer | string) => {
      const normalized = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += normalized.length;
      if (totalBytes > LOCAL_APPROVAL_BODY_LIMIT_BYTES) {
        reject(new Error('Approved callback body is too large.'));
        request.destroy();
        return;
      }

      chunks.push(normalized);
    });

    request.on('end', () => {
      try {
        const body = Buffer.concat(chunks).toString('utf8').trim();
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(error);
      }
    });

    request.on('error', reject);
  });
}

interface LocalApprovalListenerOptions {
  host: string;
  requestedPort: number;
  timeoutSeconds: number;
}

function parsePositiveIntegerOption(
  value: string | undefined,
  flag: string,
  fallback: number
): number {
  const parsed = Number.parseInt(value || String(fallback), 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${flag} must be a positive integer`);
  }

  return parsed;
}

interface RelayWaitOptions {
  relayUrl: string;
  code?: string;
  promptCode: boolean;
  timeoutMs: number;
  intervalMs: number;
}

function normalizeApprovalCode(code: string, flag = '--code'): string {
  const trimmed = code.trim();
  if (!/^\d{6}$/.test(trimmed)) {
    throw new Error(`${flag} must be a 6-digit approval code.`);
  }

  return trimmed;
}

function resolveRelayWaitOptions(options: {
  relayUrl?: string;
  waitRelay?: boolean;
  code?: string;
  promptCode?: boolean;
  awaitLocal?: boolean;
  timeoutSeconds?: string;
  intervalMs?: string;
}): RelayWaitOptions | undefined {
  if (!options.waitRelay) {
    if (options.code?.trim()) {
      throw new Error('--code is only supported together with --wait-relay.');
    }
    if (options.promptCode) {
      throw new Error('--prompt-code is only supported together with --wait-relay.');
    }
    return undefined;
  }

  if (options.awaitLocal) {
    throw new Error('--wait-relay cannot be combined with --await-local.');
  }
  if (!options.relayUrl?.trim()) {
    throw new Error('--wait-relay requires --relay-url <url>.');
  }
  if (options.code?.trim() && options.promptCode) {
    throw new Error('--code and --prompt-code cannot be used together.');
  }
  if (!options.code?.trim() && !options.promptCode) {
    throw new Error('--wait-relay requires either --code <6-digit-code> or --prompt-code.');
  }

  return {
    relayUrl: options.relayUrl.trim(),
    code: options.code?.trim() ? normalizeApprovalCode(options.code) : undefined,
    promptCode: Boolean(options.promptCode),
    timeoutMs: parsePositiveIntegerOption(options.timeoutSeconds, '--timeout-seconds', 600) * 1000,
    intervalMs: parsePositiveIntegerOption(options.intervalMs, '--interval-ms', 2000)
  };
}

async function readApprovalCodeFromStdin(): Promise<string> {
  const prompt =
    process.stdin.isTTY && !shouldJsonOutput()
      ? 'Enter the 6-digit relay approval code: '
      : '';
  const output =
    process.stdin.isTTY && !shouldJsonOutput()
      ? process.stderr
      : undefined;
  const rl = createInterface({
    input: process.stdin,
    output,
    terminal: Boolean(process.stdin.isTTY && output?.isTTY)
  });

  try {
    return normalizeApprovalCode(await rl.question(prompt));
  } finally {
    rl.close();
  }
}

export function resolveLocalApprovalListenerOptions(options: {
  host?: string;
  port?: string;
  timeoutSeconds?: string;
}): LocalApprovalListenerOptions {
  const host = (options.host || '127.0.0.1').trim();
  if (!host) {
    throw new Error('--host must not be empty');
  }

  const requestedPort = Number.parseInt(options.port || '0', 10);
  if (!Number.isInteger(requestedPort) || requestedPort < 0 || requestedPort > 65535) {
    throw new Error('--port must be an integer between 0 and 65535');
  }

  const timeoutSeconds = parsePositiveIntegerOption(options.timeoutSeconds, '--timeout-seconds', 600);

  return {
    host,
    requestedPort,
    timeoutSeconds
  };
}

function buildCallbackUrl(host: string, port: number): URL {
  const callbackUrl = new URL('http://127.0.0.1');
  callbackUrl.hostname = host;
  callbackUrl.port = String(port);
  callbackUrl.pathname = '/approve';
  callbackUrl.search = '';
  callbackUrl.hash = '';
  return callbackUrl;
}

export async function awaitLocalWalletApproval(options: {
  walletRequest: WalletRequestRecord;
  walletName: string;
  host: string;
  requestedPort: number;
  timeoutSeconds: number;
  syncProvider?: Pick<ZkSyncWalletProvider, 'inspectWallet' | 'call'>;
}): Promise<{
  walletRecord: WalletSessionRecord;
  payload: SessionPayload;
  callbackUrl: string;
  approvalUrl: string;
  sync: WalletApprovalAutoSyncSummary;
}> {
  const { walletRequest, walletName, host, requestedPort, timeoutSeconds } = options;

  assertRequestActive(walletRequest.expiresAt);

  const server = createServer();
  let settled = false;

  const completion = new Promise<{
    walletRecord: WalletSessionRecord;
    payload: SessionPayload;
  }>((resolve, reject) => {
    server.on('error', reject);

    server.on('request', (requestMessage, response) => {
      void (async () => {
        if (requestMessage.method === 'OPTIONS') {
          writeLocalApprovalJson(response, 204, {});
          return;
        }

        const requestUrl = new URL(requestMessage.url || '/', 'http://127.0.0.1');
        if (requestUrl.pathname !== '/approve') {
          writeLocalApprovalJson(response, 404, {
            ok: false,
            error: 'Local approval callback endpoint not found.'
          });
          return;
        }

        if (requestMessage.method !== 'POST') {
          writeLocalApprovalJson(response, 405, {
            ok: false,
            error: 'Local approval callback only accepts POST.'
          });
          return;
        }

        if (settled) {
          writeLocalApprovalJson(response, 409, {
            ok: false,
            error: 'This local approval listener has already completed.'
          });
          return;
        }

        try {
          assertRequestActive(walletRequest.expiresAt);
          const body = await readLocalApprovalBody(requestMessage);
          if (!isRecord(body)) {
            throw new Error('Approved callback body must be a JSON object.');
          }

          const callbackRequestId =
            typeof body.requestId === 'string' ? body.requestId : undefined;
          if (callbackRequestId && callbackRequestId !== walletRequest.requestId) {
            throw new Error('Approved callback requestId does not match the active wallet request.');
          }

          const payload = ensureSessionPayload(body.payload);
          assertApprovedPayloadMatchesRequest(payload, walletRequest);

          const walletRecord = await importApprovedWalletSession(walletName, payload);
          await deleteWalletRequest(walletRequest.requestId);
          settled = true;

          writeLocalApprovalJson(response, 200, {
            ok: true,
            requestId: walletRequest.requestId,
            wallet: sanitizeWalletRecord(walletRecord)
          });

          resolve({ walletRecord, payload });
        } catch (error) {
          const errorPayload = formatErrorPayload(error);
          writeLocalApprovalJson(response, 400, errorPayload);
        }
      })();
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.listen(requestedPort, host, () => resolve());
    server.once('error', reject);
  });

  const addressInfo = server.address();
  if (!addressInfo || typeof addressInfo === 'string') {
    server.close();
    throw new Error('Failed to resolve local approval listener address.');
  }

  const callbackUrl = buildCallbackUrl(host, (addressInfo as AddressInfo).port);
  const approvalUrl = new URL(walletRequest.approvalUrl);
  approvalUrl.searchParams.set('callbackUrl', callbackUrl.toString());

  if (!shouldJsonOutput()) {
    humanLine('status', 'Waiting for local connector approval');
    humanLine('request', walletRequest.requestId);
    humanLine('wallet', walletName);
    humanLine('callback', callbackUrl.toString());
    humanLine('approval url', approvalUrl.toString());
    humanLine('expires', walletRequest.expiresAt);
  }

  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;

  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutHandle = setTimeout(() => {
        if (!settled) {
          settled = true;
          server.close();
        }

        reject(
          new Error(
            `Timed out waiting for local connector approval after ${timeoutSeconds} seconds.`
          )
        );
      }, timeoutSeconds * 1000);
    });

    const { walletRecord, payload } = await Promise.race([completion, timeoutPromise]);
    const synced = await tryAutoSyncApprovedWallet({
      walletRecord,
      syncProvider: options.syncProvider
    });
    return {
      walletRecord: synced.walletRecord,
      payload,
      callbackUrl: callbackUrl.toString(),
      approvalUrl: approvalUrl.toString(),
      sync: synced.sync
    };
  } finally {
    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
    }
    await closeLocalApprovalServer(server);
  }
}

async function printWalletList(): Promise<void> {
  const names = await listWalletNames();
  const wallets: WalletSessionRecord[] = [];
  for (const name of names) {
    const wallet = await loadWalletSession(name);
    if (wallet) wallets.push(wallet);
  }

  if (shouldJsonOutput()) {
    printResult([], {
      ok: true,
      wallets: wallets.map((wallet) => sanitizeWalletRecord(wallet)),
      recommendedCommands:
        wallets.length === 0
          ? {
              createWallet: buildWalletCreateRecommendedCommand()
            }
          : undefined,
      walletRecommendations: wallets.map((wallet) => ({
        walletName: wallet.walletName,
        nextAction: buildWalletFollowUpNextAction(wallet),
        recommendedCommands: buildWalletFollowUpRecommendedCommands(wallet)
      }))
    });
    return;
  }

  if (wallets.length === 0) {
    printResult(
      [
        ['status', 'No wallets stored'],
        ['next', buildWalletCreateRecommendedCommand()]
      ],
      { ok: true, wallets: [] }
    );
    return;
  }

  for (const wallet of wallets) {
    process.stdout.write(`${formatWalletSummary(wallet)}\n`);
    for (const [label, value] of walletFollowUpLines(wallet)) {
      process.stdout.write(`  ${label}: ${value}\n`);
    }
  }
}

async function printWalletRequestList(): Promise<void> {
  const { requests, removedExpiredRequestIds } = await loadPendingWalletRequests();

  if (shouldJsonOutput()) {
    printResult([], {
      ok: true,
      requests: requests.map((request) => sanitizeWalletRequestRecord(request)),
      removedExpiredRequestIds,
      recommendedCommands:
        requests.length === 0
          ? {
              createWallet: buildWalletCreateRecommendedCommand()
            }
          : undefined,
      requestRecommendations: requests.map((request) => ({
        requestId: request.requestId,
        walletName: request.walletName,
        nextAction: buildRequestListEntryNextAction(request.walletName, request.requestId),
        recommendedCommands: buildRequestListEntryRecommendedCommands(
          request.walletName,
          request.requestId,
          request.requestedPaymasterMode
        )
      }))
    });
    return;
  }

  if (requests.length === 0) {
    printResult(
      [
        ['status', 'No pending wallet requests'],
        ...(removedExpiredRequestIds.length > 0
          ? [['expired removed', String(removedExpiredRequestIds.length)] as [string, string]]
          : []),
        ['next', 'zk-agent wallet create --await-local']
      ],
      { ok: true, requests: [], removedExpiredRequestIds }
    );
    return;
  }

  for (const request of requests) {
    process.stdout.write(`${formatWalletRequestSummary(request)}\n`);
    process.stdout.write(
      `  show: ${buildWalletRequestShowRecommendedCommand(request.requestId)}\n`
    );
  }

  if (removedExpiredRequestIds.length > 0) {
    process.stdout.write(`expired removed: ${removedExpiredRequestIds.length}\n`);
  }
}

async function printBuiltinSmartAccountProfiles(): Promise<void> {
  const profiles = listBuiltinSmartAccountProfiles();

  if (shouldJsonOutput()) {
    printResult([], { ok: true, profiles });
    return;
  }

  profiles.forEach((profile, index) => {
    for (const [label, value] of profileDetailLines(profile)) {
      process.stdout.write(`${label}: ${value}\n`);
    }

    if (index < profiles.length - 1) {
      process.stdout.write('\n');
    }
  });
}

export function createWalletCommand(deps?: Partial<WalletCommandDeps>): Command {
  const resolvedDeps = resolveWalletCommandDeps(deps);
  const wallet = new Command('wallet').description(
    'Create, inspect, and recover local-first wallet sessions'
  );
  const request = new Command('request').description('Inspect and finalize pending wallet requests');
  const signer = new Command('signer').description(
    'Inspect and manage the stored local execution signer for a wallet'
  );
  const smartAccount = new Command('smart-account').description(
    'Predict and deploy zkSync smart-account contracts from a supplied artifact or built-in profile'
  );
  const sedLite = new Command('sed-lite').description(
    'Inspect and manage the SED modular smart-account profile'
  );
  const nativeCapHook = new Command('native-cap-hook').description(
    'Inspect and manage the first SED Lite validation-hook policy: native per-transaction spend caps'
  );
  const targetAllowlistHook = new Command('target-allowlist-hook').description(
    'Inspect and manage the SED Lite validation-hook policy that restricts transactions to an allowlisted target set'
  );
  const selectorAllowlistHook = new Command('selector-allowlist-hook').description(
    'Inspect and manage the SED Lite validation-hook policy that restricts contract calls to allowlisted target and selector pairs'
  );
  const dailySpendLimit = new Command('daily-spend-limit').description(
    'Read and update the native-token daily spend limit used by the built-in daily-spend-limit smart-account profile'
  );
  const paymaster = new Command('paymaster').description(
    'Manage saved paymaster defaults for stored wallets'
  );

  wallet.addHelpText(
    'after',
    [
      '',
      'Wallet surface:',
      '  Use this layer when the blocker is specifically wallet approval, signer state, or session recovery.',
      '  If the CLI still needs to decide whether the problem is setup, wallet readiness, or workflow continuation, start with `zk-agent next` or `zk-agent doctor`.',
      '',
      '  Start here by question:',
      '    create        -> first local-first bootstrap when no wallet session exists yet',
      '    reapprove     -> the wallet exists but approval/session access must be refreshed',
      '    signer attach -> approval still exists but local write readiness is missing',
      '    status / next -> the blocker is clearly wallet-scoped but the exact repair step is still unclear',
      '    suite         -> wallet readiness is already clear and the question is broader than wallet recovery',
      '',
      '  First local-first bootstrap:',
      '    zk-agent wallet create --await-local',
      '    zk-agent next',
      '',
      '  Repair an existing wallet session:',
      '    zk-agent wallet reapprove --name main --await-local',
      '    zk-agent next',
      '',
      '  Repair signer-only local execution state:',
      '    zk-agent wallet signer attach --name main --private-key <hex>',
      '    zk-agent next',
      '',
      '  Wallet-scoped diagnosis:',
      '    zk-agent wallet status --name main',
      '    zk-agent wallet next --name main',
      '',
      '  Switch to the packaged catalog after wallet readiness:',
      '    zk-agent suite',
      '',
      '  Hosted remote approval only when the browser is remote:',
      '    zk-agent relay inspect --relay-url <url>',
      '    zk-agent wallet create --relay-url <url> --wait-relay --prompt-code',
      '    zk-agent wallet reapprove --name main --relay-url <url> --wait-relay --prompt-code',
      '    zk-agent next',
      '    Use this only when the browser is not colocated with the terminal.'
    ].join('\n')
  );

  request.addHelpText(
    'after',
    [
      '',
      'Wallet request path:',
      '  Colocated browser + terminal:',
      '    zk-agent wallet request await-local --request-id <id>',
      '',
      '  Remote relay completion:',
      '    zk-agent wallet request relay-publish --request-id <id> --relay-url <url>',
      '    zk-agent wallet request relay-status --request-id <id> --relay-url <url> --wait',
      '    zk-agent wallet request approve --request-id <id> --relay-url <url> --code <code> --wait',
      '',
      '  If relay-status returns status = expired:',
      '    zk-agent relay inspect --relay-url <url>',
      '    zk-agent wallet create|reapprove --relay-url <url> --wait-relay --prompt-code'
    ].join('\n')
  );

  signer.addHelpText(
    'after',
    [
      '',
      'Wallet signer path:',
      '  Inspect the stored local execution signer state:',
      '    zk-agent wallet signer show --name main',
      '',
      '  Attach a local execution signer without rebuilding approval metadata:',
      '    zk-agent wallet signer attach --name main --private-key <hex>',
      '',
      '  Remove the stored local execution signer:',
      '    zk-agent wallet signer remove --name main'
    ].join('\n')
  );

  smartAccount.addHelpText(
    'after',
    [
      '',
      'Smart-account path:',
      '  Predict from a built-in profile:',
      '    zk-agent wallet smart-account predict --name main --profile sed-lite',
      '',
      '  Deploy and persist the new execution address:',
      '    zk-agent wallet smart-account deploy --name main --profile sed-lite',
      '',
      '  Inspect or update built-in SED behaviors after deployment:',
      '    zk-agent wallet smart-account sed-lite hooks --name main',
      '    zk-agent wallet smart-account daily-spend-limit show --name main'
    ].join('\n')
  );

  wallet
    .command('create')
    .description('Create a zkSync wallet session request and connector approval URL')
    .option('--name <name>', 'Wallet name', 'main')
    .option('--chain <chain>', 'Chain key or chain id')
    .option(
      '--session-preset <preset>',
      'Session policy preset: full-access, transfer-only, contract-only, or readonly'
    )
    .option(
      '--session-hours <hours>',
      'Approved session lifetime in hours (default: 24)'
    )
    .option(
      '--allow-transfer-to <address>',
      'Allow session transfers only to this recipient address; repeatable',
      collectOptionValue,
      []
    )
    .option(
      '--allow-contract <address>',
      'Allow session contract calls only to this target address; repeatable',
      collectOptionValue,
      []
    )
    .option('--disallow-transfers', 'Disable transfer capability for the approved session')
    .option(
      '--disallow-contract-calls',
      'Disable contract-call capability for the approved session'
    )
    .option('--connector-url <url>', 'Connector UI base URL override')
    .option('--relay-url <url>', 'Relay server base URL for immediate remote approval publishing')
    .option('--account-kind <kind>', 'Requested account kind', 'smart-account')
    .option('--paymaster-mode <mode>', 'Requested paymaster mode', 'none')
    .option('--await-local', 'Immediately wait for a local connector approval callback')
    .option('--wait-relay', 'Wait for relay approval readiness and finalize from the same command (requires --relay-url and either --code or --prompt-code)')
    .option('--code <code>', '6-digit relay approval code used together with --wait-relay')
    .option('--prompt-code', 'Read the 6-digit relay approval code from stdin after the relay approval is ready')
    .option('--host <host>', 'Loopback host to bind when using --await-local', '127.0.0.1')
    .option('--port <port>', 'Loopback port to bind when using --await-local (0 = choose a free port)', '0')
    .option('--timeout-seconds <seconds>', 'How long to wait when using --await-local or --wait-relay', '600')
    .option('--interval-ms <milliseconds>', 'How often to poll relay status while using --wait-relay', '2000')
    .addHelpText(
      'after',
      [
        '',
        'Default wallet-create path:',
        '  Keep `--await-local` as the local-first baseline when the browser and terminal are colocated.',
        '',
        '  Fresh bootstrap:',
        '    zk-agent next',
        '    zk-agent wallet create --await-local',
        '    zk-agent next',
        '',
        '  Remote-browser fallback:',
        '    zk-agent relay inspect --relay-url <url>',
        '    zk-agent wallet create --relay-url <url> --wait-relay --prompt-code',
        '    zk-agent next',
        '',
        'Environment note:',
        '  No custom .env is required to create the wallet request itself.',
        '  Add RPC env vars later, before live reads or broadcasts.'
      ].join('\n')
    )
    .action(
      async (options: {
        name: string;
        chain?: string;
        sessionPreset?: string;
        sessionHours?: string;
        allowTransferTo?: string[];
        allowContract?: string[];
        disallowTransfers?: boolean;
        disallowContractCalls?: boolean;
        connectorUrl?: string;
        relayUrl?: string;
        accountKind?: 'eoa' | 'smart-account' | 'session-key';
        paymasterMode?: 'none' | 'sponsored' | 'approval-based';
        awaitLocal?: boolean;
        waitRelay?: boolean;
        code?: string;
        promptCode?: boolean;
        host?: string;
        port?: string;
        timeoutSeconds?: string;
        intervalMs?: string;
      }) => {
      const config = await loadProjectConfig();
      const chain = options.chain || config?.defaultChain || DEFAULT_TESTNET_CHAIN;
      const connectorUrl = options.connectorUrl || config?.connectorUrl || 'http://localhost:4444';

      await loadPendingWalletRequests();
      const policies = buildRequestedSessionPolicies(options);

      const request = await provider.createSessionRequest({
        walletName: options.name,
        chain,
        connectorUrl,
        accountKind: options.accountKind,
        paymasterMode: options.paymasterMode,
        policies
      });

      await saveWalletRequest(request);
      const relayWaitOptions = resolveRelayWaitOptions(options);

      if (options.awaitLocal) {
        const listenerOptions = resolveLocalApprovalListenerOptions(options);
        const { walletRecord, payload, callbackUrl, approvalUrl, sync } =
          await awaitLocalWalletApproval({
            walletRequest: request,
            walletName: request.walletName,
            syncProvider: resolvedDeps.provider,
            ...listenerOptions
          });

        printResult(
          buildWalletApprovalLines(
            'Wallet request created and approved via local connector callback',
            request.requestId,
            walletRecord
          ),
          {
            ok: true,
            walletRequestId: request.requestId,
            request: sanitizeWalletRequestRecord(request),
            payload: sanitizeSessionPayload(payload),
            wallet: sanitizeWalletRecord(walletRecord),
            callbackUrl,
            approvalUrl,
            sync,
            nextAction: buildWalletFollowUpNextAction(walletRecord),
            recommendedCommands: buildWalletFollowUpRecommendedCommands(walletRecord)
          }
        );
        return;
      }

      const relay = options.relayUrl
        ? await publishWalletRequestToRelay(request, options.relayUrl)
        : undefined;

      if (relayWaitOptions) {
        if (relay) {
          printRelayWaitGuidance({
            requestId: request.requestId,
            walletName: request.walletName,
            relay,
            expiresAt: request.expiresAt,
            codeEntry: relayWaitOptions.promptCode ? 'prompt' : 'provided',
            statusCommand: buildWalletRequestRelayStatusRecommendedCommand(
              request.requestId,
              relayWaitOptions.relayUrl
            ),
            approveCommand: buildWalletRequestRelayApproveRecommendedCommand(
              request.requestId,
              relayWaitOptions.relayUrl
            )
          });
        }
        const { payload, walletRecord, sync } = await finalizePublishedRelayWalletRequest({
          walletRequest: request,
          syncProvider: resolvedDeps.provider,
          ...relayWaitOptions
        });

        printResult(
          buildWalletApprovalLines(
            'Wallet request created, relay approval received, and wallet imported',
            request.requestId,
            walletRecord
          ),
          {
            ok: true,
            approvalSource: 'relay-url',
            walletRequestId: request.requestId,
            request: sanitizeWalletRequestRecord(request),
            payload: sanitizeSessionPayload(payload),
            wallet: sanitizeWalletRecord(walletRecord),
            relay,
            ...relayOutputAliases(relay),
            sync,
            nextAction: buildWalletFollowUpNextAction(walletRecord),
            recommendedCommands: buildWalletFollowUpRecommendedCommands(walletRecord)
          }
        );
        return;
      }

      const recommendedCommands = buildPendingRequestRecommendedCommands(
        request.walletName,
        request.requestId,
        options.relayUrl,
        request.requestedPaymasterMode
      );
      const nextAction = buildPendingRequestNextAction(recommendedCommands);
      const relayRecoverySummary =
        relay && recommendedCommands.relayStatus && recommendedCommands.relayApprove
          ? buildRelayRecoverySummary({
              requestId: request.requestId,
              walletName: request.walletName,
              relayUrl: options.relayUrl as string,
              relayStatus: relay.status,
              approvalReady: null,
              nextAction,
              recommendedCommands: {
                status: recommendedCommands.relayStatus,
                approve: recommendedCommands.relayApprove
              },
              relay
            })
          : undefined;

      printResult(
        [
          ['wallet', request.walletName],
          ['chain', `${request.chain} (${request.chainId})`],
          ['account', request.requestedAccountKind],
          ['paymaster', request.requestedPaymasterMode],
          ...sessionPolicyLines(request.policies),
          ['request', request.requestId],
          ['approval url', request.approvalUrl],
          ...(relay
            ? [
                ['share url', relay.share_url] as [string, string],
                ['status url', relay.status_url] as [string, string],
                ['share-link base', relay.share_url.replace(/\/[^/]+$/, '')] as [string, string],
                ['status api base', relay.status_url.replace(/\/[^/]+$/, '')] as [string, string]
              ]
            : []),
          ['expires', request.expiresAt],
          ['next local', buildWalletRequestAwaitLocalRecommendedCommand(request.requestId)],
          ...(relay
            ? [
                [
                  'next relay status',
                  recommendedCommands.relayStatus as string
                ] as [string, string],
                [
                  'next relay approve',
                  recommendedCommands.relayApprove as string
                ] as [string, string]
              ]
            : [['next remote', recommendedCommands.approve] as [string, string]]),
          ['after approval', recommendedCommands.afterApproval],
          ['after approval status', recommendedCommands.afterApprovalStatus],
          [
            'note',
            relay
              ? 'Request was published to the relay. Send the share URL to the browser approver, then finalize from the CLI with wallet request approve --relay-url.'
              : 'Use the local await-local path for a colocated browser + terminal flow, or approve in the connector and then finalize with wallet request approve.'
          ]
        ],
        {
          ok: true,
          walletName: request.walletName,
          requestId: request.requestId,
          walletRequestId: request.requestId,
          approvalUrl: request.approvalUrl,
          relay,
          ...relayOutputAliases(relay),
          relayRecoverySummary,
          expiresAt: request.expiresAt,
          chain: request.chain,
          chainId: request.chainId,
          accountKind: request.requestedAccountKind,
          paymasterMode: request.requestedPaymasterMode,
          capabilities: request.requestedCapabilities,
          sessionScope: request.requestedSessionScope,
          nextAction,
          recommendedCommands
        }
      );
      }
    );

  wallet
    .command('reapprove')
    .description('Request a fresh connector approval for an existing wallet so it can regain or rotate its stored session')
    .option('--name <name>', 'Wallet name', 'main')
    .option(
      '--session-preset <preset>',
      'Session policy preset: full-access, transfer-only, contract-only, or readonly'
    )
    .option(
      '--session-hours <hours>',
      'Approved session lifetime in hours (default: keep the current stored session value, or 24 when missing)'
    )
    .option(
      '--allow-transfer-to <address>',
      'Replace the stored transfer allowlist with this recipient address; repeatable',
      collectOptionValue,
      []
    )
    .option(
      '--allow-contract <address>',
      'Replace the stored contract-call allowlist with this target address; repeatable',
      collectOptionValue,
      []
    )
    .option('--disallow-transfers', 'Disable transfer capability for the approved session')
    .option(
      '--disallow-contract-calls',
      'Disable contract-call capability for the approved session'
    )
    .option('--connector-url <url>', 'Connector UI base URL override')
    .option('--relay-url <url>', 'Relay server base URL for immediate remote approval publishing')
    .option('--await-local', 'Immediately wait for a local connector approval callback')
    .option('--wait-relay', 'Wait for relay approval readiness and finalize from the same command (requires --relay-url and either --code or --prompt-code)')
    .option('--code <code>', '6-digit relay approval code used together with --wait-relay')
    .option('--prompt-code', 'Read the 6-digit relay approval code from stdin after the relay approval is ready')
    .option('--host <host>', 'Loopback host to bind when using --await-local', '127.0.0.1')
    .option('--port <port>', 'Loopback port to bind when using --await-local (0 = choose a free port)', '0')
    .option('--timeout-seconds <seconds>', 'How long to wait when using --await-local or --wait-relay', '600')
    .option('--interval-ms <milliseconds>', 'How often to poll relay status while using --wait-relay', '2000')
    .addHelpText(
      'after',
      [
        '',
        'Default wallet-reapprove path:',
        '  Use this when the wallet already exists locally but its approval/session must be refreshed.',
        '',
        '  Colocated browser + terminal:',
        '    zk-agent wallet reapprove --name main --await-local',
        '    zk-agent next',
        '',
        '  Remote-browser fallback:',
        '    zk-agent relay inspect --relay-url <url>',
        '    zk-agent wallet reapprove --name main --relay-url <url> --wait-relay --prompt-code',
        '    zk-agent next',
        '',
        'Environment note:',
        '  No custom .env is required to create the reapproval request itself.',
        '  Add RPC env vars later, before live reads or broadcasts.'
      ].join('\n')
    )
    .action(
      async (options: {
        name: string;
        sessionPreset?: string;
        sessionHours?: string;
        allowTransferTo?: string[];
        allowContract?: string[];
        disallowTransfers?: boolean;
        disallowContractCalls?: boolean;
        connectorUrl?: string;
        relayUrl?: string;
        awaitLocal?: boolean;
        waitRelay?: boolean;
        code?: string;
        promptCode?: boolean;
        host?: string;
        port?: string;
        timeoutSeconds?: string;
        intervalMs?: string;
      }) => {
      const walletRecord = await requireWalletRecord(options.name);
      const request = await createWalletReapprovalRequest({
        walletRecord,
        sessionPreset: options.sessionPreset,
        connectorUrl: options.connectorUrl,
        sessionHours: options.sessionHours,
        allowTransferTo: options.allowTransferTo,
        allowContract: options.allowContract,
        disallowTransfers: options.disallowTransfers,
        disallowContractCalls: options.disallowContractCalls
      });
      const relayWaitOptions = resolveRelayWaitOptions(options);

      if (options.awaitLocal) {
        const listenerOptions = resolveLocalApprovalListenerOptions(options);
        const { walletRecord: approvedWallet, payload, callbackUrl, approvalUrl, sync } =
          await awaitLocalWalletApproval({
            walletRequest: request,
            walletName: request.walletName,
            syncProvider: resolvedDeps.provider,
            ...listenerOptions
          });

        printResult(
          buildWalletApprovalLines(
            'Wallet reapproval completed via local connector callback',
            request.requestId,
            approvedWallet
          ),
          {
            ok: true,
            walletRequestId: request.requestId,
            request: sanitizeWalletRequestRecord(request),
            payload: sanitizeSessionPayload(payload),
            wallet: sanitizeWalletRecord(approvedWallet),
            callbackUrl,
            approvalUrl,
            sync,
            nextAction: buildWalletFollowUpNextAction(approvedWallet),
            recommendedCommands: buildWalletFollowUpRecommendedCommands(approvedWallet)
          }
        );
        return;
      }

      const relay = options.relayUrl
        ? await publishWalletRequestToRelay(request, options.relayUrl)
        : undefined;

      if (relayWaitOptions) {
        if (relay) {
          printRelayWaitGuidance({
            requestId: request.requestId,
            walletName: request.walletName,
            relay,
            expiresAt: request.expiresAt,
            codeEntry: relayWaitOptions.promptCode ? 'prompt' : 'provided',
            statusCommand: buildWalletRequestRelayStatusRecommendedCommand(
              request.requestId,
              relayWaitOptions.relayUrl
            ),
            approveCommand: buildWalletRequestRelayApproveRecommendedCommand(
              request.requestId,
              relayWaitOptions.relayUrl
            )
          });
        }
        const { payload, walletRecord: approvedWallet, sync } =
          await finalizePublishedRelayWalletRequest({
            walletRequest: request,
            syncProvider: resolvedDeps.provider,
            ...relayWaitOptions
          });

        printResult(
          buildWalletApprovalLines(
            'Wallet reapproval completed from relay approval',
            request.requestId,
            approvedWallet
          ),
          {
            ok: true,
            approvalSource: 'relay-url',
            walletRequestId: request.requestId,
            request: sanitizeWalletRequestRecord(request),
            payload: sanitizeSessionPayload(payload),
            wallet: sanitizeWalletRecord(approvedWallet),
            relay,
            ...relayOutputAliases(relay),
            sync,
            nextAction: buildWalletFollowUpNextAction(approvedWallet),
            recommendedCommands: buildWalletFollowUpRecommendedCommands(approvedWallet)
          }
        );
        return;
      }

      const recommendedCommands = buildPendingRequestRecommendedCommands(
        request.walletName,
        request.requestId,
        options.relayUrl,
        request.requestedPaymasterMode
      );
      const nextAction = buildPendingRequestNextAction(recommendedCommands);
      const relayRecoverySummary =
        relay && recommendedCommands.relayStatus && recommendedCommands.relayApprove
          ? buildRelayRecoverySummary({
              requestId: request.requestId,
              walletName: request.walletName,
              relayUrl: options.relayUrl as string,
              relayStatus: relay.status,
              approvalReady: null,
              nextAction,
              recommendedCommands: {
                status: recommendedCommands.relayStatus,
                approve: recommendedCommands.relayApprove
              },
              relay
            })
          : undefined;

      printResult(
        [
          ['wallet', request.walletName],
          ['address', walletRecord.walletAddress],
          ...(displayOwnerAddress(walletRecord)
            ? [['owner', displayOwnerAddress(walletRecord) as string] as [string, string]]
            : []),
          ['account', displayAccountKind(walletRecord)],
          ['paymaster', displayPaymasterMode(walletRecord)],
          ...sessionPolicyLines(request.policies),
          ['request', request.requestId],
          ['approval url', request.approvalUrl],
          ...(relay
            ? [
                ['share url', relay.share_url] as [string, string],
                ['status url', relay.status_url] as [string, string],
                ['share-link base', relay.share_url.replace(/\/[^/]+$/, '')] as [string, string],
                ['status api base', relay.status_url.replace(/\/[^/]+$/, '')] as [string, string]
              ]
            : []),
          ['expires', request.expiresAt],
          ['next local', buildWalletRequestAwaitLocalRecommendedCommand(request.requestId)],
          ...(relay
            ? [
                [
                  'next relay status',
                  recommendedCommands.relayStatus as string
                ] as [string, string],
                [
                  'next relay approve',
                  recommendedCommands.relayApprove as string
                ] as [string, string]
              ]
            : [['next remote', recommendedCommands.approve] as [string, string]]),
          ['after approval', recommendedCommands.afterApproval],
          ['after approval status', recommendedCommands.afterApprovalStatus],
          [
            'note',
            relay
              ? 'Request was published to the relay. Send the share URL to the browser approver, then finalize from the CLI with wallet request approve --relay-url.'
              : 'Use the local await-local path for a colocated browser + terminal flow, or approve in the connector and then finalize with wallet request approve.'
          ]
        ],
        {
          ok: true,
          walletRequestId: request.requestId,
          wallet: sanitizeWalletRecord(walletRecord),
          request: sanitizeWalletRequestRecord(request),
          relay,
          ...relayOutputAliases(relay),
          relayRecoverySummary,
          nextAction,
          recommendedCommands
        }
      );
    }
    );

  wallet
    .command('import')
    .description('Import a wallet session payload from JSON or @file')
    .requiredOption('--payload <payload>', 'JSON payload or @file path')
    .option('--name <name>', 'Wallet name', 'main')
    .action(async (options: { name: string; payload: string }) => {
      const payload = parseJsonInput<SessionPayload>(options.payload);
      const existingWallet = await loadWalletSession(options.name);
      const importedWallet = await provider.importSession(options.name, payload);
      const walletRecord = preserveExistingWalletMetadata(importedWallet, existingWallet);
      await saveWalletSession(walletRecord);
      const recommendedCommands = buildWalletFollowUpRecommendedCommands(walletRecord);

      printResult(
        [
          ['status', 'Wallet session imported'],
          ['wallet', walletRecord.walletName],
          ['address', walletRecord.walletAddress],
          ...(displayOwnerAddress(walletRecord)
            ? [['owner', displayOwnerAddress(walletRecord) as string] as [string, string]]
            : []),
          ['account', displayAccountKind(walletRecord)],
          ['chain', `${walletRecord.chain} (${walletRecord.chainId})`],
          ['paymaster', displayPaymasterMode(walletRecord)],
          ...walletFollowUpLines(walletRecord)
        ],
        { ok: true, wallet: sanitizeWalletRecord(walletRecord), recommendedCommands }
      );
    });

  wallet
    .command('list')
    .description('List stored wallets')
    .action(async () => printWalletList());

  wallet
    .command('rename')
    .description('Rename a stored wallet and update any local pending requests that reference it')
    .option('--name <name>', 'Current wallet name', 'main')
    .requiredOption('--new-name <name>', 'New wallet name')
    .action(async (options: { name: string; newName: string }) => {
      const result = await renameWalletSession(options.name, options.newName);
      const updatedPaymentRequestIds = await renamePaymentRequestWalletReferences(
        {
          walletId: result.wallet.walletId,
          previousWalletName: options.name,
          nextWalletName: options.newName
        }
      );

      printResult(
        [
          ['status', 'Wallet renamed'],
          ['from', options.name],
          ['to', result.wallet.walletName],
          ['address', result.wallet.walletAddress],
          ['requests updated', String(result.updatedRequestIds.length)],
          ['payment requests updated', String(updatedPaymentRequestIds.length)],
          ['workflow checkpoints updated', String(result.updatedWorkflowRequestIds.length)],
          ...walletFollowUpLines(result.wallet)
        ],
        {
          ok: true,
          walletName: result.wallet.walletName,
          previousWalletName: options.name,
          wallet: sanitizeWalletRecord(result.wallet),
          updatedRequestIds: result.updatedRequestIds,
          updatedPaymentRequestIds,
          updatedWorkflowRequestIds: result.updatedWorkflowRequestIds,
          recommendedCommands: buildWalletFollowUpRecommendedCommands(result.wallet)
        }
      );
    });

  wallet
    .command('address')
    .description('Show a stored wallet address')
    .option('--name <name>', 'Wallet name', 'main')
    .action(async (options: { name: string }) => {
      const walletRecord = await loadWalletSession(options.name);
      if (!walletRecord) throw new Error(`Wallet not found: ${options.name}`);

      printResult(
        [
          ['wallet', walletRecord.walletName],
          ['address', walletRecord.walletAddress],
          ...(displayOwnerAddress(walletRecord)
            ? [['owner', displayOwnerAddress(walletRecord) as string] as [string, string]]
            : []),
          ['account', displayAccountKind(walletRecord)],
          ['chain', `${walletRecord.chain} (${walletRecord.chainId})`],
          ...walletFollowUpLines(walletRecord)
        ],
        {
          ok: true,
          wallet: sanitizeWalletRecord(walletRecord),
          recommendedCommands: buildWalletFollowUpRecommendedCommands(walletRecord)
        }
      );
    });

  signer
    .command('show')
    .description('Show the stored local execution signer state for a wallet')
    .option('--name <name>', 'Wallet name', 'main')
    .action(async (options: { name: string }) => {
      const walletRecord = await requireWalletRecord(options.name);

      printResult(walletSignerLines(walletRecord), {
        ok: true,
        wallet: sanitizeWalletRecord(walletRecord),
        signer: walletSignerSummary(walletRecord),
        nextAction: buildWalletFollowUpNextAction(walletRecord),
        recommendedCommands: buildWalletFollowUpRecommendedCommands(walletRecord)
      });
    });

  signer
    .command('attach')
    .description('Attach a stored local execution signer to an existing wallet record')
    .option('--name <name>', 'Wallet name', 'main')
    .requiredOption('--private-key <hex>', 'Local execution private key to store')
    .action(async (options: { name: string; privateKey: string }) => {
      const walletRecord = await requireWalletRecord(options.name);
      const privateKey = normalizePrivateKey(options.privateKey, '--private-key');
      const nextWallet = migrateWalletSessionRecord({
        ...walletRecord,
        localExecutionAuthority: buildLocalExecutionAuthority({
          privateKey,
          signerType: 'local',
          source: 'explicit-local-approval',
          attachedAt: new Date().toISOString()
        }),
        sessionPayload: clearLegacySessionPrivateKey(walletRecord.sessionPayload)
      });
      const note = walletRecord.sessionPayload
        ? undefined
        : 'No approved session metadata is stored yet. Attach succeeded, but wallet reapprove is still required before local write execution becomes usable.';

      await saveWalletSession(nextWallet);

      printResult(
        walletSignerLines(nextWallet),
        walletSignerAttachResult(nextWallet, note)
      );
    });

  signer
    .command('remove')
    .description('Remove the stored local execution signer from a wallet record')
    .option('--name <name>', 'Wallet name', 'main')
    .action(async (options: { name: string }) => {
      const walletRecord = await requireWalletRecord(options.name);
      const hadLocalExecutionKey = Boolean(resolveLocalExecutionPrivateKey(walletRecord));
      const nextWallet = migrateWalletSessionRecord({
        ...walletRecord,
        localExecutionAuthority: undefined,
        sessionPayload: clearLegacySessionPrivateKey(walletRecord.sessionPayload)
      });
      const note = hadLocalExecutionKey
        ? 'Removed the stored local execution signer. Local write execution now requires signer attach or reapproval.'
        : 'No stored local execution signer was present.';

      await saveWalletSession(nextWallet);

      printResult(
        walletSignerLines(nextWallet),
        walletSignerAttachResult(nextWallet, note)
      );
    });

  wallet
    .command('export')
    .description('Export one stored wallet as a portable backup bundle for later restore')
    .option('--name <name>', 'Wallet name', 'main')
    .option(
      '--include-sensitive-data',
      'Include the stored local execution key and any legacy sessionPrivateKey mirror in the exported bundle',
      false
    )
    .action(async (options: { name: string; includeSensitiveData?: boolean }) => {
      const walletRecord = await requireWalletRecord(options.name);
      const bundle = exportWalletRecord(walletRecord, Boolean(options.includeSensitiveData));
      const recommendedCommands = {
        restore: buildWalletRestoreRecommendedCommand(walletRecord.walletName)
      };

      printResult(walletExportLines(walletRecord, bundle), {
        ok: true,
        export: bundle,
        recommendedCommands
      });
    });

  wallet
    .command('status')
    .description('Inspect wallet readiness and the shortest remediation path for local execution')
    .option('--name <name>', 'Wallet name', 'main')
    .action(async (options: { name: string }) => {
      const walletRecord = await loadWalletSession(options.name);
      if (!walletRecord) throw new Error(`Wallet not found: ${options.name}`);

      const { inspection, summary } = await loadWalletStatusSummary(walletRecord, resolvedDeps);
      const recommendedCommands = buildWalletNextRecommendedCommands(
        walletRecord.walletName,
        summary,
        resolveEffectivePaymasterSelection(walletRecord)?.mode
      );
      const tokenDiscoverySummary = buildWalletTokenDiscoverySummary({
        walletName: walletRecord.walletName,
        chain: summary.chain,
        nextAction: summary.recommendedCommand,
        paymasterMode: resolveEffectivePaymasterSelection(walletRecord)?.mode,
        recommendedCommands
      });
      const suiteHandoffSummary = buildSuiteHandoffSummary({
        currentSurface: 'wallet',
        recommendedNow: summary.status === 'ready',
        walletName: walletRecord.walletName,
        chain: summary.chain,
        recommendedJourneyId: summary.status === 'ready' ? 'send-value-now' : null
      });

      printResult(
        [
          ...walletStatusLines(inspection, summary),
          ...suiteHandoffLines(suiteHandoffSummary),
          ['discover assets', recommendedCommands.discoverAssets],
          ['discover owned tokens', recommendedCommands.discoverOwnedTokens],
          ...(recommendedCommands.discoverPaymasterTokens
            ? [['discover paymaster tokens', recommendedCommands.discoverPaymasterTokens] as [string, string]]
            : []),
          ['discover tokens', recommendedCommands.discoverTokens],
          ...(recommendedCommands.inspectPaymasterToken
            ? [['inspect paymaster token', recommendedCommands.inspectPaymasterToken] as [string, string]]
            : []),
          ['inspect token', recommendedCommands.inspectToken],
          ['wallet next', buildWalletNextRecommendedCommand(walletRecord.walletName)]
        ],
        {
          ok: true,
          inspection,
          summary,
          tokenDiscoverySummary,
          suiteHandoffSummary,
          recommendedCommands
        }
      );
    });

  wallet
    .command('next')
    .description('Explain the shortest next CLI steps to make a stored wallet operational')
    .option('--name <name>', 'Wallet name', 'main')
    .action(async (options: { name: string }) => {
      const walletRecord = await requireWalletRecord(options.name);
      const { inspection, summary } = await loadWalletStatusSummary(walletRecord, resolvedDeps);
      const recommendedCommands = buildWalletNextRecommendedCommands(
        walletRecord.walletName,
        summary,
        resolveEffectivePaymasterSelection(walletRecord)?.mode
      );
      const tokenDiscoverySummary = buildWalletTokenDiscoverySummary({
        walletName: walletRecord.walletName,
        chain: summary.chain,
        nextAction: summary.recommendedCommand,
        paymasterMode: resolveEffectivePaymasterSelection(walletRecord)?.mode,
        recommendedCommands
      });
      const suiteHandoffSummary = buildSuiteHandoffSummary({
        currentSurface: 'wallet',
        recommendedNow: summary.status === 'ready',
        walletName: walletRecord.walletName,
        chain: summary.chain,
        recommendedJourneyId: summary.status === 'ready' ? 'send-value-now' : null
      });

      printResult(
        [
          ...walletNextLines(summary),
          ...suiteHandoffLines(suiteHandoffSummary),
          ['discover assets', recommendedCommands.discoverAssets],
          ['discover owned tokens', recommendedCommands.discoverOwnedTokens],
          ...(recommendedCommands.discoverPaymasterTokens
            ? [['discover paymaster tokens', recommendedCommands.discoverPaymasterTokens] as [string, string]]
            : []),
          ['discover tokens', recommendedCommands.discoverTokens],
          ...(recommendedCommands.inspectPaymasterToken
            ? [['inspect paymaster token', recommendedCommands.inspectPaymasterToken] as [string, string]]
            : []),
          ['inspect token', recommendedCommands.inspectToken],
          ['status command', recommendedCommands.walletStatus]
        ],
        {
          ok: true,
          inspection,
          summary,
          tokenDiscoverySummary,
          suiteHandoffSummary,
          recommendedCommands
        }
      );
    });

  wallet
    .command('sync')
    .description('Refresh local wallet metadata from chain state and saved smart-account profile context')
    .option('--name <name>', 'Wallet name', 'main')
    .option('--profile <id>', 'Built-in smart-account profile id override for older local records')
    .action(async (options: { name: string; profile?: string }) => {
      const walletRecord = await requireWalletRecord(options.name);
      const profileId = resolveBuiltinProfileId(options.profile);
      const result = await syncWalletRecord(walletRecord, profileId);
      await saveWalletSession(result.wallet);

      printResult(walletSyncLines(result), {
        ok: true,
        inspection: result.inspection,
        wallet: sanitizeWalletRecord(result.wallet),
        sync: {
          profileId: result.profileId,
          ownerAddress: result.wallet.ownerAddress,
          validatorAddress: result.wallet.validatorAddress,
          validationHookAddresses: result.wallet.validationHookAddresses,
          syncedAt: result.wallet.syncedAt,
          notes: result.notes
        }
      });
    });

  wallet
    .command('restore')
    .description('Restore a stored wallet from a bundle previously created by wallet export')
    .requiredOption('--payload <payload>', 'Wallet export JSON or @file path')
    .option('--name <name>', 'Override wallet name stored inside the export bundle')
    .option('--profile <id>', 'Built-in smart-account profile id override to persist on the restored wallet')
    .option('--sync', 'Immediately refresh the restored wallet from chain state', false)
    .option('--overwrite', 'Replace an existing local wallet with the same name', false)
    .action(
      async (options: {
        payload: string;
        name?: string;
        profile?: string;
        sync?: boolean;
        overwrite?: boolean;
      }) => {
      const bundle = parseWalletExportRecord(options.payload);
      const walletRecord = cloneWalletSessionRecord(bundle.wallet);
      const restoredWalletName = options.name?.trim() || walletRecord.walletName;
      const profileId = resolveBuiltinProfileId(options.profile);

      if (!restoredWalletName) {
        throw new Error('Wallet name is required.');
      }

      walletRecord.walletName = restoredWalletName;
      if (profileId) {
        walletRecord.smartAccountProfileId = profileId;
      }

      const existingWallet = await loadWalletSession(restoredWalletName);
      if (existingWallet && !options.overwrite) {
        throw new Error(
          `Wallet already exists: ${restoredWalletName}. Re-run with --overwrite to replace it.`
        );
      }

      let restoredWallet = walletRecord;
      let syncResult: WalletSyncResult | undefined;

      await saveWalletSession(restoredWallet);

      if (options.sync) {
        syncResult = await syncWalletRecord(restoredWallet, profileId);
        restoredWallet = syncResult.wallet;
        await saveWalletSession(restoredWallet);
      }
      const recommendedCommands = buildWalletFollowUpRecommendedCommands(restoredWallet);

      printResult(walletRestoreLines(restoredWallet, bundle, syncResult), {
        ok: true,
        wallet: sanitizeWalletRecord(restoredWallet),
        inspection: syncResult?.inspection,
        restoredFrom: {
          format: bundle.format,
          version: bundle.version,
          exportedAt: bundle.exportedAt,
          sensitiveDataIncluded: bundle.sensitiveDataIncluded,
          originalWalletName: bundle.wallet.walletName
        },
        sync: syncResult
          ? {
              profileId: syncResult.profileId,
              ownerAddress: restoredWallet.ownerAddress,
              validatorAddress: restoredWallet.validatorAddress,
              validationHookAddresses: restoredWallet.validationHookAddresses,
              syncedAt: restoredWallet.syncedAt,
              notes: syncResult.notes
            }
          : undefined,
        recommendedCommands
      });
    }
    );

  wallet
    .command('remove')
    .description('Remove a stored wallet')
    .option('--name <name>', 'Wallet name', 'main')
    .action(async (options: { name: string }) => {
      const deleted = await deleteWalletSession(options.name);
      if (!deleted) throw new Error(`Wallet not found: ${options.name}`);

      printResult(
        [
          ['status', 'Wallet removed'],
          ['wallet', options.name],
          ['next', buildWalletCreateRecommendedCommand()],
          ['list', buildWalletListRecommendedCommand()]
        ],
        {
          ok: true,
          walletName: options.name,
          recommendedCommands: {
            createWallet: buildWalletCreateRecommendedCommand(),
            listWallets: buildWalletListRecommendedCommand()
          }
        }
      );
    });

  request
    .command('list')
    .description('List locally pending wallet requests and prune expired entries')
    .action(async () => printWalletRequestList());

  request
    .command('show')
    .description('Show a stored wallet request')
    .requiredOption('--request-id <id>', 'Wallet request id')
    .action(async (options: { requestId: string }) => {
      const walletRequest = await requireWalletRequest(options.requestId);
      const status = requestStatusLabel(walletRequest);

      if (status === 'expired') {
        await deleteWalletRequest(walletRequest.requestId);
      }
      const recommendedCommands =
        status === 'pending'
          ? buildPendingRequestRecommendedCommands(
              walletRequest.walletName,
              walletRequest.requestId,
              undefined,
              walletRequest.requestedPaymasterMode
            )
          : undefined;

      printResult(
        [
          ['status', status === 'expired' ? 'Expired request removed from local storage' : 'Pending wallet request'],
          ['request', walletRequest.requestId],
          ['wallet', walletRequest.walletName],
          ['chain', `${walletRequest.chain} (${walletRequest.chainId})`],
          ['account', walletRequest.requestedAccountKind],
          ['paymaster', walletRequest.requestedPaymasterMode],
          ...sessionPolicyLines(walletRequest.policies),
          ['expires', walletRequest.expiresAt],
          ['approval url', walletRequest.approvalUrl],
          ...(status === 'pending'
            ? [
                ['next local', recommendedCommands?.awaitLocal as string] as [string, string],
                ['next remote', recommendedCommands?.approve as string] as [string, string],
                ['after approval', recommendedCommands?.afterApproval as string] as [string, string],
                ['after approval status', recommendedCommands?.afterApprovalStatus as string] as [string, string]
              ]
            : [])
        ],
        {
          ok: true,
          request: sanitizeWalletRequestRecord(walletRequest),
          requestStatus: status,
          removed: status === 'expired',
          nextAction: recommendedCommands
            ? buildPendingRequestNextAction(recommendedCommands)
            : undefined,
          recommendedCommands
        }
      );
    });

  request
    .command('await-local')
    .description(
      'Listen for a local connector approval callback and automatically save the resulting wallet session'
    )
    .requiredOption('--request-id <id>', 'Wallet request id')
    .option('--name <name>', 'Override saved wallet name')
    .option('--host <host>', 'Loopback host to bind', '127.0.0.1')
    .option('--port <port>', 'Loopback port to bind (0 = choose a free port)', '0')
    .option('--timeout-seconds <seconds>', 'How long to wait for approval', '600')
    .action(
      async (options: {
        requestId: string;
        name?: string;
        host?: string;
        port?: string;
        timeoutSeconds?: string;
      }) => {
        const walletRequest = await requireActiveWalletRequest(options.requestId);
        const walletName = options.name || walletRequest.walletName;
        const listenerOptions = resolveLocalApprovalListenerOptions(options);
        const { walletRecord, payload, callbackUrl, approvalUrl, sync } =
          await awaitLocalWalletApproval({
            walletRequest,
            walletName,
            syncProvider: resolvedDeps.provider,
            ...listenerOptions
          });

        printResult(buildWalletApprovalLines('Wallet request approved via local connector callback', walletRequest.requestId, walletRecord), {
          ok: true,
          walletRequestId: walletRequest.requestId,
          request: sanitizeWalletRequestRecord(walletRequest),
          payload: sanitizeSessionPayload(payload),
          wallet: sanitizeWalletRecord(walletRecord),
          callbackUrl,
          approvalUrl,
          sync,
          nextAction: buildWalletFollowUpNextAction(walletRecord),
          recommendedCommands: buildWalletFollowUpRecommendedCommands(walletRecord)
        });
      }
    );

  request
    .command('relay-publish')
    .description('Publish a stored wallet request to a relay server and get a shareable approval URL')
    .requiredOption('--request-id <id>', 'Wallet request id')
    .requiredOption('--relay-url <url>', 'Relay server base URL')
    .action(async (options: { requestId: string; relayUrl: string }) => {
      const walletRequest = await requireActiveWalletRequest(options.requestId);
      const relay = await publishWalletRequestToRelay(walletRequest, options.relayUrl);
      const nextAction = buildWalletRequestRelayStatusRecommendedCommand(
        relay.request_id,
        options.relayUrl
      );
      const recommendedCommands = {
        status: buildWalletRequestRelayStatusRecommendedCommand(
          relay.request_id,
          options.relayUrl
        ),
        approve: buildWalletRequestRelayApproveRecommendedCommand(
          relay.request_id,
          options.relayUrl
        )
      };
      const relayRecoverySummary = buildRelayRecoverySummary({
        requestId: relay.request_id,
        walletName: walletRequest.walletName,
        relayUrl: options.relayUrl,
        relayStatus: relay.status,
        approvalReady: null,
        nextAction,
        recommendedCommands,
        relay
      });

      printResult(
        [
          ['status', relay.status],
          ['request', relay.request_id],
          ['share url', relay.share_url],
          ['status url', relay.status_url],
          ['share-link base', relay.share_url.replace(/\/[^/]+$/, '')],
          ['status api base', relay.status_url.replace(/\/[^/]+$/, '')],
          ['next status', recommendedCommands.status],
          ['next approve', recommendedCommands.approve]
        ],
        {
          ok: true,
          walletRequestId: walletRequest.requestId,
          relay,
          ...relayOutputAliases(relay),
          relayRecoverySummary,
          request: sanitizeWalletRequestRecord(walletRequest),
          nextAction,
          recommendedCommands
        }
      );
    });

  request
    .command('relay-status')
    .description('Inspect the relay status of a published wallet request, optionally waiting until approval is ready')
    .requiredOption('--request-id <id>', 'Wallet request id')
    .requiredOption('--relay-url <url>', 'Relay server base URL')
    .option('--wait', 'Poll until the encrypted relay approval is ready or the request expires')
    .option('--timeout-seconds <seconds>', 'How long to wait while polling relay status', '600')
    .option('--interval-ms <milliseconds>', 'How often to poll relay status while waiting', '2000')
    .action(async (options: { requestId: string; relayUrl: string; wait?: boolean; timeoutSeconds?: string; intervalMs?: string }) => {
      const timeoutMs = parsePositiveIntegerOption(options.timeoutSeconds, '--timeout-seconds', 600) * 1000;
      const intervalMs = parsePositiveIntegerOption(options.intervalMs, '--interval-ms', 2000);
      const walletRequest = await loadWalletRequest(options.requestId);
      let relay: RelayStatusResponse;
      try {
        relay = options.wait
          ? await waitForRelayApprovalReady(options.relayUrl, options.requestId, {
              timeoutMs,
              intervalMs
            })
          : await fetchRelayStatus(options.relayUrl, options.requestId);
      } catch (error) {
        if (
          options.wait &&
          error instanceof Error &&
          error.message.startsWith('Timed out waiting for relay approval after ')
        ) {
          throw buildRelayApprovalTimeoutError({
            requestId: options.requestId,
            walletName: walletRequest?.walletName,
            relayUrl: options.relayUrl,
            timeoutMs,
            intervalMs
          });
        }
        throw error;
      }
      const followUp = await buildRelayStatusFollowUp({
        relay,
        relayUrl: options.relayUrl
      });
      const relayRecoverySummary = buildRelayRecoverySummary({
        requestId: relay.request_id,
        walletName: relay.request?.walletName || walletRequest?.walletName,
        relayUrl: options.relayUrl,
        relayStatus: relay.status,
        approvalReady: relay.approval_ready,
        nextAction: followUp.nextAction,
        recommendedCommands: followUp.recommendedCommands,
        relay
      });

      printResult(
        [
          ['status', relay.status],
          ['request', relay.request_id],
          ['approval ready', relay.approval_ready ? 'yes' : 'no'],
          ['share url', relay.share_url],
          ['status url', relay.status_url],
          ['approval url', relay.approval_url],
          ['share-link base', relay.share_url.replace(/\/[^/]+$/, '')],
          ['status api base', relay.status_url.replace(/\/[^/]+$/, '')],
          ['expires', relay.expires_at],
          ...(followUp.note ? [['note', followUp.note] as [string, string]] : []),
          ...Object.entries(followUp.recommendedCommands).map(
            ([label, command]) => [label, command] as [string, string]
          )
        ],
        {
          ok: true,
          walletRequestId: relay.request_id,
          relay,
          ...relayOutputAliases(relay),
          relayRecoverySummary,
          nextAction: followUp.nextAction,
          recommendedCommands: followUp.recommendedCommands,
          ...(followUp.note ? { note: followUp.note } : {})
        }
      );
    });

  request
    .command('approve')
    .description('Finalize a stored wallet request from a connector payload or encrypted relay package')
    .requiredOption('--request-id <id>', 'Wallet request id')
    .option('--payload <payload>', 'Approved session payload JSON or @file path')
    .option('--encrypted-payload <payload>', 'Encrypted approval payload JSON or @file path')
    .option('--relay-url <url>', 'Relay server base URL that stores an encrypted approval payload')
    .option('--code <code>', 'Approval code used to decrypt --encrypted-payload')
    .option('--wait', 'Poll relay status until the encrypted approval is ready or the request expires (only with --relay-url)')
    .option('--timeout-seconds <seconds>', 'How long to wait while polling relay status', '600')
    .option('--interval-ms <milliseconds>', 'How often to poll relay status while waiting', '2000')
    .action(async (options: {
      requestId: string;
      payload?: string;
      encryptedPayload?: string;
      relayUrl?: string;
      code?: string;
      wait?: boolean;
      timeoutSeconds?: string;
      intervalMs?: string;
    }) => {
      const walletRequest = await requireActiveWalletRequest(options.requestId);
      const sourceCount =
        Number(Boolean(options.payload)) +
        Number(Boolean(options.encryptedPayload)) +
        Number(Boolean(options.relayUrl));
      if (sourceCount !== 1) {
        throw new Error('Specify exactly one of --payload, --encrypted-payload, or --relay-url.');
      }
      if (options.wait && !options.relayUrl) {
        throw new Error('--wait is only supported together with --relay-url.');
      }

      if (options.wait && options.relayUrl && !shouldJsonOutput()) {
        const relayStatus = await fetchRelayStatus(options.relayUrl, walletRequest.requestId);
        printRelayWaitGuidance({
          requestId: walletRequest.requestId,
          walletName: walletRequest.walletName,
          relay: relayStatus,
          expiresAt: walletRequest.expiresAt,
          codeEntry: 'provided',
          statusCommand: buildWalletRequestRelayStatusRecommendedCommand(
            walletRequest.requestId,
            options.relayUrl
          ),
          approveCommand: buildWalletRequestRelayApproveRecommendedCommand(
            walletRequest.requestId,
            options.relayUrl
          )
        });
      }

      const payload = options.payload
        ? parseJsonInput<SessionPayload>(options.payload)
        : decryptApprovedPayloadForWalletRequest(
            walletRequest,
            options.encryptedPayload
              ? parseJsonInput<EncryptedPayload>(options.encryptedPayload)
              : await fetchEncryptedRelayApprovalPayload(options.relayUrl as string, walletRequest.requestId, {
                  wait: options.wait,
                  timeoutMs: parsePositiveIntegerOption(
                    options.timeoutSeconds,
                    '--timeout-seconds',
                    600
                  ) * 1000,
                  intervalMs: parsePositiveIntegerOption(options.intervalMs, '--interval-ms', 2000)
                }),
            options.code?.trim() || (() => {
              throw new Error('--code is required when using --encrypted-payload or --relay-url.');
            })()
          );
      assertApprovedPayloadMatchesRequest(payload, walletRequest);

      const walletRecord = await importApprovedWalletSession(walletRequest.walletName, payload);
      await deleteWalletRequest(walletRequest.requestId);
      const synced = await tryAutoSyncApprovedWallet({
        walletRecord,
        syncProvider: resolvedDeps.provider
      });

      printResult(
        buildWalletApprovalLines(
          options.payload
            ? 'Wallet request approved from connector payload'
            : 'Wallet request approved from encrypted relay payload',
          walletRequest.requestId,
          synced.walletRecord
        ),
        {
          ok: true,
          walletRequestId: walletRequest.requestId,
          request: sanitizeWalletRequestRecord(walletRequest),
          payload: sanitizeSessionPayload(payload),
          wallet: sanitizeWalletRecord(synced.walletRecord),
          approvalSource: options.payload
            ? 'payload'
            : options.encryptedPayload
              ? 'encrypted-payload'
              : 'relay-url',
          sync: synced.sync,
          nextAction: buildWalletFollowUpNextAction(synced.walletRecord),
          recommendedCommands: buildWalletFollowUpRecommendedCommands(synced.walletRecord)
        }
      );
    });

  request
    .command('approve-local')
    .description('Manually construct an approved session payload from CLI inputs and save the resulting wallet')
    .requiredOption('--request-id <id>', 'Wallet request id')
    .requiredOption('--wallet-address <address>', 'Approved execution address (EOA address or smart-account address)')
    .option('--owner-address <address>', 'Owner / signer address for smart-account sessions')
    .option('--name <name>', 'Override saved wallet name')
    .option('--session-address <address>', 'Optional session address')
    .option('--session-private-key <hex>', 'Optional local execution private key for writable sessions')
    .option('--validator-address <address>', 'Optional validator address')
    .option('--paymaster-address <address>', 'Optional paymaster address')
    .option('--paymaster-token <address>', 'Optional ERC-20 token used by an approval-based paymaster')
    .option('--signer-type <type>', 'Optional signer type override: local, connector, or external')
    .action(
      async (options: {
        requestId: string;
        walletAddress: string;
        ownerAddress?: string;
        name?: string;
        sessionAddress?: string;
        sessionPrivateKey?: string;
        validatorAddress?: string;
        paymasterAddress?: string;
        paymasterToken?: string;
        signerType?: 'local' | 'connector' | 'external';
      }) => {
        const walletRequest = await requireActiveWalletRequest(options.requestId);
        assertRequestActive(walletRequest.expiresAt);
        const derivedOwnerAddress = deriveAddressFromPrivateKey(options.sessionPrivateKey);
        const ownerAddress = options.ownerAddress || derivedOwnerAddress;

        if (
          walletRequest.requestedAccountKind === 'smart-account' &&
          !ownerAddress
        ) {
          throw new Error(
            'Smart-account approval requires --owner-address or a --session-private-key that can be used to derive it.'
          );
        }

        const payload = buildApprovedSessionPayload({
          request: walletRequest,
          walletAddress: options.walletAddress,
          ownerAddress,
          sessionAddress: options.sessionAddress,
          sessionPrivateKey: options.sessionPrivateKey,
          validatorAddress: options.validatorAddress,
          paymasterAddress: options.paymasterAddress,
          paymasterToken: options.paymasterToken,
          signerType: options.signerType ? normalizeSignerType(options.signerType) : undefined,
          connectorOrigin: connectorOriginFromUrl(walletRequest.connectorUrl),
          connectorUrl: walletRequest.connectorUrl
        });

        const walletName = options.name || walletRequest.walletName;
        const walletRecord = await importApprovedWalletSession(walletName, payload);
        await deleteWalletRequest(walletRequest.requestId);
        const synced = await tryAutoSyncApprovedWallet({
          walletRecord,
          syncProvider: resolvedDeps.provider
        });

        printResult(
          buildWalletApprovalLines(
            'Wallet request approved locally',
            walletRequest.requestId,
            synced.walletRecord
          ),
          {
            ok: true,
            walletRequestId: walletRequest.requestId,
            request: sanitizeWalletRequestRecord(walletRequest),
            payload: sanitizeSessionPayload(payload),
            wallet: sanitizeWalletRecord(synced.walletRecord),
            sync: synced.sync,
            nextAction: buildWalletFollowUpNextAction(synced.walletRecord),
            recommendedCommands: buildWalletFollowUpRecommendedCommands(synced.walletRecord)
          }
        );
      }
    );

  paymaster
    .command('set')
    .description('Update the saved default paymaster metadata for a stored wallet')
    .option('--name <name>', 'Wallet name', 'main')
    .requiredOption('--mode <mode>', 'none, sponsored, or approval-based')
    .option('--address <address>', 'Paymaster contract address')
    .option('--token <address>', 'ERC-20 fee token for approval-based mode')
    .action(
      async (options: {
        name: string;
        mode: string;
        address?: string;
        token?: string;
      }) => {
        const walletRecord = await loadWalletSession(options.name);
        if (!walletRecord) throw new Error(`Wallet not found: ${options.name}`);

        const mode = parsePaymasterMode(options.mode);
        const address = options.address?.trim();
        const token = options.token?.trim();

        if (address && !isAddress(address)) {
          throw new Error('--address must be a valid 20-byte hex address');
        }

        if (token && !isAddress(token)) {
          throw new Error('--token must be a valid 20-byte hex address');
        }

        if (mode === 'none' && (address || token)) {
          throw new Error('Do not supply --address or --token when --mode none');
        }

        if (mode === 'sponsored' && token) {
          throw new Error('--token is only valid for --mode approval-based');
        }

        if (mode === 'sponsored' && !address) {
          throw new Error('--address is required when --mode sponsored');
        }

        if (mode === 'approval-based' && !token) {
          throw new Error('--token is required when --mode approval-based');
        }

        const nextPayload =
          mode === 'none'
            ? walletRecord.sessionPayload
              ? {
                  ...walletRecord.sessionPayload,
                  paymaster: undefined,
                  paymasterAddress: undefined
                }
              : walletRecord.sessionPayload
            : walletRecord.sessionPayload
              ? {
                  ...walletRecord.sessionPayload,
                  paymaster: {
                    mode,
                    address,
                    token
                  },
                  paymasterAddress: address
                }
              : walletRecord.sessionPayload;

        const nextWallet: WalletSessionRecord = {
          ...walletRecord,
          paymasterMode: mode,
          sessionPayload: nextPayload
        };

        await saveWalletSession(nextWallet);

        printResult(
          [
            ['wallet', nextWallet.walletName],
            ['paymaster', displayPaymasterMode(nextWallet)],
            ['paymaster address', nextWallet.sessionPayload?.paymaster?.address || 'none'],
            ['paymaster token', nextWallet.sessionPayload?.paymaster?.token || 'none']
          ],
          {
            ok: true,
            wallet: sanitizeWalletRecord(nextWallet)
          }
        );
      }
    );

  smartAccount
    .command('profiles')
    .description('List built-in smart-account profiles available to the CLI')
    .action(async () => printBuiltinSmartAccountProfiles());

  sedLite
    .command('hooks')
    .description('List enabled validation hooks for the SED Lite profile')
    .option('--name <name>', 'Wallet name', 'main')
    .action(async (options: { name: string }) => {
      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.call({
        chain: walletRecord.chain,
        to: walletRecord.walletAddress,
        data: encodeSedLiteValidationHooksRead()
      });
      const hooks = decodeSedLiteValidationHooksRead(
        requireNonEmptyCallResult(result.result, 'sed-lite hooks', 'validation-hook listing')
      );
      const metadata = compareValidationHookMetadata(walletRecord.validationHookAddresses, hooks);

      printResult(sedLiteValidationHooksLines(walletRecord, metadata), {
        ok: true,
        walletName: walletRecord.walletName,
        walletAddress: walletRecord.walletAddress,
        chain: result.chain,
        chainId: result.chainId,
        hooks: metadata.onchainHooks,
        savedHooks: metadata.savedHooks ?? null,
        metadataStatus: metadata.status,
        matchesSavedMetadata: metadata.status === 'synced',
        missingFromLocalMetadata: metadata.missingFromLocalMetadata,
        missingOnchainMetadata: metadata.missingOnchainMetadata
      });
    });

  sedLite
    .command('hook')
    .description('Read whether a validation hook is enabled for the SED Lite profile')
    .requiredOption('--hook <address>', 'Validation hook address to inspect')
    .option('--name <name>', 'Wallet name', 'main')
    .action(async (options: { hook: string; name: string }) => {
      if (!isAddress(options.hook)) {
        throw new Error('--hook must be a valid 20-byte hex address');
      }

      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.call({
        chain: walletRecord.chain,
        to: walletRecord.walletAddress,
        data: encodeSedLiteValidationHookRead(options.hook)
      });
      const enabled = decodeSedLiteValidationHookRead(
        requireNonEmptyCallResult(result.result, 'sed-lite hook', 'validation-hook reads')
      );
      const metadata = compareSingleValidationHookMetadata(
        walletRecord.validationHookAddresses,
        options.hook,
        enabled
      );

      printResult(sedLiteValidationHookLines(walletRecord, options.hook, enabled, metadata), {
        ok: true,
        walletName: walletRecord.walletName,
        walletAddress: walletRecord.walletAddress,
        chain: result.chain,
        chainId: result.chainId,
        hookAddress: options.hook,
        enabled,
        savedLocally: metadata.savedLocally ?? null,
        metadataStatus: metadata.status,
        matchesSavedMetadata: metadata.status === 'synced'
      });
    });

  withPaymasterOptions(
    sedLite
      .command('hook-add')
      .description('Enable a validation hook for the SED Lite profile via a self-call')
      .requiredOption('--hook <address>', 'Validation hook address to enable')
      .option('--init-data <hex>', 'Optional 0x-prefixed init payload passed to the hook', '0x')
      .option('--name <name>', 'Wallet name', 'main')
      .option('--broadcast', 'Broadcast the transaction instead of returning a preview', false)
  ).action(
    async (options: {
      hook: string;
      initData?: string;
      name: string;
      broadcast?: boolean;
      paymasterMode?: string;
      paymasterAddress?: string;
      paymasterToken?: string;
    }) => {
      if (!isAddress(options.hook)) {
        throw new Error('--hook must be a valid 20-byte hex address');
      }

      const initData = normalizeHexString(options.initData || '0x', '--init-data');
      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.writeContract({
        wallet: walletRecord,
        to: walletRecord.walletAddress,
        data: encodeSedLiteAddValidationHook(options.hook, initData),
        broadcast: Boolean(options.broadcast),
        paymaster: resolvePaymasterInput(options)
      });

      const lines = linesForWalletSubcommandWriteResult(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'hook-add'],
        args: [
          ['--hook', options.hook],
          ['--init-data', initData]
        ]
      });
      const recommendedCommands = buildWalletSubcommandWriteRecommendedCommands(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'hook-add'],
        args: [
          ['--hook', options.hook],
          ['--init-data', initData]
        ]
      });
      lines.splice(5, 0, ['hook', options.hook]);
      lines.splice(6, 0, ['init data', initData]);

      printResult(lines, {
        ok: true,
        sedLite: {
          operation: 'hook-add',
          hookAddress: options.hook,
          initData
        },
        ...result,
        recommendedCommands
      });
    }
  );

  withPaymasterOptions(
    sedLite
      .command('hook-remove')
      .description('Disable a validation hook for the SED Lite profile via a self-call')
      .requiredOption('--hook <address>', 'Validation hook address to disable')
      .option('--name <name>', 'Wallet name', 'main')
      .option('--broadcast', 'Broadcast the transaction instead of returning a preview', false)
  ).action(
    async (options: {
      hook: string;
      name: string;
      broadcast?: boolean;
      paymasterMode?: string;
      paymasterAddress?: string;
      paymasterToken?: string;
    }) => {
      if (!isAddress(options.hook)) {
        throw new Error('--hook must be a valid 20-byte hex address');
      }

      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.writeContract({
        wallet: walletRecord,
        to: walletRecord.walletAddress,
        data: encodeSedLiteRemoveValidationHook(options.hook),
        broadcast: Boolean(options.broadcast),
        paymaster: resolvePaymasterInput(options)
      });

      const lines = linesForWalletSubcommandWriteResult(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'hook-remove'],
        args: [['--hook', options.hook]]
      });
      const recommendedCommands = buildWalletSubcommandWriteRecommendedCommands(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'hook-remove'],
        args: [['--hook', options.hook]]
      });
      lines.splice(5, 0, ['hook', options.hook]);

      printResult(lines, {
        ok: true,
        sedLite: {
          operation: 'hook-remove',
          hookAddress: options.hook
        },
        ...result,
        recommendedCommands
      });
    }
  );

  sedLite
    .command('owner')
    .description('Read the current onchain owner for the SED Lite profile')
    .option('--name <name>', 'Wallet name', 'main')
    .action(async (options: { name: string }) => {
      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.call({
        chain: walletRecord.chain,
        to: walletRecord.walletAddress,
        data: encodeSedLiteOwnerRead()
      });
      const ownerAddress = decodeSedLiteOwnerRead(result.result);

      printResult(sedLiteOwnerLines(walletRecord, ownerAddress), {
        ok: true,
        walletName: walletRecord.walletName,
        walletAddress: walletRecord.walletAddress,
        chain: result.chain,
        chainId: result.chainId,
        ownerAddress
      });
    });

  withPaymasterOptions(
    sedLite
      .command('owner-set')
      .description('Rotate the onchain owner for the SED Lite profile via a self-call')
      .requiredOption('--address <address>', 'New owner address')
      .option('--name <name>', 'Wallet name', 'main')
      .option('--broadcast', 'Broadcast the transaction instead of returning a preview', false)
  ).action(
    async (options: {
      address: string;
      name: string;
      broadcast?: boolean;
      paymasterMode?: string;
      paymasterAddress?: string;
      paymasterToken?: string;
    }) => {
      if (!isAddress(options.address)) {
        throw new Error('--address must be a valid 20-byte hex address');
      }

      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.writeContract({
        wallet: walletRecord,
        to: walletRecord.walletAddress,
        data: encodeSedLiteChangeOwner(options.address),
        broadcast: Boolean(options.broadcast),
        paymaster: resolvePaymasterInput(options)
      });

      const lines = linesForWalletSubcommandWriteResult(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'owner-set'],
        args: [['--address', options.address]]
      });
      const recommendedCommands = buildWalletSubcommandWriteRecommendedCommands(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'owner-set'],
        args: [['--address', options.address]]
      });
      lines.splice(5, 0, ['new owner', options.address]);

      printResult(lines, {
        ok: true,
        sedLite: {
          operation: 'owner-set',
          ownerAddress: options.address
        },
        ...result,
        recommendedCommands
      });
    }
  );

  sedLite
    .command('validator')
    .description('Read the current validator for the SED Lite profile')
    .option('--name <name>', 'Wallet name', 'main')
    .action(async (options: { name: string }) => {
      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.call({
        chain: walletRecord.chain,
        to: walletRecord.walletAddress,
        data: encodeSedLiteValidatorRead()
      });
      const validatorAddress = decodeSedLiteValidatorRead(
        requireNonEmptyCallResult(result.result, 'sed-lite validator', 'validator reads')
      );

      printResult(sedLiteValidatorLines(walletRecord, validatorAddress), {
        ok: true,
        walletName: walletRecord.walletName,
        walletAddress: walletRecord.walletAddress,
        chain: result.chain,
        chainId: result.chainId,
        validatorAddress
      });
    });

  withPaymasterOptions(
    sedLite
      .command('validator-set')
      .description('Rotate the validator for the SED Lite profile via a self-call')
      .requiredOption('--address <address>', 'New validator address')
      .option('--name <name>', 'Wallet name', 'main')
      .option('--broadcast', 'Broadcast the transaction instead of returning a preview', false)
  ).action(
    async (options: {
      address: string;
      name: string;
      broadcast?: boolean;
      paymasterMode?: string;
      paymasterAddress?: string;
      paymasterToken?: string;
    }) => {
      if (!isAddress(options.address)) {
        throw new Error('--address must be a valid 20-byte hex address');
      }

      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.writeContract({
        wallet: walletRecord,
        to: walletRecord.walletAddress,
        data: encodeSedLiteSetValidator(options.address),
        broadcast: Boolean(options.broadcast),
        paymaster: resolvePaymasterInput(options)
      });

      const lines = linesForWalletSubcommandWriteResult(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'validator-set'],
        args: [['--address', options.address]]
      });
      const recommendedCommands = buildWalletSubcommandWriteRecommendedCommands(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'validator-set'],
        args: [['--address', options.address]]
      });
      lines.splice(5, 0, ['new validator', options.address]);

      printResult(lines, {
        ok: true,
        sedLite: {
          operation: 'validator-set',
          validatorAddress: options.address
        },
        ...result,
        recommendedCommands
      });
    }
  );

  sedLite
    .command('module')
    .description('Read whether a module is enabled for the SED Lite profile')
    .requiredOption('--module <address>', 'Module address to inspect')
    .option('--name <name>', 'Wallet name', 'main')
    .action(async (options: { module: string; name: string }) => {
      if (!isAddress(options.module)) {
        throw new Error('--module must be a valid 20-byte hex address');
      }

      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.call({
        chain: walletRecord.chain,
        to: walletRecord.walletAddress,
        data: encodeSedLiteModuleRead(options.module)
      });
      const enabled = decodeSedLiteModuleRead(result.result);

      printResult(sedLiteModuleLines(walletRecord, options.module, enabled), {
        ok: true,
        walletName: walletRecord.walletName,
        walletAddress: walletRecord.walletAddress,
        chain: result.chain,
        chainId: result.chainId,
        moduleAddress: options.module,
        enabled
      });
    });

  withPaymasterOptions(
    sedLite
      .command('module-add')
      .description('Enable a module for the SED Lite profile via a self-call')
      .requiredOption('--module <address>', 'Module address to enable')
      .option('--name <name>', 'Wallet name', 'main')
      .option('--broadcast', 'Broadcast the transaction instead of returning a preview', false)
  ).action(
    async (options: {
      module: string;
      name: string;
      broadcast?: boolean;
      paymasterMode?: string;
      paymasterAddress?: string;
      paymasterToken?: string;
    }) => {
      if (!isAddress(options.module)) {
        throw new Error('--module must be a valid 20-byte hex address');
      }

      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.writeContract({
        wallet: walletRecord,
        to: walletRecord.walletAddress,
        data: encodeSedLiteAddModule(options.module),
        broadcast: Boolean(options.broadcast),
        paymaster: resolvePaymasterInput(options)
      });

      const lines = linesForWalletSubcommandWriteResult(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'module-add'],
        args: [['--module', options.module]]
      });
      const recommendedCommands = buildWalletSubcommandWriteRecommendedCommands(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'module-add'],
        args: [['--module', options.module]]
      });
      lines.splice(5, 0, ['module', options.module]);

      printResult(lines, {
        ok: true,
        sedLite: {
          operation: 'module-add',
          moduleAddress: options.module
        },
        ...result,
        recommendedCommands
      });
    }
  );

  withPaymasterOptions(
    sedLite
      .command('module-remove')
      .description('Disable a module for the SED Lite profile via a self-call')
      .requiredOption('--module <address>', 'Module address to disable')
      .option('--name <name>', 'Wallet name', 'main')
      .option('--broadcast', 'Broadcast the transaction instead of returning a preview', false)
  ).action(
    async (options: {
      module: string;
      name: string;
      broadcast?: boolean;
      paymasterMode?: string;
      paymasterAddress?: string;
      paymasterToken?: string;
    }) => {
      if (!isAddress(options.module)) {
        throw new Error('--module must be a valid 20-byte hex address');
      }

      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.writeContract({
        wallet: walletRecord,
        to: walletRecord.walletAddress,
        data: encodeSedLiteRemoveModule(options.module),
        broadcast: Boolean(options.broadcast),
        paymaster: resolvePaymasterInput(options)
      });

      const lines = linesForWalletSubcommandWriteResult(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'module-remove'],
        args: [['--module', options.module]]
      });
      const recommendedCommands = buildWalletSubcommandWriteRecommendedCommands(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'module-remove'],
        args: [['--module', options.module]]
      });
      lines.splice(5, 0, ['module', options.module]);

      printResult(lines, {
        ok: true,
        sedLite: {
          operation: 'module-remove',
          moduleAddress: options.module
        },
        ...result,
        recommendedCommands
      });
    }
  );

  sedLite
    .command('limit')
    .description('Read the current native per-transaction spend cap for the SED Lite profile')
    .option('--name <name>', 'Wallet name', 'main')
    .action(async (options: { name: string }) => {
      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.call({
        chain: walletRecord.chain,
        to: walletRecord.walletAddress,
        data: encodeSedLiteNativeSpendCapRead()
      });
      const state = decodeSedLiteNativeSpendCapRead(result.result);

      printResult(sedLiteNativeSpendCapLines(walletRecord, state), {
        ok: true,
        walletName: walletRecord.walletName,
        walletAddress: walletRecord.walletAddress,
        chain: result.chain,
        chainId: result.chainId,
        nativeSpendCap: {
          enabled: state.enabled,
          maxPerTx: state.maxPerTx.toString(),
          maxPerTxFormatted: ethers.formatUnits(state.maxPerTx, NATIVE_TOKEN_DECIMALS),
          decimals: NATIVE_TOKEN_DECIMALS
        }
      });
    });

  withPaymasterOptions(
    sedLite
      .command('limit-set')
      .description('Set the native per-transaction spend cap for the SED Lite profile via a self-call')
      .requiredOption('--amount <value>', 'Maximum native ETH amount allowed per transaction')
      .option('--name <name>', 'Wallet name', 'main')
      .option('--broadcast', 'Broadcast the transaction instead of returning a preview', false)
  ).action(
    async (options: {
      amount: string;
      name: string;
      broadcast?: boolean;
      paymasterMode?: string;
      paymasterAddress?: string;
      paymasterToken?: string;
    }) => {
      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const amountWei = parseNativeAmount(options.amount);
      if (amountWei <= 0n) {
        throw new Error('--amount must be greater than zero');
      }

      const result = await provider.writeContract({
        wallet: walletRecord,
        to: walletRecord.walletAddress,
        data: encodeSedLiteSetNativeSpendCap(amountWei),
        broadcast: Boolean(options.broadcast),
        paymaster: resolvePaymasterInput(options)
      });

      const lines = linesForWalletSubcommandWriteResult(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'limit-set'],
        args: [['--amount', options.amount]]
      });
      const recommendedCommands = buildWalletSubcommandWriteRecommendedCommands(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'limit-set'],
        args: [['--amount', options.amount]]
      });
      lines.splice(5, 0, ['max per tx', options.amount]);
      lines.splice(6, 0, ['max per tx wei', amountWei.toString()]);

      printResult(lines, {
        ok: true,
        sedLite: {
          operation: 'limit-set',
          maxPerTx: options.amount,
          maxPerTxWei: amountWei.toString(),
          decimals: NATIVE_TOKEN_DECIMALS
        },
        ...result,
        recommendedCommands
      });
    }
  );

  withPaymasterOptions(
    sedLite
      .command('limit-remove')
      .description('Remove the native per-transaction spend cap for the SED Lite profile via a self-call')
      .option('--name <name>', 'Wallet name', 'main')
      .option('--broadcast', 'Broadcast the transaction instead of returning a preview', false)
  ).action(
    async (options: {
      name: string;
      broadcast?: boolean;
      paymasterMode?: string;
      paymasterAddress?: string;
      paymasterToken?: string;
    }) => {
      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.writeContract({
        wallet: walletRecord,
        to: walletRecord.walletAddress,
        data: encodeSedLiteRemoveNativeSpendCap(),
        broadcast: Boolean(options.broadcast),
        paymaster: resolvePaymasterInput(options)
      });

      const lines = linesForWalletSubcommandWriteResult(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'limit-remove']
      });
      const recommendedCommands = buildWalletSubcommandWriteRecommendedCommands(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'limit-remove']
      });

      printResult(lines, {
        ok: true,
        sedLite: {
          operation: 'limit-remove'
        },
        ...result,
        recommendedCommands
      });
    }
  );

  nativeCapHook
    .command('show')
    .description('Read the current per-transaction native cap stored for this account in a NativePerTxLimitHook')
    .requiredOption('--hook <address>', 'NativePerTxLimitHook address')
    .option('--name <name>', 'Wallet name', 'main')
    .action(async (options: { hook: string; name: string }) => {
      if (!isAddress(options.hook)) {
        throw new Error('--hook must be a valid 20-byte hex address');
      }

      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.call({
        chain: walletRecord.chain,
        to: options.hook,
        data: encodeNativePerTxLimitHookRead(walletRecord.walletAddress)
      });
      const state = decodeNativePerTxLimitHookRead(result.result);

      printResult(nativePerTxLimitHookLines(walletRecord, options.hook, state), {
        ok: true,
        walletName: walletRecord.walletName,
        walletAddress: walletRecord.walletAddress,
        chain: result.chain,
        chainId: result.chainId,
        hookAddress: options.hook,
        state: {
          enabled: state.enabled,
          maxPerTx: state.maxPerTx.toString(),
          maxPerTxFormatted: ethers.formatUnits(state.maxPerTx, NATIVE_TOKEN_DECIMALS),
          decimals: NATIVE_TOKEN_DECIMALS
        }
      });
    });

  withPaymasterOptions(
    nativeCapHook
      .command('enable')
      .description('Enable a NativePerTxLimitHook for this SED Lite account and initialize its cap')
      .requiredOption('--hook <address>', 'NativePerTxLimitHook address')
      .requiredOption('--amount <value>', 'Maximum native ETH amount allowed per transaction')
      .option('--name <name>', 'Wallet name', 'main')
      .option('--broadcast', 'Broadcast the transaction instead of returning a preview', false)
  ).action(
    async (options: {
      hook: string;
      amount: string;
      name: string;
      broadcast?: boolean;
      paymasterMode?: string;
      paymasterAddress?: string;
      paymasterToken?: string;
    }) => {
      if (!isAddress(options.hook)) {
        throw new Error('--hook must be a valid 20-byte hex address');
      }

      const amountWei = parseNativeAmount(options.amount);
      if (amountWei <= 0n) {
        throw new Error('--amount must be greater than zero');
      }

      const initData = ethers.AbiCoder.defaultAbiCoder().encode(['uint256'], [amountWei]);
      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.writeContract({
        wallet: walletRecord,
        to: walletRecord.walletAddress,
        data: encodeSedLiteAddValidationHook(options.hook, initData),
        broadcast: Boolean(options.broadcast),
        paymaster: resolvePaymasterInput(options)
      });

      const lines = linesForWalletSubcommandWriteResult(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'native-cap-hook', 'enable'],
        args: [
          ['--hook', options.hook],
          ['--amount', options.amount]
        ]
      });
      const recommendedCommands = buildWalletSubcommandWriteRecommendedCommands(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'native-cap-hook', 'enable'],
        args: [
          ['--hook', options.hook],
          ['--amount', options.amount]
        ]
      });
      lines.splice(5, 0, ['hook', options.hook]);
      lines.splice(6, 0, ['max per tx', options.amount]);
      lines.splice(7, 0, ['max per tx wei', amountWei.toString()]);

      printResult(lines, {
        ok: true,
        sedLite: {
          operation: 'native-cap-hook-enable',
          hookAddress: options.hook,
          maxPerTx: options.amount,
          maxPerTxWei: amountWei.toString(),
          decimals: NATIVE_TOKEN_DECIMALS
        },
        ...result,
        recommendedCommands
      });
    }
  );

  withPaymasterOptions(
    nativeCapHook
      .command('set')
      .description('Update the native per-transaction cap stored in a NativePerTxLimitHook')
      .requiredOption('--hook <address>', 'NativePerTxLimitHook address')
      .requiredOption('--amount <value>', 'Maximum native ETH amount allowed per transaction')
      .option('--name <name>', 'Wallet name', 'main')
      .option('--broadcast', 'Broadcast the transaction instead of returning a preview', false)
  ).action(
    async (options: {
      hook: string;
      amount: string;
      name: string;
      broadcast?: boolean;
      paymasterMode?: string;
      paymasterAddress?: string;
      paymasterToken?: string;
    }) => {
      if (!isAddress(options.hook)) {
        throw new Error('--hook must be a valid 20-byte hex address');
      }

      const amountWei = parseNativeAmount(options.amount);
      if (amountWei <= 0n) {
        throw new Error('--amount must be greater than zero');
      }

      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.writeContract({
        wallet: walletRecord,
        to: options.hook,
        data: encodeNativePerTxLimitHookSet(amountWei),
        broadcast: Boolean(options.broadcast),
        paymaster: resolvePaymasterInput(options)
      });

      const lines = linesForWalletSubcommandWriteResult(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'native-cap-hook', 'set'],
        args: [
          ['--hook', options.hook],
          ['--amount', options.amount]
        ]
      });
      const recommendedCommands = buildWalletSubcommandWriteRecommendedCommands(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'native-cap-hook', 'set'],
        args: [
          ['--hook', options.hook],
          ['--amount', options.amount]
        ]
      });
      lines.splice(5, 0, ['hook', options.hook]);
      lines.splice(6, 0, ['max per tx', options.amount]);
      lines.splice(7, 0, ['max per tx wei', amountWei.toString()]);

      printResult(lines, {
        ok: true,
        sedLite: {
          operation: 'native-cap-hook-set',
          hookAddress: options.hook,
          maxPerTx: options.amount,
          maxPerTxWei: amountWei.toString(),
          decimals: NATIVE_TOKEN_DECIMALS
        },
        ...result,
        recommendedCommands
      });
    }
  );

  withPaymasterOptions(
    nativeCapHook
      .command('remove')
      .description('Remove the native per-transaction cap stored in a NativePerTxLimitHook while keeping the hook enabled')
      .requiredOption('--hook <address>', 'NativePerTxLimitHook address')
      .option('--name <name>', 'Wallet name', 'main')
      .option('--broadcast', 'Broadcast the transaction instead of returning a preview', false)
  ).action(
    async (options: {
      hook: string;
      name: string;
      broadcast?: boolean;
      paymasterMode?: string;
      paymasterAddress?: string;
      paymasterToken?: string;
    }) => {
      if (!isAddress(options.hook)) {
        throw new Error('--hook must be a valid 20-byte hex address');
      }

      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.writeContract({
        wallet: walletRecord,
        to: options.hook,
        data: encodeNativePerTxLimitHookRemove(),
        broadcast: Boolean(options.broadcast),
        paymaster: resolvePaymasterInput(options)
      });

      const lines = linesForWalletSubcommandWriteResult(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'native-cap-hook', 'remove'],
        args: [['--hook', options.hook]]
      });
      const recommendedCommands = buildWalletSubcommandWriteRecommendedCommands(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'native-cap-hook', 'remove'],
        args: [['--hook', options.hook]]
      });
      lines.splice(5, 0, ['hook', options.hook]);

      printResult(lines, {
        ok: true,
        sedLite: {
          operation: 'native-cap-hook-remove',
          hookAddress: options.hook
        },
        ...result,
        recommendedCommands
      });
    }
  );

  withPaymasterOptions(
    nativeCapHook
      .command('disable')
      .description('Disable a NativePerTxLimitHook for this SED Lite account')
      .requiredOption('--hook <address>', 'NativePerTxLimitHook address')
      .option('--name <name>', 'Wallet name', 'main')
      .option('--broadcast', 'Broadcast the transaction instead of returning a preview', false)
  ).action(
    async (options: {
      hook: string;
      name: string;
      broadcast?: boolean;
      paymasterMode?: string;
      paymasterAddress?: string;
      paymasterToken?: string;
    }) => {
      if (!isAddress(options.hook)) {
        throw new Error('--hook must be a valid 20-byte hex address');
      }

      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.writeContract({
        wallet: walletRecord,
        to: walletRecord.walletAddress,
        data: encodeSedLiteRemoveValidationHook(options.hook),
        broadcast: Boolean(options.broadcast),
        paymaster: resolvePaymasterInput(options)
      });

      const lines = linesForWalletSubcommandWriteResult(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'native-cap-hook', 'disable'],
        args: [['--hook', options.hook]]
      });
      const recommendedCommands = buildWalletSubcommandWriteRecommendedCommands(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'native-cap-hook', 'disable'],
        args: [['--hook', options.hook]]
      });
      lines.splice(5, 0, ['hook', options.hook]);

      printResult(lines, {
        ok: true,
        sedLite: {
          operation: 'native-cap-hook-disable',
          hookAddress: options.hook
        },
        ...result,
        recommendedCommands
      });
    }
  );

  targetAllowlistHook
    .command('show')
    .description('Read the current target allowlist state stored for this account in a TargetAllowlistHook')
    .requiredOption('--hook <address>', 'TargetAllowlistHook address')
    .option('--name <name>', 'Wallet name', 'main')
    .action(async (options: { hook: string; name: string }) => {
      if (!isAddress(options.hook)) {
        throw new Error('--hook must be a valid 20-byte hex address');
      }

      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.call({
        chain: walletRecord.chain,
        to: options.hook,
        data: encodeTargetAllowlistHookStateRead(walletRecord.walletAddress)
      });
      const state = decodeTargetAllowlistHookStateRead(result.result);

      printResult(targetAllowlistHookStateLines(walletRecord, options.hook, state), {
        ok: true,
        walletName: walletRecord.walletName,
        walletAddress: walletRecord.walletAddress,
        chain: result.chain,
        chainId: result.chainId,
        hookAddress: options.hook,
        state: {
          enabled: state.enabled,
          targetCount: state.targets.length,
          targets: state.targets
        }
      });
    });

  targetAllowlistHook
    .command('target')
    .description('Read whether a target address is currently allowlisted in a TargetAllowlistHook')
    .requiredOption('--hook <address>', 'TargetAllowlistHook address')
    .requiredOption('--target <address>', 'Target address to inspect')
    .option('--name <name>', 'Wallet name', 'main')
    .action(async (options: { hook: string; target: string; name: string }) => {
      if (!isAddress(options.hook)) {
        throw new Error('--hook must be a valid 20-byte hex address');
      }
      if (!isAddress(options.target)) {
        throw new Error('--target must be a valid 20-byte hex address');
      }

      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.call({
        chain: walletRecord.chain,
        to: options.hook,
        data: encodeTargetAllowlistHookTargetRead(walletRecord.walletAddress, options.target)
      });
      const allowed = decodeTargetAllowlistHookTargetRead(result.result);

      printResult(targetAllowlistHookTargetLines(walletRecord, options.hook, options.target, allowed), {
        ok: true,
        walletName: walletRecord.walletName,
        walletAddress: walletRecord.walletAddress,
        chain: result.chain,
        chainId: result.chainId,
        hookAddress: options.hook,
        targetAddress: options.target,
        allowed
      });
    });

  withPaymasterOptions(
    targetAllowlistHook
      .command('enable')
      .description('Enable a TargetAllowlistHook for this SED Lite account and initialize its target allowlist')
      .requiredOption('--hook <address>', 'TargetAllowlistHook address')
      .requiredOption('--target <address>', 'Allowed target address', collectOptionValue, [])
      .option('--name <name>', 'Wallet name', 'main')
      .option('--broadcast', 'Broadcast the transaction instead of returning a preview', false)
  ).action(
    async (options: {
      hook: string;
      target: string[];
      name: string;
      broadcast?: boolean;
      paymasterMode?: string;
      paymasterAddress?: string;
      paymasterToken?: string;
    }) => {
      if (!isAddress(options.hook)) {
        throw new Error('--hook must be a valid 20-byte hex address');
      }
      if (options.target.length === 0) {
        throw new Error('Provide at least one --target address');
      }
      options.target.forEach((target) => {
        if (!isAddress(target)) {
          throw new Error(`Invalid --target address: ${target}`);
        }
      });

      const initData = encodeTargetAllowlistHookInit(options.target);
      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.writeContract({
        wallet: walletRecord,
        to: walletRecord.walletAddress,
        data: encodeSedLiteAddValidationHook(options.hook, initData),
        broadcast: Boolean(options.broadcast),
        paymaster: resolvePaymasterInput(options)
      });

      const lines = linesForWalletSubcommandWriteResult(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'target-allowlist-hook', 'enable'],
        args: [
          ['--hook', options.hook],
          ['--target', options.target]
        ]
      });
      const recommendedCommands = buildWalletSubcommandWriteRecommendedCommands(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'target-allowlist-hook', 'enable'],
        args: [
          ['--hook', options.hook],
          ['--target', options.target]
        ]
      });
      lines.splice(5, 0, ['hook', options.hook]);
      lines.splice(6, 0, ['targets', options.target.join(', ')]);

      printResult(lines, {
        ok: true,
        sedLite: {
          operation: 'target-allowlist-hook-enable',
          hookAddress: options.hook,
          targets: options.target
        },
        ...result,
        recommendedCommands
      });
    }
  );

  withPaymasterOptions(
    targetAllowlistHook
      .command('add')
      .description('Add one allowlisted target address inside a TargetAllowlistHook')
      .requiredOption('--hook <address>', 'TargetAllowlistHook address')
      .requiredOption('--target <address>', 'Target address to allowlist')
      .option('--name <name>', 'Wallet name', 'main')
      .option('--broadcast', 'Broadcast the transaction instead of returning a preview', false)
  ).action(
    async (options: {
      hook: string;
      target: string;
      name: string;
      broadcast?: boolean;
      paymasterMode?: string;
      paymasterAddress?: string;
      paymasterToken?: string;
    }) => {
      if (!isAddress(options.hook)) {
        throw new Error('--hook must be a valid 20-byte hex address');
      }
      if (!isAddress(options.target)) {
        throw new Error('--target must be a valid 20-byte hex address');
      }

      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.writeContract({
        wallet: walletRecord,
        to: options.hook,
        data: encodeTargetAllowlistHookAdd(options.target),
        broadcast: Boolean(options.broadcast),
        paymaster: resolvePaymasterInput(options)
      });

      const lines = linesForWalletSubcommandWriteResult(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'target-allowlist-hook', 'add'],
        args: [
          ['--hook', options.hook],
          ['--target', options.target]
        ]
      });
      const recommendedCommands = buildWalletSubcommandWriteRecommendedCommands(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'target-allowlist-hook', 'add'],
        args: [
          ['--hook', options.hook],
          ['--target', options.target]
        ]
      });
      lines.splice(5, 0, ['hook', options.hook]);
      lines.splice(6, 0, ['target', options.target]);

      printResult(lines, {
        ok: true,
        sedLite: {
          operation: 'target-allowlist-hook-add',
          hookAddress: options.hook,
          targetAddress: options.target
        },
        ...result,
        recommendedCommands
      });
    }
  );

  withPaymasterOptions(
    targetAllowlistHook
      .command('remove')
      .description('Remove one allowlisted target address from a TargetAllowlistHook while keeping the hook enabled')
      .requiredOption('--hook <address>', 'TargetAllowlistHook address')
      .requiredOption('--target <address>', 'Target address to remove from the allowlist')
      .option('--name <name>', 'Wallet name', 'main')
      .option('--broadcast', 'Broadcast the transaction instead of returning a preview', false)
  ).action(
    async (options: {
      hook: string;
      target: string;
      name: string;
      broadcast?: boolean;
      paymasterMode?: string;
      paymasterAddress?: string;
      paymasterToken?: string;
    }) => {
      if (!isAddress(options.hook)) {
        throw new Error('--hook must be a valid 20-byte hex address');
      }
      if (!isAddress(options.target)) {
        throw new Error('--target must be a valid 20-byte hex address');
      }

      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.writeContract({
        wallet: walletRecord,
        to: options.hook,
        data: encodeTargetAllowlistHookRemove(options.target),
        broadcast: Boolean(options.broadcast),
        paymaster: resolvePaymasterInput(options)
      });

      const lines = linesForWalletSubcommandWriteResult(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'target-allowlist-hook', 'remove'],
        args: [
          ['--hook', options.hook],
          ['--target', options.target]
        ]
      });
      const recommendedCommands = buildWalletSubcommandWriteRecommendedCommands(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'target-allowlist-hook', 'remove'],
        args: [
          ['--hook', options.hook],
          ['--target', options.target]
        ]
      });
      lines.splice(5, 0, ['hook', options.hook]);
      lines.splice(6, 0, ['target', options.target]);

      printResult(lines, {
        ok: true,
        sedLite: {
          operation: 'target-allowlist-hook-remove',
          hookAddress: options.hook,
          targetAddress: options.target
        },
        ...result,
        recommendedCommands
      });
    }
  );

  withPaymasterOptions(
    targetAllowlistHook
      .command('disable')
      .description('Disable a TargetAllowlistHook for this SED Lite account')
      .requiredOption('--hook <address>', 'TargetAllowlistHook address')
      .option('--name <name>', 'Wallet name', 'main')
      .option('--broadcast', 'Broadcast the transaction instead of returning a preview', false)
  ).action(
    async (options: {
      hook: string;
      name: string;
      broadcast?: boolean;
      paymasterMode?: string;
      paymasterAddress?: string;
      paymasterToken?: string;
    }) => {
      if (!isAddress(options.hook)) {
        throw new Error('--hook must be a valid 20-byte hex address');
      }

      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.writeContract({
        wallet: walletRecord,
        to: walletRecord.walletAddress,
        data: encodeSedLiteRemoveValidationHook(options.hook),
        broadcast: Boolean(options.broadcast),
        paymaster: resolvePaymasterInput(options)
      });

      const lines = linesForWalletSubcommandWriteResult(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'target-allowlist-hook', 'disable'],
        args: [['--hook', options.hook]]
      });
      const recommendedCommands = buildWalletSubcommandWriteRecommendedCommands(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'target-allowlist-hook', 'disable'],
        args: [['--hook', options.hook]]
      });
      lines.splice(5, 0, ['hook', options.hook]);

      printResult(lines, {
        ok: true,
        sedLite: {
          operation: 'target-allowlist-hook-disable',
          hookAddress: options.hook
        },
        ...result,
        recommendedCommands
      });
    }
  );

  selectorAllowlistHook
    .command('show')
    .description(
      'Read the current target and selector allowlist state stored for this account in a TargetSelectorAllowlistHook'
    )
    .requiredOption('--hook <address>', 'TargetSelectorAllowlistHook address')
    .option('--name <name>', 'Wallet name', 'main')
    .action(async (options: { hook: string; name: string }) => {
      if (!isAddress(options.hook)) {
        throw new Error('--hook must be a valid 20-byte hex address');
      }

      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.call({
        chain: walletRecord.chain,
        to: options.hook,
        data: encodeTargetSelectorAllowlistHookStateRead(walletRecord.walletAddress)
      });
      const state = decodeTargetSelectorAllowlistHookStateRead(result.result);

      printResult(selectorAllowlistHookStateLines(walletRecord, options.hook, state), {
        ok: true,
        walletName: walletRecord.walletName,
        walletAddress: walletRecord.walletAddress,
        chain: result.chain,
        chainId: result.chainId,
        hookAddress: options.hook,
        state: {
          enabled: state.enabled,
          targetCount: state.targets.length,
          targets: state.targets,
          selectorRuleCount: state.selectorRules.length,
          selectorRules: state.selectorRules
        }
      });
    });

  selectorAllowlistHook
    .command('target')
    .description(
      'Read whether a target address is currently allowlisted for empty-calldata/native sends in a TargetSelectorAllowlistHook'
    )
    .requiredOption('--hook <address>', 'TargetSelectorAllowlistHook address')
    .requiredOption('--target <address>', 'Target address to inspect')
    .option('--name <name>', 'Wallet name', 'main')
    .action(async (options: { hook: string; target: string; name: string }) => {
      if (!isAddress(options.hook)) {
        throw new Error('--hook must be a valid 20-byte hex address');
      }
      if (!isAddress(options.target)) {
        throw new Error('--target must be a valid 20-byte hex address');
      }

      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.call({
        chain: walletRecord.chain,
        to: options.hook,
        data: encodeTargetSelectorAllowlistHookTargetRead(
          walletRecord.walletAddress,
          options.target
        )
      });
      const allowed = decodeTargetSelectorAllowlistHookTargetRead(result.result);

      printResult(
        selectorAllowlistHookTargetLines(walletRecord, options.hook, options.target, allowed),
        {
          ok: true,
          walletName: walletRecord.walletName,
          walletAddress: walletRecord.walletAddress,
          chain: result.chain,
          chainId: result.chainId,
          hookAddress: options.hook,
          targetAddress: options.target,
          allowed
        }
      );
    });

  selectorAllowlistHook
    .command('selector')
    .description(
      'Read whether a specific target and function selector pair is currently allowlisted in a TargetSelectorAllowlistHook'
    )
    .requiredOption('--hook <address>', 'TargetSelectorAllowlistHook address')
    .requiredOption('--target <address>', 'Target address to inspect')
    .requiredOption('--selector <selector>', 'Function selector to inspect, for example 0xa9059cbb')
    .option('--name <name>', 'Wallet name', 'main')
    .action(async (options: { hook: string; target: string; selector: string; name: string }) => {
      if (!isAddress(options.hook)) {
        throw new Error('--hook must be a valid 20-byte hex address');
      }
      if (!isAddress(options.target)) {
        throw new Error('--target must be a valid 20-byte hex address');
      }

      const selector = normalizeFunctionSelector(options.selector);
      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.call({
        chain: walletRecord.chain,
        to: options.hook,
        data: encodeTargetSelectorAllowlistHookSelectorRead(
          walletRecord.walletAddress,
          options.target,
          selector
        )
      });
      const allowed = decodeTargetSelectorAllowlistHookSelectorRead(result.result);

      printResult(
        selectorAllowlistHookSelectorLines(
          walletRecord,
          options.hook,
          options.target,
          selector,
          allowed
        ),
        {
          ok: true,
          walletName: walletRecord.walletName,
          walletAddress: walletRecord.walletAddress,
          chain: result.chain,
          chainId: result.chainId,
          hookAddress: options.hook,
          targetAddress: options.target,
          selector,
          allowed
        }
      );
    });

  withPaymasterOptions(
    selectorAllowlistHook
      .command('enable')
      .description(
        'Enable a TargetSelectorAllowlistHook for this SED Lite account and initialize its target and selector allowlists'
      )
      .requiredOption('--hook <address>', 'TargetSelectorAllowlistHook address')
      .option('--target <address>', 'Allowed target for empty-calldata/native sends', collectOptionValue, [])
      .option(
        '--selector-rule <target:selector>',
        'Allowed contract-call pair in the format <target>:<selector>',
        collectOptionValue,
        []
      )
      .option('--name <name>', 'Wallet name', 'main')
      .option('--broadcast', 'Broadcast the transaction instead of returning a preview', false)
  ).action(
    async (options: {
      hook: string;
      target: string[];
      selectorRule: string[];
      name: string;
      broadcast?: boolean;
      paymasterMode?: string;
      paymasterAddress?: string;
      paymasterToken?: string;
    }) => {
      if (!isAddress(options.hook)) {
        throw new Error('--hook must be a valid 20-byte hex address');
      }
      options.target.forEach((target) => {
        if (!isAddress(target)) {
          throw new Error(`Invalid --target address: ${target}`);
        }
      });

      const selectorRules = options.selectorRule.map((value) => parseSelectorRuleValue(value));
      if (options.target.length === 0 && selectorRules.length === 0) {
        throw new Error('Provide at least one --target or --selector-rule entry');
      }

      const initData = encodeTargetSelectorAllowlistHookInit(options.target, selectorRules);
      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.writeContract({
        wallet: walletRecord,
        to: walletRecord.walletAddress,
        data: encodeSedLiteAddValidationHook(options.hook, initData),
        broadcast: Boolean(options.broadcast),
        paymaster: resolvePaymasterInput(options)
      });

      const lines = linesForWalletSubcommandWriteResult(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'selector-allowlist-hook', 'enable'],
        args: [
          ['--hook', options.hook],
          ['--target', options.target],
          [
            '--selector-rule',
            selectorRules.map((rule) => `${rule.target}:${rule.selector}`)
          ]
        ]
      });
      const recommendedCommands = buildWalletSubcommandWriteRecommendedCommands(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'selector-allowlist-hook', 'enable'],
        args: [
          ['--hook', options.hook],
          ['--target', options.target],
          [
            '--selector-rule',
            selectorRules.map((rule) => `${rule.target}:${rule.selector}`)
          ]
        ]
      });
      lines.splice(5, 0, ['hook', options.hook]);
      lines.splice(6, 0, ['targets', options.target.length > 0 ? options.target.join(', ') : 'none']);
      lines.splice(
        7,
        0,
        [
          'selectors',
          selectorRules.length > 0
            ? selectorRules.map((rule) => `${rule.target}:${rule.selector}`).join(', ')
            : 'none'
        ]
      );

      printResult(lines, {
        ok: true,
        sedLite: {
          operation: 'selector-allowlist-hook-enable',
          hookAddress: options.hook,
          targets: options.target,
          selectorRules
        },
        ...result,
        recommendedCommands
      });
    }
  );

  withPaymasterOptions(
    selectorAllowlistHook
      .command('target-add')
      .description(
        'Add one allowlisted target for empty-calldata/native sends inside a TargetSelectorAllowlistHook'
      )
      .requiredOption('--hook <address>', 'TargetSelectorAllowlistHook address')
      .requiredOption('--target <address>', 'Target address to allowlist')
      .option('--name <name>', 'Wallet name', 'main')
      .option('--broadcast', 'Broadcast the transaction instead of returning a preview', false)
  ).action(
    async (options: {
      hook: string;
      target: string;
      name: string;
      broadcast?: boolean;
      paymasterMode?: string;
      paymasterAddress?: string;
      paymasterToken?: string;
    }) => {
      if (!isAddress(options.hook)) {
        throw new Error('--hook must be a valid 20-byte hex address');
      }
      if (!isAddress(options.target)) {
        throw new Error('--target must be a valid 20-byte hex address');
      }

      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.writeContract({
        wallet: walletRecord,
        to: options.hook,
        data: encodeTargetSelectorAllowlistHookAddTarget(options.target),
        broadcast: Boolean(options.broadcast),
        paymaster: resolvePaymasterInput(options)
      });

      const lines = linesForWalletSubcommandWriteResult(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'selector-allowlist-hook', 'target-add'],
        args: [
          ['--hook', options.hook],
          ['--target', options.target]
        ]
      });
      const recommendedCommands = buildWalletSubcommandWriteRecommendedCommands(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'selector-allowlist-hook', 'target-add'],
        args: [
          ['--hook', options.hook],
          ['--target', options.target]
        ]
      });
      lines.splice(5, 0, ['hook', options.hook]);
      lines.splice(6, 0, ['target', options.target]);

      printResult(lines, {
        ok: true,
        sedLite: {
          operation: 'selector-allowlist-hook-target-add',
          hookAddress: options.hook,
          targetAddress: options.target
        },
        ...result,
        recommendedCommands
      });
    }
  );

  withPaymasterOptions(
    selectorAllowlistHook
      .command('target-remove')
      .description(
        'Remove one allowlisted target for empty-calldata/native sends from a TargetSelectorAllowlistHook'
      )
      .requiredOption('--hook <address>', 'TargetSelectorAllowlistHook address')
      .requiredOption('--target <address>', 'Target address to remove from the allowlist')
      .option('--name <name>', 'Wallet name', 'main')
      .option('--broadcast', 'Broadcast the transaction instead of returning a preview', false)
  ).action(
    async (options: {
      hook: string;
      target: string;
      name: string;
      broadcast?: boolean;
      paymasterMode?: string;
      paymasterAddress?: string;
      paymasterToken?: string;
    }) => {
      if (!isAddress(options.hook)) {
        throw new Error('--hook must be a valid 20-byte hex address');
      }
      if (!isAddress(options.target)) {
        throw new Error('--target must be a valid 20-byte hex address');
      }

      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.writeContract({
        wallet: walletRecord,
        to: options.hook,
        data: encodeTargetSelectorAllowlistHookRemoveTarget(options.target),
        broadcast: Boolean(options.broadcast),
        paymaster: resolvePaymasterInput(options)
      });

      const lines = linesForWalletSubcommandWriteResult(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'selector-allowlist-hook', 'target-remove'],
        args: [
          ['--hook', options.hook],
          ['--target', options.target]
        ]
      });
      const recommendedCommands = buildWalletSubcommandWriteRecommendedCommands(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'selector-allowlist-hook', 'target-remove'],
        args: [
          ['--hook', options.hook],
          ['--target', options.target]
        ]
      });
      lines.splice(5, 0, ['hook', options.hook]);
      lines.splice(6, 0, ['target', options.target]);

      printResult(lines, {
        ok: true,
        sedLite: {
          operation: 'selector-allowlist-hook-target-remove',
          hookAddress: options.hook,
          targetAddress: options.target
        },
        ...result,
        recommendedCommands
      });
    }
  );

  withPaymasterOptions(
    selectorAllowlistHook
      .command('selector-add')
      .description('Add one allowlisted target and selector pair inside a TargetSelectorAllowlistHook')
      .requiredOption('--hook <address>', 'TargetSelectorAllowlistHook address')
      .requiredOption('--target <address>', 'Target contract address to allowlist')
      .requiredOption('--selector <selector>', 'Function selector to allowlist, for example 0xa9059cbb')
      .option('--name <name>', 'Wallet name', 'main')
      .option('--broadcast', 'Broadcast the transaction instead of returning a preview', false)
  ).action(
    async (options: {
      hook: string;
      target: string;
      selector: string;
      name: string;
      broadcast?: boolean;
      paymasterMode?: string;
      paymasterAddress?: string;
      paymasterToken?: string;
    }) => {
      if (!isAddress(options.hook)) {
        throw new Error('--hook must be a valid 20-byte hex address');
      }
      if (!isAddress(options.target)) {
        throw new Error('--target must be a valid 20-byte hex address');
      }

      const selector = normalizeFunctionSelector(options.selector);
      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.writeContract({
        wallet: walletRecord,
        to: options.hook,
        data: encodeTargetSelectorAllowlistHookAddSelector(options.target, selector),
        broadcast: Boolean(options.broadcast),
        paymaster: resolvePaymasterInput(options)
      });

      const lines = linesForWalletSubcommandWriteResult(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'selector-allowlist-hook', 'selector-add'],
        args: [
          ['--hook', options.hook],
          ['--target', options.target],
          ['--selector', selector]
        ]
      });
      const recommendedCommands = buildWalletSubcommandWriteRecommendedCommands(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'selector-allowlist-hook', 'selector-add'],
        args: [
          ['--hook', options.hook],
          ['--target', options.target],
          ['--selector', selector]
        ]
      });
      lines.splice(5, 0, ['hook', options.hook]);
      lines.splice(6, 0, ['target', options.target]);
      lines.splice(7, 0, ['selector', selector]);

      printResult(lines, {
        ok: true,
        sedLite: {
          operation: 'selector-allowlist-hook-selector-add',
          hookAddress: options.hook,
          targetAddress: options.target,
          selector
        },
        ...result,
        recommendedCommands
      });
    }
  );

  withPaymasterOptions(
    selectorAllowlistHook
      .command('selector-remove')
      .description(
        'Remove one allowlisted target and selector pair from a TargetSelectorAllowlistHook while keeping the hook enabled'
      )
      .requiredOption('--hook <address>', 'TargetSelectorAllowlistHook address')
      .requiredOption('--target <address>', 'Target contract address to remove from the allowlist')
      .requiredOption('--selector <selector>', 'Function selector to remove, for example 0xa9059cbb')
      .option('--name <name>', 'Wallet name', 'main')
      .option('--broadcast', 'Broadcast the transaction instead of returning a preview', false)
  ).action(
    async (options: {
      hook: string;
      target: string;
      selector: string;
      name: string;
      broadcast?: boolean;
      paymasterMode?: string;
      paymasterAddress?: string;
      paymasterToken?: string;
    }) => {
      if (!isAddress(options.hook)) {
        throw new Error('--hook must be a valid 20-byte hex address');
      }
      if (!isAddress(options.target)) {
        throw new Error('--target must be a valid 20-byte hex address');
      }

      const selector = normalizeFunctionSelector(options.selector);
      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.writeContract({
        wallet: walletRecord,
        to: options.hook,
        data: encodeTargetSelectorAllowlistHookRemoveSelector(options.target, selector),
        broadcast: Boolean(options.broadcast),
        paymaster: resolvePaymasterInput(options)
      });

      const lines = linesForWalletSubcommandWriteResult(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'selector-allowlist-hook', 'selector-remove'],
        args: [
          ['--hook', options.hook],
          ['--target', options.target],
          ['--selector', selector]
        ]
      });
      const recommendedCommands = buildWalletSubcommandWriteRecommendedCommands(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'selector-allowlist-hook', 'selector-remove'],
        args: [
          ['--hook', options.hook],
          ['--target', options.target],
          ['--selector', selector]
        ]
      });
      lines.splice(5, 0, ['hook', options.hook]);
      lines.splice(6, 0, ['target', options.target]);
      lines.splice(7, 0, ['selector', selector]);

      printResult(lines, {
        ok: true,
        sedLite: {
          operation: 'selector-allowlist-hook-selector-remove',
          hookAddress: options.hook,
          targetAddress: options.target,
          selector
        },
        ...result,
        recommendedCommands
      });
    }
  );

  withPaymasterOptions(
    selectorAllowlistHook
      .command('disable')
      .description('Disable a TargetSelectorAllowlistHook for this SED Lite account')
      .requiredOption('--hook <address>', 'TargetSelectorAllowlistHook address')
      .option('--name <name>', 'Wallet name', 'main')
      .option('--broadcast', 'Broadcast the transaction instead of returning a preview', false)
  ).action(
    async (options: {
      hook: string;
      name: string;
      broadcast?: boolean;
      paymasterMode?: string;
      paymasterAddress?: string;
      paymasterToken?: string;
    }) => {
      if (!isAddress(options.hook)) {
        throw new Error('--hook must be a valid 20-byte hex address');
      }

      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const result = await provider.writeContract({
        wallet: walletRecord,
        to: walletRecord.walletAddress,
        data: encodeSedLiteRemoveValidationHook(options.hook),
        broadcast: Boolean(options.broadcast),
        paymaster: resolvePaymasterInput(options)
      });

      const lines = linesForWalletSubcommandWriteResult(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'selector-allowlist-hook', 'disable'],
        args: [['--hook', options.hook]]
      });
      const recommendedCommands = buildWalletSubcommandWriteRecommendedCommands(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'sed-lite', 'selector-allowlist-hook', 'disable'],
        args: [['--hook', options.hook]]
      });
      lines.splice(5, 0, ['hook', options.hook]);

      printResult(lines, {
        ok: true,
        sedLite: {
          operation: 'selector-allowlist-hook-disable',
          hookAddress: options.hook
        },
        ...result,
        recommendedCommands
      });
    }
  );

  dailySpendLimit
    .command('show')
    .description(
      'Read the current daily spend-limit state. Defaults to the zkSync base-token slot used for native ETH value spending.'
    )
    .option('--name <name>', 'Wallet name', 'main')
    .option('--token <address>', 'Optional token slot override for advanced/manual inspection')
    .action(async (options: { name: string; token?: string }) => {
      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const tokenAddress = resolveDailySpendLimitTokenAddress(options.token);
      const result = await provider.call({
        chain: walletRecord.chain,
        to: walletRecord.walletAddress,
        data: encodeDailySpendLimitRead(tokenAddress)
      });
      const state = decodeDailySpendLimitRead(result.result, tokenAddress);

      printResult(dailySpendLimitStateLines(walletRecord, state), {
        ok: true,
        walletName: walletRecord.walletName,
        walletAddress: walletRecord.walletAddress,
        chain: result.chain,
        chainId: result.chainId,
        state: {
          tokenAddress: state.tokenAddress,
          isEnabled: state.isEnabled,
          limit: state.limit.toString(),
          limitFormatted: ethers.formatUnits(state.limit, NATIVE_TOKEN_DECIMALS),
          available: state.available.toString(),
          availableFormatted: ethers.formatUnits(state.available, NATIVE_TOKEN_DECIMALS),
          resetTime: state.resetTime.toString(),
          resetsAt: formatResetTime(state.resetTime)
        }
      });
    });

  withPaymasterOptions(
    dailySpendLimit
      .command('set')
      .description(
        'Set the daily native spend limit. This profile currently enforces native token value spending, not generic ERC-20 calldata.'
      )
      .requiredOption('--amount <value>', 'Daily native-token limit in human-readable ETH units')
      .option('--name <name>', 'Wallet name', 'main')
      .option('--token <address>', 'Optional token slot override for advanced/manual usage')
      .option('--broadcast', 'Broadcast the transaction instead of returning a preview', false)
  ).action(
    async (options: {
      amount: string;
      name: string;
      token?: string;
      broadcast?: boolean;
      paymasterMode?: string;
      paymasterAddress?: string;
      paymasterToken?: string;
    }) => {
      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const tokenAddress = resolveDailySpendLimitTokenAddress(options.token);
      const amountWei = parseNativeAmount(options.amount);
      if (amountWei <= 0n) {
        throw new Error('--amount must be greater than zero');
      }

      const result = await provider.writeContract({
        wallet: walletRecord,
        to: walletRecord.walletAddress,
        data: encodeDailySpendLimitSet(amountWei, tokenAddress),
        broadcast: Boolean(options.broadcast),
        paymaster: resolvePaymasterInput(options)
      });

      const lines = linesForWalletSubcommandWriteResult(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'daily-spend-limit', 'set'],
        args: [
          ['--amount', options.amount],
          ['--token', options.token]
        ]
      });
      const recommendedCommands = buildWalletSubcommandWriteRecommendedCommands(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'daily-spend-limit', 'set'],
        args: [
          ['--amount', options.amount],
          ['--token', options.token]
        ]
      });
      lines.splice(5, 0, ['limit', options.amount]);
      lines.splice(6, 0, ['limit wei', amountWei.toString()]);
      lines.splice(7, 0, ['limit token', tokenAddress]);

      printResult(lines, {
        ok: true,
        dailySpendLimit: {
          tokenAddress,
          amount: options.amount,
          amountWei: amountWei.toString(),
          decimals: NATIVE_TOKEN_DECIMALS
        },
        ...result,
        recommendedCommands
      });
    }
  );

  withPaymasterOptions(
    dailySpendLimit
      .command('remove')
      .description(
        'Remove the daily spend limit when the profile state allows it. Removal fails if the current period has partially consumed the limit.'
      )
      .option('--name <name>', 'Wallet name', 'main')
      .option('--token <address>', 'Optional token slot override for advanced/manual usage')
      .option('--broadcast', 'Broadcast the transaction instead of returning a preview', false)
  ).action(
    async (options: {
      name: string;
      token?: string;
      broadcast?: boolean;
      paymasterMode?: string;
      paymasterAddress?: string;
      paymasterToken?: string;
    }) => {
      const walletRecord = requireSmartAccountWallet(await requireWalletRecord(options.name));
      const tokenAddress = resolveDailySpendLimitTokenAddress(options.token);

      const result = await provider.writeContract({
        wallet: walletRecord,
        to: walletRecord.walletAddress,
        data: encodeDailySpendLimitRemove(tokenAddress),
        broadcast: Boolean(options.broadcast),
        paymaster: resolvePaymasterInput(options)
      });

      const lines = linesForWalletSubcommandWriteResult(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'daily-spend-limit', 'remove'],
        args: [['--token', options.token]]
      });
      const recommendedCommands = buildWalletSubcommandWriteRecommendedCommands(result, {
        walletName: walletRecord.walletName,
        commandPath: ['smart-account', 'daily-spend-limit', 'remove'],
        args: [['--token', options.token]]
      });
      lines.splice(5, 0, ['limit token', tokenAddress]);

      printResult(lines, {
        ok: true,
        dailySpendLimit: {
          tokenAddress
        },
        ...result,
        recommendedCommands
      });
    }
  );

  smartAccount
    .command('predict')
    .description('Predict the smart-account deployment address using a zkSync-compatible artifact or built-in profile')
    .option('--artifact <payload>', 'Artifact JSON or @file path')
    .option('--profile <id>', 'Built-in smart-account profile id')
    .option('--constructor-args <payload>', 'JSON array or @file path for constructor arguments')
    .option('--deployment-type <type>', 'createAccount or create2Account')
    .option('--salt <hex>', 'Required for create2Account deployment')
    .option('--name <name>', 'Wallet name', 'main')
    .action(
      async (options: {
        artifact?: string;
        profile?: string;
        constructorArgs?: string;
        deploymentType?: 'createAccount' | 'create2Account';
        salt?: string;
        name: string;
      }) => {
        const walletRecord = await loadWalletSession(options.name);
        if (!walletRecord) throw new Error(`Wallet not found: ${options.name}`);
        const resolved = resolveSmartAccountCommandInput(walletRecord, options);

        const plan = await provider.planSmartAccountDeployment({
          wallet: walletRecord,
          artifact: resolved.artifact,
          deploymentType: resolved.deploymentType,
          constructorArgs: resolved.constructorArgs,
          salt: resolved.salt
        });

        const lines = deploymentPlanLines(plan);
        if (resolved.profile) {
          lines.splice(1, 0, ['profile', resolved.profile.id]);
        }
        const recommendedCommands = {
          deploy: buildSmartAccountDeployCommand(options),
          walletStatus: buildWalletStatusRecommendedCommand(walletRecord.walletName)
        };
        lines.push(['deploy', recommendedCommands.deploy]);
        lines.push(['wallet status', recommendedCommands.walletStatus]);

        printResult(lines, {
          ok: true,
          profile: resolved.profile
            ? {
                id: resolved.profile.id,
                displayName: resolved.profile.displayName
              }
            : undefined,
          plan,
          recommendedCommands
        });
      }
    );

  smartAccount
    .command('deploy')
    .description('Deploy a smart-account contract from a zkSync-compatible artifact or built-in profile')
    .option('--artifact <payload>', 'Artifact JSON or @file path')
    .option('--profile <id>', 'Built-in smart-account profile id')
    .option('--constructor-args <payload>', 'JSON array or @file path for constructor arguments')
    .option('--deployment-type <type>', 'createAccount or create2Account')
    .option('--salt <hex>', 'Required for create2Account deployment')
    .option('--name <name>', 'Wallet name', 'main')
    .option('--no-save', 'Do not update the local wallet record with the deployed execution address')
    .action(
      async (options: {
        artifact?: string;
        profile?: string;
        constructorArgs?: string;
        deploymentType?: 'createAccount' | 'create2Account';
        salt?: string;
        name: string;
        save?: boolean;
      }) => {
        const walletRecord = await loadWalletSession(options.name);
        if (!walletRecord) throw new Error(`Wallet not found: ${options.name}`);
        const resolved = resolveSmartAccountCommandInput(walletRecord, options);

        const result = await provider.deploySmartAccount({
          wallet: walletRecord,
          artifact: resolved.artifact,
          deploymentType: resolved.deploymentType,
          constructorArgs: resolved.constructorArgs,
          salt: resolved.salt
        });

        let savedWallet: WalletSessionRecord | undefined;
        if (options.save !== false) {
          savedWallet = applyWalletSyncMetadata(walletRecord, {
            executionAddress: result.deployedAddress,
            smartAccountProfileId: resolved.profile?.id
          });
          await saveWalletSession(savedWallet);
        }

        const lines = deploymentPlanLines(result);
        if (resolved.profile) {
          lines.splice(1, 0, ['profile', resolved.profile.id]);
        }
        lines.push(['saved', options.save === false ? 'no' : 'yes']);
        const recommendedCommands = savedWallet
          ? {
              status: buildWalletStatusRecommendedCommand(savedWallet.walletName),
              next: buildWalletNextRecommendedCommand(savedWallet.walletName)
            }
          : undefined;
        if (recommendedCommands) {
          lines.push(['after deploy', recommendedCommands.status]);
          lines.push(['after deploy next', recommendedCommands.next]);
        }

        printResult(lines, {
          ok: true,
          profile: resolved.profile
            ? {
                id: resolved.profile.id,
                displayName: resolved.profile.displayName
              }
            : undefined,
          result,
          wallet: savedWallet ? sanitizeWalletRecord(savedWallet) : undefined,
          recommendedCommands
        });
      }
    );

  sedLite.addCommand(nativeCapHook);
  sedLite.addCommand(targetAllowlistHook);
  sedLite.addCommand(selectorAllowlistHook);
  smartAccount.addCommand(sedLite);
  smartAccount.addCommand(dailySpendLimit);
  wallet.addCommand(request);
  wallet.addCommand(signer);
  wallet.addCommand(paymaster);
  wallet.addCommand(smartAccount);

  applyCommandOrder(request, WALLET_REQUEST_HELP_COMMAND_ORDER);
  applyCommandOrder(signer, WALLET_SIGNER_HELP_COMMAND_ORDER);
  applyCommandOrder(smartAccount, WALLET_SMART_ACCOUNT_HELP_COMMAND_ORDER);
  applyCommandOrder(wallet, WALLET_HELP_COMMAND_ORDER);

  return wallet;
}
