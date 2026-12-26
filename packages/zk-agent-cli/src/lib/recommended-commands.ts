import type { PaymasterMode, SessionPolicies } from '@zk-agent/agent-session-protocol';
import { DEFAULT_TESTNET_CHAIN, type RegistryTokenRole, type TokenRegistrySourceDescriptor } from '@zk-agent/agent-core';

function appendPaymasterMode(command: string, paymasterMode?: PaymasterMode): string {
  if (!paymasterMode || paymasterMode === 'none') {
    return command;
  }

  return `${command} --paymaster-mode ${paymasterMode}`;
}

export function buildDefaultsRecommendedCommand(): string {
  return 'zk-agent defaults';
}

export function buildSuiteRecommendedCommand(
  walletName = 'main',
  chain: string = DEFAULT_TESTNET_CHAIN,
  options: {
    includeOnboarding?: boolean;
  } = {}
): string {
  const flags: string[] = [];
  if (walletName !== 'main') {
    flags.push(`--wallet ${walletName}`);
  }
  if (chain !== DEFAULT_TESTNET_CHAIN) {
    flags.push(`--chain ${chain}`);
  }
  if (options.includeOnboarding) {
    flags.push('--include-onboarding');
  }

  return flags.length > 0 ? `zk-agent suite ${flags.join(' ')}` : 'zk-agent suite';
}

export function buildTopLevelNextRecommendedCommand(
  requestId?: string,
  paymasterMode?: PaymasterMode,
  walletName = 'main'
): string {
  const command = requestId
    ? `zk-agent next --request-id ${requestId}`
    : walletName !== 'main'
      ? `zk-agent next --wallet ${walletName}`
      : 'zk-agent next';

  return appendPaymasterMode(command, paymasterMode);
}

export function buildWalletCreateRecommendedCommand(
  paymasterMode?: PaymasterMode,
  walletName = 'main'
): string {
  const command =
    walletName !== 'main'
      ? `zk-agent wallet create --name ${walletName} --await-local`
      : 'zk-agent wallet create --await-local';
  return appendPaymasterMode(command, paymasterMode);
}

export function buildRelayInspectRecommendedCommand(relayUrl = '<url>'): string {
  return `zk-agent relay inspect --relay-url ${relayUrl}`;
}

export function buildRelayBaselineRecommendedCommand(
  relayUrl = '<url>',
  walletName = 'main'
): string {
  return walletName === 'main'
    ? `zk-agent relay baseline --relay-url ${relayUrl}`
    : `zk-agent relay baseline --relay-url ${relayUrl} --wallet ${walletName}`;
}

interface RemoteApprovalPolicyCommandOptions {
  sessionPolicies?: SessionPolicies;
  requestCreatedAt?: string;
}

function inferSessionHours(
  sessionPolicies?: SessionPolicies,
  requestCreatedAt?: string
): string | null {
  const expiresAt = sessionPolicies?.expiresAt;
  if (!expiresAt || !requestCreatedAt) return null;

  const createdAtMs = Date.parse(requestCreatedAt);
  const expiresAtMs = Date.parse(expiresAt);
  if (!Number.isFinite(createdAtMs) || !Number.isFinite(expiresAtMs) || expiresAtMs <= createdAtMs) {
    return null;
  }

  const hours = (expiresAtMs - createdAtMs) / (60 * 60 * 1000);
  if (!Number.isFinite(hours) || hours <= 0) return null;

  const rounded = Math.round(hours * 1000) / 1000;
  if (Math.abs(rounded - 24) < 0.0005) {
    return null;
  }

  return Number.isInteger(rounded)
    ? String(rounded)
    : String(rounded).replace(/(?:\.0+|(\.\d*?)0+)$/, '$1');
}

function appendSessionPolicyFlags(
  commandParts: string[],
  options?: RemoteApprovalPolicyCommandOptions
): void {
  const sessionHours = inferSessionHours(options?.sessionPolicies, options?.requestCreatedAt);
  if (sessionHours) {
    commandParts.push(`--session-hours ${sessionHours}`);
  }

  const transfers = options?.sessionPolicies?.transfers;
  if (Array.isArray(transfers)) {
    if (transfers.length === 0) {
      commandParts.push('--disallow-transfers');
    } else {
      for (const policy of transfers) {
        if (policy?.to) {
          commandParts.push(`--allow-transfer-to ${policy.to}`);
        }
      }
    }
  }

  const contractCalls = options?.sessionPolicies?.contractCalls;
  if (Array.isArray(contractCalls)) {
    if (contractCalls.length === 0) {
      commandParts.push('--disallow-contract-calls');
    } else {
      for (const policy of contractCalls) {
        if (policy?.address) {
          commandParts.push(`--allow-contract ${policy.address}`);
        }
      }
    }
  }
}

export function buildWalletCreateRemoteRecommendedCommand(
  relayUrl = '<url>',
  paymasterMode?: PaymasterMode,
  walletName = 'main',
  accountKind: 'eoa' | 'smart-account' | 'session-key' = 'smart-account',
  options?: RemoteApprovalPolicyCommandOptions
): string {
  const commandParts = [
    'zk-agent wallet create',
    walletName !== 'main' ? `--name ${walletName}` : '',
    accountKind !== 'smart-account' ? `--account-kind ${accountKind}` : ''
  ].filter(Boolean);
  appendSessionPolicyFlags(commandParts, options);
  commandParts.push(`--relay-url ${relayUrl} --wait-relay --prompt-code`);
  const command = commandParts.join(' ');
  return appendPaymasterMode(command, paymasterMode);
}

export function buildWalletListRecommendedCommand(): string {
  return 'zk-agent wallet list';
}

export function buildWalletStatusRecommendedCommand(walletName: string): string {
  return `zk-agent wallet status --name ${walletName}`;
}

export function buildWalletSignerShowRecommendedCommand(walletName: string): string {
  return `zk-agent wallet signer show --name ${walletName}`;
}

export function buildWalletSignerAttachRecommendedCommand(
  walletName: string,
  privateKeyRef = '<hex>'
): string {
  return `zk-agent wallet signer attach --name ${walletName} --private-key ${privateKeyRef}`;
}

export function buildWalletSignerRemoveRecommendedCommand(walletName: string): string {
  return `zk-agent wallet signer remove --name ${walletName}`;
}

export function buildAssetsRecommendedCommand(walletName: string): string {
  return `zk-agent assets --wallet ${walletName}`;
}

export function buildOwnedTokensRecommendedCommand(walletName: string): string {
  return `zk-agent tokens --wallet ${walletName} --owned`;
}

export function buildTokensRecommendedCommand(
  chain: string,
  symbol?: string,
  role?: RegistryTokenRole,
  source?: TokenRegistrySourceDescriptor['id']
): string {
  const command = `zk-agent tokens --chain ${chain}`;
  const withSymbol = symbol?.trim() ? `${command} --symbol ${symbol.trim()}` : command;
  const withRole = role ? `${withSymbol} --role ${role}` : withSymbol;
  return source ? `${withRole} --source ${source}` : withRole;
}

export function buildResolveTokenRecommendedCommand(
  chain: string,
  symbol?: string,
  role?: RegistryTokenRole,
  source?: TokenRegistrySourceDescriptor['id']
): string {
  const command = `zk-agent resolve-token --chain ${chain} --symbol ${symbol?.trim() || '<symbol>'}`;
  const withRole = role ? `${command} --role ${role}` : command;
  return source ? `${withRole} --source ${source}` : withRole;
}

export function buildPaymasterFeeTokensRecommendedCommand(chain: string): string {
  return buildTokensRecommendedCommand(chain, undefined, 'paymaster-fee-token');
}

export function buildPaymasterFeeTokenResolveRecommendedCommand(
  chain: string,
  symbol?: string
): string {
  return buildResolveTokenRecommendedCommand(chain, symbol, 'paymaster-fee-token');
}

export interface DiscoveryRecommendedCommands {
  inspectDefaults: string;
  discoverAssets?: string;
  discoverOwnedTokens?: string;
  discoverTokens?: string;
  inspectToken?: string;
  discoverPaymasterTokens?: string;
  inspectPaymasterToken?: string;
}

export function buildDiscoveryRecommendedCommands(input: {
  walletName?: string;
  chain: string;
  tokenSymbol?: string;
  tokenRole?: RegistryTokenRole;
  tokenSource?: TokenRegistrySourceDescriptor['id'];
  includeAssets?: boolean;
  includeOwnedTokens?: boolean;
  includeTokens?: boolean;
  includeInspectToken?: boolean;
}): DiscoveryRecommendedCommands {
  return {
    inspectDefaults: buildDefaultsRecommendedCommand(),
    ...(input.walletName && input.includeAssets !== false
      ? {
          discoverAssets: buildAssetsRecommendedCommand(input.walletName)
        }
      : {}),
    ...(input.walletName && input.includeOwnedTokens !== false
      ? {
          discoverOwnedTokens: buildOwnedTokensRecommendedCommand(input.walletName)
        }
      : {}),
    ...(input.includeTokens !== false
      ? {
          discoverTokens: buildTokensRecommendedCommand(
            input.chain,
            input.tokenSymbol,
            input.tokenRole,
            input.tokenSource
          )
        }
      : {}),
    ...(input.includeInspectToken !== false
      ? {
          inspectToken: buildResolveTokenRecommendedCommand(
            input.chain,
            input.tokenSymbol,
            input.tokenRole,
            input.tokenSource
          )
        }
      : {})
  };
}

export function buildWalletReapproveRecommendedCommand(walletName: string): string {
  return `zk-agent wallet reapprove --name ${walletName} --await-local`;
}

export function buildWalletReapproveRemoteRecommendedCommand(
  walletName: string,
  relayUrl = '<url>',
  options?: RemoteApprovalPolicyCommandOptions
): string {
  const commandParts = [`zk-agent wallet reapprove --name ${walletName}`];
  appendSessionPolicyFlags(commandParts, options);
  commandParts.push(`--relay-url ${relayUrl} --wait-relay --prompt-code`);
  return commandParts.join(' ');
}

export function buildWalletNextRecommendedCommand(walletName: string): string {
  return `zk-agent wallet next --name ${walletName}`;
}

export function buildWalletRequestAwaitLocalRecommendedCommand(requestId: string): string {
  return `zk-agent wallet request await-local --request-id ${requestId}`;
}

export function buildWalletRequestShowRecommendedCommand(requestId: string): string {
  return `zk-agent wallet request show --request-id ${requestId}`;
}

export function buildWalletRequestApproveRecommendedCommand(
  requestId: string,
  payloadRef = '@approved-session.json'
): string {
  return `zk-agent wallet request approve --request-id ${requestId} --payload ${payloadRef}`;
}

export function buildWalletRestoreRecommendedCommand(
  walletName: string,
  payloadRef = '@wallet-export.json'
): string {
  return `zk-agent wallet restore --payload ${payloadRef} --name ${walletName}-restored`;
}

export function buildWorkflowListRecommendedCommand(): string {
  return 'zk-agent workflow list';
}

export function buildWorkflowAutoRecommendedCommand(walletName: string): string {
  return `zk-agent workflow auto --wallet ${walletName} --intent <intent> [goal flags] --create-checkpoint --execute-when-ready`;
}

export function buildTopLevelPayRecommendedCommand(
  walletName: string,
  paymasterMode?: PaymasterMode
): string {
  const command = `zk-agent pay --wallet ${walletName} --to <address> --amount <amount>`;
  return appendPaymasterMode(command, paymasterMode);
}

export function buildWorkflowPayRecommendedCommand(
  walletName: string,
  paymasterMode?: PaymasterMode
): string {
  const command = `zk-agent workflow pay --wallet ${walletName} --to <address> --amount <amount>`;
  return appendPaymasterMode(command, paymasterMode);
}

export function buildSendTokenRecommendedCommand(input: {
  walletName: string;
  to?: string;
  amount?: string;
  tokenAddress?: string;
  symbol?: string;
  decimals?: number;
  paymasterMode?: PaymasterMode;
}): string {
  let command = `zk-agent send-token --wallet ${input.walletName}`;
  command += ` --to ${input.to || '<address>'}`;
  command += ` --amount ${input.amount || '<amount>'}`;
  if (input.symbol) {
    command += ` --symbol ${input.symbol}`;
  }
  if (input.tokenAddress) {
    command += ` --token ${input.tokenAddress}`;
  }
  if (input.decimals !== undefined) {
    command += ` --decimals ${input.decimals}`;
  }
  return appendPaymasterMode(command, input.paymasterMode);
}

export function buildPaymentListRecommendedCommand(): string {
  return 'zk-agent payment list';
}

export function buildSubmitRecommendedCommand(walletName = 'main'): string {
  return `zk-agent submit --wallet ${walletName} --to <address> --amount <amount>`;
}

export function buildPaymentQueueRecommendedCommand(): string {
  return 'zk-agent payment queue';
}

export function buildPaymentSubmitRecommendedCommand(walletName = 'main'): string {
  return `zk-agent payment submit --wallet ${walletName} --to <address> --amount <amount>`;
}

export function buildWorkspaceRecommendedCommand(): string {
  return 'zk-agent workspace';
}

export function buildApprovalRecommendedCommand(requestId: string): string {
  return `zk-agent approval --request-id ${requestId}`;
}

export function buildHandoffRecommendedCommand(requestId: string): string {
  return `zk-agent handoff --request-id ${requestId}`;
}

export function buildFeedRecommendedCommand(): string {
  return 'zk-agent feed';
}

export function buildPaymentWorkspaceRecommendedCommand(): string {
  return 'zk-agent payment workspace';
}

export function buildPaymentReportRecommendedCommand(): string {
  return 'zk-agent payment report';
}

export function buildPaymentDashboardRecommendedCommand(): string {
  return 'zk-agent payment dashboard';
}

export function buildPaymentFeedRecommendedCommand(): string {
  return 'zk-agent payment feed';
}

export function buildPaymentPublishRecommendedCommand(): string {
  return 'zk-agent payment publish';
}

export function buildPaymentServeRecommendedCommand(): string {
  return 'zk-agent payment serve';
}

export function buildPaymentVerifyPreviewRecommendedCommand(
  url = '<https-url>',
  options: {
    requestId?: string;
    allowLocalUrl?: boolean;
  } = {}
): string {
  const flags = [`--url ${url}`];
  if (options.requestId) {
    flags.push(`--request-id ${options.requestId}`);
  }
  if (options.allowLocalUrl) {
    flags.push('--allow-local-url');
  }

  return `zk-agent payment verify-preview ${flags.join(' ')}`;
}

export function buildPaymentApprovalRecommendedCommand(requestId: string): string {
  return `zk-agent payment approval --request-id ${requestId}`;
}

export function buildPaymentSyncApprovalRecommendedCommand(requestId: string): string {
  return `zk-agent payment sync-approval --request-id ${requestId}`;
}

export function buildPaymentShowRecommendedCommand(requestId: string): string {
  return `zk-agent payment show --request-id ${requestId}`;
}

export function buildPaymentInspectRecommendedCommand(requestId: string): string {
  return `zk-agent payment inspect --request-id ${requestId}`;
}

export function buildPaymentNextRecommendedCommand(requestId: string): string {
  return `zk-agent payment next --request-id ${requestId}`;
}

export function buildPaymentHandoffRecommendedCommand(requestId: string): string {
  return `zk-agent payment handoff --request-id ${requestId}`;
}

export function buildPaymentDescribeRecommendedCommand(requestId: string): string {
  return `zk-agent payment describe --request-id ${requestId}`;
}

export function buildPaymentPartiesRecommendedCommand(requestId: string): string {
  return `zk-agent payment parties --request-id ${requestId}`;
}

export function buildPaymentShareRecommendedCommand(requestId: string): string {
  return `zk-agent payment share --request-id ${requestId}`;
}

export function buildPaymentIntentRecommendedCommand(requestId: string): string {
  return `zk-agent payment intent --request-id ${requestId}`;
}

export function buildPaymentExecutionRecommendedCommand(requestId: string): string {
  return `zk-agent payment execution --request-id ${requestId}`;
}

export function buildPaymentQuoteRecommendedCommand(requestId: string): string {
  return `zk-agent payment quote --request-id ${requestId}`;
}

export function buildPaymentRefreshQuoteRecommendedCommand(requestId: string): string {
  return `zk-agent payment refresh-quote --request-id ${requestId}`;
}

export function buildPaymentSettlementRecommendedCommand(requestId: string): string {
  return `zk-agent payment settlement --request-id ${requestId}`;
}

export function buildPaymentHistoryRecommendedCommand(requestId: string): string {
  return `zk-agent payment history --request-id ${requestId}`;
}

export function buildPaymentReconcileRecommendedCommand(
  requestId: string,
  status = '<status>'
): string {
  return `zk-agent payment reconcile --request-id ${requestId} --status ${status}`;
}

export function buildPaymentSetStatusRecommendedCommand(
  requestId: string,
  status:
    | 'draft'
    | 'approval_pending'
    | 'ready'
    | 'paid'
    | 'failed'
    | 'expired'
    | 'cancelled',
  txHash?: string
): string {
  let command = `zk-agent payment set-status --request-id ${requestId} --status ${status}`;
  if (txHash) {
    command += ` --tx-hash ${txHash}`;
  }
  return command;
}

export function buildPaymentRemoveRecommendedCommand(requestId: string): string {
  return `zk-agent payment remove --request-id ${requestId}`;
}

export function buildWorkflowFundRecommendedCommand(walletName: string): string {
  return `zk-agent workflow fund --wallet ${walletName}`;
}

export function buildWorkflowFundRunRecommendedCommand(walletName: string): string {
  return `zk-agent workflow fund --wallet ${walletName} --amount <amount> --execute`;
}

export function buildWorkflowShowRecommendedCommand(requestId: string): string {
  return `zk-agent workflow show --request-id ${requestId}`;
}

export function buildWorkflowStatusRecommendedCommand(requestId: string): string {
  return `zk-agent workflow status --request-id ${requestId}`;
}

export function buildWorkflowNextRecommendedCommand(requestId: string): string {
  return `zk-agent workflow next --request-id ${requestId}`;
}

export function buildWorkflowResumeRecommendedCommand(requestId: string): string {
  return `zk-agent workflow resume --request-id ${requestId}`;
}

export function buildWorkflowDeleteRecommendedCommand(requestId: string): string {
  return `zk-agent workflow delete --request-id ${requestId}`;
}

export function buildWalletRequestRelayPublishRecommendedCommand(
  requestId: string,
  relayUrl: string
): string {
  return `zk-agent wallet request relay-publish --request-id ${requestId} --relay-url ${relayUrl}`;
}

export function buildWalletRequestRelayStatusRecommendedCommand(
  requestId: string,
  relayUrl: string
): string {
  return `zk-agent wallet request relay-status --request-id ${requestId} --relay-url ${relayUrl}`;
}

export function buildWalletRequestRelayApproveRecommendedCommand(
  requestId: string,
  relayUrl: string
): string {
  return `zk-agent wallet request approve --request-id ${requestId} --relay-url ${relayUrl} --code <code> --wait`;
}
