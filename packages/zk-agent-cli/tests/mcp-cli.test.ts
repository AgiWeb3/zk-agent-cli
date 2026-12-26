import packageJson from '../package.json' with { type: 'json' };
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { createZkSyncAgentToolContext } from '../../agent-tools/src/create-zksync-toolset.ts';
import { listStandardAgentTools } from '../../agent-tools/src/run-standard-tool.ts';
import { buildMcpStdioConfig } from '../src/commands/mcp.ts';
import {
  createZkAgentMcpServer,
  listExplicitMcpInputSchemaToolNames
} from '../src/mcp-server.ts';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distEntry = path.join(packageRoot, 'dist', 'index.js');
const exampleRecipient = '0x1111111111111111111111111111111111111111';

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

    assert.match(help, /Serve zk-agent tools over MCP stdio/);
    assert.ok(help.includes(`npx ${packageJson.name}@${packageJson.version} mcp`));
    assert.match(help, /packages\/agent-tools/);
    assert.match(help, /zkAgentRecommendedSequence/);
    assert.match(help, /--legacy serve/);
    assert.match(help, /--legacy reject/);
    assert.match(help, /--print-config <launcher>/);
    assert.match(help, /--profile <profile>/);
    assert.match(help, /trusted can sign, broadcast, mutate local state and export secrets/);
    assert.match(help, /--legacy is protocol compatibility only/);
    assert.match(help, /zk-agent mcp --print-config npx/);
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('mcp command can print generic stdio config blocks for host runtimes', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-mcp-config-'));

  try {
    const env = createCliEnv(homeDir);
    const npxConfig = JSON.parse(await runCliText(['mcp', '--print-config', 'npx'], env));
    const globalConfig = JSON.parse(await runCliText(['mcp', '--print-config', 'global'], env));
    const workspaceConfig = JSON.parse(
      await runCliText(['mcp', '--print-config', 'workspace'], env)
    );

    assert.deepEqual(npxConfig, buildMcpStdioConfig('npx'));
    assert.deepEqual(npxConfig.args, ['--yes', `${packageJson.name}@${packageJson.version}`, 'mcp', '--profile', 'read-only']);
    assert.deepEqual(globalConfig, buildMcpStdioConfig('global'));
    assert.deepEqual(workspaceConfig, buildMcpStdioConfig('workspace'));
    const trustedConfig = JSON.parse(await runCliText(['mcp', '--profile', 'trusted', '--print-config', 'global'], env));
    assert.deepEqual(trustedConfig.args, ['mcp', '--profile', 'trusted']);
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('trusted mcp server registers the standard tool catalog plus the recommended sequence helper', async () => {
  const server = createZkAgentMcpServer({ profile: 'trusted' }) as unknown as {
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
  const explicitSchemaToolNames = listExplicitMcpInputSchemaToolNames();

  assert.equal(registeredToolNames.length, toolNames.length + 1);
  assert.deepEqual(
    toolNames.filter((name) => !(name in server._registeredTools)),
    []
  );
  assert.deepEqual(explicitSchemaToolNames, [...toolNames].sort());
  assert.equal(server._registeredTools.zkAgentRecommendedSequence.enabled, true);
  assert.match(
    server._registeredTools.workflowPayTool.description,
    /CLI equivalent: zk-agent workflow pay --wallet <name> --to <address> --amount <amount>\./
  );
  assert.match(
    server._registeredTools.workflowPayTool.description,
    /Operator path stage: guided-execution\./
  );
  assert.equal(
    server._registeredTools.workflowPayTool.inputSchema.safeParse({
      walletName: 'main',
      to: exampleRecipient,
      amount: '0.001'
    }).success,
    true
  );
  assert.equal(
    server._registeredTools.workflowPayTool.inputSchema.safeParse({ walletName: 'main' }).success,
    false
  );
  assert.equal(
    server._registeredTools.walletApprovalOrchestratorTool.inputSchema.safeParse({
      mode: 'reapprove',
      walletName: 'main',
      policyPreset: 'intent'
    }).success,
    true
  );
  assert.equal(
    server._registeredTools.walletApprovalOrchestratorTool.inputSchema.safeParse({
      mode: 'not-real',
      walletName: 'main'
    }).success,
    false
  );
  assert.equal(
    server._registeredTools.workflowAutoTool.inputSchema.safeParse({
      walletName: 'main',
      intent: 'swap',
      goal: {
        intent: 'send-native'
      }
    }).success,
    false
  );
  assert.equal(
    server._registeredTools.listTokensTool.inputSchema.safeParse({
      owned: true
    }).success,
    false
  );
  assert.equal(
    server._registeredTools.resolveTokenTool.inputSchema.safeParse({
      chain: 'zksync-sepolia',
      symbol: 'USDC',
      address: exampleRecipient
    }).success,
    false
  );
  assert.equal(
    server._registeredTools.sendTokenTool.inputSchema.safeParse({
      walletName: 'main',
      to: exampleRecipient,
      tokenAddress: exampleRecipient,
      amount: '1.5',
      broadcast: false
    }).success,
    false
  );
  assert.equal(
    server._registeredTools.workflowStatusTool.inputSchema.safeParse({
      walletName: 'main',
      intent: 'bridge',
      goal: {
        intent: 'send-native',
        to: exampleRecipient,
        amount: '0.001'
      }
    }).success,
    false
  );
  assert.equal(
    server._registeredTools.planSmartAccountDeploymentTool.inputSchema.safeParse({
      walletName: 'main',
      deploymentType: 'createAccount',
      artifact: {
        abi: [],
        bytecode: 'not-hex'
      }
    }).success,
    false
  );
  assert.equal(
    server._registeredTools.planSmartAccountDeploymentTool.inputSchema.safeParse({
      walletName: 'main',
      deploymentType: 'createAccount',
      artifact: {
        abi: [],
        bytecode: '0x6000'
      }
    }).success,
    true
  );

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
