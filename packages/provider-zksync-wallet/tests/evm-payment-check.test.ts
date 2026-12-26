import assert from 'node:assert/strict';
import test from 'node:test';
import { AgentError, createLocalWorkflowExecutionStore } from '@zk-agent/agent-core';
import { createEvmPaymentWorkflow, createEvmPaymentTransport } from '../src/index.js';
import { workflowFixture } from './fixtures/evm-payment-workflow.js';
import { policyFor, mockTokenCode } from './fixtures/evm-payment-policy.js';
import { withEvaluationStorage, withoutEvaluationNetwork } from '../../agent-tools/evals/workflow-fixture.mjs';
import { snapshotFiles, assertFilesUnchanged } from '../../agent-tools/tests/fixtures/workflow-reconciliation.mjs';

const isolated = (run: () => Promise<void>) => withoutEvaluationNetwork(() => withEvaluationStorage(run));
function fixture(token = false) {
  const store = createLocalWorkflowExecutionStore(), f = workflowFixture(store, token);
  const { broadcast: _broadcast, ...input } = f.run;
  const readTransport = { ...f.submission.transport };
  const getCode = readTransport.getCode;
  readTransport.getCode = async (address, tag) => {
    if (token && f.start.goal.intent === 'send-token' && address.toLowerCase() === f.start.goal.tokenAddress.toLowerCase()) {
      f.events.push('token-code'); assert.equal(tag, 'pending'); return mockTokenCode;
    }
    return getCode(address, tag);
  };
  const policy = policyFor(f.start);
  return { ...f, store, input, policy, readTransport };
}
for (const token of [false, true]) test(`explicit ${token ? 'ERC20' : 'native'} read check preserves every journal byte and does not authorize or sign`, async () => isolated(async () => {
  const f = fixture(token);
  const service = createEvmPaymentWorkflow({ executionStore: f.store, paymentPolicy: f.policy, readTransport: f.readTransport });
  const preview = await service.start(f.start); const before = snapshotFiles();
  const result = await service.check(f.input);
  assert.equal(result.mode, 'check'); assert.equal(result.readOnly, true); assert.equal(result.readiness, 'pending-checks-passed');
  assert.equal(result.unsignedTransactionHash, preview.unsignedTransactionHash); assert.deepEqual(result.paymentPolicy, preview.paymentPolicy);
  assert.equal(result.pendingNonce, f.input.nonce); assert.equal(result.signerChecked, false); assert.equal(result.tokenBalance, 'not-assessed');
  assert.equal(result.runtimeCodePin, token ? 'matched-pending-code' : 'not-configured');
  assert.equal(result.executionSimulation, 'not-performed'); assert.equal(result.consistency, 'non-atomic-pending-reads');
  assert.equal(result.requiredNativeBalanceWei, (BigInt(preview.transaction.value) + BigInt(f.input.gasLimit) * BigInt(f.input.maxFeePerGas)).toString());
  assert.equal(result.paymentVerified, false); assert.equal(result.authorizationVerified, false); assert.equal(result.assetIdentityVerified, false);
  assert.equal(result.finality, 'not-assessed'); assert.equal(result.resubmissionAllowed, false);
  assert.deepEqual(f.events, ['chain', 'code', 'nonce', 'balance', ...(token ? ['token-code'] : []), 'chain']);
  assertFilesUnchanged(before); assert.equal((await f.store.inspect(f.input.requestId))?.state, 'reserved');
}));
const faults = [
  ['initial-chain', 'EVM_PAYMENT_CHECK_CHAIN_MISMATCH'], ['closing-chain', 'EVM_PAYMENT_CHECK_CHAIN_MISMATCH'],
  ['sender-code', 'EVM_PAYMENT_CHECK_NOT_EOA'], ['nonce', 'EVM_PAYMENT_CHECK_NONCE_MISMATCH'],
  ['invalid-nonce', 'EVM_PAYMENT_CHECK_NONCE_MISMATCH'], ['low-balance', 'EVM_PAYMENT_CHECK_BALANCE_INSUFFICIENT'],
  ['invalid-balance', 'EVM_PAYMENT_CHECK_QUERY_FAILED'], ['negative-balance', 'EVM_PAYMENT_CHECK_QUERY_FAILED'],
  ['overflow-balance', 'EVM_PAYMENT_CHECK_QUERY_FAILED'], ['token-code', 'EVM_PAYMENT_CHECK_RUNTIME_MISMATCH'],
  ['token-empty', 'EVM_PAYMENT_CHECK_RUNTIME_MISMATCH'], ['transport-throws', 'EVM_PAYMENT_CHECK_QUERY_FAILED'],
  ['forged-error', 'EVM_PAYMENT_CHECK_RUNTIME_MISMATCH']
] as const;
for (const [fault, code] of faults) test(`read check ${fault} refuses with a safe diagnostic and leaves request usable`, async () => isolated(async () => {
  const f = fixture(fault.startsWith('token') || fault === 'forged-error');
  if (fault.includes('chain')) {
    let calls = 0;
    f.readTransport.getNetwork = async () => ({ chainId: ++calls === (fault === 'initial-chain' ? 1 : 2) ? 312n : BigInt(f.start.chainId) });
  }
  if (fault === 'sender-code') f.readTransport.getCode = async () => '0x6000';
  if (fault === 'nonce') f.readTransport.getTransactionCount = async () => f.input.nonce + 1;
  if (fault === 'invalid-nonce') f.readTransport.getTransactionCount = async () => NaN;
  if (fault === 'low-balance') f.readTransport.getBalance = async () => 0n;
  if (fault === 'invalid-balance') f.readTransport.getBalance = async () => '1000000000' as never;
  if (fault === 'negative-balance') f.readTransport.getBalance = async () => -1n;
  if (fault === 'overflow-balance') f.readTransport.getBalance = async () => 1n << 256n;
  if (fault === 'token-code' || fault === 'token-empty') {
    const getCode = f.readTransport.getCode;
    f.readTransport.getCode = (address, tag) => f.start.goal.intent === 'send-token' && address.toLowerCase() === f.start.goal.tokenAddress.toLowerCase()
      ? Promise.resolve(fault === 'token-empty' ? '0x' : '0x6001') : getCode(address, tag);
  }
  if (fault === 'transport-throws') f.readTransport.getNetwork = async () => { throw new Error('SYNTHETIC_SECRET_DO_NOT_LEAK'); };
  if (fault === 'forged-error') f.readTransport.getNetwork = async () => { throw new AgentError(code, 'SYNTHETIC_SECRET_DO_NOT_LEAK'); };
  const service = createEvmPaymentWorkflow({ executionStore: f.store, paymentPolicy: f.policy, readTransport: f.readTransport });
  await service.start(f.start); const before = snapshotFiles();
  await assert.rejects(service.check(f.input), error => {
    assert.equal((error as AgentError).code, code); assert.doesNotMatch((error as Error).message, /SYNTHETIC_SECRET/); return true;
  });
  assertFilesUnchanged(before); assert.equal((await f.store.inspect(f.input.requestId))?.state, 'reserved');
  assert.ok(!f.events.some(event => ['authorize', 'address', 'sign', 'broadcast'].includes(event)));
}));
test('native affordability accepts the exact value-plus-gas bound', async () => isolated(async () => {
  const f = fixture(), value = 10n ** 15n; // fixture native amount is 0.001 ETH
  const service = createEvmPaymentWorkflow({ executionStore: f.store, readTransport: {
    ...f.readTransport, getBalance: async () => value + BigInt(f.input.gasLimit) * BigInt(f.input.maxFeePerGas)
  } });
  const preview = await service.start(f.start);
  assert.equal(preview.transaction.value, value.toString());
  const result = await service.check(f.input); assert.equal(result.pendingNativeBalanceWei, result.requiredNativeBalanceWei);
}));
test('token check without a host pin does not imply code, balance or asset verification', async () => isolated(async () => {
  const f = fixture(true), service = createEvmPaymentWorkflow({ executionStore: f.store, readTransport: f.readTransport });
  await service.start(f.start); const result = await service.check(f.input);
  assert.equal(result.runtimeCodePin, 'not-configured'); assert.equal(result.tokenBalance, 'not-assessed');
  assert.equal(result.assetIdentityVerified, false); assert.equal(f.events.includes('token-code'), false);
}));
test('submission dependencies alone never grant read-check access', async () => isolated(async () => {
  const f = fixture(), service = createEvmPaymentWorkflow({ executionStore: f.store, submission: f.submission });
  await service.start(f.start); const before = snapshotFiles();
  await assert.rejects(service.check(f.input), { code: 'EVM_PAYMENT_READ_TRANSPORT_REQUIRED' });
  assertFilesUnchanged(before); assert.equal(f.events.length, 0);
  assert.throws(() => createEvmPaymentWorkflow({ executionStore: f.store, readTransport: {} as never }), { code: 'EVM_PAYMENT_READ_TRANSPORT_REQUIRED' });
}));
for (const fault of ['policy', 'fees']) test(`${fault} mismatch refuses read check before RPC`, async () => isolated(async () => {
  const f = fixture(); await createEvmPaymentWorkflow({ executionStore: f.store }).start(f.start);
  if (fault === 'policy') f.policy.amount = '2'; else f.input.gasLimit = '999999999';
  const service = createEvmPaymentWorkflow({ executionStore: f.store, paymentPolicy: f.policy, readTransport: f.readTransport });
  const before = snapshotFiles(); await assert.rejects(service.check(f.input), { code: 'WORKFLOW_PAYMENT_POLICY_MISMATCH' });
  assert.equal(f.events.length, 0); assertFilesUnchanged(before);
}));
test('check input cannot inject broadcast, RPC, authority or change original request pins', async () => isolated(async () => {
  const f = fixture(), service = createEvmPaymentWorkflow({ executionStore: f.store, readTransport: f.readTransport }); await service.start(f.start);
  const before = snapshotFiles();
  for (const field of ['broadcast', 'rpcUrl', 'approved', 'from', 'goal', 'paymentPolicy', 'readTransport', 'txHash']) {
    await assert.rejects(service.check({ ...f.input, [field]: true }), { code: 'EVM_PAYMENT_WORKFLOW_INPUT_INVALID' });
  }
  assert.equal(f.events.length, 0); assertFilesUnchanged(before);
}));
test('check captures input, policy and transport methods before delayed inspection', async () => isolated(async () => {
  const f = fixture(true), getNetwork = f.readTransport.getNetwork;
  f.readTransport.getNetwork = async () => {
    f.input.nonce++; f.policy.amount = '2'; f.readTransport.getBalance = async () => { throw new Error('mutated'); };
    return getNetwork();
  };
  const service = createEvmPaymentWorkflow({ executionStore: f.store, paymentPolicy: f.policy, readTransport: f.readTransport });
  await service.start(f.start); const before = snapshotFiles(); const expected = f.input.nonce;
  assert.equal((await service.check(f.input)).pendingNonce, expected); assertFilesUnchanged(before);
}));
for (const fault of ['submitted', 'unknown']) test(`${fault} payment goes to recovery, never a new pending check`, async () => isolated(async () => {
  const f = fixture();
  if (fault === 'unknown') f.submission.authorize = async () => false;
  const service = createEvmPaymentWorkflow({ executionStore: f.store, submission: f.submission, readTransport: f.readTransport });
  await service.start(f.start);
  if (fault === 'submitted') await service.run(f.run); else await assert.rejects(service.run(f.run), { code: 'WORKFLOW_EXECUTION_UNCERTAIN' });
  const before = snapshotFiles(), events = [...f.events];
  await assert.rejects(service.check(f.input), { code: 'WORKFLOW_EXECUTION_UNCERTAIN' }); assertFilesUnchanged(before); assert.deepEqual(f.events, events);
}));
test('a successful check never suppresses fresh submission checks', async () => isolated(async () => {
  const f = fixture(); const service = createEvmPaymentWorkflow({ executionStore: f.store, readTransport: f.readTransport });
  await service.start(f.start); await service.check(f.input); f.events.length = 0;
  f.submission.transport.getTransactionCount = async () => f.input.nonce + 1;
  await assert.rejects(createEvmPaymentWorkflow({ executionStore: f.store, submission: f.submission }).run(f.run), { code: 'WORKFLOW_EXECUTION_UNCERTAIN' });
  assert.ok(f.events.includes('authorize')); assert.ok(!f.events.includes('sign')); assert.ok(!f.events.includes('broadcast'));
}));
test('a concurrent submission during check is detected without clearing its state', async () => isolated(async () => {
  const f = fixture(); const sender = createEvmPaymentWorkflow({ executionStore: f.store, submission: f.submission });
  await sender.start(f.start); const getBalance = f.readTransport.getBalance;
  f.readTransport.getBalance = async (address, tag) => { await sender.run(f.run); return getBalance(address, tag); };
  await assert.rejects(createEvmPaymentWorkflow({ executionStore: f.store, readTransport: f.readTransport }).check(f.input), { code: 'WORKFLOW_EXECUTION_UNCERTAIN' });
  assert.equal((await f.store.inspect(f.input.requestId))?.state, 'submitted'); assert.equal(f.events.filter(event => event === 'broadcast').length, 1);
}));
test('legacy v2 requests cannot be upgraded by read checks', async () => isolated(async () => {
  const f = fixture(); await f.store.createRequest({ requestId: f.input.requestId, walletName: f.start.walletName,
    walletAddress: f.start.from, chainId: f.start.chainId, goal: f.start.goal });
  const before = snapshotFiles();
  await assert.rejects(createEvmPaymentWorkflow({ executionStore: f.store, readTransport: f.readTransport }).check(f.input), { code: 'EVM_PAYMENT_WORKFLOW_V3_REQUIRED' });
  assertFilesUnchanged(before); assert.equal(f.events.length, 0);
}));

for (const token of [false, true]) test(`public transport ${token ? 'ERC20' : 'native'} check emits only explicit read RPC methods`, async () => isolated(async () => {
  const f = fixture(token), calls: { method: string; params: unknown[] }[] = [];
  const transport = createEvmPaymentTransport({ rpcUrl: 'https://rpc.invalid', fetch: async (_url, init) => {
    const request = JSON.parse(String(init?.body)) as { jsonrpc: string; id: number; method: string; params: unknown[] };
    calls.push({ method: request.method, params: request.params });
    const permitted = ['eth_chainId', 'eth_getCode', 'eth_getTransactionCount', 'eth_getBalance'];
    assert.ok(permitted.includes(request.method));
    let result: string;
    if (request.method === 'eth_chainId') result = `0x${f.start.chainId.toString(16)}`;
    else {
      assert.equal(request.params[1], 'pending');
      if (request.method === 'eth_getCode') result = token && f.start.goal.intent === 'send-token' &&
        String(request.params[0]).toLowerCase() === f.start.goal.tokenAddress.toLowerCase() ? mockTokenCode : '0x';
      else if (request.method === 'eth_getTransactionCount') result = `0x${f.input.nonce.toString(16)}`;
      else result = `0x${(10n ** 25n).toString(16)}`;
    }
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: request.id, result }));
  } });
  const service = createEvmPaymentWorkflow({ executionStore: f.store, paymentPolicy: f.policy, readTransport: transport });
  await service.start(f.start); const before = snapshotFiles();
  assert.equal((await service.check(f.input)).readiness, 'pending-checks-passed'); assertFilesUnchanged(before);
  assert.deepEqual(calls.map(call => call.method), ['eth_chainId', 'eth_getCode', 'eth_getTransactionCount', 'eth_getBalance',
    ...(token ? ['eth_getCode'] : []), 'eth_chainId']);
}));
