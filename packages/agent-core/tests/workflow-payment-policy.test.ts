import assert from 'node:assert/strict';
import test from 'node:test';
import { defineWorkflowPaymentPolicy, workflowPaymentPolicyBinding, type WorkflowPaymentPolicy } from '../src/workflow-payment-policy.js';
import { planWorkflowRecovery } from '../src/workflow-recovery-plan.js';
import type { TransactionEvidenceObservation } from '../src/transaction-evidence.js';
import type { WorkflowExecutionInspection, WorkflowExecutionStore } from '../src/workflow-execution.js';

const from = `0x${'11'.repeat(20)}`, to = `0x${'22'.repeat(20)}`, token = `0x${'33'.repeat(20)}`;
const txHash = `0x${'aa'.repeat(32)}`, blockHash = `0x${'bb'.repeat(32)}`;
function policy(erc20 = false): WorkflowPaymentPolicy {
  return { id: 'policy-test', requestId: 'policy-request', chainId: 8022833, sender: from,
    recipient: to, amount: erc20 ? '1.25' : '0.001', asset: erc20 ? { kind: 'erc20', address: token,
      decimals: 6, runtimeCodeHash: `0x${'cc'.repeat(32)}` } : { kind: 'native' },
    maxGasFeeWei: '100000000000000', confirmation: 'testnet-inclusion-only' };
}
function fixture(erc20 = false) {
  const pin = policy(erc20);
  const goal = erc20 ? { intent: 'send-token' as const, to, amount: pin.amount, tokenAddress: token, decimals: 6 }
    : { intent: 'send-native' as const, to, amount: pin.amount };
  const request = { requestId: pin.requestId, walletName: 'synthetic', walletAddress: from, chainId: pin.chainId, goal };
  const execution: WorkflowExecutionInspection = { schemaVersion: 2, provenance: 'new-request', state: 'submitted',
    request, action: { ...structuredClone(request), phase: 'goal', approvalReference: 'fixture:not-authorization',
      execution: { accountKind: 'eoa', profile: null, executionAddress: from, encoding: 'evm-eip1559-direct-v1' } }, txHash, locked: false };
  const topic = (a: string) => `0x${a.slice(2).padStart(64, '0')}`;
  const word = (1250000n).toString(16).padStart(64, '0');
  const evidence: TransactionEvidenceObservation = { source: 'single-rpc-readonly', consistency: 'matched-bookends',
    evidence: { observation: { chainId: pin.chainId, txHash, receipt: { txHash, blockNumber: '42', blockHash, status: 'success', canonical: true } },
      transactionObservation: { chainId: pin.chainId, txHash, transaction: { txHash, blockNumber: '42', blockHash,
        from, to: erc20 ? token : to, value: erc20 ? '0' : '1000000000000000', input: erc20 ? `0xa9059cbb${topic(to).slice(2)}${word}` : '0x', type: '2' } },
      logs: { chainId: pin.chainId, txHash, blockNumber: '42', blockHash, complete: true, entries: erc20 ? [{ txHash,
        blockNumber: '42', blockHash, logIndex: '0', address: token, topics: [
          '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef', topic(from), topic(to)
        ], data: `0x${word}`, removed: false }] : [] } }, writable: false, authorizationVerified: false,
    assetIdentityVerified: false, paymentVerified: false, finality: 'not-assessed', resubmissionAllowed: false };
  let inspections = 0, reads = 0;
  const store: WorkflowExecutionStore = { requestSchemaVersion: 2, inspect: async () => { inspections++; return execution; },
    createRequest: async () => assert.fail('write forbidden'), assertRequest: async () => assert.fail('write forbidden'),
    execute: async () => assert.fail('submit forbidden') };
  return { pin, execution, evidence, get inspections() { return inspections; }, get reads() { return reads; },
    deps: { paymentPolicy: pin, executionStore: store, getTransactionEvidence: async () => { reads++; return evidence; },
      getTransactionReceipt: async () => evidence.evidence.observation } };
}
const code = (code: string) => ({ code });
test('host policy is validated, normalized, deeply frozen and deterministically digested', () => {
  const raw = policy(true), captured = defineWorkflowPaymentPolicy(raw);
  assert.ok(Object.isFrozen(captured)); assert.ok(Object.isFrozen(captured.asset));
  raw.recipient = from; if (raw.asset.kind === 'erc20') raw.asset.decimals = 18;
  assert.equal(captured.recipient, to); assert.equal(captured.asset.kind === 'erc20' && captured.asset.decimals, 6);
  assert.deepEqual(workflowPaymentPolicyBinding(captured), workflowPaymentPolicyBinding(defineWorkflowPaymentPolicy(policy(true))));
});
for (const fault of ['chain', 'self', 'zero-address', 'zero-amount', 'negative-amount', 'precision', 'overflow', 'fees', 'leading-zero', 'finalized', 'unknown-field', 'native-decimals', 'token-code', 'token-decimals', 'token-address', 'id']) {
  test(`invalid policy ${fault} rejects before storage/RPC with sanitized errors`, async () => {
    const f = fixture(fault.startsWith('token')); const raw = f.pin as unknown as Record<string, unknown>;
    if (fault === 'chain') raw.chainId = 312;
    if (fault === 'self') raw.recipient = from;
    if (fault === 'zero-address') raw.sender = `0x${'00'.repeat(20)}`;
    if (fault === 'zero-amount') raw.amount = '0.00';
    if (fault === 'negative-amount') raw.amount = '-1';
    if (fault === 'precision') raw.amount = '0.' + '1'.repeat(19);
    if (fault === 'overflow') raw.amount = '9'.repeat(78);
    if (fault === 'fees') raw.maxGasFeeWei = '0';
    if (fault === 'leading-zero') raw.amount = '01';
    if (fault === 'finalized') raw.confirmation = 'finalized';
    if (fault === 'unknown-field') raw.secret = 'SYNTHETIC_SECRET_DO_NOT_LEAK';
    if (fault === 'native-decimals') raw.asset = { kind: 'native', decimals: 18 };
    if (fault === 'token-code') raw.asset = { kind: 'erc20', address: token, decimals: 6, runtimeCodeHash: 'invalid' };
    if (fault === 'token-decimals') raw.asset = { kind: 'erc20', address: token, decimals: 256, runtimeCodeHash: txHash };
    if (fault === 'token-address') raw.asset = { kind: 'erc20', address: 'invalid', decimals: 6, runtimeCodeHash: txHash };
    if (fault === 'id') raw.id = 'SYNTHETIC_SECRET_DO_NOT_LEAK/invalid';
    await assert.rejects(planWorkflowRecovery({ requestId: 'policy-request' }, f.deps), (error: unknown) => {
      assert.equal((error as { code: string }).code, 'WORKFLOW_PAYMENT_POLICY_INVALID');
      assert.doesNotMatch(JSON.stringify(error), /SYNTHETIC_SECRET_DO_NOT_LEAK/); return true;
    });
    assert.equal(f.inspections, 0); assert.equal(f.reads, 0);
  });
}
for (const erc20 of [false, true]) test(`current host ${erc20 ? 'token' : 'native'} pins and complete inclusion never verify settlement`, async () => {
  const f = fixture(erc20); const before = structuredClone(f.execution);
  const result = await planWorkflowRecovery({ requestId: f.pin.requestId, queryReceipt: true, includePaymentEvidence: true }, f.deps);
  assert.equal(result.paymentPolicy?.requestMatch, 'matched-request-pins');
  assert.equal(result.paymentPolicy?.confirmationStatus, 'observed-canonical-inclusion');
  assert.equal(result.paymentPolicy?.configuration, 'current-host-policy');
  for (const field of ['approvalBindingVerified', 'assetIdentityVerified', 'authorizationVerified', 'paymentVerified', 'resubmissionAllowed'] as const) assert.equal(result.paymentPolicy?.[field], false);
  assert.equal(result.paymentPolicy?.runtimeCodePin, 'not-observed-by-recovery');
  assert.equal(result.paymentPolicy?.finality, 'not-assessed'); assert.equal(result.paymentVerified, false);
  assert.equal(result.paymentEvidence?.confirmation.status, 'not-assessed');
  assert.equal(f.inspections, 1); assert.equal(f.reads, 1); assert.deepEqual(f.execution, before);
});
for (const fault of ['different-policy', 'envelope', 'reverted', 'noncanonical', 'missing-token-event']) test(`inclusion policy cannot promote ${fault}`, async () => {
  const f = fixture(fault === 'missing-token-event');
  if (fault === 'different-policy') f.pin.recipient = token;
  if (fault === 'envelope') f.evidence.evidence.transactionObservation.transaction!.input = '0x1234';
  if (fault === 'reverted') f.evidence.evidence.observation.receipt!.status = 'reverted';
  if (fault === 'noncanonical') f.evidence.evidence.observation.receipt!.canonical = false;
  if (fault === 'missing-token-event') f.evidence.evidence.logs!.entries = [];
  const result = await planWorkflowRecovery({ requestId: f.pin.requestId, queryReceipt: true, includePaymentEvidence: true }, f.deps);
  assert.equal(result.paymentPolicy?.confirmationStatus, 'not-observed'); assert.equal(result.paymentVerified, false);
});
test('policy adds no implicit reads and partial receipt does not satisfy complete-inclusion policy', async () => {
  const f = fixture();
  const local = await planWorkflowRecovery({ requestId: f.pin.requestId }, f.deps);
  assert.equal(local.paymentPolicy?.requestMatch, 'matched-request-pins'); assert.equal(local.paymentPolicy?.confirmationStatus, 'not-observed'); assert.equal(f.reads, 0);
  const partial = await planWorkflowRecovery({ requestId: f.pin.requestId, queryReceipt: true }, f.deps);
  assert.equal(partial.status, 'included-success'); assert.equal(partial.paymentPolicy?.confirmationStatus, 'not-observed'); assert.equal(f.reads, 0);
});
test('policy cannot be injected into recovery input; absent policy preserves the default result', async () => {
  const f = fixture();
  await assert.rejects(planWorkflowRecovery({ requestId: f.pin.requestId, paymentPolicy: f.pin } as unknown as Parameters<typeof planWorkflowRecovery>[0], f.deps), code('WORKFLOW_RECOVERY_INPUT_INVALID'));
  const { paymentPolicy: _policy, ...deps } = f.deps;
  assert.equal(Object.hasOwn(await planWorkflowRecovery({ requestId: f.pin.requestId }, deps), 'paymentPolicy'), false);
});
test('recovery snapshots policy before delayed inspection', async () => {
  const f = fixture(); const original = f.deps.executionStore.inspect;
  f.deps.executionStore.inspect = async id => { f.pin.recipient = token; return original(id); };
  const result = await planWorkflowRecovery({ requestId: f.pin.requestId }, f.deps);
  assert.equal(result.paymentPolicy?.requestMatch, 'matched-request-pins');
});
