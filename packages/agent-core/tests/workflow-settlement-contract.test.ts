import assert from 'node:assert/strict';
import test from 'node:test';

import { reconcileWorkflowExecution } from '../src/workflow-reconcile.js';
import type { WorkflowExecutionInspection, WorkflowExecutionStore } from '../src/workflow-execution.js';
import { assessOfflineSettlement, type SettlementAssessment, type SettlementModelInput,
  type SettlementLog } from './fixtures/workflow-settlement-model.js';
import { workerAction } from './fixtures/workflow-execution-action.mjs';

const txHash = `0x${'ab'.repeat(32)}`;
const blockHash = `0x${'cd'.repeat(32)}`;
const otherHash = `0x${'ef'.repeat(32)}`;
const otherAddress = `0x${'ab'.repeat(20)}`;
const tokenAddress = `0x${'ef'.repeat(20)}`;
const transferTopic = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const blockNumber = '90071992547409930';
const nativeAmount = '1000000000000000';
const requestId = workerAction.requestId;

function word(value: bigint): string { return value.toString(16).padStart(64, '0'); }
function topic(address: string): string { return `0x${address.slice(2).padStart(64, '0')}`; }
function transferData(to: string, value: bigint): string { return `0xa9059cbb${topic(to).slice(2)}${word(value)}`; }

function fixture(token = false): SettlementModelInput {
  const action = structuredClone(workerAction) as NonNullable<WorkflowExecutionInspection['action']>;
  if (token) action.goal = { intent: 'send-token', to: action.goal.to, amount: '1',
    tokenAddress, decimals: 6, paymaster: { mode: 'none' } };
  const { phase, approvalReference, ...request } = action;
  const block = { blockNumber, blockHash };
  const log: SettlementLog = { ...block, txHash, logIndex: '0', address: tokenAddress,
    topics: [transferTopic, topic(action.walletAddress), topic(action.goal.to)],
    data: `0x${word(1000000n)}`, removed: false };
  return { requestId, accountPath: 'eoa-direct',
    execution: { provenance: 'new-request', state: 'submitted', request: structuredClone(request), action, txHash, locked: false },
    observation: { chainId: 300, txHash, receipt: { ...block, txHash, status: 'success', canonical: true } },
    transaction: { ...block, chainId: 300, txHash, from: action.walletAddress,
      to: token ? tokenAddress : action.goal.to, value: token ? '0' : nativeAmount,
      data: token ? transferData(action.goal.to, 1000000n) : '0x' },
    ...(token ? { logs: { complete: true, entries: [log] } } : {}) };
}

function freeze(value: unknown): void {
  if (value && typeof value === 'object') { Object.freeze(value); for (const child of Object.values(value)) freeze(child); }
}

function safelyAssess(input: SettlementModelInput): SettlementAssessment {
  const before = structuredClone(input);
  freeze(input);
  const result = assessOfflineSettlement(input);
  assert.deepEqual(input, before);
  assert.equal(result.paymentVerified, false);
  assert.equal(result.resubmissionAllowed, false);
  assert.ok(['not-assessed', 'unsupported', 'inconsistent'].includes(result.finality.status));
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
  assert.deepEqual(assessOfflineSettlement(input), result); // no clock/cache/history promotion
  return result;
}

function scenario(name: string, token: boolean, change: (input: SettlementModelInput) => void,
  expected: Partial<SettlementAssessment>): void {
  test(name, () => {
    const input = fixture(token); change(input);
    const result = safelyAssess(input);
    for (const [key, value] of Object.entries(expected)) assert.deepEqual(result[key as keyof SettlementAssessment], value, key);
  });
}

function invalidScenario(name: string, change: (input: SettlementModelInput) => void, token = false): void {
  test(`invalid evidence: ${name}`, () => {
    const input = fixture(token); change(input); const before = structuredClone(input); freeze(input);
    assert.throws(() => assessOfflineSettlement(input), (error: unknown) => {
      assert.equal((error as { code: string }).code, 'WORKFLOW_SETTLEMENT_MODEL_INPUT_INVALID');
      assert.doesNotMatch(String(error), /private-fixture-data/);
      return true;
    });
    assert.deepEqual(input, before);
  });
}

scenario('native envelope and successful receipt are only call evidence', false, () => {},
  { inclusion: 'included-success', action: 'matched-envelope', asset: 'native-call-observed',
    amountBaseUnits: nativeAmount, finality: { status: 'not-assessed' } });
scenario('exact token envelope/event are only event evidence, not received balance', true, () => {},
  { action: 'matched-envelope', asset: 'token-event-observed', amountBaseUnits: '1000000' });

for (const token of [false, true]) {
  const label = token ? 'token' : 'native';
  scenario(`${label}: no execution evidence`, token, (i) => { i.execution = null; }, { inclusion: 'no-evidence', action: 'not-assessed', asset: 'not-assessed' });
  scenario(`${label}: untrusted legacy evidence is not upgraded`, token, (i) => { i.execution!.provenance = 'absent'; }, { inclusion: 'untrusted-evidence', action: 'not-assessed' });
  scenario(`${label}: hash absent despite supplied receipt`, token, (i) => { delete i.execution!.txHash; }, { inclusion: 'no-hash', action: 'not-assessed' });
  scenario(`${label}: observation absent`, token, (i) => { delete i.observation; }, { inclusion: 'not-observed', action: 'not-assessed' });
  scenario(`${label}: receipt absent`, token, (i) => { i.observation!.receipt = null; }, { inclusion: 'not-found', action: 'not-assessed' });
  scenario(`${label}: reverted receipt suppresses asset evidence`, token, (i) => { i.observation!.receipt!.status = 'reverted'; }, { inclusion: 'included-reverted', action: 'not-assessed', asset: 'not-assessed' });
  scenario(`${label}: noncanonical receipt suppresses asset/marker evidence`, token, (i) => {
    i.observation!.receipt!.canonical = false; i.finalizedMarker = { chainId: 300, blockNumber, blockHash };
  }, { inclusion: 'inconsistent', action: 'not-assessed', finality: { status: 'not-assessed' } });
  scenario(`${label}: transaction absent`, token, (i) => { delete i.transaction; }, { action: 'missing-transaction' });
  scenario(`${label}: transaction not found`, token, (i) => { i.transaction = null; }, { action: 'missing-transaction' });
  for (const path of ['eravm-native-aa', 'unknown', undefined] as const) {
    scenario(`${label}: no guessing ${path ?? 'missing'} account path from envelope`, token, (i) => { i.accountPath = path; },
      { action: 'unsupported-account-path', asset: 'not-assessed' });
  }
  for (const [field, value] of [['from', otherAddress], ['to', otherAddress], ['to', null],
    ['value', '1'], ['data', '0x01']] as const) {
    scenario(`${label}: different ${field}=${value} cannot match goal`, token, (i) => { i.transaction![field] = value as never; }, { action: 'mismatch', asset: 'not-assessed' });
  }
  scenario(`${label}: locked unknown journal remains inspectable but never retryable`, token, (i) => {
    i.execution!.state = 'unknown'; i.execution!.locked = true;
  }, { action: 'matched-envelope', paymentVerified: false, resubmissionAllowed: false });
}

for (const [field, value] of [['chainId', 324], ['requestId', 'replacement'], ['walletName', 'other'],
  ['walletAddress', otherAddress]] as const) {
  invalidScenario(`bound ${field} differs from request`, (i) => { i.execution!.action![field] = value as never; });
}
invalidScenario('replacement lookup ID', (i) => { i.requestId = 'replacement'; });
invalidScenario('extra bytes in stored hash', (i) => { i.execution!.txHash += '00'; });
invalidScenario('missing original request', (i) => { delete i.execution!.request; });
invalidScenario('missing original action', (i) => { delete i.execution!.action; });
invalidScenario('changed goal amount', (i) => { i.execution!.action!.goal.amount = '2'; });
invalidScenario('changed token decimals', (i) => { if (i.execution!.action!.goal.intent === 'send-token') i.execution!.action!.goal.decimals = 18; }, true);
invalidScenario('changed explicitly requested fees', (i) => { i.execution!.action!.goal.paymaster = { mode: 'sponsored' }; });
scenario('effective fees may be completed after reservation', false, (i) => { delete i.execution!.request!.goal.paymaster; }, { action: 'matched-envelope' });
for (const [object, field, value] of [
  ['observation', 'chainId', 324], ['observation', 'txHash', otherHash],
  ['transaction', 'chainId', 324], ['transaction', 'txHash', otherHash],
  ['transaction', 'blockHash', otherHash], ['transaction', 'blockNumber', '90071992547409931'],
  ['transaction', 'value', 1], ['transaction', 'value', '01'], ['transaction', 'value', '-1'],
  ['transaction', 'value', ((1n << 256n)).toString()], ['transaction', 'data', '0x0'],
  ['transaction', 'from', 'private-fixture-data']
] as const) {
  invalidScenario(`${object}.${field} malformed or wrong identity (${typeof value}:${String(value).slice(0, 40)})`, (i) => { (i[object] as unknown as Record<string, unknown>)[field] = value; });
}
for (const [field, value] of [['txHash', otherHash], ['blockNumber', '01'], ['blockNumber', 42],
  ['status', '0x1'], ['canonical', 'true'], ['blockHash', '0x01']] as const) {
  invalidScenario(`receipt.${field}`, (i) => { (i.observation!.receipt as unknown as Record<string, unknown>)[field] = value; });
}

scenario('token zero amount is not payment evidence', true, (i) => {
  i.execution!.request!.goal.amount = '0'; i.execution!.action!.goal.amount = '0';
  i.transaction!.data = transferData(i.execution!.action!.goal.to, 0n); i.logs!.entries[0]!.data = `0x${word(0n)}`;
}, { action: 'matched-envelope', asset: 'zero-amount' });
scenario('native zero amount is not payment evidence', false, (i) => {
  i.execution!.request!.goal.amount = '0'; i.execution!.action!.goal.amount = '0'; i.transaction!.value = '0';
}, { asset: 'zero-amount' });
for (const token of [false, true]) {
  scenario(`${token ? 'token' : 'native'} self-transfer is not net incoming payment`, token, (i) => {
    const sender = i.execution!.action!.walletAddress;
    i.execution!.request!.goal.to = sender; i.execution!.action!.goal.to = sender;
    if (token) { i.transaction!.data = transferData(sender, 1000000n); i.logs!.entries[0]!.topics[2] = topic(sender); }
    else i.transaction!.to = sender;
  }, { action: 'matched-envelope', asset: 'self-transfer' });
}
scenario('decimal parsing never rounds above MAX_SAFE_INTEGER', true, (i) => {
  for (const goal of [i.execution!.request!.goal, i.execution!.action!.goal]) {
    goal.amount = ' 9007199254740993.000001 '; if (goal.intent === 'send-token') goal.decimals = 6;
  }
  const amount = 9007199254740993000001n;
  i.transaction!.data = transferData(i.execution!.action!.goal.to, amount); i.logs!.entries[0]!.data = `0x${word(amount)}`;
}, { amountBaseUnits: '9007199254740993000001', asset: 'token-event-observed' });
for (const decimals of [0, 255]) {
  scenario(`token decimals=${decimals} uses exact integers`, true, (i) => {
    const text = decimals === 0 ? '1' : `0.${'0'.repeat(254)}1`;
    for (const goal of [i.execution!.request!.goal, i.execution!.action!.goal]) {
      goal.amount = text; if (goal.intent === 'send-token') goal.decimals = decimals;
    }
    i.transaction!.data = transferData(i.execution!.action!.goal.to, 1n); i.logs!.entries[0]!.data = `0x${word(1n)}`;
  }, { amountBaseUnits: '1', asset: 'token-event-observed' });
}
for (const amount of ['0.0000001', '1e6', '-1', 'private-fixture-data', '9'.repeat(336)]) {
  invalidScenario(`invalid precision/syntax/bound: ${amount.slice(0, 24)}`, (i) => {
    i.execution!.request!.goal.amount = amount; i.execution!.action!.goal.amount = amount;
  }, true);
}
scenario('uint256 maximum amount is represented exactly', true, (i) => {
  const amount = (1n << 256n) - 1n;
  for (const goal of [i.execution!.request!.goal, i.execution!.action!.goal]) {
    goal.amount = amount.toString(); if (goal.intent === 'send-token') goal.decimals = 0;
  }
  i.transaction!.data = transferData(i.execution!.action!.goal.to, amount); i.logs!.entries[0]!.data = `0x${word(amount)}`;
}, { amountBaseUnits: ((1n << 256n) - 1n).toString(), asset: 'token-event-observed' });
invalidScenario('uint256 overflow', (i) => {
  for (const goal of [i.execution!.request!.goal, i.execution!.action!.goal]) {
    goal.amount = (1n << 256n).toString(); if (goal.intent === 'send-token') goal.decimals = 0;
  }
}, true);

scenario('token Transfer-like events from another contract are not evidence', true, (i) => { i.logs!.entries[0]!.address = otherAddress; }, { asset: 'token-event-missing' });
scenario('token event topic must be Transfer', true, (i) => { i.logs!.entries[0]!.topics[0] = otherHash; }, { asset: 'token-event-missing' });
for (const index of [1, 2]) {
  scenario(`wrong event ${index === 1 ? 'sender' : 'recipient'}`, true, (i) => { i.logs!.entries[0]!.topics[index] = topic(otherAddress); }, { asset: 'token-event-missing' });
}
scenario('fee-on-transfer-shaped smaller event is not exact payment evidence', true, (i) => { i.logs!.entries[0]!.data = `0x${word(999000n)}`; }, { asset: 'token-event-missing' });
scenario('false-return-shaped fixture: receipt success without Transfer is insufficient', true, (i) => { i.logs!.entries = []; }, { inclusion: 'included-success', action: 'matched-envelope', asset: 'token-event-missing' });
scenario('exact event plus claimed zero recipient balance delta is still only event evidence', true, (i) => {
  Object.assign(i, { recipientBalanceDelta: '0', tokenBehavior: 'untrusted' });
}, { asset: 'token-event-observed', paymentVerified: false });
scenario('token logs absent', true, (i) => { delete i.logs; }, { asset: 'incomplete-token-logs' });
scenario('filtered/partial token logs cannot establish even the single-event criterion', true, (i) => { i.logs!.complete = false; }, { asset: 'incomplete-token-logs' });
scenario('extra fee/refund token movement is ambiguous even with exact event', true, (i) => {
  i.logs!.entries.push({ ...structuredClone(i.logs!.entries[0]!), logIndex: '1', data: `0x${word(1n)}` });
}, { asset: 'ambiguous-token-events' });
scenario('unrelated token logs do not substitute for or obscure the expected event', true, (i) => {
  i.logs!.entries.push({ ...structuredClone(i.logs!.entries[0]!), logIndex: '1', address: otherAddress });
}, { asset: 'token-event-observed' });
for (const data of ['0x', `0x${word(1000000n)}00`, `0x${word(1000000n).slice(2)}`]) {
  invalidScenario(`token event data must have exactly one word (${data.length})`, (i) => { i.logs!.entries[0]!.data = data; }, true);
}
invalidScenario('ERC721-shaped Transfer is not ERC20', (i) => { i.logs!.entries[0]!.topics.push(otherHash); }, true);
invalidScenario('noncanonical indexed address padding', (i) => { i.logs!.entries[0]!.topics[1] = `0x${'f'.repeat(24)}${'11'.repeat(20)}`; }, true);
invalidScenario('duplicate log index', (i) => { i.logs!.entries.push(structuredClone(i.logs!.entries[0]!)); }, true);
for (const [field, value] of [['removed', true], ['txHash', otherHash], ['blockHash', otherHash],
  ['blockNumber', '90071992547409931'], ['logIndex', '01']] as const) {
  invalidScenario(`token log ${field} is not from this canonical snapshot`, (i) => { (i.logs!.entries[0] as unknown as Record<string, unknown>)[field] = value; }, true);
}
for (const [label, data] of [['selector-only', '0xa9059cbb'],
  ['address-padding', `0xa9059cbb${'f'.repeat(24)}${'22'.repeat(20)}${word(1000000n)}`],
  ['trailing-bytes', `${transferData(`0x${'22'.repeat(20)}`, 1000000n)}00`],
  ['wrong-amount', transferData(`0x${'22'.repeat(20)}`, 999999n)]]) {
  scenario(`token calldata must exactly match original action (${label})`, true, (i) => { i.transaction!.data = data; }, { action: 'mismatch', asset: 'not-assessed' });
}
scenario('hex case is not transaction/address identity', true, (i) => {
  const upper = (s: string) => `0x${s.slice(2).toUpperCase()}`;
  i.observation!.txHash = upper(txHash); i.transaction!.txHash = upper(txHash);
  i.transaction!.to = upper(tokenAddress); i.logs!.entries[0]!.address = upper(tokenAddress);
  i.logs!.entries[0]!.topics[0] = upper(transferTopic); i.logs!.entries[0]!.data = upper(i.logs!.entries[0]!.data);
}, { asset: 'token-event-observed' });

for (const [number, hash, marker] of [[blockNumber, blockHash, 'same-block'],
  ['90071992547409929', otherHash, 'behind'], ['90071992547409931', otherHash, 'ahead-unlinked']] as const) {
  scenario(`finalized RPC marker ${marker} alone never establishes finality`, true, (i) => {
    i.finalizedMarker = { chainId: 300, blockNumber: number, blockHash: hash };
  }, { asset: 'token-event-observed', finality: { status: 'unsupported', marker } });
}
for (const chainId of [300, 324, 999999]) {
  scenario(`no default finality policy for chain ${chainId}`, false, (i) => {
    i.execution!.request!.chainId = chainId; i.execution!.action!.chainId = chainId;
    i.observation!.chainId = chainId; i.transaction!.chainId = chainId;
    i.finalizedMarker = { chainId, blockNumber, blockHash };
  }, { finality: { status: 'unsupported', marker: 'same-block' } });
}
scenario('conflicting same-height finalized marker is inconsistent', false, (i) => {
  i.finalizedMarker = { chainId: 300, blockNumber, blockHash: otherHash };
}, { finality: { status: 'inconsistent' } });
scenario('finalized marker from another chain is inconsistent', false, (i) => {
  i.finalizedMarker = { chainId: 324, blockNumber, blockHash };
}, { finality: { status: 'inconsistent' } });
invalidScenario('malformed marker', (i) => { i.finalizedMarker = { chainId: 300, blockNumber: 'private-fixture-data', blockHash }; });
scenario('extra claimed L1 hashes/status/confirmations/time/overrides confer no authority', false, (i) => {
  Object.assign(i, { executeTxHash: otherHash, status: 'finalized', confirmations: 100000,
    elapsedSeconds: 10000000, paymentVerified: true, resubmissionAllowed: true });
}, { finality: { status: 'not-assessed' }, paymentVerified: false, resubmissionAllowed: false });

test('success -> missing -> changed block -> reverted observations never accumulate finality or retry permission', () => {
  const first = fixture(true); assert.equal(safelyAssess(first).asset, 'token-event-observed');
  const missing = structuredClone(first); missing.observation!.receipt = null;
  assert.equal(safelyAssess(missing).inclusion, 'not-found');
  const inconsistent = structuredClone(first); inconsistent.observation!.receipt!.canonical = false;
  assert.equal(safelyAssess(inconsistent).inclusion, 'inconsistent');
  const reincluded = structuredClone(first);
  for (const item of [reincluded.observation!.receipt!, reincluded.transaction!, ...reincluded.logs!.entries]) {
    item.blockHash = otherHash; item.blockNumber = '90071992547409931';
  }
  assert.equal(safelyAssess(reincluded).asset, 'token-event-observed');
  const reverted = structuredClone(reincluded); reverted.observation!.receipt!.status = 'reverted';
  assert.equal(safelyAssess(reverted).asset, 'not-assessed');
  assert.equal(safelyAssess(first).asset, 'token-event-observed'); // no durable history claim
});

test('a same-height replacement cannot inherit the old finalized marker', () => {
  const input = fixture(true); input.finalizedMarker = { chainId: 300, blockNumber, blockHash };
  assert.deepEqual(safelyAssess(input).finality, { status: 'unsupported', marker: 'same-block' });
  const replaced = structuredClone(input);
  for (const item of [replaced.observation!.receipt!, replaced.transaction!, ...replaced.logs!.entries]) item.blockHash = otherHash;
  assert.deepEqual(safelyAssess(replaced).finality, { status: 'inconsistent' });
});

test('model never returns references into evidence', () => {
  const input = fixture(); input.finalizedMarker = { chainId: 300, blockNumber, blockHash };
  const before = structuredClone(input); const result = assessOfflineSettlement(input);
  result.finality.status = 'inconsistent'; assert.deepEqual(input, before);
});

test('production reconciliation remains receipt-only with no writes or model integration', async () => {
  const input = fixture(true); input.execution!.state = 'unknown'; input.execution!.locked = true;
  freeze(input); let inspected = 0; let queried = 0;
  const forbid = async (): Promise<never> => { throw new Error('No write/execute operation allowed'); };
  const store: WorkflowExecutionStore = { createRequest: forbid, assertRequest: forbid, execute: forbid,
    inspect: async () => { inspected++; return input.execution; } };
  const result = await reconcileWorkflowExecution({ requestId }, { executionStore: store,
    getTransactionReceipt: async () => { queried++; return input.observation!; } });
  assert.equal(inspected, 1); assert.equal(queried, 1);
  assert.equal(result.outcome, 'included-success'); assert.equal(result.finality, 'not-assessed');
  assert.equal(result.paymentVerified, false); assert.equal(result.resubmissionAllowed, false);
  assert.equal('asset' in result, false); assert.equal('accountPath' in result, false);
  assert.deepEqual(result.execution, input.execution);
});
