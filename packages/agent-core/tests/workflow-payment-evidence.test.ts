import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import test, { mock } from 'node:test';

import { createLocalWorkflowExecutionStore, prepareLocalUnsignedWorkflowEvaluation,
  type WorkflowExecutionInspection, type WorkflowExecutionRequest, type WorkflowExecutionStore } from '../src/workflow-execution.js';
import type { LocalWorkflowPaymentAction } from '../src/workflow-execution-store.js';
import { inspectOfflineWorkflowPaymentEvidence, type OfflineWorkflowPaymentEvidence,
  type OfflineWorkflowPaymentEvidenceInput } from '../src/workflow-payment-evidence.js';
import { writeEncryptedStorageRecordDurably } from '../src/storage.js';
import { assessOfflineSettlement, type SettlementModelInput } from './fixtures/workflow-settlement-model.js';

const from = `0x${'11'.repeat(20)}`;
const to = `0x${'22'.repeat(20)}`;
const other = `0x${'ab'.repeat(20)}`;
const tokenAddress = `0x${'ef'.repeat(20)}`;
const txHash = `0x${'ab'.repeat(32)}`;
const blockHash = `0x${'cd'.repeat(32)}`;
const otherHash = `0x${'ef'.repeat(32)}`;
const blockNumber = '90071992547409930';
const chainId = 8022833;
const requestId = 'offline-evidence';
const topic = (address: string) => `0x${address.slice(2).padStart(64, '0')}`;
const word = (value: bigint) => value.toString(16).padStart(64, '0');
const transferData = (recipient: string, value: bigint) => `0xa9059cbb${topic(recipient).slice(2)}${word(value)}`;

type Fixture = { input: OfflineWorkflowPaymentEvidenceInput; execution: WorkflowExecutionInspection | null };
function fixture(token = false): Fixture {
  const goal: LocalWorkflowPaymentAction['goal'] = token
    ? { intent: 'send-token', to, tokenAddress, decimals: 6, amount: '1', paymaster: { mode: 'none' } }
    : { intent: 'send-native', to, amount: '0.001', paymaster: { mode: 'none' } };
  const request: WorkflowExecutionRequest = { requestId, walletName: 'offline-fixture', walletAddress: from, chainId, goal };
  const action: LocalWorkflowPaymentAction = { ...structuredClone(request), phase: 'goal', approvalReference: 'fixture:not-authorization',
    execution: { accountKind: 'eoa', profile: null, executionAddress: from, encoding: 'evm-eip1559-direct-v1' } };
  const block = { blockNumber, blockHash };
  return { execution: { schemaVersion: 2, provenance: 'new-request', state: 'submitted', request,
    action, txHash, locked: false }, input: { requestId, evidence: {
    observation: { chainId, txHash, receipt: { ...block, txHash, status: 'success', canonical: true } },
    transactionObservation: { chainId, txHash, transaction: { ...block, txHash, from,
      to: token ? tokenAddress : to, value: token ? '0' : '1000000000000000', type: '2',
      input: token ? transferData(to, 1000000n) : '0x' } },
    ...(token ? { logs: { chainId, txHash, ...block, complete: true, entries: [{ ...block, txHash,
      logIndex: '0', address: tokenAddress, topics: [
        '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef', topic(from), topic(to)
      ], data: `0x${word(1000000n)}`, removed: false }] } } : {})
  } } };
}

function freeze(value: unknown): void {
  if (value && typeof value === 'object') { Object.freeze(value); for (const child of Object.values(value)) freeze(child); }
}
function storeFor(f: Fixture): WorkflowExecutionStore {
  return { requestSchemaVersion: 2, inspect: async (id) => { assert.equal(id, requestId); return f.execution; },
    createRequest: async () => { assert.fail('must not allocate an identity'); },
    assertRequest: async () => { assert.fail('must not prepare a write'); },
    execute: async () => { assert.fail('must not submit'); } };
}
function boundaries(result: OfflineWorkflowPaymentEvidence): void {
  assert.equal(result.scope, 'offline-only');
  assert.equal(result.source, 'caller-supplied-offline');
  assert.equal(result.writable, false);
  assert.equal(result.authorizationVerified, false);
  assert.equal(result.assetIdentityVerified, false);
  assert.deepEqual(result.confirmation, { status: 'not-assessed', reason: 'network-policy-not-selected' });
  for (const item of [result, result.recovery]) {
    assert.equal(item.paymentVerified, false); assert.equal(item.resubmissionAllowed, false);
    assert.equal(item.finality, 'not-assessed');
  }
  assert.equal(JSON.parse(JSON.stringify(result)).asset, result.asset);
}
async function safelyAssess(f: Fixture): Promise<OfflineWorkflowPaymentEvidence> {
  const before = structuredClone(f); freeze(f);
  const result = await inspectOfflineWorkflowPaymentEvidence(f.input, { executionStore: storeFor(f) });
  assert.deepEqual(f, before); boundaries(result); return result;
}
function reference(f: Fixture): ReturnType<typeof assessOfflineSettlement> {
  const tx = f.input.evidence?.transactionObservation?.transaction;
  const model: SettlementModelInput = { requestId, execution: f.execution, accountPath: 'eoa-direct',
    observation: f.input.evidence?.observation,
    transaction: tx ? { chainId, txHash: tx.txHash, from: tx.from, to: tx.to, value: tx.value,
      data: tx.input, blockNumber: tx.blockNumber!, blockHash: tx.blockHash! } : tx,
    logs: f.input.evidence?.logs };
  return assessOfflineSettlement(model);
}
function scenario(name: string, token: boolean, change: (f: Fixture) => void,
  expected: Partial<OfflineWorkflowPaymentEvidence>, compare = true): void {
  test(name, async () => {
    const f = fixture(token); change(f);
    const result = await safelyAssess(f);
    for (const [key, value] of Object.entries(expected)) assert.deepEqual(result[key as keyof typeof result], value, key);
    if (compare) {
      const model = reference(f);
      for (const key of ['inclusion', 'action', 'asset'] as const) assert.equal(result[key], model[key], `retained model: ${key}`);
    }
  });
}
function invalidScenario(name: string, token: boolean, change: (f: Fixture) => void): void {
  test(`rejects ${name}`, async () => {
    const f = fixture(token); change(f); const before = structuredClone(f); freeze(f);
    await assert.rejects(() => inspectOfflineWorkflowPaymentEvidence(f.input, { executionStore: storeFor(f) }), (error: unknown) => {
      assert.match((error as { code: string }).code, /^WORKFLOW_/);
      assert.doesNotMatch(String(error), /private-fixture-data/); return true;
    });
    assert.deepEqual(f, before);
  });
}

for (const token of [false, true]) {
  const label = token ? 'token' : 'native';
  scenario(`${label}: exact envelope/asset evidence is not verified payment`, token, () => {},
    { inclusion: 'included-success', action: 'matched-envelope', asset: token ? 'token-event-observed' : 'native-call-observed' });
  scenario(`${label}: absent execution cannot inherit supplied evidence`, token, (f) => { f.execution = null; }, { inclusion: 'no-evidence' });
  scenario(`${label}: absent provenance is not repaired`, token, (f) => { f.execution!.provenance = 'absent'; }, { inclusion: 'untrusted-evidence' });
  scenario(`${label}: no journal hash cannot inherit supplied evidence`, token, (f) => {
    delete f.execution!.txHash; f.execution!.state = 'unknown';
  }, { inclusion: 'no-hash' });
  scenario(`${label}: absent observations stay unassessed`, token, (f) => { delete f.input.evidence; }, { inclusion: 'not-observed' });
  scenario(`${label}: null receipt is not evidence of non-submission`, token, (f) => { f.input.evidence!.observation!.receipt = null; }, { inclusion: 'not-found' });
  scenario(`${label}: revert suppresses action/asset`, token, (f) => { f.input.evidence!.observation!.receipt!.status = 'reverted'; }, { inclusion: 'included-reverted', asset: 'not-assessed' });
  scenario(`${label}: noncanonical receipt suppresses action/asset`, token, (f) => { f.input.evidence!.observation!.receipt!.canonical = false; }, { inclusion: 'inconsistent', asset: 'not-assessed' });
  scenario(`${label}: unknown locked journal never permits resend`, token, (f) => { f.execution!.state = 'unknown'; f.execution!.locked = true; }, { action: 'matched-envelope' });
  scenario(`${label}: transaction absent`, token, (f) => { delete f.input.evidence!.transactionObservation; }, { action: 'missing-transaction' });
  scenario(`${label}: transaction not found`, token, (f) => { f.input.evidence!.transactionObservation!.transaction = null; }, { action: 'missing-transaction' });
  for (const [field, value] of [['from', other], ['to', other], ['to', null], ['value', '1'], ['input', '0x01']] as const) {
    scenario(`${label}: envelope ${field} mismatch ${value}`, token, (f) => {
      f.input.evidence!.transactionObservation!.transaction![field] = value as never;
    }, { action: 'mismatch', asset: 'not-assessed' });
  }
  for (const type of [null, '0', '113']) {
    scenario(`${label}: does not guess EIP1559 from type=${type}`, token, (f) => {
      f.input.evidence!.transactionObservation!.transaction!.type = type;
    }, { action: 'unsupported-transaction-type', asset: 'not-assessed' }, false);
  }
  scenario(`${label}: v1 binding cannot be upgraded by evidence`, token, (f) => { f.execution!.schemaVersion = 1; }, { action: 'unsupported-execution-binding' }, false);
  scenario(`${label}: missing binding cannot be guessed`, token, (f) => { delete f.execution!.action!.execution; }, { action: 'unsupported-execution-binding' }, false);
  scenario(`${label}: AA binding is not EOA execution`, token, (f) => {
    f.execution!.action!.execution = { accountKind: 'smart-account', profile: 'sed-lite', executionAddress: from, encoding: 'eravm-native-direct-v1' };
  }, { action: 'unsupported-execution-binding' }, false);
  scenario(`${label}: custom encoding stays uninterpreted`, token, (f) => { f.execution!.action!.execution!.encoding = 'custom-v1'; }, { action: 'unsupported-execution-binding' }, false);
  scenario(`${label}: execution address differs from wallet`, token, (f) => { f.execution!.action!.execution!.executionAddress = other; }, { action: 'unsupported-execution-binding' }, false);
  scenario(`${label}: explicit fee completion cannot enable sponsor support`, token, (f) => {
    delete f.execution!.request!.goal.paymaster; f.execution!.action!.goal.paymaster = { mode: 'sponsored' };
  }, { action: 'unsupported-execution-binding' }, false);
  scenario(`${label}: absent requested fees may be completed as native fee`, token, (f) => { delete f.execution!.request!.goal.paymaster; }, { action: 'matched-envelope' });
  scenario(`${label}: zero amount cannot imply commercial settlement`, token, (f) => {
    f.execution!.request!.goal.amount = '0'; f.execution!.action!.goal.amount = '0';
    const tx = f.input.evidence!.transactionObservation!.transaction!;
    if (token) tx.input = transferData(to, 0n); else tx.value = '0';
  }, { asset: 'zero-amount' });
  scenario(`${label}: self transfer cannot imply merchant receipt`, token, (f) => {
    f.execution!.request!.goal.to = from; f.execution!.action!.goal.to = from;
    const tx = f.input.evidence!.transactionObservation!.transaction!;
    if (token) tx.input = transferData(from, 1000000n); else tx.to = from;
  }, { asset: 'self-transfer' });
  for (const [field, value] of [['requestId', 'replacement'], ['walletName', 'other'], ['walletAddress', other], ['chainId', 324]] as const) {
    invalidScenario(`${label}: action ${field} differs from request`, token, (f) => { f.execution!.action![field] = value as never; });
  }
  invalidScenario(`${label}: original goal changed`, token, (f) => { f.execution!.action!.goal.amount = '2'; });
  invalidScenario(`${label}: explicitly requested fees changed`, token, (f) => { f.execution!.action!.goal.paymaster = { mode: 'sponsored' }; });
  for (const [field, value] of [['chainId', 324], ['txHash', otherHash]] as const) {
    invalidScenario(`${label}: receipt observation ${field}`, token, (f) => { f.input.evidence!.observation![field] = value as never; });
    invalidScenario(`${label}: transaction observation ${field}`, token, (f) => { f.input.evidence!.transactionObservation![field] = value as never; });
  }
}

for (const chain of [300, 312, 324, 1, 999999]) {
  scenario(`chain ${chain} is not promoted to candidate support`, false, (f) => {
    f.execution!.request!.chainId = chain; f.execution!.action!.chainId = chain;
    f.input.evidence!.observation!.chainId = chain; f.input.evidence!.transactionObservation!.chainId = chain;
  }, { action: 'unsupported-execution-binding' }, false);
}
for (const [field, value] of [['blockHash', otherHash], ['blockNumber', '90071992547409931'], ['blockNumber', null]] as const) {
  scenario(`receipt/envelope ${field} conflict ${value} suppresses semantic match`, false, (f) => {
    const tx = f.input.evidence!.transactionObservation!.transaction!;
    tx[field] = value; if (value === null) tx.blockHash = null;
  }, { inclusion: 'inconsistent', action: 'not-assessed' }, false);
}
for (const [field, value] of [['value', 1], ['value', '-1'], ['value', '01'], ['value', (1n << 256n).toString()],
  ['input', '0x0'], ['from', 'private-fixture-data'], ['blockNumber', '01']] as const) {
  invalidScenario(`malformed transaction ${field} ${value}`, false, (f) => {
    (f.input.evidence!.transactionObservation!.transaction! as unknown as Record<string, unknown>)[field] = value;
  });
}
for (const [field, value] of [['txHash', otherHash], ['status', 'finalized'], ['canonical', 'true'], ['blockNumber', '01']] as const) {
  invalidScenario(`malformed receipt ${field}`, false, (f) => {
    (f.input.evidence!.observation!.receipt! as unknown as Record<string, unknown>)[field] = value;
  });
}
for (const key of ['txHash', 'chainId', 'accountPath', 'paymentVerified', 'finalizedMarker', 'confirmationPolicy']) {
  invalidScenario(`top-level ${key} override`, false, (f) => { Object.assign(f.input, { [key]: 'private-fixture-data' }); });
  invalidScenario(`evidence ${key} override`, false, (f) => { Object.assign(f.input.evidence!, { [key]: 'private-fixture-data' }); });
}
invalidScenario('transaction without receipt observation', false, (f) => { delete f.input.evidence!.observation; });
invalidScenario('replacement lookup ID', false, (f) => { f.input.requestId = '../replacement'; });
invalidScenario('missing original request', false, (f) => { delete f.execution!.request; });
invalidScenario('missing original action', false, (f) => { delete f.execution!.action; });

scenario('token: missing complete log snapshot', true, (f) => { delete f.input.evidence!.logs; }, { asset: 'incomplete-token-logs' });
scenario('token: partial snapshot cannot prove even an exact event', true, (f) => { f.input.evidence!.logs!.complete = false; }, { asset: 'incomplete-token-logs' });
scenario('token: complete empty snapshot is event missing', true, (f) => { f.input.evidence!.logs!.entries = []; }, { asset: 'token-event-missing' });
scenario('token: duplicate fee/refund movements are ambiguous', true, (f) => {
  f.input.evidence!.logs!.entries.push({ ...structuredClone(f.input.evidence!.logs!.entries[0]!), logIndex: '1', data: `0x${word(1n)}` });
}, { asset: 'ambiguous-token-events' });
scenario('token: unrelated contract event does not replace expected event', true, (f) => {
  f.input.evidence!.logs!.entries.push({ ...structuredClone(f.input.evidence!.logs!.entries[0]!), logIndex: '1', address: other });
}, { asset: 'token-event-observed' });
for (const [field, value] of [['address', other], ['data', `0x${word(999999n)}`]] as const) {
  scenario(`token: wrong log ${field} is not matching asset evidence`, true, (f) => { f.input.evidence!.logs!.entries[0]![field] = value; }, { asset: 'token-event-missing' });
}
for (const index of [1, 2]) {
  scenario(`token: wrong indexed party ${index}`, true, (f) => { f.input.evidence!.logs!.entries[0]!.topics[index] = topic(other); }, { asset: 'token-event-missing' });
}
for (const [field, value] of [['removed', true], ['txHash', otherHash], ['blockHash', otherHash],
  ['blockNumber', '90071992547409931'], ['logIndex', '01'], ['logIndex', '-1'], ['logIndex', (1n << 256n).toString()],
  ['data', '0x'], ['data', `0x${word(1n)}00`], ['address', 'private-fixture-data']] as const) {
  invalidScenario(`token log ${field} ${value}`, true, (f) => {
    (f.input.evidence!.logs!.entries[0] as unknown as Record<string, unknown>)[field] = value;
  });
}
for (const [field, value] of [['chainId', 324], ['txHash', otherHash], ['blockHash', otherHash], ['blockNumber', '1'], ['complete', 'true']] as const) {
  invalidScenario(`log container ${field}`, true, (f) => { (f.input.evidence!.logs! as unknown as Record<string, unknown>)[field] = value; });
}
invalidScenario('token duplicate index', true, (f) => { f.input.evidence!.logs!.entries.push(structuredClone(f.input.evidence!.logs!.entries[0]!)); });
invalidScenario('NFT-shaped Transfer', true, (f) => { f.input.evidence!.logs!.entries[0]!.topics.push(otherHash); });
invalidScenario('noncanonical address padding', true, (f) => { f.input.evidence!.logs!.entries[0]!.topics[1] = `0x${'ff'.repeat(12)}${from.slice(2)}`; });
for (const data of ['0xa9059cbb', `${transferData(to, 1000000n)}00`, transferData(to, 999999n)]) {
  scenario(`token calldata must match exactly (${data.length})`, true, (f) => { f.input.evidence!.transactionObservation!.transaction!.input = data; }, { action: 'mismatch' });
}
scenario('hex identity case is not a mismatch', true, (f) => {
  const upper = (s: string) => `0x${s.slice(2).toUpperCase()}`;
  const e = f.input.evidence!; e.observation!.txHash = upper(txHash); e.transactionObservation!.txHash = upper(txHash);
  e.transactionObservation!.transaction!.to = upper(tokenAddress); e.logs!.txHash = upper(txHash);
  e.logs!.entries[0]!.address = upper(tokenAddress); e.logs!.entries[0]!.topics[0] = upper(e.logs!.entries[0]!.topics[0]!);
}, { asset: 'token-event-observed' });
scenario('token decimals above JS precision use integer base units', true, (f) => {
  for (const goal of [f.execution!.request!.goal, f.execution!.action!.goal]) {
    if (goal.intent === 'send-token') { goal.amount = '123456789012345678.123456789012345678'; goal.decimals = 18; }
  }
  const amount = 123456789012345678123456789012345678n;
  f.input.evidence!.transactionObservation!.transaction!.input = transferData(to, amount);
  f.input.evidence!.logs!.entries[0]!.data = `0x${word(amount)}`;
}, { asset: 'token-event-observed', amountBaseUnits: '123456789012345678123456789012345678' });

async function isolated(run: (root: string) => Promise<void>): Promise<void> {
  const old = process.env.ZK_AGENT_STORAGE_DIR;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-payment-evidence-'));
  process.env.ZK_AGENT_STORAGE_DIR = root;
  try { await run(root); } finally {
    if (old === undefined) delete process.env.ZK_AGENT_STORAGE_DIR; else process.env.ZK_AGENT_STORAGE_DIR = old;
    fs.rmSync(root, { recursive: true, force: true });
  }
}
function files(root: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const name of fs.readdirSync(root, { recursive: true })) {
    const p = path.join(root, String(name));
    if (fs.statSync(p).isFile()) result[String(name)] = fs.readFileSync(p).toString('base64');
  }
  return result;
}
for (const token of [false, true]) {
  test(`local ${token ? 'token' : 'native'} journal is read once, not modified or resubmitted`, async () => isolated(async (root) => {
    const f = fixture(token); const store = createLocalWorkflowExecutionStore();
    await store.createRequest(f.execution!.request!);
    let submissions = 0;
    await store.execute(f.execution!.request!, f.execution!.action!, async () => { submissions++; return { txHash }; });
    const before = files(root); let inspections = 0;
    const result = await inspectOfflineWorkflowPaymentEvidence(f.input, { executionStore: { ...store, inspect: async (id) => {
      inspections++; return store.inspect(id);
    } } });
    boundaries(result); assert.equal(inspections, 1); assert.equal(submissions, 1);
    assert.equal(result.asset, token ? 'token-event-observed' : 'native-call-observed');
    assert.deepEqual(files(root), before);
    await assert.rejects(() => store.execute(f.execution!.request!, f.execution!.action!, async () => { submissions++; return { txHash }; }),
      (error: unknown) => { assert.equal((error as { code: string }).code, 'WORKFLOW_GOAL_ALREADY_SUBMITTED'); return true; });
    assert.equal(submissions, 1);
  }));
}

test('real unsigned evaluation remains permanently non-submit and gets no transaction identity', async () => isolated(async (root) => {
  const f = fixture(); const action = f.execution!.action!;
  action.approvalReference = 'unsigned-evaluation:not-authorization';
  action.unsignedEvaluation = { kind: 'evm-eip1559-unsigned-v1', unsignedTransactionHash: txHash };
  const store = createLocalWorkflowExecutionStore();
  await store.createRequest(f.execution!.request!);
  await prepareLocalUnsignedWorkflowEvaluation(f.execution!.request!, action);
  const before = files(root);
  const result = await inspectOfflineWorkflowPaymentEvidence(f.input, { executionStore: store });
  boundaries(result); assert.equal(result.action, 'unsigned-evaluation-only'); assert.equal(result.inclusion, 'no-hash');
  assert.equal(result.recovery.nextActions[0]!.kind, 'manual'); assert.deepEqual(files(root), before);
  let submissions = 0;
  await assert.rejects(() => store.execute(f.execution!.request!, action, async () => { submissions++; return { txHash }; }),
    (error: unknown) => { assert.equal((error as { code: string }).code, 'WORKFLOW_UNSIGNED_EVALUATION_ONLY'); return true; });
  assert.equal(submissions, 0);
}));
for (const hasObservation of [false, true]) {
  invalidScenario(`forged unsigned hash with observation=${hasObservation}`, false, (f) => {
    f.execution!.action!.approvalReference = 'unsigned-evaluation:not-authorization';
    f.execution!.action!.unsignedEvaluation = { kind: 'evm-eip1559-unsigned-v1', unsignedTransactionHash: txHash };
    if (!hasObservation) delete f.input.evidence;
  });
}

test('unknown-result locked journal retains files and barrier during positive offline assessment', async () => isolated(async (root) => {
  const f = fixture(); const store = createLocalWorkflowExecutionStore();
  await store.createRequest(f.execution!.request!);
  await assert.rejects(() => store.execute(f.execution!.request!, f.execution!.action!, async () => { throw new Error('fixture uncertainty'); }));
  // Synthetic captured-hash evidence for an unknown result. Not an upgrade API.
  const record = { format: 'zk-agent-local-workflow-execution', version: 2, action: f.execution!.action!, state: 'unknown',
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), txHash };
  await writeEncryptedStorageRecordDurably('workflow-executions', `${requestId}.goal`, record);
  fs.writeFileSync(path.join(root, 'workflow-executions', `${requestId}.goal.lock`), 'fixture-lock');
  const before = files(root);
  const result = await inspectOfflineWorkflowPaymentEvidence(f.input, { executionStore: store });
  boundaries(result); assert.equal(result.recovery.execution!.locked, true); assert.equal(result.action, 'matched-envelope');
  assert.deepEqual(files(root), before);
}));

test('corrupt local journal is not repaired or replaced', async () => isolated(async (root) => {
  const f = fixture(); const store = createLocalWorkflowExecutionStore(); await store.createRequest(f.execution!.request!);
  fs.mkdirSync(path.join(root, 'workflow-executions'), { recursive: true });
  fs.writeFileSync(path.join(root, 'workflow-executions', `${requestId}.goal.json`), '{corrupt');
  const before = files(root);
  await assert.rejects(() => inspectOfflineWorkflowPaymentEvidence(f.input, { executionStore: store }),
    (error: unknown) => { assert.equal((error as { code: string }).code, 'WORKFLOW_EXECUTION_CORRUPT'); return true; });
  assert.deepEqual(files(root), before);
}));

test('caller evidence is captured before a delayed store inspection', async () => {
  const f = fixture(true); let resume!: () => void;
  const gate = new Promise<void>((resolve) => { resume = resolve; });
  const store = storeFor(f); const inspect = store.inspect;
  store.inspect = async (id) => { await gate; return inspect(id); };
  const pending = inspectOfflineWorkflowPaymentEvidence(f.input, { executionStore: store });
  f.input.evidence!.transactionObservation!.transaction!.value = '1';
  f.input.evidence!.logs!.entries.length = 0;
  resume();
  const result = await pending; boundaries(result); assert.equal(result.asset, 'token-event-observed');
});

test('observation history never promotes confirmation, unlocks or persists a result', async () => isolated(async (root) => {
  const f = fixture(true); const before = files(root);
  const variants = [fixture(true), fixture(true), fixture(true), fixture(true)];
  variants[1]!.input.evidence!.observation!.receipt = null;
  variants[2]!.input.evidence!.observation!.receipt!.canonical = false;
  variants[3]!.input.evidence!.observation!.receipt!.status = 'reverted';
  for (const current of variants) boundaries(await safelyAssess(current));
  assert.equal((await safelyAssess(f)).asset, 'token-event-observed'); assert.deepEqual(files(root), before);
}));

test('internal evaluator and matcher are not agent-core public barrel exports', async () => {
  const core = await import('../src/index.js');
  assert.equal('inspectOfflineWorkflowPaymentEvidence' in core, false);
  assert.equal('boundRequestAction' in core, false);
});

for (const token of [false, true]) {
  invalidScenario(`token=${token}: amount exceeds uint256`, token, (f) => {
    f.execution!.request!.goal.amount = (1n << 256n).toString();
    f.execution!.action!.goal.amount = (1n << 256n).toString();
  });
}
invalidScenario('token precision changed after reservation', true, (f) => {
  if (f.execution!.action!.goal.intent === 'send-token') f.execution!.action!.goal.decimals = 18;
});

test('inspection of an empty isolated store does not allocate files or a request', async () => isolated(async (root) => {
  const before = files(root);
  const result = await inspectOfflineWorkflowPaymentEvidence(fixture().input, { executionStore: createLocalWorkflowExecutionStore() });
  boundaries(result); assert.equal(result.inclusion, 'no-evidence'); assert.deepEqual(files(root), before);
}));

test('legacy v1 local evidence is not migrated or interpreted as the EVM candidate', async () => isolated(async (root) => {
  const f = fixture(true); const action = f.execution!.action!; delete action.execution;
  await writeEncryptedStorageRecordDurably('workflow-execution-requests', `${requestId}.goal`, {
    format: 'zk-agent-workflow-execution-request', version: 1, request: f.execution!.request!
  });
  await writeEncryptedStorageRecordDurably('workflow-executions', `${requestId}.goal`, {
    format: 'zk-agent-local-workflow-execution', version: 1, action, state: 'submitted', txHash,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
  });
  const before = files(root);
  const result = await inspectOfflineWorkflowPaymentEvidence(f.input, { executionStore: createLocalWorkflowExecutionStore() });
  boundaries(result); assert.equal(result.action, 'unsupported-execution-binding');
  assert.equal(result.recovery.execution!.schemaVersion, 1); assert.deepEqual(files(root), before);
}));

test('new evaluator has no network path even for exact native and token evidence', async () => {
  let attempts = 0;
  const forbidden = () => { attempts++; assert.fail('offline assessment cannot access the network'); };
  const fetchGuard = mock.method(globalThis, 'fetch', forbidden);
  const socketGuard = mock.method(net.Socket.prototype, 'connect', forbidden);
  try { for (const token of [false, true]) boundaries(await safelyAssess(fixture(token))); }
  finally { fetchGuard.mock.restore(); socketGuard.mock.restore(); }
  assert.equal(attempts, 0);
});
