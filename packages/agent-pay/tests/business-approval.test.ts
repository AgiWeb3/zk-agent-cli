import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { createLocalWorkflowExecutionStore, loadEncryptedStorageRecord, writeEncryptedStorageRecordDurably } from '@zk-agent/agent-core';
import { createLocalBusinessPaymentApprovalStore } from '../src/business-approval.ts';
import { createLocalBusinessPaymentStore } from '../src/business-reservation.ts';
import { businessScope } from './fixtures/business-payment.mjs';
import { approvalClock, approvalExpiry, approvalReview } from './fixtures/business-approval.mjs';

async function isolated(run: (root: string) => Promise<void>, initialize = true) {
  const previous = process.env.ZK_AGENT_STORAGE_DIR;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-b2-approval-'));
  process.env.ZK_AGENT_STORAGE_DIR = root;
  try {
    if (initialize) {
      await writeEncryptedStorageRecordDurably('synthetic-app-setup', 'seed', { synthetic: true }, true);
      const review = approvalReview();
      await createLocalBusinessPaymentStore(businessScope).reserve(review.terms);
      await createLocalWorkflowExecutionStore().createSignedHashRequest(review.payment.request);
    }
    await run(root);
  } finally {
    if (previous === undefined) delete process.env.ZK_AGENT_STORAGE_DIR;
    else process.env.ZK_AGENT_STORAGE_DIR = previous;
    fs.rmSync(root, { force: true, recursive: true });
    fs.rmSync(`${root}-other`, { force: true, recursive: true });
  }
}
const store = (now = () => approvalClock) => createLocalBusinessPaymentApprovalStore({ scope: businessScope, now });
const key = () => approvalReview().businessKey;
const recordPath = (root: string, collection = 'business-payment-approvals') => path.join(root, collection, `${key()}.json`);
const lockPath = (root: string) => path.join(root, 'business-payment-approvals', `${key()}.lock`);
const error = (code: string) => ({ code: `BUSINESS_PAYMENT_APPROVAL_${code}` });
const worker = fileURLToPath(new URL('./fixtures/business-approval-worker.mjs', import.meta.url));
function child(operation: string, boundary?: string, collection?: string) {
  const process = spawn(globalThis.process.execPath, ['--import', 'tsx', worker, operation, ...(boundary ? [boundary, collection!] : [])],
    { env: globalThis.process.env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '', err = '';
  process.stdout.on('data', chunk => { out += chunk; }); process.stderr.on('data', chunk => { err += chunk; });
  const done = new Promise<any>((resolve, reject) => {
    process.on('error', reject);
    process.on('exit', (code, signal) => {
      if (signal === 'SIGKILL') return resolve({ killed: true });
      try { assert.equal(code, 0, err); resolve(JSON.parse(out)); } catch (failure) { reject(failure); }
    });
  });
  return { process, done };
}

test('missing approval is read-only and cannot initialize approval directories', () => isolated(async root => {
  assert.equal(await store().verifyApproval(approvalReview()), false);
  assert.equal(fs.existsSync(path.join(root, 'business-payment-approvals')), false);
  assert.equal(fs.existsSync(path.join(root, 'business-payment-revocations')), false);
}));
test('explicit approval persists exact encrypted immutable review and survives a fresh process', () => isolated(async root => {
  const review = approvalReview(), host = store();
  const saved = await host.approve(review, approvalExpiry), bytes = fs.readFileSync(recordPath(root));
  assert.equal(Object.isFrozen(saved.review.payment.transaction), true);
  assert.equal(bytes.includes(Buffer.from(review.terms.service.reference)), false);
  assert.equal(await host.verifyApproval(review), true);
  assert.deepEqual(await child('verify').done, { ok: true, approved: true });
  assert.deepEqual(await host.approve(review, approvalExpiry), saved);
  assert.deepEqual(fs.readFileSync(recordPath(root)), bytes);
  review.payment.transaction.nonce = 9;
  assert.equal(await host.verifyApproval(review), false);
  assert.deepEqual(fs.readFileSync(recordPath(root)), bytes);
}));

for (const [label, change] of [
  ['nonce', (r: any) => { r.payment.transaction.nonce++; }],
  ['priority fee', (r: any) => { r.payment.transaction.maxPriorityFeePerGas = '11'; }],
  ['gas', (r: any) => { r.payment.transaction.gasLimit = '54000'; }],
  ['fee', (r: any) => { r.payment.transaction.maxFeePerGas = '101'; }],
  ['unsigned hash', (r: any) => { r.payment.unsignedTransactionHash = `0x${'bb'.repeat(32)}`; }],
  ['wallet alias', (r: any) => { r.payment.request.walletName = 'other'; }],
  ['calldata', (r: any) => { r.payment.transaction.data = '0x'; }],
  ['value', (r: any) => { r.payment.transaction.value = '1'; }]
] as const) test(`approval cannot be reused for changed ${label}`, () => isolated(async () => {
  const host = store(); await host.approve(approvalReview(), approvalExpiry);
  const changed = approvalReview(); change(changed);
  assert.equal(await host.verifyApproval(changed), false);
}));
for (const [label, change] of [
  ['terms', (r: any) => { r.terms.service.reference = 'other'; }],
  ['business identity', (r: any) => { r.businessKey = '11'.repeat(32); }],
  ['terms digest', (r: any) => { r.termsDigest = '11'.repeat(32); }],
  ['policy', (r: any) => { r.paymentPolicy.id = 'other'; }],
  ['request identity', (r: any) => { r.payment.request.requestId = 'other'; }],
  ['authority claim', (r: any) => { r.payment.authorizationVerified = true; }],
  ['unknown review field', (r: any) => { r.approved = true; }],
  ['unknown preview field', (r: any) => { r.payment.approved = true; }],
  ['missing transaction field', (r: any) => { delete r.payment.transaction.nonce; }],
  ['lossy JSON', (r: any) => { r.payment.extra = undefined; }]
] as const) test(`invalid ${label} cannot create approval`, () => isolated(async root => {
  const changed = approvalReview(); change(changed);
  await assert.rejects(store().approve(changed, approvalExpiry));
  assert.equal(fs.existsSync(recordPath(root)), false);
}));
for (const expiry of ['bad', '2026-12-27T12:00:00.000Z', '2026-12-29T00:00:00.000Z']) {
  test(`invalid/elapsed/out-of-terms expiry ${expiry} is refused`, () => isolated(async root => {
    await assert.rejects(store().approve(approvalReview(), { expiresAt: expiry }));
    assert.equal(fs.existsSync(recordPath(root)), false);
  }));
}
test('approval has no renewal/replacement path; conflict preserves ciphertext and retains deny lock', () => isolated(async root => {
  const host = store(); await host.approve(approvalReview(), approvalExpiry);
  const before = fs.readFileSync(recordPath(root));
  await assert.rejects(host.approve(approvalReview(), { expiresAt: '2026-12-27T14:00:00.000Z' }), error('CONFLICT'));
  assert.deepEqual(fs.readFileSync(recordPath(root)), before);
  await assert.rejects(host.verifyApproval(approvalReview()), error('LOCKED'));
}));
test('exact expiry and notBefore use the trusted current clock on every verification', () => isolated(async () => {
  let time = approvalClock;
  const host = store(() => time); await host.approve(approvalReview(), approvalExpiry);
  time = Date.parse(approvalExpiry.expiresAt) - 1; assert.equal(await host.verifyApproval(approvalReview()), true);
  time++; await assert.rejects(host.verifyApproval(approvalReview()), error('OUTSIDE_VALIDITY'));
  time = Date.parse(approvalReview().terms.validity.notBefore) - 1;
  await assert.rejects(host.verifyApproval(approvalReview()), error('OUTSIDE_VALIDITY'));
}));
for (const existing of [false, true]) test(`revocation is permanent with prior approval=${existing}`, () => isolated(async root => {
  const host = store(); if (existing) await host.approve(approvalReview(), approvalExpiry);
  await host.revoke(approvalReview().terms);
  const before = fs.readFileSync(recordPath(root, 'business-payment-revocations'));
  assert.equal(await store().verifyApproval(approvalReview()), false);
  await store().revoke(approvalReview().terms);
  assert.deepEqual(fs.readFileSync(recordPath(root, 'business-payment-revocations')), before);
  assert.deepEqual(await child('verify').done, { ok: true, approved: false });
  await assert.rejects(store().approve(approvalReview(), approvalExpiry), error('REVOKED'));
}));
test('revocation still works after terms expiry', () => isolated(async () => {
  await store().approve(approvalReview(), approvalExpiry);
  await store(() => Date.parse('2026-12-29T00:00:00.000Z')).revoke(approvalReview().terms);
  assert.equal(await store().verifyApproval(approvalReview()), false);
}));
for (const collection of ['business-payment-approvals', 'business-payment-revocations']) {
  test(`corrupt ${collection} fails closed`, () => isolated(async root => {
    await store().approve(approvalReview(), approvalExpiry);
    fs.mkdirSync(path.join(root, collection), { recursive: true });
    fs.writeFileSync(recordPath(root, collection), '{broken');
    await assert.rejects(store().verifyApproval(approvalReview()), error('CORRUPT'));
  }));
}
test('semantically corrupt encrypted approval fails strict readback', () => isolated(async () => {
  await store().approve(approvalReview(), approvalExpiry);
  const record = await loadEncryptedStorageRecord<any>('business-payment-approvals', key());
  record.expiresAt = '2026-12-29T00:00:00.000Z';
  await writeEncryptedStorageRecordDurably('business-payment-approvals', key(), record);
  await assert.rejects(store().verifyApproval(approvalReview()), error('CORRUPT'));
}));
for (const action of ['approve', 'verify', 'revoke']) test(`${action} never bootstraps a missing application key`, () => isolated(async root => {
  const host = store();
  await assert.rejects(action === 'approve' ? host.approve(approvalReview(), approvalExpiry)
    : action === 'verify' ? host.verifyApproval(approvalReview()) : host.revoke(approvalReview().terms), error('STORAGE_NOT_INITIALIZED'));
  assert.deepEqual(fs.readdirSync(root), []);
}, false));
test('storage root change refuses captured store', () => isolated(async root => {
  const host = store(); process.env.ZK_AGENT_STORAGE_DIR = `${root}-other`;
  await assert.rejects(host.verifyApproval(approvalReview()), error('STORAGE_ROOT_CHANGED'));
}));
for (const missing of ['reservation', 'request', 'locked-request', 'mismatched-request']) {
  test(`approval refuses original ${missing}`, () => isolated(async root => {
    const host = store(), review = approvalReview();
    if (missing === 'reservation') fs.unlinkSync(recordPath(root, 'business-payment-reservations'));
    if (missing === 'request') fs.unlinkSync(path.join(root, 'workflow-execution-requests', `${review.payment.request.requestId}.goal.json`));
    if (missing === 'locked-request') fs.writeFileSync(path.join(root, 'workflow-executions', `${review.payment.request.requestId}.goal.lock`), 'synthetic-owner');
    if (missing === 'mismatched-request') review.payment.request.walletName = 'different-wallet';
    await assert.rejects(host.approve(review, approvalExpiry), error('ORIGINAL_BLOCKED'));
    assert.equal(fs.existsSync(recordPath(root)), false);
  }));
}
for (const collection of ['business-payment-approvals', 'business-payment-revocations']) {
  for (const after of [false, true]) test(`${collection} publication failure after=${after} retains lock across restart`, () => isolated(async root => {
    if (collection.endsWith('revocations')) await store().approve(approvalReview(), approvalExpiry);
    const link = fs.linkSync;
    fs.linkSync = ((source: any, destination: any) => {
      if (String(destination).includes(`/${collection}/`) && String(destination).endsWith('.json')) {
        if (after) link(source, destination);
        throw new Error('SYNTHETIC_STORAGE_FAILURE');
      }
      return link(source, destination);
    }) as typeof fs.linkSync;
    try {
      await assert.rejects(collection.endsWith('approvals') ? store().approve(approvalReview(), approvalExpiry)
        : store().revoke(approvalReview().terms), error('STORAGE_FAILED'));
    } finally { fs.linkSync = link; }
    assert.equal(fs.existsSync(lockPath(root)), true);
    assert.equal(fs.existsSync(recordPath(root, collection)), after);
    assert.deepEqual(await child('verify').done, { ok: false, code: 'BUSINESS_PAYMENT_APPROVAL_LOCKED' });
  }));
}
test('8 concurrent approval writers preserve one ciphertext and current approval', () => isolated(async root => {
  const results = await Promise.all(Array.from({ length: 8 }, () => child('approve').done));
  assert.equal(results.some(result => result.ok), true);
  assert.equal(results.every(result => result.ok || result.code === 'BUSINESS_PAYMENT_APPROVAL_LOCKED'), true);
  assert.equal(await store().verifyApproval(approvalReview()), true);
  assert.equal(fs.existsSync(lockPath(root)), false);
}));
for (const boundary of ['before', 'after']) for (const operation of ['approve', 'revoke']) {
  test(`SIGKILL ${boundary} ${operation} publication preserves deny lock and original workflow`, () => isolated(async root => {
    if (operation === 'revoke') await store().approve(approvalReview(), approvalExpiry);
    const directory = path.join(root, 'workflow-executions');
    const before = fs.readdirSync(directory).map(name => [name, fs.readFileSync(path.join(directory, name)).toString('hex')]);
    const c = child(operation, boundary, operation === 'approve' ? 'business-payment-approvals' : 'business-payment-revocations');
    try {
      const deadline = Date.now() + 15_000;
      while (!fs.existsSync(path.join(root, 'boundary')) && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20));
      assert.equal(fs.existsSync(path.join(root, 'boundary')), true);
    } finally { c.process.kill('SIGKILL'); await c.done; }
    assert.equal(fs.existsSync(lockPath(root)), true);
    assert.deepEqual(await child('verify').done, { ok: false, code: 'BUSINESS_PAYMENT_APPROVAL_LOCKED' });
    assert.deepEqual(fs.readdirSync(directory).map(name => [name, fs.readFileSync(path.join(directory, name)).toString('hex')]), before);
  }));
}

test('concurrent approve and revoke cannot restore revoked authority', () => isolated(async root => {
  const results = await Promise.all(['approve', 'revoke', 'revoke', 'approve', 'revoke', 'approve', 'revoke', 'approve'].map(op => child(op).done));
  assert.equal(results.every(result => result.ok || ['BUSINESS_PAYMENT_APPROVAL_LOCKED', 'BUSINESS_PAYMENT_APPROVAL_REVOKED'].includes(result.code)), true);
  // A losing/rejected write may retain the deny lock. It must not be cleared by verification.
  if (fs.existsSync(lockPath(root))) await assert.rejects(store().verifyApproval(approvalReview()), error('LOCKED'));
  else {
    await store().revoke(approvalReview().terms);
    assert.equal(await store().verifyApproval(approvalReview()), false);
  }
}));
test('read-only verifier rejects revocation published during an awaited storage read', () => isolated(async () => {
  await store().approve(approvalReview(), approvalExpiry);
  const host = store(), pending = host.verifyApproval(approvalReview());
  await store().revoke(approvalReview().terms);
  assert.notEqual(await pending.catch(() => false), true);
}));

test('backward clock before the actual approval time fails closed', () => isolated(async () => {
  await store().approve(approvalReview(), approvalExpiry);
  await assert.rejects(store(() => approvalClock - 1).verifyApproval(approvalReview()), error('OUTSIDE_VALIDITY'));
}));
test('input mutation after approve starts cannot alter the saved review or expiry', () => isolated(async () => {
  const review = approvalReview(), expiry = { ...approvalExpiry }, host = store();
  const pending = host.approve(review, expiry);
  review.payment.transaction.nonce = 123; expiry.expiresAt = '2026-12-29T00:00:00.000Z';
  const record = await pending;
  assert.equal(record.review.payment.transaction.nonce, 0); assert.equal(record.expiresAt, approvalExpiry.expiresAt);
  assert.equal(await host.verifyApproval(approvalReview()), true);
}));
test('release directory flush failure restores a deny lock without overwriting approval', () => isolated(async root => {
  const sync = fs.fsyncSync; let failed = false;
  fs.fsyncSync = ((fd: number) => {
    if (!failed && fs.existsSync(recordPath(root)) && !fs.existsSync(lockPath(root))) {
      failed = true; throw new Error('SYNTHETIC_RELEASE_FLUSH_FAILURE');
    }
    return sync(fd);
  }) as typeof fs.fsyncSync;
  try { await assert.rejects(store().approve(approvalReview(), approvalExpiry), error('STORAGE_FAILED')); }
  finally { fs.fsyncSync = sync; }
  assert.equal(failed, true); assert.equal(fs.existsSync(lockPath(root)), true);
  await assert.rejects(store().verifyApproval(approvalReview()), error('LOCKED'));
}));
test('changed lock owner is never removed or overwritten on release', () => isolated(async root => {
  const link = fs.linkSync;
  fs.linkSync = ((source: any, destination: any) => {
    const result = link(source, destination);
    if (String(destination) === recordPath(root)) fs.writeFileSync(lockPath(root), 'synthetic-other-owner');
    return result;
  }) as typeof fs.linkSync;
  try { await assert.rejects(store().approve(approvalReview(), approvalExpiry), error('STORAGE_FAILED')); }
  finally { fs.linkSync = link; }
  assert.equal(fs.readFileSync(lockPath(root), 'utf8'), 'synthetic-other-owner');
  await assert.rejects(store().verifyApproval(approvalReview()), error('LOCKED'));
}));
test('an independently consistent changed service/terms digest still cannot reuse approval', () => isolated(async () => {
  const host = store(); await host.approve(approvalReview(), approvalExpiry);
  const changed = approvalReview();
  changed.terms.service.reference = 'different-service';
  const { businessPaymentTermsBinding } = await import('../src/business-terms.ts');
  const { defineWorkflowPaymentPolicy, workflowPaymentPolicyBinding } = await import('@zk-agent/agent-core');
  changed.termsDigest = businessPaymentTermsBinding(changed.terms).termsDigest;
  changed.paymentPolicy = defineWorkflowPaymentPolicy({ ...changed.paymentPolicy, id: `b2b-${changed.termsDigest}` });
  changed.payment.paymentPolicy = workflowPaymentPolicyBinding(changed.paymentPolicy);
  assert.equal(await host.verifyApproval(changed), false);
}));
