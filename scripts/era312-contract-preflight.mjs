import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { resolveChain } from '../packages/agent-core/src/chains.ts';
import { selectPublicConfig } from './testnet-baseline.mjs';

const require = createRequire(new URL('../packages/provider-zksync-wallet/package.json', import.meta.url));
const { ContractFactory, Provider, utils } = require('zksync-ethers');
const { Interface, ZeroAddress, ZeroHash, getAddress, hexlify, formatEther } = require('ethers');
const root = fileURLToPath(new URL('../', import.meta.url));
const artifactDir = 'packages/account-profiles/artifacts/sed-lite';
const catalog = [
  { id: 'sed-lite', name: 'Account', deploymentType: 'create2Account' },
  { id: 'native-cap-hook', name: 'NativePerTxLimitHook', deploymentType: 'create' },
  { id: 'target-allowlist-hook', name: 'TargetAllowlistHook', deploymentType: 'create' },
  { id: 'selector-allowlist-hook', name: 'TargetSelectorAllowlistHook', deploymentType: 'create' }
];
export const READ_METHODS = Object.freeze([
  'eth_chainId', 'eth_blockNumber', 'eth_getBlockByNumber', 'eth_getBalance', 'eth_getCode',
  'zks_L1ChainId', 'zks_estimateFee'
]);
const codes = new Set([
  'ARGUMENT_INVALID', 'CONFIG_INVALID', 'CONFIG_READ_FAILED', 'ARTIFACT_INVALID',
  'REQUEST_NOT_ALLOWED', 'REQUEST_LIMIT', 'TRANSPORT_FAILED', 'HTTP_FAILED', 'RPC_FAILED',
  'RESPONSE_INVALID', 'CHAIN_MISMATCH', 'BLOCK_CHANGED', 'OUTPUT_WRITE_FAILED'
]);
function fail(code) { throw Object.assign(new Error(code), { code }); }
function errorCode(error) { return codes.has(error?.code) ? error.code : 'RESPONSE_INVALID'; }
function sha256(value) { return createHash('sha256').update(value).digest('hex'); }
function quantity(value) {
  if (typeof value !== 'string' || !/^0x(?:0|[1-9a-f][0-9a-f]*)$/i.test(value)) fail('RESPONSE_INVALID');
  return BigInt(value);
}
function codeExists(value) {
  if (typeof value !== 'string' || !/^0x(?:[0-9a-f]{2})*$/i.test(value)) fail('RESPONSE_INVALID');
  return value !== '0x';
}
function address(value) {
  try { const result = getAddress(value); if (result !== ZeroAddress) return result; } catch { /* sanitized below */ }
  fail('CONFIG_INVALID');
}
export function parseArgs(args) {
  const options = {};
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--') continue;
    if (arg === '--help' || arg === '-h') { options.help = true; continue; }
    if (!['--chain-id', '--output'].includes(arg) || !args[index + 1] || args[index + 1].startsWith('--')) fail('ARGUMENT_INVALID');
    const key = arg === '--chain-id' ? 'chainId' : 'output';
    if (options[key] !== undefined) fail('ARGUMENT_INVALID');
    options[key] = args[++index];
  }
  if (!options.help && options.chainId !== '312') fail('ARGUMENT_INVALID');
  return options;
}
export async function prepareDeployments(owner, { readArtifact = (path) => readFile(resolve(root, path), 'utf8') } = {}) {
  owner = address(owner);
  async function load(name) {
    const path = `${artifactDir}/${name}.json`;
    try {
      const text = await readArtifact(path);
      const artifact = JSON.parse(text);
      if (artifact.contractName !== name || artifact.sourceName !== `contracts/sed-lite/${name}.sol` || !Array.isArray(artifact.abi)) fail('ARTIFACT_INVALID');
      const bytecodeHash = hexlify(utils.hashBytecode(artifact.bytecode));
      const deps = artifact.factoryDeps ?? [];
      if (!Array.isArray(deps)) fail('ARTIFACT_INVALID');
      for (const dep of deps) utils.hashBytecode(dep);
      return { artifact, path, sha256: sha256(text), bytecodeHash };
    } catch { fail('ARTIFACT_INVALID'); }
  }
  const validator = await load('EOAValidator');
  // SDK serializer only: requests are sent exclusively through the bounded read-only RPC below.
  const serializer = new Provider(resolveChain(312).rpcUrl);
  serializer._send = async () => fail('REQUEST_NOT_ALLOWED');
  try {
    const plans = [];
    for (const entry of catalog) {
      const loaded = await load(entry.name);
      const { artifact } = loaded;
      const args = entry.id === 'sed-lite' ? [owner] : [];
      const iface = new Interface(artifact.abi);
      const inputs = iface.deploy.inputs;
      if (inputs.length !== args.length || (args.length && inputs[0].type !== 'address')) fail('ARTIFACT_INVALID');
      if (entry.id === 'sed-lite' && !artifact.factoryDeps?.includes(validator.artifact.bytecode)) fail('ARTIFACT_INVALID');
      const factory = new ContractFactory(artifact.abi, artifact.bytecode, undefined, entry.deploymentType);
      const request = await factory.getDeployTransaction(...args, {
        customData: { salt: ZeroHash, factoryDeps: [...(artifact.factoryDeps ?? [])] }
      });
      const rpcRequest = serializer.getRpcTransaction({ ...request, from: owner, chainId: 312, value: 0n });
      const deps = request.customData.factoryDeps;
      const summary = {
        id: entry.id, contractName: entry.name, artifactPath: loaded.path,
        artifactSha256: loaded.sha256, bytecodeHash: loaded.bytecodeHash,
        bytecodeBytes: (artifact.bytecode.length - 2) / 2,
        deploymentType: entry.deploymentType, constructorArgs: args,
        from: owner, to: getAddress(request.to), valueWei: '0',
        calldata: request.data, factoryDependencyHashes: deps.map((dep) => hexlify(utils.hashBytecode(dep))),
        rpcRequestSha256: sha256(JSON.stringify(rpcRequest))
      };
      if (entry.id === 'sed-lite') {
        summary.predictedAddress = utils.create2Address(request.to, loaded.bytecodeHash, ZeroHash, iface.encodeDeploy(args));
        summary.validatorArtifactSha256 = validator.sha256;
      }
      plans.push({ summary, rpcRequest });
    }
    return plans;
  } catch (error) {
    if (error?.code === 'CONFIG_INVALID') throw error;
    fail('ARTIFACT_INVALID');
  } finally { serializer.destroy(); }
}
export async function collectPreflight(config, chainId, { fetchImpl = fetch, readArtifact } = {}) {
  if (chainId !== 312) fail('ARGUMENT_INVALID');
  const report = {
    format: 'zk-agent-era312-contract-preflight', version: 1, startedAt: new Date().toISOString(),
    chain: 'zksync-era-testnet', expectedChainId: 312, expectedL1ChainId: 11155111,
    collectionOk: false, preflightOk: false, executionAuthorized: false,
    executionAcceptance: 'not-established', paymentAcceptance: 'not-established',
    safety: { readOnly: true, privateKeyLoaded: false, walletSessionLoaded: false, globalConfigLoaded: false,
      transactionsSigned: 0, transactionsBroadcast: 0, automaticRpcFallback: false, allowedMethods: READ_METHODS },
    contracts: [], requestsSent: 0, methodsUsed: [], blockers: [],
    limitations: [
      'Estimates are independent, unpinned fee quotes, not a sequential batch simulation or a spending approval.',
      'Buffered fee proposals use 130% gas and 130% max fee; they are not valid signed-transaction caps or future fee guarantees.',
      'Artifacts and factory dependencies are checked, not contract behavior, AA authorization, deployed code or merchant settlement.',
      'Old300 deployment records, token addresses, wallet/session state and broadcast scripts are not migrated or enabled.',
      'RPC/block rechecks are not independent verification or protocol finality.'
    ]
  };
  const methods = new Set();
  try {
    report.walletSource = config.ZKSYNC_ERA_TESTNET_WALLET_ADDRESS
      ? 'ZKSYNC_ERA_TESTNET_WALLET_ADDRESS' : 'ZKSYNC_SEPOLIA_WALLET_ADDRESS';
    report.deployer = address(config[report.walletSource]);
    const plans = await prepareDeployments(report.deployer, { readArtifact });
    report.rpcConfigurationSource = config.ZKSYNC_ERA_TESTNET_RPC_URL ? 'ZKSYNC_ERA_TESTNET_RPC_URL' : 'builtin-network-default';
    let url;
    try { url = new URL(config.ZKSYNC_ERA_TESTNET_RPC_URL || resolveChain(312).rpcUrl); } catch { fail('CONFIG_INVALID'); }
    if (url.protocol !== 'https:' || url.username || url.password) fail('CONFIG_INVALID');
    async function rpc(method, params = []) {
      if (!READ_METHODS.includes(method)) fail('REQUEST_NOT_ALLOWED');
      if (report.requestsSent >= 40) fail('REQUEST_LIMIT');
      methods.add(method);
      const id = ++report.requestsSent;
      let response;
      try {
        response = await fetchImpl(url.href, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
          headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id, method, params }) });
      } catch { fail('TRANSPORT_FAILED'); }
      if (!response.ok) fail('HTTP_FAILED');
      let body;
      try { body = await response.json(); } catch { fail('RESPONSE_INVALID'); }
      if (body?.jsonrpc !== '2.0' || body?.id !== id) fail('RESPONSE_INVALID');
      if (body.error) fail('RPC_FAILED');
      if (!Object.hasOwn(body, 'result')) fail('RESPONSE_INVALID');
      return body.result;
    }
    async function checkChain() {
      const actual = quantity(await rpc('eth_chainId')).toString();
      report.actualChainId = actual;
      if (actual !== '312') fail('CHAIN_MISMATCH');
      const l1 = quantity(await rpc('zks_L1ChainId')).toString();
      report.actualL1ChainId = l1;
      if (l1 !== '11155111') fail('CHAIN_MISMATCH');
    }
    await checkChain();
    const tag = await rpc('eth_blockNumber');
    const number = quantity(tag);
    async function block() {
      const result = await rpc('eth_getBlockByNumber', [tag, false]);
      if (!result || quantity(result.number) !== number || !/^0x[0-9a-f]{64}$/i.test(result.hash)) fail('RESPONSE_INVALID');
      return { number: number.toString(), hash: result.hash };
    }
    report.block = await block();
    const balance = quantity(await rpc('eth_getBalance', [report.deployer, tag]));
    report.nativeBalance = { rawWei: balance.toString(), eth: formatEther(balance) };
    if (codeExists(await rpc('eth_getCode', [report.deployer, tag]))) { report.blockers.push('DEPLOYER_MUST_BE_EOA'); return report; }
    const entries = new Map();
    let total = 0n;
    for (const { summary, rpcRequest } of plans) {
      const item = { ...summary };
      report.contracts.push(item);
      if (!entries.has(item.to)) entries.set(item.to, codeExists(await rpc('eth_getCode', [item.to, tag])));
      if (!entries.get(item.to)) {
        item.status = 'blocked'; item.error = 'DEPLOYMENT_ENTRYPOINT_MISSING';
        report.blockers.push(`${item.id}:DEPLOYMENT_ENTRYPOINT_MISSING`); continue;
      }
      try {
        const fee = await rpc('zks_estimateFee', [rpcRequest]);
        const gas = quantity(fee?.gas_limit), maxFee = quantity(fee?.max_fee_per_gas);
        const priority = quantity(fee?.max_priority_fee_per_gas), pubdata = quantity(fee?.gas_per_pubdata_limit);
        if (gas === 0n || maxFee === 0n || pubdata === 0n || priority > maxFee) fail('RESPONSE_INVALID');
        const bufferedGas = (gas * 130n + 99n) / 100n;
        const bufferedFee = (maxFee * 130n + 99n) / 100n;
        const proposal = bufferedGas * bufferedFee;
        total += proposal;
        item.status = 'estimated-not-authorized';
        item.estimate = { gasLimit: gas.toString(), maxFeePerGasWei: maxFee.toString(), maxPriorityFeePerGasWei: priority.toString(),
          gasPerPubdataLimit: pubdata.toString(), quotedFeeWei: (gas * maxFee).toString(), pinnedToBlock: false,
          bufferedGasLimit: bufferedGas.toString(), bufferedMaxFeePerGasWei: bufferedFee.toString(),
          proposedFeeWei: proposal.toString(), proposedFeeEth: formatEther(proposal) };
      } catch (error) { item.status = 'failed'; item.error = errorCode(error); report.blockers.push(`${item.id}:${item.error}`); }
    }
    await checkChain();
    if ((await block()).hash.toLowerCase() !== report.block.hash.toLowerCase()) fail('BLOCK_CHANGED');
    report.snapshotConsistency = 'rechecked';
    report.collectionOk = report.contracts.every((item) => item.status !== 'failed');
    report.independentQuoteSum = { proposedFeeWei: total.toString(), proposedFeeEth: formatEther(total),
      complete: report.contracts.every((item) => item.status === 'estimated-not-authorized'),
      balanceCoversQuotes: balance >= total };
    if (balance < total) report.blockers.push('INSUFFICIENT_BALANCE_FOR_PROPOSED_FEES');
    report.preflightOk = report.independentQuoteSum.complete && report.collectionOk && balance >= total;
  } catch (error) { report.error = errorCode(error); report.blockers.push(report.error); }
  finally { report.methodsUsed = [...methods]; report.finishedAt = new Date().toISOString(); }
  return report;
}
export async function main(args = process.argv.slice(2)) {
  const options = parseArgs(args);
  if (options.help) {
    process.stdout.write('Usage: pnpm preflight:era312-contracts -- --chain-id 312 [--output <new-report.json>]\nRead-only/no-key SDK deployment estimates; exit 0 is NOT approval or execution acceptance.\n');
    return;
  }
  let text;
  try { text = await readFile(resolve('.env'), 'utf8'); }
  catch (error) { if (error.code !== 'ENOENT') fail('CONFIG_READ_FAILED'); text = ''; }
  const report = await collectPreflight(selectPublicConfig(text, process.env), Number(options.chainId));
  const json = `${JSON.stringify(report, null, 2)}\n`;
  if (options.output) {
    try { await writeFile(resolve(options.output), json, { flag: 'wx' }); } catch { fail('OUTPUT_WRITE_FAILED'); }
  }
  process.stdout.write(json);
  if (!report.preflightOk) process.exitCode = 1;
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => { process.stdout.write(`${JSON.stringify({ preflightOk: false, error: errorCode(error) })}\n`); process.exitCode = 1; });
}
