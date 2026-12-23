import assert from 'node:assert/strict';
import test from 'node:test';
import { checkedTransactionObservation, type TransactionObservation } from '../src/transaction-observation.js';

const txHash = `0x${'aa'.repeat(32)}`;
const query = { chainId: 300, txHash };
function observation(): TransactionObservation {
  return { ...query, transaction: { txHash, from: `0x${'11'.repeat(20)}`, to: `0x${'22'.repeat(20)}`,
    value: '9007199254740993', input: '0x', type: '113', blockNumber: '42', blockHash: `0x${'bb'.repeat(32)}` } };
}

test('custom provider observations are whitelisted and detached, including nested fields', () => {
  const original = { ...observation(), secret: 'private-sentinel' };
  const result = checkedTransactionObservation(query, original);
  assert.deepEqual(result, observation());
  original.transaction!.input = '0x1234';
  assert.equal(result.transaction!.input, '0x');
  assert.doesNotMatch(JSON.stringify(result), /private-sentinel/);
});

test('absent transaction, pending inclusion and unknown type are represented without guessing', () => {
  assert.deepEqual(checkedTransactionObservation(query, { ...query, transaction: null }), { ...query, transaction: null });
  const value = observation();
  Object.assign(value.transaction!, { blockNumber: null, blockHash: null, type: null, to: null });
  assert.deepEqual(checkedTransactionObservation(query, value), value);
});

const cases: [string, unknown][] = [
  ['missing output', undefined], ['wrong chain', { ...observation(), chainId: 324 }],
  ['wrong top hash', { ...observation(), txHash: `0x${'cc'.repeat(32)}` }],
  ['missing envelope', { ...query }], ['array envelope', { ...query, transaction: [] }],
  ...Object.entries({ txHash: `0x${'cc'.repeat(32)}`, from: null, to: undefined, value: '-1', input: '0x1',
    type: undefined, blockNumber: 42, blockHash: null }).map(([field, value]): [string, unknown] =>
    [field, { ...query, transaction: { ...observation().transaction!, [field]: value } }])
];
for (const [label, value] of cases) {
  test(`reject custom observation with ${label}`, () => {
    assert.throws(() => checkedTransactionObservation(query, value as TransactionObservation), { code: 'WORKFLOW_TRANSACTION_INVALID' });
  });
}
