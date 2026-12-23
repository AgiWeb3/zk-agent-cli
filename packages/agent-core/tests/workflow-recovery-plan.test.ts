import assert from 'node:assert/strict';
import test from 'node:test';

import { planWorkflowRecovery } from '../src/workflow-recovery-plan.js';
import type { WorkflowExecutionInspection, WorkflowExecutionStore } from '../src/workflow-execution.js';
import type { TransactionReceiptObservation } from '../src/workflow-reconcile.js';
import { workerAction } from './fixtures/workflow-execution-action.mjs';

const requestId = workerAction.requestId;
const txHash = `0x${'aa'.repeat(32)}`;
const blockHash = `0x${'bb'.repeat(32)}`;
function evidence(state: WorkflowExecutionInspection['state'] = 'submitted'): WorkflowExecutionInspection {
  const action = structuredClone(workerAction) as NonNullable<WorkflowExecutionInspection['action']>;
  const { phase, approvalReference, ...request } = action;
  return { schemaVersion: 1, provenance: 'new-request', state, request, action, txHash, locked: false };
}
function store(value: WorkflowExecutionInspection | null): WorkflowExecutionStore {
  const forbid = async (): Promise<never> => { throw new Error('Recovery planning must only inspect'); };
  return { inspect: async (id) => { assert.equal(id, requestId); return value; },
    createRequest: forbid, assertRequest: forbid, execute: forbid };
}
function receipt(): TransactionReceiptObservation {
  return { chainId: 300, txHash, receipt: { txHash, blockHash, blockNumber: '42', status: 'success', canonical: true } };
}

for (const state of ['reserved', 'prepared', 'submitting', 'submitted', 'unknown'] as const) {
  for (const locked of [false, true]) {
    test(`local recovery ${state}, locked=${locked}: no provider call, safe original-identity next action`, async () => {
      const execution = evidence(state); execution.locked = locked;
      if (state === 'reserved' || state === 'prepared') delete execution.txHash;
      const before = structuredClone(execution);
      const result = await planWorkflowRecovery({ requestId }, { executionStore: store(execution),
        getTransactionReceipt: async () => { throw new Error('No implicit RPC'); } });
      assert.deepEqual(execution, before);
      assert.deepEqual(result.execution, before);
      assert.equal(result.resubmissionAllowed, false);
      assert.equal(result.paymentVerified, false);
      assert.equal(result.finality, 'not-assessed');
      assert.equal(result.receiptOutcome, undefined);
      assert.equal(result.status, execution.txHash ? 'receipt-check-available' : locked ? 'manual-review' : 'awaiting-authorization');
      for (const next of result.nextActions) {
        assert.equal(next.requiresApproval, true);
        assert.equal(next.automaticRetry, false);
        if (next.kind === 'tool') {
          assert.equal(next.toolName, 'workflowRecoveryPlanTool');
          assert.deepEqual(next.arguments, { requestId, queryReceipt: true });
          assert.equal(next.effect, 'rpc-read');
          assert.equal(next.readOnly, true);
        }
      }
    });
  }
}

for (const state of ['submitting', 'submitted', 'unknown'] as const) {
  test(`${state} without hash is manual review, never a new identity or send recommendation`, async () => {
    const execution = evidence(state); delete execution.txHash;
    const result = await planWorkflowRecovery({ requestId, queryReceipt: true }, { executionStore: store(execution) });
    assert.equal(result.status, 'manual-review');
    assert.equal(result.receiptOutcome, 'no-hash');
    assert.ok(result.nextActions.every((next) => next.kind === 'manual'));
  });
}

for (const missing of [true, false]) {
  test(`missing=${missing} / untrusted provenance cannot recommend RPC or broadcast`, async () => {
    const execution = evidence(); execution.provenance = 'absent';
    const result = await planWorkflowRecovery({ requestId, queryReceipt: true }, {
      executionStore: store(missing ? null : execution), getTransactionReceipt: async () => { throw new Error('No RPC'); }
    });
    assert.equal(result.status, missing ? 'no-evidence' : 'untrusted-evidence');
    assert.ok(result.nextActions.every((next) => next.kind === 'manual'));
  });
}

for (const outcome of ['not-found', 'included-success', 'included-reverted', 'inconsistent'] as const) {
  test(`queried ${outcome}: one lookup, no retry/settlement authorization`, async () => {
    let reads = 0;
    const observed = receipt();
    if (outcome === 'not-found') observed.receipt = null;
    else if (outcome === 'included-reverted') observed.receipt!.status = 'reverted';
    else if (outcome === 'inconsistent') observed.receipt!.canonical = false;
    const result = await planWorkflowRecovery({ requestId, queryReceipt: true }, { executionStore: store(evidence()),
      getTransactionReceipt: async () => { reads++; return observed; } });
    assert.equal(reads, 1);
    assert.equal(result.status, outcome === 'not-found' ? 'receipt-not-found' : outcome);
    assert.equal(result.receiptOutcome, outcome);
    assert.deepEqual(result.observation, observed);
    assert.equal(result.resubmissionAllowed, false);
    assert.equal(result.paymentVerified, false);
    assert.ok(result.nextActions.every((next) => next.kind === 'manual'));
    assert.match(result.guidance, /not.*settlement|not.*finality/i);
  });
}

test('envelope observation is explicit and reuses the original query only', async () => {
  let transactionReads = 0;
  const result = await planWorkflowRecovery({ requestId, queryReceipt: true, includeTransaction: true }, {
    executionStore: store(evidence()), getTransactionReceipt: async () => receipt(),
    getTransaction: async (query) => {
      assert.deepEqual(query, { chainId: 300, txHash }); transactionReads++;
      return { ...query, transaction: null };
    }
  });
  assert.equal(transactionReads, 1);
  assert.deepEqual(result.transactionObservation, { chainId: 300, txHash, transaction: null });
  assert.equal(result.paymentVerified, false);
});

test('invalid inputs are rejected before inspecting storage or querying providers', async () => {
  const forbidden = store(null); forbidden.inspect = async () => { throw new Error('Do not inspect'); };
  for (const input of [null, [], {}, { requestId: '../other' }, { requestId: '' }, { requestId, txHash },
    { requestId, chainId: 324 }, { requestId, broadcast: true }, { requestId, unlock: true },
    { requestId, queryReceipt: 'true' }, { requestId, includeTransaction: true },
    { requestId, queryReceipt: false, includeTransaction: true }, { requestId, includeTransaction: 'true' }]) {
    await assert.rejects(() => planWorkflowRecovery(input as { requestId: string }, { executionStore: forbidden }),
      { code: 'WORKFLOW_RECOVERY_INPUT_INVALID' });
  }
});

test('custom storage is mandatory, no fallback; malformed/mismatched evidence never yields a tool action', async () => {
  await assert.rejects(() => planWorkflowRecovery({ requestId }, {}), { code: 'WORKFLOW_EXECUTION_STORE_REQUIRED' });
  for (const patch of [{ state: 'confirmed' }, { locked: 'false' }, { txHash: '0x123' },
    { request: { ...evidence().request, requestId: 'other' } }, { action: { ...workerAction, chainId: 324 } }]) {
    await assert.rejects(() => planWorkflowRecovery({ requestId }, {
      executionStore: store({ ...evidence(), ...patch } as WorkflowExecutionInspection)
    }), { code: 'WORKFLOW_RECOVERY_EVIDENCE_INVALID' });
  }
});

test('a class adapter is inspected once; v2 binding is preserved in explicit receipt mode', async () => {
  const execution = evidence(); execution.schemaVersion = 2;
  execution.action!.execution = { accountKind: 'smart-account', profile: 'sed-lite',
    executionAddress: execution.request!.walletAddress, encoding: 'eravm-native-direct-v1' };
  let inspections = 0;
  class Store implements WorkflowExecutionStore {
    readonly requestSchemaVersion = 2;
    async inspect() { inspections++; return execution; }
    async createRequest(): Promise<never> { throw new Error('No writes'); }
    async assertRequest(): Promise<never> { throw new Error('No writes'); }
    async execute(): Promise<never> { throw new Error('No writes'); }
  }
  const result = await planWorkflowRecovery({ requestId, queryReceipt: true }, { executionStore: new Store(),
    getTransactionReceipt: async () => { execution.state = 'unknown'; return receipt(); } });
  assert.equal(inspections, 1);
  assert.equal(result.execution!.schemaVersion, 2);
  assert.equal(result.execution!.state, 'submitted');
  assert.deepEqual(result.execution!.action!.execution, execution.action!.execution);
});

test('optional read capabilities fail explicitly and provider errors stay redacted', async () => {
  await assert.rejects(() => planWorkflowRecovery({ requestId, queryReceipt: true }, { executionStore: store(evidence()) }),
    { code: 'WORKFLOW_RECEIPT_PROVIDER_REQUIRED' });
  await assert.rejects(() => planWorkflowRecovery({ requestId, queryReceipt: true, includeTransaction: true }, {
    executionStore: store(evidence()), getTransactionReceipt: async () => { throw new Error('Capability must be checked first'); }
  }), { code: 'WORKFLOW_TRANSACTION_PROVIDER_REQUIRED' });
  await assert.rejects(() => planWorkflowRecovery({ requestId, queryReceipt: true }, { executionStore: store(evidence()),
    getTransactionReceipt: async () => { throw new Error('private-provider-data'); }
  }), (error: unknown) => {
    assert.equal((error as { code: string }).code, 'WORKFLOW_RECEIPT_QUERY_FAILED');
    assert.doesNotMatch(String(error) + JSON.stringify(error), /private-provider-data/);
    return true;
  });
});
