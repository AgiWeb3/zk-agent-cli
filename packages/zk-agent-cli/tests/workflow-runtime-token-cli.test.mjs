import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import test from 'node:test';
import assert from 'node:assert/strict';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runnerPath = path.join(packageRoot, 'tests', 'fixtures', 'workflow-runtime-token-cli-runner.mjs');

function collectOutput(stream) {
  let output = '';
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => {
    output += chunk;
  });
  return () => output;
}

async function runCliJson(args, env) {
  const child = spawn(process.execPath, ['--import', 'tsx', runnerPath, ...args], {
    cwd: packageRoot,
    env,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  const readStdout = collectOutput(child.stdout);
  const readStderr = collectOutput(child.stderr);

  const exitCode = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
  });

  const stdout = readStdout().trim();
  const stderr = readStderr().trim();

  assert.equal(exitCode, 0, stderr || stdout || `workflow CLI exited with code ${exitCode}`);
  assert.notEqual(stdout, '', 'workflow CLI JSON output was empty');
  return JSON.parse(stdout);
}

function expectedWorkflowSuiteHandoff() {
  return {
    currentSurface: 'workflow',
    recommendedNow: false,
    command: 'zk-agent suite --chain zksync-sepolia',
    useWhen:
      'Use suite once wallet approval and local signer readiness are no longer the blocker and you want one packaged, question-first surface for flagship pay plus the current post-flagship Agent Pay, hosted preview, discovery, paymaster, funding, and hosted recovery slices.',
    paymentCommand: 'zk-agent payment submit --wallet main --to <address> --amount <amount>',
    publicPaymentCommand: 'zk-agent submit --wallet main --to <address> --amount <amount>',
    paymentUseWhen:
      'Use payment when the write path is not the whole question and you need a durable local request plus follow-up, sharing, reporting, export, hosted preview, or approval repair around the same wallet.',
    stayOnCurrentSurfaceWhen:
      'Stay on workflow when you already have an explicit workflow question, checkpoint, or execution state to inspect, continue, or resume.',
    note:
      'This workflow surface stays authoritative for the current workflow. Switch to suite only after the question is no longer workflow-specific.',
    recommendedQuestion: null,
    recommendedJourney: null
  };
}

test('workflow next returns token discovery commands for tokenized ready checkpoints', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-workflow-runtime-token-home-'));

  try {
    const result = await runCliJson(['next', '--request-id', 'wf-token-runtime-001'], {
      ...process.env,
      HOME: homeDir
    });

    assert.equal(result.ok, true);
    assert.deepEqual(result.workflowEntrySummary, {
      entrypoint: 'workflow',
      command: 'next',
      source: 'checkpoint',
      workflowRequestId: 'wf-token-runtime-001',
      walletName: 'main',
      intent: 'send-token',
      runtimeStatus: 'ready',
      readyForGoal: true,
      walletApprovalStatus: null,
      checkpointPersisted: true,
      nextAction: result.summary.nextCommand
    });
    assert.equal(result.summary.status, 'ready');
    assert.equal(result.result.intent, 'send-token');
    assert.deepEqual(result.tokenDiscoverySummary, {
      walletName: 'main',
      chain: 'zksync-sepolia',
      intent: 'send-token',
      nextAction: result.summary.nextCommand,
      paymasterMode: null,
      tokenizedIntent: true,
      includesAssetDiscovery: true,
      includesOwnedTokenDiscovery: true,
      includesChainTokenDiscovery: true,
      includesDirectTokenInspection: true,
      includesPaymasterTokenDiscovery: false,
      includesPaymasterTokenInspection: false
    });
    assert.deepEqual(result.recommendedCommands, {
      inspectDefaults: 'zk-agent defaults',
      list: 'zk-agent workflow list',
      show: 'zk-agent workflow show --request-id wf-token-runtime-001',
      status: 'zk-agent workflow status --request-id wf-token-runtime-001',
      next: 'zk-agent workflow next --request-id wf-token-runtime-001',
      resume: 'zk-agent workflow resume --request-id wf-token-runtime-001',
      delete: 'zk-agent workflow delete --request-id wf-token-runtime-001',
      walletStatus: 'zk-agent wallet status --name main',
      nextAction: result.summary.nextCommand,
      discoverAssets: 'zk-agent assets --wallet main',
      discoverOwnedTokens: 'zk-agent tokens --wallet main --owned',
      discoverTokens: 'zk-agent tokens --chain zksync-sepolia',
      inspectToken: 'zk-agent resolve-token --chain zksync-sepolia --symbol <symbol>'
    });
    assert.deepEqual(result.suiteHandoffSummary, expectedWorkflowSuiteHandoff());
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});
