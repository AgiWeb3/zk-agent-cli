import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test, { mock } from 'node:test';

import { createLocalWorkflowExecutionStore, prepareLocalUnsignedWorkflowEvaluation,
  type LocalWorkflowPaymentAction, type WorkflowExecutionRequest } from '@zk-agent/agent-core';
import { inspectOfflineWorkflowPaymentEvidence } from '../../agent-core/src/workflow-payment-evidence.js';
import { readTransactionEvidence, type ReadonlyTransactionEvidence } from '../src/transaction-evidence.js';
import { readTransactionReceipt, readTransactionReceiptEvidence } from '../src/transaction-receipt.js';

// All addresses, hashes, amounts and RPC results below are synthetic. No signer.
const txHash = `0x${'aa'.repeat(32)}`;
const blockHash = `0x${'bb'.repeat(32)}`;
const otherHash = `0x${'cc'.repeat(32)}`;
const from = `0x${'11'.repeat(20)}`;
const to = `0x${'22'.repeat(20)}`;
const tokenAddress = `0x${'33'.repeat(20)}`;
const chainId = 8022833;
const query = { chainId, txHash };
const blockNumber = '0x14000000000000a';
const decimalBlock = BigInt(blockNumber).toString();
const transferTopic = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const word = (value: bigint) => value.toString(16).padStart(64, '0');
const topic = (address: string) => `0x${address.slice(2).padStart(64, '0')}`;
const log = (): Record<string, unknown> => ({ transactionHash: txHash, blockHash, blockNumber,
  logIndex: '0x0', address: tokenAddress, topics: [transferTopic, topic(from), topic(to)],
  data: `0x${word(1000000n)}`, removed: false });
const receipt = (): Record<string, unknown> => ({ transactionHash: txHash, blockHash, blockNumber,
  status: '0x1', logs: [log()], secret: 'private-fixture-data' });
const block = (): Record<string, unknown> => ({ hash: blockHash, number: blockNumber, transactions: [txHash] });
const transaction = (token = true): Record<string, unknown> => ({ hash: txHash, chainId: `0x${chainId.toString(16)}`,
  from, to: token ? tokenAddress : to, value: token ? '0x0' : '0x38d7ea4c68000', type: '0x2',
  input: token ? `0xa9059cbb${topic(to).slice(2)}${word(1000000n)}` : '0x', blockHash, blockNumber,
  secret: 'private-fixture-data' });
type Call = { method: string; params: unknown[] };
type Handler = (method: string, count: number) => unknown | Promise<unknown>;
function rpc(handle?: Handler) {
  const calls: Call[] = [];
  const counts = new Map<string, number>();
  return { calls, async send(method: string, params: unknown[]): Promise<unknown> {
    calls.push({ method, params });
    const count = (counts.get(method) ?? 0) + 1; counts.set(method, count);
    if (handle) {
      const value = await handle(method, count);
      if (value !== undefined) return value;
    }
    if (method === 'eth_chainId') return `0x${chainId.toString(16)}`;
    if (method === 'eth_getTransactionReceipt') return receipt();
    if (method === 'eth_getBlockByNumber') return block();
    if (method === 'eth_getTransactionByHash') return transaction();
    assert.fail(`Unexpected RPC: ${method}`);
  } };
}
function boundaries(result: ReadonlyTransactionEvidence): void {
  assert.equal(result.source, 'single-rpc-readonly');
  assert.equal(result.consistency, 'matched-bookends');
  for (const key of ['writable', 'authorizationVerified', 'assetIdentityVerified', 'paymentVerified', 'resubmissionAllowed'] as const) {
    assert.equal(result[key], false);
  }
  assert.equal(result.finality, 'not-assessed');
  assert.doesNotMatch(JSON.stringify(result), /private-fixture-data/);
}
function rejection(code: string) {
  return (error: unknown) => {
    assert.equal((error as { code: string }).code, code);
    assert.doesNotMatch(JSON.stringify(error) + String(error), /private-fixture-data|password|credential/);
    return true;
  };
}

test('collects complete whitelisted logs and envelope with exact bounded read-only RPC calls', async () => {
  const stub = rpc(); const result = await readTransactionEvidence(query, stub); boundaries(result);
  assert.deepEqual(stub.calls, [
    { method: 'eth_chainId', params: [] }, { method: 'eth_getTransactionReceipt', params: [txHash] },
    { method: 'eth_getBlockByNumber', params: [blockNumber, false] },
    { method: 'eth_chainId', params: [] }, { method: 'eth_getTransactionByHash', params: [txHash] },
    { method: 'eth_chainId', params: [] }, { method: 'eth_getTransactionReceipt', params: [txHash] },
    { method: 'eth_getBlockByNumber', params: [blockNumber, false] }
  ]);
  assert.deepEqual(result.evidence.logs, { chainId, txHash, blockNumber: decimalBlock, blockHash, complete: true,
    entries: [{ txHash, blockHash, blockNumber: decimalBlock, logIndex: '0', address: tokenAddress,
      topics: [transferTopic, topic(from), topic(to)], data: `0x${word(1000000n)}`, removed: false }] });
  assert.equal(result.evidence.observation.receipt!.canonical, true);
  assert.equal(result.evidence.transactionObservation.transaction!.blockNumber, decimalBlock);
});

test('empty receipt log array is explicitly complete, never synthesized from omission', async () => {
  const result = await readTransactionEvidence(query, rpc((method) => method === 'eth_getTransactionReceipt'
    ? { ...receipt(), logs: [] } : undefined));
  boundaries(result); assert.deepEqual(result.evidence.logs!.entries, []);
  assert.equal(result.evidence.logs!.complete, true);
});

for (const logs of [undefined, null, {}, 'logs', [null], [[]], new Array(1)]) {
  test(`rejects missing/malformed complete logs: ${String(logs)}`, async () => {
    const stub = rpc((method) => method === 'eth_getTransactionReceipt' ? { ...receipt(), logs } : undefined);
    await assert.rejects(() => readTransactionEvidence(query, stub), rejection('WORKFLOW_RECEIPT_INVALID'));
    assert.equal(stub.calls.length, 2);
  });
}
const badLogFields: Record<string, unknown[]> = {
  transactionHash: [undefined, otherHash, '0x0', 1], blockHash: [null, otherHash, 'x'],
  blockNumber: [null, '0x0', '0x00', '-1', 1], logIndex: [undefined, '0x00', '-1', '0x', 1],
  address: [undefined, '0x00', tokenAddress.slice(0, -1), 1],
  topics: [undefined, null, {}, [null], ['0x0'], new Array(1), Array(5).fill(transferTopic)],
  data: [undefined, '0x0', 'private-fixture-data', 1], removed: [undefined, true, 'false', 0]
};
for (const [field, values] of Object.entries(badLogFields)) for (const [index, value] of values.entries()) {
  test(`rejects malformed or mismatched log ${field} case ${index}`, async () => {
    const stub = rpc((method) => method === 'eth_getTransactionReceipt'
      ? { ...receipt(), logs: [{ ...log(), [field]: value }] } : undefined);
    await assert.rejects(() => readTransactionEvidence(query, stub), rejection('WORKFLOW_RECEIPT_INVALID'));
  });
}
for (const duplicateIndex of ['0xa', '0xA']) {
  test(`rejects duplicate normalized log index ${duplicateIndex}`, async () => {
    await assert.rejects(() => readTransactionEvidence(query, rpc((method) => method === 'eth_getTransactionReceipt'
      ? { ...receipt(), logs: [{ ...log(), logIndex: '0xa' }, { ...log(), logIndex: duplicateIndex }] } : undefined)),
    rejection('WORKFLOW_RECEIPT_INVALID'));
  });
}

test('all logs, including unrelated emitters and anonymous events, are retained without filtering', async () => {
  const result = await readTransactionEvidence(query, rpc((method) => method === 'eth_getTransactionReceipt'
    ? { ...receipt(), logs: [log(), { ...log(), logIndex: '0x14000000000000a', address: to, topics: [], data: '0x' }] } : undefined));
  assert.equal(result.evidence.logs!.entries.length, 2);
  assert.equal(result.evidence.logs!.entries[1]!.logIndex, decimalBlock); boundaries(result);
});

test('hex casing does not falsely indicate changed receipt/log identity', async () => {
  const result = await readTransactionEvidence(query, rpc((method, count) => {
    if (method !== 'eth_getTransactionReceipt' || count !== 2) return;
    const upper = (value: string) => `0x${value.slice(2).toUpperCase()}`;
    return { ...receipt(), transactionHash: upper(txHash), blockHash: upper(blockHash),
      logs: [{ ...log(), transactionHash: upper(txHash), blockHash: upper(blockHash),
        address: upper(tokenAddress), topics: [transferTopic, topic(from), topic(to)].map(upper) }] };
  }));
  boundaries(result);
});

for (const pending of [false, true]) {
  test(`absent receipt and ${pending ? 'pending' : 'absent'} transaction never imply inclusion`, async () => {
    const stub = rpc((method) => method === 'eth_getTransactionReceipt' ? null : method === 'eth_getTransactionByHash'
      ? pending ? { ...transaction(), blockHash: null, blockNumber: null } : null : undefined);
    const result = await readTransactionEvidence(query, stub); boundaries(result);
    assert.equal(result.evidence.observation.receipt, null);
    assert.equal(result.evidence.logs, undefined); assert.equal(stub.calls.length, 6);
  });
}

test('reverted receipt remains reverted even with an otherwise matching envelope', async () => {
  const result = await readTransactionEvidence(query, rpc((method) => method === 'eth_getTransactionReceipt'
    ? { ...receipt(), status: '0x0', logs: [] } : undefined));
  assert.equal(result.evidence.observation.receipt!.status, 'reverted'); boundaries(result);
});
for (const value of [null, { ...block(), hash: otherHash }, { ...block(), transactions: [] }]) {
  test(`noncanonical or absent membership is never promoted: ${JSON.stringify(value)}`, async () => {
    const result = await readTransactionEvidence(query, rpc((method) => method === 'eth_getBlockByNumber' ? value : undefined));
    assert.equal(result.evidence.observation.receipt!.canonical, false); boundaries(result);
  });
}
for (const [name, value] of Object.entries({ absent: null, pending: { ...transaction(), blockNumber: null, blockHash: null },
  wrongBlock: { ...transaction(), blockHash: otherHash }, wrongHeight: { ...transaction(), blockNumber: '0x1' } })) {
  test(`included receipt rejects ${name} envelope`, async () => {
    await assert.rejects(() => readTransactionEvidence(query, rpc((method) => method === 'eth_getTransactionByHash' ? value : undefined)),
      rejection('WORKFLOW_EVIDENCE_INCONSISTENT'));
  });
}
test('mined transaction with absent receipt is inconsistent, not pending', async () => {
  await assert.rejects(() => readTransactionEvidence(query, rpc((method) => method === 'eth_getTransactionReceipt' ? null : undefined)),
    rejection('WORKFLOW_EVIDENCE_INCONSISTENT'));
});

const changes: Record<string, Handler> = {
  disappearance: (method, count) => method === 'eth_getTransactionReceipt' && count === 2 ? null : undefined,
  appearance: (method, count) => method === 'eth_getTransactionReceipt' && count === 1 ? null : undefined,
  status: (method, count) => method === 'eth_getTransactionReceipt' && count === 2 ? { ...receipt(), status: '0x0' } : undefined,
  logs: (method, count) => method === 'eth_getTransactionReceipt' && count === 2 ? { ...receipt(), logs: [] } : undefined,
  logData: (method, count) => method === 'eth_getTransactionReceipt' && count === 2
    ? { ...receipt(), logs: [{ ...log(), data: '0x' }] } : undefined,
  reorg: (method, count) => method === 'eth_getTransactionReceipt' && count === 2
    ? { ...receipt(), blockHash: otherHash, logs: [{ ...log(), blockHash: otherHash }] } : undefined,
  membership: (method, count) => method === 'eth_getBlockByNumber' && count === 2 ? { ...block(), transactions: [] } : undefined
};
for (const [name, handle] of Object.entries(changes)) {
  test(`rejects changing bookends: ${name}, without retry`, async () => {
    const stub = rpc(handle);
    await assert.rejects(() => readTransactionEvidence(query, stub), rejection('WORKFLOW_EVIDENCE_INCONSISTENT'));
    assert.equal(stub.calls.filter((call) => call.method === 'eth_getTransactionReceipt').length, 2);
  });
}
for (const chainRead of [1, 2, 3]) {
  test(`checks original network at read stage ${chainRead}`, async () => {
    const stub = rpc((method, count) => method === 'eth_chainId' && count === chainRead ? '0x144' : undefined);
    await assert.rejects(() => readTransactionEvidence(query, stub), rejection(chainRead === 2
      ? 'WORKFLOW_TRANSACTION_CHAIN_MISMATCH' : 'WORKFLOW_RECEIPT_CHAIN_MISMATCH'));
    assert.equal(stub.calls.filter((call) => call.method === 'eth_chainId').length, chainRead);
  });
}
for (const [method, count, code] of [
  ['eth_chainId', 1, 'WORKFLOW_RECEIPT_QUERY_FAILED'], ['eth_getTransactionReceipt', 1, 'WORKFLOW_RECEIPT_QUERY_FAILED'],
  ['eth_getBlockByNumber', 1, 'WORKFLOW_RECEIPT_QUERY_FAILED'], ['eth_chainId', 2, 'WORKFLOW_TRANSACTION_QUERY_FAILED'],
  ['eth_getTransactionByHash', 1, 'WORKFLOW_TRANSACTION_QUERY_FAILED'], ['eth_chainId', 3, 'WORKFLOW_RECEIPT_QUERY_FAILED'],
  ['eth_getTransactionReceipt', 2, 'WORKFLOW_RECEIPT_QUERY_FAILED'], ['eth_getBlockByNumber', 2, 'WORKFLOW_RECEIPT_QUERY_FAILED']
] as const) {
  test(`sanitizes RPC failure at ${method} #${count}`, async () => {
    await assert.rejects(() => readTransactionEvidence(query, rpc((current, attempt) => {
      if (current === method && attempt === count) throw new Error('https://credential:password@rpc.invalid/private-fixture-data');
    })), rejection(code));
  });
}
for (const invalid of [{ chainId: 0, txHash }, { chainId: 1.1, txHash }, { chainId, txHash: '0x1' }]) {
  test(`invalid original query fails before RPC: ${JSON.stringify(invalid)}`, async () => {
    const stub = rpc(); await assert.rejects(() => readTransactionEvidence(invalid, stub), rejection('WORKFLOW_RECEIPT_INVALID'));
    assert.equal(stub.calls.length, 0);
  });
}

test('captures query before first await', async () => {
  const input = { ...query }; const stub = rpc(); const pending = readTransactionEvidence(input, stub);
  input.chainId = 324; input.txHash = otherHash;
  const result = await pending; boundaries(result);
  assert.equal(result.evidence.observation.chainId, chainId);
  assert.ok(stub.calls.filter((call) => call.method.startsWith('eth_getTransaction')).every((call) => call.params[0] === txHash));
});

test('captures receipt and nested logs before awaiting block membership; output owns its arrays', async () => {
  const raw = receipt(); const topics = (raw.logs as Record<string, unknown>[])[0]!.topics as string[];
  const result = await readTransactionReceiptEvidence(query, rpc((method) => {
    if (method === 'eth_getTransactionReceipt') return raw;
    if (method === 'eth_getBlockByNumber') {
      raw.blockHash = otherHash; topics.length = 0;
      (raw.logs as Record<string, unknown>[])[0]!.data = '0x';
    }
  }));
  assert.equal(result.observation.receipt!.blockHash, blockHash);
  assert.deepEqual(result.logs!.entries[0]!.topics, [transferTopic, topic(from), topic(to)]);
  assert.equal(result.logs!.entries[0]!.data, `0x${word(1000000n)}`);
});

test('old receipt reader keeps its contract and does not demand logs from existing RPC providers', async () => {
  const stub = rpc((method) => method === 'eth_getTransactionReceipt' ? { ...receipt(), logs: undefined } : undefined);
  const result = await readTransactionReceipt(query, stub);
  assert.equal(result.receipt!.canonical, true); assert.equal(stub.calls.length, 3);
  assert.equal('logs' in result, false);
});

function files(root: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const name of fs.readdirSync(root, { recursive: true })) {
    const file = path.join(root, String(name));
    if (fs.statSync(file).isFile()) result[String(name)] = fs.readFileSync(file).toString('base64');
  }
  return result;
}
async function isolated(run: (root: string) => Promise<void>): Promise<void> {
  const previous = process.env.ZK_AGENT_STORAGE_DIR;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-readonly-evidence-'));
  process.env.ZK_AGENT_STORAGE_DIR = root;
  try { await run(root); } finally {
    if (previous === undefined) delete process.env.ZK_AGENT_STORAGE_DIR; else process.env.ZK_AGENT_STORAGE_DIR = previous;
    fs.rmSync(root, { recursive: true, force: true });
  }
}
function requestAndAction(token: boolean) {
  const goal: LocalWorkflowPaymentAction['goal'] = token
    ? { intent: 'send-token', to, tokenAddress, decimals: 6, amount: '1', paymaster: { mode: 'none' } }
    : { intent: 'send-native', to, amount: '0.001', paymaster: { mode: 'none' } };
  const request: WorkflowExecutionRequest = { requestId: 'readonly-evidence', walletName: 'synthetic-only', walletAddress: from, chainId, goal };
  const action: LocalWorkflowPaymentAction = { ...structuredClone(request), phase: 'goal', approvalReference: 'fixture:not-authorization',
    execution: { accountKind: 'eoa', profile: null, executionAddress: from, encoding: 'evm-eip1559-direct-v1' } };
  return { request, action };
}
for (const token of [false, true]) {
  test(`full ${token ? 'ERC20' : 'native'} snapshot hands into E2.2 with original journal byte-for-byte unchanged`, async () => isolated(async (root) => {
    const { request, action } = requestAndAction(token); const store = createLocalWorkflowExecutionStore();
    await store.createRequest(request); let submissions = 0;
    await store.execute(request, action, async () => { submissions++; return { txHash }; });
    const original = await store.inspect(request.requestId);
    const before = files(root);
    const snapshot = await readTransactionEvidence({ chainId: original!.request!.chainId, txHash: original!.txHash! },
      rpc((method) => method === 'eth_getTransactionByHash' ? transaction(token) : undefined));
    const result = await inspectOfflineWorkflowPaymentEvidence({ requestId: request.requestId, evidence: snapshot.evidence }, { executionStore: store });
    assert.equal(result.asset, token ? 'token-event-observed' : 'native-call-observed');
    assert.equal(result.scope, 'offline-only'); assert.equal(result.paymentVerified, false);
    assert.equal(result.recovery.paymentVerified, false); assert.equal(result.resubmissionAllowed, false);
    assert.equal(result.finality, 'not-assessed'); assert.equal(result.authorizationVerified, false);
    assert.equal(result.assetIdentityVerified, false);
    assert.deepEqual(files(root), before); assert.equal(submissions, 1);
    await assert.rejects(() => store.execute(request, action, async () => { submissions++; return { txHash }; }),
      rejection('WORKFLOW_GOAL_ALREADY_SUBMITTED')); assert.equal(submissions, 1);
  }));
}

test('collected evidence cannot upgrade an unsigned evaluation or enable its submission', async () => isolated(async (root) => {
  const { request, action } = requestAndAction(true); const store = createLocalWorkflowExecutionStore();
  action.approvalReference = 'unsigned-evaluation:not-authorization';
  action.unsignedEvaluation = { kind: 'evm-eip1559-unsigned-v1', unsignedTransactionHash: txHash };
  await store.createRequest(request); await prepareLocalUnsignedWorkflowEvaluation(request, action);
  const before = files(root); const snapshot = await readTransactionEvidence(query, rpc());
  const result = await inspectOfflineWorkflowPaymentEvidence({ requestId: request.requestId, evidence: snapshot.evidence }, { executionStore: store });
  assert.equal(result.action, 'unsigned-evaluation-only'); assert.equal(result.inclusion, 'no-hash');
  assert.equal(result.paymentVerified, false); assert.equal(result.resubmissionAllowed, false);
  await assert.rejects(() => store.execute(request, action, async () => assert.fail('must not submit')), rejection('WORKFLOW_UNSIGNED_EVALUATION_ONLY'));
  assert.deepEqual(files(root), before);
}));

test('collector uses only injected RPC under fetch/socket guards', async () => {
  let attempts = 0; const forbidden = () => { attempts++; throw new Error('Network forbidden'); };
  const fetchGuard = mock.method(globalThis, 'fetch', forbidden);
  const socketGuard = mock.method(net.Socket.prototype, 'connect', forbidden);
  try { boundaries(await readTransactionEvidence(query, rpc())); assert.equal(attempts, 0); }
  finally { fetchGuard.mock.restore(); socketGuard.mock.restore(); }
});

test('new collector and log variant are not provider barrel exports', async () => {
  const provider = await import('../src/index.js');
  for (const name of ['readTransactionEvidence', 'readTransactionReceiptEvidence', 'inspectOfflineWorkflowPaymentEvidence']) {
    assert.equal(name in provider, false);
  }
});
