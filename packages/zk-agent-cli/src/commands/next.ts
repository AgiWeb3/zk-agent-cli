import { Command } from 'commander';
import {
  applyWorkflowStatusToCheckpoint,
  buildWalletNextSummary,
  inspectWorkflowStatus,
  loadProjectConfig,
  loadWalletSession,
  loadWorkflowCheckpoint,
  saveWorkflowCheckpoint,
  type DefiProvider,
  type WorkflowStatusResult,
  type WorkflowCheckpointRecord,
  type WalletProvider
} from '@zk-agent/agent-core';
import { loadAgentIdentitySummary } from '@zk-agent/plugin-identity';
import { ZkSyncDefiProvider } from '@zk-agent/provider-zksync-defi';
import { ZkSyncWalletProvider } from '@zk-agent/provider-zksync-wallet';
import type { PaymasterMode } from '@zk-agent/agent-session-protocol';

import { agentFollowupLines, buildAgentFollowup } from '../lib/agent-followup.js';
import { agentProfileLines } from '../lib/agent-profile.js';
import { printResult } from '../lib/io.js';
import {
  buildSetupRecommendedPaths,
  buildSignerRecoveryRecommendedPaths,
  buildWalletBootstrapRecommendedPaths,
  buildWalletReapprovalRecommendedPaths,
  recommendedPathLines
} from '../lib/onboarding-paths.js';
import {
  buildOnboardingSummary,
  onboardingSummaryLines
} from '../lib/onboarding-summary.js';
import {
  buildProductEntrySummary,
  productEntrySummaryLines,
  type ProductEntrySummary
} from '../lib/product-entry-summary.js';
import {
  buildSuiteHandoffSummary,
  suiteHandoffLines
} from '../lib/suite-handoff.js';
import {
  buildWalletTokenDiscoverySummary,
  walletNextLines
} from '../lib/wallet-next.js';
import {
  buildAssetsRecommendedCommand,
  buildDefaultsRecommendedCommand,
  buildOwnedTokensRecommendedCommand,
  buildPaymasterFeeTokenResolveRecommendedCommand,
  buildPaymasterFeeTokensRecommendedCommand,
  buildRelayInspectRecommendedCommand,
  buildResolveTokenRecommendedCommand,
  buildSuiteRecommendedCommand,
  buildTopLevelPayRecommendedCommand,
  buildTokensRecommendedCommand,
  buildWalletCreateRecommendedCommand,
  buildWalletCreateRemoteRecommendedCommand,
  buildWalletNextRecommendedCommand,
  buildWalletReapproveRecommendedCommand,
  buildWalletReapproveRemoteRecommendedCommand,
  buildWalletSignerAttachRecommendedCommand,
  buildWalletStatusRecommendedCommand,
  buildWorkflowAutoRecommendedCommand,
  buildWorkflowPayRecommendedCommand,
  buildWorkflowDeleteRecommendedCommand,
  buildWorkflowListRecommendedCommand,
  buildWorkflowNextRecommendedCommand,
  buildWorkflowResumeRecommendedCommand,
  buildWorkflowShowRecommendedCommand,
  buildWorkflowStatusRecommendedCommand
} from '../lib/recommended-commands.js';

const defaultProvider = new ZkSyncWalletProvider();
const defaultDefiProvider = new ZkSyncDefiProvider({
  walletWriter: defaultProvider
});

interface NextCommandDeps {
  provider: Pick<WalletProvider, 'inspectWallet' | 'getBalances' | 'getFundingInfo'>;
  defiProvider: Pick<DefiProvider, 'depositStatus' | 'bridgeStatus'>;
}

interface NextCommandOptions {
  wallet?: string;
  requestId?: string;
  paymasterMode?: string;
}

function workflowIntentSupportsTokenDiscovery(intent: string): boolean {
  return (
    intent === 'send-token' ||
    intent === 'swap' ||
    intent === 'bridge' ||
    intent === 'deposit' ||
    intent === 'withdraw'
  );
}

function buildTopLevelWorkflowRecommendedCommands(input: {
  requestId: string;
  walletName: string;
  nextAction?: string;
  chain: string;
  intent: string;
  paymasterMode?: PaymasterMode;
}) {
  return {
    inspectDefaults: buildDefaultsRecommendedCommand(),
    list: buildWorkflowListRecommendedCommand(),
    show: buildWorkflowShowRecommendedCommand(input.requestId),
    status: buildWorkflowStatusRecommendedCommand(input.requestId),
    next: buildWorkflowNextRecommendedCommand(input.requestId),
    resume: buildWorkflowResumeRecommendedCommand(input.requestId),
    delete: buildWorkflowDeleteRecommendedCommand(input.requestId),
    walletStatus: buildWalletStatusRecommendedCommand(input.walletName),
    suite: buildSuiteRecommendedCommand(input.walletName, input.chain),
    ...(input.nextAction ? { nextAction: input.nextAction } : {}),
    ...(workflowIntentSupportsTokenDiscovery(input.intent)
      ? {
          discoverAssets: buildAssetsRecommendedCommand(input.walletName),
          discoverOwnedTokens: buildOwnedTokensRecommendedCommand(input.walletName),
          discoverTokens: buildTokensRecommendedCommand(input.chain),
          inspectToken: buildResolveTokenRecommendedCommand(input.chain)
        }
      : {}),
    ...(input.paymasterMode === 'approval-based'
      ? {
          discoverPaymasterTokens: buildPaymasterFeeTokensRecommendedCommand(input.chain),
          inspectPaymasterToken: buildPaymasterFeeTokenResolveRecommendedCommand(input.chain)
        }
      : {})
  };
}

function extractCheckpointPaymasterMode(
  checkpoint: WorkflowCheckpointRecord
): PaymasterMode | undefined {
  if (!('paymaster' in checkpoint.goal)) return undefined;
  return checkpoint.goal.paymaster?.mode;
}

function resolveNextCommandDeps(
  deps: Partial<NextCommandDeps> | undefined
): NextCommandDeps {
  return {
    provider: deps?.provider ?? defaultProvider,
    defiProvider: deps?.defiProvider ?? defaultDefiProvider
  };
}

function buildSetupCommand(): string {
  return 'zk-agent setup';
}

function buildTopLevelNextRecommendedCommand(requestId?: string, walletName = 'main'): string {
  return requestId
    ? `zk-agent next --request-id ${requestId}`
    : walletName !== 'main'
      ? `zk-agent next --wallet ${walletName}`
      : 'zk-agent next';
}

function buildTopLevelWorkflowSummary(
  result: WorkflowStatusResult,
  nextCommand: string | undefined
) {
  return {
    status: result.status,
    readyForGoal: result.readyForGoal,
    nextCommand,
    blockingActionIds: result.blockingActionIds,
    fundingProgress: result.fundingProgress
      ? {
          kind: result.fundingProgress.kind,
          txHash: result.fundingProgress.txHash,
          status: result.fundingProgress.status,
          terminal: result.fundingProgress.terminal,
          finalized: result.fundingProgress.finalized
        }
      : undefined
  };
}

function appendPaymasterMode(command: string, paymasterMode?: PaymasterMode): string {
  if (!paymasterMode) return command;
  return `${command} --paymaster-mode ${paymasterMode}`;
}

function topLevelNextLines(
  scope: 'setup' | 'wallet-bootstrap' | 'wallet' | 'workflow',
  lines: Array<[string, string]>,
  onboardingSummary?: ReturnType<typeof buildOnboardingSummary>,
  productEntrySummary?: ProductEntrySummary
): Array<[string, string]> {
  return [
    ['scope', scope],
    ...(onboardingSummary ? onboardingSummaryLines(onboardingSummary) : []),
    ...(productEntrySummary ? productEntrySummaryLines(productEntrySummary) : []),
    ...lines
  ];
}

function buildNextHelpText(): string {
  return [
    '',
    'Use `start` for public first touch. Keep `next` as the live routing contract.',
    'If local defaults do not exist yet, the first answer is still `zk-agent setup`.',
    '',
    'Default first-run path:',
    '  zk-agent setup',
    '  zk-agent start',
    '  zk-agent wallet create --await-local',
    '  zk-agent next',
    `  ${buildTopLevelPayRecommendedCommand('main')}`,
    '  Stop after the first successful pay.',
    '  Approved wallets auto-sync local smart-account metadata when chain reads are available,',
    '  so the default path does not depend on a separate manual wallet sync.',
    '',
    'Before that first success:',
    '  Ignore suite, payment, and relay unless the CLI points you there or the browser is remote.',
    '',
    'If the product question is already obvious, start here instead:',
    '  start          -> first-touch onboarding with the same output contract as next',
    '  pay            -> wallet readiness is already clear and you want the flagship proof path now',
    '  submit         -> execution is no longer the whole story and you want one Agent Pay request now',
    '  suite          -> wallet readiness is clear and the question is broader than one immediate send',
    '  workspace      -> you already know you need the current Agent Pay workbench anchor',
    '  payment        -> execution is no longer the whole story and you need the Agent Pay request layer or workbench',
    '  relay baseline -> the browser is remote and approval must move to the hosted fallback path',
    '',
    'What `next` routes right now:',
    '  bootstrap: config or wallet bootstrap is still the blocker',
    '  recover: wallet approval or local signer readiness still needs repair',
    '  operate: wallet readiness is clear, so the flagship workflow path is next',
    '  workflow: a stored checkpoint is already the active question',
    '  suite: switch only when the question becomes broader than one immediate next step',
    '',
    'Remote-browser variant of the same path:',
    '  zk-agent relay baseline --relay-url <url>',
    '  zk-agent wallet create --relay-url <url> --wait-relay --prompt-code',
    '  zk-agent next',
    '',
    'When to leave the default path:',
    '  doctor: local state is unclear and the normal path stopped making sense',
    '  wallet next/status: the blocker is already wallet-specific',
    '  workflow next: the active question is already one stored checkpoint',
    '  workspace: you already know the question is the current cross-request Agent Pay workbench',
    '  suite: the wallet is ready and the question is broader than one immediate pay step',
    '',
    'If setup has not run yet, `next` sends you back to `zk-agent setup` first.',
    '',
    'Continue a stored workflow checkpoint:',
    '  zk-agent next --request-id <id>',
    '',
    'Wallet-specific follow-up:',
    '  zk-agent wallet next --name main',
    '  zk-agent wallet status --name main',
    '',
    'Workflow-specific follow-up:',
    '  zk-agent workflow next --request-id <id>',
    '',
    'Broader post-flagship surface:',
    '  zk-agent suite',
    '  zk-agent workspace',
    '',
    'Hosted remote-approval fallback:',
    '  zk-agent relay baseline --relay-url <url>',
    '  zk-agent wallet create|reapprove --relay-url <url> --wait-relay --prompt-code'
  ].join('\n');
}

function buildStartHelpText(): string {
  return [
    '',
    '`start` is the shortest public first-touch command.',
    'Use it when you want one obvious entrypoint but still want the same',
    'output contract and runtime behavior as `zk-agent next`.',
    'On a clean machine, the first answer will usually still be `zk-agent setup`.',
    '',
    'Shortest first proof:',
    '  zk-agent setup',
    '  zk-agent start',
    '  zk-agent wallet create --await-local',
    '  zk-agent next',
    `  ${buildTopLevelPayRecommendedCommand('main')}`,
    '  Stop after the first successful pay.',
    '  Approved wallets auto-sync local smart-account metadata when chain reads are available,',
    '  so the default path does not depend on a separate manual wallet sync.',
    '',
    'What not to learn first:',
    '  Ignore suite, payment, and relay until that baseline path works once,',
    '  unless the CLI points you there or the browser is remote.',
    '',
    'If the product question is already obvious, skip `start` and go directly to:',
    '  pay            -> wallet readiness is already clear and you want the flagship proof path now',
    '  submit         -> execution is no longer the whole story and you want one Agent Pay request now',
    '  suite          -> wallet readiness is clear and the question is broader than one immediate send',
    '  workspace      -> you already know you need the current Agent Pay workbench anchor',
    '  relay baseline -> the browser is remote and approval must move to the hosted fallback path',
    '',
    'When not to use `start`:',
    '  next           -> you still want the live routing contract in scripts or operator loops',
    '  doctor         -> local state is unclear and you need diagnosis before choosing a fix',
    '  wallet next/status -> the blocker is already clearly wallet-specific',
    '  workflow next  -> a stored checkpoint is already the active question',
    '',
    'Remote-browser fallback for the same first proof:',
    '  zk-agent relay baseline --relay-url <url>',
    '  zk-agent wallet create --relay-url <url> --wait-relay --prompt-code',
    '  zk-agent next',
    '',
    'Use `start` first, then let the CLI narrow the question.',
    'Keep `next` as the canonical operator/runtime contract in JSON examples',
    'and automation.'
  ].join('\n');
}

export function createNextCommand(deps?: Partial<NextCommandDeps>): Command {
  const resolvedDeps = resolveNextCommandDeps(deps);

  return new Command('next')
    .description('Shortest next step on the default local-first path')
    .addHelpText('after', buildNextHelpText())
    .option('--wallet <name>', 'Wallet name', 'main')
    .option('--request-id <id>', 'Stored workflow checkpoint id')
    .option('--paymaster-mode <mode>', 'none, sponsored, or approval-based')
    .action(async (options: NextCommandOptions) => {
      await runTopLevelNext(options, resolvedDeps);
    });
}

export function createStartCommand(deps?: Partial<NextCommandDeps>): Command {
  const resolvedDeps = resolveNextCommandDeps(deps);

  return new Command('start')
    .description('Public first-touch command for the default local-first path')
    .addHelpText('after', buildStartHelpText())
    .option('--wallet <name>', 'Wallet name', 'main')
    .option('--request-id <id>', 'Stored workflow checkpoint id')
    .option('--paymaster-mode <mode>', 'none, sponsored, or approval-based')
    .action(async (options: NextCommandOptions) => {
      await runTopLevelNext(options, resolvedDeps);
    });
}

async function runTopLevelNext(options: NextCommandOptions, resolvedDeps: NextCommandDeps) {
  const walletName = options.wallet?.trim() || 'main';
  const paymasterMode = options.paymasterMode
    ? parsePaymasterMode(options.paymasterMode)
    : undefined;
  const agentProfile = await loadAgentIdentitySummary(walletName);
  const defaultAgentFollowup = buildAgentFollowup(agentProfile, {
    walletName,
    walletExists: false
  });

  if (options.requestId?.trim()) {
    const requestId = options.requestId.trim();
    const checkpoint = await loadWorkflowCheckpoint(requestId);
    if (!checkpoint) {
      throw new Error(`Workflow checkpoint not found: ${requestId}`);
    }

    const wallet = await loadWalletSession(checkpoint.walletName);
    if (!wallet) {
      throw new Error(`Wallet not found: ${checkpoint.walletName}`);
    }

    const result = await inspectWorkflowStatus(
      {
        wallet,
        intent: checkpoint.intent,
        goal: checkpoint.goal,
        fundingCheck: checkpoint.fundingCheck
      },
      {
        provider: resolvedDeps.provider,
        defiProvider: resolvedDeps.defiProvider
      }
    );
    const updatedCheckpoint = applyWorkflowStatusToCheckpoint(checkpoint, result, {
      fundingCheck: checkpoint.fundingCheck
    });
    await saveWorkflowCheckpoint(updatedCheckpoint);

    const nextCommand = result.fundingProgress?.nextCommand || result.recommendedCommand;
    const recommendedCommands = buildTopLevelWorkflowRecommendedCommands({
      requestId,
      walletName: wallet.walletName,
      nextAction: nextCommand,
      chain: result.plan.chain,
      intent: result.intent,
      paymasterMode: extractCheckpointPaymasterMode(updatedCheckpoint)
    });
    const tokenDiscoverySummary = buildWalletTokenDiscoverySummary({
      walletName: wallet.walletName,
      chain: result.plan.chain,
      intent: result.intent,
      nextAction: nextCommand,
      paymasterMode: extractCheckpointPaymasterMode(updatedCheckpoint),
      recommendedCommands
    });
    const suiteHandoffSummary = buildSuiteHandoffSummary({
      currentSurface: 'workflow',
      recommendedNow: false,
      walletName: wallet.walletName,
      chain: result.plan.chain
    });
    const workflowAgentProfile = await loadAgentIdentitySummary(wallet.walletName);
    const agentFollowup = buildAgentFollowup(workflowAgentProfile, {
      walletName: wallet.walletName,
      walletExists: true
    });
    const productEntrySummary = buildProductEntrySummary({
      stage: 'workflow',
      nextAction: nextCommand,
      suiteAvailable: false
    });

    printResult(
      topLevelNextLines('workflow', [
        ['workflow request', requestId],
        ['wallet', result.walletName],
        ['intent', result.intent],
        ['status', result.status],
        ['ready', result.readyForGoal ? 'yes' : 'no'],
        ...agentProfileLines(workflowAgentProfile),
        ...agentFollowupLines(agentFollowup),
        ...(nextCommand ? [['next', nextCommand] as [string, string]] : []),
        ...suiteHandoffLines(suiteHandoffSummary),
        ['inspect defaults', recommendedCommands.inspectDefaults],
        ...result.blockingActionIds.map((actionId) => ['blocking action', actionId] as [string, string]),
        ...(result.fundingProgress
          ? [
              ['funding kind', result.fundingProgress.kind] as [string, string],
              ['funding txHash', result.fundingProgress.txHash] as [string, string],
              ['funding status', result.fundingProgress.status] as [string, string]
            ]
          : [])
      ], undefined, productEntrySummary),
      {
        ok: true,
        scope: 'workflow',
        requestId,
        workflowRequestId: requestId,
        walletName: wallet.walletName,
        nextCommand,
        productEntrySummary,
        agentProfile: workflowAgentProfile,
        agentFollowup,
        summary: buildTopLevelWorkflowSummary(result, nextCommand),
        result,
        checkpoint: updatedCheckpoint,
        tokenDiscoverySummary,
        suiteHandoffSummary,
        recommendedCommands
      }
    );
    return;
  }

  const config = await loadProjectConfig();
  if (!config) {
    const recommendedCommands = {
      setup: buildSetupCommand(),
      afterSetup: buildTopLevelNextRecommendedCommand(undefined, walletName),
      inspectDefaults: buildDefaultsRecommendedCommand()
    };
    const recommendedPaths = buildSetupRecommendedPaths('<url>', paymasterMode, walletName);
    const onboardingSummary = buildOnboardingSummary({
      stage: 'setup',
      localOnly: true,
      configExists: false,
      walletExists: false,
      nextAction: recommendedCommands.setup,
      notes: [
        'No local config was found, so setup is still the first required step.',
        'This recommendation is based on local state only.'
      ]
    });
    const productEntrySummary = buildProductEntrySummary({
      stage: 'setup',
      nextAction: recommendedCommands.setup
    });

    printResult(
      topLevelNextLines('setup', [
        ['status', 'No local config found'],
        ...agentProfileLines(agentProfile),
        ...agentFollowupLines(defaultAgentFollowup),
        ...recommendedPathLines(recommendedPaths),
        ['next', recommendedCommands.setup],
        ['after setup', recommendedCommands.afterSetup],
        ['inspect defaults', recommendedCommands.inspectDefaults]
      ], onboardingSummary, productEntrySummary),
      {
        ok: true,
        scope: 'setup',
        status: 'action-required',
        nextCommand: recommendedCommands.setup,
        productEntrySummary,
        onboardingSummary,
        recommendedPaths,
        agentProfile,
        agentFollowup: defaultAgentFollowup,
        recommendedCommands
      }
    );
    return;
  }

  const wallet = await loadWalletSession(walletName);
  if (!wallet) {
    const recommendedCommands = {
      createWallet: appendPaymasterMode(
        buildWalletCreateRecommendedCommand(undefined, walletName),
        paymasterMode
      ),
      relayInspect: buildRelayInspectRecommendedCommand(),
      createWalletRemote: buildWalletCreateRemoteRecommendedCommand(
        '<url>',
        paymasterMode,
        walletName
      ),
      afterApproval: appendPaymasterMode(
        buildTopLevelNextRecommendedCommand(undefined, walletName),
        paymasterMode
      ),
      inspectDefaults: buildDefaultsRecommendedCommand()
    };
    const recommendedPaths = buildWalletBootstrapRecommendedPaths(
      '<url>',
      paymasterMode,
      walletName
    );
    const onboardingSummary = buildOnboardingSummary({
      stage: 'wallet-bootstrap',
      localOnly: true,
      configExists: true,
      walletExists: false,
      defaultChain: config.defaultChain,
      connectorUrl: config.connectorUrl,
      nextAction: recommendedCommands.createWallet,
      notes: [
        'Config exists, but no saved wallet record was found for this name yet.',
        'Use remote approval only when the browser is not colocated with this terminal.'
      ]
    });
    const productEntrySummary = buildProductEntrySummary({
      stage: 'wallet-bootstrap',
      nextAction: recommendedCommands.createWallet
    });

    printResult(
      topLevelNextLines('wallet-bootstrap', [
        ['status', `Wallet not found: ${walletName}`],
        ['default chain', config.defaultChain],
        ['connector', config.connectorUrl],
        ...agentProfileLines(agentProfile),
        ...agentFollowupLines(defaultAgentFollowup),
        ...recommendedPathLines(recommendedPaths),
        ['next', recommendedCommands.createWallet],
        ['relay inspect', recommendedCommands.relayInspect],
        ['remote fallback', recommendedCommands.createWalletRemote],
        ['after approval', recommendedCommands.afterApproval],
        ['inspect defaults', recommendedCommands.inspectDefaults]
      ], onboardingSummary, productEntrySummary),
      {
        ok: true,
        scope: 'wallet-bootstrap',
        walletName,
        config,
        nextCommand: recommendedCommands.createWallet,
        productEntrySummary,
        onboardingSummary,
        recommendedPaths,
        agentProfile,
        agentFollowup: defaultAgentFollowup,
        recommendedCommands
      }
    );
    return;
  }

  const inspection = await resolvedDeps.provider.inspectWallet(wallet);
  const balances = await resolvedDeps.provider.getBalances({
    walletName: wallet.walletName,
    walletAddress: wallet.walletAddress,
    chain: wallet.chain
  });
  const nativeBalance = balances.balances.find((entry) => entry.type === 'native');
  const funding =
    nativeBalance && /^0*(\.0*)?$/.test(nativeBalance.balance.trim())
      ? await resolvedDeps.provider.getFundingInfo({
          walletName: wallet.walletName,
          walletAddress: wallet.walletAddress,
          chain: wallet.chain
        })
      : undefined;
  const summary = buildWalletNextSummary({
    wallet,
    inspection,
    nativeBalance: nativeBalance?.balance,
    nativeSymbol: nativeBalance?.symbol,
    funding
  });

  const workflowPay = buildWorkflowPayRecommendedCommand(
    wallet.walletName,
    paymasterMode
  );
  const workflowAuto = appendPaymasterMode(
    buildWorkflowAutoRecommendedCommand(wallet.walletName),
    paymasterMode
  );
  const nextCommand = summary.recommendedCommand || workflowPay;
  const onboardingSummary = buildOnboardingSummary({
    stage:
      inspection.approvalReady && inspection.localExecutionKeyStored
        ? 'wallet-ready'
        : 'wallet-recovery',
    localOnly: false,
    configExists: true,
    walletExists: true,
    approvalReady: inspection.approvalReady,
    localExecutionKeyStored: inspection.localExecutionKeyStored,
    defaultChain: config.defaultChain,
    connectorUrl: config.connectorUrl,
    nextAction: nextCommand,
    notes:
      !inspection.approvalReady
        ? [
            'Wallet metadata exists, but approved session metadata is still missing.',
            'Top-level next returns to the live path after wallet approval is restored.'
          ]
        : !inspection.localExecutionKeyStored
          ? [
              'Approved session metadata exists, but no local execution signer is stored yet.',
              'Top-level next returns to the live path after the signer is attached.'
            ]
          : [
              'Wallet approval and local signer state are ready.',
              'Top-level next also inspects live deployment and balance state before recommending the workflow step.'
            ]
  });
  const agentFollowup = buildAgentFollowup(agentProfile, {
    walletName: wallet.walletName,
    walletExists: true
  });
  const recommendedCommands = {
    walletNext: buildWalletNextRecommendedCommand(wallet.walletName),
    walletStatus: buildWalletStatusRecommendedCommand(wallet.walletName),
    suite: buildSuiteRecommendedCommand(wallet.walletName, wallet.chain),
    discoverAssets: buildAssetsRecommendedCommand(wallet.walletName),
    discoverOwnedTokens: buildOwnedTokensRecommendedCommand(wallet.walletName),
    ...(paymasterMode === 'approval-based'
      ? {
          discoverPaymasterTokens: buildPaymasterFeeTokensRecommendedCommand(wallet.chain),
          inspectPaymasterToken: buildPaymasterFeeTokenResolveRecommendedCommand(wallet.chain)
        }
      : {}),
    discoverTokens: buildTokensRecommendedCommand(wallet.chain),
    inspectToken: buildResolveTokenRecommendedCommand(wallet.chain),
    workflowPay,
    workflowAuto,
    nextAction: nextCommand,
    inspectDefaults: buildDefaultsRecommendedCommand()
  };
  const recoveryRecommendedCommands =
    !inspection.approvalReady
      ? {
          reapprove: buildWalletReapproveRecommendedCommand(wallet.walletName),
          relayInspect: buildRelayInspectRecommendedCommand(),
          reapproveRemote: buildWalletReapproveRemoteRecommendedCommand(wallet.walletName),
          afterRecovery: appendPaymasterMode(
            buildTopLevelNextRecommendedCommand(undefined, wallet.walletName),
            paymasterMode
          )
        }
      : !inspection.localExecutionKeyStored
        ? {
            attachSigner: buildWalletSignerAttachRecommendedCommand(wallet.walletName),
            afterRecovery: appendPaymasterMode(
              buildTopLevelNextRecommendedCommand(undefined, wallet.walletName),
              paymasterMode
            )
          }
        : {};
  const recommendedPaths =
    !inspection.approvalReady
      ? buildWalletReapprovalRecommendedPaths(wallet.walletName, '<url>', paymasterMode)
      : !inspection.localExecutionKeyStored
        ? buildSignerRecoveryRecommendedPaths(wallet.walletName, paymasterMode)
        : {
            local: [nextCommand]
          };
  const mergedRecommendedCommands = {
    ...recommendedCommands,
    ...recoveryRecommendedCommands
  };
  const tokenDiscoverySummary = buildWalletTokenDiscoverySummary({
    walletName: wallet.walletName,
    chain: wallet.chain,
    nextAction: nextCommand,
    paymasterMode,
    recommendedCommands: mergedRecommendedCommands
  });
  const suiteHandoffSummary = buildSuiteHandoffSummary({
    currentSurface: 'next',
    recommendedNow: summary.status === 'ready',
    walletName: wallet.walletName,
    chain: wallet.chain,
    recommendedJourneyId: summary.status === 'ready' ? 'send-value-now' : null
  });
  const productEntrySummary = buildProductEntrySummary({
    stage: onboardingSummary.stage,
    nextAction: nextCommand,
    suiteAvailable: summary.status === 'ready'
  });

  printResult(
    topLevelNextLines('wallet', [
      ...walletNextLines(summary),
      ...agentProfileLines(agentProfile),
      ...agentFollowupLines(agentFollowup),
      ...recommendedPathLines(recommendedPaths),
      ...(summary.recommendedCommand ? [] : [['next', workflowPay] as [string, string]]),
      ...(mergedRecommendedCommands.reapprove
        ? [['reapprove', mergedRecommendedCommands.reapprove] as [string, string]]
        : []),
      ...(mergedRecommendedCommands.attachSigner
        ? [['attach signer', mergedRecommendedCommands.attachSigner] as [string, string]]
        : []),
      ...(mergedRecommendedCommands.relayInspect
        ? [['relay inspect', mergedRecommendedCommands.relayInspect] as [string, string]]
        : []),
      ...(mergedRecommendedCommands.reapproveRemote
        ? [['remote fallback', mergedRecommendedCommands.reapproveRemote] as [string, string]]
        : []),
      ...suiteHandoffLines(suiteHandoffSummary),
      ['discover assets', mergedRecommendedCommands.discoverAssets],
      ['discover owned tokens', mergedRecommendedCommands.discoverOwnedTokens],
      ...(mergedRecommendedCommands.discoverPaymasterTokens
        ? [['discover paymaster tokens', mergedRecommendedCommands.discoverPaymasterTokens] as [string, string]]
        : []),
      ['discover tokens', mergedRecommendedCommands.discoverTokens],
      ...(mergedRecommendedCommands.inspectPaymasterToken
        ? [['inspect paymaster token', mergedRecommendedCommands.inspectPaymasterToken] as [string, string]]
        : []),
      ['inspect token', mergedRecommendedCommands.inspectToken],
      ['inspect defaults', mergedRecommendedCommands.inspectDefaults]
    ], onboardingSummary, productEntrySummary),
    {
      ok: true,
      scope: 'wallet',
      walletName: wallet.walletName,
      productEntrySummary,
      onboardingSummary,
      recommendedPaths,
      agentProfile,
      agentFollowup,
      inspection,
      summary,
      nextCommand,
      tokenDiscoverySummary,
      suiteHandoffSummary,
      recommendedCommands: mergedRecommendedCommands
    }
  );
}

function parsePaymasterMode(value: string): PaymasterMode {
  if (value === 'none' || value === 'sponsored' || value === 'approval-based') {
    return value;
  }

  throw new Error(`Unsupported paymaster mode: ${value}`);
}
