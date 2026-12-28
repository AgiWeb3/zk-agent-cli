import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const workspaceRoot = fileURLToPath(new URL('../', import.meta.url));
const guardPath = fileURLToPath(new URL('./isolated-regression-guard.mjs', import.meta.url));
const within = (root, value) => value === root || value.startsWith(root + path.sep);
const hash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const json = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
const excluded = new Set(['.git', 'node_modules', 'dist', '.cache', '.zk-agent', 'keystores', 'wallets', 'journals']);
const rootFiles = new Set(['AGENTS.md', 'README.md', 'PLANS.md', 'PROJECT_STATE.md', 'CHANGELOG.md',
  'LICENSE', 'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', 'tsconfig.base.json',
  '.gitignore', '.nvmrc', '.node-version', '.env.example']);

export function isSourceInput(relative) {
  const parts = relative.split('/');
  if (path.isAbsolute(relative) || parts.some(part => part === '..' || excluded.has(part))) return false;
  if (parts.some(part => (part.startsWith('.env') && part !== '.env.example') ||
      ['.npmrc', '.netrc'].includes(part)) || /\.(?:pem|key|p12|pfx)$/i.test(relative)) return false;
  if (parts.length === 1) return rootFiles.has(relative);
  return ['packages', 'scripts', 'docs', 'skills', '.codex-plugin'].includes(parts[0]) &&
    (/\.(?:[cm]?[jt]sx?|json|md|ya?ml|html|css|sol|svg|txt|toml|py)$/.test(relative) || parts.at(-1) === '.env.example');
}
function regularFile(root, relative) {
  const file = path.join(root, relative);
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || !within(root, fs.realpathSync(file))) throw new Error(`Unsafe source input: ${relative}`);
  // Reject symlinked ancestors, including ones resolving back inside the root.
  let cursor = path.dirname(file);
  while (cursor !== root) {
    if (fs.lstatSync(cursor).isSymbolicLink()) throw new Error(`Symlinked source input: ${relative}`);
    cursor = path.dirname(cursor);
  }
  return file;
}
function publicInputs(root, relative, result) {
  const directory = path.join(root, relative);
  if (!fs.existsSync(directory)) return;
  if (fs.lstatSync(directory).isSymbolicLink()) throw new Error('Symlinked public input directory');
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const child = `${relative}/${entry.name}`;
    if (entry.isDirectory()) publicInputs(root, child, result);
    else if (entry.name.endsWith('.json')) result.add(child);
  }
}
export function sourceInputs(root) {
  const gitEnv = { PATH: '/usr/bin:/bin', HOME: os.tmpdir(), GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' };
  const listed = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
    { cwd: root, env: gitEnv, maxBuffer: 8 * 1024 * 1024 }).toString().split('\0').filter(Boolean);
  const result = new Set(listed.filter(isSourceInput));
  if (fs.existsSync(path.join(root, 'AGENTS.md'))) result.add('AGENTS.md');
  publicInputs(root, 'packages/account-profiles/artifacts', result);
  publicInputs(root, 'packages/paymaster-test-assets/deployments', result);
  return [...result].sort();
}
export function copySource(root, destination, inputs) {
  root = fs.realpathSync(root);
  const manifest = {};
  for (const relative of inputs) {
    if (!isSourceInput(relative)) throw new Error(`Excluded source input: ${relative}`);
    const original = regularFile(root, relative);
    const output = path.join(destination, relative);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.copyFileSync(original, output, fs.constants.COPYFILE_FICLONE);
    manifest[relative] = hash(original);
    if (hash(output) !== manifest[relative]) throw new Error(`Source changed during copy: ${relative}`);
  }
  return manifest;
}
function copyDependencies(root, destination) {
  function copy(source, output) {
    const stat = fs.lstatSync(source);
    if (stat.isSymbolicLink()) {
      const target = fs.readlinkSync(source);
      if (path.isAbsolute(target) || !within(destination, path.resolve(path.dirname(output), target))) {
        throw new Error('Dependency symlink escapes the snapshot');
      }
      fs.symlinkSync(target, output);
    } else if (stat.isDirectory()) {
      fs.mkdirSync(output, { recursive: true });
      for (const name of fs.readdirSync(source)) {
        if (!['.cache', '.vite-temp'].includes(name)) copy(path.join(source, name), path.join(output, name));
      }
    } else if (stat.isFile()) {
      fs.copyFileSync(source, output, fs.constants.COPYFILE_FICLONE);
      if (source.split(path.sep).includes('.bin') || path.basename(source) === '.modules.yaml') {
        fs.writeFileSync(output, fs.readFileSync(output, 'utf8').replaceAll(root, destination));
      }
    } else throw new Error('Unsupported dependency file type');
  }
  const modules = [path.join(root, 'node_modules'), ...fs.readdirSync(path.join(root, 'packages'))
    .map(name => path.join(root, 'packages', name, 'node_modules')).filter(file => fs.existsSync(file))];
  for (const source of modules) {
    if (!within(root, fs.realpathSync(source))) throw new Error('External dependency directory');
    copy(source, path.join(destination, path.relative(root, source)));
  }
  // Audit resolved chains too, not only individual relative link targets.
  function audit(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isSymbolicLink()) {
        try {
          if (!within(destination, fs.realpathSync(file))) throw new Error('External dependency link');
        } catch (error) {
          // Existing optional/deleted workspace packages can leave an internal
          // dangling link. Every lexical target was already checked above.
          if (error.code !== 'ENOENT') throw error;
        }
      }
      if (entry.isDirectory()) audit(file);
    }
  }
  audit(destination);
}
export function resolvePnpm(root, explicit, env = process.env) {
  const manager = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).packageManager;
  if (!/^pnpm@\d+\.\d+\.\d+$/.test(manager)) throw new Error('Expected an exact pnpm packageManager pin');
  const version = manager.slice(5);
  const candidates = explicit ? [path.resolve(explicit)] : [env.npm_execpath,
    path.join(env.COREPACK_HOME || path.join(os.homedir(), '.cache/node/corepack'), 'v1/pnpm', version, 'bin/pnpm.cjs')];
  for (const file of candidates.filter(Boolean)) {
    if (path.basename(file) !== 'pnpm.cjs' || !fs.existsSync(file)) continue;
    const metadata = JSON.parse(fs.readFileSync(path.resolve(path.dirname(file), '../package.json'), 'utf8'));
    if (metadata.name === 'pnpm' && metadata.version === version) return fs.realpathSync(file);
  }
  throw new Error(`No installed ${manager}; pass --pnpm /absolute/path/to/bin/pnpm.cjs (no install/download fallback)`);
}
export function isolatedEnvironment(root, config, node = process.execPath) {
  return {
    PATH: [path.join(root, 'bin'), path.dirname(node), '/usr/bin', '/bin', '/usr/sbin', '/sbin'].join(path.delimiter),
    HOME: path.join(root, 'home'), TMPDIR: path.join(root, 'tmp'), TMP: path.join(root, 'tmp'), TEMP: path.join(root, 'tmp'),
    XDG_CONFIG_HOME: path.join(root, 'home/.config'), XDG_CACHE_HOME: path.join(root, 'home/.cache'),
    LANG: 'C.UTF-8', TZ: 'UTC', CI: '1', COREPACK_ENABLE_NETWORK: '0',
    ZK_AGENT_ENFORCE_TEST_STORAGE: '1', ZK_AGENT_ISOLATION_CONFIG: config,
    NODE_OPTIONS: `--import=${pathToFileURL(path.join(root, 'guard.mjs')).href}`
  };
}
export function cliTestArguments(root = workspaceRoot) {
  const directory = 'packages/zk-agent-cli/tests';
  const files = fs.readdirSync(path.join(root, directory))
    .filter(name => !name.startsWith('.') && /\.test\.(?:mjs|ts)$/.test(name)).sort();
  if (!files.length) throw new Error('No CLI test files');
  return ['--import', './scripts/ensure-test-storage-isolation.mjs', '--import', 'tsx',
    '--test', '--test-concurrency=1', ...files.map(name => `${directory}/${name}`)];
}
export function validationSteps(suite) {
  const pnpm = args => ({ command: 'pnpm', args });
  const tests = {
    workspace: ['--workspace-concurrency=1', '-r', '--if-present', 'run', 'test'],
    cli: ['--filter', 'zk-agent-cli', 'test']
  };
  const serial = suite === 'cli-serial';
  if (!tests[suite] && !serial) throw new Error('Suite must be workspace, cli or cli-serial');
  const testSteps = serial ? [
    { id: 'core-build', ...pnpm(['--filter', '@zk-agent/agent-core', 'build']) },
    { id: 'cli-build', ...pnpm(['--filter', 'zk-agent-cli', 'build']) },
    { id: 'cli-tests', command: process.execPath, args: cliTestArguments() }
  ] : [{ id: `${suite}-tests`, ...pnpm(tests[suite]) }];
  const schedule = serial ? ['--workspace-concurrency=1', '-r', 'run'] : ['run'];
  return [{ id: 'release-script-tests', ...pnpm(['run', 'test:release-scripts']) }, ...testSteps,
    { id: 'typecheck', ...pnpm([...schedule, 'typecheck']) },
    { id: 'build', ...pnpm([...schedule, 'build']) },
    { id: 'cli-help', ...pnpm(['zk-agent', '--help']) },
    { id: 'doc-links', command: process.execPath, args: ['scripts/check-doc-links.mjs'] }];
}
function execute(step, cwd, env, log) {
  return new Promise(resolve => {
    const fd = fs.openSync(log, 'w');
    const child = spawn(step.command, step.args, { cwd, env, detached: true, stdio: ['ignore', fd, fd] });
    let interrupted = false;
    let finished = false;
    function stop() {
      interrupted = true;
      try { process.kill(-child.pid, 'SIGKILL'); } catch { /* Already exited. */ }
    }
    const timer = setTimeout(stop, 20 * 60 * 1000);
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    function finish(result) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      process.removeListener('SIGINT', stop);
      process.removeListener('SIGTERM', stop);
      // Do not leave background grandchildren alive while removing their HOME.
      try { process.kill(-child.pid, 'SIGKILL'); } catch { /* Group exited. */ }
      fs.closeSync(fd);
      resolve({ ...result, interrupted });
    }
    child.once('error', () => finish({ exitCode: null, error: 'SPAWN_FAILED' }));
    child.once('exit', (exitCode, signal) => finish({ exitCode, signal }));
  });
}
function readJsonLines(file) {
  return fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
}
function attributeEvents(events, processes) {
  const identities = new Map(processes.map(entry => [entry.pid, entry]));
  return events.map(event => {
    let identity = event;
    const visited = new Set();
    while (identity && !identity.testFile && !visited.has(identity.pid)) {
      visited.add(identity.pid);
      identity = identities.get(identity.ppid);
    }
    return { ...event, testOrigin: identity?.testFile };
  });
}
export async function runIsolatedRegression({ root = workspaceRoot, tempParent = os.tmpdir(), pnpm,
  suite = 'workspace', steps = validationSteps(suite) } = {}) {
  root = fs.realpathSync(root);
  tempParent = fs.realpathSync(tempParent);
  if (within(root, tempParent)) throw new Error('Temporary parent must be outside the source checkout');
  // Legacy dotenv searches ancestors. Check existence only, never read contents.
  for (let cursor = tempParent;; cursor = path.dirname(cursor)) {
    if (fs.existsSync(path.join(cursor, '.env'))) throw new Error('Temporary parent has a dotenv ancestor; choose another --temp-parent');
    if (cursor === path.dirname(cursor)) break;
  }
  const pnpmPath = resolvePnpm(root, pnpm);
  if (within(root, pnpmPath)) throw new Error('Use an installed pnpm.cjs outside the source checkout');
  const runRoot = fs.mkdtempSync(path.join(tempParent, 'zk-agent-regression-'));
  const workspace = path.join(runRoot, 'workspace');
  const report = { schemaVersion: 1, startedAt: new Date().toISOString(), suite, ok: false, steps: [], guardEvents: [], sourceUnchanged: false,
    limitations: ['Cooperative Node guard, not an OS sandbox; native code or children that strip NODE_OPTIONS are not contained.',
      'No live chain, real credential, release packaging, installed-host or B2B commercial acceptance.'] };
  let manifest;
  let stage = 'source-copy';
  try {
    for (const name of ['workspace', 'home', 'tmp', 'bin']) fs.mkdirSync(path.join(runRoot, name));
    manifest = copySource(root, workspace, sourceInputs(root));
    report.sourceFiles = Object.keys(manifest).length;
    json(path.join(runRoot, 'source-manifest.json'), manifest);
    stage = 'dependency-copy';
    copyDependencies(root, workspace);
    fs.copyFileSync(guardPath, path.join(runRoot, 'guard.mjs'));
    const configPath = path.join(runRoot, 'guard-config.json');
    const guardConfig = { workspace, disposableRoot: runRoot,
      events: path.join(runRoot, 'guard-events.jsonl'), processes: path.join(runRoot, 'guard-processes.jsonl'),
      forbiddenRoots: [root, path.join(os.homedir(), '.zk-agent')] };
    json(configPath, guardConfig);
    fs.writeFileSync(path.join(runRoot, 'guard-events.jsonl'), '');
    fs.writeFileSync(path.join(runRoot, 'guard-processes.jsonl'), '');
    // Invoke the already-installed implementation directly, never a Corepack shim.
    fs.writeFileSync(path.join(runRoot, 'bin/pnpm'), `#!${process.execPath}\nimport(${JSON.stringify(pathToFileURL(pnpmPath).href)});\n`, { mode: 0o700 });
    stage = 'execution';
    const env = isolatedEnvironment(runRoot, configPath);
    for (const step of steps) {
      if (!/^[a-z\d-]+$/.test(step.id)) throw new Error('Invalid phase ID');
      guardConfig.phase = step.id;
      json(configPath, guardConfig);
      const result = await execute(step, workspace, { ...env, ZK_AGENT_ISOLATION_PHASE: step.id }, path.join(runRoot, `${step.id}.log`));
      const events = attributeEvents(readJsonLines(path.join(runRoot, 'guard-events.jsonl')),
        readJsonLines(path.join(runRoot, 'guard-processes.jsonl')));
      report.steps.push({ id: step.id, ...result, guardEvents: events.filter(event => event.phase === step.id).length });
      report.guardEvents = events;
      if (result.exitCode !== 0 || events.length) break;
    }
    report.ok = report.steps.length === steps.length && report.steps.every(step => step.exitCode === 0) && !report.guardEvents.length;
  } catch (error) {
    if (typeof error.code === 'string' && /^[A-Z_]+$/.test(error.code)) report.systemErrorCode = error.code;
    // Don't echo arbitrary exception messages that might contain paths/credentials.
    report.error = 'ISOLATED_REGRESSION_FAILED_SETUP_OR_EXECUTION';
    report.failedStage = stage;
  } finally {
    try {
      report.sourceUnchanged = !!manifest &&
        JSON.stringify(sourceInputs(root)) === JSON.stringify(Object.keys(manifest)) &&
        Object.entries(manifest).every(([relative, digest]) => hash(regularFile(root, relative)) === digest);
      report.ok &&= report.sourceUnchanged;
    } catch { report.ok = false; }
    report.cleanupErrors = [];
    for (const name of ['workspace', 'home', 'tmp', 'bin']) {
      try { fs.rmSync(path.join(runRoot, name), { recursive: true, force: true }); }
      catch { report.cleanupErrors.push(name); }
    }
    report.disposableStateRemoved = !report.cleanupErrors.length;
    report.ok &&= report.disposableStateRemoved;
    report.finishedAt = new Date().toISOString();
    json(path.join(runRoot, 'report.json'), report);
  }
  return { ...report, reportDirectory: runRoot };
}

export function parseArgs(argv) {
  const options = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--') continue;
    if (arg === '--help') return { help: true };
    const name = { '--suite': 'suite', '--temp-parent': 'tempParent', '--pnpm': 'pnpm' }[arg];
    if (!name || !argv[index + 1] || argv[index + 1].startsWith('--')) throw new Error('Invalid isolated regression arguments');
    options[name] = argv[++index];
  }
  validationSteps(options.suite || 'workspace');
  return options;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (options.help) console.log('Usage: pnpm validate:isolated -- [--suite workspace|cli|cli-serial] [--temp-parent DIR] [--pnpm /installed/bin/pnpm.cjs]\nNo installs or live access. Logs/report retained; disposable state removed on handled completion (see report).');
    else {
      const result = await runIsolatedRegression(options);
      console.log(JSON.stringify(result, null, 2));
      process.exitCode = result.ok ? 0 : 1;
    }
  } catch (error) {
    console.log(JSON.stringify({ ok: false, error: error.message }));
    process.exitCode = 1;
  }
}
