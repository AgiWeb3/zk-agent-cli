import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { createLocalWorkflowExecutionStore, workflowPaymentPolicyBinding, writeEncryptedStorageRecordDurably,
  type LocalWorkflowPaymentAction } from '@zk-agent/agent-core';

import { createLocalBusinessPaymentExecutor, type BusinessPaymentApproval, type BusinessPaymentRuntimeContext } from '../src/business-execution.ts';
import { createLocalBusinessPaymentStore } from '../src/business-reservation.ts';
import { businessPaymentTermsBinding } from '../src/business-terms.ts';
import { businessScope, businessTerms, mockTxHash } from './fixtures/business-payment.mjs';

const fees = { nonce: 0, gasLimit: '53000', maxFeePerGas: '100', maxPriorityFeePerGas: '10' };
const clock = Date.parse('2026-12-27T12:00:00.000Z');
async function isolated(run: (root: string) => Promise<void>) {
  const previous = process.env.ZK_AGENT_STORAGE_DIR, previousFetch = globalThis.fetch;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-b2-execution-'));
  process.env.ZK_AGENT_STORAGE_DIR = root;
  globalThis.fetch = async () => { throw new Error('No network is authorized'); };
  try {
    await writeEncryptedStorageRecordDurably('synthetic-app-setup', 'seed', { synthetic: true }, true);
    await run(root);
  } finally {
    if (previous === undefined) delete process.env.ZK_AGENT_STORAGE_DIR;
    else process.env.ZK_AGENT_STORAGE_DIR = previous;
    globalThis.fetch = previousFetch;
    fs.rmSync(root, { force: true, recursive: true });
    fs.rmSync(`${root}-other`, { force: true, recursive: true });
  }
}
function action(ctx: BusinessPaymentRuntimeContext): LocalWorkflowPaymentAction {
  return { ...ctx.request, phase: 'goal',
    approvalReference: `approval-v1:${createHash('sha256').update(JSON.stringify(workflowPaymentPolicyBinding(ctx.paymentPolicy))).digest('hex')}`,
    execution: { accountKind: 'eoa', profile: null, executionAddress: ctx.request.walletAddress, encoding: 'evm-eip1559-direct-v1' } };
}
function fixture() {
  const state = { time: clock, approved: true, verifications: 0, signatures: 0, broadcasts: 0,
    factories: 0, failAck: false, context: undefined as BusinessPaymentRuntimeContext | undefined,
    review: undefined as BusinessPaymentApproval | undefined,
    beforeCreate: async (_ctx: BusinessPaymentRuntimeContext) => {},
    beforeAuthorize: async (_ctx: BusinessPaymentRuntimeContext) => {},
    afterApproval: async () => {},
    duringSign: async () => {},
    verify: async (_review: BusinessPaymentApproval): Promise<unknown> => state.approved
  };
  const options = { scope: businessScope, walletName: 'synthetic-buyer', now: () => state.time,
    async verifyApproval(review: BusinessPaymentApproval) {
      state.verifications++; state.review = review;
      return await state.verify(review) as boolean;
    },
    createRuntime(ctx: BusinessPaymentRuntimeContext) {
      state.factories++; state.context = ctx;
      return { async run(input: typeof fees & { requestId: string; broadcast: true }) {
        assert.deepEqual(input, { ...fees, requestId: ctx.request.requestId, broadcast: true });
        await state.beforeCreate(ctx);
        return ctx.executionStore.executeWithSignedHash(ctx.request, action(ctx), async journal => {
          await state.beforeAuthorize(ctx);
          await ctx.authorize({ request: ctx.request, paymentPolicy: workflowPaymentPolicyBinding(ctx.paymentPolicy),
            unsignedTransactionHash: mockTxHash, transaction: { gasLimit: fees.gasLimit, maxFeePerGas: fees.maxFeePerGas } });
          await state.afterApproval();
          await ctx.revalidate();
          state.signatures++;
          await state.duringSign();
          await journal.persistSignedTransactionHash(mockTxHash);
          await ctx.revalidate();
          state.broadcasts++;
          if (state.failAck) throw new Error('synthetic ack lost');
          return { txHash: mockTxHash, paymentVerified: false as const, resubmissionAllowed: false as const, finality: 'not-assessed' as const };
        });
      } };
    }
  };
  return { state, options, execute: (terms: unknown = businessTerms(), input = fees) => createLocalBusinessPaymentExecutor(options).execute(terms, input) };
}
function requestId() { return `b2b-${businessPaymentTermsBinding(businessTerms()).businessKey}`; }
const rejected = (expected: string) => (error: unknown) => !!error && typeof error === 'object' && 'code' in error && error.code === expected;
function journalBytes(root: string) {
  return fs.readFileSync(path.join(root, 'workflow-executions', `${requestId()}.goal.json`));
}

for (const [label, asset, units, amount] of [
  ['native wei', { kind: 'native' }, '1', '0.000000000000000001'],
  ['native whole', { kind: 'native' }, '1000000000000000000', '1'],
  ['token six', businessTerms().payment.asset, '1250000', '1.25'],
  ['token zero', { ...businessTerms().payment.asset, decimals: 0 }, '100', '100'],
  ['token 80', { ...businessTerms().payment.asset, decimals: 80 }, '1', `0.${'0'.repeat(79)}1`],
  ['uint256', { ...businessTerms().payment.asset, decimals: 0 }, ((1n << 256n) - 1n).toString(), ((1n << 256n) - 1n).toString()]
] as const) test(`exact conversion: ${label}`, () => isolated(async () => {
  const f = fixture(), terms = businessTerms(); terms.payment.asset = asset; terms.payment.amountBaseUnits = units;
  const result = await f.execute(terms);
  assert.equal(f.state.context?.request.goal.amount, amount);
  assert.equal(f.state.context?.paymentPolicy.amount, amount);
  assert.equal(f.state.context?.paymentPolicy.id, `b2b-${businessPaymentTermsBinding(terms).termsDigest}`);
  assert.equal(result.paymentVerified, false); assert.equal(result.authorizationVerified, false);
  assert.equal(result.finality, 'not-assessed'); assert.equal(result.resubmissionAllowed, false);
  assert.equal(f.state.verifications, 3); assert.equal(f.state.signatures, 1); assert.equal(f.state.broadcasts, 1);
  assert.deepEqual(f.state.review?.terms, terms);
}));

for (const [label, time] of [
  ['before notBefore', Date.parse('2026-12-26T23:59:59.999Z')],
  ['at expiresAt', Date.parse('2026-12-28T00:00:00.000Z')],
  ['invalid clock', NaN]
] as const) test(`reject ${label} before business writes`, () => isolated(async root => {
  const f = fixture(); f.state.time = time;
  await assert.rejects(f.execute(), rejected('BUSINESS_PAYMENT_OUTSIDE_VALIDITY'));
  assert.equal(fs.existsSync(path.join(root, 'business-payment-reservations')), false);
  assert.equal(f.state.factories, 0);
}));
test('notBefore boundary is inclusive', () => isolated(async () => {
  const f = fixture(); f.state.time = Date.parse(businessTerms().validity.notBefore); await f.execute();
}));
for (const [label, patch] of [
  ['zero gas', { gasLimit: '0' }], ['leading zeros', { maxFeePerGas: '0100' }],
  ['priority', { maxPriorityFeePerGas: '101' }], ['negative nonce', { nonce: -1 }],
  ['floating nonce', { nonce: 0.1 }], ['unknown approval', { approved: true }],
  ['gas overflow', { gasLimit: (1n << 256n).toString() }]
] as const) test(`invalid fees ${label} write nothing`, () => isolated(async root => {
  const f = fixture(); await assert.rejects(f.execute(businessTerms(), { ...fees, ...patch }), rejected('BUSINESS_PAYMENT_EXECUTION_INPUT_INVALID'));
  assert.equal(fs.existsSync(path.join(root, 'business-payment-reservations')), false);
}));
test('over-ceiling gas rejects before allocation', () => isolated(async root => {
  const terms = businessTerms(); terms.payment.maxGasFeeWei = '1'; const f = fixture();
  await assert.rejects(f.execute(terms), rejected('WORKFLOW_PAYMENT_POLICY_MISMATCH'));
  assert.equal(fs.existsSync(path.join(root, 'business-payment-reservations')), false);
}));
test('unsupported chain terms are storable but not executable', () => isolated(async root => {
  const terms = businessTerms(); terms.payment.chainId = 312; const f = fixture();
  await assert.rejects(f.execute(terms), rejected('WORKFLOW_PAYMENT_POLICY_INVALID'));
  assert.equal(fs.existsSync(path.join(root, 'business-payment-reservations')), false);
}));

for (const decision of [false, 'true', 1, { approved: true }, new Error('SYNTHETIC_APPROVAL_SECRET')]) {
  test(`host approval requires literal true: ${String(decision)}`, () => isolated(async root => {
    const f = fixture(); f.state.verify = async () => { if (decision instanceof Error) throw decision; return decision; };
    await assert.rejects(f.execute(), rejected('WORKFLOW_EXECUTION_UNCERTAIN'));
    assert.equal(f.state.signatures, 0); assert.equal(f.state.broadcasts, 0);
    const before = journalBytes(root);
    await assert.rejects(f.execute(), rejected('BUSINESS_PAYMENT_ORIGINAL_EXECUTION_BLOCKED'));
    assert.deepEqual(journalBytes(root), before); assert.equal(f.state.verifications, 1);
  }));
}
for (const stage of ['approval-await', 'preflight-await', 'sign-await'] as const) {
  for (const change of ['expiry', 'revocation', 'storage-root'] as const) test(`${change} at ${stage} cannot reach next sensitive callback`, () => isolated(async root => {
    const f = fixture();
    const changeState = () => {
      if (change === 'expiry') f.state.time = Date.parse(businessTerms().validity.expiresAt);
      if (change === 'revocation') f.state.approved = false;
      if (change === 'storage-root') process.env.ZK_AGENT_STORAGE_DIR = `${root}-other`;
    };
    if (stage === 'approval-await') f.state.verify = async () => { await Promise.resolve(); changeState(); return change !== 'revocation'; };
    if (stage === 'preflight-await') f.state.afterApproval = async () => { await Promise.resolve(); changeState(); };
    if (stage === 'sign-await') f.state.duringSign = async () => { await Promise.resolve(); changeState(); };
    await assert.rejects(f.execute());
    process.env.ZK_AGENT_STORAGE_DIR = root;
    assert.equal(f.state.signatures, stage === 'sign-await' ? 1 : 0); assert.equal(f.state.broadcasts, 0);
    // A changed global storage root is outside the trusted-host contract; no permission to reuse either root.
    if (change !== 'storage-root') assert.equal((await createLocalWorkflowExecutionStore().inspect(requestId()))?.state, 'unknown');
  }));
}

test('inputs, host methods, context and approval review cannot be switched across awaits', () => isolated(async () => {
  const f = fixture(), terms = businessTerms(), inputFees = { ...fees };
  const executor = createLocalBusinessPaymentExecutor(f.options);
  f.state.verify = async review => {
    assert.ok(Object.isFrozen(review)); assert.ok(Object.isFrozen(review.terms.payment.asset));
    assert.ok(Object.isFrozen(review.payment.request.goal));
    assert.throws(() => { review.terms.payment.amountBaseUnits = '999'; }, TypeError);
    assert.throws(() => { review.payment.transaction.gasLimit = '999'; }, TypeError);
    return true;
  };
  const pending = executor.execute(terms, inputFees);
  terms.payment.recipient = `0x${'99'.repeat(20)}`; inputFees.gasLimit = '999';
  f.options.verifyApproval = async () => { throw new Error('must not capture replacement'); };
  f.options.createRuntime = () => { throw new Error('must not capture replacement'); };
  await pending;
  assert.equal(f.state.context?.request.goal.to, businessTerms().payment.recipient);
}));

for (const patch of [
  (terms: any) => { terms.payment.recipient = `0x${'99'.repeat(20)}`; },
  (terms: any) => { terms.payment.amountBaseUnits = '2'; },
  (terms: any) => { terms.service.termsHash = `0x${'99'.repeat(32)}`; },
  (terms: any) => { terms.payment.asset.runtimeCodeHash = `0x${'99'.repeat(32)}`; },
  (terms: any) => { terms.payment.maxGasFeeWei = '99999999'; }
]) test('same-business changed terms cannot replace submitted original', () => isolated(async root => {
  const f = fixture(); await f.execute(); const before = journalBytes(root);
  const terms = businessTerms(); patch(terms);
  await assert.rejects(f.execute(terms), rejected('BUSINESS_PAYMENT_TERMS_CONFLICT'));
  assert.equal(f.state.signatures, 1); assert.deepEqual(journalBytes(root), before);
}));

for (const legacy of [false, true]) test(`reject existing ${legacy ? 'legacy' : 'mismatched'} request`, () => isolated(async () => {
  const terms = businessTerms(), reservation = (await createLocalBusinessPaymentStore(businessScope).reserve(terms)).reservation;
  const journal = createLocalWorkflowExecutionStore();
  const request = { requestId: reservation.workflowRequestId, walletName: legacy ? 'synthetic-buyer' : 'other-wallet',
    walletAddress: terms.payment.payer, chainId: terms.payment.chainId,
    goal: { intent: 'send-token' as const, to: terms.payment.recipient, amount: '1.25',
      tokenAddress: terms.payment.asset.address, decimals: 6, paymaster: { mode: 'none' as const } } };
  if (legacy) await journal.createRequest(request); else await journal.createSignedHashRequest(request);
  const f = fixture(); await assert.rejects(f.execute(), rejected('BUSINESS_PAYMENT_ORIGINAL_REQUEST_MISMATCH'));
  assert.equal(f.state.factories, 0);
}));
for (const ackLost of [false, true]) test(`cold ${ackLost ? 'unknown' : 'submitted'} replay preserves ciphertext/hash`, () => isolated(async root => {
  const f = fixture(); f.state.failAck = ackLost;
  if (ackLost) await assert.rejects(f.execute()); else await f.execute();
  const before = journalBytes(root);
  const fresh = fixture(); await assert.rejects(fresh.execute(), rejected('BUSINESS_PAYMENT_ORIGINAL_EXECUTION_BLOCKED'));
  assert.deepEqual(journalBytes(root), before);
  assert.equal(fresh.state.signatures, 0); assert.equal(fresh.state.verifications, 0);
  assert.equal((await createLocalWorkflowExecutionStore().inspect(requestId()))?.txHash, mockTxHash);
}));
test('eight concurrent executors reach at most one mock signature/broadcast', () => isolated(async () => {
  const f = fixture(); const outcomes = await Promise.allSettled(Array.from({ length: 8 }, () => f.execute()));
  assert.equal(outcomes.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(f.state.signatures, 1); assert.equal(f.state.broadcasts, 1);
}));

for (const decimals of [81, 255]) test(`nonexecutable decimals ${decimals} reject before writes`, () => isolated(async root => {
  const terms = businessTerms(); terms.payment.asset.decimals = decimals;
  await assert.rejects(fixture().execute(terms), rejected('BUSINESS_PAYMENT_EXECUTION_ASSET_UNSUPPORTED'));
  assert.equal(fs.existsSync(path.join(root, 'business-payment-reservations')), false);
}));
for (const patch of [
  (review: any) => { review.request.goal.amount = '2'; },
  (review: any) => { review.paymentPolicy.digest = '00'.repeat(32); },
  (review: any) => { review.transaction.gasLimit = '999'; },
  (review: any) => { review.unsignedTransactionHash = 'not-a-hash'; }
]) test('runtime review mismatch fails before host approval', () => isolated(async () => {
  const f = fixture();
  f.state.beforeAuthorize = async ctx => {
    const review = structuredClone({ request: ctx.request, paymentPolicy: workflowPaymentPolicyBinding(ctx.paymentPolicy),
      unsignedTransactionHash: mockTxHash, transaction: { gasLimit: fees.gasLimit, maxFeePerGas: fees.maxFeePerGas } });
    patch(review); await ctx.authorize(review);
  };
  await assert.rejects(f.execute(), rejected('WORKFLOW_EXECUTION_UNCERTAIN'));
  assert.equal(f.state.verifications, 0); assert.equal(f.state.signatures, 0);
}));
for (const fault of ['lock', 'corrupt', 'delete'] as const) test(`business ${fault} during preflight blocks signing`, () => isolated(async root => {
  const f = fixture(), key = businessPaymentTermsBinding(businessTerms()).businessKey;
  f.state.afterApproval = async () => {
    const base = path.join(root, 'business-payment-reservations', key);
    if (fault === 'lock') fs.writeFileSync(`${base}.lock`, 'synthetic-owner');
    if (fault === 'corrupt') fs.writeFileSync(`${base}.json`, '{}');
    if (fault === 'delete') fs.unlinkSync(`${base}.json`);
  };
  await assert.rejects(f.execute(), rejected('WORKFLOW_EXECUTION_UNCERTAIN'));
  assert.equal(f.state.signatures, 0); assert.equal(f.state.broadcasts, 0);
}));
