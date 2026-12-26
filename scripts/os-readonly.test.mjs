import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { OS_PREVIEW, READ_METHODS, parseArgs, probeOs } from './os-readonly.mjs';

const secret = 'DO_NOT_LEAK_OS_PROBE_SENTINEL';
const blockHash = `0x${'aa'.repeat(32)}`;
const chainHex = `0x${OS_PREVIEW.chainId.toString(16)}`;

function fixture({ chainId = chainHex, chainSequence, reorg = false, changeNumber = false,
  changeTimestamp = false, baseFee = '0x1', gasPrice = '0x2', blockNumber = '0x10',
  rawResponse, rpcFailure = false, transportFailure = false, httpStatus = 200 } = {}) {
  const calls = [];
  let identities = 0;
  let blocks = 0;
  return { calls, async fetchImpl(url, init) {
    assert.equal(url, OS_PREVIEW.rpcUrl);
    const request = JSON.parse(init.body);
    calls.push(request);
    assert.ok(READ_METHODS.includes(request.method));
    assert.equal(init.redirect, 'error');
    assert.ok(init.signal instanceof AbortSignal);
    if (transportFailure) throw Object.assign(new Error(secret), { code: secret });
    if (rawResponse) return new Response(rawResponse(request), { status: httpStatus });
    if (rpcFailure) return Response.json({ jsonrpc: '2.0', id: request.id,
      error: { code: -32000, message: secret, data: secret } });
    let result;
    switch (request.method) {
      case 'eth_chainId': result = chainSequence?.[identities++] ?? chainId; break;
      case 'eth_blockNumber': result = blockNumber; break;
      case 'eth_gasPrice': result = gasPrice; break;
      case 'eth_getBlockByNumber': {
        assert.deepEqual(request.params, [blockNumber, false]);
        const changed = blocks++ > 0;
        result = { number: changeNumber ? '0x11' : blockNumber,
          hash: reorg && changed ? `0x${'bb'.repeat(32)}` : blockHash,
          timestamp: changeTimestamp && changed ? '0x11' : '0x10', baseFeePerGas: baseFee };
        break;
      }
      default: assert.fail('Unexpected or write RPC');
    }
    return Response.json({ jsonrpc: '2.0', id: request.id, result }, { status: httpStatus });
  } };
}

function probe(mock) { return probeOs({ expectedChainId: OS_PREVIEW.chainId, fetchImpl: mock.fetchImpl }); }
function unaccepted(report) {
  assert.deepEqual(report.acceptance, { networkRegistered: false, vmVerified: false,
    paymentVerified: false, writable: false, delegationValidated: false,
    finality: 'not-assessed', resubmissionAllowed: false });
  assert.ok(report.requestsSent <= 6);
  assert.ok(!JSON.stringify(report).includes(secret));
}

test('requires explicit preview identity and rejects write, key, legacy and RPC override flags', () => {
  for (const args of [[], ['--chain-id', '312'], ['--chain-id', '300'], ['--chain-id', '324'],
    ['--chain-id', '1'], ['--chain-id', '08022833'], ['--chain-id'], ['--broadcast'],
    ['--private-key', secret], ['--rpc-url', `https://${secret}.invalid`],
    ['--chain-id', '8022833', '--chain-id', '8022833'], ['--output', 'one', '--output', 'two']]) {
    assert.throws(() => parseArgs(args), { code: 'ARGUMENT_INVALID' });
  }
  assert.deepEqual(parseArgs(['--', '--chain-id', '8022833', '--output', 'new.json']), {
    chainId: '8022833', output: 'new.json'
  });
  assert.equal(parseArgs(['--help']).help, true);
});

test('helper rejects non-preview identities before issuing any request', async () => {
  const mock = fixture();
  for (const expectedChainId of [1, 300, 312, 324, 11155111, '8022833', undefined]) {
    await assert.rejects(probeOs({ expectedChainId, fetchImpl: mock.fetchImpl }), { code: 'ARGUMENT_INVALID' });
  }
  assert.equal(mock.calls.length, 0);
});

test('matching identity pins and rechecks the block but does not validate VM, payments or writes', async () => {
  const mock = fixture();
  const report = await probe(mock);
  assert.equal(report.collectionOk, true);
  assert.equal(report.actualChainId, '8022833');
  assert.equal(report.requestsSent, 6);
  assert.equal(report.snapshotConsistency, 'rechecked');
  assert.deepEqual(report.block, { number: '16', hash: blockHash, timestampSeconds: '16', baseFeePerGasWei: '1' });
  assert.equal(report.gasPriceWei, '2');
  assert.deepEqual(report.methodsUsed, READ_METHODS);
  assert.deepEqual(mock.calls.map(({ method }) => method), [
    'eth_chainId', 'eth_blockNumber', 'eth_getBlockByNumber', 'eth_gasPrice', 'eth_chainId', 'eth_getBlockByNumber'
  ]);
  unaccepted(report);
});

for (const chainId of ['0x1', '0x12c', '0x138', '0x144']) {
  test(`mismatched chain ${chainId} stops after the identity read`, async () => {
    const mock = fixture({ chainId });
    const report = await probe(mock);
    assert.equal(report.collectionOk, false);
    assert.equal(report.error, 'CHAIN_MISMATCH');
    assert.equal(mock.calls.length, 1);
    assert.equal(report.block, undefined);
    unaccepted(report);
  });
}

for (const options of [{ chainSequence: [chainHex, '0x138'] }, { reorg: true },
  { changeNumber: true }, { changeTimestamp: true }]) {
  test(`chain/block inconsistency is not a successful snapshot: ${JSON.stringify(options)}`, async () => {
    const mock = fixture(options);
    const report = await probe(mock);
    assert.equal(report.collectionOk, false);
    assert.ok(['CHAIN_MISMATCH', 'BLOCK_CHANGED', 'RESPONSE_INVALID'].includes(report.error));
    unaccepted(report);
  });
}

for (const [options, error] of [
  [{ transportFailure: true }, 'TRANSPORT_FAILED'], [{ rpcFailure: true }, 'RPC_FAILED'],
  [{ httpStatus: 429 }, 'HTTP_FAILED'], [{ httpStatus: 503 }, 'HTTP_FAILED'],
  [{ rawResponse: () => secret }, 'RESPONSE_INVALID'],
  [{ rawResponse: (req) => JSON.stringify({ jsonrpc: '1.0', id: req.id, result: chainHex }) }, 'RESPONSE_INVALID'],
  [{ rawResponse: () => JSON.stringify({ jsonrpc: '2.0', id: 99, result: chainHex }) }, 'RESPONSE_INVALID'],
  [{ rawResponse: () => JSON.stringify([]) }, 'RESPONSE_INVALID'],
  [{ rawResponse: (req) => JSON.stringify({ jsonrpc: '2.0', id: req.id }) }, 'RESPONSE_INVALID']
]) {
  test(`RPC failure is bounded, sanitized and never retried: ${error} ${JSON.stringify(options)}`, async () => {
    const mock = fixture(options);
    const report = await probe(mock);
    assert.equal(report.collectionOk, false);
    assert.equal(report.error, error);
    assert.equal(mock.calls.length, 1);
    unaccepted(report);
  });
}

for (const chainId of ['0x07a6b31', 8022833, null, '8022833', '0x', `0x${'f'.repeat(65)}`]) {
  test(`invalid chain quantity fails closed: ${chainId}`, async () => {
    const report = await probe(fixture({ chainId }));
    assert.equal(report.collectionOk, false);
    assert.equal(report.error, 'RESPONSE_INVALID');
    unaccepted(report);
  });
}

for (const options of [{ baseFee: null }, { baseFee: '0x00' }, { gasPrice: '-1' }, { blockNumber: '0x00' }]) {
  test(`invalid block/fee quantity fails closed: ${JSON.stringify(options)}`, async () => {
    const report = await probe(fixture(options));
    assert.equal(report.collectionOk, false);
    assert.equal(report.error, 'RESPONSE_INVALID');
    unaccepted(report);
  });
}

test('missing base fee is recorded as unknown, not invented or evidence of EIP1559 writes', async () => {
  // This response deliberately omits the optional fee field.
  const mock = fixture({ rawResponse: (req) => JSON.stringify({ jsonrpc: '2.0', id: req.id,
    result: req.method === 'eth_chainId' ? chainHex : req.method === 'eth_getBlockByNumber'
      ? { number: '0x10', hash: blockHash, timestamp: '0x10' } : '0x10' }) });
  const withoutBaseFee = await probe(mock);
  assert.equal(withoutBaseFee.collectionOk, true);
  assert.equal(withoutBaseFee.block.baseFeePerGasWei, null);
  unaccepted(withoutBaseFee);
});

test('CLI ignores env/config/wallet state, uses no real network and writes exclusive evidence', () => {
  const dir = mkdtempSync(join(tmpdir(), 'zk-os-readonly-'));
  const script = fileURLToPath(new URL('./os-readonly.mjs', import.meta.url));
  try {
    writeFileSync(join(dir, '.env'), `PRIVATE_KEY=${secret}\nUNRELATED="unterminated\nZKSYNC_ERA_RPC_URL=https://${secret}.invalid\n`);
    writeFileSync(join(dir, 'config.json'), secret);
    const hook = join(dir, 'offline-hook.mjs');
    writeFileSync(hook, `globalThis.fetch = async (url, init) => {
      if (url !== ${JSON.stringify(OS_PREVIEW.rpcUrl)}) throw new Error(${JSON.stringify(secret)});
      const p = JSON.parse(init.body);
      const result = p.method === 'eth_chainId' ? ${JSON.stringify(chainHex)} :
        p.method === 'eth_getBlockByNumber' ? { number:'0x10', hash:${JSON.stringify(blockHash)}, timestamp:'0x10' } :
        ['eth_blockNumber','eth_gasPrice'].includes(p.method) ? '0x10' : null;
      if (result === null) throw new Error('Write RPC denied');
      return Response.json({jsonrpc:'2.0', id:p.id, result});
    };`);
    const env = { PATH: process.env.PATH, HOME: dir, ZK_AGENT_STORAGE_DIR: dir,
      ZKSYNC_ERA_RPC_URL: `https://${secret}.invalid`, ZKSYNC_OS_RPC_URL: secret };
    const run = (args) => spawnSync(process.execPath, ['--import', hook, script, ...args], {
      cwd: dir, env, encoding: 'utf8', timeout: 10_000
    });
    const before = readdirSync(dir).sort();
    for (const args of [['--help'], ['--broadcast']]) {
      const result = run(args);
      assert.equal(result.status, args[0] === '--help' ? 0 : 1);
      assert.ok(!`${result.stdout}${result.stderr}`.includes(secret));
      assert.deepEqual(readdirSync(dir).sort(), before);
    }
    const success = run(['--chain-id', '8022833', '--output', 'evidence.json']);
    assert.equal(success.status, 0, success.stderr);
    const saved = readFileSync(join(dir, 'evidence.json'), 'utf8');
    assert.equal(saved, success.stdout);
    unaccepted(JSON.parse(saved));
    assert.equal(JSON.parse(saved).collectionOk, true);
    const collision = run(['--chain-id', '8022833', '--output', 'evidence.json']);
    assert.equal(collision.status, 1);
    assert.deepEqual(JSON.parse(collision.stdout), { collectionOk: false, error: 'OUTPUT_EXISTS' });
    assert.equal(readFileSync(join(dir, 'evidence.json'), 'utf8'), saved);
    assert.equal(readFileSync(join(dir, 'config.json'), 'utf8'), secret);
    const failedOutput = run(['--chain-id', '8022833', '--output', 'missing/new.json']);
    assert.equal(failedOutput.status, 1);
    assert.deepEqual(JSON.parse(failedOutput.stdout), { collectionOk: false, error: 'OUTPUT_FAILED' });
    assert.ok(!`${success.stdout}${success.stderr}${collision.stdout}${collision.stderr}`.includes(secret));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
