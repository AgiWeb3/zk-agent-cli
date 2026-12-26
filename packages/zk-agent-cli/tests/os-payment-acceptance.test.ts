import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { defineAcceptancePlan, inspectAcceptancePlan, runAcceptanceHost } from '../scripts/os-payment-acceptance.js';
import { withEvaluationStorage, withoutEvaluationNetwork } from '../../agent-tools/evals/workflow-fixture.mjs';
import { snapshotFiles, assertFilesUnchanged } from '../../agent-tools/tests/fixtures/workflow-reconciliation.mjs';
import { acceptanceFixture } from './fixtures/os-payment-acceptance.js';

async function isolated(run: (f: Awaited<ReturnType<typeof acceptanceFixture>>) => Promise<void>) {
  await withoutEvaluationNetwork(async (network: { attempts: number }) => withEvaluationStorage(async (home: string) => {
    await run(await acceptanceFixture(home)); assert.equal(network.attempts, 0);
  }));
}
function audit(f: Awaited<ReturnType<typeof acceptanceFixture>>, name: string) { return path.join(f.raw.auditDirectory, name); }

test('inspection binds public plan, fees, source and Node without wallet/network/audit effects', () => isolated(async f => {
  const before = snapshotFiles();
  const result = f.inspect();
  assert.match(result.seal, /^[a-f0-9]{64}$/); assert.equal(f.inspect().seal, result.seal);
  assert.ok(result.runtime.sources.some(s => s.path.endsWith('/os-payment-host.ts')));
  assert.ok(result.runtime.sources.some(s => s.path === 'pnpm-lock.yaml'));
  assert.ok(result.runtime.sources.every(s => !s.path.includes('/os-signers/') && !s.path.endsWith('/.env')));
  assert.equal(result.authorizationGranted, false); assert.equal(result.limits.broadcastAttempts, 1);
  assert.equal(fs.existsSync(f.raw.auditDirectory), false); assertFilesUnchanged(before);
  inspectAcceptancePlan({ ...f.raw, storageDirectory: '/nonexistent/explicit-wallet', auditDirectory: '/nonexistent/separate-audit' });
  assert.equal(f.node.methods.length, 0); assert.equal(f.node.unlocks, 0);
}));

const invalids: Array<[string, (p: any) => void]> = [
  ['unknown field', p => p.password = 'SYNTHETIC-NEVER-ACCEPT'],
  ['missing field', p => delete p.authorizationId],
  ['expired', p => p.expiresAt = new Date(Date.now() - 1).toISOString()],
  ['long validity', p => p.expiresAt = new Date(Date.now() + 86_500_000).toISOString()],
  ['relative storage', p => p.storageDirectory = 'local-wallet'],
  ['overlapping audit', p => p.auditDirectory = `${p.storageDirectory}/audit`],
  ['reversed overlap', p => p.auditDirectory = path.dirname(p.storageDirectory)],
  ['non-normalized path', p => p.auditDirectory += '/..'],
  ['zero budget', p => p.maxReadRpcAttempts = 0],
  ['excess budget', p => p.maxReadRpcAttempts = 33],
  ['noninteger budget', p => p.maxReadRpcAttempts = 1.5],
  ['request replacement', p => p.run.requestId = 'new-id'],
  ['broadcast off', p => p.run.broadcast = false],
  ['run secret', p => p.run.password = 'SYNTHETIC'],
  ['negative nonce', p => p.run.nonce = -1],
  ['bad gas', p => p.run.gasLimit = '0'],
  ['fee order', p => p.run.maxPriorityFeePerGas = '3'],
  ['policy cap', p => p.config.paymentPolicy.maxGasFeeWei = '100000000000001'],
  ['transaction cap', p => p.run.maxFeePerGas = '2000000001'],
  ['too much token', p => p.config.paymentPolicy.amount = '1.250001'],
  ['native instead', p => p.config.paymentPolicy.asset = { kind: 'native' }],
  ['rpc credentials', p => p.config.rpcUrl = 'https://user:pass@synthetic.invalid/'],
  ['config secret', p => p.config.privateKey = 'SYNTHETIC'],
  ['wrong chain', p => p.config.paymentPolicy.chainId = 312]
];
for (const [label, change] of invalids) test(`strict plan rejects ${label} without effects`, () => isolated(async f => {
  const before = snapshotFiles(), plan = structuredClone(f.raw); change(plan);
  assert.throws(() => defineAcceptancePlan(plan)); assert.equal(fs.existsSync(f.raw.auditDirectory), false);
  assertFilesUnchanged(before); assert.equal(f.node.methods.length, 0); assert.equal(f.node.unlocks, 0);
}));

test('whole-token decimals are allowed and caps remain exact', () => isolated(async f => {
  const plan = structuredClone(f.raw); plan.config.paymentPolicy.amount = '1';
  if (plan.config.paymentPolicy.asset.kind === 'erc20') plan.config.paymentPolicy.asset.decimals = 0;
  assert.equal(defineAcceptancePlan(plan).config.paymentPolicy.amount, '1');
  plan.config.paymentPolicy.amount = '2'; assert.throws(() => defineAcceptancePlan(plan));
}));

test('seal/explicit storage mismatch and symlink storage stop before claim or RPC', () => isolated(async f => {
  const before = snapshotFiles();
  await assert.rejects(runAcceptanceHost('submit', f.raw, '0'.repeat(64), f.deps), { code: 'ACCEPTANCE_SEAL_MISMATCH' });
  const seal = f.inspect().seal;
  process.env.ZK_AGENT_STORAGE_DIR = f.raw.storageDirectory + '-wrong';
  await assert.rejects(runAcceptanceHost('submit', f.raw, seal, f.deps), { code: 'ACCEPTANCE_STORAGE_MISMATCH' });
  const link = path.join(path.dirname(f.raw.storageDirectory), 'wallet-link'); fs.symlinkSync(f.raw.storageDirectory, link);
  f.raw.storageDirectory = link; process.env.ZK_AGENT_STORAGE_DIR = link;
  await assert.rejects(runAcceptanceHost('submit', f.raw, f.inspect().seal, f.deps), { code: 'ACCEPTANCE_STORAGE_UNSAFE' });
  assert.equal(fs.existsSync(f.raw.auditDirectory), false); assert.equal(f.node.methods.length, 0); assertFilesUnchanged(before);
}));

for (const fault of ['', 'decline', 'cancel', 'unlock', 'chain', 'nonce', 'code', 'rpc', 'http', 'broadcast', 'wrong-ack']) {
  test(`one-shot host ${fault || 'drops matching ACK'}; never retries or leaks RPC/signer data`, () => isolated(async f => {
    f.node.fault = fault; const seal = f.inspect().seal;
    const result = await runAcceptanceHost('submit', f.raw, seal, f.deps);
    assert.equal(result.ok, false);
    if (!('faultInjected' in result)) assert.fail('Expected submit receipt');
    const broadcasted = ['', 'broadcast', 'wrong-ack'].includes(fault);
    assert.equal(result.faultInjected, fault === '');
    assert.equal(result.counts.signatures, broadcasted ? 1 : 0);
    assert.equal(result.counts.broadcasts, broadcasted ? 1 : 0);
    assert.equal(f.node.methods.filter(m => m === 'eth_sendRawTransaction').length, broadcasted ? 1 : 0);
    assert.equal(f.node.signatures, result.counts.signatures);
    if (broadcasted) assert.equal((await f.store.inspect(f.start.requestId))?.txHash, f.node.hash);
    const text = JSON.stringify(result) + fs.readdirSync(f.raw.auditDirectory).map(name => fs.readFileSync(audit(f, name), 'utf8')).join('');
    if (f.node.rawSigned) assert.ok(!text.includes(f.node.rawSigned));
    assert.ok(!text.includes(f.wallet.privateKey)); assert.ok(!text.includes('SYNTHETIC_SECRET_ERROR'));
    for (const name of fs.readdirSync(f.raw.auditDirectory)) assert.equal(fs.statSync(audit(f, name)).mode & 0o777, 0o600);
    const before = snapshotFiles(), methods = f.node.methods.length, unlocks = f.node.unlocks;
    await assert.rejects(runAcceptanceHost('submit', f.raw, seal, f.deps), { code: 'ACCEPTANCE_ALREADY_CLAIMED' });
    assert.equal(f.node.methods.length, methods); assert.equal(f.node.unlocks, unlocks); assertFilesUnchanged(before);
  }));
}

for (const limit of [1, 10, 12]) test(`durable shared RPC attempt cap ${limit} cannot be exceeded`, () => isolated(async f => {
  f.raw.maxReadRpcAttempts = limit; const seal = f.inspect().seal;
  const submitted = await runAcceptanceHost('submit', f.raw, seal, f.deps);
  assert.ok(submitted.counts.reads <= limit);
  assert.equal(submitted.counts.reads, f.node.methods.filter(m => m !== 'eth_sendRawTransaction').length);
  if ('transactionHash' in submitted && submitted.transactionHash) {
    const before = snapshotFiles();
    const recovered = await runAcceptanceHost('recover', f.raw, seal, f.deps);
    assert.ok(recovered.counts.reads <= limit); assertFilesUnchanged(before);
    assert.equal(f.node.signatures, 1); assert.ok(f.node.methods.filter(m => m === 'eth_sendRawTransaction').length <= 1);
  }
}));

for (const fault of ['', 'missing', 'reverted', 'receipt-rpc']) test(`cold original-hash recovery ${fault || 'included'} stays read-only and conservative`, () => isolated(async f => {
  const seal = f.inspect().seal;
  await runAcceptanceHost('submit', f.raw, seal, f.deps);
  f.node.fault = fault;
  const before = snapshotFiles(), unlocks = f.node.unlocks, readStart = f.node.methods.length;
  const recovered = await runAcceptanceHost('recover', f.raw, seal, f.deps);
  if (fault === 'receipt-rpc') assert.equal(recovered.ok, false);
  else {
    assert.equal(recovered.ok, true);
    if (!('recovery' in recovered)) assert.fail('Expected recovery');
    assert.equal(recovered.recovery.status, fault === 'missing' ? 'receipt-not-found' : fault === 'reverted' ? 'included-reverted' : 'included-success');
    assert.equal(recovered.recovery.paymentVerified, false); assert.equal(recovered.recovery.resubmissionAllowed, false);
    assert.equal(recovered.recovery.finality, 'not-assessed');
  }
  assert.equal(f.node.unlocks, unlocks); assert.equal(f.node.signatures, 1);
  assert.ok(f.node.methods.slice(readStart).every(m => ['eth_chainId', 'eth_getTransactionReceipt', 'eth_getTransactionByHash', 'eth_getBlockByNumber'].includes(m)));
  const rpcCount = f.node.methods.length;
  await assert.rejects(runAcceptanceHost('recover', f.raw, seal, f.deps), { code: 'ACCEPTANCE_ALREADY_CLAIMED' });
  assert.equal(f.node.methods.length, rpcCount); assertFilesUnchanged(before);
}));

test('unfinished submit and altered ledger cannot authorize recovery', () => isolated(async f => {
  const seal = f.inspect().seal; await runAcceptanceHost('submit', f.raw, seal, f.deps);
  const finished = fs.readFileSync(audit(f, 'submit.finished.json'));
  fs.unlinkSync(audit(f, 'submit.finished.json'));
  const methods = f.node.methods.length;
  await assert.rejects(runAcceptanceHost('recover', f.raw, seal, f.deps));
  fs.writeFileSync(audit(f, 'submit.finished.json'), finished, { mode: 0o600 });
  fs.appendFileSync(audit(f, 'attempts.jsonl'), '{"sequence":999,"kind":"read-attempt"}\n');
  await assert.rejects(runAcceptanceHost('recover', f.raw, seal, f.deps), { code: 'ACCEPTANCE_AUDIT_INVALID' });
  assert.equal(fs.existsSync(audit(f, 'recover.claim.json')), false); assert.equal(f.node.methods.length, methods);
}));

test('expiry during approval stops before unlock/signature and retains the claim', () => isolated(async f => {
  const seal = f.inspect().seal, clock = Date.now;
  f.deps.terminal!.approve = async () => { Date.now = () => clock() + 7_200_000; return true; };
  try {
    const result = await runAcceptanceHost('submit', f.raw, seal, f.deps);
    assert.equal(result.ok, false);
    if (!('code' in result)) assert.fail('Expected stopped receipt');
    assert.equal(result.code, 'ACCEPTANCE_AUTHORIZATION_EXPIRED');
    assert.equal(f.node.unlocks, 0); assert.equal(result.counts.signatures, 0); assert.equal(result.counts.broadcasts, 0);
    assert.ok(fs.existsSync(audit(f, 'submit.claim.json')));
  } finally { Date.now = clock; }
}));

test('concurrent submit processes share an exclusive claim, not a second payment', () => isolated(async f => {
  const seal = f.inspect().seal;
  const results = await Promise.allSettled([runAcceptanceHost('submit', f.raw, seal, f.deps), runAcceptanceHost('submit', f.raw, seal, f.deps)]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  const rejected = results.find(r => r.status === 'rejected');
  assert.equal(rejected?.status === 'rejected' && rejected.reason.code, 'ACCEPTANCE_ALREADY_CLAIMED');
  assert.equal(f.node.signatures, 1); assert.equal(f.node.methods.filter(m => m === 'eth_sendRawTransaction').length, 1);
}));

test('unknown/unreserved original request cannot initialize or replace a journal', () => isolated(async f => {
  f.raw.run.requestId = 'never-reserved'; f.raw.config.paymentPolicy.requestId = 'never-reserved';
  const seal = f.inspect().seal, before = snapshotFiles();
  await assert.rejects(runAcceptanceHost('submit', f.raw, seal, f.deps), { code: 'ACCEPTANCE_ORIGINAL_REQUEST_REQUIRED' });
  assert.equal(f.node.unlocks, 0); assert.equal(f.node.methods.length, 0); assertFilesUnchanged(before);
}));
