import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { Socket } from 'node:net';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  checkObservation,
  evaluationExitCode,
  loadScenarioCatalog,
  parseEvaluationArgs,
  runWorkflowEvaluation,
  summarizeResults,
  validateScenarioCatalog
} from '../evals/workflow-eval.mjs';

import { withoutEvaluationNetwork } from '../evals/workflow-fixture.mjs';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const entry = path.join(packageRoot, 'evals', 'workflow-eval.mjs');

test('workflow evaluation catalog has thirty distinct executable scenarios in five groups', () => {
  const catalog = loadScenarioCatalog();
  assert.equal(catalog.scenarios.length, 30);
  assert.equal(new Set(catalog.scenarios.map((scenario) => scenario.id)).size, 30);
  const groups = new Map<string, number>();
  for (const scenario of catalog.scenarios) {
    groups.set(scenario.group, (groups.get(scenario.group) || 0) + 1);
    assert.ok(scenario.evidenceBoundary);
    assert.equal(typeof scenario.expected.mockSubmissions, 'number');
  }
  assert.equal(groups.size, 5);
  assert.deepEqual([...groups.values()], [6, 6, 6, 6, 6]);
});

test('workflow catalog rejects duplicate, missing, unknown, and malformed criteria', () => {
  const catalog = loadScenarioCatalog();
  const duplicate = structuredClone(catalog);
  duplicate.scenarios[1].id = duplicate.scenarios[0].id;
  assert.throws(() => validateScenarioCatalog(duplicate), /scenario/i);
  const missing = structuredClone(catalog);
  missing.scenarios.pop();
  assert.throws(() => validateScenarioCatalog(missing), /30/);
  const unknown = structuredClone(catalog);
  unknown.scenarios[0].expected.madeUpCounter = 0;
  assert.throws(() => validateScenarioCatalog(unknown), /criterion/i);
  const malformed = structuredClone(catalog);
  malformed.scenarios[0].expected.mockSubmissions = -1;
  assert.throws(() => validateScenarioCatalog(malformed), /criterion/i);
});

test('the evaluator does not turn duplicate submissions or errors into passes', () => {
  const checks = checkObservation({ mockSubmissions: 1 }, { mockSubmissions: 2 });
  assert.equal(checks.length, 1);
  assert.equal(checks[0].passed, false);
  const summary = summarizeResults([
    { status: 'pass' }, { status: 'unmet' }, { status: 'error' }
  ]);
  assert.deepEqual(summary, { total: 3, passed: 1, unmet: 1, errors: 1 });
  assert.equal(evaluationExitCode({ ok: false }), 1);
  assert.equal(evaluationExitCode({ ok: true }), 0);
  assert.equal(checkObservation({ ok: [false] }, { ok: [true] })[0].passed, false);
});

test('evaluation arguments do not offer a waive-failures mode', () => {
  assert.deepEqual(parseEvaluationArgs(['--', '--json', '--scenario', 'H01']), {
    json: true, help: false, scenarioIds: ['H01']
  });
  assert.throws(() => parseEvaluationArgs(['--scenario']), /value/i);
  assert.throws(() => parseEvaluationArgs(['--allow-failures']), /Unknown/);
});

test('offline guard denies fetch and socket connection attempts and restores the originals', async () => {
  const originalFetch = globalThis.fetch;
  const originalConnect = Socket.prototype.connect;
  await withoutEvaluationNetwork(async (network) => {
    await assert.rejects(() => fetch('https://evaluation.invalid'), /forbidden/);
    const socket = new Socket();
    try {
      assert.throws(() => socket.connect({ host: '127.0.0.1', port: 1 }), /forbidden/);
    } finally {
      socket.destroy();
    }
    assert.equal(network.attempts, 2);
  });
  assert.equal(globalThis.fetch, originalFetch);
  assert.equal(Socket.prototype.connect, originalConnect);
  await assert.rejects(() => withoutEvaluationNetwork(async () => {
    throw new Error('injected driver failure');
  }), /injected driver failure/);
  assert.equal(globalThis.fetch, originalFetch);
  assert.equal(Socket.prototype.connect, originalConnect);
});

test('all thirty scenarios run offline, preserve isolation, and report actual acceptance', {
  timeout: 30_000
}, async () => {
  const previousStorage = process.env.ZK_AGENT_STORAGE_DIR;
  const pending = runWorkflowEvaluation();
  await assert.rejects(() => runWorkflowEvaluation({ scenarioIds: ['H01'] }), /sequentially/);
  const report = await pending;
  assert.equal(process.env.ZK_AGENT_STORAGE_DIR, previousStorage);
  assert.equal(report.scope, 'full-catalog');
  assert.deepEqual(report.summary, { total: 30, passed: 30, unmet: 0, errors: 0 });
  assert.equal(report.summary.errors, 0);
  assert.equal(report.realTransactions, 0);
  assert.equal(report.networkAttempts, 0);
  assert.equal(report.measuresAgentTaskCompletion, false);
  assert.equal(report.measuresOnchainSuccess, false);
  assert.equal(report.results.filter((result) => result.status === 'pass').length, report.summary.passed);
  assert.equal(report.ok, report.summary.unmet === 0);
  for (const result of report.results) {
    assert.ok(result.checks.length > 0);
    assert.equal(result.status === 'pass', result.checks.every((check) => check.passed));
  }
  for (const id of ['H01', 'H02', 'P01', 'P02', 'R01', 'R02', 'R06']) {
    assert.equal(report.results.find((result) => result.id === id)?.status, 'pass', id);
  }
  const restarted = report.results.find((result) => result.id === 'R06');
  assert.equal(restarted?.observed.processRestarts, 1);
});

test('evaluation CLI emits JSON and a strict exit status; invalid selections exit 2', {
  timeout: 30_000
}, () => {
  const invoke = (args: string[]) => spawnSync(process.execPath, ['--import', 'tsx', entry, ...args], {
    cwd: packageRoot,
    env: { ...process.env, ZK_AGENT_ENFORCE_TEST_STORAGE: '1' },
    encoding: 'utf8',
    timeout: 15_000
  });
  const passing = invoke(['--json', '--scenario', 'H01']);
  assert.ifError(passing.error);
  assert.equal(passing.status, 0, passing.stderr);
  const success = JSON.parse(passing.stdout);
  assert.equal(success.ok, true);
  assert.equal(success.scope, 'selection');
  assert.equal(success.summary.total, 1);

  const recovery = invoke(['--json', '--scenario', 'R03']);
  assert.ifError(recovery.error);
  const observed = JSON.parse(recovery.stdout);
  assert.equal(recovery.status, evaluationExitCode(observed));
  assert.equal(observed.results[0].status === 'pass', observed.results[0].checks.every((check) => check.passed));

  const invalid = invoke(['--scenario', 'NOT-A-SCENARIO']);
  assert.ifError(invalid.error);
  assert.equal(invalid.status, 2);
  assert.match(invalid.stderr, /Unknown scenario/);
});

test('catalog v2 preserves v1 acceptance counts and strengthens provider-refusal recovery', async () => {
  const v1 = loadScenarioCatalog(1);
  const v2 = loadScenarioCatalog(2);
  for (const old of v1.scenarios) {
    const current = v2.scenarios.find((s: any) => s.id === old.id);
    if (old.id !== 'P05') assert.deepEqual(current, old);
    else {
      for (const metric of ['writeCalls', 'mockSubmissions', 'previewCalls']) {
        assert.equal(current.expected[metric], old.expected[metric]);
      }
      assert.deepEqual(current.expected.ok, [false, false]);
      assert.deepEqual(current.expected.errorCodes, ['WORKFLOW_EXECUTION_UNCERTAIN', 'WORKFLOW_EXECUTION_UNCERTAIN']);
    }
  }
  const historicalContract = await runWorkflowEvaluation({ catalogVersion: 1, scenarioIds: ['P05'] });
  assert.equal(historicalContract.summary.unmet, 1);
  assert.equal(historicalContract.results[0].observed.mockSubmissions, 0);
  const strengthened = await runWorkflowEvaluation({ scenarioIds: ['P05', 'R03', 'R04', 'R05'] });
  assert.equal(strengthened.ok, true, JSON.stringify(strengthened));
});
