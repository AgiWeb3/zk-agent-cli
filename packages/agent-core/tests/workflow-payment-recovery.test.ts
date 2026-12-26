import assert from 'node:assert/strict';
import test from 'node:test';

import { AgentError } from '../src/errors.js';
import { planWorkflowRecovery, type WorkflowRecoveryPlanInput } from '../src/workflow-recovery-plan.js';
import type { WorkflowExecutionInspection, WorkflowExecutionStore } from '../src/workflow-execution.js';
import type { TransactionEvidenceObservation } from '../src/transaction-evidence.js';

const from = `0x${'11'.repeat(20)}`;
const to = `0x${'22'.repeat(20)}`;
const tokenAddress = `0x${'33'.repeat(20)}`;
const txHash = `0x${'aa'.repeat(32)}`;
const blockHash = `0x${'bb'.repeat(32)}`;
const otherHash = `0x${'cc'.repeat(32)}`;
const requestId = 'payment-recovery';
const chainId = 8022833;
const input = { requestId, queryReceipt: true, includePaymentEvidence: true };
const topic = (address: string) => `0x${address.slice(2).padStart(64, '0')}`;
const word = (amount: bigint) => amount.toString(16).padStart(64, '0');
function fixture(token = false) {
  const goal = token ? { intent: 'send-token' as const, to, tokenAddress, decimals: 6, amount: '1' }
    : { intent: 'send-native' as const, to, amount: '0.001' };
  const request = { requestId, walletName: 'fixture-only', walletAddress: from, chainId, goal };
  let execution: WorkflowExecutionInspection | null = { schemaVersion: 2, provenance: 'new-request', state: 'submitted',
    request, action: { ...structuredClone(request), phase: 'goal', approvalReference: 'fixture:not-authorization',
      execution: { accountKind: 'eoa', profile: null, executionAddress: from, encoding: 'evm-eip1559-direct-v1' } }, txHash, locked: false };
  let reads = 0; let inspections = 0;
  const calls: unknown[] = [];
  const snapshot: TransactionEvidenceObservation = { source: 'single-rpc-readonly', consistency: 'matched-bookends',
    evidence: { observation: { chainId, txHash, receipt: { txHash, blockHash, blockNumber: '42', status: 'success', canonical: true } },
      transactionObservation: { chainId, txHash, transaction: { txHash, blockHash, blockNumber: '42', from,
        to: token ? tokenAddress : to, value: token ? '0' : '1000000000000000', type: '2',
        input: token ? `0xa9059cbb${topic(to).slice(2)}${word(1000000n)}` : '0x' } },
      logs: { chainId, txHash, blockHash, blockNumber: '42', complete: true, entries: token ? [{ txHash, blockHash,
        blockNumber: '42', logIndex: '0', address: tokenAddress, topics: [
          '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef', topic(from), topic(to)
        ], data: `0x${word(1000000n)}`, removed: false }] : [] } },
    writable: false, authorizationVerified: false, assetIdentityVerified: false,
    paymentVerified: false, finality: 'not-assessed', resubmissionAllowed: false };
  const store: WorkflowExecutionStore = { requestSchemaVersion: 2,
    inspect: async () => { inspections++; return execution; },
    createRequest: async () => assert.fail('must not allocate'), assertRequest: async () => assert.fail('must not prepare'),
    execute: async () => assert.fail('must not submit') };
  return { snapshot, store, calls, get execution() { return execution; }, set execution(value) { execution = value; },
    get reads() { return reads; }, get inspections() { return inspections; },
    deps: { executionStore: store, getTransactionEvidence: async (query: unknown) => { reads++; calls.push(query); return snapshot; },
      getTransactionReceipt: async () => assert.fail('must not fall back to partial receipt'),
      getTransaction: async () => assert.fail('must not query envelope separately') } };
}
function safe(result: Awaited<ReturnType<typeof planWorkflowRecovery>>) {
  assert.equal(result.paymentVerified, false); assert.equal(result.finality, 'not-assessed');
  assert.equal(result.resubmissionAllowed, false);
  const evidence = result.paymentEvidence!; assert.ok(evidence);
  for (const key of ['writable', 'authorizationVerified', 'assetIdentityVerified', 'paymentVerified', 'resubmissionAllowed'] as const) {
    assert.equal(evidence[key], false);
  }
  assert.equal(evidence.finality, 'not-assessed'); assert.equal(evidence.confirmation.reason, 'network-policy-not-selected');
  assert.doesNotMatch(JSON.stringify(result), /secret-fixture|private-fixture/);
}
for (const token of [false, true]) {
  test(`one original inspection and one complete ${token ? 'ERC20' : 'native'} collection, no duplicate reads/writes`, async () => {
    const f = fixture(token); const before = structuredClone(f.execution);
    const result = await planWorkflowRecovery(input, f.deps); safe(result);
    assert.equal(result.paymentEvidence!.asset, token ? 'token-event-observed' : 'native-call-observed');
    assert.equal(result.paymentEvidence!.action, 'matched-envelope');
    assert.equal(result.paymentEvidence!.logCount, token ? 1 : 0);
    assert.equal(result.status, 'included-success'); assert.equal(f.inspections, 1); assert.equal(f.reads, 1);
    assert.deepEqual(f.calls, [{ chainId, txHash }]); assert.deepEqual(f.execution, before);
  });
}
for (const change of [undefined, false]) {
  test(`default local-only shape remains unchanged: includePaymentEvidence=${change}`, async () => {
    const f = fixture(); const result = await planWorkflowRecovery({ requestId, includePaymentEvidence: change }, f.deps);
    assert.equal('paymentEvidence' in result, false); assert.equal(f.reads, 0); assert.equal(result.status, 'receipt-check-available');
  });
}
for (const fields of [{ includePaymentEvidence: true }, { queryReceipt: false, includePaymentEvidence: true },
  { ...input, includeTransaction: false }, { ...input, includePaymentEvidence: 'yes' }, { ...input, chainId: 324 },
  { ...input, txHash: otherHash }, { ...input, source: 'trusted' }, { ...input, rpcUrl: 'private-fixture' },
  { ...input, broadcast: true }, { ...input, unlock: true }, { ...input, requestId: '../private-fixture' }]) {
  test(`invalid input fails before inspection/RPC: ${JSON.stringify(fields)}`, async () => {
    const f = fixture(); await assert.rejects(() => planWorkflowRecovery({ requestId, ...fields } as WorkflowRecoveryPlanInput, f.deps),
      { code: 'WORKFLOW_RECOVERY_INPUT_INVALID' });
    assert.equal(f.inspections, 0); assert.equal(f.reads, 0);
  });
}
for (const kind of ['absent', 'untrusted', 'reserved', 'prepared', 'unknown', 'unsigned'] as const) {
  test(`${kind} without an original submitted hash makes zero RPC calls`, async () => {
    const f = fixture();
    if (kind === 'absent') f.execution = null;
    else if (kind === 'untrusted') f.execution = { schemaVersion: 2, provenance: 'absent', state: 'unknown', locked: true };
    else {
      delete f.execution!.txHash; f.execution!.state = kind === 'unsigned' ? 'prepared' : kind;
      if (kind === 'unsigned') f.execution!.action!.unsignedEvaluation = { kind: 'evm-eip1559-unsigned-v1', unsignedTransactionHash: txHash };
    }
    const result = await planWorkflowRecovery(input, f.deps); safe(result);
    assert.equal(result.paymentEvidence!.collection, 'not-applicable'); assert.equal(f.reads, 0);
    if (kind === 'unsigned') assert.equal(result.paymentEvidence!.action, 'unsigned-evaluation-only');
  });
}
test('forged unsigned record with a hash cannot trigger collection', async () => {
  const f = fixture(); f.execution!.action!.unsignedEvaluation = { kind: 'evm-eip1559-unsigned-v1', unsignedTransactionHash: txHash };
  await assert.rejects(() => planWorkflowRecovery(input, f.deps), { code: 'WORKFLOW_RECEIPT_EVIDENCE_INVALID' }); assert.equal(f.reads, 0);
});
test('original request/action mismatch fails before RPC', async () => {
  const f = fixture(); f.execution!.action!.walletAddress = to;
  await assert.rejects(() => planWorkflowRecovery(input, f.deps)); assert.equal(f.reads, 0);
});
test('missing complete provider never falls back to partial reads', async () => {
  const f = fixture(); await assert.rejects(() => planWorkflowRecovery(input, { ...f.deps, getTransactionEvidence: undefined }),
    { code: 'WORKFLOW_EVIDENCE_PROVIDER_REQUIRED' }); assert.equal(f.reads, 0);
});
for (const state of ['submitted', 'unknown'] as const) {
  test(`locked ${state} original still permits reads, never unlocks or grants resend`, async () => {
    const f = fixture(); f.execution!.state = state; f.execution!.locked = true;
    const before = structuredClone(f.execution); const result = await planWorkflowRecovery(input, f.deps); safe(result);
    assert.equal(result.execution!.locked, true); assert.deepEqual(f.execution, before);
  });
}
for (const kind of ['absent', 'pending', 'reverted', 'noncanonical'] as const) {
  test(`${kind} evidence stays unverified`, async () => {
    const f = fixture();
    if (kind === 'absent' || kind === 'pending') {
      f.snapshot.evidence.observation.receipt = null; delete f.snapshot.evidence.logs;
      if (kind === 'absent') f.snapshot.evidence.transactionObservation.transaction = null;
      else Object.assign(f.snapshot.evidence.transactionObservation.transaction!, { blockHash: null, blockNumber: null });
    } else if (kind === 'reverted') f.snapshot.evidence.observation.receipt!.status = 'reverted';
    else f.snapshot.evidence.observation.receipt!.canonical = false;
    const result = await planWorkflowRecovery(input, f.deps); safe(result);
    assert.equal(result.status, kind === 'noncanonical' ? 'inconsistent' : kind === 'reverted' ? 'included-reverted' : 'receipt-not-found');
    assert.notEqual(result.paymentEvidence!.asset, 'native-call-observed');
  });
}
const badSnapshots: Record<string, (s: TransactionEvidenceObservation) => void> = {
  source: (s) => { (s as any).source = 'secret-fixture'; }, consistency: (s) => { (s as any).consistency = 'atomic'; },
  permission: (s) => { (s as any).paymentVerified = true; },
  chain: (s) => { s.evidence.observation.chainId = 324; }, hash: (s) => { s.evidence.observation.txHash = otherHash; },
  envelopeChain: (s) => { s.evidence.transactionObservation.chainId = 312; },
  missingEnvelope: (s) => { s.evidence.transactionObservation.transaction = null; },
  pendingEnvelope: (s) => { Object.assign(s.evidence.transactionObservation.transaction!, { blockHash: null, blockNumber: null }); },
  envelopeBlock: (s) => { s.evidence.transactionObservation.transaction!.blockHash = otherHash; },
  missingLogs: (s) => { delete s.evidence.logs; }, incomplete: (s) => { s.evidence.logs!.complete = false; },
  logChain: (s) => { s.evidence.logs!.chainId = 312; }, logHash: (s) => { s.evidence.logs!.txHash = otherHash; },
  logBlock: (s) => { s.evidence.logs!.blockHash = otherHash; },
  removed: (s) => { s.evidence.logs!.entries[0]!.removed = true; },
  duplicate: (s) => { s.evidence.logs!.entries.push(structuredClone(s.evidence.logs!.entries[0]!)); },
  sparseTopics: (s) => { s.evidence.logs!.entries[0]!.topics = new Array(1); },
  missingReceiptWithLogs: (s) => { s.evidence.observation.receipt = null; }
};
for (const token of [false, true]) for (const [name, change] of Object.entries(badSnapshots)) {
  test(`rejects invalid complete ${token ? 'token' : 'native'} snapshot: ${name}`, async () => {
    const f = fixture(token); if (!token && f.snapshot.evidence.logs!.entries.length === 0) {
      f.snapshot.evidence.logs!.entries = structuredClone(fixture(true).snapshot.evidence.logs!.entries);
    }
    change(f.snapshot);
    await assert.rejects(() => planWorkflowRecovery(input, f.deps), (error: unknown) => {
      assert.match((error as AgentError).code, /^WORKFLOW_/); assert.doesNotMatch(String(error), /secret-fixture|private-fixture/); return true;
    });
  });
}
test('arbitrary custom-provider failure text and metadata are not exposed', async () => {
  const f = fixture(); await assert.rejects(() => planWorkflowRecovery(input, { ...f.deps,
    getTransactionEvidence: async () => { throw new Error('https://secret-fixture@rpc.invalid/private-fixture'); } }), (error: unknown) => {
    assert.equal((error as AgentError).code, 'WORKFLOW_EVIDENCE_QUERY_FAILED');
    assert.doesNotMatch(JSON.stringify(error) + String(error), /secret-fixture|private-fixture/); return true;
  });
});
test('unknown successful provider metadata is whitelisted away', async () => {
  const f = fixture(); Object.assign(f.snapshot, { private: 'secret-fixture' });
  Object.assign(f.snapshot.evidence.observation.receipt!, { private: 'secret-fixture' });
  Object.assign(f.snapshot.evidence.transactionObservation.transaction!, { private: 'secret-fixture' });
  const result = await planWorkflowRecovery(input, f.deps); safe(result);
});
test('flags are captured before awaiting journal inspection; mutation cannot authorize reads', async () => {
  const f = fixture(); let resume!: () => void; const gate = new Promise<void>((resolve) => { resume = resolve; });
  const mutable = { requestId, queryReceipt: false, includePaymentEvidence: false };
  const pending = planWorkflowRecovery(mutable, { ...f.deps, executionStore: { ...f.store,
    inspect: async (id) => { await gate; return f.store.inspect(id); } } });
  mutable.queryReceipt = true; mutable.includePaymentEvidence = true; resume();
  const result = await pending; assert.equal(f.reads, 0); assert.equal('paymentEvidence' in result, false);
});
test('journal identity is captured once even when the store changes during collection', async () => {
  const f = fixture(); const result = await planWorkflowRecovery(input, { ...f.deps, getTransactionEvidence: async (q) => {
    const snapshot = await f.deps.getTransactionEvidence(q);
    f.execution!.txHash = otherHash; f.execution!.request!.chainId = 324;
    return snapshot;
  } });
  safe(result); assert.equal(f.inspections, 1); assert.equal(result.execution!.txHash, txHash);
  assert.equal(result.execution!.request!.chainId, chainId);
});
