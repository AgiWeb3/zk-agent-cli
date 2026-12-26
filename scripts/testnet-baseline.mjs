import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';

import { resolveChain } from '../packages/agent-core/src/chains.ts';

const require = createRequire(new URL('../packages/provider-zksync-wallet/package.json', import.meta.url));
const { Interface, formatEther, formatUnits, isAddress } = require('ethers');
const erc20 = new Interface([
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
  'function balanceOf(address) view returns (uint256)'
]);
const eraTokens = [
  'ZKSYNC_SEPOLIA_TEST_TOKEN', 'ZKSYNC_SEPOLIA_PAYMASTER_TOKEN',
  'ZKSYNC_SEPOLIA_USDC_TOKEN_ADDRESS', 'ZKSYNC_SEPOLIA_USDT_TOKEN_ADDRESS'
];
const currentKey = (key) => key.startsWith('ZKSYNC_SEPOLIA_')
  ? key.replace('ZKSYNC_SEPOLIA_', 'ZKSYNC_ERA_TESTNET_')
  : key.replace('ZKSYNC_', 'ZKSYNC_ERA_TESTNET_');
const l1Tokens = ['ETHEREUM_SEPOLIA_USDC_TOKEN_ADDRESS', 'ETHEREUM_SEPOLIA_USDT_TOKEN_ADDRESS'];
const eraContracts = [
  'ZKSYNC_SEPOLIA_PAYMASTER_ADDRESS', 'ZKSYNC_SEPOLIA_SED_NATIVE_CAP_HOOK_ADDRESS',
  'ZKSYNC_SEPOLIA_SED_TARGET_ALLOWLIST_HOOK_ADDRESS',
  'ZKSYNC_SEPOLIA_SED_SELECTOR_ALLOWLIST_HOOK_ADDRESS',
  'ZKSYNC_SWAP_ROUTER_ADDRESS', 'ZKSYNC_SYNCSWAP_ROUTER_ADDRESS',
  'ZKSYNC_SYNCSWAP_CLASSIC_FACTORY_ADDRESS'
];
const publicKeys = new Set([
  'ZKSYNC_SEPOLIA_WALLET_ADDRESS', 'ZKSYNC_SEPOLIA_RPC_URL', 'ETHEREUM_SEPOLIA_RPC_URL',
  'ZKSYNC_ERA_TESTNET_WALLET_ADDRESS', 'ZKSYNC_ERA_TESTNET_RPC_URL',
  ...eraTokens.map(currentKey), ...eraContracts.map(currentKey),
  ...eraTokens, ...l1Tokens, ...eraContracts
]);
export const READ_METHODS = Object.freeze([
  'eth_chainId', 'eth_blockNumber', 'eth_getBlockByNumber',
  'eth_getBalance', 'eth_getCode', 'eth_call', 'eth_gasPrice'
]);
const safeCodes = new Set([
  'CONFIG_INVALID', 'CONFIG_READ_FAILED', 'ARGUMENT_INVALID', 'OUTPUT_WRITE_FAILED',
  'TRANSPORT_FAILED', 'HTTP_FAILED', 'RPC_FAILED', 'RESPONSE_INVALID',
  'CHAIN_MISMATCH', 'BLOCK_CHANGED', 'REQUEST_NOT_ALLOWED', 'REQUEST_LIMIT', 'DECODE_FAILED'
]);
function fail(code) { throw Object.assign(new Error(code), { code }); }
function errorCode(error) { return safeCodes.has(error?.code) ? error.code : 'RESPONSE_INVALID'; }
function quantity(value) {
  if (typeof value !== 'string' || !/^0x(?:0|[1-9a-f][0-9a-f]*)$/i.test(value)) fail('RESPONSE_INVALID');
  return BigInt(value);
}
function codeBytes(value) {
  if (typeof value !== 'string' || !/^0x(?:[0-9a-f]{2})*$/i.test(value)) fail('RESPONSE_INVALID');
  return (value.length - 2) / 2;
}
async function observe(run) {
  try { return { status: 'observed', ...await run() }; }
  catch (error) { return { status: 'failed', error: errorCode(error) }; }
}

export function selectPublicConfig(text, environment = {}) {
  const lines = text.split(/\r?\n/).filter((line) =>
    publicKeys.has(line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=/)?.[1])
  );
  let parsed;
  try { parsed = parseEnv(lines.join('\n')); } catch { fail('CONFIG_INVALID'); }
  return Object.fromEntries([...publicKeys].flatMap((key) => {
    const value = environment[key] ?? parsed[key];
    return typeof value === 'string' && value.trim() ? [[key, value.trim()]] : [];
  }));
}

export function parseArgs(args) {
  const options = {};
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--') continue;
    if (arg === '--help' || arg === '-h') { options.help = true; continue; }
    if ((arg !== '--era-chain-id' && arg !== '--output') || !args[index + 1] || args[index + 1].startsWith('--')) {
      fail('ARGUMENT_INVALID');
    }
    const key = arg === '--era-chain-id' ? 'eraChainId' : 'output';
    if (options[key] !== undefined) fail('ARGUMENT_INVALID');
    options[key] = args[++index];
  }
  if (!options.help && !['300', '312'].includes(options.eraChainId)) fail('ARGUMENT_INVALID');
  return options;
}

export async function inspectNetwork({ config, expectedChainId, rpcSource, tokenKeys = [], contractKeys = [], walletSource = 'ZKSYNC_SEPOLIA_WALLET_ADDRESS', fetchImpl = fetch }) {
  // Both the public entrypoint and this helper reject all production/unknown IDs.
  if (![300, 312, 11155111].includes(expectedChainId)) fail('ARGUMENT_INVALID');
  const result = { expectedChainId, rpcSource, requestsSent: 0, methodsUsed: [], tokens: [], contracts: [] };
  const methods = new Set();
  try {
    let url;
    try { url = new URL(config[rpcSource]); } catch { fail('CONFIG_INVALID'); }
    if (url.protocol !== 'https:' || url.username || url.password) fail('CONFIG_INVALID');
    const wallet = config[walletSource];
    if (!isAddress(wallet)) fail('CONFIG_INVALID');
    result.walletAddress = wallet;
    const rpc = async (method, params = []) => {
      if (!READ_METHODS.includes(method)) fail('REQUEST_NOT_ALLOWED');
      if (result.requestsSent >= 64) fail('REQUEST_LIMIT');
      const id = ++result.requestsSent;
      methods.add(method);
      let response;
      try {
        response = await fetchImpl(url, {
          method: 'POST', headers: { 'content-type': 'application/json' }, redirect: 'error',
          body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
          signal: AbortSignal.timeout(15_000)
        });
      } catch { fail('TRANSPORT_FAILED'); }
      if (!response.ok) fail('HTTP_FAILED');
      let data;
      try { data = await response.json(); } catch { fail('RESPONSE_INVALID'); }
      if (!data || data.jsonrpc !== '2.0' || data.id !== id || Array.isArray(data)) fail('RESPONSE_INVALID');
      if (Object.hasOwn(data, 'error')) fail('RPC_FAILED');
      if (!Object.hasOwn(data, 'result')) fail('RESPONSE_INVALID');
      return data.result;
    };
    result.actualChainId = quantity(await rpc('eth_chainId')).toString();
    if (result.actualChainId !== String(expectedChainId)) fail('CHAIN_MISMATCH');
    const blockTag = await rpc('eth_blockNumber');
    const blockNumber = quantity(blockTag);
    async function readBlock() {
      const block = await rpc('eth_getBlockByNumber', [blockTag, false]);
      if (!block || quantity(block.number) !== blockNumber || !/^0x[0-9a-f]{64}$/i.test(block.hash)) fail('RESPONSE_INVALID');
      const seconds = quantity(block.timestamp);
      if (seconds > 8_640_000_000_000n) fail('RESPONSE_INVALID');
      return { hash: block.hash, timestamp: new Date(Number(seconds) * 1000).toISOString(),
        ageSecondsAtObservation: Math.floor(Date.now() / 1000) - Number(seconds) };
    }
    result.block = { number: blockNumber.toString(), ...await readBlock() };
    const codeCache = new Map();
    async function readCode(address) {
      if (!isAddress(address)) fail('CONFIG_INVALID');
      const key = address.toLowerCase();
      if (!codeCache.has(key)) codeCache.set(key, codeBytes(await rpc('eth_getCode', [address, blockTag])));
      const byteLength = codeCache.get(key);
      return { hasCode: byteLength > 0, byteLength };
    }
    result.nativeBalance = await observe(async () => {
      const wei = quantity(await rpc('eth_getBalance', [wallet, blockTag]));
      return { rawWei: wei.toString(), eth: formatEther(wei) };
    });
    result.walletCode = await observe(() => readCode(wallet));
    result.gasPrice = await observe(async () => ({ wei: quantity(await rpc('eth_gasPrice')).toString(), pinnedToBlock: false }));
    const seenTokens = new Map();
    async function callToken(address, name, args = []) {
      const data = erc20.encodeFunctionData(name, args);
      const raw = await rpc('eth_call', [{ to: address, data }, blockTag]);
      try { return erc20.decodeFunctionResult(name, raw)[0]; } catch { fail('DECODE_FAILED'); }
    }
    for (const source of tokenKeys) {
      const address = config[source];
      if (!address) { result.tokens.push({ source, status: 'not_configured' }); continue; }
      if (!isAddress(address)) { result.tokens.push({ source, status: 'failed', error: 'CONFIG_INVALID' }); continue; }
      const previous = seenTokens.get(address.toLowerCase());
      if (previous) { result.tokens.push({ source, status: 'alias', sameAs: previous }); continue; }
      seenTokens.set(address.toLowerCase(), source);
      const token = { source, address, ...await observe(async () => {
        const code = await readCode(address);
        if (!code.hasCode) return code;
        const decimals = Number(await callToken(address, 'decimals'));
        const symbol = String(await callToken(address, 'symbol')).replace(/[\x00-\x1f\x7f]/g, '').slice(0, 80);
        const raw = await callToken(address, 'balanceOf', [wallet]);
        return { ...code, decimals, symbol, rawBalance: raw.toString(), balance: formatUnits(raw, decimals) };
      }) };
      result.tokens.push(token);
    }
    for (const source of contractKeys) {
      const address = config[source];
      result.contracts.push(address
        ? { source, ...(isAddress(address) ? { address } : {}), ...await observe(() => readCode(address)) }
        : { source, status: 'not_configured' });
    }
    // These checks detect observed changes; they do not prove an RPC is honest or pin future transactions.
    if (quantity(await rpc('eth_chainId')).toString() !== result.actualChainId) fail('CHAIN_MISMATCH');
    if ((await readBlock()).hash.toLowerCase() !== result.block.hash.toLowerCase()) fail('BLOCK_CHANGED');
    result.snapshotConsistency = 'rechecked';
    result.status = [result.nativeBalance, result.walletCode, result.gasPrice, ...result.tokens, ...result.contracts]
      .some((item) => item.status === 'failed') ? 'partial' : 'observed';
  } catch (error) {
    result.status = 'failed';
    result.error = errorCode(error);
  }
  result.methodsUsed = [...methods];
  return result;
}

export async function collectBaseline(config, eraChainId, { fetchImpl = fetch } = {}) {
  if (![300, 312].includes(eraChainId)) fail('ARGUMENT_INVALID');
  const startedAt = new Date().toISOString();
  const product = resolveChain(eraChainId);
  const current = eraChainId === 312;
  const walletSource = current && config.ZKSYNC_ERA_TESTNET_WALLET_ADDRESS
    ? 'ZKSYNC_ERA_TESTNET_WALLET_ADDRESS' : 'ZKSYNC_SEPOLIA_WALLET_ADDRESS';
  const rpcSource = current ? 'ZKSYNC_ERA_TESTNET_RPC_URL' : 'ZKSYNC_SEPOLIA_RPC_URL';
  // An absent current-network override selects its registered default, never the legacy endpoint.
  const effective = current && !config[rpcSource] ? { ...config, [rpcSource]: product.rpcUrl } : config;
  const ethereum = await inspectNetwork({ config, expectedChainId: 11155111, walletSource,
    rpcSource: 'ETHEREUM_SEPOLIA_RPC_URL', tokenKeys: l1Tokens, fetchImpl });
  const era = await inspectNetwork({ config: effective, expectedChainId: eraChainId, walletSource,
    rpcSource, tokenKeys: current ? eraTokens.map(currentKey) : eraTokens,
    contractKeys: current ? eraContracts.map(currentKey) : eraContracts, fetchImpl });
  era.rpcConfigurationSource = config[rpcSource] ? 'public-config' : current ? 'builtin-network-default' : 'not-configured';
  const blockers = [];
  if (ethereum.status !== 'observed') blockers.push('ETHEREUM_READ_BASELINE_INCOMPLETE');
  if (era.status !== 'observed') blockers.push('ERA_READ_BASELINE_INCOMPLETE');
  if (eraChainId !== product.chainId) blockers.push('ERA_PRODUCT_CHAIN_UNSUPPORTED');
  if (era.nativeBalance?.rawWei === '0') blockers.push('ERA_CONFIGURED_ADDRESS_HAS_NO_NATIVE_GAS');
  if (era.tokens.some((item) => item.hasCode === false)) blockers.push('ERA_CONFIGURED_TOKEN_CODE_MISSING');
  if (era.contracts.some((item) => item.hasCode === false)) blockers.push('ERA_CONFIGURED_APP_CODE_MISSING');
  if ([...era.tokens, ...era.contracts].some((item) => item.status === 'not_configured')) blockers.push('ERA_ASSET_CONFIGURATION_INCOMPLETE');
  blockers.push('LIVE_AGENT_TASK_NOT_TESTED', 'LIVE_PAYMENT_NOT_VERIFIED');
  return {
    format: 'zk-agent-testnet-baseline', version: 1, startedAt, finishedAt: new Date().toISOString(),
    collectionOk: ethereum.status === 'observed' && era.status === 'observed',
    productAcceptance: 'not-established', paymentAcceptance: 'not-established',
    safety: { readOnly: true, explicitEraChainId: eraChainId, walletSource,
      publicConfigNamespace: current ? 'ZKSYNC_ERA_TESTNET' : 'ZKSYNC_SEPOLIA',
      privateKeyLoaded: false, walletSessionLoaded: false, globalConfigLoaded: false,
      automaticRpcFallback: false, transactionsSigned: 0, transactionsBroadcast: 0,
      allowedMethods: READ_METHODS },
    productRegistry: { chain: product.key, chainId: product.chainId, selectedEraIdentitySupported: eraChainId === product.chainId },
    networks: { ethereumSepolia: ethereum, eraTestnet: era }, blockers,
    limitations: [
      'Only the public configured wallet address is inspected; other encrypted wallets and signer control are not checked.',
      'RPC observations and block rechecks are not independent verification, finality or a trustless proof.',
      'Contract code presence does not establish issuer authenticity, ABI compatibility, AA execution or paymaster sponsorship.',
      'Gas price is an unpinned quote; no transaction budget or balance sufficiency is established.',
      'L1 raw reads do not establish generic Ethereum wallet command support or a completed bridge lifecycle.',
      'A collected read-only baseline is not live execution compatibility, a real-agent task pass or verified merchant payment.'
    ]
  };
}

export async function main(args = process.argv.slice(2)) {
  const options = parseArgs(args);
  if (options.help) {
    process.stdout.write('Usage: pnpm baseline:testnet -- --era-chain-id <300|312> [--output <new-report.json>]\nRead-only diagnostic; exit 0 means collection succeeded, NOT payment/product acceptance.\n');
    return;
  }
  let text;
  try { text = await readFile(resolve('.env'), 'utf8'); }
  catch (error) { if (error.code !== 'ENOENT') fail('CONFIG_READ_FAILED'); text = ''; }
  const report = await collectBaseline(selectPublicConfig(text, process.env), Number(options.eraChainId));
  const json = `${JSON.stringify(report, null, 2)}\n`;
  if (options.output) {
    try { await writeFile(resolve(options.output), json, { flag: 'wx' }); }
    catch { fail('OUTPUT_WRITE_FAILED'); }
  }
  process.stdout.write(json);
  if (!report.collectionOk) process.exitCode = 1;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => {
    process.stdout.write(`${JSON.stringify({ collectionOk: false, error: errorCode(error) })}\n`);
    process.exitCode = 1;
  });
}
