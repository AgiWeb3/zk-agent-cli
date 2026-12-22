import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { Interface } from 'ethers';
import { SmartAccount, type Provider, utils } from 'zksync-ethers';
import type { WorkflowExecutionInspection } from '@zk-agent/agent-core';
import { workerAction } from '../../agent-core/tests/fixtures/workflow-execution-action.mjs';
import { assessOfflineSettlement } from '../../agent-core/tests/fixtures/workflow-settlement-model.js';
import { assessOfflineSedLite, type SedLiteAssessment, type SedLiteModelInput } from './fixtures/sed-lite-execution-model.js';

const executionAddress = `0x${'ab'.repeat(20)}`;
const tokenAddress = `0x${'ef'.repeat(20)}`;
const otherAddress = `0x${'cd'.repeat(20)}`;
const txHash = `0x${'ab'.repeat(32)}`;
const blockHash = `0x${'cd'.repeat(32)}`;
const otherHash = `0x${'ef'.repeat(32)}`;
const blockNumber = '90071992547409930';
const nativeAmount = '1000000000000000';
const tokenAbi = new Interface(['function transfer(address,uint256) returns (bool)']);
const accountSourceUrl = new URL('../../account-profiles/contracts/sed-lite/Account.sol', import.meta.url);
const artifact = JSON.parse(readFileSync(new URL('../../account-profiles/artifacts/sed-lite/Account.json', import.meta.url), 'utf8'));
const accountAbi = new Interface(artifact.abi);

function fixture(token = false): SedLiteModelInput {
  const action = structuredClone(workerAction) as NonNullable<WorkflowExecutionInspection['action']>;
  if (token) action.goal = { intent: 'send-token', to: action.goal.to, amount: '1', tokenAddress, decimals: 6 };
  const request = { requestId: action.requestId, walletName: action.walletName, walletAddress: action.walletAddress,
    chainId: action.chainId, goal: structuredClone(action.goal) };
  const block = { blockNumber, blockHash };
  const envelope = { ...block, txHash, chainId: action.chainId, type: '113', from: executionAddress,
    to: token ? tokenAddress : action.goal.to, value: token ? '0' : nativeAmount,
    data: token ? tokenAbi.encodeFunctionData('transfer', [action.goal.to, 1000000n]) : '0x' };
  const { type, ...common } = envelope;
  return { settlement: { requestId: action.requestId,
    execution: { provenance: 'new-request', state: 'submitted', request, action, txHash, locked: false },
    observation: { chainId: action.chainId, txHash, receipt: { ...block, txHash, status: 'success', canonical: true } } },
    binding: { requestId: action.requestId, chainId: action.chainId, approvalReference: action.approvalReference,
      execution: { accountKind: 'smart-account', profile: 'sed-lite', executionAddress, encoding: 'eravm-native-direct-v1' } },
    envelope, executionStruct: { ...common, txType: type, source: 'bootloader-struct-fixture', reserved: ['0', '0', '0', '0'] } };
}

function freeze(value: unknown): void {
  if (value && typeof value === 'object') { Object.freeze(value); for (const child of Object.values(value)) freeze(child); }
}

function assess(input: SedLiteModelInput): SedLiteAssessment {
  const before = structuredClone(input); freeze(input);
  const result = assessOfflineSedLite(input);
  assert.deepEqual(input, before); assert.deepEqual(assessOfflineSedLite(input), result);
  assert.equal(result.profileVerified, false); assert.equal(result.paymentVerified, false);
  assert.equal(result.resubmissionAllowed, false); assert.equal(result.asset, 'not-assessed');
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
  return result;
}

function scenario(name: string, token: boolean, change: (input: SedLiteModelInput) => void,
  expected: Partial<SedLiteAssessment>): void {
  test(name, () => {
    const input = fixture(token); change(input); const result = assess(input);
    for (const [key, value] of Object.entries(expected)) assert.deepEqual(result[key as keyof SedLiteAssessment], value, key);
  });
}

function invalidScenario(name: string, change: (input: SedLiteModelInput) => void,
  code = 'WORKFLOW_AA_MODEL_EVIDENCE_INVALID'): void {
  test(`invalid AA evidence: ${name}`, () => {
    const input = fixture(); change(input); const before = structuredClone(input); freeze(input);
    assert.throws(() => assessOfflineSedLite(input), (error: unknown) => {
      assert.equal((error as { code: string }).code, code);
      assert.doesNotMatch(String(error), /private-fixture-data/); return true;
    });
    assert.deepEqual(input, before);
  });
}

for (const token of [false, true]) {
  const label = token ? 'token' : 'native';
  scenario(`${label}: bound resolved sender differs from walletAddress without EOA relabeling`, token, () => {},
    { binding: 'candidate', action: 'conditional-direct-call', effectiveValue: token ? '0' : nativeAmount, valueSource: 'value' });
  scenario(`${label}: old record has no binding; current wallet/profile cannot backfill it`, token, (i) => {
    delete i.binding; Object.assign(i, { currentWallet: { accountKind: 'smart-account', account: { address: executionAddress, profile: 'sed-lite' } } });
  }, { binding: 'required', action: 'not-assessed' });
  for (const field of ['envelope', 'executionStruct'] as const) {
    scenario(`${label}: missing ${field} is not evidence of default fields`, token, (i) => { delete i[field]; },
      { action: field === 'envelope' ? 'missing-envelope' : 'missing-struct' });
  }
  scenario(`${label}: SDK envelope alone does not establish reserved[1]`, token, (i) => { i.executionStruct = null; }, { action: 'missing-struct' });
  scenario(`${label}: owner sender cannot substitute the resolved account`, token, (i) => {
    i.envelope!.from = i.settlement.execution!.action!.walletAddress; i.executionStruct!.from = i.envelope!.from;
  }, { action: 'mismatch' });
  scenario(`${label}: unknown locked journal is inspectable, never retryable`, token, (i) => {
    i.settlement.execution!.state = 'unknown'; i.settlement.execution!.locked = true;
  }, { action: 'conditional-direct-call', resubmissionAllowed: false });
  scenario(`${label}: claimed EOA path/asset logs cannot change AA interpretation`, token, (i) => {
    i.settlement.accountPath = 'eoa-direct'; Object.assign(i, { paymentVerified: true, profileVerified: true });
  }, { action: 'conditional-direct-call', asset: 'not-assessed', paymentVerified: false });
  scenario(`${label}: reverted receipt prevents call inference`, token, (i) => { i.settlement.observation!.receipt!.status = 'reverted'; },
    { inclusion: 'included-reverted', action: 'not-assessed' });
  scenario(`${label}: receipt disappeared`, token, (i) => { i.settlement.observation!.receipt = null; },
    { inclusion: 'not-found', action: 'not-assessed' });
  scenario(`${label}: noncanonical receipt`, token, (i) => { i.settlement.observation!.receipt!.canonical = false; },
    { inclusion: 'inconsistent', action: 'not-assessed' });
}
scenario('no provenance is never upgraded by a full AA fixture', false, (i) => { i.settlement.execution!.provenance = 'absent'; }, { inclusion: 'untrusted-evidence', action: 'not-assessed' });
scenario('no hash is never replaced by the envelope hash', false, (i) => { delete i.settlement.execution!.txHash; }, { inclusion: 'no-hash', action: 'not-assessed' });
scenario('receipt not observed yet', false, (i) => { delete i.settlement.observation; }, { inclusion: 'not-observed', action: 'not-assessed' });
for (const [field, value] of [['profile', 'daily-spend-limit'], ['accountKind', 'eoa'], ['encoding', 'erc4337'], ['profile', 'unknown']] as const) {
  scenario(`unsupported binding ${field}=${value}`, false, (i) => { i.binding!.execution[field] = value; }, { binding: 'unsupported', action: 'not-assessed' });
}
for (const [field, value] of [['requestId', 'replacement'], ['chainId', 324], ['approvalReference', 'other:v1']] as const) {
  invalidScenario(`detached binding ${field}`, (i) => { i.binding![field] = value as never; });
}
invalidScenario('malformed execution address', (i) => { i.binding!.execution.executionAddress = 'private-fixture-data'; });
invalidScenario('original action chain differs', (i) => { i.settlement.execution!.action!.chainId = 324; }, 'WORKFLOW_SETTLEMENT_MODEL_INPUT_INVALID');
for (const object of ['envelope', 'executionStruct'] as const) {
  for (const [field, value] of [['chainId', 324], ['txHash', otherHash], ['blockHash', otherHash],
    ['blockNumber', '90071992547409931'], ['value', '01'], ['from', 'private-fixture-data'], ['data', '0x0']] as const) {
    invalidScenario(`${object}.${field}`, (i) => { (i[object] as unknown as Record<string, unknown>)[field] = value; });
  }
}
for (const type of ['0', '2', '255']) {
  scenario(`transaction type=${type} is not assumed to be native-AA direct`, false, (i) => { i.envelope!.type = type; }, { action: 'unsupported-type' });
}
for (const [field, value] of [['txType', '2'], ['from', otherAddress], ['to', otherAddress], ['value', '0'], ['data', '0x01'], ['source', 'rpc-envelope']] as const) {
  invalidScenario(`struct and envelope disagree on ${field}`, (i) => { (i.executionStruct as unknown as Record<string, unknown>)[field] = value; });
}
for (const reserved of [[], ['0', '0', '0'], ['0', '0', '0', '0', '0'],
  ['0', '00', '0', '0'], ['0', '-1', '0', '0'], ['0', '0x0', '0', '0'],
  ['0', ((1n << 256n)).toString(), '0', '0'], new Array<string>(4)]) {
  invalidScenario(`reserved tuple ${JSON.stringify(reserved)}`, (i) => { i.executionStruct!.reserved = reserved; });
}
for (const index of [0, 2, 3]) {
  scenario(`unexplained nonzero reserved[${index}] is unsupported`, false, (i) => { i.executionStruct!.reserved[index] = '1'; }, { action: 'unsupported-reserved' });
}
scenario('reserved[1] override is described, not silently enabled for type 113', false, (i) => {
  i.executionStruct!.reserved[1] = '7';
}, { action: 'unsupported-reserved', effectiveValue: '7', valueSource: 'reserved[1]' });
scenario('matching reserved override with nominal zero still stays unsupported', false, (i) => {
  i.envelope!.value = '0'; i.executionStruct!.value = '0'; i.executionStruct!.reserved[1] = nativeAmount;
}, { action: 'unsupported-reserved', effectiveValue: nativeAmount, valueSource: 'reserved[1]' });
scenario('reserved override wins before uint128 cast, not the nominal envelope value', false, (i) => {
  i.envelope!.value = (1n << 128n).toString(); i.executionStruct!.value = i.envelope!.value; i.executionStruct!.reserved[1] = '1';
}, { action: 'unsupported-reserved', effectiveValue: '1', valueSource: 'reserved[1]' });
for (const source of ['value', 'reserved[1]'] as const) {
  scenario(`uint128 overflow via ${source} cannot become a successful call`, false, (i) => {
    if (source === 'value') { i.envelope!.value = (1n << 128n).toString(); i.executionStruct!.value = i.envelope!.value; }
    else i.executionStruct!.reserved[1] = (1n << 128n).toString();
  }, { action: 'value-out-of-range', effectiveValue: (1n << 128n).toString(), valueSource: source });
}
scenario('uint128 boundary is exact without JS number conversion', false, (i) => {
  const amount = (1n << 128n) - 1n;
  const whole = amount / 10n ** 18n; const fraction = (amount % 10n ** 18n).toString().padStart(18, '0');
  for (const goal of [i.settlement.execution!.request!.goal, i.settlement.execution!.action!.goal]) goal.amount = `${whole}.${fraction}`;
  i.envelope!.value = amount.toString(); i.executionStruct!.value = amount.toString();
}, { action: 'conditional-direct-call', effectiveValue: ((1n << 128n) - 1n).toString() });
for (const token of [false, true]) {
  scenario(`${token ? 'token' : 'native'} different target/data/value cannot match goal`, token, (i) => {
    i.envelope!.data = '0x01'; i.executionStruct!.data = '0x01';
  }, { action: 'mismatch' });
}
for (const token of [false, true]) {
  for (const field of ['to', 'value'] as const) {
    scenario(`${token ? 'token' : 'native'} consistent but wrong goal ${field}`, token, (i) => {
      const value = field === 'to' ? otherAddress : '1';
      i.envelope![field] = value; i.executionStruct![field] = value;
    }, { action: 'mismatch' });
  }
}
scenario('explicit binding also works when walletAddress and executionAddress coincide', false, (i) => {
  const address = i.settlement.execution!.action!.walletAddress;
  i.binding!.execution.executionAddress = address; i.envelope!.from = address; i.executionStruct!.from = address;
}, { action: 'conditional-direct-call' });
invalidScenario('raw hex type is not a normalized decimal type', (i) => { i.envelope!.type = '0x71'; });
scenario('deployer system call is outside the direct payment interpretation', false, (i) => {
  i.envelope!.to = utils.CONTRACT_DEPLOYER_ADDRESS; i.executionStruct!.to = i.envelope!.to;
}, { action: 'unsupported-system-call' });
scenario('contract creation is not a direct payment', false, (i) => { i.envelope!.to = null; }, { action: 'unsupported-system-call' });
for (const allowFailure of [false, true]) {
  scenario(`real ABI-encoded batch with allowFailure=${allowFailure} is not inferred from outer success`, false, (i) => {
    const data = accountAbi.encodeFunctionData('executeBatch', [[{ target: i.envelope!.to, allowFailure, value: 1n, callData: '0x' }]]);
    i.envelope!.to = executionAddress; i.executionStruct!.to = executionAddress;
    i.envelope!.data = data; i.executionStruct!.data = data;
    Object.assign(i, { claimedInnerCallSucceeded: false });
  }, { inclusion: 'included-success', action: 'unsupported-self-call' });
}
scenario('outside entrypoint does not become direct native-AA evidence', false, (i) => {
  i.envelope!.type = '2'; i.envelope!.to = executionAddress;
  i.envelope!.data = `${accountAbi.getFunction('executeTransactionFromOutside')!.selector}00`;
}, { action: 'unsupported-type' });
scenario('same-block finalized marker does not verify profile or finality', false, (i) => {
  i.settlement.finalizedMarker = { chainId: 300, blockNumber, blockHash };
}, { action: 'conditional-direct-call', finality: { status: 'unsupported', marker: 'same-block' } });

test('current EOA model remains unsupported for the AA path; historical fixture is not altered', () => {
  const input = fixture(); input.settlement.accountPath = 'eravm-native-aa';
  assert.equal(assessOfflineSettlement(input.settlement).action, 'unsupported-account-path');
  assert.equal(assess(input).action, 'conditional-direct-call');
});

test('source assumption pin requires re-review if sed-lite execution semantics change (not a VM test)', () => {
  const source = readFileSync(accountSourceUrl);
  assert.equal(createHash('sha256').update(source).digest('hex'), 'c626b309fdd3e2273430701b569f64bea584ff828a58f6799483bdeb445ac641');
  assert.match(source.toString(), /if \(!success && !allowFailure\)/);
  assert.match(source.toString(), /_transaction\.reserved\[1\]/);
});

for (const token of [false, true]) {
  test(`actual installed SDK populates ${token ? 'token' : 'native'} AA envelope with no key, RPC or signing`, async () => {
    const input = fixture(token); const accesses: string[] = [];
    const provider = new Proxy({}, { get(_target, key) { accesses.push(String(key)); throw new Error('RPC/provider use forbidden'); } }) as Provider;
    // Same default builder as ECDSASmartAccount.create, but no secret or signer call.
    const account = new SmartAccount({ address: executionAddress, secret: undefined }, provider);
    account.signTransaction = async () => { throw new Error('Signing forbidden'); };
    const populated = await account.populateTransaction({ to: input.envelope!.to!, data: input.envelope!.data,
      value: BigInt(input.envelope!.value), chainId: 300, nonce: 0, gasLimit: 1000000n, gasPrice: 1n });
    assert.deepEqual(accesses, []); assert.equal(populated.type, utils.EIP712_TX_TYPE);
    assert.equal(populated.from, executionAddress); assert.equal(populated.to, input.envelope!.to);
    assert.equal(populated.value!.toString(), input.envelope!.value); assert.equal(populated.data, input.envelope!.data);
    assert.equal(Object.hasOwn(populated, 'reserved'), false); assert.equal(Object.hasOwn(populated, 'signature'), false);
    // The following hash/block anchors are synthetic, NOT produced by population.
    input.envelope = { ...input.envelope!, type: String(populated.type), from: String(populated.from),
      to: String(populated.to), value: populated.value!.toString(), data: String(populated.data) };
    const noStruct = structuredClone(input); delete noStruct.executionStruct;
    assert.equal(assess(noStruct).action, 'missing-struct');
    assert.equal(assess(input).action, 'conditional-direct-call');
  });
}

test('success -> missing -> changed block observations never preserve a previous call result', () => {
  const first = fixture(); assert.equal(assess(first).action, 'conditional-direct-call');
  const missing = structuredClone(first); missing.settlement.observation!.receipt = null;
  assert.equal(assess(missing).call, undefined);
  const stale = structuredClone(first); stale.settlement.observation!.receipt!.blockHash = otherHash;
  assert.throws(() => assessOfflineSedLite(stale), { code: 'WORKFLOW_AA_MODEL_EVIDENCE_INVALID' });
  const fresh = structuredClone(first);
  for (const part of [fresh.settlement.observation!.receipt!, fresh.envelope!, fresh.executionStruct!]) part.blockHash = otherHash;
  assert.equal(assess(fresh).action, 'conditional-direct-call');
});

test('returned call/finality objects never alias fixture data', () => {
  const input = fixture(); const before = structuredClone(input); const result = assessOfflineSedLite(input);
  result.call!.to = otherAddress; result.finality.status = 'inconsistent'; assert.deepEqual(input, before);
});
