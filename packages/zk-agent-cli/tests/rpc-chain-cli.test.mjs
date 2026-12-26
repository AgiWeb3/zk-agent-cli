import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const loader = require.resolve('tsx');
const target = `0x${'11'.repeat(20)}`;

async function runWithRpc(chainResult, args, rpcError = false, httpStatus = 200) {
  const directory = await mkdtemp(resolve(tmpdir(), 'zk-agent-rpc-chain-'));
  const calls = [];
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const request = JSON.parse(body);
    function response(item) {
      calls.push(item.method);
      if (item.method === 'eth_chainId') return rpcError
        ? { jsonrpc: '2.0', id: item.id, error: { code: -32000, message: 'private-rpc-sentinel' } }
        : { jsonrpc: '2.0', id: item.id, result: chainResult };
      if (item.method === 'eth_call') return { jsonrpc: '2.0', id: item.id, result: '0x1234' };
      return { jsonrpc: '2.0', id: item.id, error: { code: -32601, message: 'Unexpected test method' } };
    }
    res.writeHead(httpStatus, { 'content-type': 'application/json' }).end(JSON.stringify(Array.isArray(request) ? request.map(response) : response(request)));
  });
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const rpcUrl = `http://127.0.0.1:${server.address().port}/private-endpoint-sentinel`;
    let stdout, stderr, exitCode = 0;
    try {
      ({ stdout, stderr } = await promisify(execFile)(process.execPath,
        ['--import', loader, resolve(root, 'src/index.ts'), ...args],
        { cwd: directory, timeout: 20000, maxBuffer: 150000, env: { ...process.env,
          HOME: directory, ZK_AGENT_STORAGE_DIR: resolve(directory, 'storage'), ZK_AGENT_ENFORCE_TEST_STORAGE: '1',
          ZKSYNC_SEPOLIA_RPC_URL: rpcUrl, ZKSYNC_ERA_RPC_URL: rpcUrl, ZKSYNC_ERA_TESTNET_RPC_URL: rpcUrl } }));
    } catch (error) {
      if (error.killed) throw new Error(`CLI did not exit after RPC validation failure; observed ${calls.length} requests`);
      ({ stdout, stderr } = error);
      exitCode = error.code;
    }
    assert.doesNotMatch(stdout + stderr, /private-rpc-sentinel|private-endpoint-sentinel/);
    assert.equal(stderr, '');
    const entries = await readdir(resolve(directory, 'storage')).catch(error => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    assert.deepEqual(entries, []);
    return { exitCode, result: JSON.parse(stdout), calls };
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await rm(directory, { recursive: true, force: true });
  }
}

const readArgs = ['call', '--mode', 'read', '--chain', 'zksync-sepolia', '--to', target, '--data', '0x'];
for (const format of [['--json'], ['--format', 'json']]) {
  test(`real CLI ${format.join(' ')} rejects RPC 312 with a structured error before eth_call`, async () => {
    const { exitCode, result, calls } = await runWithRpc('0x138', [...format, ...readArgs]);
    assert.equal(exitCode, 1);
    assert.equal(result.ok, false);
    assert.equal(result.code, 'RPC_CHAIN_MISMATCH');
    assert.deepEqual(result.details, { chain: 'zksync-sepolia', expectedChainId: 300, actualChainId: '312' });
    assert.deepEqual(calls, ['eth_chainId']);
  });
}

test('real CLI keeps matching-network read output unchanged', async () => {
  const { exitCode, result, calls } = await runWithRpc('0x12c', ['--json', ...readArgs]);
  assert.equal(exitCode, 0);
  assert.equal(result.ok, true);
  assert.equal(result.chainId, 300);
  assert.equal(result.result, '0x1234');
  assert.ok(calls.includes('eth_call'));
  assert.ok(calls.every(method => ['eth_chainId', 'eth_call'].includes(method)));
});

for (const [raw, errorCode, rpcError] of [['0x012c', 'RPC_CHAIN_INVALID', false], [null, 'RPC_CHAIN_QUERY_FAILED', true]]) {
  test(`real CLI ${errorCode} is sanitized and exits without background retry output`, async () => {
    const { exitCode, result, calls } = await runWithRpc(raw, ['--json', ...readArgs], rpcError);
    assert.equal(exitCode, 1);
    assert.equal(result.ok, false);
    assert.equal(result.code, errorCode);
    assert.deepEqual(calls, ['eth_chainId']);
  });
}

test('real CLI unsupported Ethereum Sepolia read key still fails without RPC', async () => {
  const { exitCode, result, calls } = await runWithRpc('0xaa36a7', ['--json', ...readArgs.map(value => value === 'zksync-sepolia' ? 'ethereum-sepolia' : value)]);
  assert.equal(exitCode, 1);
  assert.equal(result.ok, false);
  assert.match(result.error, /Unknown chain/);
  assert.deepEqual(calls, []);
});

for (const status of [429, 503]) {
  test(`real CLI HTTP ${status} fails once without SDK discovery or throttle retries`, async () => {
    const { exitCode, result, calls } = await runWithRpc('0x12c', ['--json', ...readArgs], false, status);
    assert.equal(exitCode, 1);
    assert.equal(result.ok, false);
    assert.equal(result.code, 'RPC_CHAIN_QUERY_FAILED');
    assert.deepEqual(calls, ['eth_chainId']);
  });
}


for (const chainResult of ['0x138', '0x12c']) {
  test(`new Era Testnet CLI read with RPC ${chainResult} retains explicit 312 identity`, async () => {
    const args = ['--json', ...readArgs.map(value => value === 'zksync-sepolia' ? 'zksync-era-testnet' : value)];
    const { exitCode, result, calls } = await runWithRpc(chainResult, args);
    if (chainResult === '0x138') {
      assert.equal(exitCode, 0);
      assert.equal(result.ok, true);
      assert.equal(result.chain, 'zksync-era-testnet');
      assert.equal(result.chainId, 312);
      assert.ok(calls.includes('eth_call'));
    } else {
      assert.equal(exitCode, 1);
      assert.equal(result.code, 'RPC_CHAIN_MISMATCH');
      assert.deepEqual(result.details, { chain: 'zksync-era-testnet', expectedChainId: 312, actualChainId: '300' });
      assert.deepEqual(calls, ['eth_chainId']);
    }
  });
}
