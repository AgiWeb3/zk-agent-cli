// Real independent process; only offline providers and isolated test storage.
import fs from 'node:fs';
import path from 'node:path';
import { createWorkflowEvaluationFixture, withoutEvaluationNetwork } from '../../evals/workflow-fixture.mjs';
import { runStandardAgentTool } from '../../src/run-standard-tool.ts';

const root = process.env.ZK_AGENT_STORAGE_DIR;
if (process.env.ZK_AGENT_ENFORCE_TEST_STORAGE !== '1' || !root || !path.isAbsolute(root)) throw new Error('Isolated storage required');
const mode = process.argv[2];
const tell = (data) => new Promise((resolve, reject) => process.send(data, (error) => error ? reject(error) : resolve()));
const forever = () => new Promise(() => {});
let started = false;
let release;
process.on('message', async (message) => {
  if (message.type === 'release') { release?.(); return; }
  if (started) return;
  started = true;
  try {
    await withoutEvaluationNetwork(async (network) => {
      const f = await createWorkflowEvaluationFixture({ seed: false });
      const context = f.createContext();
      const originalSend = f.provider.sendNative;
      f.provider.sendNative = async (input) => {
        if (mode === 'hold-submitting') {
          await tell({ type: 'event', kind: 'boundary', phase: 'submitting' });
          await forever();
        }
        const result = await originalSend(input);
        if (input.broadcast) fs.appendFileSync(path.join(root, 'wrapper-acceptances.log'), 'accepted\n', { mode: 0o600 });
        if (mode === 'hold-accepted' || mode === 'contend') {
          // Install the release listener BEFORE publishing the boundary.
          const wait = mode === 'contend' ? new Promise((resolve) => { release = resolve; }) : forever();
          await tell({ type: 'event', kind: 'boundary', phase: 'accepted' });
          await wait;
        }
        return result;
      };
      if (mode === 'hold-submitted') {
        const save = context.saveWorkflowCheckpoint;
        context.saveWorkflowCheckpoint = async (checkpoint) => {
          if (checkpoint.lastRun?.txHash) {
            await tell({ type: 'event', kind: 'boundary', phase: 'submitted' });
            await forever();
          }
          return save(checkpoint);
        };
      }
      if (mode === 'hold-prepared') {
        const rename = fs.renameSync;
        fs.renameSync = (source, dest) => {
          if (String(dest).includes(`${path.sep}workflow-executions${path.sep}`)) {
            // The initial prepared record is already durable. Stop synchronously
            // before publishing submitting; parent verifies the record then kills.
            process.send({ type: 'event', kind: 'boundary', phase: 'prepared' });
            Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
          }
          return rename(source, dest);
        };
      }
      const result = await runStandardAgentTool(context, 'workflowRunByCheckpointTool', { requestId: 'wf-evaluation-only' });
      await tell({ type: 'event', kind: 'result', ok: result.ok, code: result.error?.code,
        mockSubmissions: f.metrics.mockSubmissions, networkAttempts: network.attempts });
    });
  } catch (error) {
    await tell({ type: 'event', kind: 'driver-error', message: error.message });
  } finally { process.disconnect(); }
});
await tell({ type: 'ready' });
