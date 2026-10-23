import { Command } from 'commander';

import { serveZkAgentMcpServer } from '../mcp-server.js';

type McpConfigLauncher = 'npx' | 'global' | 'workspace';

interface McpCommandOptions {
  legacy?: 'serve' | 'reject';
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

export function buildMcpStdioConfig(launcher: McpConfigLauncher): McpStdioConfig {
  if (launcher === 'npx') {
    return {
      transport: 'stdio',
      command: 'npx',
      args: ['zk-agent-cli', 'mcp']
    };
  }

  if (launcher === 'global') {
    return {
      transport: 'stdio',
      command: 'zk-agent',
      args: ['mcp']
    };
  }

  return {
    transport: 'stdio',
    command: 'pnpm',
    args: ['zk-agent', 'mcp'],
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
    '  npx zk-agent-cli mcp',
    '',
    'Generic stdio config blocks for MCP-capable hosts:',
    '  zk-agent mcp --print-config npx',
    '  zk-agent mcp --print-config global',
    '  zk-agent mcp --print-config workspace',
    '  workspace mode prints a cwd placeholder because pnpm must run from the repo root',
    '',
    'What this exposes today:',
    '  the current standard zk-agent tool surface from packages/agent-tools',
    '  the same wallet, workflow, discovery, funding, and smart-account tools',
    '  one extra tool: zkAgentRecommendedSequence',
    '  that extra tool returns the recommended operator-stage sequence',
    '',
    'Output boundary:',
    '  MCP traffic stays on stdio for the connected client',
    '  do not wrap this in terminal-oriented parsing',
    '',
    'Legacy protocol handling:',
    '  --legacy serve   -> accept the SDK legacy fallback path',
    '  --legacy reject  -> reject legacy-era openings and require the modern protocol'
  ].join('\n');
}

export function createMcpCommand(): Command {
  return new Command('mcp')
    .description('Serve the standard zk-agent tool surface over MCP stdio')
    .addHelpText('after', buildMcpHelpText())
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
        process.stdout.write(`${JSON.stringify(buildMcpStdioConfig(options.printConfig), null, 2)}\n`);
        return;
      }

      serveZkAgentMcpServer({
        legacy: options.legacy,
        onerror: (error) => {
          process.stderr.write(`[zk-agent mcp] ${error.message}\n`);
        }
      });
    });
}
