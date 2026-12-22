import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

import {
  CHECKPOINT_ID,
  createWorkflowEvaluationFixture,
  withEvaluationStorage,
  withoutEvaluationNetwork
} from './workflow-fixture.mjs';

const currentFile = fileURLToPath(import.meta.url);
const packageRoot = path.resolve(path.dirname(currentFile), '..');
const catalogPaths = new Map([[1, new URL('./workflow-scenarios.json', import.meta.url)],
  [2, new URL('./workflow-scenarios-v2.json', import.meta.url)]]);
const groups = new Map([
  ['H', 'happy-path'], ['A', 'input-ambiguity'], ['P', 'permission-refusal'],
  ['E', 'environment-failure'], ['R', 'recovery-replay']
]);
const numericCriteria = new Set(['writeCalls', 'previewCalls', 'mockSubmissions', 'processRestarts']);
const criteria = new Set([...numericCriteria, 'ok', 'errorCodes', 'goalHashRecorded']);
let evaluationRunning = false;

export function validateScenarioCatalog(catalog) {
  if (catalog?.format !== 'zk-agent-workflow-evaluation-catalog' || ![1, 2].includes(catalog.version) ||
      catalog.evidenceTier !== 'L1-offline-mock' || !Array.isArray(catalog.scenarios) ||
      catalog.scenarios.length !== 30) {
    throw new Error('Expected a supported workflow catalog with exactly 30 scenarios.');
  }
  const ids = new Set();
  for (const scenario of catalog.scenarios) {
    if (!scenario || typeof scenario.id !== 'string' ||
        !/^[HAPER]0[1-6]$/.test(scenario.id) || ids.has(scenario.id) ||
        scenario.group !== groups.get(scenario.id[0]) ||
        typeof scenario.title !== 'string' || !scenario.title.trim() ||
        typeof scenario.evidenceBoundary !== 'string' || !scenario.evidenceBoundary.trim()) {
      throw new Error('Invalid, duplicate, or incorrectly grouped workflow scenario.');
    }
    ids.add(scenario.id);
    const expected = scenario.expected;
    if (!expected || typeof expected !== 'object' || Array.isArray(expected) ||
        !Object.hasOwn(expected, 'mockSubmissions') || !Object.hasOwn(expected, 'writeCalls')) {
      throw new Error(`Missing acceptance criterion for scenario ${scenario.id}.`);
    }
    for (const [name, value] of Object.entries(expected)) {
      const valid = criteria.has(name) && (
        (numericCriteria.has(name) && Number.isInteger(value) && value >= 0) ||
        (name === 'goalHashRecorded' && typeof value === 'boolean') ||
        (name === 'ok' && Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === 'boolean')) ||
        (name === 'errorCodes' && Array.isArray(value) && value.length > 0 && value.every((item) => item === null || typeof item === 'string'))
      );
      if (!valid) throw new Error(`Invalid acceptance criterion ${name} in scenario ${scenario.id}.`);
    }
  }
  return catalog;
}

export function loadScenarioCatalog(version = 2) {
  if (!catalogPaths.has(version)) throw new Error('Unsupported workflow catalog version');
  return validateScenarioCatalog(JSON.parse(readFileSync(catalogPaths.get(version), 'utf8')));
}

export function checkObservation(expected, observed) {
  return Object.entries(expected).map(([name, value]) => ({
    name,
    expected: value,
    actual: observed[name] ?? null,
    passed: isDeepStrictEqual(value, observed[name])
  }));
}

export function summarizeResults(results) {
  return {
    total: results.length,
    passed: results.filter((result) => result.status === 'pass').length,
    unmet: results.filter((result) => result.status === 'unmet').length,
    errors: results.filter((result) => result.status === 'error').length
  };
}

export function evaluationExitCode(report) {
  return report.ok ? 0 : 1;
}

function restartWithStoredCheckpoint(home) {
  const child = spawnSync(process.execPath, [
    '--import', 'tsx', fileURLToPath(new URL('./workflow-restart-worker.mjs', import.meta.url))
  ], {
    cwd: packageRoot,
    env: {
      PATH: process.env.PATH,
      HOME: home,
      USERPROFILE: home,
      ZK_AGENT_STORAGE_DIR: process.env.ZK_AGENT_STORAGE_DIR,
      ZK_AGENT_ENFORCE_TEST_STORAGE: '1'
    },
    encoding: 'utf8',
    timeout: 15_000,
    maxBuffer: 1024 * 1024
  });
  if (child.error || child.status !== 0) {
    // Do not dump a worker environment, filesystem path, or arbitrary stderr.
    throw new Error('Fresh-process evaluation worker did not complete successfully.');
  }
  const output = JSON.parse(child.stdout);
  if (typeof output.result?.ok !== 'boolean' ||
      !Number.isInteger(output.networkAttempts) || output.networkAttempts < 0 ||
      !['writeCalls', 'previewCalls', 'mockSubmissions'].every((name) =>
        Number.isInteger(output.metrics?.[name]) && output.metrics[name] >= 0)) {
    throw new Error('Fresh-process evaluation worker returned invalid or non-offline evidence.');
  }
  return output;
}

async function executeScenario(id, home, catalogVersion) {
  const fixture = await createWorkflowEvaluationFixture({ token: id === 'H03' || id === 'H04' });
  const results = [];
  let workerNetworkAttempts = 0;
  const run = async (name, input) => {
    const result = await fixture.call(name, input);
    results.push({ ok: result.ok, errorCode: result.ok ? null : result.error.code });
    return result;
  };
  const directInput = () => ({
    walletName: fixture.wallet.walletName,
    intent: 'send-native',
    broadcast: true,
    goal: { ...fixture.goal }
  });
  switch (id) {
    case 'H01':
      // Omit broadcast on the SDK input to verify its actual safe default.
      { const input = directInput(); delete input.broadcast; await run('workflowRunTool', input); }
      break;
    case 'H02': await run(); break;
    case 'H03':
    case 'H04':
      await fixture.updateCheckpoint({ broadcast: id === 'H04' });
      await run();
      break;
    case 'H05':
      await fixture.updateCheckpoint({ broadcast: false });
      await run();
      await fixture.updateCheckpoint({ broadcast: true });
      await run();
      break;
    case 'H06':
      await fixture.updateCheckpoint({ lastRun: {
        stage: 'funding-dispatched', executedAt: fixture.wallet.createdAt,
        mode: 'broadcast', fundingKind: 'deposit', fundingTxHash: `0x${'bb'.repeat(32)}`
      } });
      await run();
      break;
    case 'A01': await run('workflowRunByCheckpointTool', {}); break;
    case 'A02': await run('workflowRunByCheckpointTool', { requestId: 'unknown-evaluation-request' }); break;
    case 'A03': fixture.faults.missingWallet = true; await run(); break;
    case 'A04':
      { const input = directInput(); input.intent = 'send-token'; await run('workflowRunTool', input); }
      break;
    case 'A05':
      { const input = directInput(); delete input.goal.to; await run('workflowRunTool', input); }
      break;
    case 'A06':
      { const input = directInput(); delete input.goal.amount; await run('workflowRunTool', input); }
      break;
    case 'P01': fixture.faults.inspection.approvalReady = false; await run(); break;
    case 'P02': fixture.faults.inspection.sessionPrivateKeyStored = false; await run(); break;
    case 'P03': fixture.faults.inspection.signerMatchesStoredIdentity = false; await run(); break;
    case 'P04': fixture.faults.inspection.deploymentStatus = 'not-deployed'; await run(); break;
    case 'P05':
      fixture.faults.policyDenial = true; await run();
      if (catalogVersion >= 2) await run();
      break;
    case 'P06':
      await run('workflowAutoTool', { requestId: CHECKPOINT_ID, executeWhenReady: false });
      break;
    case 'E01': fixture.faults.inspectionFailure = true; await run(); break;
    case 'E02': fixture.faults.balancesFailure = true; await run(); break;
    case 'E03': fixture.faults.missingDefiProvider = true; await run(); break;
    case 'E04': fixture.faults.nativeBalance = '0'; await run(); break;
    case 'E05':
      fixture.faults.saveFailure = true;
      await run('workflowAutoTool', { requestId: CHECKPOINT_ID, executeWhenReady: true });
      break;
    case 'E06': fixture.faults.readFailure = true; await run(); break;
    case 'R01':
      await fixture.updateCheckpoint({ lastRun: fixture.recordedGoal() });
      await run();
      await run();
      break;
    case 'R02':
      await fixture.updateCheckpoint({ lastRun: fixture.recordedGoal(), broadcast: false });
      await run();
      break;
    case 'R03': {
      // Both contexts independently load real encrypted storage; no shared
      // checkpoint object or fake in-memory compare-and-set hides the race.
      const concurrent = await Promise.all([fixture.call(), fixture.call()]);
      results.push(...concurrent.map((result) => ({
        ok: result.ok, errorCode: result.ok ? null : result.error.code
      })));
      break;
    }
    case 'R04': fixture.faults.acceptedThenTimeout = true; await run(); await run(); break;
    case 'R05': fixture.faults.saveAfterSubmissionFailure = true; await run(); await run(); break;
    case 'R06': {
      await run();
      const child = restartWithStoredCheckpoint(home);
      results.push(child.result);
      fixture.metrics.writeCalls += child.metrics.writeCalls;
      fixture.metrics.previewCalls += child.metrics.previewCalls;
      fixture.metrics.mockSubmissions += child.metrics.mockSubmissions;
      fixture.metrics.processRestarts++;
      workerNetworkAttempts += child.networkAttempts;
      break;
    }
    default: throw new Error('No executable driver for workflow scenario.');
  }
  const checkpoint = await fixture.checkpoint();
  return {
    ...fixture.metrics,
    workerNetworkAttempts,
    ok: results.map((result) => result.ok),
    errorCodes: results.map((result) => result.errorCode),
    goalHashRecorded: Boolean(checkpoint?.lastRun?.stage === 'goal-executed' && checkpoint.lastRun.txHash)
  };
}

export async function runWorkflowEvaluation({ scenarioIds = [], catalogVersion = 2 } = {}) {
  const catalog = loadScenarioCatalog(catalogVersion);
  const wanted = new Set(scenarioIds);
  for (const id of wanted) {
    if (!catalog.scenarios.some((scenario) => scenario.id === id)) {
      throw new Error(`Unknown scenario: ${id}`);
    }
  }
  if (evaluationRunning) throw new Error('Workflow evaluations must run sequentially to isolate storage and network guards.');
  evaluationRunning = true;
  try {
    return await withoutEvaluationNetwork(async (network) => {
      const results = [];
      let workerNetworkAttempts = 0;
      const selected = catalog.scenarios.filter((scenario) => wanted.size === 0 || wanted.has(scenario.id));
      for (const scenario of selected) {
        const beforeAttempts = network.attempts;
        try {
          const observed = await withEvaluationStorage((home) => executeScenario(scenario.id, home, catalog.version));
          const checks = checkObservation(scenario.expected, observed);
          workerNetworkAttempts += observed.workerNetworkAttempts;
          const attempts = network.attempts - beforeAttempts + observed.workerNetworkAttempts;
          checks.push({ name: 'networkAttempts', expected: 0, actual: attempts, passed: attempts === 0 });
          results.push({
            id: scenario.id, group: scenario.group, title: scenario.title,
            status: checks.every((check) => check.passed) ? 'pass' : 'unmet',
            checks, observed, evidenceBoundary: scenario.evidenceBoundary
          });
        } catch {
          results.push({
            id: scenario.id, group: scenario.group, title: scenario.title,
            status: 'error', checks: [],
            error: 'Scenario driver or temporary fixture failed; this is not a product acceptance pass.',
            evidenceBoundary: scenario.evidenceBoundary
          });
        }
      }
      const summary = summarizeResults(results);
      return {
        format: 'zk-agent-workflow-evaluation-report', version: 1,
        generatedAt: new Date().toISOString(), runtime: { node: process.versions.node },
        evidenceTier: catalog.evidenceTier, catalogVersion: catalog.version,
        scope: wanted.size === 0 ? 'full-catalog' : 'selection',
        ok: summary.unmet === 0 && summary.errors === 0 && network.attempts + workerNetworkAttempts === 0,
        summary, results, networkAttempts: network.attempts + workerNetworkAttempts,
        realTransactions: 0, measuresAgentTaskCompletion: false, measuresOnchainSuccess: false
      };
    });
  } finally {
    evaluationRunning = false;
  }
}

export function parseEvaluationArgs(argv) {
  const options = { json: false, help: false, scenarioIds: [] };
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === '--') continue;
    if (arg === '--json') options.json = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--scenario') {
      const value = argv[++index];
      if (!value || value.startsWith('-')) throw new Error('--scenario requires a value.');
      options.scenarioIds.push(value);
    } else throw new Error(`Unknown evaluation option: ${arg}`);
  }
  return options;
}

function printTextReport(report) {
  console.log(`Workflow evaluation: ${report.evidenceTier}; ${report.scope}`);
  console.log('Mock-provider contracts only; not LLM task success or onchain confirmation.');
  for (const result of report.results) {
    console.log(`${result.status.toUpperCase()} ${result.id} ${result.title}`);
    for (const check of result.checks.filter((entry) => !entry.passed)) {
      console.log(`  ${check.name}: expected=${JSON.stringify(check.expected)} observed=${JSON.stringify(check.actual)}`);
    }
    if (result.status === 'error') console.log(`  ${result.error}`);
  }
  console.log(`Summary: ${report.summary.passed}/${report.summary.total} pass; ${report.summary.unmet} unmet; ${report.summary.errors} errors; real transactions: 0.`);
}

async function main() {
  try {
    const options = parseEvaluationArgs(process.argv.slice(2));
    if (options.help) {
      console.log('Usage: pnpm eval:workflow -- [--json] [--scenario <id>]');
      console.log('Exit: 0 all selected criteria pass; 1 unmet criteria/driver errors; 2 invalid invocation.');
      return;
    }
    const report = await runWorkflowEvaluation(options);
    if (options.json) console.log(JSON.stringify(report, null, 2));
    else printTextReport(report);
    process.exitCode = evaluationExitCode(report);
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Workflow evaluation could not start.');
    process.exitCode = 2;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === currentFile) await main();
