import { Command, CommanderError, Option } from 'commander';
import { config as loadEnv } from 'dotenv';

import packageJson from '../package.json' with { type: 'json' };

import {
  createAssetsCommand,
  createBalancesCommand,
  createBridgeCommand,
  createBridgeStatusCommand,
  createCallCommand,
  createDepositCommand,
  createDepositStatusCommand,
  createFundCommand,
  createPlannedCommands,
  createSendCommand,
  createSendTokenCommand,
  createSwapCommand,
  createWithdrawCommand,
  createWithdrawFinalizeCommand,
  createWithdrawStatusCommand
} from './commands/operations.js';
import { createInitCommand } from './commands/setup.js';
import { createNextCommand, createStartCommand } from './commands/next.js';
import { createDoctorCommand } from './commands/doctor.js';
import { createAgentCommand } from './commands/agent.js';
import { createDefaultsCommand } from './commands/defaults.js';
import {
  createApprovalCommand,
  createFeedCommand,
  createHandoffCommand,
  createPaymentCommand,
  createSubmitCommand,
  createWorkspaceCommand
} from './commands/payment.js';
import { createResolveTokenCommand } from './commands/resolve-token.js';
import { createSuiteCommand } from './commands/suite.js';
import { createTokensCommand } from './commands/tokens.js';
import { createRelayCommand } from './commands/relay.js';
import { createWalletCommand } from './commands/wallet.js';
import { createPayCommand, createWorkflowCommand } from './commands/workflow.js';
import { createMcpCommand } from './commands/mcp.js';
import {
  formatErrorPayload,
  formatHumanErrorMessage,
  jsonOut,
  normalizeCliOutputMode,
  setCliOutputMode,
  shouldJsonOutput
} from './lib/io.js';
import {
  buildApprovalRecommendedCommand,
  buildSubmitRecommendedCommand,
  buildTopLevelPayRecommendedCommand
} from './lib/recommended-commands.js';

function buildDefaultOperatorPathHelpText(): string {
  return [
    '',
    'Public entrypoints:',
    '  Public first touch: zk-agent start',
    '  Agent harness: npx skills add https://github.com/AgiWeb3/zk-agent-cli',
    `  One-shot CLI:  npx ${packageJson.name}@${packageJson.version} --help`,
    `  Global CLI:    npm install -g ${packageJson.name}@${packageJson.version}`,
    '',
    'Machine-readable output:',
    '  explicit JSON:  zk-agent --json <command>',
    '  explicit mode:  zk-agent --format json|text <command>',
    '  env override:   ZK_AGENT_OUTPUT=json|text',
    '',
    'Install -> first proof -> broader follow-up:',
    '  install once -> pick skills, npx, or npm -g',
    '  prove once   -> zk-agent setup -> zk-agent start -> zk-agent wallet create --await-local -> zk-agent next -> zk-agent pay --wallet main --to <address> --amount <amount>',
    '  broaden only after that first success -> zk-agent suite',
    '',
    'Product shell in one line:',
    '  prove one local-first zkSync-native pay path first',
    '  grow into Agent Pay requests, workspace, handoff, and feed on the same wallet runtime',
    '  open hosted relay approval only when the browser is remote',
    '',
    'Payment-first product story:',
    '  first proof -> get one wallet ready and send value once',
    '  first expansion -> keep the same wallet runtime and add Agent Pay follow-up, workspace, handoff, and feed',
    '  hosted fallback -> move approval to relay only when the browser is remote',
    '',
    'Why use it:',
    '  local-first wallet and session control',
    '  zkSync-native smart-account and paymaster path centered on sed-lite',
    '  payment-first public shell: prove pay first, then grow into Agent Pay on the same runtime',
    '',
    'Best fit:',
    '  you want wallet and session control to stay local instead of starting with a managed browser product',
    '  you want a zkSync-native pay and paymaster path instead of a generic multichain wrapper',
    '  you want to prove one pay route before reading a broad command catalog',
    '  you want Agent Pay request capture and a workbench on the same wallet runtime',
    '',
    'What makes zk-agent-cli different:',
    '  local-first by default, with hosted approval only as a fallback path',
    '  one zkSync-native path from wallet readiness to paymaster-aware execution',
    '  one Agent Pay layer that stays attached to the same wallet runtime instead of splitting into a separate product',
    '  one operator-controlled hosted preview proof for the current Agent Pay bundle before any control-plane claim',
    '',
    'Current boundary:',
    '  hosted relay is a fallback path, not the default onboarding story',
    '  Agent Pay is a local-first workbench today, not a hosted multi-tenant control plane',
    '  hosted preview is one operator-controlled URL today, not a hosted platform control plane',
    '',
    'First command map:',
    '  clean machine bootstrap -> zk-agent setup',
    '  public first touch after setup -> zk-agent start',
    '  canonical live routing contract -> zk-agent next',
    '  if config is missing, start and next send you back to setup first',
    '',
    'Why Agent Pay instead of only direct execution:',
    '  capture one request before or after the write path',
    '  keep a cross-request operator workspace around the same wallet runtime',
    '  export stable handoff and feed views for external agents, dashboards, or backends',
    '  current request ingress: zk-agent submit',
    '  current workbench anchor: zk-agent workspace',
    '  current single-request export: zk-agent handoff --request-id <id>',
    '  current export surface: zk-agent feed',
    '',
    'First proof from a clean machine:',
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
    'Start here by question:',
    '  start        -> public first touch with the same output contract as next',
    '  next         -> the CLI still needs to choose bootstrap, recovery, or workflow continuation',
    '  pay          -> the wallet is ready and you want the flagship proof path now',
    '  submit       -> you want to capture one Agent Pay request now',
    '  suite        -> wallet readiness is clear and the question is broader than one immediate send',
    '  approval    -> you need approval readiness for one Agent Pay request',
    '  workspace    -> you already know you need the current Agent Pay workbench anchor',
    '  handoff      -> you already need the stable single-request Agent Pay export',
    '  feed         -> you already need the integration-ready cross-request Agent Pay export',
    '  payment      -> execution is no longer the whole story and you need the Agent Pay request layer or workbench',
    '  relay baseline -> the browser is remote and approval must move to the hosted fallback path',
    '',
    'Four public proof paths:',
    '  flagship pay:',
    '    zk-agent pay --wallet main --to <address> --amount <amount>',
    '    zk-agent workflow next --request-id <id>',
    '    zk-agent workflow status --request-id <id>',
  '  Agent Pay requests:',
    `    ${buildSubmitRecommendedCommand('main')}`,
    '    zk-agent payment next --request-id <id>',
    `    ${buildApprovalRecommendedCommand('<id>')}`,
    '    zk-agent workspace',
    '    zk-agent handoff --request-id <id>',
    '    zk-agent feed',
    '  hosted Agent Pay preview:',
    '    zk-agent payment publish --public-base-url <https-url>',
    '    zk-agent payment serve --public-origin <https-url>',
    '    zk-agent payment verify-preview --url <https-url>',
    '  hosted approval recovery:',
    '    zk-agent relay baseline --relay-url <url>',
    '    zk-agent wallet reapprove --name main --relay-url <url> --wait-relay --prompt-code',
    '    zk-agent wallet status --name main',
    '',
    'Open these only when the default path is no longer the whole question:',
    '  zk-agent suite',
    `  ${buildSubmitRecommendedCommand('main')}`,
    `  ${buildApprovalRecommendedCommand('<id>')}`,
    '  zk-agent workspace',
    '  zk-agent handoff --request-id <id>',
    '  zk-agent feed',
    '  zk-agent payment publish --public-base-url <https-url>',
    '  zk-agent payment serve --public-origin <https-url>',
    '  zk-agent payment verify-preview --url <https-url>',
    '  zk-agent suite --include-onboarding',
    '  zk-agent doctor',
    '  zk-agent next --request-id <id>',
    '  zk-agent wallet --help',
    '  zk-agent workflow --help',
    '  zk-agent relay baseline --relay-url <url>',
    '  zk-agent wallet create|reapprove --relay-url <url> --wait-relay --prompt-code',
    '',
    'Local first-run defaults:',
    '  setup defaults to zksync-era-testnet and the local connector at http://localhost:4444',
    '  Override those only when you intentionally target a different chain or connector deployment.',
    '',
    'No custom .env is required for setup, next, or wallet create/reapprove request generation.',
    'Add RPC env vars later, before live reads or broadcasts.',
    'Use remote approval only when the browser is on another machine or cannot return to this terminal.'
  ].join('\n');
}

const ROOT_HELP_COMMAND_ORDER = [
  'start',
  'next',
  'pay',
  'submit',
  'approval',
  'doctor',
  'init',
  'wallet',
  'workflow',
  'suite',
  'workspace',
  'handoff',
  'feed',
  'payment',
  'assets',
  'balances',
  'fund',
  'send',
  'send-token',
  'call',
  'swap',
  'bridge',
  'bridge-status',
  'deposit',
  'deposit-status',
  'withdraw',
  'withdraw-status',
  'withdraw-finalize',
  'tokens',
  'resolve-token',
  'defaults',
  'relay',
  'agent',
  'mcp'
] as const;

function applyRootHelpCommandOrder(program: Command): void {
  const order = new Map<string, number>(ROOT_HELP_COMMAND_ORDER.map((name, index) => [name, index]));
  const sortedCommands = [...program.commands].sort((left: Command, right: Command) => {
    const leftOrder = order.get(left.name()) ?? Number.MAX_SAFE_INTEGER;
    const rightOrder = order.get(right.name()) ?? Number.MAX_SAFE_INTEGER;
    if (leftOrder !== rightOrder) {
      return leftOrder - rightOrder;
    }

    return left.name().localeCompare(right.name());
  });
  ((program as unknown) as { commands: Command[] }).commands = sortedCommands;
}

interface RootCliOptions {
  json?: boolean;
  format?: 'json' | 'text';
}

function getRequestedOutputModeFromArgv(argv: string[]): 'json' | 'text' | undefined {
  const args = argv.slice(2);
  let requestedJson = false;
  let requestedFormat: string | undefined;

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === '--json') {
      requestedJson = true;
      continue;
    }

    if (arg === '--format') {
      requestedFormat = args[index + 1];
      index += 1;
      continue;
    }

    if (arg.startsWith('--format=')) {
      requestedFormat = arg.slice('--format='.length);
    }
  }

  if (requestedJson) {
    return 'json';
  }

  return normalizeCliOutputMode(requestedFormat);
}

function createProgram(): Command {
  const program = new Command()
    .name('zk-agent')
    .description(
      'Payment-first local-first zkSync-native CLI for flagship pay, Agent Pay follow-up, and hosted approval fallback'
    )
    .configureOutput({
      writeOut: (str) => {
        process.stdout.write(str);
      },
      writeErr: (str) => {
        if (!shouldJsonOutput()) {
          process.stderr.write(str);
        }
      }
    })
    .showHelpAfterError()
    .option('--json', 'Force JSON output for agent harnesses', false)
    .addOption(
      new Option('--format <mode>', 'Explicit output mode for humans or agent harnesses').choices([
        'json',
        'text'
      ])
    )
    .hook('preAction', (thisCommand) => {
      const options = thisCommand.optsWithGlobals() as RootCliOptions;
      if (options.json && options.format === 'text') {
        throw new Error('Use either --json or --format text, not both.');
      }

      if (options.json) {
        setCliOutputMode('json');
        return;
      }

      if (options.format) {
        setCliOutputMode(options.format);
      }
    });

  program.addCommand(createInitCommand());
  program.addCommand(createStartCommand());
  program.addCommand(createNextCommand());
  program.addCommand(createPayCommand());
  program.addCommand(createSubmitCommand());
  program.addCommand(createApprovalCommand());
  program.addCommand(createDoctorCommand());
  program.addCommand(createAgentCommand());
  program.addCommand(createDefaultsCommand());
  program.addCommand(createSuiteCommand());
  program.addCommand(createMcpCommand());
  program.addCommand(createWorkspaceCommand());
  program.addCommand(createHandoffCommand());
  program.addCommand(createFeedCommand());
  program.addCommand(createPaymentCommand());
  program.addCommand(createTokensCommand());
  program.addCommand(createResolveTokenCommand());
  program.addCommand(createRelayCommand());
  program.addCommand(createWalletCommand());
  program.addCommand(createWorkflowCommand());
  program.addCommand(createAssetsCommand());
  program.addCommand(createBalancesCommand());
  program.addCommand(createFundCommand());
  program.addCommand(createSendCommand());
  program.addCommand(createSendTokenCommand());
  program.addCommand(createCallCommand());
  program.addCommand(createSwapCommand());
  program.addCommand(createBridgeCommand());
  program.addCommand(createBridgeStatusCommand());
  program.addCommand(createDepositCommand());
  program.addCommand(createDepositStatusCommand());
  program.addCommand(createWithdrawCommand());
  program.addCommand(createWithdrawFinalizeCommand());
  program.addCommand(createWithdrawStatusCommand());

  for (const command of createPlannedCommands()) {
    program.addCommand(command);
  }

  applyRootHelpCommandOrder(program);
  program.addHelpText('after', buildDefaultOperatorPathHelpText());

  return program;
}

export async function runCli(argv: string[]): Promise<void> {
  const requestedOutputMode = getRequestedOutputModeFromArgv(argv);
  if (requestedOutputMode) {
    setCliOutputMode(requestedOutputMode);
  }

  const program = createProgram();
  // Decide from the parsed command, not substring matching argv. The explicit OS
  // operator path must never load dotenv, including for errors/help or recovery.
  program.hook('preAction', (_root, action) => {
    const workflowAction = action.parent?.name() === 'workflow';
    const explicitOsPayment = workflowAction && ['evm-start', 'evm-check', 'evm-run', 'recovery-plan'].includes(action.name()) &&
      action.opts().config !== undefined;
    const osSigner = action.parent?.name() === 'evm-signer' && action.parent.parent?.name() === 'workflow';
    if (!explicitOsPayment && !osSigner) loadEnv({ quiet: true });
  });
  program.exitOverride();

  try {
    await program.parseAsync(argv);
  } catch (error) {
    if (error instanceof CommanderError && error.code === 'commander.helpDisplayed') return;
    if (error instanceof CommanderError && !shouldJsonOutput()) {
      process.exitCode = 1;
      return;
    }

    if (shouldJsonOutput()) {
      jsonOut(formatErrorPayload(error));
    } else {
      process.stderr.write(`${formatHumanErrorMessage(error)}\n`);
    }

    process.exitCode = 1;
  }
}
