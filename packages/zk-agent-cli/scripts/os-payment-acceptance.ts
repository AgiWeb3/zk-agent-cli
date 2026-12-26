/** Source-checkout-only trusted operator host. Never imported by CLI/SDK/MCP. */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Transaction, parseUnits } from 'ethers';
import { AgentError, OS_EVM_PAYMENT_CANDIDATE, createLocalWorkflowExecutionStore,
  syncLocalDirectory, writeLocalFileDurably } from '@zk-agent/agent-core';
import { createEvmPaymentRecoveryReader, createEvmPaymentTransport,
  type EvmPaymentWorkflowRunInput } from '@zk-agent/provider-zksync-wallet';
import { buildUnsignedEvmPayment } from '../../provider-zksync-wallet/src/evm-payment-candidate.js';
import { defineOsPaymentConfig, executeConfiguredOsPayment, recoverConfiguredOsPayment,
  type OsPaymentOperatorConfig, type OsPaymentOperatorDependencies } from '../src/lib/os-payment-host.js';
import { readOsOperatorFile } from '../src/lib/os-payment-files.js';
import { unlockOsPaymentSigner } from '../src/lib/os-payment-keystore.js';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
function stop(code: string): never { throw new AgentError(code, 'Acceptance host stopped. Preserve the original request, journal and audit; no automatic retry is allowed.'); }
function object(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !keys.includes(key))) stop('ACCEPTANCE_PLAN_INVALID');
  return value as Record<string, unknown>;
}
function directory(value: unknown): string {
  if (typeof value !== 'string' || value.length > 1024 || !path.isAbsolute(value) || path.normalize(value) !== value || value === path.parse(value).root) stop('ACCEPTANCE_PLAN_INVALID');
  return value;
}
function within(a: string, b: string): boolean { return a === b || a.startsWith(`${b}${path.sep}`); }
export interface AcceptancePlan {
  schemaVersion: 1;
  authorizationId: string;
  expiresAt: string;
  storageDirectory: string;
  auditDirectory: string;
  maxReadRpcAttempts: number;
  config: OsPaymentOperatorConfig;
  run: EvmPaymentWorkflowRunInput & { broadcast: true };
}
function alive(plan: AcceptancePlan, now = Date.now()): void {
  const remaining = Date.parse(plan.expiresAt) - now;
  if (!(remaining > 0 && remaining <= 86_400_000)) stop('ACCEPTANCE_AUTHORIZATION_EXPIRED');
}
/** Pure validation. Does not read the wallet, create a journal or contact an RPC. */
export function defineAcceptancePlan(value: unknown, now = Date.now()): AcceptancePlan {
  const p = object(structuredClone(value), ['schemaVersion', 'authorizationId', 'expiresAt', 'storageDirectory', 'auditDirectory', 'maxReadRpcAttempts', 'config', 'run']);
  if (p.schemaVersion !== 1 || typeof p.authorizationId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(p.authorizationId) ||
      typeof p.expiresAt !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(p.expiresAt) ||
      !Number.isSafeInteger(p.maxReadRpcAttempts) || Number(p.maxReadRpcAttempts) < 1 || Number(p.maxReadRpcAttempts) > 32) stop('ACCEPTANCE_PLAN_INVALID');
  const storageDirectory = directory(p.storageDirectory), auditDirectory = directory(p.auditDirectory);
  if (within(storageDirectory, auditDirectory) || within(auditDirectory, storageDirectory)) stop('ACCEPTANCE_PLAN_INVALID');
  const config = defineOsPaymentConfig(p.config), policy = config.paymentPolicy;
  const r = object(p.run, ['requestId', 'nonce', 'gasLimit', 'maxFeePerGas', 'maxPriorityFeePerGas', 'broadcast']);
  if (r.requestId !== policy.requestId || r.broadcast !== true || policy.asset.kind !== 'erc20' ||
      parseUnits(policy.amount, policy.asset.decimals) * 100n > 125n * 10n ** BigInt(policy.asset.decimals) ||
      BigInt(policy.maxGasFeeWei) > 100_000_000_000_000n) stop('ACCEPTANCE_PLAN_INVALID');
  const run = r as unknown as AcceptancePlan['run'];
  const candidate = buildUnsignedEvmPayment({ capability: OS_EVM_PAYMENT_CANDIDATE, from: policy.sender,
    goal: { intent: 'send-token', to: policy.recipient, amount: policy.amount, tokenAddress: policy.asset.address,
      decimals: policy.asset.decimals, paymaster: { mode: 'none' } }, ...run });
  if (candidate.transaction.gasLimit * candidate.transaction.maxFeePerGas > BigInt(policy.maxGasFeeWei)) stop('ACCEPTANCE_PLAN_INVALID');
  const plan: AcceptancePlan = { schemaVersion: 1, authorizationId: p.authorizationId, expiresAt: p.expiresAt,
    storageDirectory, auditDirectory, maxReadRpcAttempts: Number(p.maxReadRpcAttempts), config, run: Object.freeze(run) };
  alive(plan, now);
  return Object.freeze(plan);
}
function unsigned(plan: AcceptancePlan) {
  const p = plan.config.paymentPolicy;
  if (p.asset.kind !== 'erc20') return stop('ACCEPTANCE_PLAN_INVALID');
  return buildUnsignedEvmPayment({ capability: OS_EVM_PAYMENT_CANDIDATE, from: p.sender,
    goal: { intent: 'send-token', to: p.recipient, amount: p.amount, tokenAddress: p.asset.address,
      decimals: p.asset.decimals, paymaster: { mode: 'none' } }, ...plan.run });
}
/** Bind public workspace runtime sources, not ignored secrets or the release archive.
 * Installed node_modules/Node binary are not attested by this seal. */
export function inspectAcceptancePlan(value: unknown) {
  const plan = defineAcceptancePlan(value);
  const files: string[] = ['package.json', 'pnpm-lock.yaml', 'tsconfig.base.json', 'packages/zk-agent-cli/scripts/os-payment-acceptance.ts'];
  for (const pkg of fs.readdirSync(path.join(root, 'packages')).sort()) {
    const base = `packages/${pkg}`;
    if (!fs.statSync(path.join(root, base)).isDirectory()) continue;
    if (fs.existsSync(path.join(root, base, 'package.json'))) files.push(`${base}/package.json`);
    function walk(relative: string): void {
      for (const name of fs.readdirSync(path.join(root, relative)).sort()) {
        const next = `${relative}/${name}`, stat = fs.lstatSync(path.join(root, next));
        if (stat.isSymbolicLink()) stop('ACCEPTANCE_SOURCE_UNSAFE');
        if (stat.isDirectory()) walk(next);
        else if (stat.isFile() && /\.(?:ts|js|json)$/.test(name)) files.push(next);
      }
    }
    if (fs.existsSync(path.join(root, base, 'src'))) walk(`${base}/src`);
  }
  const sources = files.sort().map(file => {
    const stat = fs.lstatSync(path.join(root, file));
    if (!stat.isFile() || stat.nlink !== 1) stop('ACCEPTANCE_SOURCE_UNSAFE');
    return { path: file, sha256: hash(fs.readFileSync(path.join(root, file))) };
  });
  const runtime = { node: process.version, sources };
  return { plan, seal: hash(JSON.stringify({ plan, runtime })), runtime,
    unsignedTransactionHash: Transaction.from(unsigned(plan).unsignedSerialized).unsignedHash,
    fault: 'discard-matching-broadcast-ack-only' as const,
    limits: { readRpcAttempts: plan.maxReadRpcAttempts, signatureAttempts: 1, broadcastAttempts: 1 },
    authorizationGranted: false, paymentVerified: false, resubmissionAllowed: false };
}
function privateDirectory(file: string): void {
  const s = fs.lstatSync(file);
  if (!s.isDirectory() || s.uid !== process.getuid?.() || (s.mode & 0o777) !== 0o700 || fs.realpathSync(file) !== file) stop('ACCEPTANCE_STORAGE_UNSAFE');
}
function exclusive(file: string, value: unknown): void {
  if (!writeLocalFileDurably(file, `${JSON.stringify(value)}\n`, { exclusive: true })) stop('ACCEPTANCE_ALREADY_CLAIMED');
}
type Event = { sequence: number; kind: 'read-attempt' | 'signature-attempt' | 'broadcast-attempt' | 'ack-discarded'; method?: string; hash?: string };
interface Counts { reads: number; signatures: number; broadcasts: number; discardedAcks: number }
function counts(events: Event[]): Counts {
  return { reads: events.filter(e => e.kind === 'read-attempt').length,
    signatures: events.filter(e => e.kind === 'signature-attempt').length,
    broadcasts: events.filter(e => e.kind === 'broadcast-attempt').length,
    discardedAcks: events.filter(e => e.kind === 'ack-discarded').length };
}
function readEvents(file: string): Event[] {
  const events = readOsOperatorFile(file, true).trim().split('\n').filter(Boolean).map(line => JSON.parse(line) as Event);
  for (const [i, e] of events.entries()) {
    if (e.sequence !== i + 1 || !['read-attempt', 'signature-attempt', 'broadcast-attempt', 'ack-discarded'].includes(e.kind) ||
        Object.keys(e).some(key => !['sequence', 'kind', 'method', 'hash'].includes(key))) stop('ACCEPTANCE_AUDIT_INVALID');
    if (e.kind === 'read-attempt' ? e.hash !== undefined || !['eth_chainId', 'eth_getCode', 'eth_getBalance', 'eth_getTransactionCount', 'eth_getTransactionReceipt', 'eth_getTransactionByHash', 'eth_getBlockByNumber'].includes(e.method ?? '') :
        e.kind === 'signature-attempt' ? e.method !== undefined || e.hash !== undefined :
          e.method !== undefined || typeof e.hash !== 'string' || !/^0x[a-f0-9]{64}$/.test(e.hash)) stop('ACCEPTANCE_AUDIT_INVALID');
  }
  return events;
}
/** Trusted test dependencies only; no matching JSON flags/environment switches. */
export interface AcceptanceDependencies {
  fetch?: typeof globalThis.fetch;
  terminal?: OsPaymentOperatorDependencies['terminal'];
  unlockSigner?: OsPaymentOperatorDependencies['unlockSigner'];
}
export async function runAcceptanceHost(phase: 'submit' | 'recover', value: unknown, seal: string, deps: AcceptanceDependencies = {}) {
  const inspection = inspectAcceptancePlan(value), { plan } = inspection;
  if (!/^[a-f0-9]{64}$/.test(seal) || seal !== inspection.seal) stop('ACCEPTANCE_SEAL_MISMATCH');
  if (process.env.ZK_AGENT_STORAGE_DIR !== plan.storageDirectory) stop('ACCEPTANCE_STORAGE_MISMATCH');
  privateDirectory(plan.storageDirectory);
  const audit = plan.auditDirectory;
  if (phase === 'submit' && !fs.existsSync(audit)) {
    const parent = path.dirname(audit);
    if (fs.realpathSync(parent) !== parent) stop('ACCEPTANCE_STORAGE_UNSAFE');
    fs.mkdirSync(audit, { mode: 0o700 }); syncLocalDirectory(parent);
  }
  privateDirectory(audit);
  const file = (name: string) => path.join(audit, name);
  let originalHash: string | undefined;
  if (phase === 'recover') {
    if (fs.existsSync(file('recover.claim.json'))) stop('ACCEPTANCE_ALREADY_CLAIMED');
    const claim = JSON.parse(readOsOperatorFile(file('submit.claim.json'), true));
    const done = JSON.parse(readOsOperatorFile(file('submit.finished.json'), true));
    if (claim.seal !== seal || done.seal !== seal || typeof done.transactionHash !== 'string' || !/^0x[a-f0-9]{64}$/.test(done.transactionHash)) stop('ACCEPTANCE_SUBMIT_NOT_FINISHED');
    if (done.ledgerSha256 !== hash(readOsOperatorFile(file('attempts.jsonl'), true))) stop('ACCEPTANCE_AUDIT_INVALID');
    originalHash = done.transactionHash;
  }
  exclusive(file(`${phase}.claim.json`), { seal, phase, authorizationId: plan.authorizationId });
  const ledger = file('attempts.jsonl');
  if (phase === 'submit' && !writeLocalFileDurably(ledger, '', { exclusive: true })) stop('ACCEPTANCE_ALREADY_CLAIMED');
  const events = readEvents(ledger);
  const initial = counts(events);
  if (initial.reads > plan.maxReadRpcAttempts || initial.signatures > 1 || initial.broadcasts > 1 || initial.discardedAcks > 1) stop('ACCEPTANCE_AUDIT_INVALID');
  const store = createLocalWorkflowExecutionStore();
  const record = await store.inspect(plan.run.requestId);
  if (phase === 'submit' ? record?.state !== 'reserved' : record?.txHash !== originalHash) stop('ACCEPTANCE_ORIGINAL_REQUEST_REQUIRED');
  const append = (entry: Omit<Event, 'sequence'>) => {
    const event: Event = { sequence: events.length + 1, ...entry };
    const fd = fs.openSync(ledger, fs.constants.O_WRONLY | fs.constants.O_APPEND | fs.constants.O_NOFOLLOW);
    try {
      const s = fs.fstatSync(fd);
      if (!s.isFile() || s.nlink !== 1 || s.uid !== process.getuid?.() || (s.mode & 0o777) !== 0o600) stop('ACCEPTANCE_AUDIT_INVALID');
      const data = Buffer.from(`${JSON.stringify(event)}\n`);
      if (fs.writeSync(fd, data) !== data.length) stop('ACCEPTANCE_AUDIT_INVALID');
      fs.fsyncSync(fd); events.push(event);
    } finally { fs.closeSync(fd); }
  };
  const expectedUnsigned = unsigned(plan).unsignedSerialized;
  const boundedFetch: typeof globalThis.fetch = async (url, init) => {
    alive(plan);
    if (String(url) !== plan.config.rpcUrl || init?.method !== 'POST' || init.redirect !== 'error' || typeof init.body !== 'string') stop('ACCEPTANCE_RPC_FORBIDDEN');
    const { method, params } = JSON.parse(init.body);
    if (!Array.isArray(params)) stop('ACCEPTANCE_RPC_FORBIDDEN');
    const p = plan.config.paymentPolicy;
    const addr = (v: unknown) => typeof v === 'string' ? v.toLowerCase() : '';
    let allowed = method === 'eth_chainId' && params.length === 0;
    if (phase === 'submit') {
      allowed ||= ['eth_getTransactionCount', 'eth_getBalance'].includes(method) && params.length === 2 && addr(params[0]) === p.sender && params[1] === 'pending';
      allowed ||= method === 'eth_getCode' && params.length === 2 && [p.sender, p.asset.kind === 'erc20' ? p.asset.address : ''].includes(addr(params[0])) && params[1] === 'pending';
      if (method === 'eth_sendRawTransaction' && params.length === 1 && typeof params[0] === 'string') {
        const tx = Transaction.from(params[0]);
        if (tx.unsignedSerialized !== expectedUnsigned || addr(tx.from) !== p.sender || !tx.hash || counts(events).signatures !== 1 || counts(events).broadcasts !== 0) stop('ACCEPTANCE_BROADCAST_FORBIDDEN');
        append({ kind: 'broadcast-attempt', hash: tx.hash }); allowed = true;
      }
    } else {
      allowed ||= ['eth_getTransactionReceipt', 'eth_getTransactionByHash'].includes(method) && params.length === 1 && params[0] === originalHash;
      allowed ||= method === 'eth_getBlockByNumber' && params.length === 2 && typeof params[0] === 'string' && /^0x(?:0|[1-9a-f][0-9a-f]*)$/.test(params[0]) && params[1] === false;
    }
    if (!allowed) stop('ACCEPTANCE_RPC_FORBIDDEN');
    if (method !== 'eth_sendRawTransaction') {
      if (counts(events).reads >= plan.maxReadRpcAttempts) stop('ACCEPTANCE_READ_BUDGET_EXHAUSTED');
      append({ kind: 'read-attempt', method });
    }
    // No retries, redirects, endpoint switching, cookies or HTTP cache.
    return (deps.fetch ?? globalThis.fetch)(url, { ...init, credentials: 'omit', cache: 'no-store' });
  };
  let code = 'ACCEPTANCE_STOPPED';
  try {
    if (phase === 'recover') {
      const recovery = await recoverConfiguredOsPayment({ requestId: plan.run.requestId, queryReceipt: true,
        includePaymentEvidence: true }, plan.config, store,
      config => createEvmPaymentRecoveryReader({ rpcUrl: config.rpcUrl, fetch: boundedFetch }));
      const result = { ok: true, phase, seal, counts: counts(events), recovery };
      exclusive(file('recover.finished.json'), result);
      return result;
    }
    await executeConfiguredOsPayment('run', plan.run, plan.config, { executionStore: store, terminal: deps.terminal,
      async unlockSigner(name, terminal) {
        alive(plan);
        const handle = await (deps.unlockSigner ?? unlockOsPaymentSigner)(name, terminal);
        return { dispose: () => handle.dispose(), signer: { getAddress: () => handle.signer.getAddress(),
          async signTransaction(tx) {
            alive(plan);
            if (counts(events).signatures !== 0) stop('ACCEPTANCE_SIGNATURE_FORBIDDEN');
            append({ kind: 'signature-attempt' });
            return handle.signer.signTransaction(tx);
          } } };
      },
      createTransport(config) {
        const transport = createEvmPaymentTransport({ rpcUrl: config.rpcUrl, fetch: boundedFetch });
        return { ...transport, async broadcastTransaction(raw) {
          const response = await transport.broadcastTransaction(raw);
          const localHash = Transaction.from(raw).hash;
          if (!localHash || response.hash.toLowerCase() !== localHash) stop('ACCEPTANCE_ACK_MISMATCH');
          append({ kind: 'ack-discarded', hash: localHash });
          stop('ACCEPTANCE_ACK_DISCARDED');
        } };
      } });
    stop('ACCEPTANCE_FAULT_NOT_OBSERVED');
  } catch (error) {
    // Never print signer/RPC error bodies or raw signed bytes, including nested errors.
    if (error instanceof AgentError && /^[A-Z][A-Z0-9_]{0,95}$/.test(error.code)) code = error.code;
  }
  const transactionHash = phase === 'submit' ? (await store.inspect(plan.run.requestId))?.txHash : originalHash;
  const result = { ok: false, phase, seal, code, transactionHash: transactionHash ?? null,
    faultInjected: counts(events).discardedAcks === 1, counts: counts(events),
    ledgerSha256: hash(readOsOperatorFile(ledger, true)),
    paymentVerified: false, resubmissionAllowed: false, finality: 'not-assessed' };
  exclusive(file(`${phase}.finished.json`), result);
  return result;
}
async function main(): Promise<void> {
  const [phase, flag, planFile, sealFlag, seal, ...extra] = process.argv.slice(2);
  if (!['inspect', 'submit', 'recover'].includes(phase) || flag !== '--plan' || !planFile || extra.length ||
      (phase === 'inspect' ? sealFlag !== undefined : sealFlag !== '--seal' || !seal)) stop('ACCEPTANCE_USAGE_INVALID');
  const value: unknown = JSON.parse(readOsOperatorFile(planFile));
  const result = phase === 'inspect' ? { ok: true, ...inspectAcceptancePlan(value) } : await runAcceptanceHost(phase as 'submit' | 'recover', value, seal!);
  process.stdout.write(`${JSON.stringify(result)}\n`);
  if ('ok' in result && !result.ok) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(error => {
    const code = error instanceof AgentError ? error.code : 'ACCEPTANCE_HOST_FAILED';
    process.stdout.write(`${JSON.stringify({ ok: false, code, resubmissionAllowed: false })}\n`);
    process.exitCode = 1;
  });
}
