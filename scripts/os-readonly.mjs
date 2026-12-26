import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import target from '../packages/agent-core/src/os-preview-target.json' with { type: 'json' };

// Deliberately separate from the writable network registry and all wallet/env loaders.
export const OS_PREVIEW = Object.freeze({ ...target });
export const READ_METHODS = Object.freeze([
  'eth_chainId', 'eth_blockNumber', 'eth_getBlockByNumber', 'eth_gasPrice'
]);
const safeCodes = new Set(['ARGUMENT_INVALID', 'TRANSPORT_FAILED', 'HTTP_FAILED', 'RPC_FAILED',
  'RESPONSE_INVALID', 'CHAIN_MISMATCH', 'BLOCK_CHANGED', 'REQUEST_NOT_ALLOWED', 'OUTPUT_EXISTS', 'OUTPUT_FAILED']);
const maxUint256 = (1n << 256n) - 1n;

function fail(code) { throw Object.assign(new Error(code), { code }); }
function errorCode(error) { return safeCodes.has(error?.code) ? error.code : 'RESPONSE_INVALID'; }
function quantity(value) {
  if (typeof value !== 'string' || value.length > 66 || !/^0x(?:0|[1-9a-f][0-9a-f]*)$/i.test(value)) {
    fail('RESPONSE_INVALID');
  }
  const parsed = BigInt(value);
  if (parsed > maxUint256) fail('RESPONSE_INVALID');
  return parsed;
}

export function parseArgs(args) {
  const options = {};
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--') continue;
    if (arg === '--help' || arg === '-h') { options.help = true; continue; }
    if (!['--chain-id', '--output'].includes(arg) || !args[index + 1] || args[index + 1].startsWith('--')) {
      fail('ARGUMENT_INVALID');
    }
    const key = arg === '--chain-id' ? 'chainId' : 'output';
    if (options[key] !== undefined) fail('ARGUMENT_INVALID');
    options[key] = args[++index];
  }
  if (!options.help && options.chainId !== String(OS_PREVIEW.chainId)) fail('ARGUMENT_INVALID');
  return options;
}

/** No config/env/wallet access or signing; all RPC parameters are generated here. */
export async function probeOs({ expectedChainId, fetchImpl = fetch }) {
  if (expectedChainId !== OS_PREVIEW.chainId) fail('ARGUMENT_INVALID');
  const report = {
    format: 'zk-agent-os-readonly', version: 1, startedAt: new Date().toISOString(),
    target: { key: OS_PREVIEW.key, expectedChainId, documentedVm: OS_PREVIEW.documentedVm,
      source: OS_PREVIEW.source, sourceCheckedOn: OS_PREVIEW.sourceCheckedOn },
    collectionOk: false, requestsSent: 0, methodsUsed: [],
    acceptance: { networkRegistered: false, vmVerified: false, paymentVerified: false,
      writable: false, delegationValidated: false, finality: 'not-assessed', resubmissionAllowed: false }
  };
  const methods = new Set();
  try {
    const rpc = async (method, params = []) => {
      if (!READ_METHODS.includes(method) || report.requestsSent >= 6) fail('REQUEST_NOT_ALLOWED');
      const id = ++report.requestsSent;
      methods.add(method);
      let response;
      try {
        response = await fetchImpl(OS_PREVIEW.rpcUrl, {
          method: 'POST', headers: { 'content-type': 'application/json' }, redirect: 'error',
          body: JSON.stringify({ jsonrpc: '2.0', id, method, params }), signal: AbortSignal.timeout(15_000)
        });
      } catch { fail('TRANSPORT_FAILED'); }
      if (!response.ok) fail('HTTP_FAILED');
      let data;
      try { data = await response.json(); } catch { fail('RESPONSE_INVALID'); }
      if (!data || Array.isArray(data) || data.jsonrpc !== '2.0' || data.id !== id ||
          !Object.hasOwn(data, 'result') || Object.hasOwn(data, 'error')) {
        fail(data && Object.hasOwn(data, 'error') ? 'RPC_FAILED' : 'RESPONSE_INVALID');
      }
      return data.result;
    };
    report.actualChainId = quantity(await rpc('eth_chainId')).toString();
    if (report.actualChainId !== String(expectedChainId)) fail('CHAIN_MISMATCH');
    const blockTag = await rpc('eth_blockNumber');
    const number = quantity(blockTag).toString();
    const readBlock = async () => {
      const block = await rpc('eth_getBlockByNumber', [blockTag, false]);
      if (!block || Array.isArray(block) || quantity(block.number).toString() !== number ||
          typeof block.hash !== 'string' || !/^0x[a-f0-9]{64}$/i.test(block.hash)) fail('RESPONSE_INVALID');
      return { number, hash: block.hash.toLowerCase(), timestampSeconds: quantity(block.timestamp).toString(),
        baseFeePerGasWei: block.baseFeePerGas === undefined ? null : quantity(block.baseFeePerGas).toString() };
    };
    report.block = await readBlock();
    report.gasPriceWei = quantity(await rpc('eth_gasPrice')).toString();
    if (quantity(await rpc('eth_chainId')).toString() !== report.actualChainId) fail('CHAIN_MISMATCH');
    if (JSON.stringify(await readBlock()) !== JSON.stringify(report.block)) fail('BLOCK_CHANGED');
    report.snapshotConsistency = 'rechecked';
    report.collectionOk = true;
  } catch (error) { report.error = errorCode(error); }
  report.methodsUsed = [...methods];
  report.completedAt = new Date().toISOString();
  return report;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    process.stdout.write('Usage: pnpm probe:os -- --chain-id 8022833 [--output <new-file.json>]\n' +
      'Public OS preview reads only; no .env, wallet, signer, write registration or default-chain changes.\n');
    return;
  }
  const report = await probeOs({ expectedChainId: Number(options.chainId) });
  const text = `${JSON.stringify(report, null, 2)}\n`;
  if (options.output) {
    try { await writeFile(resolve(options.output), text, { flag: 'wx', mode: 0o600 }); }
    catch (error) { fail(error?.code === 'EEXIST' ? 'OUTPUT_EXISTS' : 'OUTPUT_FAILED'); }
  }
  process.stdout.write(text);
  if (!report.collectionOk) process.exitCode = 1;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => {
    process.stdout.write(`${JSON.stringify({ collectionOk: false, error: errorCode(error) })}\n`);
    process.exitCode = 1;
  });
}
