import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { collectBaseline, inspectNetwork, parseArgs, READ_METHODS, selectPublicConfig } from './testnet-baseline.mjs';

const wallet = `0x${'11'.repeat(20)}`;
const token = `0x${'22'.repeat(20)}`;
const secret = 'DO_NOT_LEAK_PRIVATE_TEST_SENTINEL';
const config = {
  ZKSYNC_SEPOLIA_WALLET_ADDRESS: wallet,
  ZKSYNC_SEPOLIA_RPC_URL: `https://era.invalid/rpc/${secret}`,
  ZKSYNC_ERA_TESTNET_RPC_URL: `https://era.invalid/current/${secret}`,
  ETHEREUM_SEPOLIA_RPC_URL: `https://l1.invalid/rpc/${secret}`
};
const hash = `0x${'aa'.repeat(32)}`;
const word = (value) => BigInt(value).toString(16).padStart(64, '0');

function fixture({ chainId = '0x138', chainSequence, balance = '0x1', hasCode = false,
  reorg = false, changeNumber = false, rpcFailure, rawResponse, httpStatus = 200, transportFailure = false } = {}) {
  const calls = [];
  let blocks = 0;
  let identities = 0;
  return {
    calls,
    async fetchImpl(_url, init) {
      const payload = JSON.parse(init.body);
      calls.push(payload);
      assert.ok(READ_METHODS.includes(payload.method), `unexpected method ${payload.method}`);
      assert.equal(init.redirect, 'error');
      assert.ok(init.signal instanceof AbortSignal);
      if (transportFailure) throw new Error(secret);
      if (rawResponse) return new Response(rawResponse(payload), { status: httpStatus });
      if (rpcFailure) return Response.json({ jsonrpc: '2.0', id: payload.id, error: { code: -32000, message: secret, data: config.ZKSYNC_SEPOLIA_RPC_URL } });
      let result;
      switch (payload.method) {
        case 'eth_chainId': result = chainSequence?.[identities++] ?? chainId; break;
        case 'eth_blockNumber': result = '0x10'; break;
        case 'eth_getBlockByNumber':
          result = { number: changeNumber ? '0x11' : '0x10',
            hash: reorg && blocks++ > 0 ? `0x${'bb'.repeat(32)}` : hash, timestamp: '0x694b0000' }; break;
        case 'eth_getBalance': result = balance; break;
        case 'eth_getCode': result = hasCode ? '0x6000' : '0x'; break;
        case 'eth_gasPrice': result = '0x3b9aca00'; break;
        case 'eth_call': {
          const selector = payload.params[0].data.slice(0, 10);
          if (selector === '0x313ce567') result = `0x${word(6)}`;
          else if (selector === '0x95d89b41') result = `0x${word(32)}${word(4)}${Buffer.from('USDC').toString('hex').padEnd(64, '0')}`;
          else if (selector === '0x70a08231') result = `0x${word(59000000)}`;
          else assert.fail('Unexpected call selector');
          break;
        }
        default: assert.fail('Write or unsupported RPC');
      }
      return Response.json({ jsonrpc: '2.0', id: payload.id, result }, { status: httpStatus });
    }
  };
}
function inspect(mock, extra = {}) {
  return inspectNetwork({ config, expectedChainId: 312, rpcSource: 'ZKSYNC_SEPOLIA_RPC_URL', fetchImpl: mock.fetchImpl, ...extra });
}

test('public config ignores secrets and unrelated malformed env, with whitelisted environment overrides only', () => {
  const parsed = selectPublicConfig(`PRIVATE_KEY=${secret}\nUNRELATED="unterminated\nZKSYNC_SEPOLIA_WALLET_ADDRESS=${wallet}\nZKSYNC_SEPOLIA_RPC_URL=https://file.invalid`, {
    ZKSYNC_SEPOLIA_RPC_URL: ' https://override.invalid ', PRIVATE_KEY: secret
  });
  assert.deepEqual(parsed, { ZKSYNC_SEPOLIA_WALLET_ADDRESS: wallet, ZKSYNC_SEPOLIA_RPC_URL: 'https://override.invalid' });
  assert.ok(!JSON.stringify(parsed).includes(secret));
});

test('arguments require an explicit permitted Era testnet identity and reject write flags/duplicates', () => {
  for (const args of [[], ['--era-chain-id', '324'], ['--era-chain-id', '1'], ['--era-chain-id', '11155111'],
    ['--era-chain-id', '0312'], ['--broadcast'], ['--output'], ['--era-chain-id', '312', '--era-chain-id', '300']]) {
    assert.throws(() => parseArgs(args), { code: 'ARGUMENT_INVALID' });
  }
  assert.deepEqual(parseArgs(['--', '--era-chain-id', '312', '--output', 'report.json']), { eraChainId: '312', output: 'report.json' });
  assert.equal(parseArgs(['--help']).help, true);
});

test('network helper rejects production and unknown chain identities before any request', async () => {
  const mock = fixture();
  for (const expectedChainId of [1, 324, 31337, '312']) {
    await assert.rejects(inspect(mock, { expectedChainId }), { code: 'ARGUMENT_INVALID' });
  }
  assert.equal(mock.calls.length, 0);
});

test('identity mismatch stops before any wallet, code or token read', async () => {
  const mock = fixture();
  const result = await inspect(mock, { expectedChainId: 300 });
  assert.equal(result.error, 'CHAIN_MISMATCH');
  assert.equal(result.actualChainId, '312');
  assert.deepEqual(result.methodsUsed, ['eth_chainId']);
  assert.equal(mock.calls.length, 1);
});

test('matching identity pins reads and rechecks the chain and block hash', async () => {
  const mock = fixture();
  const result = await inspect(mock);
  assert.equal(result.status, 'observed');
  assert.equal(result.snapshotConsistency, 'rechecked');
  assert.equal(result.nativeBalance.rawWei, '1');
  assert.equal(result.block.number, '16');
  assert.equal(result.walletCode.hasCode, false);
  assert.equal(result.gasPrice.pinnedToBlock, false);
  assert.deepEqual(mock.calls.map((call) => call.method), [
    'eth_chainId', 'eth_blockNumber', 'eth_getBlockByNumber', 'eth_getBalance',
    'eth_getCode', 'eth_gasPrice', 'eth_chainId', 'eth_getBlockByNumber'
  ]);
  for (const call of mock.calls.filter((call) => ['eth_getBalance', 'eth_getCode', 'eth_getBlockByNumber'].includes(call.method))) {
    assert.ok(call.params.includes('0x10'));
  }
  assert.ok(!JSON.stringify(result).includes(secret));
});

test('300 remains a permitted explicit diagnostic identity', async () => {
  const result = await inspect(fixture({ chainId: '0x12c' }), { expectedChainId: 300 });
  assert.equal(result.status, 'observed');
  assert.equal(result.actualChainId, '300');
});

test('ERC-20 code/decimals/symbol/balance are observed at the pinned block and token aliases are deduplicated', async () => {
  const mock = fixture({ hasCode: true });
  const result = await inspect(mock, { config: { ...config, ZKSYNC_SEPOLIA_TEST_TOKEN: token, ZKSYNC_SEPOLIA_PAYMASTER_TOKEN: token },
    tokenKeys: ['ZKSYNC_SEPOLIA_TEST_TOKEN', 'ZKSYNC_SEPOLIA_PAYMASTER_TOKEN'] });
  assert.equal(result.tokens[0].balance, '59.0');
  assert.equal(result.tokens[0].symbol, 'USDC');
  assert.equal(result.tokens[0].decimals, 6);
  assert.equal(result.tokens[1].status, 'alias');
  assert.equal(mock.calls.filter((call) => call.method === 'eth_call').length, 3);
  for (const call of mock.calls.filter((call) => call.method === 'eth_call')) assert.equal(call.params[1], '0x10');
});

test('absent token code is not reported as a successful token balance', async () => {
  const mock = fixture();
  const result = await inspect(mock, { config: { ...config, ZKSYNC_SEPOLIA_TEST_TOKEN: token }, tokenKeys: ['ZKSYNC_SEPOLIA_TEST_TOKEN'] });
  assert.equal(result.tokens[0].hasCode, false);
  assert.equal(result.tokens[0].balance, undefined);
  assert.equal(mock.calls.filter((call) => call.method === 'eth_call').length, 0);
});

test('configured contract aliases share one code query and missing/invalid config is explicit', async () => {
  const mock = fixture();
  const result = await inspect(mock, { config: { ...config, A: token, B: token, BAD: secret }, contractKeys: ['A', 'B', 'MISSING', 'BAD'] });
  assert.equal(result.status, 'partial');
  assert.equal(result.contracts[2].status, 'not_configured');
  assert.equal(result.contracts[3].error, 'CONFIG_INVALID');
  assert.equal(mock.calls.filter((call) => call.method === 'eth_getCode').length, 2);
  assert.ok(!JSON.stringify(result).includes(secret));
});

for (const chainId of ['0x0138', '312', '0x', null, 312, '0x-1']) {
  test(`invalid chain quantity ${JSON.stringify(chainId)} fails closed`, async () => {
    const mock = fixture({ chainId });
    const result = await inspect(mock);
    assert.equal(result.error, 'RESPONSE_INVALID');
    assert.equal(mock.calls.length, 1);
  });
}

test('large chain ID remains an exact string without number coercion', async () => {
  const mock = fixture({ chainId: '0x20000000000001' });
  const result = await inspect(mock);
  assert.equal(result.actualChainId, '9007199254740993');
  assert.equal(result.error, 'CHAIN_MISMATCH');
});

for (const [label, options, code] of [
  ['RPC error', { rpcFailure: true }, 'RPC_FAILED'],
  ['HTTP 429', { httpStatus: 429 }, 'HTTP_FAILED'],
  ['HTTP 503', { httpStatus: 503 }, 'HTTP_FAILED'],
  ['transport', { transportFailure: true }, 'TRANSPORT_FAILED'],
  ['malformed JSON', { rawResponse: () => secret }, 'RESPONSE_INVALID'],
  ['wrong response id', { rawResponse: () => JSON.stringify({ jsonrpc: '2.0', id: 100, result: '0x138' }) }, 'RESPONSE_INVALID'],
  ['wrong response version', { rawResponse: ({ id }) => JSON.stringify({ jsonrpc: '1.0', id, result: '0x138' }) }, 'RESPONSE_INVALID']
]) {
  test(`${label} is sanitized and never retried`, async () => {
    const mock = fixture(options);
    const result = await inspect(mock);
    assert.equal(result.error, code);
    assert.equal(mock.calls.length, 1);
    assert.ok(!JSON.stringify(result).includes(secret));
    assert.ok(!JSON.stringify(result).includes('https://'));
  });
}

test('observed chain switch and block reorg invalidate the snapshot', async () => {
  for (const [options, code] of [
    [{ chainSequence: ['0x138', '0x12c'] }, 'CHAIN_MISMATCH'],
    [{ reorg: true }, 'BLOCK_CHANGED'], [{ changeNumber: true }, 'RESPONSE_INVALID']
  ]) {
    const result = await inspect(fixture(options));
    assert.equal(result.status, 'failed');
    assert.equal(result.error, code);
    assert.equal(result.snapshotConsistency, undefined);
  }
});

test('invalid wallet or endpoint causes no requests and exposes no secret', async () => {
  for (const overrides of [
    { ZKSYNC_SEPOLIA_WALLET_ADDRESS: secret },
    { ZKSYNC_SEPOLIA_RPC_URL: `http://era.invalid/${secret}` },
    { ZKSYNC_SEPOLIA_RPC_URL: `https://user:${secret}@era.invalid/` },
    { ZKSYNC_SEPOLIA_RPC_URL: secret }
  ]) {
    const mock = fixture();
    const result = await inspect(mock, { config: { ...config, ...overrides } });
    assert.equal(result.error, 'CONFIG_INVALID');
    assert.equal(mock.calls.length, 0);
    assert.ok(!JSON.stringify(result).includes(secret));
  }
});

test('registered 312 read collection never claims live agent/payment acceptance', async () => {
  const era = fixture({ balance: '0x0' });
  const l1 = fixture({ chainId: '0xaa36a7' });
  const fullConfig = Object.fromEntries([...Object.keys(config), 'ZKSYNC_ERA_TESTNET_TEST_TOKEN',
    'ZKSYNC_ERA_TESTNET_PAYMASTER_ADDRESS'].map((key) => [key, config[key] ?? token]));
  const report = await collectBaseline(fullConfig, 312, {
    fetchImpl: (url, init) => (url.hostname === 'l1.invalid' ? l1 : era).fetchImpl(url, init)
  });
  assert.equal(report.collectionOk, true);
  assert.equal(report.productRegistry.chainId, 312);
  assert.equal(report.productRegistry.chain, 'zksync-era-testnet');
  assert.equal(report.productRegistry.selectedEraIdentitySupported, true);
  assert.equal(report.productAcceptance, 'not-established');
  assert.equal(report.paymentAcceptance, 'not-established');
  assert.ok(!report.blockers.includes('ERA_PRODUCT_CHAIN_UNSUPPORTED'));
  for (const blocker of ['ERA_CONFIGURED_ADDRESS_HAS_NO_NATIVE_GAS',
    'ERA_CONFIGURED_TOKEN_CODE_MISSING', 'ERA_CONFIGURED_APP_CODE_MISSING', 'LIVE_PAYMENT_NOT_VERIFIED']) {
    assert.ok(report.blockers.includes(blocker));
  }
  assert.equal(report.safety.transactionsBroadcast, 0);
  assert.equal(report.safety.privateKeyLoaded, false);
  assert.ok(!JSON.stringify(report).includes(secret));
});

test('CLI help/bad arguments/missing config use isolated storage and produce no side effects', () => {
  const root = mkdtempSync(join(tmpdir(), 'zk-testnet-baseline-'));
  const script = fileURLToPath(new URL('./testnet-baseline.mjs', import.meta.url));
  try {
    writeFileSync(join(root, '.env'), `PRIVATE_KEY=${secret}\n`);
    const before = readdirSync(root);
    for (const args of [['--help'], ['--era-chain-id', '324'], ['--era-chain-id', '312']]) {
      const result = spawnSync(process.execPath, [script, ...args], { cwd: root,
        env: { PATH: process.env.PATH, HOME: root }, encoding: 'utf8', timeout: 5000 });
      assert.equal(result.status, args[0] === '--help' ? 0 : 1, result.stderr);
      assert.equal(result.stderr, '');
      assert.ok(!result.stdout.includes(secret));
      assert.deepEqual(readdirSync(root), before);
      assert.equal(readFileSync(join(root, '.env'), 'utf8'), `PRIVATE_KEY=${secret}\n`);
      if (args[1] === '312') {
        const report = JSON.parse(result.stdout);
        assert.equal(report.collectionOk, false);
        assert.equal(report.networks.eraTestnet.requestsSent, 0);
      }
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});


test('CLI writes a sanitized diagnostic but refuses to overwrite an existing report', () => {
  const root = mkdtempSync(join(tmpdir(), 'zk-testnet-baseline-output-'));
  const scriptUrl = new URL('./testnet-baseline.mjs', import.meta.url).href;
  const output = join(root, 'report.json');
  const harness = `
    globalThis.fetch = async (url, init) => {
      const p = JSON.parse(init.body);
      const results = {
        eth_chainId: url.hostname === 'l1.invalid' ? '0xaa36a7' : '0x138',
        eth_blockNumber: '0x10', eth_getBalance: '0x0', eth_getCode: '0x', eth_gasPrice: '0x1',
        eth_getBlockByNumber: { number: '0x10', hash: ${JSON.stringify(hash)}, timestamp: '0x694b0000' }
      };
      if (!Object.hasOwn(results, p.method)) throw new Error('Unexpected RPC');
      return Response.json({jsonrpc:'2.0', id:p.id, result:results[p.method]});
    };
    const { main } = await import(${JSON.stringify(scriptUrl)});
    await main(['--era-chain-id', '312', '--output', ${JSON.stringify(output)}]).catch(error => {
      console.log(JSON.stringify({error:error.code})); process.exitCode = 1;
    });
  `;
  try {
    writeFileSync(join(root, '.env'), Object.entries({ ...config, PRIVATE_KEY: secret }).map(([k, v]) => `${k}=${v}`).join('\n'));
    const run = () => spawnSync(process.execPath, ['--input-type=module', '-e', harness], {
      cwd: root, env: { PATH: process.env.PATH, HOME: root }, encoding: 'utf8', timeout: 5000
    });
    const first = run();
    assert.equal(first.status, 0, first.stderr);
    const saved = readFileSync(output, 'utf8');
    assert.equal(saved, first.stdout);
    assert.ok(!saved.includes(secret));
    assert.equal(JSON.parse(saved).collectionOk, true);
    assert.equal(JSON.parse(saved).paymentAcceptance, 'not-established');
    const second = run();
    assert.equal(second.status, 1, second.stderr);
    assert.deepEqual(JSON.parse(second.stdout), { error: 'OUTPUT_WRITE_FAILED' });
    assert.equal(readFileSync(output, 'utf8'), saved);
    assert.deepEqual(readdirSync(root).sort(), ['.env', 'report.json']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('312 baseline never inherits legacy RPC, token or deployment fields', async () => {
  const oldConfig = { ZKSYNC_SEPOLIA_WALLET_ADDRESS: wallet,
    ZKSYNC_SEPOLIA_RPC_URL: 'https://legacy.invalid/', ETHEREUM_SEPOLIA_RPC_URL: 'https://l1.invalid/',
    ZKSYNC_SEPOLIA_TEST_TOKEN: token, ZKSYNC_SEPOLIA_PAYMASTER_ADDRESS: token,
    ZKSYNC_SWAP_ROUTER_ADDRESS: token };
  const hosts = [];
  const era = fixture();
  const l1 = fixture({ chainId: '0xaa36a7' });
  const result = await collectBaseline(oldConfig, 312, { fetchImpl: (url, init) => {
    hosts.push(url.hostname);
    assert.notEqual(url.hostname, 'legacy.invalid');
    return (url.hostname === 'l1.invalid' ? l1 : era).fetchImpl(url, init);
  } });
  assert.equal(result.collectionOk, true);
  assert.equal(result.networks.eraTestnet.rpcConfigurationSource, 'builtin-network-default');
  assert.ok(hosts.includes('rpc.zksync-era-testnet.zksync.dev'));
  assert.ok(result.networks.eraTestnet.tokens.every(item => item.status === 'not_configured'));
  assert.ok(result.networks.eraTestnet.contracts.every(item => item.status === 'not_configured'));
  assert.ok(!JSON.stringify(result).includes(token));
  assert.equal(result.safety.walletSource, 'ZKSYNC_SEPOLIA_WALLET_ADDRESS');
});
