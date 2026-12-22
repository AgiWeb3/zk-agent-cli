// Offline test worker. Only temporary storage and an append-only mock-acceptance counter.
import fs from 'node:fs';
import path from 'node:path';

import { saveEncryptedStorageRecord } from '../../src/storage.ts';
import { executeLocalWorkflowSubmission, loadLocalWorkflowExecution } from '../../src/workflow-execution-store.ts';

import { workerAction } from './workflow-execution-action.mjs';

const mode = process.argv[2];
const root = process.env.ZK_AGENT_STORAGE_DIR;
if (process.env.ZK_AGENT_ENFORCE_TEST_STORAGE !== '1' || !root || !path.isAbsolute(root)) {
  throw new Error('Isolated test storage is required');
}
const wait = () => new Promise(() => {});
const tell = (message) => new Promise((resolve, reject) => process.send(message, (error) => error ? reject(error) : resolve()));
let started = false;
process.on('message', async () => {
  if (started) return;
  started = true;
  try {
    if (mode === 'initialize-key') {
      const id = process.argv[3];
      const exists = fs.existsSync;
      fs.existsSync = (file) => {
        const found = exists(file);
        if (String(file) === path.join(root, '.encryption-key') && !found) {
          fs.writeFileSync(path.join(root, `key-ready-${id}`), 'ready', { mode: 0o600 });
          const waitBuffer = new Int32Array(new SharedArrayBuffer(4));
          const deadline = Date.now() + 10_000;
          while (!exists(path.join(root, 'release-key-startup'))) {
            if (Date.now() > deadline) throw new Error('Key startup barrier timed out');
            Atomics.wait(waitBuffer, 0, 0, 5);
          }
        }
        return found;
      };
      await saveEncryptedStorageRecord('startup-race', id, { id, marker: 'mock-only' });
    } else if (mode === 'hold-prepared') {
      const record = await loadLocalWorkflowExecution(workerAction.requestId);
      if (record?.state !== 'prepared') throw new Error('Expected prepared record');
      await tell({ type: 'boundary', phase: 'prepared' });
      await wait();
    } else {
      await executeLocalWorkflowSubmission(workerAction, async () => {
        if (mode === 'hold-before-accept') {
          await tell({ type: 'boundary', phase: 'submitting' });
          await wait();
        }
        fs.appendFileSync(path.join(root, 'mock-acceptances.log'), 'accepted\n', { mode: 0o600 });
        if (mode === 'hold-after-accept') {
          await tell({ type: 'boundary', phase: 'accepted' });
          await wait();
        }
        return { txHash: `0x${'aa'.repeat(32)}` };
      });
      if (mode === 'hold-after-persist') {
        await tell({ type: 'boundary', phase: 'submitted' });
        await wait();
      }
    }
    await tell({ type: 'result', ok: true });
  } catch (error) {
    await tell({ type: 'result', ok: false, code: error.code ?? 'WORKER_ERROR' });
  } finally {
    process.disconnect();
  }
});
await tell({ type: 'ready' });
