import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { collectPreflight, parseArgs, prepareDeployments, READ_METHODS } from './era312-contract-preflight.mjs';

const owner = `0x${'11'.repeat(20)}`;
const sentinel = 'NEVER_PRINT_KEY_OR_CREDENTIAL';
const config = { ZKSYNC_SEPOLIA_WALLET_ADDRESS: owner, ZKSYNC_ERA_TESTNET_RPC_URL: `https://era.invalid/${sentinel}` };
const hash = `0x${'aa'.repeat(32)}`;
const bytecode = (number) => `0x${number.toString(16).padStart(64, '0')}`;
const names = ['EOAValidator', 'Account', 'NativePerTxLimitHook', 'TargetAllowlistHook', 'TargetSelectorAllowlistHook'];
function artifacts(mutate = () => {}) {
  return async (path) => {
    const name = path.split('/').at(-1).replace('.json', '');
    const value = { contractName: name, sourceName: `contracts/sed-lite/${name}.sol`,
      abi: name === 'Account' ? [{ type: 'constructor', inputs: [{ type: 'address', name: '_owner' }], stateMutability: 'nonpayable' }] : [],
      bytecode: bytecode(names.indexOf(name) + 1), ...(name === 'Account' ? { factoryDeps: [bytecode(1)] } : {}) };
    mutate(value);
    return JSON.stringify(value);
  };
}
function fixture(options = {}) {
  const calls = [];
  let identities = 0, l1Identities = 0, blocks = 0;
  return { calls, async fetchImpl(url, init) {
    const p = JSON.parse(init.body);
    calls.push(p);
    assert.equal(url, config.ZKSYNC_ERA_TESTNET_RPC_URL);
    assert.equal(init.redirect, 'error');
    assert(init.signal instanceof AbortSignal);
    assert(READ_METHODS.includes(p.method));
    if (options.transport) throw new Error(sentinel);
    if (options.http) return new Response(sentinel, { status: 503 });
    if (options.invalidJson) return new Response(sentinel);
    if (options.rpcError || (options.feeError && p.method === 'zks_estimateFee')) return Response.json({ jsonrpc: '2.0', id: p.id, error: { code: -1, message: sentinel, data: config.ZKSYNC_ERA_TESTNET_RPC_URL } });
    let result;
    switch (p.method) {
      case 'eth_chainId': result = options.chainSequence?.[identities++] ?? options.chainId ?? '0x138'; break;
      case 'zks_L1ChainId': result = options.l1Sequence?.[l1Identities++] ?? options.l1ChainId ?? '0xaa36a7'; break;
      case 'eth_blockNumber': result = '0x10'; break;
      case 'eth_getBlockByNumber': result = { number: options.wrongBlock ? '0x11' : '0x10', hash: options.reorg && blocks++ > 0 ? `0x${'bb'.repeat(32)}` : hash }; break;
      case 'eth_getBalance': result = options.balance ?? '0xde0b6b3a7640000'; break;
      case 'eth_getCode': result = p.params[0].toLowerCase() === owner.toLowerCase() ? (options.contractOwner ? '0x6000' : '0x') : (options.noEntrypoint ? '0x' : '0x6000'); break;
      case 'zks_estimateFee': result = options.fee ?? { gas_limit: '0x64', max_fee_per_gas: '0xa', max_priority_fee_per_gas: '0x1', gas_per_pubdata_limit: '0x320' }; break;
      default: assert.fail('Unexpected or write RPC');
    }
    return Response.json({ jsonrpc: '2.0', id: options.badId ? -1 : p.id, result });
  } };
}
const collect = (mock, extra = {}) => collectPreflight(config, 312, { fetchImpl: mock.fetchImpl, readArtifact: artifacts(), ...extra });

test('requires explicit312; rejects old/main networks, write/key flags and duplicate args', () => {
  for (const args of [[], ['--chain-id', '300'], ['--chain-id', '324'], ['--chain-id', '1'], ['--chain-id', '0312'],
    ['--broadcast'], ['--private-key', sentinel], ['--output'], ['--chain-id', '312', '--chain-id', '312']]) assert.throws(() => parseArgs(args), { code: 'ARGUMENT_INVALID' });
  assert.deepEqual(parseArgs(['--', '--chain-id', '312', '--output', 'report.json']), { chainId: '312', output: 'report.json' });
  assert.equal(parseArgs(['--help']).help, true);
});
test('helper rejects all non312 identities before reading artifacts or RPC', async () => {
  const mock = fixture();
  for (const id of [1, 300, 324, '312', undefined]) await assert.rejects(collectPreflight(config, id, { fetchImpl: mock.fetchImpl }), { code: 'ARGUMENT_INVALID' });
  assert.equal(mock.calls.length, 0);
});
test('offline requests preserve native account recipe, owner, embedded validator and dependencies', async () => {
  const plans = await prepareDeployments(owner, { readArtifact: artifacts() });
  assert.equal(plans.length, 4);
  assert.equal(plans[0].summary.deploymentType, 'create2Account');
  assert.deepEqual(plans[0].summary.constructorArgs, [owner]);
  assert.match(plans[0].summary.predictedAddress, /^0x[0-9a-f]{40}$/i);
  assert.equal(plans[0].summary.factoryDependencyHashes.length, 2);
  assert.equal(plans[0].rpcRequest.type, '0x71');
  assert.equal(plans[0].rpcRequest.from.toLowerCase(), owner);
  assert.equal(plans[0].rpcRequest.value, '0x0');
  assert.equal(plans[0].rpcRequest.eip712Meta.factoryDeps.length, 2);
  for (const plan of plans.slice(1)) assert.equal(plan.summary.deploymentType, 'create');
  assert.equal(new Set(plans.slice(1).map(p => p.summary.to)).size, 1);
  assert.notEqual(plans[0].summary.to, plans[1].summary.to);
});
for (const [label, mutate] of [
  ['wrong artifact name', a => { a.contractName = 'Legacy'; }],
  ['wrong source', a => { a.sourceName = 'old/Account.sol'; }],
  ['non EraVM bytes', a => { a.bytecode = '0x6000'; }],
  ['invalid dependencies', a => { a.factoryDeps = ['0x1234']; }],
  ['missing account validator', a => { if (a.contractName === 'Account') a.factoryDeps = []; }],
  ['wrong constructor', a => { if (a.contractName === 'Account') a.abi = []; }]
]) test(`offline artifacts reject ${label}`, async () => {
  await assert.rejects(prepareDeployments(owner, { readArtifact: artifacts(mutate) }), { code: 'ARTIFACT_INVALID' });
});
test('missing generated artifacts stop before RPC without reading deployment config or keys', async () => {
  const mock = fixture();
  const r = await collect(mock, { readArtifact: async () => { throw Object.assign(new Error('missing local artifact'), { code: 'ENOENT' }); } });
  assert.equal(r.preflightOk, false);assert.equal(r.error, 'ARTIFACT_INVALID');assert.equal(mock.calls.length, 0);
});
for (const value of ['', undefined, 'not-address', `0x${'00'.repeat(20)}`]) test(`rejects invalid public owner ${value}`, async () => {
  const mock = fixture();const r = await collectPreflight({ ...config, ZKSYNC_SEPOLIA_WALLET_ADDRESS: value }, 312, { fetchImpl: mock.fetchImpl });
  assert.equal(r.preflightOk, false);assert.equal(r.error, 'CONFIG_INVALID');assert.equal(mock.calls.length, 0);
});
test('successful quotes stay unsigned, bounded, independent and unaccepted', async () => {
  const mock = fixture();const r = await collect(mock);
  assert.equal(r.collectionOk, true);assert.equal(r.preflightOk, true);assert.equal(r.executionAuthorized, false);
  assert.equal(r.snapshotConsistency, 'rechecked');assert.equal(r.actualL1ChainId, '11155111');
  assert.equal(r.contracts.length, 4);assert(r.contracts.every(c => c.status === 'estimated-not-authorized'));
  assert.equal(r.contracts[0].estimate.proposedFeeWei, '1690');assert.equal(r.independentQuoteSum.proposedFeeWei, '6760');
  assert.equal(r.safety.privateKeyLoaded, false);assert.equal(r.safety.transactionsBroadcast, 0);
  assert.equal(mock.calls.filter(c => c.method === 'eth_getCode').length, 3);
  assert.equal(mock.calls.filter(c => c.method === 'zks_estimateFee').length, 4);
  assert(mock.calls.length <= 40);assert(!JSON.stringify(r).includes(sentinel));
});
for (const [label, option, expectedCount] of [
  ['mainnet', { chainId: '0x144' }, 1], ['legacy', { chainId: '0x12c' }, 1], ['wrong L1', { l1ChainId: '0x1' }, 2]
]) test(`wrong ${label} identity stops before wallet/code/fee reads`, async () => {
  const mock = fixture(option);const r = await collect(mock);assert.equal(r.error, 'CHAIN_MISMATCH');assert.equal(r.preflightOk, false);assert.equal(mock.calls.length, expectedCount);
});
test('contract owner stops without estimating a direct EOA deployment', async () => {
  const mock = fixture({ contractOwner: true });const r = await collect(mock);
  assert.equal(r.preflightOk, false);assert(r.blockers.includes('DEPLOYER_MUST_BE_EOA'));assert(!mock.calls.some(c => c.method === 'zks_estimateFee'));
});
test('missing deployment entrypoints block without fallback or fee requests', async () => {
  const mock = fixture({ noEntrypoint: true });const r = await collect(mock);
  assert.equal(r.collectionOk, true);assert.equal(r.preflightOk, false);assert.equal(r.independentQuoteSum.complete, false);
  assert(r.contracts.every(c => c.error === 'DEPLOYMENT_ENTRYPOINT_MISSING'));assert(!mock.calls.some(c => c.method === 'zks_estimateFee'));
});
test('low balance cannot be reported as a successful preflight', async () => {
  const r = await collect(fixture({ balance: '0x1' }));assert.equal(r.preflightOk, false);assert(r.blockers.includes('INSUFFICIENT_BALANCE_FOR_PROPOSED_FEES'));
});
for (const change of [{ chainSequence: ['0x138', '0x144'] }, { l1Sequence: ['0xaa36a7', '0x1'] }, { reorg: true }, { wrongBlock: true }]) test(`identity/block consistency changes fail closed ${JSON.stringify(change)}`, async () => {
  const r = await collect(fixture(change));assert.equal(r.preflightOk, false);assert.equal(r.collectionOk, false);assert(['CHAIN_MISMATCH', 'BLOCK_CHANGED', 'RESPONSE_INVALID'].includes(r.error));
});
for (const [option, code] of [[{ transport: true }, 'TRANSPORT_FAILED'], [{ http: true }, 'HTTP_FAILED'], [{ invalidJson: true }, 'RESPONSE_INVALID'], [{ rpcError: true }, 'RPC_FAILED'], [{ badId: true }, 'RESPONSE_INVALID']]) test(`sanitizes ${code} without leaking RPC URL, credentials or body`, async () => {
  const r = await collect(fixture(option));assert.equal(r.error, code);assert.equal(r.preflightOk, false);assert(!JSON.stringify(r).includes(sentinel));
});
test('fee errors are recorded per contract and are not successful collection', async () => {
  const r = await collect(fixture({ feeError: true }));assert.equal(r.collectionOk, false);assert.equal(r.preflightOk, false);assert(r.contracts.every(c => c.error === 'RPC_FAILED'));assert(!JSON.stringify(r).includes(sentinel));
});
for (const fee of [null, {}, { gas_limit: '0x0', max_fee_per_gas: '0xa', max_priority_fee_per_gas: '0x1', gas_per_pubdata_limit: '0x320' },
  { gas_limit: '0x64', max_fee_per_gas: '0x1', max_priority_fee_per_gas: '0xa', gas_per_pubdata_limit: '0x320' }]) test(`invalid fee cannot produce a funding budget ${JSON.stringify(fee)}`, async () => {
  const r = await collect(fixture({ fee: fee === null ? {} : fee }));assert.equal(r.preflightOk, false);assert(r.contracts.every(c => c.error === 'RESPONSE_INVALID'));
});
test('legacy RPC is never reused; new address namespace is preferred', async () => {
  const mock = fixture();
  const fetchImpl = async (url, init) => { assert.equal(url, 'https://rpc.zksync-era-testnet.zksync.dev/');return mock.fetchImpl(config.ZKSYNC_ERA_TESTNET_RPC_URL, init); };
  const r = await collectPreflight({ ZKSYNC_SEPOLIA_RPC_URL: `https://legacy.invalid/${sentinel}`, ZKSYNC_SEPOLIA_WALLET_ADDRESS: 'invalid', ZKSYNC_ERA_TESTNET_WALLET_ADDRESS: owner }, 312, { fetchImpl, readArtifact: artifacts() });
  assert.equal(r.preflightOk, true);assert.equal(r.walletSource, 'ZKSYNC_ERA_TESTNET_WALLET_ADDRESS');assert.equal(r.rpcConfigurationSource, 'builtin-network-default');
});
for (const url of ['http://era.invalid', 'https://user:password@era.invalid', 'invalid']) test(`invalid endpoint fails before requesting ${url}`, async () => {
  const mock = fixture();const r = await collectPreflight({ ...config, ZKSYNC_ERA_TESTNET_RPC_URL: url }, 312, { fetchImpl: mock.fetchImpl, readArtifact: artifacts() });
  assert.equal(r.error, 'CONFIG_INVALID');assert.equal(mock.calls.length, 0);
});
test('CLI help/invalid flags work in isolated cwd without secrets or network', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'era312-preflight-test-'));
  try {
    writeFileSync(join(tmp, '.env'), `UNRELATED="unterminated\nPRIVATE_KEY=${sentinel}\n`);
    const script = new URL('./era312-contract-preflight.mjs', import.meta.url);
    for (const args of [['--help'], ['--chain-id', '324'], ['--broadcast']]) {
      const p = spawnSync(process.execPath, [script.pathname, ...args], { cwd: tmp, encoding: 'utf8' });
      assert.equal(p.status, args[0] === '--help' ? 0 : 1);assert(!`${p.stdout}${p.stderr}`.includes(sentinel));
    }
    assert(readFileSync(join(tmp, '.env'), 'utf8').includes(sentinel));
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('artifact read errors are sanitized before any request', async () => {
  const mock = fixture();const r = await collect(mock, { readArtifact: async () => { throw new Error(sentinel); } });
  assert.equal(r.error, 'ARTIFACT_INVALID');assert.equal(mock.calls.length, 0);assert(!JSON.stringify(r).includes(sentinel));
});
test('CLI evidence is exclusive and malformed unrelated .env secrets are not parsed or emitted', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'era312-preflight-output-'));
  try {
    writeFileSync(join(tmp, '.env'), `PRIVATE_KEY=${sentinel}\nUNRELATED="unterminated\nZKSYNC_SEPOLIA_WALLET_ADDRESS=invalid\n`);
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('ZKSYNC_') && !key.startsWith('ETHEREUM_')));
    const script = new URL('./era312-contract-preflight.mjs', import.meta.url).pathname;
    const output = join(tmp, 'report.json');
    const first = spawnSync(process.execPath, [script, '--chain-id', '312', '--output', output], { cwd: tmp, env, encoding: 'utf8' });
    assert.equal(first.status, 1);
    const original = readFileSync(output, 'utf8');
    assert.equal(JSON.parse(original).error, 'CONFIG_INVALID');
    assert(!`${original}${first.stdout}${first.stderr}`.includes(sentinel));
    const second = spawnSync(process.execPath, [script, '--chain-id', '312', '--output', output], { cwd: tmp, env, encoding: 'utf8' });
    assert.equal(second.status, 1);assert.equal(JSON.parse(second.stdout).error, 'OUTPUT_WRITE_FAILED');assert.equal(readFileSync(output, 'utf8'), original);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});
