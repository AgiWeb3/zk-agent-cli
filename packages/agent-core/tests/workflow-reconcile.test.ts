import assert from 'node:assert/strict';
import test from 'node:test';

import { AgentError } from '../src/errors.js';
import type { TransactionObservation } from '../src/transaction-observation.js';
import { reconcileWorkflowExecution, type TransactionReceiptObservation, type TransactionReceiptQuery } from '../src/workflow-reconcile.js';
import type { WorkflowExecutionInspection, WorkflowExecutionStore } from '../src/workflow-execution.js';
import { workerAction } from './fixtures/workflow-execution-action.mjs';

const txHash = `0x${'aa'.repeat(32)}`;
const blockHash = `0x${'bb'.repeat(32)}`;
const requestId = workerAction.requestId;
function evidence(): WorkflowExecutionInspection {
  const action = structuredClone(workerAction) as NonNullable<WorkflowExecutionInspection['action']>;
  const { phase, approvalReference, ...request } = action;
  return { provenance: 'new-request', state: 'submitted', request, action, txHash, locked: false };
}
function receipt(): TransactionReceiptObservation {
  return { chainId: 300, txHash, receipt: { txHash, blockHash, blockNumber: '90071992547409930', status: 'success', canonical: true } };
}
function store(value: WorkflowExecutionInspection | null): WorkflowExecutionStore {
  const forbid = async (): Promise<never> => { throw new Error('Reconciliation must only inspect'); };
  return { inspect: async (id) => { assert.equal(id, requestId); return value; },
    createRequest: forbid, assertRequest: forbid, execute: forbid };
}

for (const kind of ['absent', 'legacy', 'reserved', 'prepared', 'submitting', 'unknown'] as const) {
  test(`reconcile ${kind} without trusted hash never queries, writes or authorizes another send`, async () => {
    const execution = evidence();
    delete execution.txHash;
    if (kind === 'legacy') execution.provenance = 'absent';
    else if (kind !== 'absent') execution.state = kind;
    const result = await reconcileWorkflowExecution({ requestId }, { executionStore: store(kind === 'absent' ? null : execution),
      getTransactionReceipt: async () => { throw new Error('No hash: no RPC'); } });
    assert.equal(result.outcome, kind === 'absent' ? 'no-evidence' : kind === 'legacy' ? 'untrusted-evidence' : 'no-hash');
    assert.equal(result.resubmissionAllowed, false);
    assert.equal(result.paymentVerified, false);
    assert.equal(result.finality, 'not-assessed');
    assert.equal(result.observation, undefined);
  });
}

for (const kind of ['success', 'reverted', 'not-found', 'inconsistent'] as const) {
  test(`reconcile ${kind} is a snapshot, never a journal transition or settlement proof`, async () => {
    const execution = evidence();
    execution.state = 'unknown'; execution.locked = true;
    const before = structuredClone(execution);
    const observation = receipt();
    if (kind === 'not-found') observation.receipt = null;
    else if (kind === 'inconsistent') observation.receipt!.canonical = false;
    else observation.receipt!.status = kind;
    let calls = 0;
    const result = await reconcileWorkflowExecution({ requestId }, { executionStore: store(execution),
      getTransactionReceipt: async (query) => { calls++; assert.deepEqual(query, { chainId: 300, txHash }); return observation; } });
    assert.equal(calls, 1);
    assert.equal(result.outcome, kind === 'success' || kind === 'reverted' ? `included-${kind}` : kind);
    assert.equal(result.resubmissionAllowed, false);
    assert.equal(result.paymentVerified, false);
    assert.equal(result.finality, 'not-assessed');
    assert.deepEqual(execution, before);
    assert.deepEqual(result.execution, before);
  });
}

test('reconciliation input rejects replacement identity fields and unsafe request IDs before inspect', async () => {
  const forbidden = store(null); forbidden.inspect = async () => { throw new Error('Invalid input must not inspect'); };
  for (const input of [{ requestId, txHash }, { requestId, chainId: 324 }, { requestId, broadcast: true },
    { requestId: '../other' }, { requestId: '' }, null, []]) {
    await assert.rejects(() => reconcileWorkflowExecution(input as { requestId: string }, { executionStore: forbidden }),
      { code: 'WORKFLOW_RECONCILE_INPUT_INVALID' });
  }
});

test('receipt capability and custom storage must be explicit, without default-store fallback', async () => {
  await assert.rejects(() => reconcileWorkflowExecution({ requestId }, {}), { code: 'WORKFLOW_EXECUTION_STORE_REQUIRED' });
  await assert.rejects(() => reconcileWorkflowExecution({ requestId }, { executionStore: store(evidence()) }),
    { code: 'WORKFLOW_RECEIPT_PROVIDER_REQUIRED' });
});

test('malformed or mismatched provider observations are errors, never not-found', async () => {
  const invalid = [undefined, { ...receipt(), chainId: 324 }, { ...receipt(), txHash: blockHash },
    { ...receipt(), receipt: undefined }, { ...receipt(), receipt: { ...receipt().receipt!, txHash: blockHash } },
    ...[{ status: 'unknown' }, { blockHash: null }, { blockNumber: '-1' }, { blockNumber: 1 }, { canonical: 'yes' }]
      .map((fields) => ({ ...receipt(), receipt: { ...receipt().receipt!, ...fields } }))];
  for (const value of invalid) {
    await assert.rejects(() => reconcileWorkflowExecution({ requestId }, { executionStore: store(evidence()),
      getTransactionReceipt: async () => value as TransactionReceiptObservation }), { code: 'WORKFLOW_RECEIPT_INVALID' });
  }
});

test('provider errors preserve uncertainty and do not leak raw messages or credentials', async () => {
  for (const error of [new Error('private-provider-error-text'), new AgentError('OTHER', 'private-provider-error-text')]) {
    await assert.rejects(() => reconcileWorkflowExecution({ requestId }, { executionStore: store(evidence()),
      getTransactionReceipt: async () => { throw error; } }), (caught: unknown) => {
      assert.equal((caught as AgentError).code, 'WORKFLOW_RECEIPT_QUERY_FAILED');
      assert.doesNotMatch(JSON.stringify(caught) + String(caught), /private-provider-error-text/);
      return true;
    });
  }
  await assert.rejects(() => reconcileWorkflowExecution({ requestId }, { executionStore: store(evidence()),
    getTransactionReceipt: async () => { throw new AgentError('WORKFLOW_RECEIPT_CHAIN_MISMATCH', 'private-provider-error-text'); } }),
  { code: 'WORKFLOW_RECEIPT_CHAIN_MISMATCH' });
});

test('invalid stored hash/network cannot be replaced from wallet or checkpoint state', async () => {
  for (const change of [(value: WorkflowExecutionInspection) => { value.action!.chainId = 324; },
    (value: WorkflowExecutionInspection) => { value.action!.requestId = 'different'; },
    (value: WorkflowExecutionInspection) => { value.txHash = '0x123'; }]) {
    const value = evidence(); change(value);
    await assert.rejects(() => reconcileWorkflowExecution({ requestId }, { executionStore: store(value),
      getTransactionReceipt: async () => { throw new Error('Do not query invalid evidence'); } }),
    { code: 'WORKFLOW_RECEIPT_EVIDENCE_INVALID' });
  }
});

test('adapter mutation cannot change the captured query/evidence or inject extra RPC output fields', async () => {
  const execution = evidence();
  const original = structuredClone(execution);
  const result = await reconcileWorkflowExecution({ requestId }, { executionStore: store(execution),
    getTransactionReceipt: async (query: TransactionReceiptQuery) => {
      query.chainId = 324; execution.state = 'prepared';
      return { ...receipt(), extra: 'private-provider-data', receipt: { ...receipt().receipt!, extra: 'private-provider-data' } };
    } });
  assert.deepEqual(result.execution, original);
  assert.equal(result.observation!.chainId, 300);
  assert.doesNotMatch(JSON.stringify(result), /private-provider-data/);
});

function transaction(): TransactionObservation {
  return { chainId: 300, txHash, transaction: { txHash, from: workerAction.walletAddress, to: workerAction.goal.to,
    value: '1000000000000000', input: '0x', type: '113', blockNumber: receipt().receipt!.blockNumber, blockHash } };
}

test('receipt-only remains the default; explicit false does not invoke transaction capability', async () => {
  for (const includeTransaction of [undefined, false]) {
    const result = await reconcileWorkflowExecution({ requestId, includeTransaction }, { executionStore: store(evidence()),
      getTransactionReceipt: async () => receipt(), getTransaction: async () => { throw new Error('Unexpected envelope read'); } });
    assert.equal('transactionObservation' in result, false);
    assert.equal(result.outcome, 'included-success');
  }
});

test('opt-in reads the original envelope but never verifies, migrates or unlocks an unknown record', async () => {
  const execution = evidence(); execution.state = 'unknown'; execution.locked = true;
  const before = structuredClone(execution);
  const calls: TransactionReceiptQuery[] = [];
  const result = await reconcileWorkflowExecution({ requestId, includeTransaction: true }, { executionStore: store(execution),
    getTransactionReceipt: async () => receipt(), getTransaction: async (query) => { calls.push(query); return transaction(); } });
  assert.deepEqual(calls, [{ chainId: 300, txHash }]);
  assert.deepEqual(result.transactionObservation, transaction());
  assert.equal(result.outcome, 'included-success');
  assert.equal(result.paymentVerified, false); assert.equal(result.resubmissionAllowed, false);
  assert.equal(result.finality, 'not-assessed');
  assert.deepEqual(execution, before);
});

test('opt-in requires explicit capability before issuing even the receipt read', async () => {
  let calls = 0;
  await assert.rejects(() => reconcileWorkflowExecution({ requestId, includeTransaction: true }, { executionStore: store(evidence()),
    getTransactionReceipt: async () => { calls++; return receipt(); } }), { code: 'WORKFLOW_TRANSACTION_PROVIDER_REQUIRED' });
  assert.equal(calls, 0);
});

for (const patch of [{ blockHash: `0x${'cc'.repeat(32)}` }, { blockNumber: '43' }, { blockNumber: null, blockHash: null }]) {
  test(`contradictory envelope/receipt inclusion is inconsistent: ${JSON.stringify(patch)}`, async () => {
    const value = transaction(); Object.assign(value.transaction!, patch);
    const result = await reconcileWorkflowExecution({ requestId, includeTransaction: true }, { executionStore: store(evidence()),
      getTransactionReceipt: async () => receipt(), getTransaction: async () => value });
    assert.equal(result.outcome, 'inconsistent'); assert.equal(result.paymentVerified, false);
  });
}

test('missing transaction is preserved, not treated as proof of non-submission', async () => {
  const result = await reconcileWorkflowExecution({ requestId, includeTransaction: true }, { executionStore: store(evidence()),
    getTransactionReceipt: async () => receipt(), getTransaction: async () => ({ chainId: 300, txHash, transaction: null }) });
  assert.equal(result.transactionObservation!.transaction, null);
  assert.equal(result.resubmissionAllowed, false); assert.equal(result.paymentVerified, false);
});

test('opt-in without a trusted hash performs neither receipt nor transaction reads', async () => {
  const execution = evidence(); delete execution.txHash;
  const forbidden = async (): Promise<never> => { throw new Error('Unexpected RPC'); };
  const result = await reconcileWorkflowExecution({ requestId, includeTransaction: true }, { executionStore: store(execution),
    getTransactionReceipt: forbidden, getTransaction: forbidden });
  assert.equal(result.outcome, 'no-hash'); assert.equal(result.transactionObservation, undefined);
});

test('non-boolean opt-in and transaction/network overrides are rejected before inspection', async () => {
  const forbidden = store(null); forbidden.inspect = async () => { throw new Error('Unexpected inspection'); };
  for (const includeTransaction of [null, 'true', 1, {}]) {
    await assert.rejects(() => reconcileWorkflowExecution({ requestId, includeTransaction } as any, { executionStore: forbidden }),
      { code: 'WORKFLOW_RECONCILE_INPUT_INVALID' });
  }
  await assert.rejects(() => reconcileWorkflowExecution({ requestId, includeTransaction: true, txHash } as any,
    { executionStore: forbidden }), { code: 'WORKFLOW_RECONCILE_INPUT_INVALID' });
});

test('transaction failures are sanitized, while malformed custom responses cannot become absence', async () => {
  for (const value of [new Error('private-error-sentinel'), new AgentError('WORKFLOW_TRANSACTION_CHAIN_MISMATCH', 'private-error-sentinel'),
    { ...transaction(), chainId: 324 }]) {
    await assert.rejects(() => reconcileWorkflowExecution({ requestId, includeTransaction: true }, { executionStore: store(evidence()),
      getTransactionReceipt: async () => receipt(), getTransaction: async () => { if (value instanceof Error) throw value; return value; } }),
    (error: any) => {
      assert.equal(error.code, value instanceof AgentError ? value.code : value instanceof Error ? 'WORKFLOW_TRANSACTION_QUERY_FAILED' : 'WORKFLOW_TRANSACTION_INVALID');
      assert.doesNotMatch(String(error) + JSON.stringify(error), /private-error-sentinel/); return true;
    });
  }
});

test('opt-in flag, journal identity and receipt are captured across awaited transaction reads', async () => {
  const input = { requestId, includeTransaction: true };
  const execution = evidence();
  const value = receipt();
  const result = await reconcileWorkflowExecution(input, { executionStore: { ...store(execution), inspect: async () => {
    input.includeTransaction = false; input.requestId = 'replacement'; return execution;
  } }, getTransactionReceipt: async (query) => {
    execution.txHash = blockHash; query.txHash = blockHash; return value;
  }, getTransaction: async (query) => {
    assert.deepEqual(query, { chainId: 300, txHash });
    value.receipt!.blockHash = `0x${'cc'.repeat(32)}`;
    return transaction();
  } });
  assert.equal(result.requestId, requestId);
  assert.equal(result.execution!.txHash, txHash);
  assert.equal(result.observation!.receipt!.blockHash, blockHash);
  assert.equal(result.outcome, 'included-success');
});

for (const kind of ['reverted', 'not-found', 'noncanonical'] as const) {
  test(`opt-in envelope does not upgrade ${kind} receipt evidence into payment verification`, async () => {
    const value = receipt();
    if (kind === 'not-found') value.receipt = null;
    else if (kind === 'noncanonical') value.receipt!.canonical = false;
    else value.receipt!.status = 'reverted';
    const result = await reconcileWorkflowExecution({ requestId, includeTransaction: true }, { executionStore: store(evidence()),
      getTransactionReceipt: async () => value, getTransaction: async () => transaction() });
    assert.equal(result.outcome, kind === 'reverted' ? 'included-reverted' : kind === 'not-found' ? 'not-found' : 'inconsistent');
    assert.equal(result.paymentVerified, false); assert.equal(result.resubmissionAllowed, false);
    assert.equal(result.finality, 'not-assessed');
  });
}
