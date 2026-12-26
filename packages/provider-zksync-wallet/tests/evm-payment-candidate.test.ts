import assert from 'node:assert/strict';
import test from 'node:test';

import { OS_EVM_PAYMENT_CANDIDATE, type WorkflowExecutionInspection } from '@zk-agent/agent-core';
import { Interface, Transaction } from 'ethers';
import { assessOfflineSettlement, type SettlementModelInput } from '../../agent-core/tests/fixtures/workflow-settlement-model.js';
import { buildUnsignedEvmPayment, type UnsignedEvmPaymentInput } from '../src/evm-payment-candidate.js';

const from = `0x${'11'.repeat(20)}`;
const to = `0x${'22'.repeat(20)}`;
const token = `0x${'33'.repeat(20)}`;
const hash = `0x${'aa'.repeat(32)}`;
const blockHash = `0x${'bb'.repeat(32)}`;
const erc20 = new Interface(['function transfer(address,uint256) returns (bool)',
  'event Transfer(address indexed from,address indexed to,uint256 value)']);

function input(isToken = false): UnsignedEvmPaymentInput {
  return { capability: { ...OS_EVM_PAYMENT_CANDIDATE }, from,
    goal: isToken ? { intent: 'send-token', to, tokenAddress: token, amount: '1.234567', decimals: 6 }
      : { intent: 'send-native', to, amount: '0.001', paymaster: { mode: 'none' } },
    nonce: 0, gasLimit: '60000', maxFeePerGas: '1000000000', maxPriorityFeePerGas: '1000000' };
}

/** Synthetic evidence only: the unsigned transaction cannot establish sender, submission or approval. */
function evidence(isToken = false): SettlementModelInput {
  const data = input(isToken);
  const candidate = buildUnsignedEvmPayment(data);
  const tx = Transaction.from(candidate.unsignedSerialized);
  const request = { requestId: 'offline-evm-payment', walletName: 'synthetic-only', walletAddress: from,
    chainId: data.capability.chainId, goal: structuredClone(data.goal) };
  const execution: WorkflowExecutionInspection = { provenance: 'new-request', state: 'submitted',
    request, action: { ...structuredClone(request), phase: 'goal', approvalReference: 'fixture-only:not-authorization' },
    locked: false, txHash: hash };
  const block = { blockNumber: '90071992547409930', blockHash };
  const event = erc20.encodeEventLog(erc20.getEvent('Transfer')!, [from, to, 1234567n]);
  return { requestId: request.requestId, accountPath: 'eoa-direct', execution,
    observation: { chainId: request.chainId, txHash: hash,
      receipt: { ...block, txHash: hash, status: 'success', canonical: true } },
    transaction: { ...block, chainId: Number(tx.chainId), txHash: hash,
      from: candidate.declaredSender, to: tx.to, data: tx.data, value: tx.value.toString() },
    logs: { complete: true, entries: isToken ? [{ ...block, txHash: hash, logIndex: '0', address: token,
      topics: event.topics, data: event.data, removed: false }] : [] } };
}

for (const isToken of [false, true]) {
  test(`${isToken ? 'ERC20' : 'native'} uses installed ethers unsigned EIP1559 construction without mutation`, () => {
    const data = input(isToken);
    const before = structuredClone(data);
    Object.freeze(data.capability); Object.freeze(data.goal); Object.freeze(data);
    const result = buildUnsignedEvmPayment(data);
    const tx = Transaction.from(result.unsignedSerialized);
    assert.deepEqual(data, before);
    assert.equal(tx.type, 2);
    assert.equal(tx.chainId, 8022833n);
    assert.equal(tx.nonce, 0);
    assert.equal(tx.gasLimit, 60000n);
    assert.equal(tx.maxFeePerGas, 1000000000n);
    assert.equal(tx.maxPriorityFeePerGas, 1000000n);
    assert.equal(tx.signature, null);
    assert.equal(tx.from, null); // Sender is only a declaration until a separately approved signing design.
    assert.equal(result.declaredSender, from);
    assert.equal(result.scope, 'offline-only');
    assert.equal(result.paymentVerified, false);
    assert.equal(result.finality, 'not-assessed');
    assert.equal(result.resubmissionAllowed, false);
    assert.equal(tx.to?.toLowerCase(), isToken ? token : to);
    assert.equal(tx.value, isToken ? 0n : 1000000000000000n);
    if (isToken) {
      const decoded = erc20.decodeFunctionData('transfer', tx.data);
      assert.equal(decoded[0].toLowerCase(), to);
      assert.equal(decoded[1], 1234567n);
      assert.equal(tx.data.length, 138);
    } else assert.equal(tx.data, '0x');
    const resultEvidence = assessOfflineSettlement(evidence(isToken));
    assert.equal(resultEvidence.action, 'matched-envelope');
    assert.equal(resultEvidence.asset, isToken ? 'token-event-observed' : 'native-call-observed');
    assert.equal(resultEvidence.paymentVerified, false);
    assert.equal(resultEvidence.resubmissionAllowed, false);
    assert.equal(resultEvidence.finality.status, 'not-assessed');
  });
}

test('unknown/mixed capabilities are checked before transaction fields are read', () => {
  const data = input();
  data.capability.vm = 'eravm';
  Object.defineProperty(data, 'goal', { get() { assert.fail('Must reject before reading payment input'); } });
  assert.throws(() => buildUnsignedEvmPayment(data), { code: 'PAYMENT_CAPABILITY_UNVERIFIED' });
});

for (const patch of [
  { from: `0x${'00'.repeat(20)}` }, { from: 'secret-do-not-echo' }, { nonce: -1 }, { nonce: 0.1 },
  { nonce: Number.MAX_SAFE_INTEGER + 1 }, { gasLimit: '0' }, { gasLimit: '-1' }, { gasLimit: '01' },
  { gasLimit: Number(21000) }, { maxFeePerGas: '0' }, { maxFeePerGas: (1n << 256n).toString() },
  { maxPriorityFeePerGas: '1000000001' }, { maxFeePerGas: ((1n << 256n) - 1n).toString() }
]) {
  test(`invalid input/fees are rejected, not rounded: ${JSON.stringify(patch)}`, () => {
    const data = { ...input(), ...patch } as UnsignedEvmPaymentInput;
    assert.throws(() => buildUnsignedEvmPayment(data), (error: unknown) =>
      error instanceof Error && !error.message.includes('secret-do-not-echo') &&
      'code' in error && error.code === 'EVM_PAYMENT_CANDIDATE_INPUT_INVALID');
  });
}

for (const goal of [
  { intent: 'send-native', to, amount: '0' },
  { intent: 'send-native', to, amount: (1n << 256n).toString() },
  { intent: 'send-native', to, amount: '0.0000000000000000001' },
  { intent: 'send-native', to, amount: '1e-3' },
  { intent: 'send-native', to, amount: '1', paymaster: { mode: 'sponsored' } },
  { intent: 'send-native', to, amount: '1', paymaster: { mode: 'none', address: token } },
  { intent: 'send-native', to, amount: '1', paymaster: { mode: 'approval-based', token } },
  { intent: 'send-native', to, amount: '1', paymaster: { mode: 'none', token } },
  { intent: 'send-token', to, amount: '1.0000001', tokenAddress: token, decimals: 6 },
  { intent: 'send-token', to, amount: '1', tokenAddress: `0x${'00'.repeat(20)}`, decimals: 6 },
  { intent: 'send-token', to, amount: '1', tokenAddress: token, decimals: -1 },
  { intent: 'send-token', to, amount: '1', tokenAddress: token, decimals: 256 },
  { intent: 'call-write', to, data: '0x' }
]) {
  test(`unsupported goal or amount fails closed: ${JSON.stringify(goal)}`, () => {
    const data = { ...input(), goal } as UnsignedEvmPaymentInput;
    assert.throws(() => buildUnsignedEvmPayment(data), (error: unknown) =>
      error instanceof Error && 'code' in error &&
      ['WORKFLOW_INPUT_INVALID', 'EVM_PAYMENT_CANDIDATE_INPUT_INVALID'].includes(String(error.code)));
  });
}

for (const [label, change, expectedAction] of [
  ['wrong receiver', (data: SettlementModelInput) => { data.transaction!.to = from; }, 'mismatch'],
  ['wrong amount', (data: SettlementModelInput) => { data.transaction!.value = '1'; }, 'mismatch'],
  ['wrong sender', (data: SettlementModelInput) => { data.transaction!.from = to; }, 'mismatch'],
  ['AA cannot be inferred as EOA', (data: SettlementModelInput) => { data.accountPath = 'eravm-native-aa'; }, 'unsupported-account-path'],
  ['unknown account', (data: SettlementModelInput) => { data.accountPath = 'unknown'; }, 'unsupported-account-path'],
  ['reverted receipt', (data: SettlementModelInput) => { data.observation!.receipt!.status = 'reverted'; }, 'not-assessed'],
  ['noncanonical receipt', (data: SettlementModelInput) => { data.observation!.receipt!.canonical = false; }, 'not-assessed']
] as const) {
  test(`reused offline evidence model rejects ${label} without permitting resubmission`, () => {
    const data = evidence(); change(data);
    const result = assessOfflineSettlement(data);
    assert.equal(result.action, expectedAction);
    assert.equal(result.paymentVerified, false);
    assert.equal(result.resubmissionAllowed, false);
  });
}

for (const change of [
  (data: SettlementModelInput) => { data.transaction!.chainId = 312; },
  (data: SettlementModelInput) => { data.transaction!.blockHash = hash; },
  (data: SettlementModelInput) => { data.observation!.chainId = 300; },
  (data: SettlementModelInput) => { data.transaction!.txHash = blockHash; }
]) {
  test('mixed original chain/hash/block evidence is refused by the existing offline model', () => {
    const data = evidence(); change(data);
    assert.throws(() => assessOfflineSettlement(data), { code: 'WORKFLOW_SETTLEMENT_MODEL_INPUT_INVALID' });
  });
}

for (const [label, change, expected] of [
  ['wrong token', (data: SettlementModelInput) => { data.logs!.entries[0].address = from; }, 'token-event-missing'],
  ['insufficient transfer', (data: SettlementModelInput) => { data.logs!.entries[0].data = `0x${'0'.repeat(63)}1`; }, 'token-event-missing'],
  ['incomplete logs', (data: SettlementModelInput) => { data.logs!.complete = false; }, 'incomplete-token-logs'],
  ['duplicate/ambiguous transfer', (data: SettlementModelInput) => {
    data.logs!.entries.push({ ...structuredClone(data.logs!.entries[0]), logIndex: '1' });
  }, 'ambiguous-token-events']
] as const) {
  test(`token evidence ${label} is not merchant settlement proof`, () => {
    const data = evidence(true); change(data);
    const result = assessOfflineSettlement(data);
    assert.equal(result.asset, expected);
    assert.equal(result.paymentVerified, false);
    assert.equal(result.resubmissionAllowed, false);
  });
}
