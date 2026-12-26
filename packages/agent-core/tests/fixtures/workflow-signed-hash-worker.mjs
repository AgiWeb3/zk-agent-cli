// Isolated process/crash test, never a signer or actual RPC client.
import fs from 'node:fs';
import path from 'node:path';
import { createLocalWorkflowExecutionStore } from '../../src/workflow-execution.ts';
import { signedAction, signedRequest, signedHash } from './workflow-signed-hash.mjs';

const root = process.env.ZK_AGENT_STORAGE_DIR;
if (process.env.ZK_AGENT_ENFORCE_TEST_STORAGE !== '1' || !root || !path.isAbsolute(root)) throw new Error('Temporary storage required');
const tell = (message) => new Promise((resolve, reject) => process.send(message, (error) => error ? reject(error) : resolve()));
const hold = async (phase) => { await tell({ type: 'boundary', phase }); await new Promise(() => {}); };
const mode = process.argv[2];
let started = false;
process.on('message', async () => {
  if (started) return;
  started = true;
  try {
    await createLocalWorkflowExecutionStore().executeWithSignedHash(signedRequest, signedAction, async (context) => {
      if (mode === 'before-hash') await hold('before-hash');
      await context.persistSignedTransactionHash(signedHash);
      if (mode === 'after-hash') await hold('after-hash');
      fs.appendFileSync(path.join(root, 'v3-mock-acceptances.log'), 'accepted\n', { mode: 0o600 });
      if (mode === 'after-broadcast') await hold('after-broadcast');
      return { txHash: signedHash };
    });
    if (mode === 'submitted') await hold('submitted');
    await tell({ type: 'result', ok: true });
  } catch (error) {
    await tell({ type: 'result', ok: false, code: error.code ?? 'WORKER_ERROR' });
  } finally { process.disconnect(); }
});
await tell({ type: 'ready' });
