import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import test from 'node:test';
import assert from 'node:assert/strict';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distEntry = path.join(packageRoot, 'dist', 'index.js');

function createCliEnv(homeDir) {
  return {
    ...process.env,
    HOME: homeDir,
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

  const stdout = readStdout();
  const stderr = readStderr().trim();
  assert.equal(exitCode, 0, stderr || stdout || `CLI exited with code ${exitCode}`);
  return stdout;
}

test('suite command exposes the flagship and post-flagship packaged suite', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-suite-cli-'));

  try {
    const env = createCliEnv(homeDir);
    const result = await runCliJson(['suite'], env);

    assert.equal(result.ok, true);
    assert.equal(result.summary.suiteId, 'zk-agent-operator-suite');
    assert.equal(result.summary.catalogView, 'operator-catalog');
    assert.equal(result.summary.walletName, 'main');
    assert.equal(result.summary.chain, 'zksync-era-testnet');
    assert.equal(result.summary.stage, 'wallet-ready-post-flagship');
    assert.match(result.summary.useWhen, /Use suite after wallet readiness/);
    assert.deepEqual(result.platformLayer, {
      stage: 'local-first-product-shell',
      productClaim:
        'flagship pay, Agent Pay request routing, hosted Agent Pay preview, and hosted approval recovery already read like one product shell',
      flagshipSurface: 'zk-agent pay --wallet main --to <address> --amount <amount>',
      agentPaySurface:
        'zk-agent submit --wallet main --to <address> --amount <amount> -> zk-agent approval --request-id <request-id> -> zk-agent workspace -> zk-agent handoff --request-id <request-id> -> zk-agent feed',
      agentPayExportSurface:
        'zk-agent workspace -> zk-agent handoff --request-id <request-id> -> zk-agent feed',
      hostedPreviewSurface:
        'zk-agent payment publish --public-base-url <https-url> -> zk-agent payment serve --public-origin <https-url> -> zk-agent payment verify-preview --url <https-url>',
      hostedRecoverySurface: 'zk-agent relay baseline --relay-url <url>',
      proofSurfaceIds: [
        'flagship-pay',
        'agent-pay-requests',
        'hosted-agent-pay-preview',
        'hosted-approval-recovery'
      ],
      hostedDirection:
        'current public proof is to publish, serve, and validate the stable workspace/feed/handoff bundle behind one operator-controlled hosted endpoint instead of claiming a multi-tenant control plane',
      nextMaturityTarget:
        'prove the hosted Agent Pay bundle repeatedly behind one externally reachable operator URL',
      boundary:
        'local-first by default today; Agent Pay is not yet a hosted multi-tenant control plane'
    });
    assert.deepEqual(result.summary.entryModes, ['local-first', 'hosted-recovery']);
    assert.equal(result.summary.startHereJourneyId, 'send-value-now');
    assert.deepEqual(result.summary.journeyOrder, [
      'send-value-now',
      'capture-and-track-payments',
      'host-current-agent-pay-preview',
      'inspect-before-acting',
      'unstick-a-write',
      'recover-remote-approval'
    ]);
    assert.deepEqual(result.recommendedJourney, {
      id: 'send-value-now',
      title: 'Send Value Now',
      startCommand: 'zk-agent workflow pay --wallet main --to <address> --amount <amount>',
      publicStartCommand: 'zk-agent pay --wallet main --to <address> --amount <amount>',
      surface: 'workflow',
      useWhen:
        'Use this when the wallet is already ready and you want the flagship zkSync-native pay path first.',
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
    });
    assert.deepEqual(result.proofPaths, [
      {
        id: 'flagship-pay',
        title: 'Flagship Pay',
        journeyId: 'send-value-now',
        surface: 'workflow',
        useWhen:
          'Use this when the wallet is already ready and you want the flagship zkSync-native pay path first.',
        startCommand: 'zk-agent workflow pay --wallet main --to <address> --amount <amount>',
        publicStartCommand: 'zk-agent pay --wallet main --to <address> --amount <amount>',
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
      },
      {
        id: 'agent-pay-requests',
        title: 'Agent Pay Requests',
        journeyId: 'capture-and-track-payments',
        surface: 'payment',
        useWhen:
          'Use this when the packaged question has already narrowed to a durable Agent Pay request, follow-up, sharing, approval repair, or integration-ready export.',
        startCommand: 'zk-agent payment submit --wallet main --to <address> --amount <amount>',
        publicStartCommand: 'zk-agent submit --wallet main --to <address> --amount <amount>',
        proofPath: [
          'zk-agent payment submit --wallet main --to <address> --amount <amount>',
          'zk-agent payment next --request-id <request-id>',
          'zk-agent payment approval --request-id <request-id>',
          'zk-agent payment workspace',
          'zk-agent payment handoff --request-id <request-id>',
          'zk-agent payment feed'
        ],
        publicProofPath: [
          'zk-agent submit --wallet main --to <address> --amount <amount>',
          'zk-agent payment next --request-id <request-id>',
          'zk-agent approval --request-id <request-id>',
          'zk-agent workspace',
          'zk-agent handoff --request-id <request-id>',
          'zk-agent feed'
        ]
      },
      {
        id: 'hosted-agent-pay-preview',
        title: 'Hosted Agent Pay Preview',
        journeyId: 'host-current-agent-pay-preview',
        surface: 'payment',
        useWhen:
          'Use this when local Agent Pay exports are already clear and the next product question is to publish, serve, and validate the current bundle behind one operator-controlled URL.',
        startCommand: 'zk-agent payment publish --public-base-url <https-url>',
        publicStartCommand: 'zk-agent payment publish --public-base-url <https-url>',
        proofPath: [
          'zk-agent payment publish --public-base-url <https-url>',
          'zk-agent payment serve --public-origin <https-url>',
          'zk-agent payment verify-preview --url <https-url>'
        ],
        publicProofPath: [
          'zk-agent payment publish --public-base-url <https-url>',
          'zk-agent payment serve --public-origin <https-url>',
          'zk-agent payment verify-preview --url <https-url>'
        ]
      },
      {
        id: 'hosted-approval-recovery',
        title: 'Hosted Approval Recovery',
        journeyId: 'recover-remote-approval',
        surface: 'relay',
        useWhen:
          'Use this when a writable session must be recovered through the single-host hosted relay baseline.',
        startCommand: 'zk-agent relay baseline --relay-url <url>',
        proofPath: [
          'zk-agent relay baseline --relay-url <url>',
          'zk-agent wallet reapprove --name main --relay-url <url> --wait-relay --prompt-code',
          'zk-agent wallet status --name main'
        ]
      }
    ]);
    assert.deepEqual(result.questions, [
      {
        id: 'send-now',
        title: 'Send Now',
        question: 'I want to send native value now.',
        journeyId: 'send-value-now',
        surface: 'workflow',
        startCommand: 'zk-agent workflow pay --wallet main --to <address> --amount <amount>',
        publicStartCommand: 'zk-agent pay --wallet main --to <address> --amount <amount>',
        useWhen:
          'Use this when the wallet is already ready and you want the flagship zkSync-native pay path first.'
      },
      {
        id: 'track-payments',
        title: 'Track Payments',
        question: 'I need to capture, track, share, or repair payments.',
        journeyId: 'capture-and-track-payments',
        surface: 'payment',
        startCommand: 'zk-agent payment submit --wallet main --to <address> --amount <amount>',
        publicStartCommand: 'zk-agent submit --wallet main --to <address> --amount <amount>',
        useWhen:
          'Use this when the packaged question has already narrowed to a durable Agent Pay request, follow-up, sharing, approval repair, or integration-ready export.'
      },
      {
        id: 'host-preview',
        title: 'Host Preview',
        question: 'I need one externally reachable hosted preview of the current Agent Pay bundle.',
        journeyId: 'host-current-agent-pay-preview',
        surface: 'payment',
        startCommand: 'zk-agent payment publish --public-base-url <https-url>',
        publicStartCommand: 'zk-agent payment publish --public-base-url <https-url>',
        useWhen:
          'Use this when local Agent Pay exports are already clear and the next product question is to publish, serve, and validate the current bundle behind one operator-controlled URL.'
      },
      {
        id: 'inspect-before-token-action',
        title: 'Inspect Before Token Action',
        question: 'I need assets, defaults, or token metadata before I act.',
        journeyId: 'inspect-before-acting',
        surface: 'discovery',
        startCommand: 'zk-agent assets --wallet main',
        useWhen:
          'Use this when asset visibility, defaults, or symbol-first token inspection is still the real blocker.'
      },
      {
        id: 'unstick-write',
        title: 'Unstick Write',
        question: 'The write path is blocked and I need the shortest recovery route.',
        journeyId: 'unstick-a-write',
        surface: 'workflow',
        startCommand:
          'zk-agent workflow pay --wallet main --to <address> --amount <amount> --paymaster-mode approval-based',
        useWhen:
          'Use this when approval-based pay or a workflow write is blocked and the CLI needs to recover paymaster or funding readiness.'
      },
      {
        id: 'recover-remote-approval',
        title: 'Recover Remote Approval',
        question: 'The browser is remote, so approval must move to the relay path.',
        journeyId: 'recover-remote-approval',
        surface: 'relay',
        startCommand: 'zk-agent relay baseline --relay-url <url>',
        useWhen:
          'Use this when a writable session must be recovered through the single-host hosted relay baseline.'
      }
    ]);
    assert.deepEqual(result.summary.surfaceOrder, ['workflow', 'payment', 'discovery', 'relay']);
    assert.deepEqual(result.summary.categoryOrder, [
      'operate',
      'request',
      'discover',
      'pay',
      'fund',
      'recover'
    ]);
    assert.equal(result.summary.flagshipId, 'flagship-pay');
    assert.deepEqual(result.summary.postFlagshipSliceIds, [
      'agent-pay-requests',
      'discovery-defaults',
      'paymaster-readiness',
      'funding-readiness',
      'hosted-approval-recovery'
    ]);
    assert.deepEqual(result.summary.recommendedOrder, [
      'flagship-pay',
      'agent-pay-requests',
      'discovery-defaults',
      'paymaster-readiness',
      'funding-readiness',
      'hosted-approval-recovery'
    ]);
    assert.deepEqual(result.journeys, [
      {
        id: 'send-value-now',
        title: 'Send Value Now',
        operatorQuestion:
          'I already have a ready wallet and want the shortest path to send native value now.',
        useWhen:
          'Use this when the wallet is already ready and you want the flagship zkSync-native pay path first.',
        startCommand: 'zk-agent workflow pay --wallet main --to <address> --amount <amount>',
        publicStartCommand: 'zk-agent pay --wallet main --to <address> --amount <amount>',
        surface: 'workflow',
        categoryIds: ['operate'],
        entryIds: ['flagship-pay']
      },
      {
        id: 'capture-and-track-payments',
        title: 'Capture And Track Payments',
        operatorQuestion:
          'I need a durable payment request layer around the write path so I can capture, follow up, share, or repair payments instead of only executing immediately.',
        useWhen:
          'Use this when the packaged question has already narrowed to a durable Agent Pay request, follow-up, sharing, approval repair, or integration-ready export.',
        startCommand: 'zk-agent payment submit --wallet main --to <address> --amount <amount>',
        publicStartCommand: 'zk-agent submit --wallet main --to <address> --amount <amount>',
        surface: 'payment',
        categoryIds: ['request'],
        entryIds: ['agent-pay-requests']
      },
      {
        id: 'host-current-agent-pay-preview',
        title: 'Host Current Agent Pay Preview',
        operatorQuestion:
          'I need one externally reachable hosted preview of the current Agent Pay bundle so an external dashboard, agent, or backend can read the current exports.',
        useWhen:
          'Use this when local Agent Pay exports are already clear and the next product question is to publish, serve, and validate the current bundle behind one operator-controlled URL.',
        startCommand: 'zk-agent payment publish --public-base-url <https-url>',
        publicStartCommand: 'zk-agent payment publish --public-base-url <https-url>',
        surface: 'payment',
        categoryIds: ['request'],
        entryIds: ['agent-pay-requests']
      },
      {
        id: 'inspect-before-acting',
        title: 'Inspect Before Acting',
        operatorQuestion:
          'I need to inspect assets, defaults, or token metadata before I choose a tokenized action.',
        useWhen:
          'Use this when asset visibility, defaults, or symbol-first token inspection is still the real blocker.',
        startCommand: 'zk-agent assets --wallet main',
        surface: 'discovery',
        categoryIds: ['discover'],
        entryIds: ['discovery-defaults']
      },
      {
        id: 'unstick-a-write',
        title: 'Unstick a Write',
        operatorQuestion:
          'The write path is blocked on fee-token/default state or funding, and I need the shortest recovery route.',
        useWhen:
          'Use this when approval-based pay or a workflow write is blocked and the CLI needs to recover paymaster or funding readiness.',
        startCommand:
          'zk-agent workflow pay --wallet main --to <address> --amount <amount> --paymaster-mode approval-based',
        surface: 'workflow',
        categoryIds: ['pay', 'fund'],
        entryIds: ['paymaster-readiness', 'funding-readiness']
      },
      {
        id: 'recover-remote-approval',
        title: 'Recover Remote Approval',
        operatorQuestion:
          'The browser is remote or local callback is not viable, so approval must move to the hosted relay path.',
        useWhen:
          'Use this when a writable session must be recovered through the single-host hosted relay baseline.',
        startCommand: 'zk-agent relay baseline --relay-url <url>',
        surface: 'relay',
        categoryIds: ['recover'],
        entryIds: ['hosted-approval-recovery']
      }
    ]);
    assert.deepEqual(result.surfaces, [
      {
        surface: 'workflow',
        title: 'Workflow Surface',
        useWhen:
          'Use this when the question is already about execution, approval-based pay, or funding recovery after suite has identified the right slice.',
        command: 'zk-agent workflow --help',
        categoryIds: ['operate', 'pay', 'fund'],
        entryIds: ['flagship-pay', 'paymaster-readiness', 'funding-readiness']
      },
      {
        surface: 'payment',
        title: 'Payment Surface',
        useWhen:
          'Use this when the question is about request capture, workspace summary, queueing, reporting, share-safe handoff, hosted preview, or approval repair around the write path.',
        command: 'zk-agent payment --help',
        categoryIds: ['request'],
        entryIds: ['agent-pay-requests']
      },
      {
        surface: 'discovery',
        title: 'Discovery Surface',
        useWhen:
          'Use this when the question is about assets, defaults, token ownership, or symbol-first inspection after suite has identified the discovery slice.',
        command: 'zk-agent defaults',
        categoryIds: ['discover'],
        entryIds: ['discovery-defaults']
      },
      {
        surface: 'relay',
        title: 'Relay Surface',
        useWhen:
          'Use this when the browser is remote or hosted approval readiness must be checked before wallet recovery can continue.',
        command: 'zk-agent relay --help',
        categoryIds: ['recover'],
        entryIds: ['hosted-approval-recovery']
      }
    ]);
    assert.equal(
      result.summary.nextAction,
      'zk-agent workflow pay --wallet main --to <address> --amount <amount>'
    );
    assert.equal(result.flagship.id, 'flagship-pay');
    assert.equal(result.flagship.category, 'operate');
    assert.equal(result.flagship.surface, 'workflow');
    assert.equal(result.flagship.surfaceCommand, 'zk-agent workflow --help');
    assert.match(result.flagship.useWhen, /Start here when the wallet is already ready/);
    assert.equal(
      result.flagship.primaryCommand,
      'zk-agent workflow pay --wallet main --to <address> --amount <amount>'
    );
    assert.equal(result.flagship.skillPath, 'skills/zk-aa/SKILL.md');
    assert.deepEqual(result.flagship.supportingCommands, [
      'zk-agent next',
      'zk-agent wallet status --name main',
      'zk-agent defaults'
    ]);
    assert.equal(result.slices.length, 5);
    assert.deepEqual(
      result.slices.map((entry) => entry.id),
      [
        'agent-pay-requests',
        'discovery-defaults',
        'paymaster-readiness',
        'funding-readiness',
        'hosted-approval-recovery'
      ]
    );
    assert.equal(
      result.slices[0].primaryCommand,
      'zk-agent payment submit --wallet main --to <address> --amount <amount>'
    );
    assert.equal(result.slices[0].category, 'request');
    assert.equal(result.slices[0].surface, 'payment');
    assert.equal(result.slices[0].surfaceCommand, 'zk-agent payment --help');
    assert.match(result.slices[0].useWhen, /durable local request|follow-up|sharing|export|approval repair/);
    assert.deepEqual(result.slices[0].supportingCommands, [
      'zk-agent payment next --request-id <request-id>',
      'zk-agent payment approval --request-id <request-id>',
      'zk-agent payment workspace',
      'zk-agent payment dashboard',
      'zk-agent payment handoff --request-id <request-id>',
      'zk-agent payment feed',
      'zk-agent payment report'
    ]);
    assert.deepEqual(result.slices[0].proofPath, [
      'zk-agent payment submit --wallet main --to <address> --amount <amount>',
      'zk-agent payment next --request-id <request-id>',
      'zk-agent payment approval --request-id <request-id>',
      'zk-agent payment workspace',
      'zk-agent payment handoff --request-id <request-id>',
      'zk-agent payment feed'
    ]);
    assert.equal(result.slices[0].skillPath, 'skills/zk-agent-pay/SKILL.md');
    assert.equal(result.slices[1].primaryCommand, 'zk-agent assets --wallet main');
    assert.equal(result.slices[1].category, 'discover');
    assert.equal(result.slices[1].surface, 'discovery');
    assert.equal(result.slices[1].surfaceCommand, 'zk-agent defaults');
    assert.match(result.slices[1].useWhen, /before tokenized actions/);
    assert.deepEqual(result.slices[1].supportingCommands, [
      'zk-agent defaults',
      'zk-agent tokens --chain zksync-era-testnet',
      'zk-agent resolve-token --chain zksync-era-testnet --symbol USDC'
    ]);
    assert.equal(
      result.slices[2].primaryCommand,
      'zk-agent workflow pay --wallet main --to <address> --amount <amount> --paymaster-mode approval-based'
    );
    assert.equal(result.slices[2].category, 'pay');
    assert.equal(result.slices[2].surface, 'workflow');
    assert.equal(result.slices[2].surfaceCommand, 'zk-agent workflow --help');
    assert.match(result.slices[2].useWhen, /fee-token\/default recovery/);
    assert.deepEqual(result.slices[2].supportingCommands, [
      'zk-agent defaults',
      'zk-agent tokens --chain zksync-era-testnet --role paymaster-fee-token',
      'zk-agent resolve-token --chain zksync-era-testnet --symbol <symbol> --role paymaster-fee-token'
    ]);
    assert.equal(result.slices[3].primaryCommand, 'zk-agent workflow fund --wallet main');
    assert.equal(result.slices[3].category, 'fund');
    assert.equal(result.slices[3].surface, 'workflow');
    assert.equal(result.slices[3].surfaceCommand, 'zk-agent workflow --help');
    assert.match(result.slices[3].useWhen, /blocked on gas/);
    assert.deepEqual(result.slices[3].supportingCommands, [
      'zk-agent workflow fund --wallet main --amount <amount> --execute',
      'zk-agent fund --wallet main --amount <amount>',
      'zk-agent workflow status --request-id <request-id>'
    ]);
    assert.equal(result.slices[4].primaryCommand, 'zk-agent relay baseline --relay-url <url>');
    assert.equal(result.slices[4].category, 'recover');
    assert.equal(result.slices[4].surface, 'relay');
    assert.equal(result.slices[4].surfaceCommand, 'zk-agent relay --help');
    assert.match(result.slices[4].useWhen, /browser is remote|browser is not colocated|expired writable session/i);
    assert.deepEqual(result.slices[4].supportingCommands, [
      'zk-agent wallet create --relay-url <url> --wait-relay --prompt-code',
      'zk-agent wallet reapprove --name main --relay-url <url> --wait-relay --prompt-code',
      'pnpm smoke:hosted-operated-baseline -- --wallet main --relay-url <url> --reapprove --prompt-code --plan'
    ]);
    assert.deepEqual(result.slices[4].proofPath, [
      'zk-agent relay baseline --relay-url <url>',
      'zk-agent wallet reapprove --name main --relay-url <url> --wait-relay --prompt-code',
      'zk-agent wallet status --name main'
    ]);
    assert.equal(result.slices[4].skillPath, 'skills/zk-relay/SKILL.md');
    assert.deepEqual(result.recommendedCommands, {
      suite: 'zk-agent suite',
      flagship: 'zk-agent workflow pay --wallet main --to <address> --amount <amount>',
      workflowSurface: 'zk-agent workflow --help',
      paymentSurface: 'zk-agent payment --help',
      discoverySurface: 'zk-agent defaults',
      relaySurface: 'zk-agent relay --help',
      payment: 'zk-agent payment submit --wallet main --to <address> --amount <amount>',
      hostedPreview: 'zk-agent payment publish --public-base-url <https-url>',
      publicFlagship: 'zk-agent pay --wallet main --to <address> --amount <amount>',
      publicPayment: 'zk-agent submit --wallet main --to <address> --amount <amount>',
      publicApproval: 'zk-agent approval --request-id <request-id>',
      publicWorkspace: 'zk-agent workspace',
      publicHandoff: 'zk-agent handoff --request-id <request-id>',
      publicFeed: 'zk-agent feed',
      discovery: 'zk-agent assets --wallet main',
      paymaster:
        'zk-agent workflow pay --wallet main --to <address> --amount <amount> --paymaster-mode approval-based',
      funding: 'zk-agent workflow fund --wallet main',
      hostedApproval: 'zk-agent relay baseline --relay-url <url>',
      inspectDefaults: 'zk-agent defaults'
    });
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('suite command preserves wallet and chain context across the packaged contract', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-suite-context-cli-'));

  try {
    const env = createCliEnv(homeDir);
    const result = await runCliJson(['suite', '--wallet', 'ops-wallet', '--chain', 'zksync-era'], env);

    assert.equal(result.ok, true);
    assert.equal(result.summary.catalogView, 'operator-catalog');
    assert.equal(result.summary.walletName, 'ops-wallet');
    assert.equal(result.summary.chain, 'zksync-era');
    assert.equal(result.summary.stage, 'wallet-ready-post-flagship');
    assert.deepEqual(result.summary.entryModes, ['local-first', 'hosted-recovery']);
    assert.equal(result.summary.startHereJourneyId, 'send-value-now');
    assert.deepEqual(result.summary.journeyOrder, [
      'send-value-now',
      'capture-and-track-payments',
      'host-current-agent-pay-preview',
      'inspect-before-acting',
      'unstick-a-write',
      'recover-remote-approval'
    ]);
    assert.deepEqual(result.recommendedJourney, {
      id: 'send-value-now',
      title: 'Send Value Now',
      startCommand: 'zk-agent workflow pay --wallet ops-wallet --to <address> --amount <amount>',
      publicStartCommand: 'zk-agent pay --wallet ops-wallet --to <address> --amount <amount>',
      surface: 'workflow',
      useWhen:
        'Use this when the wallet is already ready and you want the flagship zkSync-native pay path first.',
      proofPath: [
        'zk-agent workflow pay --wallet ops-wallet --to <address> --amount <amount>',
        'zk-agent workflow next --request-id <request-id>',
        'zk-agent workflow status --request-id <request-id>'
      ],
      publicProofPath: [
        'zk-agent pay --wallet ops-wallet --to <address> --amount <amount>',
        'zk-agent workflow next --request-id <request-id>',
        'zk-agent workflow status --request-id <request-id>'
      ]
    });
    assert.deepEqual(result.proofPaths, [
      {
        id: 'flagship-pay',
        title: 'Flagship Pay',
        journeyId: 'send-value-now',
        surface: 'workflow',
        useWhen:
          'Use this when the wallet is already ready and you want the flagship zkSync-native pay path first.',
        startCommand: 'zk-agent workflow pay --wallet ops-wallet --to <address> --amount <amount>',
        publicStartCommand: 'zk-agent pay --wallet ops-wallet --to <address> --amount <amount>',
        proofPath: [
          'zk-agent workflow pay --wallet ops-wallet --to <address> --amount <amount>',
          'zk-agent workflow next --request-id <request-id>',
          'zk-agent workflow status --request-id <request-id>'
        ],
        publicProofPath: [
          'zk-agent pay --wallet ops-wallet --to <address> --amount <amount>',
          'zk-agent workflow next --request-id <request-id>',
          'zk-agent workflow status --request-id <request-id>'
        ]
      },
      {
        id: 'agent-pay-requests',
        title: 'Agent Pay Requests',
        journeyId: 'capture-and-track-payments',
        surface: 'payment',
        useWhen:
          'Use this when the packaged question has already narrowed to a durable Agent Pay request, follow-up, sharing, approval repair, or integration-ready export.',
        startCommand: 'zk-agent payment submit --wallet ops-wallet --to <address> --amount <amount>',
        publicStartCommand: 'zk-agent submit --wallet ops-wallet --to <address> --amount <amount>',
        proofPath: [
          'zk-agent payment submit --wallet ops-wallet --to <address> --amount <amount>',
          'zk-agent payment next --request-id <request-id>',
          'zk-agent payment approval --request-id <request-id>',
          'zk-agent payment workspace',
          'zk-agent payment handoff --request-id <request-id>',
          'zk-agent payment feed'
        ],
        publicProofPath: [
          'zk-agent submit --wallet ops-wallet --to <address> --amount <amount>',
          'zk-agent payment next --request-id <request-id>',
          'zk-agent approval --request-id <request-id>',
          'zk-agent workspace',
          'zk-agent handoff --request-id <request-id>',
          'zk-agent feed'
        ]
      },
      {
        id: 'hosted-agent-pay-preview',
        title: 'Hosted Agent Pay Preview',
        journeyId: 'host-current-agent-pay-preview',
        surface: 'payment',
        useWhen:
          'Use this when local Agent Pay exports are already clear and the next product question is to publish, serve, and validate the current bundle behind one operator-controlled URL.',
        startCommand: 'zk-agent payment publish --public-base-url <https-url>',
        publicStartCommand: 'zk-agent payment publish --public-base-url <https-url>',
        proofPath: [
          'zk-agent payment publish --public-base-url <https-url>',
          'zk-agent payment serve --public-origin <https-url>',
          'zk-agent payment verify-preview --url <https-url>'
        ],
        publicProofPath: [
          'zk-agent payment publish --public-base-url <https-url>',
          'zk-agent payment serve --public-origin <https-url>',
          'zk-agent payment verify-preview --url <https-url>'
        ]
      },
      {
        id: 'hosted-approval-recovery',
        title: 'Hosted Approval Recovery',
        journeyId: 'recover-remote-approval',
        surface: 'relay',
        useWhen:
          'Use this when a writable session must be recovered through the single-host hosted relay baseline.',
        startCommand: 'zk-agent relay baseline --relay-url <url> --wallet ops-wallet',
        proofPath: [
          'zk-agent relay baseline --relay-url <url> --wallet ops-wallet',
          'zk-agent wallet reapprove --name ops-wallet --relay-url <url> --wait-relay --prompt-code',
          'zk-agent wallet status --name ops-wallet'
        ]
      }
    ]);
    assert.deepEqual(result.questions, [
      {
        id: 'send-now',
        title: 'Send Now',
        question: 'I want to send native value now.',
        journeyId: 'send-value-now',
        surface: 'workflow',
        startCommand: 'zk-agent workflow pay --wallet ops-wallet --to <address> --amount <amount>',
        publicStartCommand: 'zk-agent pay --wallet ops-wallet --to <address> --amount <amount>',
        useWhen:
          'Use this when the wallet is already ready and you want the flagship zkSync-native pay path first.'
      },
      {
        id: 'track-payments',
        title: 'Track Payments',
        question: 'I need to capture, track, share, or repair payments.',
        journeyId: 'capture-and-track-payments',
        surface: 'payment',
        startCommand: 'zk-agent payment submit --wallet ops-wallet --to <address> --amount <amount>',
        publicStartCommand: 'zk-agent submit --wallet ops-wallet --to <address> --amount <amount>',
        useWhen:
          'Use this when the packaged question has already narrowed to a durable Agent Pay request, follow-up, sharing, approval repair, or integration-ready export.'
      },
      {
        id: 'host-preview',
        title: 'Host Preview',
        question: 'I need one externally reachable hosted preview of the current Agent Pay bundle.',
        journeyId: 'host-current-agent-pay-preview',
        surface: 'payment',
        startCommand: 'zk-agent payment publish --public-base-url <https-url>',
        publicStartCommand: 'zk-agent payment publish --public-base-url <https-url>',
        useWhen:
          'Use this when local Agent Pay exports are already clear and the next product question is to publish, serve, and validate the current bundle behind one operator-controlled URL.'
      },
      {
        id: 'inspect-before-token-action',
        title: 'Inspect Before Token Action',
        question: 'I need assets, defaults, or token metadata before I act.',
        journeyId: 'inspect-before-acting',
        surface: 'discovery',
        startCommand: 'zk-agent assets --wallet ops-wallet',
        useWhen:
          'Use this when asset visibility, defaults, or symbol-first token inspection is still the real blocker.'
      },
      {
        id: 'unstick-write',
        title: 'Unstick Write',
        question: 'The write path is blocked and I need the shortest recovery route.',
        journeyId: 'unstick-a-write',
        surface: 'workflow',
        startCommand:
          'zk-agent workflow pay --wallet ops-wallet --to <address> --amount <amount> --paymaster-mode approval-based',
        useWhen:
          'Use this when approval-based pay or a workflow write is blocked and the CLI needs to recover paymaster or funding readiness.'
      },
      {
        id: 'recover-remote-approval',
        title: 'Recover Remote Approval',
        question: 'The browser is remote, so approval must move to the relay path.',
        journeyId: 'recover-remote-approval',
        surface: 'relay',
        startCommand: 'zk-agent relay baseline --relay-url <url> --wallet ops-wallet',
        useWhen:
          'Use this when a writable session must be recovered through the single-host hosted relay baseline.'
      }
    ]);
    assert.deepEqual(result.summary.surfaceOrder, ['workflow', 'payment', 'discovery', 'relay']);
    assert.deepEqual(
      result.journeys.map((entry) => entry.id),
      [
        'send-value-now',
        'capture-and-track-payments',
        'host-current-agent-pay-preview',
        'inspect-before-acting',
        'unstick-a-write',
        'recover-remote-approval'
      ]
    );
    assert.deepEqual(
      result.surfaces.map((entry) => entry.surface),
      ['workflow', 'payment', 'discovery', 'relay']
    );
    assert.deepEqual(result.summary.categoryOrder, [
      'operate',
      'request',
      'discover',
      'pay',
      'fund',
      'recover'
    ]);
    assert.equal(
      result.summary.nextAction,
      'zk-agent workflow pay --wallet ops-wallet --to <address> --amount <amount>'
    );
    assert.deepEqual(result.flagship.supportingCommands, [
      'zk-agent next --wallet ops-wallet',
      'zk-agent wallet status --name ops-wallet',
      'zk-agent defaults'
    ]);
    assert.equal(result.flagship.surface, 'workflow');
    assert.equal(result.flagship.surfaceCommand, 'zk-agent workflow --help');
    assert.equal(
      result.slices[0].primaryCommand,
      'zk-agent payment submit --wallet ops-wallet --to <address> --amount <amount>'
    );
    assert.equal(result.slices[0].surface, 'payment');
    assert.equal(result.slices[0].surfaceCommand, 'zk-agent payment --help');
    assert.deepEqual(result.slices[0].supportingCommands, [
      'zk-agent payment next --request-id <request-id>',
      'zk-agent payment approval --request-id <request-id>',
      'zk-agent payment workspace',
      'zk-agent payment dashboard',
      'zk-agent payment handoff --request-id <request-id>',
      'zk-agent payment feed',
      'zk-agent payment report'
    ]);
    assert.deepEqual(result.slices[0].proofPath, [
      'zk-agent payment submit --wallet ops-wallet --to <address> --amount <amount>',
      'zk-agent payment next --request-id <request-id>',
      'zk-agent payment approval --request-id <request-id>',
      'zk-agent payment workspace',
      'zk-agent payment handoff --request-id <request-id>',
      'zk-agent payment feed'
    ]);
    assert.equal(result.slices[1].primaryCommand, 'zk-agent assets --wallet ops-wallet');
    assert.equal(result.slices[1].surface, 'discovery');
    assert.equal(result.slices[1].surfaceCommand, 'zk-agent defaults');
    assert.deepEqual(result.slices[1].supportingCommands, [
      'zk-agent defaults',
      'zk-agent tokens --chain zksync-era',
      'zk-agent resolve-token --chain zksync-era --symbol USDC'
    ]);
    assert.equal(
      result.slices[2].primaryCommand,
      'zk-agent workflow pay --wallet ops-wallet --to <address> --amount <amount> --paymaster-mode approval-based'
    );
    assert.equal(result.slices[2].surface, 'workflow');
    assert.equal(result.slices[2].surfaceCommand, 'zk-agent workflow --help');
    assert.deepEqual(result.slices[2].supportingCommands, [
      'zk-agent defaults',
      'zk-agent tokens --chain zksync-era --role paymaster-fee-token',
      'zk-agent resolve-token --chain zksync-era --symbol <symbol> --role paymaster-fee-token'
    ]);
    assert.equal(result.slices[3].primaryCommand, 'zk-agent workflow fund --wallet ops-wallet');
    assert.equal(result.slices[3].surface, 'workflow');
    assert.equal(result.slices[3].surfaceCommand, 'zk-agent workflow --help');
    assert.equal(
      result.slices[4].primaryCommand,
      'zk-agent relay baseline --relay-url <url> --wallet ops-wallet'
    );
    assert.equal(result.slices[4].surface, 'relay');
    assert.equal(result.slices[4].surfaceCommand, 'zk-agent relay --help');
    assert.deepEqual(result.slices[4].supportingCommands, [
      'zk-agent wallet create --name ops-wallet --relay-url <url> --wait-relay --prompt-code',
      'zk-agent wallet reapprove --name ops-wallet --relay-url <url> --wait-relay --prompt-code',
      'pnpm smoke:hosted-operated-baseline -- --wallet ops-wallet --relay-url <url> --reapprove --prompt-code --plan'
    ]);
    assert.deepEqual(result.slices[4].proofPath, [
      'zk-agent relay baseline --relay-url <url> --wallet ops-wallet',
      'zk-agent wallet reapprove --name ops-wallet --relay-url <url> --wait-relay --prompt-code',
      'zk-agent wallet status --name ops-wallet'
    ]);
    assert.deepEqual(result.recommendedCommands, {
      suite: 'zk-agent suite --wallet ops-wallet --chain zksync-era',
      flagship: 'zk-agent workflow pay --wallet ops-wallet --to <address> --amount <amount>',
      workflowSurface: 'zk-agent workflow --help',
      paymentSurface: 'zk-agent payment --help',
      discoverySurface: 'zk-agent defaults',
      relaySurface: 'zk-agent relay --help',
      payment: 'zk-agent payment submit --wallet ops-wallet --to <address> --amount <amount>',
      hostedPreview: 'zk-agent payment publish --public-base-url <https-url>',
      publicFlagship: 'zk-agent pay --wallet ops-wallet --to <address> --amount <amount>',
      publicPayment: 'zk-agent submit --wallet ops-wallet --to <address> --amount <amount>',
      publicApproval: 'zk-agent approval --request-id <request-id>',
      publicWorkspace: 'zk-agent workspace',
      publicHandoff: 'zk-agent handoff --request-id <request-id>',
      publicFeed: 'zk-agent feed',
      discovery: 'zk-agent assets --wallet ops-wallet',
      paymaster:
        'zk-agent workflow pay --wallet ops-wallet --to <address> --amount <amount> --paymaster-mode approval-based',
      funding: 'zk-agent workflow fund --wallet ops-wallet',
      hostedApproval: 'zk-agent relay baseline --relay-url <url> --wallet ops-wallet',
      inspectDefaults: 'zk-agent defaults'
    });
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('suite help exposes the packaged suite entrypoint', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-suite-help-cli-'));

  try {
    const env = createCliEnv(homeDir);
    const help = await runCliText(['suite', '--help'], env);

    assert.match(help, /Show the flagship and post-flagship zkSync-native packaged suite/);
    assert.match(help, /Use `suite` after wallet readiness when you want one packaged surface/);
    assert.match(help, /Use `pay` when the route is already clear and you want to execute now\./);
    assert.match(help, /Use `payment` when the real need is a durable local request and follow-up/);
    assert.match(help, /surface before or after execution\./);
    assert.match(help, /Stay on `payment` once the packaged question has already narrowed to one request lifecycle or request-centric workspace\./);
    assert.match(help, /What `suite` answers right now:/);
    assert.match(help, /operate: send native value through the flagship workflow path/);
    assert.match(help, /request: capture, follow up, share, export, and repair Agent Pay requests/);
    assert.match(help, /recover: switch to hosted relay approval when the browser is remote/);
    assert.match(help, /Start here by question inside suite:/);
    assert.match(help, /I want to send native value now: send now/);
    assert.match(help, /I need to capture, track, share, or repair payments: track payments/);
    assert.match(
      help,
      /I need one externally reachable hosted preview of the current Agent Pay bundle: host preview/
    );
    assert.match(help, /I need assets\/defaults\/token metadata before acting: inspect before token action/);
    assert.match(help, /The write path is blocked and I need recovery: unstick write/);
    assert.match(help, /The browser is remote and approval must move to relay: recover remote approval/);
    assert.match(help, /Most common product journeys:/);
    assert.match(help, /send value now: go straight to the flagship pay path/);
    assert.match(help, /capture and track payments: follow submit -> payment next -> approval -> workspace -> handoff -> feed/);
    assert.match(help, /host one preview: follow payment publish -> payment serve -> payment verify-preview/);
    assert.match(help, /inspect before acting: open assets\/defaults\/token inspection first/);
    assert.match(help, /unstick a write: recover paymaster\/funding readiness on the workflow path/);
    assert.match(help, /recover remote approval: move approval to the hosted relay path/);
    assert.match(
      help,
      /proof path: zk-agent relay baseline --relay-url <url> -> zk-agent wallet reapprove --name main --relay-url <url> --wait-relay --prompt-code -> zk-agent wallet status --name main/
    );
    assert.match(help, /Agent Pay public shell inside suite:/);
    assert.match(help, /`submit`: capture one payment request/);
    assert.match(help, /`workspace`: review the cross-request operator surface/);
    assert.match(help, /`handoff`: export one stable single-request bundle/);
    assert.match(help, /`feed`: export the stable cross-request batch view/);
    assert.match(help, /shortest tracked route: submit -> payment next -> approval -> workspace -> handoff -> feed/);
    assert.match(help, /Hosted\/platform direction inside suite:/);
    assert.match(
      help,
      /current export proof: zk-agent workspace -> zk-agent handoff --request-id <id> -> zk-agent feed/
    );
    assert.match(
      help,
      /hostable bundle: zk-agent payment publish --public-base-url <https-url>/
    );
    assert.match(
      help,
      /current public hosted proof: zk-agent payment publish --public-base-url <https-url> -> zk-agent payment serve --public-origin <https-url> -> zk-agent payment verify-preview --url <https-url>/
    );
    assert.match(
      help,
      /shortest hosted-preview route: zk-agent payment publish --public-base-url <https-url> -> zk-agent payment serve --public-origin <https-url> -> zk-agent payment verify-preview --url <https-url>/
    );
    assert.match(
      help,
      /next hosted step: keep one served bundle stable behind one externally reachable operator URL before claiming a multi-tenant control plane/
    );
    assert.match(help, /If you only need one default starting point inside suite:/);
    assert.match(help, /send value now/);
    assert.match(help, /Where `suite` hands you off next:/);
    assert.match(help, /workflow: flagship pay, approval-based pay, and funding recovery/);
    assert.match(
      help,
      /payment: request capture, follow-up, sharing, export, approval repair, and hosted preview/
    );
    assert.match(help, /discovery: assets, defaults, and token inspection/);
    assert.match(help, /relay: hosted approval recovery and relay readiness/);
    assert.match(help, /zk-agent suite --include-onboarding/);
    assert.match(help, /Recommended order inside the suite:/);
    assert.match(help, /zk-agent pay --wallet main --to <address> --amount <amount>/);
    assert.match(help, /zk-agent submit --wallet main --to <address> --amount <amount>/);
    assert.match(help, /zk-agent payment next --request-id <id>/);
    assert.match(help, /zk-agent approval --request-id <id>/);
    assert.match(help, /zk-agent workspace/);
    assert.match(help, /zk-agent payment dashboard/);
    assert.match(help, /zk-agent handoff --request-id <id>/);
    assert.match(help, /zk-agent feed/);
    assert.match(help, /zk-agent payment publish --public-base-url <https-url>/);
    assert.match(help, /zk-agent payment serve --public-origin <https-url>/);
    assert.match(help, /zk-agent payment verify-preview --url <https-url>/);
    assert.match(help, /zk-agent assets --wallet main/);
    assert.match(
      help,
      /zk-agent pay --wallet main --to <address> --amount <amount> --paymaster-mode approval-based/
    );
    assert.match(help, /zk-agent workflow fund --wallet main/);
    assert.match(help, /zk-agent relay baseline --relay-url <url>/);
    assert.match(help, /Pass `--wallet` or `--chain` to retarget the entire suite contract\./);
    assert.match(help, /Pass `--include-onboarding` when you want setup, doctor, and wallet bootstrap/);
    assert.match(help, /summary\.catalogView/);
    assert.match(help, /platformLayer/);
    assert.match(help, /summary\.entryModes/);
    assert.match(help, /summary\.startHereJourneyId/);
    assert.match(help, /summary\.journeyOrder/);
    assert.match(help, /summary\.surfaceOrder/);
    assert.match(help, /recommendedJourney/);
    assert.match(help, /proofPaths\[\]/);
    assert.match(help, /questions\[\]/);
    assert.match(help, /journeys\[\]/);
    assert.match(help, /surfaces\[\]/);
    assert.match(help, /summary\.categoryOrder/);
    assert.match(help, /preflight/);
    assert.match(help, /recommendedOrder/);
    assert.match(help, /surfaceCommand/);
    assert.match(help, /proofPath/);
    assert.match(help, /recommendedCommands\.workflowSurface\|paymentSurface\|discoverySurface\|relaySurface/);
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('suite can include the first-run preflight without changing the packaged surface ids', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-suite-onboarding-cli-'));

  try {
    const env = createCliEnv(homeDir);
    const result = await runCliJson(
      ['suite', '--wallet', 'ops-wallet', '--chain', 'zksync-era', '--include-onboarding'],
      env
    );

    assert.equal(result.ok, true);
    assert.equal(result.summary.suiteId, 'zk-agent-operator-suite');
    assert.equal(result.summary.catalogView, 'operator-catalog');
    assert.equal(result.summary.walletName, 'ops-wallet');
    assert.equal(result.summary.chain, 'zksync-era');
    assert.equal(
      result.recommendedCommands.suite,
      'zk-agent suite --wallet ops-wallet --chain zksync-era --include-onboarding'
    );
    assert.deepEqual(result.preflight, {
      id: 'first-run-preflight',
      title: 'First-Run Preflight',
      goal:
        'Start from a fresh install, write local defaults, and bootstrap a writable wallet session before using the packaged surface.',
      useWhen:
        'Use this when the machine is new, the wallet is not ready yet, or you want the full product map before choosing local-first versus remote-browser approval.',
      diagnosticCommand: 'zk-agent doctor --wallet ops-wallet',
      localPath: [
        'zk-agent setup',
        'zk-agent next --wallet ops-wallet',
        'zk-agent wallet create --name ops-wallet --await-local',
        'zk-agent next --wallet ops-wallet'
      ],
      remoteBrowserPath: [
        'zk-agent setup',
        'zk-agent next --wallet ops-wallet',
        'zk-agent relay baseline --relay-url <url> --wallet ops-wallet',
        'zk-agent wallet create --name ops-wallet --relay-url <url> --wait-relay --prompt-code',
        'zk-agent next --wallet ops-wallet'
      ],
      afterWalletReady: 'zk-agent suite --wallet ops-wallet --chain zksync-era'
    });
    assert.equal(result.flagship.primaryCommand, 'zk-agent workflow pay --wallet ops-wallet --to <address> --amount <amount>');
    assert.equal(
      result.slices[4].primaryCommand,
      'zk-agent relay baseline --relay-url <url> --wallet ops-wallet'
    );
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('suite text output explains when to use each packaged slice', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-suite-text-cli-'));

  try {
    const env = {
      ...createCliEnv(homeDir),
      ZK_AGENT_OUTPUT: 'text'
    };
    const output = await runCliText(['suite'], env);

    assert.match(output, /stage: wallet-ready-post-flagship/);
    assert.match(output, /use when: Use suite after wallet readiness/);
    assert.match(output, /platform stage: local-first-product-shell/);
    assert.match(
      output,
      /platform claim: flagship pay, Agent Pay request routing, hosted Agent Pay preview, and hosted approval recovery already read like one product shell/
    );
    assert.match(
      output,
      /platform flagship surface: zk-agent pay --wallet main --to <address> --amount <amount>/
    );
    assert.match(
      output,
      /platform agent pay surface: zk-agent submit --wallet main --to <address> --amount <amount> -> zk-agent approval --request-id <request-id> -> zk-agent workspace -> zk-agent handoff --request-id <request-id> -> zk-agent feed/
    );
    assert.match(
      output,
      /platform agent pay export surface: zk-agent workspace -> zk-agent handoff --request-id <request-id> -> zk-agent feed/
    );
    assert.match(
      output,
      /platform hosted preview surface: zk-agent payment publish --public-base-url <https-url> -> zk-agent payment serve --public-origin <https-url> -> zk-agent payment verify-preview --url <https-url>/
    );
    assert.match(output, /platform hosted recovery surface: zk-agent relay baseline --relay-url <url>/);
    assert.match(
      output,
      /platform proof surfaces: flagship-pay -> agent-pay-requests -> hosted-agent-pay-preview -> hosted-approval-recovery/
    );
    assert.match(
      output,
      /platform hosted direction: current public proof is to publish, serve, and validate the stable workspace\/feed\/handoff bundle behind one operator-controlled hosted endpoint instead of claiming a multi-tenant control plane/
    );
    assert.match(
      output,
      /platform next maturity: prove the hosted Agent Pay bundle repeatedly behind one externally reachable operator URL/
    );
    assert.match(
      output,
      /platform boundary: local-first by default today; Agent Pay is not yet a hosted multi-tenant control plane/
    );
    assert.match(
      output,
      /journey order: send-value-now -> capture-and-track-payments -> host-current-agent-pay-preview -> inspect-before-acting -> unstick-a-write -> recover-remote-approval/
    );
    assert.match(
      output,
      /recommended order: flagship-pay -> agent-pay-requests -> discovery-defaults -> paymaster-readiness -> funding-readiness -> hosted-approval-recovery/
    );
    assert.match(output, /catalog: operator-catalog/);
    assert.match(output, /entry modes: local-first -> hosted-recovery/);
    assert.match(
      output,
      /proof path ids: flagship-pay -> agent-pay-requests -> hosted-agent-pay-preview -> hosted-approval-recovery/
    );
    assert.match(
      output,
      /question ids: send-now -> track-payments -> host-preview -> inspect-before-token-action -> unstick-write -> recover-remote-approval/
    );
    assert.match(
      output,
      /proof flagship-pay: zk-agent pay --wallet main --to <address> --amount <amount> -> zk-agent workflow next --request-id <request-id> -> zk-agent workflow status --request-id <request-id>/
    );
    assert.match(output, /question send-now: I want to send native value now\./);
    assert.match(output, /question send-now journey: send-value-now/);
    assert.match(output, /question send-now surface: workflow/);
    assert.match(
      output,
      /question send-now start: zk-agent pay --wallet main --to <address> --amount <amount>/
    );
    assert.match(output, /question track-payments journey: capture-and-track-payments/);
    assert.match(output, /question host-preview journey: host-current-agent-pay-preview/);
    assert.match(output, /question host-preview surface: payment/);
    assert.match(
      output,
      /question host-preview start: zk-agent payment publish --public-base-url <https-url>/
    );
    assert.match(output, /question inspect-before-token-action surface: discovery/);
    assert.match(output, /question unstick-write surface: workflow/);
    assert.match(output, /question recover-remote-approval surface: relay/);
    assert.match(output, /proof flagship-pay journey: send-value-now/);
    assert.match(output, /proof flagship-pay surface: workflow/);
    assert.match(
      output,
      /proof agent-pay-requests: zk-agent submit --wallet main --to <address> --amount <amount> -> zk-agent payment next --request-id <request-id> -> zk-agent approval --request-id <request-id> -> zk-agent workspace -> zk-agent handoff --request-id <request-id> -> zk-agent feed/
    );
    assert.match(output, /proof agent-pay-requests journey: capture-and-track-payments/);
    assert.match(output, /proof agent-pay-requests surface: payment/);
    assert.match(
      output,
      /proof hosted-agent-pay-preview: zk-agent payment publish --public-base-url <https-url> -> zk-agent payment serve --public-origin <https-url> -> zk-agent payment verify-preview --url <https-url>/
    );
    assert.match(output, /proof hosted-agent-pay-preview journey: host-current-agent-pay-preview/);
    assert.match(output, /proof hosted-agent-pay-preview surface: payment/);
    assert.match(
      output,
      /proof hosted-approval-recovery: zk-agent relay baseline --relay-url <url> -> zk-agent wallet reapprove --name main --relay-url <url> --wait-relay --prompt-code -> zk-agent wallet status --name main/
    );
    assert.match(output, /proof hosted-approval-recovery journey: recover-remote-approval/);
    assert.match(output, /proof hosted-approval-recovery surface: relay/);
    assert.match(output, /surface order: workflow -> payment -> discovery -> relay/);
    assert.match(output, /category order: operate -> request -> discover -> pay -> fund -> recover/);
    assert.match(output, /journey send-value-now: zk-agent pay --wallet main --to <address> --amount <amount>/);
    assert.match(output, /journey capture-and-track-payments: zk-agent submit --wallet main --to <address> --amount <amount>/);
    assert.match(
      output,
      /journey host-current-agent-pay-preview: zk-agent payment publish --public-base-url <https-url>/
    );
    assert.match(output, /journey inspect-before-acting: zk-agent assets --wallet main/);
    assert.match(
      output,
      /journey unstick-a-write: zk-agent workflow pay --wallet main --to <address> --amount <amount> --paymaster-mode approval-based/
    );
    assert.match(output, /journey recover-remote-approval: zk-agent relay baseline --relay-url <url>/);
    assert.match(output, /workflow surface: zk-agent workflow --help/);
    assert.match(output, /workflow surface categories: operate -> pay -> fund/);
    assert.match(output, /workflow surface entries: flagship-pay -> paymaster-readiness -> funding-readiness/);
    assert.match(output, /payment surface: zk-agent payment --help/);
    assert.match(output, /payment surface categories: request/);
    assert.match(output, /payment surface entries: agent-pay-requests/);
    assert.match(output, /discovery surface: zk-agent defaults/);
    assert.match(output, /relay surface: zk-agent relay --help/);
    assert.match(output, /flagship pay category: operate/);
    assert.match(output, /flagship pay surface: workflow/);
    assert.match(output, /flagship pay surface command: zk-agent workflow --help/);
    assert.match(output, /flagship pay when: Start here when the wallet is already ready/);
    assert.match(output, /agent pay requests category: request/);
    assert.match(output, /agent pay requests surface: payment/);
    assert.match(output, /agent pay requests surface command: zk-agent payment --help/);
    assert.match(output, /agent pay requests when: Use this when the packaged question has already narrowed to a durable local request, follow-up, sharing, export, or approval repair flow around the same wallet write path\./);
    assert.match(
      output,
      /agent pay requests: zk-agent submit --wallet main --to <address> --amount <amount> -> zk-agent payment next --request-id <request-id> -> zk-agent approval --request-id <request-id> -> zk-agent workspace -> zk-agent payment dashboard -> zk-agent handoff --request-id <request-id> -> zk-agent feed -> zk-agent payment report/
    );
    assert.match(
      output,
      /agent pay requests proof path: zk-agent submit --wallet main --to <address> --amount <amount> -> zk-agent payment next --request-id <request-id> -> zk-agent approval --request-id <request-id> -> zk-agent workspace -> zk-agent handoff --request-id <request-id> -> zk-agent feed/
    );
    assert.match(output, /discovery \/ defaults category: discover/);
    assert.match(output, /discovery \/ defaults surface: discovery/);
    assert.match(output, /discovery \/ defaults surface command: zk-agent defaults/);
    assert.match(output, /discovery \/ defaults when: Use this before tokenized actions/);
    assert.match(output, /paymaster readiness category: pay/);
    assert.match(output, /paymaster readiness surface: workflow/);
    assert.match(output, /paymaster readiness surface command: zk-agent workflow --help/);
    assert.match(output, /paymaster readiness when: Use this when approval-based pay/);
    assert.match(output, /funding readiness category: fund/);
    assert.match(output, /funding readiness surface: workflow/);
    assert.match(output, /funding readiness surface command: zk-agent workflow --help/);
    assert.match(output, /funding readiness when: Use this when the workflow path is blocked on gas/);
    assert.match(output, /hosted approval recovery category: recover/);
    assert.match(output, /hosted approval recovery surface: relay/);
    assert.match(output, /hosted approval recovery surface command: zk-agent relay --help/);
    assert.match(output, /hosted approval recovery when: Use this when local callback is not viable/);
    assert.match(
      output,
      /hosted approval recovery proof path: zk-agent relay baseline --relay-url <url> -> zk-agent wallet reapprove --name main --relay-url <url> --wait-relay --prompt-code -> zk-agent wallet status --name main/
    );
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});
