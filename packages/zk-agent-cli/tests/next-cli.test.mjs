import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import test from 'node:test';
import assert from 'node:assert/strict';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixtureEntry = path.join(packageRoot, 'tests', 'fixtures', 'next-cli-runner.mjs');
const agentCoreStorageModuleUrl = pathToFileURL(
  path.resolve(packageRoot, '../agent-core/dist/storage.js')
).href;
const NEXT_CLI_TIMEOUT_MS = 30_000;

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
    createdAt: '2026-07-02T00:00:00.000Z',
    updatedAt: '2026-07-02T00:00:00.000Z'
  };
}

function sampleWallet({ writable = false, localExecutionOnly = false } = {}) {
  return {
    walletName: 'main',
    walletAddress: '0x1111111111111111111111111111111111111111',
    ownerAddress: '0x2222222222222222222222222222222222222222',
    smartAccountProfileId: 'sed-lite',
    chain: 'zksync-sepolia',
    chainId: 300,
    provider: 'zksync-sso',
    accountKind: 'smart-account',
    createdAt: '2026-07-02T00:00:00.000Z',
    syncedAt: '2026-07-02T00:05:00.000Z',
    ...(localExecutionOnly
      ? {
          localExecutionAuthority: {
            privateKey: '0x' + '22'.repeat(32),
            signerAddress: '0x1563915e194D8CfBA1943570603F7606A3115508',
            signerType: 'local',
            source: 'explicit-local-approval',
            attachedAt: '2026-07-02T00:00:00.000Z'
          }
        }
      : {}),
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
        signerType: writable ? 'local' : 'connector'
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
      sessionExpiresAt: '2026-07-03T00:00:00.000Z',
      paymaster: {
        mode: 'none',
        address: null
      },
      sessionPublicKey: '0x' + '11'.repeat(32),
      permissions: {
        expiresAt: '2026-07-03T00:00:00.000Z'
      },
      connectorUrl: 'http://localhost:4444',
      paymasterAddress: null,
      ...((writable && !localExecutionOnly) ? { sessionPrivateKey: '0x' + '22'.repeat(32) } : {})
    }
  };
}

function sampleCheckpoint() {
  return {
    format: 'zk-agent-workflow-checkpoint',
    version: 1,
    requestId: 'wf-next-001',
    walletName: 'main',
    intent: 'send-native',
    goal: {
      intent: 'send-native',
      to: '0x3333333333333333333333333333333333333333',
      amount: '0.1'
    },
    broadcast: true,
    autoSync: false,
    createdAt: '2026-07-02T00:00:00.000Z',
    updatedAt: '2026-07-02T00:00:00.000Z',
    lastKnownStatus: 'blocked',
    lastReadyForGoal: false,
    lastRecommendedCommand: 'zk-agent wallet reapprove --name main --await-local'
  };
}

function sampleTokenCheckpoint() {
  return {
    format: 'zk-agent-workflow-checkpoint',
    version: 1,
    requestId: 'wf-next-token-001',
    walletName: 'main',
    intent: 'send-token',
    goal: {
      intent: 'send-token',
      to: '0x3333333333333333333333333333333333333333',
      amount: '1',
      tokenAddress: '0xa0e40024ac1ec50416ab539ab533ce582080b885',
      decimals: 18,
      symbol: 'ZKAT'
    },
    broadcast: true,
    autoSync: false,
    createdAt: '2026-07-02T00:00:00.000Z',
    updatedAt: '2026-07-02T00:00:00.000Z'
  };
}

function expectedSuiteHandoff(surface, recommendedNow) {
  switch (surface) {
    case 'next':
      return {
        currentSurface: 'next',
        recommendedNow,
        command: 'zk-agent suite --chain zksync-sepolia',
        useWhen:
          'Use suite once wallet approval and local signer readiness are no longer the blocker and you want one packaged, question-first surface for flagship pay plus the current post-flagship Agent Pay, hosted preview, discovery, paymaster, funding, and hosted recovery slices.',
        paymentCommand: 'zk-agent payment submit --wallet main --to <address> --amount <amount>',
        publicPaymentCommand: 'zk-agent submit --wallet main --to <address> --amount <amount>',
        paymentUseWhen:
          'Use payment when the write path is not the whole question and you need a durable local request plus follow-up, sharing, reporting, export, hosted preview, or approval repair around the same wallet.',
        stayOnCurrentSurfaceWhen:
          'Stay on next when you still need the CLI to choose across setup, wallet readiness, and the shortest flagship workflow entry.',
        note: recommendedNow
          ? 'Wallet readiness is no longer the blocker. The default shortest action can still be workflow pay, while suite is the broader packaged follow-up surface. Start with the suggested suite question when the task is broader than one immediate workflow pay step.'
          : 'Suite is not the current recommendation because next is still steering setup or wallet remediation.',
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
    case 'workflow':
      return {
        currentSurface: 'workflow',
        recommendedNow,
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
    default:
      throw new Error(`Unsupported suite handoff surface in test: ${surface}`);
  }
}

function expectedProductEntrySummary(stage, nextAction, suiteAvailable = false) {
  switch (stage) {
    case 'setup':
      return {
        view: 'product-entry',
        currentSurface: 'next',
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
        currentSurface: 'next',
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
        currentSurface: 'next',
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
        currentSurface: 'next',
        stage: 'wallet-ready',
        category: 'operate',
        recommendedMode: 'local-first',
        nextSurface: 'workflow',
        nextAction,
        suiteAvailable,
        note:
          'The default next step is the flagship workflow pay path. Switch to suite only when the question is broader than one pay step.'
      };
    case 'workflow':
      return {
        view: 'product-entry',
        currentSurface: 'next',
        stage: 'workflow',
        category: 'workflow',
        recommendedMode: 'workflow-followup',
        nextSurface: 'workflow',
        nextAction,
        suiteAvailable,
        note:
          'A stored workflow is already active. Stay on workflow follow-up until that question is done.'
      };
    default:
      throw new Error(`Unsupported product entry stage in test: ${stage}`);
  }
}

async function saveAgentProfile(homeDir, {
  agentId = 'sed-operator',
  name = 'SED Operator',
  linkedWalletName = 'main'
} = {}) {
  const agentDir = path.join(homeDir, '.zk-agent', 'agent');
  await mkdir(agentDir, { recursive: true });
  await writeFile(
    path.join(agentDir, 'profile.json'),
    JSON.stringify(
      {
        format: 'zk-agent-agent-profile',
        version: 1,
        agentId,
        name,
        tags: ['defi'],
        capabilities: ['swap'],
        metadata: {
          role: 'operator'
        },
        linkedWallet: linkedWalletName
          ? {
              walletName: linkedWalletName
            }
          : undefined,
        createdAt: '2026-07-10T00:00:00.000Z',
        updatedAt: '2026-07-10T00:00:00.000Z'
      },
      null,
      2
    ),
    'utf8'
  );
}

async function runNextCli(args, env) {
  const child = spawn(process.execPath, ['--import', 'tsx', fixtureEntry, ...args], {
    cwd: packageRoot,
    env,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  const readStdout = collectOutput(child.stdout);
  const readStderr = collectOutput(child.stderr);
  const exitCode = await waitForExit(child, NEXT_CLI_TIMEOUT_MS);
  const stdout = readStdout().trim();
  const stderr = readStderr().trim();

  assert.equal(exitCode, 0, stderr || stdout || `CLI exited with code ${exitCode}`);
  assert.notEqual(stdout, '', 'next CLI JSON output was empty');

  return JSON.parse(stdout);
}

test('top-level next recommends setup when local config is missing', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-next-setup-'));

  try {
    const env = createCliEnv(homeDir);
    const result = await runNextCli([], env);

    assert.equal(result.ok, true);
    assert.equal(result.scope, 'setup');
    assert.equal(result.nextCommand, 'zk-agent setup');
    assert.deepEqual(
      result.productEntrySummary,
      expectedProductEntrySummary('setup', 'zk-agent setup')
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
        'No local config was found, so setup is still the first required step.',
        'This recommendation is based on local state only.'
      ]
    });
    assert.equal(result.agentFollowup.status, 'zk-agent agent status --wallet main');
    assert.equal(result.agentFollowup.set, 'zk-agent agent set --name <name>');
    assert.equal(result.agentFollowup.nextAction, 'zk-agent agent set --name <name>');
    assert.deepEqual(result.recommendedCommands, {
      setup: 'zk-agent setup',
      afterSetup: 'zk-agent next',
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

test('top-level next recommends wallet creation when config exists but the wallet is missing', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-next-wallet-bootstrap-'));

  try {
    const env = createCliEnv(homeDir);
    const storage = await loadAgentCoreStorage(homeDir);
    await storage.saveProjectConfig(sampleConfig());

    const result = await runNextCli([], env);

    assert.equal(result.ok, true);
    assert.equal(result.scope, 'wallet-bootstrap');
    assert.equal(result.walletName, 'main');
    assert.equal(result.nextCommand, 'zk-agent wallet create --await-local');
    assert.deepEqual(
      result.productEntrySummary,
      expectedProductEntrySummary('wallet-bootstrap', 'zk-agent wallet create --await-local')
    );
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
      relayUrl: null,
      nextAction: 'zk-agent wallet create --await-local',
      notes: [
        'Config exists, but no saved wallet record was found for this name yet.',
        'Use remote approval only when the browser is not colocated with this terminal.'
      ]
    });
    assert.equal(result.agentFollowup.status, 'zk-agent agent status --wallet main');
    assert.equal(result.agentFollowup.set, 'zk-agent agent set --name <name>');
    assert.deepEqual(result.recommendedCommands, {
      createWallet: 'zk-agent wallet create --await-local',
      relayInspect: 'zk-agent relay inspect --relay-url <url>',
      createWalletRemote:
        'zk-agent wallet create --relay-url <url> --wait-relay --prompt-code',
      afterApproval: 'zk-agent next',
      inspectDefaults: 'zk-agent defaults'
    });
    assert.deepEqual(result.recommendedPaths, {
      local: [
        'zk-agent wallet create --await-local',
        'zk-agent next'
      ],
      remoteBrowser: [
        'zk-agent relay inspect --relay-url <url>',
        'zk-agent wallet create --relay-url <url> --wait-relay --prompt-code',
        'zk-agent next'
      ]
    });
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('top-level next preserves an explicit paymaster override in wallet-bootstrap follow-up', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-next-wallet-bootstrap-sponsored-'));

  try {
    const env = createCliEnv(homeDir);
    const storage = await loadAgentCoreStorage(homeDir);
    await storage.saveProjectConfig(sampleConfig());

    const result = await runNextCli(['--paymaster-mode', 'sponsored'], env);

    assert.equal(result.ok, true);
    assert.equal(result.scope, 'wallet-bootstrap');
    assert.deepEqual(
      result.productEntrySummary,
      expectedProductEntrySummary(
        'wallet-bootstrap',
        'zk-agent wallet create --await-local --paymaster-mode sponsored'
      )
    );
    assert.equal(result.onboardingSummary.nextAction, 'zk-agent wallet create --await-local --paymaster-mode sponsored');
    assert.deepEqual(result.recommendedCommands, {
      createWallet: 'zk-agent wallet create --await-local --paymaster-mode sponsored',
      relayInspect: 'zk-agent relay inspect --relay-url <url>',
      createWalletRemote:
        'zk-agent wallet create --relay-url <url> --wait-relay --prompt-code --paymaster-mode sponsored',
      afterApproval: 'zk-agent next --paymaster-mode sponsored',
      inspectDefaults: 'zk-agent defaults'
    });
    assert.deepEqual(result.recommendedPaths, {
      local: [
        'zk-agent wallet create --await-local --paymaster-mode sponsored',
        'zk-agent next --paymaster-mode sponsored'
      ],
      remoteBrowser: [
        'zk-agent relay inspect --relay-url <url>',
        'zk-agent wallet create --relay-url <url> --wait-relay --prompt-code --paymaster-mode sponsored',
        'zk-agent next --paymaster-mode sponsored'
      ]
    });
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('top-level next preserves a non-default wallet name across wallet-bootstrap follow-up', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-next-wallet-bootstrap-custom-wallet-'));

  try {
    const env = createCliEnv(homeDir);
    const storage = await loadAgentCoreStorage(homeDir);
    await storage.saveProjectConfig(sampleConfig());

    const result = await runNextCli(['--wallet', 'ops-wallet'], env);

    assert.equal(result.ok, true);
    assert.equal(result.scope, 'wallet-bootstrap');
    assert.equal(result.walletName, 'ops-wallet');
    assert.deepEqual(
      result.productEntrySummary,
      expectedProductEntrySummary(
        'wallet-bootstrap',
        'zk-agent wallet create --name ops-wallet --await-local'
      )
    );
    assert.equal(result.nextCommand, 'zk-agent wallet create --name ops-wallet --await-local');
    assert.equal(result.onboardingSummary.nextAction, 'zk-agent wallet create --name ops-wallet --await-local');
    assert.deepEqual(result.recommendedCommands, {
      createWallet: 'zk-agent wallet create --name ops-wallet --await-local',
      relayInspect: 'zk-agent relay inspect --relay-url <url>',
      createWalletRemote:
        'zk-agent wallet create --name ops-wallet --relay-url <url> --wait-relay --prompt-code',
      afterApproval: 'zk-agent next --wallet ops-wallet',
      inspectDefaults: 'zk-agent defaults'
    });
    assert.deepEqual(result.recommendedPaths, {
      local: [
        'zk-agent wallet create --name ops-wallet --await-local',
        'zk-agent next --wallet ops-wallet'
      ],
      remoteBrowser: [
        'zk-agent relay inspect --relay-url <url>',
        'zk-agent wallet create --name ops-wallet --relay-url <url> --wait-relay --prompt-code',
        'zk-agent next --wallet ops-wallet'
      ]
    });
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('top-level next recommends starting a workflow when the wallet is already ready', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-next-wallet-ready-'));

  try {
    const env = createCliEnv(homeDir);
    const storage = await loadAgentCoreStorage(homeDir);
    await storage.saveProjectConfig(sampleConfig());
    await storage.saveWalletSession(sampleWallet({ writable: true }));
    await saveAgentProfile(homeDir);

    const result = await runNextCli([], env);

    assert.equal(result.ok, true);
    assert.equal(result.scope, 'wallet');
    assert.equal(result.walletName, 'main');
    assert.equal(result.summary.status, 'ready');
    assert.deepEqual(
      result.productEntrySummary,
      expectedProductEntrySummary(
        'wallet-ready',
        'zk-agent workflow pay --wallet main --to <address> --amount <amount>',
        true
      )
    );
    assert.deepEqual(result.onboardingSummary, {
      stage: 'wallet-ready',
      baseline: 'local-first',
      localOnly: false,
      configExists: true,
      walletExists: true,
      approvalReady: true,
      localExecutionKeyStored: true,
      defaultChain: 'zksync-sepolia',
      connectorUrl: 'http://localhost:4444',
      relayUrl: null,
      nextAction: 'zk-agent workflow pay --wallet main --to <address> --amount <amount>',
      notes: [
        'Wallet approval and local signer state are ready.',
        'Top-level next also inspects live deployment and balance state before recommending the workflow step.'
      ]
    });
    assert.equal(
      result.nextCommand,
      'zk-agent workflow pay --wallet main --to <address> --amount <amount>'
    );
    assert.deepEqual(result.recommendedCommands, {
      walletNext: 'zk-agent wallet next --name main',
      walletStatus: 'zk-agent wallet status --name main',
      suite: 'zk-agent suite --chain zksync-sepolia',
      discoverAssets: 'zk-agent assets --wallet main',
      discoverOwnedTokens: 'zk-agent tokens --wallet main --owned',
      discoverTokens: 'zk-agent tokens --chain zksync-sepolia',
      inspectToken: 'zk-agent resolve-token --chain zksync-sepolia --symbol <symbol>',
      workflowPay:
        'zk-agent workflow pay --wallet main --to <address> --amount <amount>',
      workflowAuto:
        'zk-agent workflow auto --wallet main --intent <intent> [goal flags] --create-checkpoint --execute-when-ready',
      nextAction:
        'zk-agent workflow pay --wallet main --to <address> --amount <amount>',
      inspectDefaults: 'zk-agent defaults'
    });
    assert.deepEqual(result.tokenDiscoverySummary, {
      walletName: 'main',
      chain: 'zksync-sepolia',
      intent: null,
      nextAction: 'zk-agent workflow pay --wallet main --to <address> --amount <amount>',
      paymasterMode: null,
      tokenizedIntent: false,
      includesAssetDiscovery: true,
      includesOwnedTokenDiscovery: true,
      includesChainTokenDiscovery: true,
      includesDirectTokenInspection: true,
      includesPaymasterTokenDiscovery: false,
      includesPaymasterTokenInspection: false
    });
    assert.equal(result.agentProfile.profileExists, true);
    assert.equal(result.agentProfile.agentId, 'sed-operator');
    assert.equal(result.agentProfile.walletRelation, 'linked-active-wallet');
    assert.equal(result.agentFollowup.status, 'zk-agent agent status --wallet main');
    assert.equal(result.agentFollowup.show, 'zk-agent agent show');
    assert.equal(result.agentFollowup.linkWallet, undefined);
    assert.equal(result.agentFollowup.nextAction, 'zk-agent agent show');
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('top-level next treats a stored local execution authority as writable even when the legacy sessionPrivateKey field is absent', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-next-local-execution-authority-'));

  try {
    const env = createCliEnv(homeDir);
    const storage = await loadAgentCoreStorage(homeDir);
    await storage.saveProjectConfig(sampleConfig());
    await storage.saveWalletSession(sampleWallet({ localExecutionOnly: true }));

    const result = await runNextCli([], env);

    assert.equal(result.ok, true);
    assert.equal(result.scope, 'wallet');
    assert.equal(result.summary.status, 'ready');
    assert.deepEqual(
      result.productEntrySummary,
      expectedProductEntrySummary(
        'wallet-ready',
        'zk-agent workflow pay --wallet main --to <address> --amount <amount>',
        true
      )
    );
    assert.equal(result.onboardingSummary.stage, 'wallet-ready');
    assert.equal(result.onboardingSummary.localExecutionKeyStored, true);
    assert.equal(
      result.nextCommand,
      'zk-agent workflow pay --wallet main --to <address> --amount <amount>'
    );
    assert.equal(
      result.recommendedCommands.nextAction,
      'zk-agent workflow pay --wallet main --to <address> --amount <amount>'
    );
    assert.deepEqual(result.suiteHandoffSummary, expectedSuiteHandoff('next', true));
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('top-level next exposes wallet-recovery onboarding guidance when approval exists but no local signer is stored', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-next-wallet-recovery-'));

  try {
    const env = createCliEnv(homeDir);
    const storage = await loadAgentCoreStorage(homeDir);
    await storage.saveProjectConfig(sampleConfig());
    await storage.saveWalletSession(sampleWallet());

    const result = await runNextCli([], env);

    assert.equal(result.ok, true);
    assert.equal(result.scope, 'wallet');
    assert.equal(result.summary.status, 'action-required');
    assert.deepEqual(
      result.productEntrySummary,
      expectedProductEntrySummary(
        'wallet-recovery',
        'zk-agent wallet signer attach --name main --private-key <hex>'
      )
    );
    assert.deepEqual(result.onboardingSummary, {
      stage: 'wallet-recovery',
      baseline: 'local-first',
      localOnly: false,
      configExists: true,
      walletExists: true,
      approvalReady: true,
      localExecutionKeyStored: false,
      defaultChain: 'zksync-sepolia',
      connectorUrl: 'http://localhost:4444',
      relayUrl: null,
      nextAction: 'zk-agent wallet signer attach --name main --private-key <hex>',
      notes: [
        'Approved session metadata exists, but no local execution signer is stored yet.',
        'Top-level next returns to the live path after the signer is attached.'
      ]
    });
    assert.equal(
      result.nextCommand,
      'zk-agent wallet signer attach --name main --private-key <hex>'
    );
    assert.deepEqual(result.recommendedPaths, {
      local: [
        'zk-agent wallet signer attach --name main --private-key <hex>',
        'zk-agent next'
      ]
    });
    assert.deepEqual(result.suiteHandoffSummary, expectedSuiteHandoff('next', false));
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('top-level next preserves an explicit sponsored paymaster override in wallet guidance', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-next-wallet-sponsored-'));

  try {
    const env = createCliEnv(homeDir);
    const storage = await loadAgentCoreStorage(homeDir);
    await storage.saveProjectConfig(sampleConfig());
    await storage.saveWalletSession(sampleWallet({ writable: true }));

    const result = await runNextCli(['--paymaster-mode', 'sponsored'], env);

    assert.equal(result.ok, true);
    assert.equal(result.scope, 'wallet');
    assert.deepEqual(
      result.productEntrySummary,
      expectedProductEntrySummary(
        'wallet-ready',
        'zk-agent workflow pay --wallet main --to <address> --amount <amount> --paymaster-mode sponsored',
        true
      )
    );
    assert.equal(result.onboardingSummary.nextAction, 'zk-agent workflow pay --wallet main --to <address> --amount <amount> --paymaster-mode sponsored');
    assert.equal(
      result.nextCommand,
      'zk-agent workflow pay --wallet main --to <address> --amount <amount> --paymaster-mode sponsored'
    );
    assert.deepEqual(result.recommendedCommands, {
      walletNext: 'zk-agent wallet next --name main',
      walletStatus: 'zk-agent wallet status --name main',
      suite: 'zk-agent suite --chain zksync-sepolia',
      discoverAssets: 'zk-agent assets --wallet main',
      discoverOwnedTokens: 'zk-agent tokens --wallet main --owned',
      discoverTokens: 'zk-agent tokens --chain zksync-sepolia',
      inspectToken: 'zk-agent resolve-token --chain zksync-sepolia --symbol <symbol>',
      workflowPay:
        'zk-agent workflow pay --wallet main --to <address> --amount <amount> --paymaster-mode sponsored',
      workflowAuto:
        'zk-agent workflow auto --wallet main --intent <intent> [goal flags] --create-checkpoint --execute-when-ready --paymaster-mode sponsored',
      nextAction:
        'zk-agent workflow pay --wallet main --to <address> --amount <amount> --paymaster-mode sponsored',
      inspectDefaults: 'zk-agent defaults'
    });
    assert.deepEqual(result.tokenDiscoverySummary, {
      walletName: 'main',
      chain: 'zksync-sepolia',
      intent: null,
      nextAction:
        'zk-agent workflow pay --wallet main --to <address> --amount <amount> --paymaster-mode sponsored',
      paymasterMode: 'sponsored',
      tokenizedIntent: false,
      includesAssetDiscovery: true,
      includesOwnedTokenDiscovery: true,
      includesChainTokenDiscovery: true,
      includesDirectTokenInspection: true,
      includesPaymasterTokenDiscovery: false,
      includesPaymasterTokenInspection: false
    });
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('top-level next adds paymaster fee-token discovery commands for approval-based flagship guidance', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-next-wallet-approval-based-'));

  try {
    const env = createCliEnv(homeDir);
    const storage = await loadAgentCoreStorage(homeDir);
    await storage.saveProjectConfig(sampleConfig());
    await storage.saveWalletSession(sampleWallet({ writable: true }));

    const result = await runNextCli(['--paymaster-mode', 'approval-based'], env);

    assert.equal(result.ok, true);
    assert.equal(result.scope, 'wallet');
    assert.deepEqual(
      result.productEntrySummary,
      expectedProductEntrySummary(
        'wallet-ready',
        'zk-agent workflow pay --wallet main --to <address> --amount <amount> --paymaster-mode approval-based',
        true
      )
    );
    assert.equal(result.onboardingSummary.nextAction, 'zk-agent workflow pay --wallet main --to <address> --amount <amount> --paymaster-mode approval-based');
    assert.equal(
      result.nextCommand,
      'zk-agent workflow pay --wallet main --to <address> --amount <amount> --paymaster-mode approval-based'
    );
    assert.deepEqual(result.recommendedCommands, {
      walletNext: 'zk-agent wallet next --name main',
      walletStatus: 'zk-agent wallet status --name main',
      suite: 'zk-agent suite --chain zksync-sepolia',
      discoverAssets: 'zk-agent assets --wallet main',
      discoverOwnedTokens: 'zk-agent tokens --wallet main --owned',
      discoverPaymasterTokens: 'zk-agent tokens --chain zksync-sepolia --role paymaster-fee-token',
      discoverTokens: 'zk-agent tokens --chain zksync-sepolia',
      inspectPaymasterToken:
        'zk-agent resolve-token --chain zksync-sepolia --symbol <symbol> --role paymaster-fee-token',
      inspectToken: 'zk-agent resolve-token --chain zksync-sepolia --symbol <symbol>',
      workflowPay:
        'zk-agent workflow pay --wallet main --to <address> --amount <amount> --paymaster-mode approval-based',
      workflowAuto:
        'zk-agent workflow auto --wallet main --intent <intent> [goal flags] --create-checkpoint --execute-when-ready --paymaster-mode approval-based',
      nextAction:
        'zk-agent workflow pay --wallet main --to <address> --amount <amount> --paymaster-mode approval-based',
      inspectDefaults: 'zk-agent defaults'
    });
    assert.deepEqual(result.tokenDiscoverySummary, {
      walletName: 'main',
      chain: 'zksync-sepolia',
      intent: null,
      nextAction:
        'zk-agent workflow pay --wallet main --to <address> --amount <amount> --paymaster-mode approval-based',
      paymasterMode: 'approval-based',
      tokenizedIntent: false,
      includesAssetDiscovery: true,
      includesOwnedTokenDiscovery: true,
      includesChainTokenDiscovery: true,
      includesDirectTokenInspection: true,
      includesPaymasterTokenDiscovery: true,
      includesPaymasterTokenInspection: true
    });
    assert.deepEqual(result.suiteHandoffSummary, expectedSuiteHandoff('next', true));
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('top-level next can summarize the next step for a stored workflow checkpoint', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-next-workflow-'));

  try {
    const env = createCliEnv(homeDir);
    const storage = await loadAgentCoreStorage(homeDir);
    await storage.saveWalletSession(sampleWallet());
    await storage.saveWorkflowCheckpoint(sampleCheckpoint());

    const result = await runNextCli(['--request-id', 'wf-next-001'], env);

    assert.equal(result.ok, true);
    assert.equal(result.scope, 'workflow');
    assert.equal(result.workflowRequestId, 'wf-next-001');
    assert.equal(result.nextCommand, 'zk-agent wallet signer attach --name main --private-key <hex>');
    assert.deepEqual(
      result.productEntrySummary,
      expectedProductEntrySummary(
        'workflow',
        'zk-agent wallet signer attach --name main --private-key <hex>'
      )
    );
    assert.deepEqual(result.summary, {
      status: 'blocked',
      readyForGoal: false,
      nextCommand: 'zk-agent wallet signer attach --name main --private-key <hex>',
      blockingActionIds: ['attach-signer']
    });
    assert.equal(result.result.status, 'blocked');
    assert.equal(result.agentFollowup.status, 'zk-agent agent status --wallet main');
    assert.equal(result.agentFollowup.set, 'zk-agent agent set --name <name> --wallet main');
    assert.deepEqual(result.recommendedCommands, {
      inspectDefaults: 'zk-agent defaults',
      list: 'zk-agent workflow list',
      show: 'zk-agent workflow show --request-id wf-next-001',
      status: 'zk-agent workflow status --request-id wf-next-001',
      next: 'zk-agent workflow next --request-id wf-next-001',
      resume: 'zk-agent workflow resume --request-id wf-next-001',
      delete: 'zk-agent workflow delete --request-id wf-next-001',
      walletStatus: 'zk-agent wallet status --name main',
      suite: 'zk-agent suite --chain zksync-sepolia',
      nextAction: 'zk-agent wallet signer attach --name main --private-key <hex>'
    });
    assert.deepEqual(result.suiteHandoffSummary, expectedSuiteHandoff('workflow', false));
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('top-level next adds token discovery commands for tokenized workflow checkpoints', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-next-workflow-token-'));

  try {
    const env = createCliEnv(homeDir);
    const storage = await loadAgentCoreStorage(homeDir);
    await storage.saveWalletSession(sampleWallet({ writable: true }));
    await storage.saveWorkflowCheckpoint(sampleTokenCheckpoint());

    const result = await runNextCli(['--request-id', 'wf-next-token-001'], env);

    assert.equal(result.ok, true);
    assert.equal(result.scope, 'workflow');
    assert.equal(result.workflowRequestId, 'wf-next-token-001');
    assert.equal(result.result.intent, 'send-token');
    assert.equal(result.result.status, 'ready');
    assert.deepEqual(result.summary, {
      status: 'ready',
      readyForGoal: true,
      nextCommand: result.nextCommand,
      blockingActionIds: []
    });
    assert.equal(result.agentFollowup.status, 'zk-agent agent status --wallet main');
    assert.equal(result.agentFollowup.set, 'zk-agent agent set --name <name> --wallet main');
    assert.deepEqual(result.recommendedCommands, {
      inspectDefaults: 'zk-agent defaults',
      list: 'zk-agent workflow list',
      show: 'zk-agent workflow show --request-id wf-next-token-001',
      status: 'zk-agent workflow status --request-id wf-next-token-001',
      next: 'zk-agent workflow next --request-id wf-next-token-001',
      resume: 'zk-agent workflow resume --request-id wf-next-token-001',
      delete: 'zk-agent workflow delete --request-id wf-next-token-001',
      walletStatus: 'zk-agent wallet status --name main',
      suite: 'zk-agent suite --chain zksync-sepolia',
      nextAction: result.nextCommand,
      discoverAssets: 'zk-agent assets --wallet main',
      discoverOwnedTokens: 'zk-agent tokens --wallet main --owned',
      discoverTokens: 'zk-agent tokens --chain zksync-sepolia',
      inspectToken: 'zk-agent resolve-token --chain zksync-sepolia --symbol <symbol>'
    });
    assert.deepEqual(result.tokenDiscoverySummary, {
      walletName: 'main',
      chain: 'zksync-sepolia',
      intent: 'send-token',
      nextAction: result.nextCommand,
      paymasterMode: null,
      tokenizedIntent: true,
      includesAssetDiscovery: true,
      includesOwnedTokenDiscovery: true,
      includesChainTokenDiscovery: true,
      includesDirectTokenInspection: true,
      includesPaymasterTokenDiscovery: false,
      includesPaymasterTokenInspection: false
    });
    assert.deepEqual(result.suiteHandoffSummary, expectedSuiteHandoff('workflow', false));
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});
