import { Command } from 'commander';

import { serveZkAgentMcpServer } from '../mcp-server.js';

interface McpCommandOptions {
  legacy?: 'serve' | 'reject';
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
    .action(async (options: McpCommandOptions) => {
      serveZkAgentMcpServer({
        legacy: options.legacy,
        onerror: (error) => {
          process.stderr.write(`[zk-agent mcp] ${error.message}\n`);
        }
      });
    });
}
