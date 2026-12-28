import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  AgentError,
  createLocalWorkflowExecutionStore,
  writeEncryptedStorageRecordDurably,
  type WorkflowExecutionRequest
} from '@zk-agent/agent-core';

import { createLocalBusinessPaymentStore, type BusinessPaymentScope } from '../src/business-reservation.ts';
import { businessPaymentTermsBinding } from '../src/business-terms.ts';
import { businessScope, businessTerms, businessRequest, businessAction, mockTxHash } from './fixtures/business-payment.mjs';

const collection = 'business-payment-reservations';
const key = businessPaymentTermsBinding(businessTerms()).businessKey;
const recordFile = (root: string) => path.join(root, collection, `${key}.json`);
const lockFile = (root: string) => path.join(root, collection, `${key}.lock`);
const workerFile = fileURLToPath(new URL('./fixtures/business-reservation-worker.mjs', import.meta.url));
const packageRoot = fileURLToPath(new URL('..', import.meta.url));
const code = (expected: string) => (error: unknown) => error instanceof AgentError && error.code === expected;

async function isolated(run: (root: string, children: ChildProcess[]) => Promise<void>, initialized = true) {
  const previous = process.env.ZK_AGENT_STORAGE_DIR;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-b2-reservation-'));
  const children: ChildProcess[] = [];
  process.env.ZK_AGENT_STORAGE_DIR = root;
  try {
    // Explicit synthetic application initialization; the business store never bootstraps a key.
    if (initialized) await writeEncryptedStorageRecordDurably('synthetic-app-setup', 'seed', { synthetic: true }, true);
    await run(root, children);
  } finally {
    for (const child of children) {
      if (child.exitCode === null && child.signalCode === null) {
        const closed = new Promise(resolve => child.once('close', resolve));
        child.kill('SIGKILL'); await closed;
      }
    }
    if (previous === undefined) delete process.env.ZK_AGENT_STORAGE_DIR;
    else process.env.ZK_AGENT_STORAGE_DIR = previous;
    fs.rmSync(root, { recursive: true, force: true });
  }
}

function startWorker(root: string, children: ChildProcess[], mode: string) {
  const child = spawn(process.execPath, ['--import', 'tsx', workerFile, mode], {
    cwd: packageRoot,
    env: { PATH: process.env.PATH, HOME: root, USERPROFILE: root,
      ZK_AGENT_STORAGE_DIR: root, ZK_AGENT_ENFORCE_TEST_STORAGE: '1' },
    stdio: ['ignore', 'ignore', 'pipe', 'ipc']
  });
  children.push(child);
  const messages: any[] = [];
  const waiters = new Set<() => void>();
  let closed = false, stderr = '';
  let failed: Error | undefined;
  child.stderr?.on('data', data => { stderr += String(data); });
  child.on('message', message => { messages.push(message); for (const notify of waiters) notify(); });
  child.on('error', error => { failed = error; for (const notify of waiters) notify(); });
  const exit = new Promise<void>(resolve => child.once('close', () => {
    closed = true; for (const notify of waiters) notify(); resolve();
  }));
  const next = (type: string): Promise<any> => new Promise((resolve, reject) => {
    const timer = setTimeout(() => { waiters.delete(check); reject(new Error(`Worker timeout: ${type}; ${stderr}`)); }, 15_000);
    function check() {
      const index = messages.findIndex(message => message.type === type);
      if (index >= 0 || failed || closed) {
        clearTimeout(timer); waiters.delete(check);
        if (index >= 0) resolve(messages.splice(index, 1)[0]);
        else reject(failed ?? new Error(`Worker exited before ${type}: ${stderr}`));
      }
    }
    waiters.add(check); check();
  });
  return { child, next, exit, begin: async () => { await next('ready'); child.send({ type: 'begin' }); } };
}

function assertNoAuthority(view: { authorizationVerified: boolean; paymentVerified: boolean; resubmissionAllowed: boolean }) {
  assert.equal(view.authorizationVerified, false);
  assert.equal(view.paymentVerified, false);
  assert.equal(view.resubmissionAllowed, false);
}

async function waitForBoundary(root: string, child: ChildProcess) {
  const deadline = Date.now() + 15_000;
  while (!fs.existsSync(path.join(root, 'test-boundary'))) {
    assert.equal(child.exitCode, null, 'Worker must reach the requested crash boundary');
    if (Date.now() > deadline) throw new Error('Crash boundary timed out');
    await new Promise(resolve => setTimeout(resolve, 10));
  }
}

function mockSubmissions(root: string): number {
  const file = path.join(root, 'mock-submissions.log');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n').length : 0;
}

test('B2 inspect is read-only on a missing root and reserve never initializes a key', async () => isolated(async root => {
  const missing = path.join(root, 'absent');
  process.env.ZK_AGENT_STORAGE_DIR = missing;
  const store = createLocalBusinessPaymentStore(businessScope);
  assert.deepEqual(await store.inspect(businessTerms()), {
    reservation: null, locked: false, authorizationVerified: false, paymentVerified: false, resubmissionAllowed: false
  });
  await assert.rejects(() => store.reserve(businessTerms()), code('BUSINESS_PAYMENT_STORAGE_NOT_INITIALIZED'));
  assert.equal(fs.existsSync(missing), false);
  assert.deepEqual(fs.readdirSync(root), []);
}, false));

for (const scope of [null, {}, [], { ...businessScope, approved: true }, { ...businessScope, buyerId: '../other' }]) {
  test(`B2 requires a strict explicit host scope: ${JSON.stringify(scope)}`, async () => isolated(async root => {
    assert.throws(() => createLocalBusinessPaymentStore(scope as BusinessPaymentScope), code('BUSINESS_PAYMENT_SCOPE_INVALID'));
    assert.deepEqual(fs.readdirSync(root), []);
  }, false));
}

for (const field of ['namespace', 'buyerId', 'supplierId'] as const) {
  test(`B2 rejects caller ${field} changes before creating records or locks`, async () => isolated(async root => {
    const store = createLocalBusinessPaymentStore(businessScope), terms = businessTerms();
    terms[field] += '-other';
    await assert.rejects(() => store.reserve(terms), code('BUSINESS_PAYMENT_SCOPE_MISMATCH'));
    await assert.rejects(() => store.inspect(terms), code('BUSINESS_PAYMENT_SCOPE_MISMATCH'));
    assert.equal(fs.existsSync(path.join(root, collection)), false);
  }));
}

test('B2 snapshots host scope and terms; repeated reservations retain exact original ciphertext and mapping', async () => isolated(async root => {
  const scope = { ...businessScope }, original = businessTerms();
  const store = createLocalBusinessPaymentStore(scope);
  scope.buyerId = 'changed-after-construction';
  const first = await store.reserve(original), before = fs.readFileSync(recordFile(root));
  assert.equal(first.status, 'created');
  assert.equal(first.reservation.workflowRequestId, `b2b-${key}`);
  assertNoAuthority(first);
  assert.ok(Object.isFrozen(first.reservation));
  original.service.reference = 'modified-after-reservation';
  assert.equal(first.reservation.terms.service.reference, 'fixed-data-v1');
  const next = await store.reserve(businessTerms());
  assert.equal(next.status, 'existing');
  assert.deepEqual(next.reservation, first.reservation);
  assert.deepEqual(fs.readFileSync(recordFile(root)), before);
  assert.equal(fs.statSync(recordFile(root)).mode & 0o777, 0o600);
  assert.equal(before.toString().includes('fixed-data-v1'), false);
  assert.equal(fs.existsSync(lockFile(root)), false);
  const view = await store.inspect(businessTerms());
  assert.deepEqual(view.reservation, first.reservation); assertNoAuthority(view);
}));

const conflicting: [string, (terms: ReturnType<typeof businessTerms>) => void][] = [
  ['amount', terms => { terms.payment.amountBaseUnits = '1250001'; }],
  ['recipient', terms => { terms.payment.recipient = `0x${'66'.repeat(20)}`; }],
  ['chain', terms => { terms.payment.chainId = 11155111; }],
  ['token', terms => { terms.payment.asset.address = `0x${'77'.repeat(20)}`; }],
  ['runtime pin', terms => { terms.payment.asset.runtimeCodeHash = `0x${'88'.repeat(32)}`; }],
  ['fee ceiling', terms => { terms.payment.maxGasFeeWei = '10000000000001'; }],
  ['service', terms => { terms.service.termsHash = `0x${'99'.repeat(32)}`; }],
  ['validity', terms => { terms.validity.expiresAt = '2026-12-29T00:00:00.000Z'; }]
];
for (const [label, change] of conflicting) {
  test(`B2 same-business ${label} conflict never overwrites the original mapping`, async () => isolated(async root => {
    const store = createLocalBusinessPaymentStore(businessScope);
    await store.reserve(businessTerms()); const before = fs.readFileSync(recordFile(root));
    const changed = businessTerms(); change(changed);
    await assert.rejects(() => store.reserve(changed), code('BUSINESS_PAYMENT_TERMS_CONFLICT'));
    await assert.rejects(() => store.inspect(changed), code('BUSINESS_PAYMENT_TERMS_CONFLICT'));
    assert.deepEqual(fs.readFileSync(recordFile(root)), before);
    assert.equal(fs.existsSync(lockFile(root)), false);
  }));
}

test('B2 rejects workflow ID override and legacy metadata, but separates legitimate business IDs/scopes', async () => isolated(async root => {
  const store = createLocalBusinessPaymentStore(businessScope);
  for (const extra of [{ requestId: 'replacement-001' }, { workflowRequestId: 'replacement-002' }, { metadata: { invoiceId: 'invoice-001' } }]) {
    await assert.rejects(() => store.reserve({ ...businessTerms(), ...extra }), code('BUSINESS_PAYMENT_TERMS_INVALID'));
  }
  assert.equal(fs.existsSync(path.join(root, collection)), false);
  const first = await store.reserve(businessTerms());
  const otherTerms = { ...businessTerms(), businessId: 'invoice-002' };
  const second = await store.reserve(otherTerms);
  assert.notEqual(first.reservation.workflowRequestId, second.reservation.workflowRequestId);
  const otherScope = { ...businessScope, buyerId: 'other-trusted-buyer' };
  const third = await createLocalBusinessPaymentStore(otherScope).reserve({ ...businessTerms(), ...otherScope });
  assert.notEqual(first.reservation.workflowRequestId, third.reservation.workflowRequestId);
}));

test('B2 storage root is pinned; switching or removing the environment does not allocate elsewhere', async () => isolated(async root => {
  const store = createLocalBusinessPaymentStore(businessScope);
  process.env.ZK_AGENT_STORAGE_DIR = path.join(root, 'other');
  await assert.rejects(() => store.reserve(businessTerms()), code('BUSINESS_PAYMENT_STORAGE_ROOT_CHANGED'));
  await assert.rejects(() => store.inspect(businessTerms()), code('BUSINESS_PAYMENT_STORAGE_ROOT_CHANGED'));
  assert.equal(fs.existsSync(path.join(root, 'other')), false);
  delete process.env.ZK_AGENT_STORAGE_DIR;
  await assert.rejects(() => store.inspect(businessTerms()), code('BUSINESS_PAYMENT_STORAGE_ROOT_CHANGED'));
}));

test('B2 root change across an await leaves the original lock and does not write another root', async t => isolated(async root => {
  const store = createLocalBusinessPaymentStore(businessScope);
  await store.reserve(businessTerms());
  const original = fs.readFileSync, other = path.join(root, 'other');
  const mocked = t.mock.method(fs, 'readFileSync', (...args: Parameters<typeof fs.readFileSync>) => {
    const result = original(...args);
    if (String(args[0]) === recordFile(root)) queueMicrotask(() => { process.env.ZK_AGENT_STORAGE_DIR = other; });
    return result;
  });
  try { await assert.rejects(() => store.reserve(businessTerms()), code('BUSINESS_PAYMENT_STORAGE_ROOT_CHANGED')); }
  finally { mocked.mock.restore(); process.env.ZK_AGENT_STORAGE_DIR = root; }
  assert.equal((await store.inspect(businessTerms())).locked, true);
  assert.equal(fs.existsSync(other), false);
}));

test('B2 corrupt ciphertext is never replaced, and inspect does not mutate evidence', async () => isolated(async root => {
  const store = createLocalBusinessPaymentStore(businessScope);
  await store.reserve(businessTerms());
  fs.writeFileSync(recordFile(root), 'synthetic-corrupt-ciphertext');
  await assert.rejects(() => store.inspect(businessTerms()), code('BUSINESS_PAYMENT_RESERVATION_CORRUPT'));
  await assert.rejects(() => store.reserve(businessTerms()), code('BUSINESS_PAYMENT_RESERVATION_CORRUPT'));
  assert.equal(fs.readFileSync(recordFile(root), 'utf8'), 'synthetic-corrupt-ciphertext');
}));

for (const field of ['format', 'version', 'businessKey', 'termsDigest', 'workflowRequestId', 'terms', 'createdAt', 'extra']) {
  test(`B2 rejects decrypted record corruption in ${field}`, async () => isolated(async root => {
    const store = createLocalBusinessPaymentStore(businessScope);
    const saved = structuredClone((await store.reserve(businessTerms())).reservation) as Record<string, unknown>;
    saved[field] = field === 'terms' ? { ...businessTerms(), businessId: 'changed-business' } : 'synthetic-tampering';
    await writeEncryptedStorageRecordDurably(collection, key, saved);
    const before = fs.readFileSync(recordFile(root));
    await assert.rejects(() => store.inspect(businessTerms()), code('BUSINESS_PAYMENT_RESERVATION_CORRUPT'));
    await assert.rejects(() => store.reserve(businessTerms()), code('BUSINESS_PAYMENT_RESERVATION_CORRUPT'));
    assert.deepEqual(fs.readFileSync(recordFile(root)), before);
  }));
}

for (const missing of [true, false]) {
  test(`B2 ${missing ? 'missing' : 'truncated'} original key is never reinitialized by old or new business`, async () => isolated(async root => {
    const store = createLocalBusinessPaymentStore(businessScope);
    await store.reserve(businessTerms()); const before = fs.readFileSync(recordFile(root));
    const keyFile = path.join(root, '.encryption-key');
    if (missing) fs.unlinkSync(keyFile); else fs.writeFileSync(keyFile, Buffer.alloc(31));
    await assert.rejects(() => store.inspect(businessTerms()), code('BUSINESS_PAYMENT_RESERVATION_CORRUPT'));
    await assert.rejects(() => store.reserve(businessTerms()), code('BUSINESS_PAYMENT_STORAGE_NOT_INITIALIZED'));
    await assert.rejects(() => store.reserve({ ...businessTerms(), businessId: 'invoice-002' }), code('BUSINESS_PAYMENT_STORAGE_NOT_INITIALIZED'));
    assert.equal(fs.existsSync(keyFile), !missing);
    if (!missing) assert.equal(fs.statSync(keyFile).size, 31);
    assert.deepEqual(fs.readFileSync(recordFile(root)), before);
  }));
}

test('B2 a key lost across allocation await is not recreated and leaves the original lock', async t => isolated(async root => {
  const store = createLocalBusinessPaymentStore(businessScope), original = fs.existsSync;
  const keyFile = path.join(root, '.encryption-key');
  const mocked = t.mock.method(fs, 'existsSync', (...args: Parameters<typeof fs.existsSync>) => {
    const found = original(...args);
    if (String(args[0]) === recordFile(root) && !found) queueMicrotask(() => fs.unlinkSync(keyFile));
    return found;
  });
  try { await assert.rejects(() => store.reserve(businessTerms()), code('BUSINESS_PAYMENT_STORAGE_FAILED')); }
  finally { mocked.mock.restore(); }
  assert.equal(fs.existsSync(keyFile), false); assert.equal(fs.existsSync(recordFile(root)), false);
  assert.equal((await store.inspect(businessTerms())).locked, true);
}));

for (const boundary of ['lock', 'record']) {
  test(`B2 directory flush failure after ${boundary} publication retains the lock and refuses retry`, async t => isolated(async root => {
    const store = createLocalBusinessPaymentStore(businessScope);
    const link = fs.linkSync, flush = fs.fsyncSync;
    let published = false;
    const linkMock = t.mock.method(fs, 'linkSync', (...args: Parameters<typeof fs.linkSync>) => {
      const result = link(...args);
      if (String(args[1]) === (boundary === 'lock' ? lockFile(root) : recordFile(root))) published = true;
      return result;
    });
    const syncMock = t.mock.method(fs, 'fsyncSync', (fd: number) => {
      if (published && fs.fstatSync(fd).isDirectory()) throw new Error('synthetic directory-flush failure');
      return flush(fd);
    });
    try { await assert.rejects(() => store.reserve(businessTerms()), code('BUSINESS_PAYMENT_STORAGE_FAILED')); }
    finally { linkMock.mock.restore(); syncMock.mock.restore(); }
    const view = await store.inspect(businessTerms());
    assert.equal(view.locked, true); assert.equal(Boolean(view.reservation), boundary === 'record');
    assertNoAuthority(view);
    await assert.rejects(() => store.reserve(businessTerms()), code('BUSINESS_PAYMENT_LOCKED'));
  }));
}

test('B2 record publication failure retains the business lock without a partial record', async t => isolated(async root => {
  const store = createLocalBusinessPaymentStore(businessScope), original = fs.linkSync;
  const mocked = t.mock.method(fs, 'linkSync', (...args: Parameters<typeof fs.linkSync>) => {
    if (String(args[1]) === recordFile(root)) throw new Error('synthetic publication failure');
    return original(...args);
  });
  try { await assert.rejects(() => store.reserve(businessTerms()), code('BUSINESS_PAYMENT_STORAGE_FAILED')); }
  finally { mocked.mock.restore(); }
  assert.equal(fs.existsSync(recordFile(root)), false);
  assert.equal((await store.inspect(businessTerms())).locked, true);
}));

test('B2 encrypted record write failure retains the lock without publishing partial ciphertext', async t => isolated(async root => {
  const store = createLocalBusinessPaymentStore(businessScope), original = fs.writeFileSync;
  const mocked = t.mock.method(fs, 'writeFileSync', (...args: Parameters<typeof fs.writeFileSync>) => {
    if (typeof args[1] === 'string' && args[1].includes('"authTag"')) throw new Error('synthetic file-write failure');
    return original(...args);
  });
  try { await assert.rejects(() => store.reserve(businessTerms()), code('BUSINESS_PAYMENT_STORAGE_FAILED')); }
  finally { mocked.mock.restore(); }
  assert.deepEqual(fs.readdirSync(path.join(root, collection)), [`${key}.lock`]);
  assert.equal((await store.inspect(businessTerms())).reservation, null);
}));

test('B2 exclusive publication refuses a competing existing file rather than replacing it', async t => isolated(async root => {
  const store = createLocalBusinessPaymentStore(businessScope), original = fs.linkSync;
  const mocked = t.mock.method(fs, 'linkSync', (...args: Parameters<typeof fs.linkSync>) => {
    if (String(args[1]) === recordFile(root)) fs.writeFileSync(recordFile(root), 'synthetic-competing-record', { flag: 'wx' });
    return original(...args);
  });
  try { await assert.rejects(() => store.reserve(businessTerms()), code('BUSINESS_PAYMENT_STORAGE_FAILED')); }
  finally { mocked.mock.restore(); }
  assert.equal(fs.readFileSync(recordFile(root), 'utf8'), 'synthetic-competing-record');
  assert.equal(fs.existsSync(lockFile(root)), true);
}));

test('B2 release never deletes a lock whose owner changed', async t => isolated(async root => {
  const store = createLocalBusinessPaymentStore(businessScope), original = fs.linkSync;
  const mocked = t.mock.method(fs, 'linkSync', (...args: Parameters<typeof fs.linkSync>) => {
    const result = original(...args);
    if (String(args[1]) === recordFile(root)) fs.writeFileSync(lockFile(root), 'synthetic-other-owner');
    return result;
  });
  try { await assert.rejects(() => store.reserve(businessTerms()), code('BUSINESS_PAYMENT_LOCK_CHANGED')); }
  finally { mocked.mock.restore(); }
  assert.equal(fs.readFileSync(lockFile(root), 'utf8'), 'synthetic-other-owner');
  assert.equal((await store.inspect(businessTerms())).reservation?.workflowRequestId, `b2b-${key}`);
  await assert.rejects(() => store.reserve(businessTerms()), code('BUSINESS_PAYMENT_LOCKED'));
}));

test('B2 lock-release failure reports failure and retains the original durable record', async t => isolated(async root => {
  const store = createLocalBusinessPaymentStore(businessScope), original = fs.unlinkSync;
  const mocked = t.mock.method(fs, 'unlinkSync', (...args: Parameters<typeof fs.unlinkSync>) => {
    if (String(args[0]) === lockFile(root)) throw new Error('synthetic unlink failure');
    return original(...args);
  });
  try { await assert.rejects(() => store.reserve(businessTerms()), code('BUSINESS_PAYMENT_STORAGE_FAILED')); }
  finally { mocked.mock.restore(); }
  const view = await store.inspect(businessTerms());
  assert.equal(view.locked, true); assert.ok(view.reservation); assertNoAuthority(view);
}));

test('B2 post-unlink flush failure reports failure, never a new identity or permission', async t => isolated(async root => {
  const store = createLocalBusinessPaymentStore(businessScope), unlink = fs.unlinkSync, flush = fs.fsyncSync;
  let released = false;
  const unlinkMock = t.mock.method(fs, 'unlinkSync', (...args: Parameters<typeof fs.unlinkSync>) => {
    const result = unlink(...args); if (String(args[0]) === lockFile(root)) released = true; return result;
  });
  const syncMock = t.mock.method(fs, 'fsyncSync', (fd: number) => {
    if (released && fs.fstatSync(fd).isDirectory()) throw new Error('synthetic release-flush failure');
    return flush(fd);
  });
  try { await assert.rejects(() => store.reserve(businessTerms()), code('BUSINESS_PAYMENT_STORAGE_FAILED')); }
  finally { unlinkMock.mock.restore(); syncMock.mock.restore(); }
  const before = fs.readFileSync(recordFile(root));
  const again = await store.reserve(businessTerms());
  assert.equal(again.status, 'existing'); assertNoAuthority(again);
  assert.equal(again.reservation.workflowRequestId, `b2b-${key}`);
  assert.deepEqual(fs.readFileSync(recordFile(root)), before);
}));

test('B2 same-process concurrent allocation creates exactly one original record', async () => isolated(async root => {
  const store = createLocalBusinessPaymentStore(businessScope);
  const results = await Promise.allSettled(Array.from({ length: 10 }, () => store.reserve(businessTerms())));
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  for (const result of results) if (result.status === 'rejected') assert.equal(result.reason.code, 'BUSINESS_PAYMENT_LOCKED');
  const before = fs.readFileSync(recordFile(root));
  assert.equal((await store.reserve(businessTerms())).status, 'existing');
  assert.deepEqual(fs.readFileSync(recordFile(root)), before);
}));

test('B2 eight independent processes share one immutable reservation', { timeout: 30_000 }, async () => isolated(async (root, children) => {
  const workers = Array.from({ length: 8 }, () => startWorker(root, children, 'reserve'));
  await Promise.all(workers.map(worker => worker.begin()));
  const results = await Promise.all(workers.map(worker => worker.next('result')));
  await Promise.all(workers.map(worker => worker.exit));
  assert.equal(results.filter(result => result.ok && result.status === 'created').length, 1);
  for (const result of results) {
    if (result.ok) { assert.equal(result.reservation.workflowRequestId, `b2b-${key}`); assertNoAuthority(result); }
    else assert.equal(result.code, 'BUSINESS_PAYMENT_LOCKED');
  }
  assert.deepEqual(fs.readdirSync(path.join(root, collection)), [`${key}.json`]);
}));

test('B2 conflicting process races cannot replace the winning business terms', { timeout: 30_000 }, async () => isolated(async (root, children) => {
  const workers = Array.from({ length: 8 }, (_, index) => startWorker(root, children, index % 2 ? 'reserve-conflicting' : 'reserve'));
  await Promise.all(workers.map(worker => worker.begin()));
  const results = await Promise.all(workers.map(worker => worker.next('result')));
  await Promise.all(workers.map(worker => worker.exit));
  const created = results.filter(result => result.ok && result.status === 'created');
  assert.equal(created.length, 1);
  const winner = created[0].reservation;
  for (const result of results) {
    if (result.ok) assert.deepEqual(result.reservation, winner);
    else assert.ok(['BUSINESS_PAYMENT_LOCKED', 'BUSINESS_PAYMENT_TERMS_CONFLICT'].includes(result.code));
  }
  const before = fs.readFileSync(recordFile(root));
  const store = createLocalBusinessPaymentStore(businessScope);
  assert.deepEqual((await store.inspect(winner.terms)).reservation, winner);
  const loser = businessTerms();
  loser.payment.amountBaseUnits = winner.terms.payment.amountBaseUnits === '1250000' ? '1250001' : '1250000';
  await assert.rejects(() => store.reserve(loser), code('BUSINESS_PAYMENT_TERMS_CONFLICT'));
  assert.deepEqual(fs.readFileSync(recordFile(root)), before);
}));

for (const mode of ['crash-after-lock', 'crash-after-record', 'crash-after-return']) {
  test(`B2 fresh-process inspection after SIGKILL at ${mode} preserves the original boundary`, { timeout: 30_000 }, async () => isolated(async (root, children) => {
    const first = startWorker(root, children, mode); await first.begin();
    if (mode === 'crash-after-return') await first.next('boundary'); else await waitForBoundary(root, first.child);
    assert.equal(first.child.kill('SIGKILL'), true); await first.exit;
    assert.equal(first.child.signalCode, 'SIGKILL');
    const before = fs.existsSync(recordFile(root)) ? fs.readFileSync(recordFile(root)) : null;
    const second = startWorker(root, children, 'inspect'); await second.begin();
    const result = await second.next('result'); await second.exit;
    assert.equal(result.ok, true); assertNoAuthority(result.view);
    assert.equal(result.view.locked, mode !== 'crash-after-return');
    assert.equal(Boolean(result.view.reservation), mode !== 'crash-after-lock');
    const store = createLocalBusinessPaymentStore(businessScope);
    if (mode === 'crash-after-return') assert.equal((await store.reserve(businessTerms())).status, 'existing');
    else await assert.rejects(() => store.reserve(businessTerms()), code('BUSINESS_PAYMENT_LOCKED'));
    if (before) assert.deepEqual(fs.readFileSync(recordFile(root)), before);
    else assert.equal(fs.existsSync(recordFile(root)), false);
  }));
}

for (const outcome of ['unknown', 'submitted']) {
  test(`B2 mapped v3 ${outcome} journal blocks a second mock submission after restart`, { timeout: 30_000 }, async () => isolated(async (root, children) => {
    const business = createLocalBusinessPaymentStore(businessScope);
    const reservation = (await business.reserve(businessTerms())).reservation;
    const before = fs.readFileSync(recordFile(root));
    const journal = createLocalWorkflowExecutionStore(), request = businessRequest(reservation) as WorkflowExecutionRequest;
    await journal.createSignedHashRequest(request);
    const attempt = journal.executeWithSignedHash(request, businessAction(request), async context => {
      await context.persistSignedTransactionHash(mockTxHash);
      fs.appendFileSync(path.join(root, 'mock-submissions.log'), 'mock-submitted\n', { mode: 0o600 });
      if (outcome === 'unknown') throw new Error('synthetic lost acknowledgement');
      return { txHash: mockTxHash };
    });
    if (outcome === 'unknown') await assert.rejects(() => attempt, code('WORKFLOW_EXECUTION_UNCERTAIN')); else await attempt;
    assert.equal((await journal.inspect(request.requestId))?.state, outcome);
    assert.equal(mockSubmissions(root), 1);
    const originalJournalFile = path.join(root, 'workflow-executions', `${request.requestId}.goal.json`);
    const journalBefore = fs.readFileSync(originalJournalFile);
    const restart = startWorker(root, children, 'journal-replay'); await restart.begin();
    const result = await restart.next('result'); await restart.exit;
    assert.equal(result.ok, false);
    assert.equal(result.code, outcome === 'unknown' ? 'WORKFLOW_EXECUTION_UNCERTAIN' : 'WORKFLOW_GOAL_ALREADY_SUBMITTED');
    assert.equal(mockSubmissions(root), 1);
    assert.deepEqual(fs.readFileSync(originalJournalFile), journalBefore);
    assert.deepEqual(fs.readFileSync(recordFile(root)), before);
  }));
}

test('B2 business mapping survives a killed v3 process without bypassing its original journal lock', { timeout: 30_000 }, async () => isolated(async (root, children) => {
  const first = startWorker(root, children, 'journal-crash-after-accept'); await first.begin(); await first.next('boundary');
  assert.equal(first.child.kill('SIGKILL'), true); await first.exit; assert.equal(first.child.signalCode, 'SIGKILL');
  assert.equal(mockSubmissions(root), 1);
  const before = fs.readFileSync(recordFile(root));
  const view = await createLocalBusinessPaymentStore(businessScope).inspect(businessTerms());
  assert.equal(view.locked, false); assertNoAuthority(view);
  const execution = await createLocalWorkflowExecutionStore().inspect(view.reservation!.workflowRequestId);
  assert.equal(execution?.state, 'submitting'); assert.equal(execution?.locked, true); assert.equal(execution?.txHash, mockTxHash);
  const replay = startWorker(root, children, 'journal-replay'); await replay.begin();
  const result = await replay.next('result'); await replay.exit;
  assert.equal(result.ok, false); assert.equal(result.code, 'WORKFLOW_EXECUTION_LOCKED');
  assert.equal(mockSubmissions(root), 1); assert.deepEqual(fs.readFileSync(recordFile(root)), before);
}));
