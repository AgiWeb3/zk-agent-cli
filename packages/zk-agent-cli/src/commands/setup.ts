import { Command } from 'commander';

import { DEFAULT_TESTNET_CHAIN, loadProjectConfig, saveProjectConfig } from '@zk-agent/agent-core';

import { printResult } from '../lib/io.js';
import {
  buildOnboardingSummary,
  onboardingSummaryLines
} from '../lib/onboarding-summary.js';
import {
  buildSetupRecommendedPaths,
  recommendedPathLines
} from '../lib/onboarding-paths.js';
import {
  buildDefaultsRecommendedCommand,
  buildRelayInspectRecommendedCommand,
  buildTopLevelPayRecommendedCommand,
  buildTopLevelNextRecommendedCommand,
  buildWalletCreateRecommendedCommand,
  buildWalletCreateRemoteRecommendedCommand,
} from '../lib/recommended-commands.js';

interface SetupArgs {
  defaultChain?: string;
  connectorUrl?: string;
  force?: boolean;
}

function buildSetupHelpText(): string {
  return [
    '',
    'Use `setup` once at the beginning:',
    '  It writes the local default chain and connector URL for the default first-run path.',
    '',
    'Local first-run defaults:',
    `  Default chain:   ${DEFAULT_TESTNET_CHAIN}`,
    '  Connector URL:   http://localhost:4444',
    '  Override --default-chain or --connector-url only when you intentionally deviate from that path.',
    '',
    'After setup, choose the entrypoint that fits:',
    '  zk-agent start  -> public first touch',
    '  zk-agent next   -> canonical live routing contract',
    '',
    'Then stay on the default local-first path:',
    '  zk-agent start',
    '  zk-agent wallet create --await-local',
    '  zk-agent next',
    `  ${buildTopLevelPayRecommendedCommand('main')}`,
    '  Stop after the first successful pay.',
    '  Approved wallets auto-sync local smart-account metadata when chain reads are available,',
    '  so the default path does not depend on a separate manual wallet sync.',
    '',
    'Use the remote-browser variant only when the browser cannot return to this terminal:',
    '  zk-agent relay baseline --relay-url <url>',
    '  zk-agent wallet create --relay-url <url> --wait-relay --prompt-code',
    '  zk-agent next',
    '',
    'Environment note:',
    '  No custom .env is required for setup, next, or wallet request creation.',
    '  Add RPC env vars later, before live reads or broadcasts.'
  ].join('\n');
}

export function createInitCommand(): Command {
  return new Command('init')
    .alias('setup')
    .description('Write local defaults for the default first-run path')
    .addHelpText('after', buildSetupHelpText())
    .option('--default-chain <chain>', 'Default chain key', DEFAULT_TESTNET_CHAIN)
    .option('--connector-url <url>', 'Connector UI base URL', 'http://localhost:4444')
    .option('--force', 'Overwrite an existing config', false)
    .action(async (options: SetupArgs) => {
      const recommendedCommands = {
        next: buildTopLevelNextRecommendedCommand(),
        inspectDefaults: buildDefaultsRecommendedCommand(),
        createWallet: buildWalletCreateRecommendedCommand(),
        relayInspect: buildRelayInspectRecommendedCommand(),
        createWalletRemote: buildWalletCreateRemoteRecommendedCommand(),
        afterWalletApproval: buildTopLevelNextRecommendedCommand()
      };
      const recommendedPaths = buildSetupRecommendedPaths();

      const existing = await loadProjectConfig();
      if (existing && !options.force) {
        const onboardingSummary = buildOnboardingSummary({
          stage: 'wallet-bootstrap',
          localOnly: true,
          configExists: true,
          defaultChain: existing.defaultChain,
          connectorUrl: existing.connectorUrl,
          nextAction: recommendedCommands.next,
          notes: [
            'Setup did not overwrite the existing local defaults.',
            'Run zk-agent next so the CLI can choose wallet bootstrap or workflow follow-up from the current local state.'
          ]
        });

        printResult(
          [
            ['status', 'Config already exists. Re-run with --force to overwrite.'],
            ...onboardingSummaryLines(onboardingSummary),
            ['default chain', existing.defaultChain],
            ['connector', existing.connectorUrl],
            ...recommendedPathLines(recommendedPaths),
            ['next', recommendedCommands.next],
            ['inspect defaults', recommendedCommands.inspectDefaults],
            ['create wallet (local)', recommendedCommands.createWallet],
            ['relay inspect', recommendedCommands.relayInspect],
            ['create wallet (remote)', recommendedCommands.createWalletRemote],
            ['after approval', recommendedCommands.afterWalletApproval]
          ],
          {
            ok: true,
            message: 'Config already exists. Re-run with --force to overwrite.',
            config: existing,
            onboardingSummary,
            recommendedPaths,
            recommendedCommands
          }
        );
        return;
      }

      const config = {
        defaultChain: options.defaultChain || DEFAULT_TESTNET_CHAIN,
        connectorUrl: options.connectorUrl || 'http://localhost:4444',
        provider: 'zksync-sso' as const,
        createdAt: existing?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      await saveProjectConfig(config);

      const onboardingSummary = buildOnboardingSummary({
        stage: 'wallet-bootstrap',
        localOnly: true,
        configExists: true,
        defaultChain: config.defaultChain,
        connectorUrl: config.connectorUrl,
        nextAction: recommendedCommands.next,
        notes: [
          'Setup only writes local defaults and does not inspect wallet state.',
          'Stay on zk-agent next so the product entrypoint can decide between wallet bootstrap and workflow guidance.'
        ]
      });

      printResult(
        [
          ['status', 'Config saved'],
          ...onboardingSummaryLines(onboardingSummary),
          ['default chain', config.defaultChain],
          ['connector', config.connectorUrl],
          ...recommendedPathLines(recommendedPaths),
          ['next', recommendedCommands.next],
          ['inspect defaults', recommendedCommands.inspectDefaults],
          ['create wallet (local)', recommendedCommands.createWallet],
          ['relay inspect', recommendedCommands.relayInspect],
          ['create wallet (remote)', recommendedCommands.createWalletRemote],
          ['after approval', recommendedCommands.afterWalletApproval]
        ],
        { ok: true, config, onboardingSummary, recommendedPaths, recommendedCommands }
      );
    });
}
