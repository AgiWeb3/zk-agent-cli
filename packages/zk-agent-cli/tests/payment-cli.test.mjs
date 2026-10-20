import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import test from 'node:test';
import assert from 'node:assert/strict';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distEntry = path.join(packageRoot, 'dist', 'index.js');
const agentCoreStorageModuleUrl = pathToFileURL(
  path.resolve(packageRoot, '../agent-core/src/storage.ts')
).href;
const agentPayStorageModuleUrl = pathToFileURL(
  path.resolve(packageRoot, '../agent-pay/src/storage.ts')
).href;
const CLI_TIMEOUT_MS = 15_000;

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

  const stdout = readStdout();
  const stderr = readStderr().trim();
  assert.equal(exitCode, 0, stderr || stdout || `CLI exited with code ${exitCode}`);
  return stdout;
}

async function waitForJsonOutput(stream, timeoutMs = CLI_TIMEOUT_MS) {
  return await new Promise((resolve, reject) => {
    let output = '';
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`Timed out waiting for payment JSON output after ${timeoutMs}ms`));
    }, timeoutMs);

    const onData = (chunk) => {
      output += chunk.toString('utf8');
      try {
        const parsed = JSON.parse(output);
        cleanup();
        resolve(parsed);
      } catch {}
    };

    const onError = (error) => {
      cleanup();
      reject(error);
    };

    const onEnd = () => {
      cleanup();
      reject(new Error(`Payment process ended before emitting valid JSON: ${output}`));
    };

    const cleanup = () => {
      clearTimeout(timer);
      stream.off('data', onData);
      stream.off('error', onError);
      stream.off('end', onEnd);
    };

    stream.on('data', onData);
    stream.once('error', onError);
    stream.once('end', onEnd);
  });
}

async function waitForExit(child, timeoutMs = CLI_TIMEOUT_MS) {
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

async function stopChild(child, timeoutMs = 5000) {
  if (!child || child.exitCode !== null || child.killed) {
    return;
  }

  child.kill('SIGTERM');
  try {
    await waitForExit(child, timeoutMs);
  } catch {
    child.kill('SIGKILL');
    await waitForExit(child, timeoutMs).catch(() => {});
  }
}

test('payment help exposes the compact proof path and integration routing', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-payment-help-'));

  try {
    const env = createCliEnv(homeDir);
    const help = await runCliText(['payment', '--help'], env);

    assert.match(help, /Agent Pay public shell:/);
    assert.match(help, /`submit`: capture one request through the compact local-first ingress surface/);
    assert.match(help, /`workspace`: review the cross-request operator view/);
    assert.match(help, /`handoff`: export one stable single-request integration bundle/);
    assert.match(help, /`feed`: export the stable cross-request batch view/);
    assert.match(help, /`publish`: materialize the same stable workspace\/feed\/handoff bundle as a hostable static export/);
    assert.match(help, /`serve`: host that same bundle from one operator-controlled endpoint/);
    assert.match(help, /`verify-preview`: validate that one hosted preview URL still matches the current public export contract/);
    assert.match(help, /If you only remember one route: submit -> payment next -> approval -> workspace -> handoff -> feed/);
    assert.match(help, /Current public hosted proof: publish -> serve the same workspace\/feed\/handoff bundle behind one operator-controlled URL\./);
    assert.match(help, /Payment request surface:/);
    assert.match(help, /Use this layer when execution is not the whole story and you need request capture, follow-up, sharing, reporting, or approval repair around the write path/);
    assert.match(help, /Use `pay` when the wallet is ready and the goal is "send value now"/);
    assert.match(help, /Use `payment` when you need a durable local request and follow-up surface before or after execution/);
    assert.match(help, /Use `suite` when wallet readiness is already clear but the question is still broader than one request surface/);
    assert.match(help, /`pay` is the public shortcut; `workflow pay` remains the scoped workflow form/);
    assert.match(help, /`payment` does not replace the write path; it surrounds `pay`, `workflow pay`, and `send-token` with request state, exports, and repair guidance/);
    assert.match(help, /Fastest proof path:/);
    assert.match(help, /zk-agent submit --wallet main --to <address> --amount <amount>/);
    assert.match(help, /zk-agent payment next --request-id <id>/);
    assert.match(help, /zk-agent approval --request-id <id>/);
    assert.match(help, /zk-agent workspace/);
    assert.match(help, /zk-agent handoff --request-id <id>/);
    assert.match(help, /Public start here:/);
    assert.match(help, /zk-agent feed/);
    assert.match(help, /zk-agent payment publish --public-base-url <https-url>/);
    assert.match(help, /zk-agent payment serve --public-origin <https-url>/);
    assert.match(help, /zk-agent payment verify-preview --url <https-url>/);
    assert.match(help, /Operator views when the request layer gets broader:/);
    assert.match(help, /zk-agent payment dashboard/);
    assert.match(help, /zk-agent payment queue/);
    assert.match(help, /zk-agent payment report/);
    assert.match(help, /zk-agent payment sync-approval --request-id <id>/);
    assert.match(help, /zk-agent payment inspect --request-id <id>/);
    assert.match(help, /zk-agent payment parties --request-id <id>/);
    assert.match(help, /This proves compact ingress -> wallet-aware follow-up -> approval readiness -> cross-request workspace -> integration-ready export/);
    assert.match(help, /`payment verify-preview` validates that one hosted URL still exposes the same health\/index\/manifest\/workspace\/feed\/handoff contract\./);
    assert.match(help, /Together, publish -> serve -> verify-preview is the current public Agent Pay proof on the hosted-preview boundary\./);
    assert.match(help, /Choose by question:/);
    assert.match(help, /`submit`: I need to capture one payment request now\./);
    assert.match(help, /`next` \/ `approval`: what is blocking this one request right now\?/);
    assert.match(help, /`workspace`: what is the current cross-request operator workspace\?/);
    assert.match(help, /`dashboard`: what is the current dashboard summary across requests\?/);
    assert.match(help, /`handoff`: what is the stable single-request integration bundle\?/);
    assert.match(help, /`feed`: what is the stable cross-request integration feed\?/);
    assert.match(help, /`publish`: what is the hostable static export bundle for the current Agent Pay surface\?/);
    assert.match(help, /`serve`: what is the operator-controlled hosted preview for the current Agent Pay surface\?/);
    assert.match(help, /`verify-preview`: does this hosted preview URL still match the current public contract\?/);
    assert.match(help, /`suite`: I still need the packaged catalog across requests, discovery, funding, paymaster, and remote recovery\./);
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('payment workspace help exposes the workbench route', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-payment-workspace-help-'));

  try {
    const env = createCliEnv(homeDir);
    const help = await runCliText(['payment', 'workspace', '--help'], env);

    assert.match(help, /Product workspace surface:/);
    assert.match(
      help,
      /Use this when you need one cross-request Agent Pay workspace instead of stitching dashboard, queue, report, and feed together manually\./
    );
    assert.match(help, /Public shortcut: zk-agent workspace\./);
    assert.match(help, /Shortest route into workspace: submit -> payment next -> approval -> workspace\./);
    assert.match(
      help,
      /Today this same workspace -> handoff -> feed chain already gives one operator-controlled external export path\./
    );
    assert.match(
      help,
      /`zk-agent payment publish` now materializes that same workspace\/feed\/handoff bundle as a hostable static export\./
    );
    assert.match(
      help,
      /`zk-agent payment serve` now turns that same bundle into the current operator-controlled hosted preview\./
    );
    assert.match(
      help,
      /The next hosted step is to keep that served bundle stable behind one externally reachable operator URL without claiming a multi-tenant control plane yet\./
    );
    assert.match(
      help,
      /Stay on `dashboard`, `queue`, `report`, or `feed` only when the workspace question has already narrowed to one slice\./
    );
    assert.match(
      help,
      /Stay on `payment next`, `payment approval`, or `payment handoff` when the question is still one request lifecycle\./
    );
    assert.match(help, /zk-agent payment workspace/);
    assert.match(help, /zk-agent payment submit --wallet main --to <address> --amount <amount>/);
    assert.match(help, /zk-agent payment next --request-id <id>/);
    assert.match(help, /zk-agent payment approval --request-id <id>/);
    assert.match(help, /zk-agent payment handoff --request-id <id>/);
    assert.match(help, /zk-agent payment feed/);
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('payment publish help exposes the hostable static export route', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-payment-publish-help-'));

  try {
    const env = createCliEnv(homeDir);
    const help = await runCliText(['payment', 'publish', '--help'], env);

    assert.match(help, /Hosted static export surface:/);
    assert.match(
      help,
      /Use this when the current Agent Pay question is no longer just local inspection and you need one hostable static bundle\./
    );
    assert.match(
      help,
      /This command writes `index\.html`, `manifest\.json`, `workspace\.json`, `feed\.json`, and one `handoffs\/<request-id>\.json` file per matching request\./
    );
    assert.match(help, /This is the static half of the current public Agent Pay proof\./);
    assert.match(help, /It does not start a service or claim a hosted multi-tenant control plane\./);
    assert.match(
      help,
      /Pass `--public-base-url` when you already know where the bundle will be hosted and you want absolute artifact URLs in the manifest\./
    );
    assert.match(help, /zk-agent payment publish/);
    assert.match(help, /zk-agent payment publish --wallet main --public-base-url <https-url>/);
    assert.match(help, /zk-agent payment verify-preview --url <https-url>/);
    assert.match(help, /zk-agent payment workspace/);
    assert.match(help, /zk-agent payment handoff --request-id <id>/);
    assert.match(help, /zk-agent payment feed/);
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('payment serve help exposes the hosted preview route', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-payment-serve-help-'));

  try {
    const env = createCliEnv(homeDir);
    const help = await runCliText(['payment', 'serve', '--help'], env);

    assert.match(help, /Hosted preview surface:/);
    assert.match(
      help,
      /Use this when the static Agent Pay bundle is no longer enough on disk and you need one operator-controlled hosted endpoint\./
    );
    assert.match(
      help,
      /This command regenerates the same `index\.html`, `manifest\.json`, `workspace\.json`, `feed\.json`, and `handoffs\/<request-id>\.json` bundle before serving it\./
    );
    assert.match(help, /This is the hosted half of the current public Agent Pay proof\./);
    assert.match(
      help,
      /Pass `--public-origin` when the bind origin is not the externally reachable URL\./
    );
    assert.match(help, /zk-agent payment serve/);
    assert.match(help, /zk-agent payment serve --public-origin <https-url>/);
    assert.match(help, /zk-agent payment verify-preview --url <https-url>/);
    assert.match(help, /zk-agent payment publish --public-base-url <https-url>/);
    assert.match(help, /zk-agent workspace/);
    assert.match(help, /zk-agent feed/);
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('payment verify-preview help exposes the hosted preview validation route', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-payment-verify-preview-help-'));

  try {
    const env = createCliEnv(homeDir);
    const help = await runCliText(['payment', 'verify-preview', '--help'], env);

    assert.match(help, /Hosted preview validation surface:/);
    assert.match(
      help,
      /Use this when you already have one served Agent Pay preview URL and need to confirm it still matches the current public export contract\./
    );
    assert.match(help, /This is the operator validation follow-up after `zk-agent payment serve`\./);
    assert.match(
      help,
      /It checks `\/health`, `\/`, `manifest\.json`, `workspace\.json`, `feed\.json`, and one published handoff entry\./
    );
    assert.match(
      help,
      /Pass `--allow-local-url` only for local development; the real hosted-preview proof should validate an externally reachable URL\./
    );
    assert.match(help, /zk-agent payment verify-preview --url <https-url>/);
    assert.match(help, /zk-agent payment serve --public-origin <https-url>/);
    assert.match(help, /zk-agent payment publish --public-base-url <https-url>/);
    assert.match(help, /zk-agent workspace/);
    assert.match(help, /zk-agent feed/);
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('top-level workspace help exposes the public shortcut', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-workspace-help-'));

  try {
    const env = createCliEnv(homeDir);
    const help = await runCliText(['workspace', '--help'], env);

    assert.match(help, /Public workspace shortcut:/);
    assert.match(
      help,
      /Use this when you already know the current question is the cross-request Agent Pay workbench\./
    );
    assert.match(help, /This is the top-level shortcut for `zk-agent payment workspace`\./);
    assert.match(
      help,
      /Today this same workspace -> handoff -> feed chain already gives one operator-controlled external export path\./
    );
    assert.match(
      help,
      /`zk-agent payment publish` now materializes that same workspace\/feed\/handoff bundle as a hostable static export\./
    );
    assert.match(
      help,
      /`zk-agent payment serve` now turns that same bundle into the current operator-controlled hosted preview\./
    );
    assert.match(
      help,
      /The next hosted step is to keep that served bundle stable behind one externally reachable operator URL without claiming a multi-tenant control plane yet\./
    );
    assert.match(help, /Stay on `suite` when the question is broader than the Agent Pay workbench\./);
    assert.match(
      help,
      /Stay on `payment next`, `approval`, or `handoff` when the question is still one request lifecycle\./
    );
    assert.match(help, /zk-agent workspace/);
    assert.match(help, /zk-agent submit --wallet main --to <address> --amount <amount>/);
    assert.match(help, /zk-agent payment next --request-id <id>/);
    assert.match(help, /zk-agent approval --request-id <request-id>/);
    assert.match(help, /zk-agent handoff --request-id <request-id>/);
    assert.match(help, /zk-agent feed/);
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('top-level handoff help exposes the public shortcut', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-handoff-help-'));

  try {
    const env = createCliEnv(homeDir);
    const help = await runCliText(['handoff', '--help'], env);

    assert.match(help, /Public handoff shortcut:/);
    assert.match(
      help,
      /Use this when the current question is already the stable single-request Agent Pay export\./
    );
    assert.match(help, /This is the top-level shortcut for `zk-agent payment handoff`\./);
    assert.match(
      help,
      /This is already the single-request export proof for the current operator-controlled hosted direction\./
    );
    assert.match(
      help,
      /`zk-agent payment publish` now snapshots this handoff alongside workspace\/feed as a hostable static export bundle\./
    );
    assert.match(
      help,
      /`zk-agent payment serve` now turns that same bundle into the current operator-controlled hosted preview\./
    );
    assert.match(
      help,
      /The next hosted step is to keep that served bundle stable behind one externally reachable operator URL before claiming a control plane\./
    );
    assert.match(
      help,
      /Stay on `workspace` when you still need the broader cross-request Agent Pay workbench\./
    );
    assert.match(
      help,
      /Stay on `feed` when the current question has already widened to the cross-request batch export\./
    );
    assert.match(help, /zk-agent handoff --request-id <request-id>/);
    assert.match(help, /zk-agent workspace/);
    assert.match(help, /zk-agent feed/);
    assert.match(help, /zk-agent payment inspect --request-id <id>/);
    assert.match(help, /zk-agent payment parties --request-id <id>/);
    assert.match(help, /zk-agent payment share --request-id <id>/);
    assert.match(help, /zk-agent payment settlement --request-id <id>/);
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('top-level submit help exposes the public shortcut', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-submit-help-'));

  try {
    const env = createCliEnv(homeDir);
    const help = await runCliText(['submit', '--help'], env);

    assert.match(help, /Public submit shortcut:/);
    assert.match(
      help,
      /Use this when execution is no longer the whole story and you want the shortest Agent Pay ingress path\./
    );
    assert.match(help, /This is the top-level shortcut for `zk-agent payment submit`\./);
    assert.match(help, /Stay on `pay` when the question is simply "send value now"\./);
    assert.match(
      help,
      /Stay on `workspace` when the current question is already the cross-request Agent Pay workbench\./
    );
    assert.match(help, /zk-agent submit --wallet main --to <address> --amount <amount>/);
    assert.match(help, /zk-agent payment next --request-id <id>/);
    assert.match(help, /zk-agent approval --request-id <id>/);
    assert.match(help, /zk-agent workspace/);
    assert.match(help, /zk-agent handoff --request-id <request-id>/);
    assert.match(help, /zk-agent feed/);
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('top-level approval help exposes the public shortcut', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-approval-help-'));

  try {
    const env = createCliEnv(homeDir);
    const help = await runCliText(['approval', '--help'], env);

    assert.match(help, /Public approval shortcut:/);
    assert.match(
      help,
      /Use this when the current question is approval readiness for one stored Agent Pay request\./
    );
    assert.match(help, /This is the top-level shortcut for `zk-agent payment approval`\./);
    assert.match(help, /Stay on `workspace` when the question has widened to the cross-request workbench\./);
    assert.match(help, /Stay on `handoff` when you already need the stable single-request export bundle\./);
    assert.match(help, /zk-agent approval --request-id <request-id>/);
    assert.match(help, /zk-agent payment next --request-id <id>/);
    assert.match(help, /zk-agent workspace/);
    assert.match(help, /zk-agent handoff --request-id <id>/);
    assert.match(help, /zk-agent payment sync-approval --request-id <id>/);
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('top-level feed help exposes the public shortcut', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-feed-help-'));

  try {
    const env = createCliEnv(homeDir);
    const help = await runCliText(['feed', '--help'], env);

    assert.match(help, /Public feed shortcut:/);
    assert.match(
      help,
      /Use this when the current question is already the integration-ready cross-request Agent Pay export\./
    );
    assert.match(help, /This is the top-level shortcut for `zk-agent payment feed`\./);
    assert.match(
      help,
      /This already works as the current operator-controlled external export proof on the same runtime or host\./
    );
    assert.match(
      help,
      /`zk-agent payment publish` now snapshots the same feed\/handoff bundle as a hostable static export\./
    );
    assert.match(
      help,
      /`zk-agent payment serve` now turns that same bundle into the current operator-controlled hosted preview\./
    );
    assert.match(
      help,
      /The next hosted step is to keep that served bundle stable behind one externally reachable operator URL before claiming a control plane\./
    );
    assert.match(
      help,
      /Stay on `workspace` when you still need the broader cross-request Agent Pay workbench\./
    );
    assert.match(
      help,
      /Stay on `handoff` when the current question is still one single-request export\./
    );
    assert.match(help, /zk-agent feed/);
    assert.match(help, /zk-agent workspace/);
    assert.match(help, /zk-agent handoff --request-id <request-id>/);
    assert.match(help, /zk-agent payment dashboard/);
    assert.match(help, /zk-agent payment queue/);
    assert.match(help, /zk-agent payment report/);
    assert.match(help, /zk-agent submit --wallet main --to <address> --amount <amount>/);
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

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

async function loadAgentPayStorage(homeDir) {
  const storage = await import(
    `${agentPayStorageModuleUrl}?home=${encodeURIComponent(homeDir)}&ts=${Date.now()}`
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

async function saveWallet(homeDir, walletName = 'main', options = {}) {
  const storage = await loadAgentCoreStorage(homeDir);
  await storage.saveWalletSession({
    walletName,
    walletAddress: '0x1111111111111111111111111111111111111111',
    ownerAddress: '0x2222222222222222222222222222222222222222',
    smartAccountProfileId: 'sed-lite',
    chain: 'zksync-sepolia',
    chainId: 300,
    provider: 'zksync-sso',
    accountKind: 'smart-account',
    paymasterMode: 'approval-based',
    createdAt: '2026-09-06T00:00:00.000Z',
    ...(options.signer
      ? {
          localExecutionAuthority: {
            privateKey: '0x' + '11'.repeat(32),
            signerAddress: '0x1234567890123456789012345678901234567890',
            signerType: 'local',
            attachedAt: '2026-09-06T00:00:00.000Z'
          }
        }
      : {}),
    ...(options.approved
      ? {
          sessionPayload: {
            version: 1,
            provider: 'zksync-sso',
            chain: 'zksync-sepolia',
            chainId: 300,
            walletAddress: '0x1111111111111111111111111111111111111111',
            sessionExpiresAt: options.expiresAt || '2026-12-31T00:00:00.000Z',
            sessionPrivateKey: options.signer ? '0x' + '11'.repeat(32) : undefined
          }
        }
      : {})
  });
}

test('payment serve hosts the current Agent Pay static bundle', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-payment-serve-'));
  let child;

  try {
    await saveWallet(homeDir);
    const env = createCliEnv(homeDir);
    const created = await runCliJson(
      [
        'payment',
        'create',
        '--wallet',
        'main',
        '--to',
        '0x3333333333333333333333333333333333333333',
        '--amount',
        '0.015',
        '--description',
        'Serve test payout'
      ],
      env
    );
    const requestId = created.paymentRequest.requestId;

    child = spawn(
      process.execPath,
      [distEntry, '--json', 'payment', 'serve', '--wallet', 'main', '--port', '0'],
      {
        cwd: packageRoot,
        env,
        stdio: ['ignore', 'pipe', 'pipe']
      }
    );

    const stderrChunks = [];
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => {
      stderrChunks.push(chunk);
    });

    const result = await waitForJsonOutput(child.stdout);

    assert.equal(result.ok, true);
    assert.equal(result.status, 'payment-serving');
    assert.match(result.origin, /^http:\/\/127\.0\.0\.1:\d+$/);
    assert.equal(result.publicOrigin, result.origin);
    assert.equal(result.publicOriginSource, 'bind-origin-default');
    assert.equal(result.publicOriginLooksLocal, true);
    assert.equal(result.hostedPreviewSummary.stage, 'hosted-preview-proof');
    assert.equal(
      result.hostedPreviewSummary.currentSurface,
      'operator-controlled-hosted-preview'
    );
    assert.equal(result.hostedPreviewSummary.publicUrl, result.origin);
    assert.equal(result.hostedPreviewSummary.publicUrlMode, 'local-only-advertised');
    assert.equal(
      result.hostedPreviewSummary.proofRoute,
      'zk-agent payment publish -> zk-agent payment serve -> zk-agent payment verify-preview --url <https-url>'
    );
    assert.equal(result.outputDir, result.publish.outputDir);
    assert.equal(result.publish.publicBaseUrl, result.origin);
    assert.equal(result.manifest.output.publicBaseUrl, result.origin);
    assert.equal(result.publish.entrypoints.index.publicUrl, `${result.origin}/index.html`);
    assert.equal(result.publish.entrypoints.workspace.publicUrl, `${result.origin}/workspace.json`);
    assert.equal(result.publish.entrypoints.feed.publicUrl, `${result.origin}/feed.json`);
    assert.equal(
      result.publish.entrypoints.handoffs.publicUrl,
      `${result.origin}/handoffs/`
    );
    assert.equal(result.recommendedCommands.serve, 'zk-agent payment serve');
    assert.equal(result.recommendedCommands.publish, 'zk-agent payment publish');
    assert.equal(
      result.recommendedCommands.verifyPreview,
      `zk-agent payment verify-preview --url ${result.origin} --request-id ${requestId} --allow-local-url`
    );
    assert.equal(
      result.recommendedCommands.restartWithPublicOrigin,
      'zk-agent payment serve --public-origin https://pay.example.com'
    );
    assert.equal(Array.isArray(result.notes), true);
    assert.equal(
      result.notes.some((note) => note.includes('Set --public-origin')),
      true
    );

    const healthResponse = await fetch(`${result.origin}/health`);
    assert.equal(healthResponse.status, 200);
    assert.match(healthResponse.headers.get('content-type') || '', /application\/json/);
    const health = await healthResponse.json();
    assert.equal(health.ok, true);
    assert.equal(health.service, 'zk-agent-payment-static');
    assert.equal(health.mode, 'operator-controlled-static-export');
    assert.equal(health.origin, result.origin);
    assert.equal(health.publicOrigin, result.origin);
    assert.equal(health.hostedPreviewSummary.currentSurface, 'operator-controlled-hosted-preview');
    assert.equal(health.hostedPreviewSummary.publicUrl, result.origin);

    const indexResponse = await fetch(`${result.origin}/`);
    assert.equal(indexResponse.status, 200);
    assert.match(indexResponse.headers.get('content-type') || '', /text\/html/);
    const indexHtml = await indexResponse.text();
    assert.match(indexHtml, /Operator-controlled publish bundle/);
    assert.match(indexHtml, /Hosted preview proof/);
    assert.match(
      indexHtml,
      /zk-agent payment publish -> zk-agent payment serve -> zk-agent payment verify-preview --url <https-url>/
    );
    assert.match(indexHtml, /not yet a hosted multi-tenant control plane/);

    const manifestResponse = await fetch(`${result.origin}/manifest.json`);
    assert.equal(manifestResponse.status, 200);
    assert.match(manifestResponse.headers.get('content-type') || '', /application\/json/);
    const manifest = await manifestResponse.json();
    assert.equal(manifest.output.publicBaseUrl, result.origin);
    assert.equal(manifest.handoffs.length, 1);
    assert.equal(manifest.handoffs[0].requestId, requestId);

    const workspaceResponse = await fetch(`${result.origin}/workspace.json`);
    assert.equal(workspaceResponse.status, 200);
    const workspace = await workspaceResponse.json();
    assert.equal(workspace.ok, true);
    assert.equal(workspace.recommendedCommands.serve, 'zk-agent payment serve');

    const handoffResponse = await fetch(`${result.origin}/handoffs/${requestId}.json`);
    assert.equal(handoffResponse.status, 200);
    const handoff = await handoffResponse.json();
    assert.equal(handoff.ok, true);
    assert.equal(handoff.requestId, requestId);
    assert.equal(handoff.recommendedCommands.serve, 'zk-agent payment serve');

    const verified = await runCliJson(
      [
        'payment',
        'verify-preview',
        '--url',
        result.origin,
        '--request-id',
        requestId,
        '--allow-local-url'
      ],
      env
    );
    assert.equal(verified.ok, true);
    assert.equal(verified.phase, 'payment-hosted-preview-validated');
    assert.equal(verified.publicOrigin, result.origin);
    assert.equal(verified.publicOriginLooksLocal, true);
    assert.equal(verified.externallyReachable, false);
    assert.equal(verified.requestId, requestId);
    assert.equal(
      verified.recommendedCommands.verifyPreview,
      `zk-agent payment verify-preview --url ${result.origin} --request-id ${requestId} --allow-local-url`
    );
    assert.equal(
      verified.recommendedCommands.restartWithPublicOrigin,
      'zk-agent payment serve --public-origin https://pay.example.com'
    );
    assert.equal(Array.isArray(verified.notes), true);
    assert.equal(
      verified.notes.some((note) => note.includes('Restart payment serve with --public-origin')),
      true
    );

    await stopChild(child);
    assert.equal(
      child.exitCode,
      0,
      stderrChunks.join('').trim() || `payment serve exited with code ${child.exitCode}`
    );
  } finally {
    await stopChild(child);
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('payment command creates, shows, updates, lists, and removes a local payment request', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-payment-cli-'));

  try {
    await saveWallet(homeDir);
    const env = createCliEnv(homeDir);

    const created = await runCliJson(
      [
        'payment',
        'create',
        '--wallet',
        'main',
        '--to',
        '0x3333333333333333333333333333333333333333',
        '--amount',
        '0.015',
        '--payer-name',
        'Ops Treasury',
        '--description',
        'Ops payout',
        '--memo',
        'invoice-42',
        '--metadata',
        'invoice=42'
      ],
      env
    );

    assert.equal(created.ok, true);
    assert.match(created.paymentRequest.walletId, /^wal_[a-f0-9]{24}$/);
    assert.equal(created.paymentRequest.walletName, 'main');
    assert.equal(created.paymentRequest.payer.walletId, created.paymentRequest.walletId);
    assert.equal(created.paymentRequest.asset.kind, 'native');
    assert.equal(created.paymentRequest.executionPreference.surface, 'workflow-pay');
    assert.equal(created.paymentRequest.executionPreference.paymasterMode, 'approval-based');
    assert.equal(created.paymentRequest.history.length, 1);
    assert.equal(created.paymentRequest.history[0].type, 'created');
    assert.equal(created.executionPlan.action, 'native-transfer');
    assert.equal(created.executionPlan.surface, 'workflow-pay');
    assert.equal(created.executionPlan.walletId, created.paymentRequest.walletId);
    assert.equal(created.executionPlan.walletName, 'main');
    assert.equal(created.executionPlan.chain, 'zksync-sepolia');
    assert.equal(created.executionPlan.chainId, 300);
    assert.equal(created.executionPlan.payeeAddress, '0x3333333333333333333333333333333333333333');
    assert.equal(created.executionPlan.asset.kind, 'native');
    assert.match(created.executionPlan.command, /zk-agent workflow pay --wallet main/);
    assert.equal(created.next.route.kind, 'wallet-reapprove');
    assert.equal(created.next.recommendedAction, 'reapprove-wallet');
    assert.equal(created.nextCommand, 'zk-agent wallet reapprove --name main --await-local');
    const requestId = created.paymentRequest.requestId;

    const shown = await runCliJson(['payment', 'show', '--request-id', requestId], env);
    assert.equal(shown.paymentRequest.requestId, requestId);
    assert.equal(shown.paymentRequest.description, 'Ops payout');
    assert.equal(shown.paymentRequest.history.length, 1);
    assert.equal(shown.executionPlan.action, 'native-transfer');
    assert.equal(shown.executionPlan.walletId, created.paymentRequest.walletId);
    assert.equal(shown.next.route.kind, 'wallet-reapprove');
    assert.equal(shown.next.recommendedAction, 'reapprove-wallet');
    assert.equal(shown.nextCommand, 'zk-agent wallet reapprove --name main --await-local');
    assert.match(shown.recommendedCommands.next, /zk-agent payment next --request-id/);

    const queueShown = await runCliJson(['payment', 'queue', '--wallet', 'main'], env);
    assert.equal(queueShown.ok, true);
    assert.equal(queueShown.queue.format, 'zk-agent-payment-queue');
    assert.equal(queueShown.queue.count, 1);
    assert.equal(queueShown.queue.filters.walletName, 'main');
    assert.equal(queueShown.queue.items[0].descriptor.requestId, requestId);
    assert.equal(queueShown.queue.items[0].descriptor.payer.walletId, created.paymentRequest.walletId);
    assert.equal(queueShown.queue.items[0].next.route.kind, 'wallet-reapprove');
    assert.equal(queueShown.queue.items[0].next.recommendedAction, 'reapprove-wallet');
    assert.match(
      queueShown.queue.items[0].executionPlan.command,
      /zk-agent workflow pay --wallet main/
    );

    const next = await runCliJson(['payment', 'next', '--request-id', requestId], env);
    assert.equal(next.requestId, requestId);
    assert.equal(next.next.format, 'zk-agent-payment-request-next');
    assert.equal(next.next.lifecycleState, 'ready-to-execute');
    assert.equal(next.next.executionState, 'planned');
    assert.equal(next.next.recommendedAction, 'reapprove-wallet');
    assert.equal(next.next.route.kind, 'wallet-reapprove');
    assert.equal(next.nextCommand, 'zk-agent wallet reapprove --name main --await-local');

    const inspected = await runCliJson(['payment', 'inspect', '--request-id', requestId], env);
    assert.equal(inspected.requestId, requestId);
    assert.equal(inspected.summary.requestId, requestId);
    assert.equal(inspected.summary.walletId, created.paymentRequest.walletId);
    assert.equal(inspected.summary.assetKind, 'native');
    assert.equal(inspected.summary.lifecycleState, 'ready-to-execute');
    assert.equal(inspected.summary.settlementStatus, 'ready');
    assert.equal(inspected.summary.executionState, 'planned');
    assert.equal(inspected.summary.action, 'native-transfer');
    assert.equal(inspected.summary.surface, 'workflow-pay');
    assert.equal(inspected.summary.historyCount, 1);
    assert.equal(inspected.summary.statusClass, 'active');
    assert.equal(inspected.summary.readinessClass, 'ready-to-execute');
    assert.equal(inspected.summary.recommendedAction, 'execute-payment');
    assert.equal(inspected.next.recommendedAction, 'reapprove-wallet');
    assert.equal(inspected.next.route.kind, 'wallet-reapprove');
    assert.equal(inspected.nextCommand, 'zk-agent wallet reapprove --name main --await-local');
    assert.equal(inspected.intent.format, 'zk-agent-payment-request-intent');
    assert.equal(inspected.handoff.format, 'zk-agent-payment-handoff');
    assert.equal(inspected.handoff.requestId, requestId);
    assert.equal(inspected.parties.format, 'zk-agent-payment-request-parties');
    assert.equal(inspected.parties.payer.local.walletId, created.paymentRequest.walletId);
    assert.equal(inspected.descriptor.format, 'zk-agent-payment-request-descriptor');
    assert.equal(inspected.execution.format, 'zk-agent-payment-request-execution');
    assert.equal(inspected.quote.format, 'zk-agent-payment-request-quote');
    assert.equal(inspected.settlement.format, 'zk-agent-payment-request-settlement');
    assert.equal(inspected.history.length, 1);
    assert.equal(inspected.next.format, 'zk-agent-payment-request-next');
    assert.equal(inspected.next.route.kind, 'wallet-reapprove');
    assert.match(inspected.recommendedCommands.inspect, /zk-agent payment inspect --request-id/);

    const intent = await runCliJson(['payment', 'intent', '--request-id', requestId], env);
    assert.equal(intent.requestId, requestId);
    assert.equal(intent.intent.format, 'zk-agent-payment-request-intent');
    assert.equal(intent.intent.payer.walletId, created.paymentRequest.walletId);
    assert.equal(intent.intent.payee.address, '0x3333333333333333333333333333333333333333');
    assert.equal(intent.intent.asset.kind, 'native');
    assert.equal(intent.intent.description, 'Ops payout');
    assert.match(intent.recommendedCommands.intent, /zk-agent payment intent --request-id/);

    const handoff = await runCliJson(['payment', 'handoff', '--request-id', requestId], env);
    assert.equal(handoff.requestId, requestId);
    assert.equal(handoff.productLayer.stage, 'local-first-workbench');
    assert.equal(
      handoff.productLayer.productClaim,
      'compact ingress, wallet-aware follow-up, one cross-request workspace, and stable exports'
    );
    assert.equal(handoff.productLayer.surfaceRole, 'single-request-export');
    assert.equal(
      handoff.productLayer.platformDirection,
      'handoff and feed are already shaped for external dashboards, agents, or backend ingestion'
    );
    assert.equal(
      handoff.productLayer.boundary,
      'local-first only today; not a hosted multi-tenant control plane'
    );
    assert.equal(handoff.integrationLayer.stage, 'operator-controlled-export');
    assert.equal(
      handoff.integrationLayer.currentMode,
      'same-runtime, static export, or operator-controlled hosted preview'
    );
    assert.equal(
      handoff.integrationLayer.currentProof,
      'stable workspace/feed/handoff JSON can already be published and served as a static bundle for external dashboards, agents, or backends from the same runtime or one operator-controlled host'
    );
    assert.equal(handoff.integrationLayer.workbenchSurface, 'zk-agent workspace');
    assert.equal(
      handoff.integrationLayer.singleRequestSurface,
      'zk-agent handoff --request-id <request-id>'
    );
    assert.equal(handoff.integrationLayer.batchSurface, 'zk-agent feed');
    assert.equal(handoff.integrationLayer.publishSurface, 'zk-agent payment publish');
    assert.equal(handoff.integrationLayer.serveSurface, 'zk-agent payment serve');
    assert.equal(
      handoff.integrationLayer.nextHostedStep,
      'prove the served static workspace/feed/handoff bundle behind one externally reachable operator URL before adding multi-tenant persistence'
    );
    assert.equal(handoff.integrationLayer.boundary, 'not yet a hosted multi-tenant control plane');
    assert.equal(handoff.handoff.format, 'zk-agent-payment-handoff');
    assert.equal(handoff.handoff.source, 'local-first');
    assert.equal(handoff.handoff.summary.requestId, requestId);
    assert.equal(handoff.handoff.intent.requestId, requestId);
    assert.equal(handoff.handoff.parties.requestId, requestId);
    assert.equal(handoff.handoff.share.requestId, requestId);
    assert.equal(handoff.handoff.next.requestId, requestId);
    assert.match(handoff.recommendedCommands.handoff, /zk-agent payment handoff --request-id/);

    const handoffShortcut = await runCliJson(['handoff', '--request-id', requestId], env);
    assert.equal(handoffShortcut.requestId, requestId);
    assert.equal(handoffShortcut.handoff.format, 'zk-agent-payment-handoff');
    assert.equal(handoffShortcut.handoff.requestId, requestId);
    assert.equal(
      handoffShortcut.recommendedCommands.handoff,
      `zk-agent handoff --request-id ${requestId}`
    );
    assert.equal(
      handoffShortcut.recommendedCommands.paymentHandoff,
      `zk-agent payment handoff --request-id ${requestId}`
    );
    assert.equal(handoffShortcut.recommendedCommands.workspace, 'zk-agent workspace');
    assert.equal(handoffShortcut.recommendedCommands.paymentWorkspace, 'zk-agent payment workspace');
    assert.equal(handoffShortcut.recommendedCommands.feed, 'zk-agent feed');
    assert.equal(handoffShortcut.recommendedCommands.paymentFeed, 'zk-agent payment feed');

    const parties = await runCliJson(['payment', 'parties', '--request-id', requestId], env);
    assert.equal(parties.requestId, requestId);
    assert.equal(parties.parties.format, 'zk-agent-payment-request-parties');
    assert.equal(parties.parties.linkage.type, 'wallet-id');
    assert.equal(parties.parties.payer.local.walletId, created.paymentRequest.walletId);
    assert.equal(parties.parties.payer.local.walletNameSnapshot, 'main');
    assert.equal(
      parties.parties.payer.local.walletAddressSnapshot,
      created.paymentRequest.walletAddress
    );
    assert.equal(parties.parties.payer.local.displayName, 'Ops Treasury');
    assert.equal(parties.parties.payer.shareSafe.label, 'Ops Treasury');
    assert.equal(
      parties.parties.payee.profile.address,
      '0x3333333333333333333333333333333333333333'
    );
    assert.equal(parties.parties.payee.profile.displayName, undefined);
    assert.match(parties.recommendedCommands.parties, /zk-agent payment parties --request-id/);

    const described = await runCliJson(['payment', 'describe', '--request-id', requestId], env);
    assert.equal(described.requestId, requestId);
    assert.equal(described.descriptor.format, 'zk-agent-payment-request-descriptor');
    assert.equal(described.descriptor.payer.walletId, created.paymentRequest.walletId);
    assert.equal(described.descriptor.payee.address, '0x3333333333333333333333333333333333333333');
    assert.equal(described.descriptor.executionPreference.surface, 'workflow-pay');
    assert.equal(described.descriptor.settlement.status, 'ready');
    assert.match(described.recommendedCommands.describe, /zk-agent payment describe --request-id/);

    const shared = await runCliJson(['payment', 'share', '--request-id', requestId], env);
    assert.equal(shared.requestId, requestId);
    assert.equal(shared.share.format, 'zk-agent-payment-request-share');
    assert.equal(shared.share.payer.label, 'Ops Treasury');
    assert.equal(shared.share.payer.displayName, 'Ops Treasury');
    assert.equal(shared.share.payee.address, '0x3333333333333333333333333333333333333333');
    assert.equal(shared.share.asset.kind, 'native');
    assert.equal(shared.share.status, 'ready');
    assert.equal(shared.share.lifecycleState, 'ready-to-execute');
    assert.equal('walletId' in shared.share.payer, false);
    assert.equal('walletName' in shared.share.payer, false);
    assert.equal('walletAddress' in shared.share.payer, false);
    assert.equal(shared.share.description, 'Ops payout');
    assert.equal(shared.share.memo, 'invoice-42');
    assert.match(shared.recommendedCommands.share, /zk-agent payment share --request-id/);

    const execution = await runCliJson(['payment', 'execution', '--request-id', requestId], env);
    assert.equal(execution.requestId, requestId);
    assert.equal(execution.execution.format, 'zk-agent-payment-request-execution');
    assert.equal(execution.execution.executionState, 'planned');
    assert.equal(execution.execution.settlementStatus, 'ready');
    assert.equal(execution.execution.walletId, created.paymentRequest.walletId);
    assert.equal(execution.execution.surface, 'workflow-pay');
    assert.equal(execution.execution.payeeAddress, '0x3333333333333333333333333333333333333333');
    assert.match(execution.recommendedCommands.execution, /zk-agent payment execution --request-id/);

    const quoted = await runCliJson(['payment', 'quote', '--request-id', requestId], env);
    assert.equal(quoted.requestId, requestId);
    assert.equal(quoted.quote.format, 'zk-agent-payment-request-quote');
    assert.equal(quoted.quote.quoteKind, 'local-execution');
    assert.equal(quoted.quote.execution.walletId, created.paymentRequest.walletId);
    assert.equal(quoted.quote.execution.surface, 'workflow-pay');
    assert.equal(quoted.quote.execution.payeeAddress, '0x3333333333333333333333333333333333333333');
    assert.match(quoted.recommendedCommands.quote, /zk-agent payment quote --request-id/);

    const refreshedQuote = await runCliJson(
      [
        'payment',
        'refresh-quote',
        '--request-id',
        requestId,
        '--note',
        'manual refresh'
      ],
      env
    );
    assert.equal(refreshedQuote.requestId, requestId);
    assert.equal(refreshedQuote.quote.format, 'zk-agent-payment-request-quote');
    assert.equal(typeof refreshedQuote.quote.quotedAt, 'string');
    assert.match(
      refreshedQuote.recommendedCommands.refreshQuote,
      /zk-agent payment refresh-quote --request-id/
    );

    const quoteRefreshHistory = await runCliJson(
      [
        'payment',
        'history',
        '--request-id',
        requestId,
        '--type',
        'quote-refreshed'
      ],
      env
    );
    assert.equal(quoteRefreshHistory.count, 1);
    assert.equal(quoteRefreshHistory.filters.type, 'quote-refreshed');
    assert.equal(quoteRefreshHistory.history[0].type, 'quote-refreshed');

    const broadcasted = await runCliJson(
      [
        'payment',
        'set-status',
        '--request-id',
        requestId,
        '--status',
        'ready',
        '--tx-hash',
        '0x' + '44'.repeat(32)
      ],
      env
    );
    assert.equal(broadcasted.paymentRequest.settlement.status, 'ready');
    assert.equal(broadcasted.paymentRequest.settlement.txHash, '0x' + '44'.repeat(32));
    assert.equal(typeof broadcasted.paymentRequest.settlement.broadcastedAt, 'string');
    assert.equal(broadcasted.paymentRequest.history.length, 3);
    assert.equal(broadcasted.paymentRequest.history[2].type, 'broadcasted');
    assert.equal(broadcasted.next.route.kind, 'set-status');
    assert.equal(broadcasted.next.route.status, 'paid');
    assert.equal(
      broadcasted.nextCommand,
      `zk-agent payment set-status --request-id ${requestId} --status paid --tx-hash ${'0x' + '44'.repeat(32)}`
    );

    const inspectedBroadcasted = await runCliJson(
      ['payment', 'inspect', '--request-id', requestId],
      env
    );
    assert.equal(inspectedBroadcasted.summary.lifecycleState, 'broadcasted');
    assert.equal(inspectedBroadcasted.summary.executionState, 'broadcasted');
    assert.equal(inspectedBroadcasted.summary.readinessClass, 'awaiting-confirmation');
    assert.equal(inspectedBroadcasted.summary.recommendedAction, 'confirm-payment');
    assert.equal(
      inspectedBroadcasted.nextCommand,
      `zk-agent payment set-status --request-id ${requestId} --status paid --tx-hash ${'0x' + '44'.repeat(32)}`
    );
    assert.equal(inspectedBroadcasted.execution.lifecycleState, 'broadcasted');
    assert.equal(typeof inspectedBroadcasted.execution.broadcastedAt, 'string');
    assert.equal(inspectedBroadcasted.quote.lifecycleState, 'broadcasted');
    assert.equal(typeof inspectedBroadcasted.quote.broadcastedAt, 'string');
    assert.equal(inspectedBroadcasted.settlement.lifecycleState, 'broadcasted');
    assert.equal(typeof inspectedBroadcasted.settlement.broadcastedAt, 'string');

    const nextBroadcasted = await runCliJson(['payment', 'next', '--request-id', requestId], env);
    assert.equal(nextBroadcasted.next.lifecycleState, 'broadcasted');
    assert.equal(nextBroadcasted.next.route.kind, 'set-status');
    assert.equal(nextBroadcasted.next.route.status, 'paid');
    assert.equal(nextBroadcasted.next.route.txHashPolicy, 'stored');

    const paid = await runCliJson(
      [
        'payment',
        'set-status',
        '--request-id',
        requestId,
        '--status',
        'paid',
        '--tx-hash',
        '0x' + '44'.repeat(32)
      ],
      env
    );
    assert.equal(paid.paymentRequest.settlement.status, 'paid');
    assert.equal(paid.paymentRequest.settlement.txHash, '0x' + '44'.repeat(32));
    assert.equal(paid.paymentRequest.history.length, 4);
    assert.equal(paid.paymentRequest.history[3].type, 'confirmed');
    assert.equal(paid.paymentRequest.history[3].status, 'paid');
    assert.equal(paid.executionPlan.action, 'native-transfer');
    assert.equal(paid.executionPlan.walletId, created.paymentRequest.walletId);

    const inspectedPaid = await runCliJson(['payment', 'inspect', '--request-id', requestId], env);
    assert.equal(inspectedPaid.summary.lifecycleState, 'confirmed');
    assert.equal(inspectedPaid.summary.settlementStatus, 'paid');
    assert.equal(inspectedPaid.summary.executionState, 'completed');
    assert.equal(inspectedPaid.summary.historyCount, 4);
    assert.equal(inspectedPaid.summary.statusClass, 'completed');
    assert.equal(inspectedPaid.summary.readinessClass, 'completed');
    assert.equal(inspectedPaid.summary.recommendedAction, 'none');
    assert.equal(inspectedPaid.nextCommand, null);

    const nextPaid = await runCliJson(['payment', 'next', '--request-id', requestId], env);
    assert.equal(nextPaid.next.route.kind, 'none');
    assert.equal(nextPaid.next.recommendedAction, 'none');
    assert.equal(nextPaid.nextCommand, null);

    const settled = await runCliJson(['payment', 'settlement', '--request-id', requestId], env);
    assert.equal(settled.requestId, requestId);
    assert.equal(settled.settlement.format, 'zk-agent-payment-request-settlement');
    assert.equal(settled.settlement.walletId, created.paymentRequest.walletId);
    assert.equal(settled.settlement.lifecycleState, 'confirmed');
    assert.equal(settled.settlement.status, 'paid');
    assert.equal(settled.settlement.historyCount, 4);
    assert.equal(settled.settlement.latestEventType, 'confirmed');
    assert.equal(settled.next.route.kind, 'none');
    assert.equal(settled.next.recommendedAction, 'none');
    assert.equal(settled.nextCommand, null);
    assert.match(settled.recommendedCommands.settlement, /zk-agent payment settlement --request-id/);

    const reconciled = await runCliJson(
      [
        'payment',
        'reconcile',
        '--request-id',
        requestId,
        '--status',
        'failed',
        '--note',
        'provider reported failure after local confirmation'
      ],
      env
    );
    assert.equal(reconciled.requestId, requestId);
    assert.equal(reconciled.settlement.status, 'failed');
    assert.equal(reconciled.settlement.latestEventType, 'reconciled');
    assert.equal(reconciled.next.route.kind, 'set-status');
    assert.equal(reconciled.next.route.status, 'ready');
    assert.equal(
      reconciled.nextCommand,
      `zk-agent payment set-status --request-id ${requestId} --status ready`
    );

    const history = await runCliJson(
      [
        'payment',
        'history',
        '--request-id',
        requestId,
        '--type',
        'reconciled',
        '--status',
        'failed'
      ],
      env
    );
    assert.equal(history.requestId, requestId);
    assert.equal(history.count, 1);
    assert.equal(history.filters.type, 'reconciled');
    assert.equal(history.filters.status, 'failed');
    assert.equal(history.history.length, 1);
    assert.equal(history.history[0].type, 'reconciled');
    assert.equal(history.history[0].status, 'failed');
    assert.match(history.recommendedCommands.history, /zk-agent payment history --request-id/);

    const secondRequest = await runCliJson(
      [
        'payment',
        'submit',
        '--wallet',
        'main',
        '--to',
        '0x9999999999999999999999999999999999999999',
        '--amount',
        '0.02',
        '--status',
        'draft'
      ],
      env
    );
    assert.equal(secondRequest.ingress.settlementStatus, 'draft');

    const report = await runCliJson(
      ['payment', 'report', '--wallet', 'main', '--limit', '3'],
      env
    );
    assert.equal(report.report.format, 'zk-agent-payment-report');
    assert.equal(report.report.summary.totalRequests, 2);
    assert.equal(report.report.summary.distinctWalletCount, 1);
    assert.equal(report.report.summary.openRequests, 1);
    assert.equal(report.report.summary.failedRequests, 1);
    assert.equal(report.report.filters.walletName, 'main');
    assert.equal(report.report.filters.recentActivityLimit, 3);
    assert.equal(report.report.wallets.length, 1);
    assert.equal(report.report.wallets[0].walletName, 'main');
    assert.equal(report.report.wallets[0].requestCount, 2);
    assert.equal(report.report.wallets[0].openRequests, 1);
    assert.equal(report.report.wallets[0].failedRequests, 1);
    assert.equal(
      report.report.wallets[0].countsByNextAction.find(
        (entry) => entry.recommendedAction === 'mark-ready'
      )?.count,
      1
    );
    assert.equal(
      report.report.wallets[0].countsByNextAction.find(
        (entry) => entry.recommendedAction === 'retry-payment'
      )?.count,
      1
    );
    assert.equal(report.report.requests.length, 2);
    const failedReportRequest = report.report.requests.find((entry) => entry.requestId === requestId);
    assert.equal(failedReportRequest?.routeKind, 'set-status');
    assert.equal(failedReportRequest?.nextAction, 'retry-payment');
    assert.equal(report.report.recentActivity.length, 3);
    assert.equal(report.report.recentActivity[0].type, 'created');
    assert.equal(
      report.report.countsByNextAction.find((entry) => entry.recommendedAction === 'mark-ready')
        ?.count,
      1
    );
    assert.equal(
      report.report.countsByNextAction.find((entry) => entry.recommendedAction === 'retry-payment')
        ?.count,
      1
    );
    assert.equal(
      report.report.countsByRouteKind.find((entry) => entry.routeKind === 'set-status')?.count,
      2
    );
    assert.match(report.recommendedCommands.report, /zk-agent payment report/);

    const workspace = await runCliJson(
      [
        'payment',
        'workspace',
        '--wallet',
        'main',
        '--queue-limit',
        '2',
        '--wallet-limit',
        '1',
        '--activity-limit',
        '2',
        '--feed-limit',
        '1'
      ],
      env
    );
    assert.equal(workspace.workspace.format, 'zk-agent-payment-workspace');
    assert.equal(workspace.workspace.source, 'local-first');
    assert.equal(workspace.workspace.summary.totalRequests, 2);
    assert.equal(workspace.workspace.summary.actionableRequests, 2);
    assert.equal(workspace.workspace.summary.retryableRequests, 1);
    assert.equal(workspace.workspace.summary.queuedRequests, 2);
    assert.equal(workspace.workspace.summary.feedItems, 1);
    assert.equal(workspace.workspace.summary.recentActivityCount, 2);
    assert.equal(workspace.productLayer.stage, 'local-first-workbench');
    assert.equal(
      workspace.productLayer.productClaim,
      'compact ingress, wallet-aware follow-up, one cross-request workspace, and stable exports'
    );
    assert.equal(workspace.productLayer.surfaceRole, 'cross-request-workbench');
    assert.equal(workspace.productLayer.publicShell, 'submit -> payment next -> approval -> workspace -> handoff -> feed');
    assert.equal(
      workspace.productLayer.platformDirection,
      'handoff and feed are already shaped for external dashboards, agents, or backend ingestion'
    );
    assert.equal(
      workspace.productLayer.boundary,
      'local-first only today; not a hosted multi-tenant control plane'
    );
    assert.equal(workspace.integrationLayer.stage, 'operator-controlled-export');
    assert.equal(
      workspace.integrationLayer.currentMode,
      'same-runtime, static export, or operator-controlled hosted preview'
    );
    assert.equal(
      workspace.integrationLayer.currentProof,
      'stable workspace/feed/handoff JSON can already be published and served as a static bundle for external dashboards, agents, or backends from the same runtime or one operator-controlled host'
    );
    assert.equal(workspace.integrationLayer.workbenchSurface, 'zk-agent workspace');
    assert.equal(
      workspace.integrationLayer.singleRequestSurface,
      'zk-agent handoff --request-id <request-id>'
    );
    assert.equal(workspace.integrationLayer.batchSurface, 'zk-agent feed');
    assert.equal(workspace.integrationLayer.publishSurface, 'zk-agent payment publish');
    assert.equal(workspace.integrationLayer.serveSurface, 'zk-agent payment serve');
    assert.equal(
      workspace.integrationLayer.nextHostedStep,
      'prove the served static workspace/feed/handoff bundle behind one externally reachable operator URL before adding multi-tenant persistence'
    );
    assert.equal(
      workspace.integrationLayer.boundary,
      'not yet a hosted multi-tenant control plane'
    );
    assert.equal(workspace.workspace.filters.walletName, 'main');
    assert.equal(workspace.workspace.filters.queueLimit, 2);
    assert.equal(workspace.workspace.filters.walletLimit, 1);
    assert.equal(workspace.workspace.filters.recentActivityLimit, 2);
    assert.equal(workspace.workspace.filters.feedLimit, 1);
    assert.equal(workspace.workspace.dashboard.summary.totalRequests, 2);
    assert.equal(workspace.workspace.queue.count, 2);
    assert.equal(workspace.workspace.feed.items.length, 1);
    assert.equal(workspace.workspace.report.summary.totalRequests, 2);
    assert.match(workspace.recommendedCommands.submit, /zk-agent payment submit --wallet main --to <address> --amount <amount>/);
    assert.match(workspace.recommendedCommands.workspace, /zk-agent payment workspace/);
    assert.match(workspace.recommendedCommands.next, /zk-agent payment next --request-id <request-id>/);
    assert.match(workspace.recommendedCommands.approval, /zk-agent payment approval --request-id <request-id>/);
    assert.match(workspace.recommendedCommands.handoff, /zk-agent payment handoff --request-id <request-id>/);

    const workspaceShortcut = await runCliJson(
      [
        'workspace',
        '--wallet',
        'main',
        '--queue-limit',
        '2',
        '--wallet-limit',
        '1',
        '--activity-limit',
        '2',
        '--feed-limit',
        '1'
      ],
      env
    );
    assert.equal(workspaceShortcut.workspace.format, 'zk-agent-payment-workspace');
    assert.equal(workspaceShortcut.workspace.summary.totalRequests, 2);
    assert.equal(workspaceShortcut.workspace.queue.count, 2);
    assert.equal(workspaceShortcut.workspace.feed.items.length, 1);
    assert.match(
      workspaceShortcut.recommendedCommands.submit,
      /zk-agent submit --wallet main --to <address> --amount <amount>/
    );
    assert.match(workspaceShortcut.recommendedCommands.workspace, /zk-agent workspace/);
    assert.match(
      workspaceShortcut.recommendedCommands.approval,
      /zk-agent approval --request-id <request-id>/
    );
    assert.match(
      workspaceShortcut.recommendedCommands.paymentApproval,
      /zk-agent payment approval --request-id <request-id>/
    );
    assert.match(workspaceShortcut.recommendedCommands.handoff, /zk-agent handoff --request-id <request-id>/);
    assert.match(
      workspaceShortcut.recommendedCommands.paymentSubmit,
      /zk-agent payment submit --wallet main --to <address> --amount <amount>/
    );
    assert.match(
      workspaceShortcut.recommendedCommands.paymentHandoff,
      /zk-agent payment handoff --request-id <request-id>/
    );
    assert.match(
      workspaceShortcut.recommendedCommands.paymentWorkspace,
      /zk-agent payment workspace/
    );

    const workspaceTextEnv = { ...env, ZK_AGENT_OUTPUT: 'text' };
    const workspaceText = await runCliText(
      [
        'payment',
        'workspace',
        '--wallet',
        'main',
        '--queue-limit',
        '2',
        '--wallet-limit',
        '1',
        '--activity-limit',
        '2',
        '--feed-limit',
        '1'
      ],
      workspaceTextEnv
    );
    assert.match(workspaceText, /surface: cross-request Agent Pay workspace/);
    assert.match(
      workspaceText,
      /use when: request capture is no longer enough and you need one current operator view across requests/
    );
    assert.match(workspaceText, /product stage: local-first-workbench/);
    assert.match(
      workspaceText,
      /product claim: compact ingress, wallet-aware follow-up, one cross-request workspace, and stable exports/
    );
    assert.match(workspaceText, /surface role: cross-request-workbench/);
    assert.match(workspaceText, /public shell: submit -> payment next -> approval -> workspace -> handoff -> feed/);
    assert.match(
      workspaceText,
      /platform direction: handoff and feed are already shaped for external dashboards, agents, or backend ingestion/
    );
    assert.match(
      workspaceText,
      /boundary: local-first only today; not a hosted multi-tenant control plane/
    );
    assert.match(workspaceText, /integration stage: operator-controlled-export/);
    assert.match(
      workspaceText,
      /integration mode: same-runtime, static export, or operator-controlled hosted preview/
    );
    assert.match(
      workspaceText,
      /integration proof: stable workspace\/feed\/handoff JSON can already be published and served as a static bundle for external dashboards, agents, or backends from the same runtime or one operator-controlled host/
    );
    assert.match(
      workspaceText,
      /integration surfaces: zk-agent workspace -> zk-agent handoff --request-id <request-id> -> zk-agent feed/
    );
    assert.match(
      workspaceText,
      /hosted direction: prove the served static workspace\/feed\/handoff bundle behind one externally reachable operator URL before adding multi-tenant persistence/
    );
    assert.match(
      workspaceText,
      /integration boundary: not yet a hosted multi-tenant control plane/
    );
    assert.match(
      workspaceText,
      /submit: zk-agent payment submit --wallet main --to <address> --amount <amount>/
    );
    assert.match(workspaceText, /payment next: zk-agent payment next --request-id <request-id>/);
    assert.match(workspaceText, /approval: zk-agent payment approval --request-id <request-id>/);
    assert.match(workspaceText, /handoff: zk-agent payment handoff --request-id <request-id>/);

    const workspaceShortcutText = await runCliText(
      [
        'workspace',
        '--wallet',
        'main',
        '--queue-limit',
        '2',
        '--wallet-limit',
        '1',
        '--activity-limit',
        '2',
        '--feed-limit',
        '1'
      ],
      workspaceTextEnv
    );
    assert.match(
      workspaceShortcutText,
      /submit: zk-agent submit --wallet main --to <address> --amount <amount>/
    );
    assert.match(
      workspaceShortcutText,
      /approval: zk-agent approval --request-id <request-id>/
    );
    assert.match(workspaceShortcutText, /workspace: zk-agent workspace/);
    assert.match(workspaceShortcutText, /handoff: zk-agent handoff --request-id <request-id>/);

    const dashboard = await runCliJson(
      [
        'payment',
        'dashboard',
        '--wallet',
        'main',
        '--queue-limit',
        '2',
        '--wallet-limit',
        '1',
        '--activity-limit',
        '2'
      ],
      env
    );
    assert.equal(dashboard.dashboard.format, 'zk-agent-payment-dashboard');
    assert.equal(dashboard.dashboard.summary.totalRequests, 2);
    assert.equal(dashboard.dashboard.summary.actionableRequests, 2);
    assert.equal(dashboard.dashboard.summary.retryableRequests, 1);
    assert.equal(dashboard.dashboard.summary.readyToExecuteRequests, 0);
    assert.equal(dashboard.dashboard.filters.walletName, 'main');
    assert.equal(dashboard.dashboard.filters.queueLimit, 2);
    assert.equal(dashboard.dashboard.filters.walletLimit, 1);
    assert.equal(dashboard.dashboard.filters.recentActivityLimit, 2);
    assert.equal(dashboard.dashboard.wallets.length, 1);
    assert.equal(dashboard.dashboard.wallets[0].walletName, 'main');
    assert.equal(dashboard.dashboard.wallets[0].primaryNextAction, 'retry-payment');
    assert.equal(dashboard.dashboard.queue.length, 2);
    assert.equal(
      dashboard.dashboard.queue.find((item) => item.requestId === requestId)?.nextAction,
      'retry-payment'
    );
    assert.match(dashboard.recommendedCommands.dashboard, /zk-agent payment dashboard/);

    const feed = await runCliJson(
      ['payment', 'feed', '--wallet', 'main', '--status', 'failed', '--limit', '1'],
      env
    );
    assert.equal(feed.feed.format, 'zk-agent-payment-feed');
    assert.equal(feed.feed.source, 'local-first');
    assert.equal(feed.feed.summary.totalRequests, 1);
    assert.equal(feed.feed.summary.retryableRequests, 1);
    assert.equal(feed.feed.filters.walletName, 'main');
    assert.equal(feed.feed.filters.status, 'failed');
    assert.equal(feed.feed.filters.limit, 1);
    assert.equal(feed.productLayer.stage, 'local-first-workbench');
    assert.equal(feed.productLayer.surfaceRole, 'cross-request-export');
    assert.equal(feed.productLayer.publicShell, 'submit -> payment next -> approval -> workspace -> handoff -> feed');
    assert.equal(
      feed.productLayer.boundary,
      'local-first only today; not a hosted multi-tenant control plane'
    );
    assert.equal(feed.integrationLayer.stage, 'operator-controlled-export');
    assert.equal(feed.integrationLayer.currentMode, 'same-runtime, static export, or operator-controlled hosted preview');
    assert.equal(
      feed.integrationLayer.currentProof,
      'stable workspace/feed/handoff JSON can already be published and served as a static bundle for external dashboards, agents, or backends from the same runtime or one operator-controlled host'
    );
    assert.equal(feed.integrationLayer.workbenchSurface, 'zk-agent workspace');
    assert.equal(feed.integrationLayer.singleRequestSurface, 'zk-agent handoff --request-id <request-id>');
    assert.equal(feed.integrationLayer.batchSurface, 'zk-agent feed');
    assert.equal(feed.integrationLayer.publishSurface, 'zk-agent payment publish');
    assert.equal(feed.integrationLayer.serveSurface, 'zk-agent payment serve');
    assert.equal(
      feed.integrationLayer.nextHostedStep,
      'prove the served static workspace/feed/handoff bundle behind one externally reachable operator URL before adding multi-tenant persistence'
    );
    assert.equal(feed.integrationLayer.boundary, 'not yet a hosted multi-tenant control plane');
    assert.equal(feed.feed.items.length, 1);
    assert.equal(feed.feed.items[0].requestId, requestId);
    assert.equal(feed.feed.items[0].nextAction, 'retry-payment');
    assert.equal(feed.feed.items[0].handoff.requestId, requestId);
    assert.match(feed.recommendedCommands.feed, /zk-agent payment feed/);

    const publicFeed = await runCliJson(['feed', '--wallet', 'main', '--status', 'failed', '--limit', '1'], env);
    assert.equal(publicFeed.feed.format, 'zk-agent-payment-feed');
    assert.equal(publicFeed.feed.source, 'local-first');
    assert.equal(publicFeed.feed.summary.totalRequests, 1);
    assert.equal(publicFeed.feed.filters.walletName, 'main');
    assert.equal(publicFeed.feed.filters.status, 'failed');
    assert.equal(publicFeed.feed.filters.limit, 1);
    assert.equal(publicFeed.feed.items.length, 1);
    assert.equal(publicFeed.feed.items[0].requestId, requestId);
    assert.equal(publicFeed.productLayer.surfaceRole, 'cross-request-export');
    assert.equal(publicFeed.integrationLayer.stage, 'operator-controlled-export');
    assert.equal(
      publicFeed.recommendedCommands.feed,
      'zk-agent feed'
    );
    assert.equal(
      publicFeed.recommendedCommands.paymentFeed,
      'zk-agent payment feed'
    );
    assert.equal(publicFeed.recommendedCommands.workspace, 'zk-agent workspace');
    assert.equal(publicFeed.recommendedCommands.handoff, 'zk-agent handoff --request-id <request-id>');
    assert.equal(
      publicFeed.recommendedCommands.paymentWorkspace,
      'zk-agent payment workspace'
    );
    assert.equal(
      publicFeed.recommendedCommands.paymentHandoff,
      'zk-agent payment handoff --request-id <request-id>'
    );
    assert.match(
      publicFeed.recommendedCommands.submit,
      /zk-agent submit --wallet main --to <address> --amount <amount>/
    );
    assert.match(
      publicFeed.recommendedCommands.paymentSubmit,
      /zk-agent payment submit --wallet main --to <address> --amount <amount>/
    );

    const publishDir = path.join(homeDir, 'published-agent-pay');
    const published = await runCliJson(
      [
        'payment',
        'publish',
        '--wallet',
        'main',
        '--queue-limit',
        '2',
        '--wallet-limit',
        '1',
        '--activity-limit',
        '2',
        '--feed-limit',
        '1',
        '--dir',
        publishDir,
        '--public-base-url',
        'https://example.test/agent-pay'
      ],
      env
    );
    assert.equal(published.ok, true);
    assert.equal(published.publish.format, 'zk-agent-payment-publish');
    assert.equal(published.publish.mode, 'operator-controlled-static-export');
    assert.equal(published.publish.outputDir, publishDir);
    assert.equal(published.publish.publicBaseUrl, 'https://example.test/agent-pay');
    assert.equal(published.publish.summary.totalRequests, 2);
    assert.equal(published.publish.summary.feedItems, 1);
    assert.equal(published.publish.summary.handoffCount, 2);
    assert.equal(published.hostedPreviewSummary.stage, 'hosted-preview-proof');
    assert.equal(published.hostedPreviewSummary.currentSurface, 'static-export');
    assert.equal(published.hostedPreviewSummary.publicUrl, 'https://example.test/agent-pay');
    assert.equal(
      published.hostedPreviewSummary.publicUrlMode,
      'externally-routable-advertised'
    );
    assert.equal(
      published.hostedPreviewSummary.proofRoute,
      'zk-agent payment publish -> zk-agent payment serve -> zk-agent payment verify-preview --url <https-url>'
    );
    assert.equal(published.publish.entrypoints.index.path, 'index.html');
    assert.equal(
      published.publish.entrypoints.workspace.publicUrl,
      'https://example.test/agent-pay/workspace.json'
    );
    assert.equal(
      published.recommendedCommands.publish,
      'zk-agent payment publish'
    );

    const manifest = JSON.parse(
      await readFile(path.join(publishDir, 'manifest.json'), 'utf8')
    );
    assert.equal(manifest.format, 'zk-agent-payment-publish-manifest');
    assert.equal(manifest.summary.totalRequests, 2);
    assert.equal(manifest.summary.feedItems, 1);
    assert.equal(manifest.summary.handoffCount, 2);
    assert.equal(manifest.output.directory, publishDir);
    assert.equal(manifest.output.publicBaseUrl, 'https://example.test/agent-pay');
    assert.equal(manifest.entrypoints.feed.publicUrl, 'https://example.test/agent-pay/feed.json');
    assert.equal(manifest.handoffs.length, 2);
    assert.deepEqual(
      manifest.handoffs.map((entry) => entry.requestId).sort(),
      [requestId, secondRequest.requestId].sort()
    );

    const publishedWorkspace = JSON.parse(
      await readFile(path.join(publishDir, 'workspace.json'), 'utf8')
    );
    assert.equal(publishedWorkspace.ok, true);
    assert.equal(publishedWorkspace.workspace.format, 'zk-agent-payment-workspace');
    assert.equal(publishedWorkspace.recommendedCommands.publish, 'zk-agent payment publish');
    assert.equal(publishedWorkspace.recommendedCommands.serve, 'zk-agent payment serve');

    const publishedFeed = JSON.parse(
      await readFile(path.join(publishDir, 'feed.json'), 'utf8')
    );
    assert.equal(publishedFeed.ok, true);
    assert.equal(publishedFeed.feed.format, 'zk-agent-payment-feed');
    assert.equal(publishedFeed.feed.items.length, 1);
    assert.equal(publishedFeed.recommendedCommands.publish, 'zk-agent payment publish');
    assert.equal(publishedFeed.recommendedCommands.serve, 'zk-agent payment serve');

    const publishedHandoff = JSON.parse(
      await readFile(path.join(publishDir, 'handoffs', `${requestId}.json`), 'utf8')
    );
    assert.equal(publishedHandoff.ok, true);
    assert.equal(publishedHandoff.requestId, requestId);
    assert.equal(publishedHandoff.handoff.format, 'zk-agent-payment-handoff');
    assert.equal(publishedHandoff.recommendedCommands.publish, 'zk-agent payment publish');
    assert.equal(publishedHandoff.recommendedCommands.serve, 'zk-agent payment serve');

    const indexHtml = await readFile(path.join(publishDir, 'index.html'), 'utf8');
    assert.match(indexHtml, /Operator-controlled publish bundle/);
    assert.match(indexHtml, /Hosted preview proof/);
    assert.match(indexHtml, /Current proof:/);
    assert.match(indexHtml, /Next hosted step:/);
    assert.match(indexHtml, /manifest\.json/);
    assert.match(indexHtml, new RegExp(requestId));

    const listed = await runCliJson(['payment', 'list', '--status', 'failed'], env);
    assert.equal(listed.count, 1);
    assert.equal(listed.requests[0].requestId, requestId);

    const removed = await runCliJson(['payment', 'remove', '--request-id', requestId], env);
    assert.equal(removed.removed, true);
    const removedSecond = await runCliJson(
      ['payment', 'remove', '--request-id', secondRequest.requestId],
      env
    );
    assert.equal(removedSecond.removed, true);

    const empty = await runCliJson(['payment', 'list'], env);
    assert.equal(empty.count, 0);
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('top-level submit exposes the compact ingress contract with public recommended commands', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-submit-cli-'));

  try {
    await saveWallet(homeDir);
    const env = createCliEnv(homeDir);

    const submitted = await runCliJson(
      [
        'submit',
        '--wallet',
        'main',
        '--to',
        '0x3333333333333333333333333333333333333333',
        '--amount',
        '0.02',
        '--description',
        'Public shell submit'
      ],
      env
    );

    assert.equal(submitted.ok, true);
    assert.equal(submitted.ingress.surface, 'workflow-pay');
    assert.equal(submitted.ingress.walletName, 'main');
    assert.match(
      submitted.recommendedCommands.submit,
      /zk-agent submit --wallet main --to <address> --amount <amount>/
    );
    assert.match(
      submitted.recommendedCommands.paymentSubmit,
      /zk-agent payment submit --wallet main --to <address> --amount <amount>/
    );
    assert.match(submitted.recommendedCommands.workspace, /zk-agent workspace/);
    assert.match(
      submitted.recommendedCommands.paymentWorkspace,
      /zk-agent payment workspace/
    );
    assert.match(
      submitted.recommendedCommands.next,
      /zk-agent payment next --request-id [a-z0-9-]+/
    );
    assert.match(
      submitted.recommendedCommands.approval,
      /zk-agent approval --request-id [a-z0-9-]+/
    );
    assert.match(
      submitted.recommendedCommands.paymentApproval,
      /zk-agent payment approval --request-id [a-z0-9-]+/
    );
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('payment submit exposes the compact ingress contract and help text explains the platform split', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-payment-help-cli-'));

  try {
    await saveWallet(homeDir);
    const env = createCliEnv(homeDir);

    const submitted = await runCliJson(
      [
        'payment',
        'submit',
        '--wallet',
        'main',
        '--to',
        '0x3333333333333333333333333333333333333333',
        '--amount',
        '25',
        '--symbol',
        'USDC',
        '--token',
        '0x4444444444444444444444444444444444444444',
        '--decimals',
        '6',
        '--status',
        'approval_pending'
      ],
      env
    );

    assert.equal(submitted.ok, true);
    assert.match(submitted.ingress.walletId, /^wal_[a-f0-9]{24}$/);
    assert.equal(submitted.ingress.format, 'zk-agent-payment-request-ingress');
    assert.equal(submitted.ingress.assetKind, 'erc20');
    assert.equal(submitted.ingress.settlementStatus, 'approval_pending');
    assert.equal(submitted.ingress.lifecycleState, 'approval-pending');
    assert.equal(submitted.ingress.submissionState, 'accepted');
    assert.equal(submitted.ingress.ingressMode, 'local-first');
    assert.equal(submitted.ingress.route.kind, 'wallet-reapprove');
    assert.equal(submitted.next.route.kind, 'wallet-reapprove');
    assert.equal(submitted.next.recommendedAction, 'approve-payment');
    assert.equal(
      submitted.nextCommand,
      'zk-agent wallet reapprove --name main --await-local'
    );

    const shown = await runCliJson(
      ['payment', 'show', '--request-id', submitted.requestId],
      env
    );
    assert.equal(shown.paymentRequest.asset.kind, 'erc20');
    assert.equal(shown.paymentRequest.asset.decimals, 6);
    assert.equal(shown.paymentRequest.history.length, 1);
    assert.equal(shown.paymentRequest.settlement.status, 'approval_pending');
    assert.equal(shown.executionPlan.action, 'erc20-transfer');
    assert.equal(shown.executionPlan.surface, 'send-token');
    assert.equal(shown.executionPlan.walletId, submitted.ingress.walletId);
    assert.equal(shown.executionPlan.walletName, 'main');
    assert.equal(shown.executionPlan.chain, 'zksync-sepolia');
    assert.equal(shown.executionPlan.chainId, 300);
    assert.equal(shown.executionPlan.payeeAddress, '0x3333333333333333333333333333333333333333');
    assert.equal(shown.next.route.kind, 'wallet-reapprove');
    assert.equal(shown.next.recommendedAction, 'approve-payment');
    assert.equal(shown.nextCommand, 'zk-agent wallet reapprove --name main --await-local');
    assert.equal(
      shown.executionPlan.asset.tokenAddress,
      '0x4444444444444444444444444444444444444444'
    );
    assert.match(shown.executionPlan.command, /zk-agent send-token --wallet main/);
    assert.match(shown.executionPlan.command, /--token 0x4444444444444444444444444444444444444444/);

    const queueApprovalPending = await runCliJson(
      ['payment', 'queue', '--wallet', 'main', '--limit', '5'],
      env
    );
    assert.equal(queueApprovalPending.queue.format, 'zk-agent-payment-queue');
    assert.equal(queueApprovalPending.queue.count, 1);
    assert.equal(queueApprovalPending.queue.filters.limit, 5);
    assert.equal(queueApprovalPending.queue.items[0].descriptor.requestId, submitted.requestId);
    assert.equal(queueApprovalPending.queue.items[0].next.route.kind, 'wallet-reapprove');
    assert.equal(queueApprovalPending.queue.items[0].next.recommendedAction, 'approve-payment');
    assert.match(
      queueApprovalPending.queue.items[0].executionPlan.command,
      /zk-agent send-token --wallet main/
    );

    const inspected = await runCliJson(
      ['payment', 'inspect', '--request-id', submitted.requestId],
      env
    );
    assert.equal(inspected.summary.lifecycleState, 'approval-pending');
    assert.equal(inspected.summary.readinessClass, 'approval-pending');
    assert.equal(inspected.summary.recommendedAction, 'approve-payment');
    assert.equal(
      inspected.nextCommand,
      'zk-agent wallet reapprove --name main --await-local'
    );

    const nextApprovalPending = await runCliJson(
      ['payment', 'next', '--request-id', submitted.requestId],
      env
    );
    assert.equal(nextApprovalPending.next.route.kind, 'wallet-reapprove');
    assert.equal(nextApprovalPending.next.recommendedAction, 'approve-payment');
    assert.equal(
      nextApprovalPending.nextCommand,
      'zk-agent wallet reapprove --name main --await-local'
    );

    const approvalMissing = await runCliJson(
      ['payment', 'approval', '--request-id', submitted.requestId],
      env
    );
    assert.equal(approvalMissing.approval.format, 'zk-agent-payment-request-approval');
    assert.equal(approvalMissing.approval.walletState, 'linked');
    assert.equal(approvalMissing.approval.approvalState, 'required');
    assert.equal(approvalMissing.approval.orchestrationStatus, 'action-required');
    assert.equal(approvalMissing.approval.recommendedAction, 'reapprove-wallet');
    assert.equal(approvalMissing.approval.route.kind, 'wallet-reapprove');
    assert.equal(
      approvalMissing.nextCommand,
      'zk-agent wallet reapprove --name main --await-local'
    );

    await saveWallet(homeDir, 'main', {
      approved: true
    });

    const approvalSynced = await runCliJson(
      ['payment', 'sync-approval', '--request-id', submitted.requestId],
      env
    );
    assert.equal(approvalSynced.sync.applied, true);
    assert.equal(approvalSynced.sync.action, 'marked-ready');
    assert.equal(approvalSynced.sync.previousStatus, 'approval_pending');
    assert.equal(approvalSynced.sync.nextStatus, 'ready');
    assert.equal(approvalSynced.paymentRequest.settlement.status, 'ready');
    assert.equal(approvalSynced.paymentRequest.history.at(-1).type, 'approval-satisfied');
    assert.equal(approvalSynced.approval.approvalState, 'satisfied');
    assert.equal(approvalSynced.approval.localExecutionReady, false);
    assert.equal(approvalSynced.approval.recommendedAction, 'attach-signer');
    assert.equal(approvalSynced.approval.route.kind, 'wallet-attach-signer');
    assert.equal(
      approvalSynced.nextCommand,
      'zk-agent wallet signer attach --name main --private-key <hex>'
    );

    const nextNeedsSigner = await runCliJson(
      ['payment', 'next', '--request-id', submitted.requestId],
      env
    );
    assert.equal(nextNeedsSigner.next.route.kind, 'wallet-attach-signer');
    assert.equal(nextNeedsSigner.next.recommendedAction, 'attach-signer');
    assert.equal(
      nextNeedsSigner.nextCommand,
      'zk-agent wallet signer attach --name main --private-key <hex>'
    );

    const inspectNeedsSigner = await runCliJson(
      ['payment', 'inspect', '--request-id', submitted.requestId],
      env
    );
    assert.equal(inspectNeedsSigner.summary.lifecycleState, 'ready-to-execute');
    assert.equal(inspectNeedsSigner.summary.recommendedAction, 'execute-payment');
    assert.equal(inspectNeedsSigner.next.route.kind, 'wallet-attach-signer');
    assert.equal(inspectNeedsSigner.next.recommendedAction, 'attach-signer');
    assert.equal(
      inspectNeedsSigner.nextCommand,
      'zk-agent wallet signer attach --name main --private-key <hex>'
    );

    const approvalSatisfiedHistory = await runCliJson(
      [
        'payment',
        'history',
        '--request-id',
        submitted.requestId,
        '--type',
        'approval-satisfied',
        '--status',
        'ready'
      ],
      env
    );
    assert.equal(approvalSatisfiedHistory.count, 1);
    assert.equal(approvalSatisfiedHistory.filters.type, 'approval-satisfied');
    assert.equal(approvalSatisfiedHistory.history[0].type, 'approval-satisfied');

    await saveWallet(homeDir, 'main', {
      approved: true,
      signer: true
    });

    const approvalReady = await runCliJson(
      ['payment', 'approval', '--request-id', submitted.requestId],
      env
    );
    assert.equal(approvalReady.approval.approvalState, 'satisfied');
    assert.equal(approvalReady.approval.localExecutionReady, true);
    assert.equal(approvalReady.approval.recommendedAction, 'continue-payment');
    assert.equal(approvalReady.approval.route.kind, 'payment-next');
    assert.equal(
      approvalReady.nextCommand,
      `zk-agent payment next --request-id ${submitted.requestId}`
    );

    const nextReady = await runCliJson(
      ['payment', 'next', '--request-id', submitted.requestId],
      env
    );
    assert.equal(nextReady.next.route.kind, 'execute');
    assert.equal(nextReady.next.recommendedAction, 'execute-payment');
    assert.match(nextReady.nextCommand, /zk-agent send-token --wallet main/);

    const approvalPendingUpdated = await runCliJson(
      [
        'payment',
        'set-status',
        '--request-id',
        submitted.requestId,
        '--status',
        'approval_pending',
        '--note',
        'awaiting manual approval'
      ],
      env
    );
    assert.equal(approvalPendingUpdated.paymentRequest.history.at(-1).type, 'approval-pending');

    const approvalPendingHistory = await runCliJson(
      [
        'payment',
        'history',
        '--request-id',
        submitted.requestId,
        '--type',
        'approval-pending',
        '--status',
        'approval_pending'
      ],
      env
    );
    assert.equal(approvalPendingHistory.count, 1);
    assert.equal(approvalPendingHistory.filters.type, 'approval-pending');
    assert.equal(approvalPendingHistory.filters.status, 'approval_pending');

    const failed = await runCliJson(
      [
        'payment',
        'set-status',
        '--request-id',
        submitted.requestId,
        '--status',
        'failed',
        '--note',
        'bridge router rejected the quote'
      ],
      env
    );
    assert.equal(failed.paymentRequest.settlement.status, 'failed');
    assert.equal(failed.paymentRequest.history.at(-1).type, 'failed');

    const failedHistory = await runCliJson(
      [
        'payment',
        'history',
        '--request-id',
        submitted.requestId,
        '--type',
        'failed',
        '--status',
        'failed'
      ],
      env
    );
    assert.equal(failedHistory.count, 1);
    assert.equal(failedHistory.filters.type, 'failed');
    assert.equal(failedHistory.filters.status, 'failed');

    const failedInspect = await runCliJson(
      ['payment', 'inspect', '--request-id', submitted.requestId],
      env
    );
    assert.equal(failedInspect.summary.lifecycleState, 'failed');
    assert.equal(failedInspect.summary.readinessClass, 'retryable');
    assert.equal(failedInspect.summary.recommendedAction, 'retry-payment');
    assert.equal(
      failedInspect.nextCommand,
      `zk-agent payment set-status --request-id ${submitted.requestId} --status ready`
    );

    const nextFailed = await runCliJson(
      ['payment', 'next', '--request-id', submitted.requestId],
      env
    );
    assert.equal(nextFailed.next.route.kind, 'set-status');
    assert.equal(nextFailed.next.route.status, 'ready');

    const expired = await runCliJson(
      [
        'payment',
        'set-status',
        '--request-id',
        submitted.requestId,
        '--status',
        'expired',
        '--note',
        'request timed out'
      ],
      env
    );
    assert.equal(expired.paymentRequest.settlement.status, 'expired');
    assert.equal(expired.paymentRequest.history.at(-1).type, 'expired');

    const expiredHistory = await runCliJson(
      [
        'payment',
        'history',
        '--request-id',
        submitted.requestId,
        '--type',
        'expired',
        '--status',
        'expired'
      ],
      env
    );
    assert.equal(expiredHistory.count, 1);
    assert.equal(expiredHistory.filters.type, 'expired');
    assert.equal(expiredHistory.filters.status, 'expired');

    const nextExpired = await runCliJson(
      ['payment', 'next', '--request-id', submitted.requestId],
      env
    );
    assert.equal(nextExpired.next.route.kind, 'set-status');
    assert.equal(nextExpired.next.route.status, 'draft');

    const reconciled = await runCliJson(
      [
        'payment',
        'reconcile',
        '--request-id',
        submitted.requestId,
        '--status',
        'ready',
        '--note',
        'approval confirmed out of band'
      ],
      env
    );
    assert.equal(reconciled.settlement.status, 'ready');
    assert.equal(reconciled.settlement.latestEventType, 'reconciled');
    assert.equal(reconciled.next.route.kind, 'execute');
    assert.match(reconciled.nextCommand, /zk-agent send-token --wallet main/);

    const reconciledHistory = await runCliJson(
      [
        'payment',
        'history',
        '--request-id',
        submitted.requestId,
        '--type',
        'reconciled',
        '--status',
        'ready'
      ],
      env
    );
    assert.equal(reconciledHistory.count, 1);
    assert.equal(reconciledHistory.filters.type, 'reconciled');
    assert.equal(reconciledHistory.filters.status, 'ready');

    const help = await runCliText(['payment', '--help'], env);
    assert.match(help, /Agent Pay public shell:/);
    assert.match(help, /`submit`: capture one request through the compact local-first ingress surface/);
    assert.match(help, /`workspace`: review the cross-request operator view/);
    assert.match(help, /`handoff`: export one stable single-request integration bundle/);
    assert.match(help, /`feed`: export the stable cross-request batch view/);
    assert.match(help, /If you only remember one route: submit -> payment next -> approval -> workspace -> handoff -> feed/);
    assert.match(help, /Payment request surface:/);
    assert.match(help, /Use this layer when execution is not the whole story and you need request capture, follow-up, sharing, reporting, or approval repair around the write path/);
    assert.match(help, /Use `pay` when the wallet is ready and the goal is "send value now"/);
    assert.match(help, /Use `payment` when you need a durable local request and follow-up surface before or after execution/);
    assert.match(help, /Use `suite` when wallet readiness is already clear but the question is still broader than one request surface/);
    assert.match(help, /`pay` is the public shortcut; `workflow pay` remains the scoped workflow form/);
    assert.match(help, /`payment` does not replace the write path; it surrounds `pay`, `workflow pay`, and `send-token` with request state, exports, and repair guidance/);
    assert.match(help, /`submit` is the compact ingress write surface; `create` remains the lower-level local record primitive/);
    assert.match(help, /`workspace` is the product-style cross-request workspace that packages dashboard, queue, report, and feed into one public surface/);
    assert.match(help, /`dashboard` is the cross-request dashboard summary above the local report and queue primitives/);
    assert.match(help, /`feed` is the integration-ready cross-request batch feed for external dashboards, agents, or backend ingestion/);
    assert.match(help, /`handoff` is the integration-ready single-request bundle for external dashboards, agents, or backend ingestion/);
    assert.match(help, /`parties` is the stable request parties model with separate local and share-safe payer views/);
    assert.match(help, /`share` is the payee-facing, share-safe request view that hides local wallet linkage and execution preferences/);
    assert.match(help, /zk-agent submit --wallet main --to <address> --amount <amount>/);
    assert.match(help, /zk-agent workspace/);
    assert.match(help, /zk-agent payment dashboard/);
    assert.match(help, /zk-agent feed/);
    assert.match(help, /zk-agent handoff --request-id <id>/);
    assert.match(
      help,
      /`payment publish` turns those same exports into one static bundle that can be hosted by the operator\./
    );
    assert.match(
      help,
      /`payment serve` turns that same bundle into the current operator-controlled hosted preview\./
    );
    assert.match(
      help,
      /The next hosted step is to keep that served bundle stable behind one externally reachable operator URL before claiming a multi-tenant control plane\./
    );
    assert.match(help, /zk-agent payment queue/);
    assert.match(help, /zk-agent payment report/);
    assert.match(help, /zk-agent approval --request-id <id>/);
    assert.match(help, /zk-agent payment sync-approval --request-id <id>/);
    assert.match(help, /`suite`: I still need the packaged catalog across requests, discovery, funding, paymaster, and remote recovery\./);
    assert.match(help, /pay`, `workflow pay`, and `send-token` still execute the transfer; `payment` stores the request record and status lifecycle around them/);
    assert.match(help, /zk-agent payment create --wallet main --to <address> --amount <amount>/);
    assert.match(help, /zk-agent payment next --request-id <id>/);
    assert.match(help, /zk-agent payment inspect --request-id <id>/);
    assert.match(help, /zk-agent payment intent --request-id <id>/);
    assert.match(help, /zk-agent handoff --request-id <id>/);
    assert.match(help, /zk-agent payment handoff --request-id <id>/);
    assert.match(help, /zk-agent payment parties --request-id <id>/);
    assert.match(help, /zk-agent payment describe --request-id <id>/);
    assert.match(help, /zk-agent payment share --request-id <id>/);
    assert.match(help, /zk-agent payment execution --request-id <id>/);
    assert.match(help, /zk-agent payment quote --request-id <id>/);
    assert.match(help, /zk-agent payment refresh-quote --request-id <id>/);
    assert.match(help, /zk-agent payment settlement --request-id <id>/);
    assert.match(help, /zk-agent payment reconcile --request-id <id> --status <status>/);
    assert.match(help, /zk-agent payment history --request-id <id>/);
    assert.match(help, /zk-agent payment set-status --request-id <id> --status approval_pending/);
    assert.match(help, /zk-agent payment set-status --request-id <id> --status paid --tx-hash <tx-hash>/);
    assert.match(help, /zk-agent payment set-status --request-id <id> --status failed --note <reason>/);
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});

test('wallet rename keeps Agent Pay request records aligned with the renamed wallet', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-payment-rename-cli-'));

  try {
    await saveWallet(homeDir, 'rename-source');
    const env = createCliEnv(homeDir);

    const created = await runCliJson(
      [
        'payment',
        'create',
        '--wallet',
        'rename-source',
        '--to',
        '0x3333333333333333333333333333333333333333',
        '--amount',
        '0.01'
      ],
      env
    );

    const renamed = await runCliJson(
      ['wallet', 'rename', '--name', 'rename-source', '--new-name', 'rename-target'],
      env
    );
    assert.deepEqual(renamed.updatedPaymentRequestIds, [created.paymentRequest.requestId]);

    const agentPayStorage = await loadAgentPayStorage(homeDir);
    const stored = await agentPayStorage.loadPaymentRequest(created.paymentRequest.requestId);
    assert.equal(stored.walletId, created.paymentRequest.walletId);
    assert.equal(stored.walletName, 'rename-target');
    assert.equal(stored.payer.walletId, created.paymentRequest.walletId);
    assert.equal(stored.payer.walletName, 'rename-target');
  } finally {
    await rm(homeDir, { recursive: true, force: true });
  }
});
