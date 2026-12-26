import { mkdtemp, readdir, rm } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import test from 'node:test';
import assert from 'node:assert/strict';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixtureEntry = path.join(packageRoot, 'tests', 'fixtures', 'wallet-cli-runner.mjs');
const agentCoreStorageModuleUrl = pathToFileURL(
  path.resolve(packageRoot, '../agent-core/dist/storage.js')
).href;
const WALLET_APPROVAL_TIMEOUT_MS = 15_000;
const WALLET_CLI_TIMEOUT_MS = 20_000;

function createCliEnv(homeDir) {
  return {
    ...process.env,
    HOME: homeDir,
    ZK_AGENT_STORAGE_DIR: path.join(homeDir, '.zk-agent'),
    ZK_AGENT_ACCOUNT_PROFILES_ROOT: path.resolve(packageRoot, '../account-profiles')
  };
}

function collectOutput(stream) {
  let output = '';
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => {
    output += chunk;
  });
  return () => output;
}

async function waitForExit(child, timeoutMs) {
  return await Promise.race([
    new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('close', (code) => resolve(code));
    }),
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error(`Process did not exit within ${timeoutMs}ms`)), timeoutMs);
    })
  ]);
}

async function getFreePort() {
  const server = net.createServer();

  const port = await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        reject(new Error('Unable to resolve test port'));
        return;
      }

      resolve(address.port);
    });
  });

  await new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });

  return port;
}

async function waitForStoredRequestId(homeDir, timeoutMs = WALLET_APPROVAL_TIMEOUT_MS) {
  const startedAt = Date.now();
  const requestsDir = path.join(homeDir, '.zk-agent', 'requests');

  while (Date.now() - startedAt < timeoutMs) {
    try {
      const entries = await readdir(requestsDir);
      const requestEntry = entries.find((entry) => entry.endsWith('.json'));
      if (requestEntry) {
        return requestEntry.replace(/\.json$/, '');
      }
    } catch {}

    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  throw new Error(`No stored wallet request appeared within ${timeoutMs}ms`);
}

async function waitForApprovalListener(port, timeoutMs = 5000) {
  const startedAt = Date.now();
  const endpoint = `http://127.0.0.1:${port}/approve`;

  while (Date.now() - startedAt < timeoutMs) {
    try {
      const response = await fetch(endpoint, { method: 'GET' });
      if (response.status === 405) {
        return endpoint;
      }
    } catch {}

    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  throw new Error(`Approval listener on port ${port} did not become ready within ${timeoutMs}ms`);
}

async function loadAgentCoreStorage(homeDir) {
  const storage = await import(
    `${agentCoreStorageModuleUrl}?home=${encodeURIComponent(homeDir)}&ts=${Date.now()}`
  );
  const storageDir = path.join(homeDir, '.zk-agent');

  async function withStorageEnv(fn) {
    const previousHome = process.env.HOME;
    const previousStorageDir = process.env.ZK_AGENT_STORAGE_DIR;
    process.env.HOME = homeDir;
    process.env.ZK_AGENT_STORAGE_DIR = storageDir;

    try {
      return await fn();
    } finally {
      process.env.HOME = previousHome;
      if (previousStorageDir === undefined) {
        delete process.env.ZK_AGENT_STORAGE_DIR;
      } else {
        process.env.ZK_AGENT_STORAGE_DIR = previousStorageDir;
      }
    }
  }

  return new Proxy(storage, {
    get(target, property, receiver) {
      const value = Reflect.get(target, property, receiver);
      if (typeof value !== 'function') return value;
      return async (...args) => withStorageEnv(() => value.apply(target, args));
    }
  });
}

function sampleWallet() {
  return {
    walletName: 'main',
    walletAddress: '0x1111111111111111111111111111111111111111',
    ownerAddress: '0x2222222222222222222222222222222222222222',
    smartAccountProfileId: 'sed-lite',
    chain: 'zksync-sepolia',
    chainId: 300,
    provider: 'zksync-sso',
    accountKind: 'smart-account',
    createdAt: '2026-08-17T00:00:00.000Z',
    syncedAt: '2026-08-17T00:05:00.000Z',
    paymasterMode: 'approval-based',
    capabilities: {
      read: true,
      write: true,
      transfer: true,
      contractCall: true,
      paymaster: true
    },
    sessionPayload: {
      version: 1,
      provider: 'zksync-sso',
      chain: 'zksync-sepolia',
      chainId: 300,
      walletAddress: '0x1111111111111111111111111111111111111111',
      account: {
        kind: 'smart-account',
        address: '0x1111111111111111111111111111111111111111',
        ownerAddress: '0x2222222222222222222222222222222222222222',
        signerType: 'local'
      },
      sessionScope: {
        chainKeys: ['zksync-sepolia'],
        chainIds: [300]
      },
      capabilities: {
        read: true,
        write: true,
        transfer: true,
        contractCall: true,
        paymaster: true
      },
      sessionExpiresAt: '2026-08-18T00:00:00.000Z',
      paymaster: {
        mode: 'approval-based',
        address: '0x9999999999999999999999999999999999999999'
      },
      sessionPublicKey: '0x' + '11'.repeat(32),
      permissions: {
        expiresAt: '2026-08-18T00:00:00.000Z'
      },
      connectorUrl: 'http://localhost:4444',
      paymasterAddress: '0x9999999999999999999999999999999999999999',
      sessionPrivateKey: '0x' + '22'.repeat(32)
    }
  };
}

function expectedWalletSuiteHandoff(recommendedNow) {
  return {
    currentSurface: 'wallet',
    recommendedNow,
    command: 'zk-agent suite --chain zksync-sepolia',
    useWhen:
      'Use suite once wallet approval and local signer readiness are no longer the blocker and you want one packaged, question-first surface for flagship pay plus the current post-flagship Agent Pay, hosted preview, discovery, paymaster, funding, and hosted recovery slices.',
    paymentCommand: 'zk-agent payment submit --wallet main --to <address> --amount <amount>',
    publicPaymentCommand: 'zk-agent submit --wallet main --to <address> --amount <amount>',
    paymentUseWhen:
      'Use payment when the write path is not the whole question and you need a durable local request plus follow-up, sharing, reporting, export, hosted preview, or approval repair around the same wallet.',
    stayOnCurrentSurfaceWhen:
      'Stay on wallet status or wallet next when approval, signer attach, deployment sync, or wallet-specific remediation is still the blocker.',
    note: recommendedNow
      ? 'Wallet readiness is no longer the blocker, so suite is available as the broader packaged surface. Start with the suggested suite question when the task is broader than one wallet-specific fix.'
      : 'Suite is not the current recommendation because wallet-specific remediation is still the blocker.',
    recommendedQuestion: recommendedNow
      ? {
          id: 'send-now',
          title: 'Send Now',
          question: 'I want to send native value now.',
          journeyId: 'send-value-now',
          command: 'zk-agent workflow pay --wallet main --to <address> --amount <amount>',
          publicCommand: 'zk-agent pay --wallet main --to <address> --amount <amount>'
        }
      : null,
    recommendedJourney: recommendedNow
      ? {
          id: 'send-value-now',
          title: 'Send Value Now',
          command: 'zk-agent workflow pay --wallet main --to <address> --amount <amount>',
          publicCommand: 'zk-agent pay --wallet main --to <address> --amount <amount>',
          proofPath: [
            'zk-agent workflow pay --wallet main --to <address> --amount <amount>',
            'zk-agent workflow next --request-id <request-id>',
            'zk-agent workflow status --request-id <request-id>'
          ],
          publicProofPath: [
            'zk-agent pay --wallet main --to <address> --amount <amount>',
            'zk-agent workflow next --request-id <request-id>',
            'zk-agent workflow status --request-id <request-id>'
          ]
        }
      : null
  };
}

async function runWalletCli(args, env) {
  const child = spawn(process.execPath, ['--import', 'tsx', fixtureEntry, ...args], {
    cwd: packageRoot,
    env,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  const readStdout = collectOutput(child.stdout);
  const readStderr = collectOutput(child.stderr);
  const exitCode = await waitForExit(child, WALLET_CLI_TIMEOUT_MS);
  const stdout = readStdout().trim();
  const stderr = readStderr().trim();

  assert.equal(exitCode, 0, stderr || stdout || `CLI exited with code ${exitCode}`);
  assert.notEqual(stdout, '', 'wallet CLI JSON output was empty');

  return JSON.parse(stdout);
}

function spawnWalletCli(args, env) {
  const child = spawn(process.execPath, ['--import', 'tsx', fixtureEntry, ...args], {
    cwd: packageRoot,
    env,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  return {
    child,
    readStdout: collectOutput(child.stdout),
    readStderr: collectOutput(child.stderr)
  };
}

test('wallet status exposes the same paymaster token discovery contract as wallet next', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-wallet-status-cli-'));

  try {
    const env = createCliEnv(homeDir);
    const storage = await loadAgentCoreStorage(homeDir);
    await storage.saveWalletSession(sampleWallet());

    const result = await runWalletCli(['status', '--name', 'main'], env);

    assert.equal(result.ok, true);
    assert.equal(result.summary.status, 'ready');
    assert.deepEqual(result.recommendedCommands, {
      discoverAssets: 'zk-agent assets --wallet main',
      discoverOwnedTokens: 'zk-agent tokens --wallet main --owned',
      discoverPaymasterTokens:
        'zk-agent tokens --chain zksync-sepolia --role paymaster-fee-token',
      discoverTokens: 'zk-agent tokens --chain zksync-sepolia',
      inspectPaymasterToken:
        'zk-agent resolve-token --chain zksync-sepolia --symbol <symbol> --role paymaster-fee-token',
      inspectToken: 'zk-agent resolve-token --chain zksync-sepolia --symbol <symbol>',
      suite: 'zk-agent suite --chain zksync-sepolia',
      walletStatus: 'zk-agent wallet status --name main'
    });
    assert.deepEqual(result.tokenDiscoverySummary, {
      walletName: 'main',
      chain: 'zksync-sepolia',
      intent: null,
      nextAction: null,
      paymasterMode: 'approval-based',
      tokenizedIntent: false,
      includesAssetDiscovery: true,
      includesOwnedTokenDiscovery: true,
      includesChainTokenDiscovery: true,
      includesDirectTokenInspection: true,
      includesPaymasterTokenDiscovery: true,
      includesPaymasterTokenInspection: true
    });
    assert.deepEqual(result.suiteHandoffSummary, expectedWalletSuiteHandoff(true));
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('wallet next includes approval-based paymaster token discovery commands', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-wallet-next-cli-'));

  try {
    const env = createCliEnv(homeDir);
    const storage = await loadAgentCoreStorage(homeDir);
    await storage.saveWalletSession(sampleWallet());

    const result = await runWalletCli(['next', '--name', 'main'], env);

    assert.equal(result.ok, true);
    assert.equal(result.summary.status, 'ready');
    assert.deepEqual(result.recommendedCommands, {
      discoverAssets: 'zk-agent assets --wallet main',
      discoverOwnedTokens: 'zk-agent tokens --wallet main --owned',
      discoverPaymasterTokens:
        'zk-agent tokens --chain zksync-sepolia --role paymaster-fee-token',
      discoverTokens: 'zk-agent tokens --chain zksync-sepolia',
      inspectPaymasterToken:
        'zk-agent resolve-token --chain zksync-sepolia --symbol <symbol> --role paymaster-fee-token',
      inspectToken: 'zk-agent resolve-token --chain zksync-sepolia --symbol <symbol>',
      suite: 'zk-agent suite --chain zksync-sepolia',
      walletStatus: 'zk-agent wallet status --name main'
    });
    assert.equal(result.tokenDiscoverySummary.includesPaymasterTokenDiscovery, true);
    assert.equal(result.tokenDiscoverySummary.includesPaymasterTokenInspection, true);
    assert.deepEqual(result.suiteHandoffSummary, expectedWalletSuiteHandoff(true));
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('wallet create --await-local auto-syncs the approved wallet before wallet next', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-wallet-create-autosync-'));

  try {
    const env = createCliEnv(homeDir);
    const storage = await loadAgentCoreStorage(homeDir);
    const port = await getFreePort();
    const { child, readStdout, readStderr } = spawnWalletCli(
      [
        'create',
        '--name',
        'autosync-wallet',
        '--chain',
        'zksync-sepolia',
        '--await-local',
        '--port',
        String(port),
        '--timeout-seconds',
        '15'
      ],
      env
    );

    const requestId = await waitForStoredRequestId(homeDir);
    const request = await storage.loadWalletRequest(requestId);
    assert.ok(request);
    const endpoint = await waitForApprovalListener(port);

    const callbackResponse = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        requestId,
        payload: {
          version: 1,
          provider: request.provider,
          chain: request.chain,
          chainId: request.chainId,
          walletAddress: '0x6666666666666666666666666666666666666666',
          account: {
            kind: request.requestedAccountKind,
            address: '0x6666666666666666666666666666666666666666',
            ownerAddress: '0x7777777777777777777777777777777777777777',
            signerType: 'local'
          },
          sessionScope: request.requestedSessionScope,
          capabilities: request.requestedCapabilities,
          sessionExpiresAt: request.expiresAt,
          paymaster: {
            mode: request.requestedPaymasterMode,
            address: null
          },
          sessionPublicKey: request.sessionPublicKey,
          sessionPrivateKey: '0x' + '88'.repeat(32),
          permissions: request.policies,
          connectorUrl: request.connectorUrl,
          connectorOrigin: 'http://localhost:4444',
          paymasterAddress: null
        }
      })
    });

    assert.equal(callbackResponse.status, 200, await callbackResponse.text());

    const exitCode = await waitForExit(child, WALLET_APPROVAL_TIMEOUT_MS);
    const stdout = readStdout().trim();
    const stderr = readStderr().trim();

    assert.equal(exitCode, 0, stderr || stdout || `CLI exited with code ${exitCode}`);
    assert.notEqual(stdout, '', 'wallet create --await-local JSON output was empty');

    const result = JSON.parse(stdout);
    assert.equal(result.ok, true);
    assert.equal(result.sync.ok, true);
    assert.ok(result.wallet.syncedAt);

    const storedWallet = await storage.loadWalletSession('autosync-wallet');
    assert.ok(storedWallet?.syncedAt);

    const nextResult = await runWalletCli(['next', '--name', 'autosync-wallet'], env);
    assert.equal(nextResult.ok, true);
    assert.equal(nextResult.summary.status, 'ready');
    assert.equal(nextResult.summary.recommendedCommand, undefined);
    assert.deepEqual(nextResult.summary.actions, []);
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});
