import { Command } from 'commander';

import packageJson from '../../package.json' with { type: 'json' };

import { serveZkAgentMcpServer, parseMcpToolProfile, type McpToolProfile } from '../mcp-server.js';

type McpConfigLauncher = 'npx' | 'global' | 'workspace';

interface McpCommandOptions {
  legacy?: 'serve' | 'reject';
  profile?: McpToolProfile;
  printConfig?: McpConfigLauncher;
}

interface McpStdioConfig {
  transport: 'stdio';
  command: string;
  args: string[];
  cwd?: string;
}

function parseMcpConfigLauncher(value: string): McpConfigLauncher {
  if (value === 'npx' || value === 'global' || value === 'workspace') {
    return value;
  }

  throw new Error('--print-config must be one of: npx, global, workspace.');
}

export function buildMcpStdioConfig(
  launcher: McpConfigLauncher,
  profile: McpToolProfile = 'read-only'
): McpStdioConfig {
  parseMcpToolProfile(profile);
  // Explicit even for the default: an old binary must reject this config, not
  // silently start its pre-profile full-authority catalog.
  const profileArgs = ['--profile', profile];
  if (launcher === 'npx') {
    return {
      transport: 'stdio',
      command: 'npx',
      args: ['--yes', `${packageJson.name}@${packageJson.version}`, 'mcp', ...profileArgs]
    };
  }

  if (launcher === 'global') {
    return {
      transport: 'stdio',
      command: 'zk-agent',
      args: ['mcp', ...profileArgs]
    };
  }

  return {
    transport: 'stdio',
    command: 'pnpm',
    args: ['zk-agent', 'mcp', ...profileArgs],
    cwd: '<absolute-path-to-zk-agent-cli-checkout>'
  };
}

function buildMcpHelpText(): string {
  return [
    '',
    'Use `mcp` when you want zk-agent-cli to behave as an MCP stdio server',
    'instead of a human-facing shell command.',
    '',
    'Canonical startup path:',
    `  npx ${packageJson.name}@${packageJson.version} mcp`,
    '',
    'Generic stdio config blocks for MCP-capable hosts:',
    '  zk-agent mcp --print-config npx',
    '  zk-agent mcp --print-config global',
    '  zk-agent mcp --print-config workspace',
    '  workspace mode prints a cwd placeholder because pnpm must run from the repo root',
    '',
    'What this exposes today:',
    '  a reviewed read-only allowlist from packages/agent-tools by default',
    '  --profile trusted explicitly restores all legacy wallet/workflow tools',
    '  trusted can sign, broadcast, mutate local state and export secrets',
    '  select this only in trusted host startup configuration, never tool JSON',
    '  one extra tool: zkAgentRecommendedSequence',
    '  that extra tool only recommends stages exposed by this profile (possibly none)',
    '',
    'OS development boundary:',
    '  workflowEvmStart/Check/RunTool and workflowRecoveryPlanTool share strict Agent inputs',
    '  plain stdio startup does not load an OS --config or unlock local Keystores',
    '  explicit host policy, read/recovery transports, signer and authorization stay outside JSON',
    '  zkAgentRecommendedSequence still describes legacy Era onboarding, not OS/B2B settlement',
    '',
    'Output boundary:',
    '  MCP traffic stays on stdio for the connected client',
    '  do not wrap this in terminal-oriented parsing',
    '',
    'Legacy protocol handling:',
    '  --legacy is protocol compatibility only; it does not grant tool permissions',
    '  --legacy serve   -> accept the SDK legacy fallback path',
    '  --legacy reject  -> reject legacy-era openings and require the modern protocol'
  ].join('\n');
}

export function createMcpCommand(): Command {
  return new Command('mcp')
    .description('Serve zk-agent tools over MCP stdio (read-only by default)')
    .addHelpText('after', buildMcpHelpText())
    .option('--profile <profile>', 'Host tool authority: read-only or trusted', parseMcpToolProfile, 'read-only')
    .option(
      '--legacy <mode>',
      'How to handle legacy-era MCP openings',
      (value: string) => {
        if (value !== 'serve' && value !== 'reject') {
          throw new Error('--legacy must be either serve or reject.');
        }

        return value;
      },
      'serve'
    )
    .option(
      '--print-config <launcher>',
      'Print a generic stdio MCP config block for npx, global, or workspace launchers',
      parseMcpConfigLauncher
    )
    .action(async (options: McpCommandOptions) => {
      if (options.printConfig) {
        process.stdout.write(`${JSON.stringify(buildMcpStdioConfig(options.printConfig, options.profile), null, 2)}\n`);
        return;
      }

      serveZkAgentMcpServer({
        legacy: options.legacy,
        profile: options.profile,
        onerror: (error) => {
          process.stderr.write(`[zk-agent mcp] ${error.message}\n`);
        }
      });
    });
}
