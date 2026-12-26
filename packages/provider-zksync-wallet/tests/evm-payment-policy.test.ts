import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { createLocalWorkflowExecutionStore, planWorkflowRecovery } from '@zk-agent/agent-core';
import { createEvmPaymentWorkflow } from '../src/index.js';
import { workflowFixture } from './fixtures/evm-payment-workflow.js';
import { policyFor, mockTokenCode } from './fixtures/evm-payment-policy.js';
import { withEvaluationStorage, withoutEvaluationNetwork } from '../../agent-tools/evals/workflow-fixture.mjs';
import { snapshotFiles, assertFilesUnchanged } from '../../agent-tools/tests/fixtures/workflow-reconciliation.mjs';

const isolated = (run: () => Promise<void>) => withoutEvaluationNetwork(() => withEvaluationStorage(run));
function fixture(token = false) {
  const store = createLocalWorkflowExecutionStore(), f = workflowFixture(store, token), policy = policyFor(f.start);
  const getCode = f.submission.transport.getCode;
  f.submission.transport.getCode = async (address, tag) => {
    if (token && f.start.goal.intent === 'send-token' && address.toLowerCase() === f.start.goal.tokenAddress.toLowerCase()) {
      f.events.push('token-code'); assert.equal(tag, 'pending'); return mockTokenCode;
    }
    return getCode(address, tag);
  };
  return { ...f, store, policy };
}
for (const token of [false, true]) test(`host-pinned ${token ? 'ERC20' : 'native'} uses the same durable journal and exact approval`, async () => isolated(async () => {
  const f = fixture(token); const original = f.submission.authorize;
  f.submission.authorize = async review => {
    assert.ok(Object.isFrozen(review.paymentPolicy)); assert.equal(review.paymentPolicy?.id, f.policy.id);
    const record = await f.store.inspect(f.start.requestId);
    const digest = createHash('sha256').update(JSON.stringify({ request: review.request,
      unsignedTransactionHash: review.unsignedTransactionHash, paymentPolicy: review.paymentPolicy })).digest('hex');
    assert.equal(record?.action?.approvalReference, `approval-v1:${digest}`); return original(review);
  };
  const service = createEvmPaymentWorkflow({ executionStore: f.store, submission: f.submission, paymentPolicy: f.policy });
  const preview = await service.start(f.start); assert.equal(preview.paymentPolicy?.confirmation, 'testnet-inclusion-only');
  assert.equal(f.events.length, 0); const before = snapshotFiles();
  assert.deepEqual((await service.run({ ...f.run, broadcast: false })).paymentPolicy, preview.paymentPolicy); assertFilesUnchanged(before);
  const result = await service.run(f.run); assert.ok(result.mode === 'broadcast'); assert.equal(result.txHash, f.signed.hash); assert.equal(result.paymentVerified, false);
  assert.deepEqual(result.paymentPolicy, preview.paymentPolicy);
  assert.equal(f.events.filter(x => x === 'token-code').length, token ? 1 : 0);
  if (token) assert.ok(f.events.indexOf('token-code') < f.events.indexOf('sign'));
  const events = [...f.events], after = snapshotFiles();
  await assert.rejects(service.run(f.run), { code: 'WORKFLOW_EXECUTION_UNCERTAIN' }); assertFilesUnchanged(after); assert.deepEqual(f.events, events);
  const recovery = await planWorkflowRecovery({ requestId: f.start.requestId }, { executionStore: f.store, paymentPolicy: f.policy });
  assert.equal(recovery.paymentPolicy?.requestMatch, 'matched-request-pins'); assert.equal(recovery.paymentPolicy?.confirmationStatus, 'not-observed');
}));
for (const fault of ['request-id', 'sender', 'recipient', 'amount', 'asset-kind', 'token', 'decimals', 'fee']) test(`policy mismatch ${fault} refuses reservation and callbacks`, async () => isolated(async () => {
  const f = fixture(['token', 'decimals', 'asset-kind'].includes(fault));
  if (fault === 'request-id') f.policy.requestId += '-different';
  if (fault === 'sender') f.policy.sender = `0x${'77'.repeat(20)}`;
  if (fault === 'recipient') f.policy.recipient = `0x${'77'.repeat(20)}`;
  if (fault === 'amount') f.policy.amount = '2';
  if (fault === 'asset-kind') f.policy.asset = { kind: 'native' };
  if (fault === 'token' && f.policy.asset.kind === 'erc20') f.policy.asset.address = `0x${'77'.repeat(20)}`;
  if (fault === 'decimals' && f.policy.asset.kind === 'erc20') f.policy.asset.decimals = 18;
  if (fault === 'fee') f.policy.maxGasFeeWei = '1';
  const service = createEvmPaymentWorkflow({ executionStore: f.store, submission: f.submission, paymentPolicy: f.policy });
  await assert.rejects(service.start(f.start), { code: 'WORKFLOW_PAYMENT_POLICY_MISMATCH' });
  assert.equal(await f.store.inspect(f.start.requestId), null); assert.equal(f.events.length, 0);
}));
test('run checks policy against original journal before approval/signing or creating an attempt', async () => isolated(async () => {
  const f = fixture(); await createEvmPaymentWorkflow({ executionStore: f.store }).start(f.start);
  f.policy.amount = '2'; const before = snapshotFiles();
  await assert.rejects(createEvmPaymentWorkflow({ executionStore: f.store, submission: f.submission, paymentPolicy: f.policy }).run(f.run), { code: 'WORKFLOW_PAYMENT_POLICY_MISMATCH' });
  assertFilesUnchanged(before); assert.equal(f.events.length, 0);
}));
for (const fault of ['wrong', 'empty', 'throw']) test(`token runtime pin ${fault} stops before signing, leaves unknown and cannot retry`, async () => isolated(async () => {
  const f = fixture(true), getCode = f.submission.transport.getCode;
  f.submission.transport.getCode = async (address, tag) => {
    if (f.start.goal.intent === 'send-token' && address.toLowerCase() === f.start.goal.tokenAddress.toLowerCase()) {
      f.events.push('token-code'); if (fault === 'throw') throw new Error('SYNTHETIC_SECRET_DO_NOT_LEAK'); return fault === 'empty' ? '0x' : '0x6001';
    }
    return getCode(address, tag);
  };
  const service = createEvmPaymentWorkflow({ executionStore: f.store, submission: f.submission, paymentPolicy: f.policy }); await service.start(f.start);
  await assert.rejects(service.run(f.run), { code: 'WORKFLOW_EXECUTION_UNCERTAIN' });
  assert.ok(!f.events.includes('sign')); assert.ok(!f.events.includes('broadcast'));
  const record = await f.store.inspect(f.start.requestId); assert.equal(record?.state, 'unknown'); assert.equal(record?.txHash, undefined);
  const before = [...f.events]; await assert.rejects(service.run(f.run), { code: 'WORKFLOW_EXECUTION_UNCERTAIN' }); assert.deepEqual(f.events, before);
}));
test('caller mutation cannot change the captured recipient, fee ceiling or token pin', async () => isolated(async () => {
  const f = fixture(true), original = f.submission.authorize;
  f.submission.authorize = async review => { f.policy.maxGasFeeWei = '1'; if (f.policy.asset.kind === 'erc20') f.policy.asset.runtimeCodeHash = `0x${'00'.repeat(32)}`; return original(review); };
  const service = createEvmPaymentWorkflow({ executionStore: f.store, submission: f.submission, paymentPolicy: f.policy });
  await service.start(f.start); f.policy.recipient = `0x${'77'.repeat(20)}`;
  const result = await service.run(f.run); assert.ok(result.mode === 'broadcast'); assert.equal(result.txHash, f.signed.hash);
}));
test('denied exact approval precedes any chain/token read despite matched policy', async () => isolated(async () => {
  const f = fixture(true); f.submission.authorize = async () => { f.events.push('denied'); return false; };
  const service = createEvmPaymentWorkflow({ executionStore: f.store, submission: f.submission, paymentPolicy: f.policy }); await service.start(f.start);
  await assert.rejects(service.run(f.run), { code: 'WORKFLOW_EXECUTION_UNCERTAIN' }); assert.deepEqual(f.events, ['denied']);
}));
test('lost acknowledgment retains original hash with policy; no new authority or resend', async () => isolated(async () => {
  const f = fixture(true), broadcast = f.submission.transport.broadcastTransaction;
  f.submission.transport.broadcastTransaction = async raw => { await broadcast(raw); throw new Error('SYNTHETIC_LOST_ACK'); };
  const service = createEvmPaymentWorkflow({ executionStore: f.store, submission: f.submission, paymentPolicy: f.policy }); await service.start(f.start);
  await assert.rejects(service.run(f.run), { code: 'WORKFLOW_EXECUTION_UNCERTAIN' });
  const result = await planWorkflowRecovery({ requestId: f.start.requestId }, { executionStore: f.store, paymentPolicy: f.policy });
  assert.equal(result.execution?.txHash, f.signed.hash); assert.equal(result.execution?.state, 'unknown'); assert.equal(result.resubmissionAllowed, false);
  assert.equal(result.paymentPolicy?.approvalBindingVerified, false);
}));

test('concurrent policy-bound submitters perform one token read, signature and broadcast', async () => isolated(async () => {
  const f = fixture(true);
  const dependencies = { executionStore: f.store, submission: f.submission, paymentPolicy: f.policy };
  const first = createEvmPaymentWorkflow(dependencies), second = createEvmPaymentWorkflow(dependencies);
  await first.start(f.start);
  const outcomes = await Promise.allSettled([first.run(f.run), second.run(f.run)]);
  assert.equal(outcomes.filter(item => item.status === 'fulfilled').length, 1);
  for (const event of ['authorize', 'token-code', 'sign', 'broadcast']) assert.equal(f.events.filter(item => item === event).length, 1);
}));
