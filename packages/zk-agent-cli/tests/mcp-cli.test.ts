import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { createZkSyncAgentToolContext } from '../../agent-tools/src/create-zksync-toolset.ts';
import { listStandardAgentTools } from '../../agent-tools/src/run-standard-tool.ts';
import { createZkAgentMcpServer } from '../src/mcp-server.ts';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distEntry = path.join(packageRoot, 'dist', 'index.js');

function createCliEnv(homeDir: string): NodeJS.ProcessEnv {
  return {
    ...process.env,
    HOME: homeDir,
    ZK_AGENT_ACCOUNT_PROFILES_ROOT: path.resolve(packageRoot, '../account-profiles')
  };
}

function collectOutput(stream: NodeJS.ReadableStream): () => string {
  let output = '';
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => {
    output += chunk;
  });
  return () => output;
}

async function runCliText(args: string[], env: NodeJS.ProcessEnv): Promise<string> {
  const child = spawn(process.execPath, [distEntry, ...args], {
    cwd: packageRoot,
    env,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  const readStdout = collectOutput(child.stdout);
  const readStderr = collectOutput(child.stderr);

  const exitCode = await new Promise<number>((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code) => resolve(code ?? 0));
  });

  const stdout = readStdout();
  const stderr = readStderr().trim();

  assert.equal(exitCode, 0, stderr || stdout || `CLI exited with code ${exitCode}`);
  return stdout;
}

test('mcp help explains the stdio entrypoint and legacy mode', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-mcp-help-'));

  try {
    const env = createCliEnv(homeDir);
    const help = await runCliText(['mcp', '--help'], env);

    assert.match(help, /Serve the standard zk-agent tool surface over MCP stdio/);
    assert.match(help, /npx zk-agent-cli mcp/);
    assert.match(help, /packages\/agent-tools/);
    assert.match(help, /zkAgentRecommendedSequence/);
    assert.match(help, /--legacy serve/);
    assert.match(help, /--legacy reject/);
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('mcp server registers the standard tool catalog plus the recommended sequence helper', async () => {
  const server = createZkAgentMcpServer() as unknown as {
    _registeredTools: Record<
      string,
      {
        description: string;
        enabled: boolean;
        handler: (input: Record<string, unknown>) => Promise<{
          content: Array<{ type: string; text: string }>;
          structuredContent?: Record<string, unknown>;
        }>;
        inputSchema: { safeParse: (value: unknown) => { success: boolean } };
      }
    >;
  };

  const toolEntries = listStandardAgentTools(createZkSyncAgentToolContext());
  const toolNames = toolEntries.map((entry) => entry.name);
  const registeredToolNames = Object.keys(server._registeredTools);

  assert.equal(registeredToolNames.length, toolNames.length + 1);
  assert.deepEqual(
    toolNames.filter((name) => !(name in server._registeredTools)),
    []
  );
  assert.equal(server._registeredTools.zkAgentRecommendedSequence.enabled, true);
  assert.match(
    server._registeredTools.workflowPayTool.description,
    /CLI equivalent: zk-agent workflow pay --wallet <name> --to <address> --amount <amount>\./
  );
  assert.match(
    server._registeredTools.workflowPayTool.description,
    /Operator path stage: guided-execution\./
  );
  assert.equal(server._registeredTools.workflowPayTool.inputSchema.safeParse({ walletName: 'main' }).success, true);

  const recommendedSequenceResponse =
    await server._registeredTools.zkAgentRecommendedSequence.handler({});

  assert.equal(recommendedSequenceResponse.structuredContent?.ok, true);
  assert.equal(
    recommendedSequenceResponse.structuredContent?.toolName,
    'zkAgentRecommendedSequence'
  );
  assert.ok(Array.isArray(recommendedSequenceResponse.structuredContent?.recommendedSequence));
  assert.match(recommendedSequenceResponse.content[0]?.text ?? '', /zkAgentRecommendedSequence/);
});
