import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { createLocalWorkflowExecutionStore } from '@zk-agent/agent-core';
import { CHECKPOINT_ID, createWorkflowEvaluationFixture, withEvaluationStorage, withoutEvaluationNetwork } from '../evals/workflow-fixture.mjs';

const workerFile = fileURLToPath(new URL('./fixtures/workflow-wrapper-worker.mjs', import.meta.url));
const packageRoot = fileURLToPath(new URL('..', import.meta.url));

function startWorker(root: string, children: ChildProcess[], mode: string) {
  const child = spawn(process.execPath, ['--import', 'tsx', workerFile, mode], {
    cwd: packageRoot,
    env: { PATH: process.env.PATH, HOME: root, USERPROFILE: root,
      ZK_AGENT_STORAGE_DIR: root, ZK_AGENT_ENFORCE_TEST_STORAGE: '1' },
    stdio: ['ignore', 'ignore', 'pipe', 'ipc']
  });
  children.push(child);
  let stderr = '';
  child.stderr?.on('data', (data) => { stderr += String(data); });
  const messages: any[] = [];
  const waiters = new Set<() => void>();
  let closed = false;
  let failure: Error | undefined;
  child.on('message', (message) => { messages.push(message); for (const notify of waiters) notify(); });
  child.on('error', (error) => { failure = error; for (const notify of waiters) notify(); });
  const exit = new Promise<void>((resolve) => child.once('close', () => {
    closed = true; for (const notify of waiters) notify(); resolve();
  }));
  const next = (type: string): Promise<any> => new Promise((resolve, reject) => {
    const timer = setTimeout(() => { waiters.delete(check); reject(new Error(`Worker timeout: ${mode}/${type}: ${stderr}`)); }, 20_000);
    function check() {
      const index = messages.findIndex((message) => message.type === type);
      if (index >= 0 || failure || closed) {
        clearTimeout(timer); waiters.delete(check);
        if (index >= 0) resolve(messages.splice(index, 1)[0]);
        else reject(failure ?? new Error(`Worker exited: ${mode}/${type}: ${stderr}`));
      }
    }
    waiters.add(check); check();
  });
  return { child, next, exit, begin: async () => { await next('ready'); child.send({ type: 'begin' }); } };
}

async function isolated(run: (root: string, children: ChildProcess[]) => Promise<void>) {
  await withoutEvaluationNetwork(async (network: any) => withEvaluationStorage(async () => {
    await createWorkflowEvaluationFixture();
    const children: ChildProcess[] = [];
    try { await run(process.env.ZK_AGENT_STORAGE_DIR!, children); }
    finally {
      for (const child of children) {
        if (child.exitCode === null && child.signalCode === null) {
          const closed = new Promise((resolve) => child.once('close', resolve));
          child.kill('SIGKILL'); await closed;
        }
      }
    }
    assert.equal(network.attempts, 0);
  }));
}

function accepted(root: string): number {
  const file = path.join(root, 'wrapper-acceptances.log');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n').length : 0;
}

test('two actual payment-wrapper processes contend on the same journal before mock submission', { timeout: 60_000 }, async () => isolated(async (root, children) => {
  const workers = [startWorker(root, children, 'contend'), startWorker(root, children, 'contend')];
  await Promise.all(workers.map((worker) => worker.begin()));
  const first = await Promise.all(workers.map((worker) => worker.next('event')));
  const holder = first.findIndex((event) => event.kind === 'boundary');
  const loser = first.find((event) => event.kind === 'result');
  assert.notEqual(holder, -1, JSON.stringify(first));
  assert.equal(first.filter((event) => event.kind === 'boundary').length, 1);
  assert.equal(loser?.ok, false);
  assert.equal(loser?.code, 'WORKFLOW_EXECUTION_LOCKED');
  assert.equal(accepted(root), 1);
  workers[holder].child.send({ type: 'release' });
  const result = await workers[holder].next('event');
  assert.equal(result.kind, 'result');
  assert.equal(result.ok, true);
  assert.equal(result.networkAttempts, 0);
  await Promise.all(workers.map((worker) => worker.exit));
  assert.equal(accepted(root), 1);
}));

for (const phase of ['prepared', 'submitting', 'accepted', 'submitted']) {
  test(`SIGKILL at actual wrapper ${phase} boundary never permits blind resubmission`, { timeout: 60_000 }, async () => isolated(async (root, children) => {
    const worker = startWorker(root, children, `hold-${phase}`);
    await worker.begin();
    const boundary = await worker.next('event');
    assert.equal(boundary.kind, 'boundary');
    assert.equal(boundary.phase, phase);
    const journal = await createLocalWorkflowExecutionStore().inspect(CHECKPOINT_ID);
    assert.equal(journal?.schemaVersion, 2);
    assert.deepEqual(journal?.action?.execution, { accountKind: 'smart-account', profile: null,
      executionAddress: `0x${'11'.repeat(20)}`, encoding: 'unspecified' });
    assert.equal(journal?.state, phase === 'accepted' ? 'submitting' : phase);
    assert.equal(accepted(root), ['accepted', 'submitted'].includes(phase) ? 1 : 0);
    assert.equal(worker.child.kill('SIGKILL'), true);
    await worker.exit;
    assert.equal(worker.child.signalCode, 'SIGKILL');
    const retry = startWorker(root, children, 'retry');
    await retry.begin();
    const result = await retry.next('event');
    await retry.exit;
    assert.equal(result.kind, 'result');
    assert.equal(result.ok, false);
    assert.equal(result.code, phase === 'submitted' ? 'WORKFLOW_GOAL_ALREADY_SUBMITTED' : 'WORKFLOW_EXECUTION_LOCKED');
    assert.equal(result.mockSubmissions, 0);
    assert.equal(result.networkAttempts, 0);
    assert.equal(accepted(root), ['accepted', 'submitted'].includes(phase) ? 1 : 0);
    // Do NOT remove a stale lock here. Recovery requires separate operator review.
  }));
}
