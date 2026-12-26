import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import test from 'node:test';
import assert from 'node:assert/strict';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distEntry = path.join(packageRoot, 'dist', 'index.js');
const agentCoreStorageModuleUrl = pathToFileURL(
  path.resolve(packageRoot, '../agent-core/dist/storage.js')
).href;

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

async function runCliJson(args, env) {
  const child = spawn(process.execPath, [distEntry, '--json', ...args], {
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

  assert.equal(exitCode, 0, stderr || stdout || `CLI exited with code ${exitCode}`);
  assert.notEqual(stdout, '', 'CLI JSON output was empty');
  return JSON.parse(stdout);
}

async function runCliText(args, env) {
  const child = spawn(process.execPath, [distEntry, ...args], {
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

  assert.equal(exitCode, 0, stderr || stdout || `CLI exited with code ${exitCode}`);
  return stdout;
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

function sampleConfig() {
  return {
    defaultChain: 'zksync-sepolia',
    connectorUrl: 'http://localhost:4444',
    provider: 'zksync-sso',
    createdAt: '2026-08-16T00:00:00.000Z',
    updatedAt: '2026-08-16T00:00:00.000Z'
  };
}

function sampleWallet({ approvalReady = true, localExecutionKeyStored = true } = {}) {
  return {
    walletName: 'main',
    walletAddress: '0x1111111111111111111111111111111111111111',
    ownerAddress: '0x2222222222222222222222222222222222222222',
    smartAccountProfileId: 'sed-lite',
    chain: 'zksync-sepolia',
    chainId: 300,
    provider: 'zksync-sso',
    accountKind: 'smart-account',
    createdAt: '2026-08-16T00:00:00.000Z',
    syncedAt: '2026-08-16T00:05:00.000Z',
    ...(localExecutionKeyStored
      ? {
          localExecutionAuthority: {
            privateKey: '0x' + '33'.repeat(32),
            signerAddress: '0x5CbDd86a2FA8Dc4bDdd8a8f69dBa48572EeC07FB',
            signerType: 'local',
            source: 'explicit-local-approval',
            attachedAt: '2026-08-16T00:02:00.000Z'
          }
        }
      : {}),
    sessionPayload: approvalReady
      ? {
          version: 1,
          provider: 'zksync-sso',
          chain: 'zksync-sepolia',
          chainId: 300,
          walletAddress: '0x1111111111111111111111111111111111111111',
          account: {
            kind: 'smart-account',
            address: '0x1111111111111111111111111111111111111111',
            ownerAddress: '0x2222222222222222222222222222222222222222',
            signerType: 'connector'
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
            paymaster: false
          },
          sessionExpiresAt: '2026-08-17T00:00:00.000Z',
          paymaster: {
            mode: 'none',
            address: null
          },
          sessionPublicKey: '0x' + '11'.repeat(32),
          permissions: {
            expiresAt: '2026-08-17T00:00:00.000Z'
          },
          connectorUrl: 'http://localhost:4444',
          paymasterAddress: null
        }
      : undefined
  };
}

function expectedDoctorProductEntrySummary(stage, nextAction) {
  switch (stage) {
    case 'setup':
      return {
        view: 'product-entry',
        currentSurface: 'doctor',
        stage: 'setup',
        category: 'bootstrap',
        recommendedMode: 'local-first',
        nextSurface: 'setup',
        nextAction,
        suiteAvailable: false,
        note: 'Start with setup first. This environment is still at the first local step.'
      };
    case 'wallet-bootstrap':
      return {
        view: 'product-entry',
        currentSurface: 'doctor',
        stage: 'wallet-bootstrap',
        category: 'bootstrap',
        recommendedMode: 'local-first',
        nextSurface: 'wallet',
        nextAction,
        suiteAvailable: false,
        note: 'Local defaults are ready, but wallet creation is still the next required step.'
      };
    case 'wallet-recovery':
      return {
        view: 'product-entry',
        currentSurface: 'doctor',
        stage: 'wallet-recovery',
        category: 'recover',
        recommendedMode: 'local-first',
        nextSurface: 'wallet',
        nextAction,
        suiteAvailable: false,
        note: 'Stay on wallet recovery until approval or local signer readiness stops being the blocker.'
      };
    case 'wallet-ready':
      return {
        view: 'product-entry',
        currentSurface: 'doctor',
        stage: 'wallet-ready',
        category: 'operate',
        recommendedMode: 'local-first',
        nextSurface: 'next',
        nextAction,
        suiteAvailable: true,
        note: 'Local readiness is clear. Return to zk-agent next for the live path.'
      };
    default:
      throw new Error(`Unsupported doctor product entry stage in test: ${stage}`);
  }
}

function expectedDoctorSuiteHandoff() {
  return {
    currentSurface: 'doctor',
    recommendedNow: true,
    command: 'zk-agent suite --chain zksync-sepolia',
    useWhen:
      'Use suite once wallet approval and local signer readiness are no longer the blocker and you want one packaged, question-first surface for flagship pay plus the current post-flagship Agent Pay, hosted preview, discovery, paymaster, funding, and hosted recovery slices.',
    paymentCommand: 'zk-agent payment submit --wallet main --to <address> --amount <amount>',
    publicPaymentCommand: 'zk-agent submit --wallet main --to <address> --amount <amount>',
    paymentUseWhen:
      'Use payment when the write path is not the whole question and you need a durable local request plus follow-up, sharing, reporting, export, hosted preview, or approval repair around the same wallet.',
    stayOnCurrentSurfaceWhen:
      'Stay on doctor when local config, approval metadata, or local signer state is still unclear and you need a local check before choosing the live path.',
    note:
      'Local readiness is clear. Return to zk-agent next for the live path, or start with the suggested suite question when the task is broader than one immediate pay step.',
    recommendedQuestion: {
      id: 'send-now',
      title: 'Send Now',
      question: 'I want to send native value now.',
      journeyId: 'send-value-now',
      command: 'zk-agent workflow pay --wallet main --to <address> --amount <amount>',
      publicCommand: 'zk-agent pay --wallet main --to <address> --amount <amount>'
    },
    recommendedJourney: {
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
  };
}

test('doctor returns setup guidance when local config is missing', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-doctor-setup-'));

  try {
    const env = createCliEnv(homeDir);
    const result = await runCliJson(['doctor'], env);

    assert.equal(result.ok, true);
    assert.equal(result.scope, 'setup');
    assert.equal(result.config.exists, false);
    assert.equal(result.wallet, null);
    assert.deepEqual(
      result.productEntrySummary,
      expectedDoctorProductEntrySummary('setup', 'zk-agent setup')
    );
    assert.deepEqual(result.onboardingSummary, {
      stage: 'setup',
      baseline: 'local-first',
      localOnly: true,
      configExists: false,
      walletExists: false,
      approvalReady: null,
      localExecutionKeyStored: null,
      defaultChain: null,
      connectorUrl: null,
      relayUrl: null,
      nextAction: 'zk-agent setup',
      notes: [
        'Local config is missing, so start with setup.',
        'Doctor stays local-only and does not require live RPC reads.'
      ]
    });
    assert.equal(result.summary.stage, 'setup');
    assert.equal(result.summary.configExists, false);
    assert.equal(result.summary.walletExists, false);
    assert.equal(result.summary.localOnly, true);
    assert.equal(result.nextAction, 'zk-agent setup');
    assert.deepEqual(result.recommendedCommands, {
      setup: 'zk-agent setup',
      next: 'zk-agent next',
      inspectDefaults: 'zk-agent defaults'
    });
    assert.deepEqual(result.recommendedPaths, {
      local: [
        'zk-agent setup',
        'zk-agent next',
        'zk-agent wallet create --await-local',
        'zk-agent next'
      ],
      remoteBrowser: [
        'zk-agent setup',
        'zk-agent next',
        'zk-agent relay inspect --relay-url <url>',
        'zk-agent wallet create --relay-url <url> --wait-relay --prompt-code',
        'zk-agent next'
      ]
    });
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('doctor returns wallet bootstrap guidance when config exists but the wallet is missing', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-doctor-bootstrap-'));

  try {
    const env = createCliEnv(homeDir);
    const { saveProjectConfig } = await loadAgentCoreStorage(homeDir);
    await saveProjectConfig(sampleConfig());

    const result = await runCliJson(
      ['doctor', '--relay-url', 'https://relay.example.com'],
      env
    );

    assert.equal(result.scope, 'wallet-bootstrap');
    assert.deepEqual(
      result.productEntrySummary,
      expectedDoctorProductEntrySummary('wallet-bootstrap', 'zk-agent wallet create --await-local')
    );
    assert.equal(result.config.exists, true);
    assert.equal(result.summary.walletExists, false);
    assert.deepEqual(result.onboardingSummary, {
      stage: 'wallet-bootstrap',
      baseline: 'local-first',
      localOnly: true,
      configExists: true,
      walletExists: false,
      approvalReady: null,
      localExecutionKeyStored: null,
      defaultChain: 'zksync-sepolia',
      connectorUrl: 'http://localhost:4444',
      relayUrl: 'https://relay.example.com',
      nextAction: 'zk-agent wallet create --await-local',
      notes: [
        'Local config exists, but no saved wallet record was found for this name yet.',
        'Use remote approval only when the browser is not colocated with this terminal.'
      ]
    });
    assert.equal(result.nextAction, 'zk-agent wallet create --await-local');
    assert.equal(
      result.recommendedCommands.createWalletRemote,
      'zk-agent wallet create --relay-url https://relay.example.com --wait-relay --prompt-code'
    );
    assert.equal(
      result.recommendedCommands.relayInspect,
      'zk-agent relay inspect --relay-url https://relay.example.com'
    );
    assert.deepEqual(result.recommendedPaths, {
      local: [
        'zk-agent wallet create --await-local',
        'zk-agent next'
      ],
      remoteBrowser: [
        'zk-agent relay inspect --relay-url https://relay.example.com',
        'zk-agent wallet create --relay-url https://relay.example.com --wait-relay --prompt-code',
        'zk-agent next'
      ]
    });
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('doctor returns reapprove guidance when the wallet exists but approval metadata is missing', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-doctor-reapprove-'));

  try {
    const env = createCliEnv(homeDir);
    const { saveProjectConfig, saveWalletSession } = await loadAgentCoreStorage(homeDir);
    await saveProjectConfig(sampleConfig());
    await saveWalletSession(sampleWallet({ approvalReady: false, localExecutionKeyStored: false }));

    const result = await runCliJson(
      ['doctor', '--relay-url', 'https://relay.example.com'],
      env
    );

    assert.equal(result.scope, 'wallet-recovery');
    assert.deepEqual(
      result.productEntrySummary,
      expectedDoctorProductEntrySummary('wallet-recovery', 'zk-agent wallet reapprove --name main --await-local')
    );
    assert.equal(result.wallet.approvalReady, false);
    assert.equal(result.wallet.localExecutionKeyStored, false);
    assert.equal(result.onboardingSummary.stage, 'wallet-recovery');
    assert.equal(result.onboardingSummary.approvalReady, false);
    assert.equal(result.onboardingSummary.localExecutionKeyStored, false);
    assert.equal(
      result.nextAction,
      'zk-agent wallet reapprove --name main --await-local'
    );
    assert.equal(
      result.recommendedCommands.reapproveRemote,
      'zk-agent wallet reapprove --name main --relay-url https://relay.example.com --wait-relay --prompt-code'
    );
    assert.deepEqual(result.recommendedPaths, {
      local: [
        'zk-agent wallet reapprove --name main --await-local',
        'zk-agent next'
      ],
      remoteBrowser: [
        'zk-agent relay inspect --relay-url https://relay.example.com',
        'zk-agent wallet reapprove --name main --relay-url https://relay.example.com --wait-relay --prompt-code',
        'zk-agent next'
      ]
    });
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('doctor returns attach-signer guidance when approval exists but no local signer is stored', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-doctor-signer-'));

  try {
    const env = createCliEnv(homeDir);
    const { saveProjectConfig, saveWalletSession } = await loadAgentCoreStorage(homeDir);
    await saveProjectConfig(sampleConfig());
    await saveWalletSession(sampleWallet({ approvalReady: true, localExecutionKeyStored: false }));

    const result = await runCliJson(['doctor'], env);

    assert.equal(result.scope, 'wallet-recovery');
    assert.deepEqual(
      result.productEntrySummary,
      expectedDoctorProductEntrySummary('wallet-recovery', 'zk-agent wallet signer attach --name main --private-key <hex>')
    );
    assert.equal(result.wallet.approvalReady, true);
    assert.equal(result.wallet.localExecutionKeyStored, false);
    assert.equal(result.onboardingSummary.stage, 'wallet-recovery');
    assert.equal(result.onboardingSummary.approvalReady, true);
    assert.equal(result.onboardingSummary.localExecutionKeyStored, false);
    assert.equal(
      result.nextAction,
      'zk-agent wallet signer attach --name main --private-key <hex>'
    );
    assert.equal(
      result.recommendedCommands.attachSigner,
      'zk-agent wallet signer attach --name main --private-key <hex>'
    );
    assert.deepEqual(result.recommendedPaths, {
      local: [
        'zk-agent wallet signer attach --name main --private-key <hex>',
        'zk-agent next'
      ]
    });
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('doctor returns zk-agent next when local config, approval, and signer state are all present', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-doctor-ready-'));

  try {
    const env = createCliEnv(homeDir);
    const { saveProjectConfig, saveWalletSession } = await loadAgentCoreStorage(homeDir);
    await saveProjectConfig(sampleConfig());
    await saveWalletSession(sampleWallet());

    const result = await runCliJson(['doctor'], env);

    assert.equal(result.scope, 'wallet-ready');
    assert.deepEqual(
      result.productEntrySummary,
      expectedDoctorProductEntrySummary('wallet-ready', 'zk-agent next')
    );
    assert.equal(result.wallet.approvalReady, true);
    assert.equal(result.wallet.localExecutionKeyStored, true);
    assert.deepEqual(result.onboardingSummary, {
      stage: 'wallet-ready',
      baseline: 'local-first',
      localOnly: true,
      configExists: true,
      walletExists: true,
      approvalReady: true,
      localExecutionKeyStored: true,
      defaultChain: 'zksync-sepolia',
      connectorUrl: 'http://localhost:4444',
      relayUrl: null,
      nextAction: 'zk-agent next',
      notes: [
        'Local config, approval metadata, and a local execution signer are all present.',
        'Run zk-agent next for the live path; doctor does not confirm RPC reachability, deployment state, or funding.'
      ]
    });
    assert.equal(result.nextAction, 'zk-agent next');
    assert.deepEqual(result.suiteHandoffSummary, expectedDoctorSuiteHandoff());
    assert.equal(result.recommendedCommands.suite, 'zk-agent suite --chain zksync-sepolia');
    assert.equal(
      result.recommendedCommands.workflowPay,
      'zk-agent workflow pay --wallet main --to <address> --amount <amount>'
    );
    assert.equal(result.summary.localOnly, true);
    assert.deepEqual(result.recommendedPaths, {
      local: ['zk-agent next']
    });
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('doctor help explains the local-only boundary and relay-url override', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-doctor-help-'));

  try {
    const env = createCliEnv(homeDir);
    const help = await runCliText(['doctor', '--help'], env);

    assert.match(help, /Use `doctor` when local state is unclear:/);
    assert.match(help, /zk-agent doctor --wallet main/);
    assert.match(help, /zk-agent doctor --wallet main --relay-url https:\/\/relay\.example\.com/);
    assert.match(help, /Start with `zk-agent next` when you are just beginning/);
    assert.match(help, /Use `doctor` only when the normal path stops making sense or local state is unclear/);
    assert.match(help, /What `doctor` answers right now:/);
    assert.match(help, /bootstrap: local config or wallet bootstrap is still missing/);
    assert.match(help, /recover: local approval or signer state still needs repair/);
    assert.match(help, /operate: local readiness is clear, so return to `zk-agent next` for the live path/);
    assert.match(help, /suite: once readiness is clear, the broader packaged post-flagship surface is available too/);
    assert.match(help, /without requiring live RPC reads/);
    assert.match(help, /It is a local-only diagnosis surface, not the normal first-run happy path/);
    assert.match(help, /Run this before guessing whether the blocker is setup, wallet approval, or local signer state/);
    assert.match(help, /When doctor shows local readiness is clear and you want the broader question-first packaged surface:/);
    assert.match(help, /zk-agent suite/);
    assert.match(help, /Pass --relay-url when you want the remote approval fallback commands/);
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});
