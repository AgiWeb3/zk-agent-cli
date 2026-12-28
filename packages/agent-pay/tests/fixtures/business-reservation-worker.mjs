// Offline test worker. All faults/counters are fixture-only, never production switches.
import fs from 'node:fs';
import path from 'node:path';

import { createLocalWorkflowExecutionStore } from '@zk-agent/agent-core';
import { createLocalBusinessPaymentStore } from '../../src/business-reservation.ts';
import { businessScope, businessTerms, businessRequest, businessAction, mockTxHash } from './business-payment.mjs';

const root = process.env.ZK_AGENT_STORAGE_DIR;
if (process.env.ZK_AGENT_ENFORCE_TEST_STORAGE !== '1' || !root || !path.isAbsolute(root)) {
  throw new Error('Explicit isolated test storage is required');
}
const mode = process.argv[2];
const tell = message => new Promise((resolve, reject) => process.send(message, error => error ? reject(error) : resolve()));
const wait = () => new Promise(() => {});
const store = createLocalBusinessPaymentStore(businessScope);
let started = false;
process.on('message', async () => {
  if (started) return;
  started = true;
  try {
    if (mode === 'crash-after-lock' || mode === 'crash-after-record') {
      const original = fs.linkSync;
      fs.linkSync = (...args) => {
        const result = original(...args);
        const destination = String(args[1]);
        if (destination.includes(`${path.sep}business-payment-reservations${path.sep}`) &&
            destination.endsWith(mode === 'crash-after-lock' ? '.lock' : '.json')) {
          fs.writeFileSync(path.join(root, 'test-boundary'), mode, { mode: 0o600 });
          const word = new Int32Array(new SharedArrayBuffer(4));
          const deadline = Date.now() + 30_000;
          while (Date.now() < deadline) Atomics.wait(word, 0, 0, 50);
          throw new Error('Crash fixture was not killed at the expected boundary');
        }
        return result;
      };
    }
    if (mode === 'inspect') {
      await tell({ type: 'result', ok: true, view: await store.inspect(businessTerms()) });
    } else {
      const terms = businessTerms();
      if (mode === 'reserve-conflicting') terms.payment.amountBaseUnits = '1250001';
      const result = await store.reserve(terms);
      if (mode === 'crash-after-return') {
        await tell({ type: 'boundary', phase: 'reservation-returned' });
        await wait();
      }
      if (mode === 'journal-replay' || mode === 'journal-crash-after-accept') {
        const journal = createLocalWorkflowExecutionStore();
        const request = businessRequest(result.reservation);
        if (mode === 'journal-crash-after-accept') await journal.createSignedHashRequest(request);
        await journal.executeWithSignedHash(request, businessAction(request), async context => {
          await context.persistSignedTransactionHash(mockTxHash);
          fs.appendFileSync(path.join(root, 'mock-submissions.log'), 'mock-submitted\n', { mode: 0o600 });
          if (mode === 'journal-crash-after-accept') {
            await tell({ type: 'boundary', phase: 'mock-accepted' });
            await wait();
          }
          return { txHash: mockTxHash };
        });
      }
      await tell({ type: 'result', ok: true, ...result });
    }
  } catch (error) {
    await tell({ type: 'result', ok: false, code: error.code ?? 'WORKER_ERROR' });
  } finally { process.disconnect(); }
});
await tell({ type: 'ready' });
