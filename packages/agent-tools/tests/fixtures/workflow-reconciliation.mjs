import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { createWorkflowEvaluationFixture, MOCK_TX_HASH } from '../../evals/workflow-fixture.mjs';

/** @returns {import('@zk-agent/agent-core').TransactionReceiptObservation} */
export const receiptObservation = () => ({ chainId: 300, txHash: MOCK_TX_HASH, receipt: {
  txHash: MOCK_TX_HASH, blockNumber: '42', blockHash: `0x${'bb'.repeat(32)}`, status: 'success', canonical: true
} });

/** @returns {import('@zk-agent/agent-core').TransactionObservation} */
export const transactionObservation = () => ({ chainId: 300, txHash: MOCK_TX_HASH, transaction: {
  txHash: MOCK_TX_HASH, from: `0x${'11'.repeat(20)}`, to: `0x${'22'.repeat(20)}`,
  value: '1000000000000000', input: '0x', type: '113', blockNumber: '42', blockHash: `0x${'bb'.repeat(32)}`
} });

export async function submittedFixture(options = {}) {
  const { unknownWithHash = false, ...fixtureOptions } = options;
  const f = await createWorkflowEvaluationFixture(fixtureOptions);
  const rename = fs.renameSync;
  let injected = false;
  if (unknownWithHash) fs.renameSync = (source, dest) => {
    if (!injected && f.metrics.mockSubmissions && String(dest).includes(`${path.sep}workflow-executions${path.sep}`)) {
      injected = true;
      throw new Error('injected submitted-journal failure');
    }
    return rename(source, dest);
  };
  try { assert.equal((await f.call()).ok, !unknownWithHash); }
  finally { fs.renameSync = rename; }
  if (unknownWithHash) assert.equal(injected, true);
  const context = f.createContext();
  // Read-only reconciliation must not load, update, inspect or approve a wallet/checkpoint.
  const forbid = async () => { throw new Error('Unexpected non-reconciliation operation'); };
  for (const key of ['loadWallet', 'saveWallet', 'loadWorkflowCheckpoint', 'saveWorkflowCheckpoint']) context[key] = forbid;
  f.provider.inspectWallet = forbid;
  return { ...f, context };
}

export function snapshotFiles(root = process.env.ZK_AGENT_STORAGE_DIR) {
  const files = new Map();
  function visit(directory) {
    for (const name of fs.readdirSync(directory)) {
      const file = path.join(directory, name);
      if (fs.statSync(file).isDirectory()) visit(file);
      else {
        const stat = fs.statSync(file, { bigint: true });
        files.set(path.relative(root, file), { data: fs.readFileSync(file), ino: stat.ino, mtime: stat.mtimeNs, mode: stat.mode });
      }
    }
  }
  visit(root);
  return files;
}

export function assertFilesUnchanged(before) {
  const after = snapshotFiles();
  assert.deepEqual([...after.keys()].sort(), [...before.keys()].sort());
  for (const [file, value] of before) {
    const next = after.get(file);
    assert.ok(next.data.equals(value.data), `Read-only query changed file bytes: ${file}`);
    assert.equal(next.ino, value.ino, `Read-only query replaced file: ${file}`);
    assert.equal(next.mtime, value.mtime, `Read-only query rewrote file: ${file}`);
    assert.equal(next.mode, value.mode, `Read-only query changed permissions: ${file}`);
  }
}
