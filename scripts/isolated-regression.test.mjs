import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { cliTestArguments, copySource, isolatedEnvironment, isSourceInput, parseArgs, resolvePnpm,
  runIsolatedRegression, sourceInputs, validationSteps } from './isolated-regression.mjs';

const guard = fileURLToPath(new URL('./isolated-regression-guard.mjs', import.meta.url));
function fixture(run) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'zk-isolation-test-')));
  return Promise.resolve().then(() => run(root)).finally(() => fs.rmSync(root, { recursive: true, force: true }));
}
function write(root, relative, content) {
  const file = path.join(root, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}
function workspace(root) {
  const repo = path.join(root, 'repo');
  fs.mkdirSync(repo);
  execFileSync('git', ['init', '--quiet'], { cwd: repo });
  write(repo, 'package.json', JSON.stringify({ packageManager: 'pnpm@10.30.3' }));
  fs.mkdirSync(path.join(repo, 'node_modules'));
  fs.mkdirSync(path.join(repo, 'packages'));
  const pnpm = write(root, 'pnpm/bin/pnpm.cjs', '// synthetic installed pnpm fixture\n');
  write(root, 'pnpm/package.json', JSON.stringify({ name: 'pnpm', version: '10.30.3' }));
  return { repo, pnpm };
}
function guarded(root, code, extraConfig = {}) {
  fs.mkdirSync(path.join(root, 'workspace'), { recursive: true });
  const events = path.join(root, 'events.jsonl');
  write(root, 'guard.mjs', fs.readFileSync(guard));
  const config = write(root, 'config.json', JSON.stringify({ workspace: path.join(root, 'workspace'),
    disposableRoot: root, events, forbiddenRoots: [], ...extraConfig }));
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], {
    cwd: path.join(root, 'workspace'), encoding: 'utf8', timeout: 15000,
    env: { ...isolatedEnvironment(root, config), ZK_AGENT_ISOLATION_PHASE: 'synthetic' }
  });
  const entries = fs.existsSync(events) ? fs.readFileSync(events, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : [];
  return { result, entries };
}

test('source policy excludes credential/state/build files, keeps examples and code', () => {
  for (const relative of ['.env', '.env.local', '.npmrc', 'packages/a/.env.production',
    'packages/a/node_modules/key.json', 'packages/a/dist/a.js', '../key.json', '/etc/passwd',
    'packages/a/key.pem', 'wallets/a.json', '.zk-agent/store.json']) assert.equal(isSourceInput(relative), false, relative);
  for (const relative of ['.env.example', 'packages/a/.env.example', 'packages/a/src/keystore.ts',
    'scripts/isolated-regression.mjs', 'docs/guide.md']) assert.equal(isSourceInput(relative), true, relative);
});
test('git inventory includes new source and explicit public artifacts without ignored secrets', () => fixture(root => {
  const { repo } = workspace(root);
  write(repo, '.gitignore', '.env\nAGENTS.md\npackages/a/artifacts/\npackages/account-profiles/artifacts/\n');
  write(repo, '.env', 'SYNTHETIC_SECRET=do-not-copy');
  write(repo, 'AGENTS.md', '# Public rules');
  write(repo, 'packages/a/src/new.ts', 'export const value = 1;');
  write(repo, 'packages/account-profiles/artifacts/contract.json', '{}');
  const inputs = sourceInputs(repo);
  assert.ok(inputs.includes('AGENTS.md'));
  assert.ok(inputs.includes('packages/a/src/new.ts'));
  assert.ok(inputs.includes('packages/account-profiles/artifacts/contract.json'));
  assert.ok(!inputs.includes('.env'));
  const dest = path.join(root, 'copy');
  const manifest = copySource(repo, dest, inputs);
  assert.ok(manifest['packages/a/src/new.ts']);
  assert.ok(!fs.existsSync(path.join(dest, '.env')));
  write(dest, 'packages/a/src/new.ts', 'changed copy');
  assert.equal(fs.readFileSync(path.join(repo, 'packages/a/src/new.ts'), 'utf8'), 'export const value = 1;');
}));
test('source copier rejects file and directory symlink escapes before reading them', () => fixture(root => {
  const { repo } = workspace(root);
  const outside = write(root, 'private.txt', 'synthetic only');
  fs.symlinkSync(outside, path.join(repo, 'README.md'));
  assert.throws(() => copySource(repo, path.join(root, 'dest'), ['README.md']), /Unsafe source/);
  fs.mkdirSync(path.join(repo, 'packages/a'));
  fs.symlinkSync(root, path.join(repo, 'packages/a/src'));
  assert.throws(() => copySource(repo, path.join(root, 'dest'), ['packages/a/src/private.txt']), /Unsafe source/);
}));
test('environment is constructed, not inherited, and has no shared storage override', () => {
  const env = isolatedEnvironment('/synthetic', '/synthetic/config.json');
  assert.equal(env.HOME, '/synthetic/home');
  assert.equal(env.ZK_AGENT_ENFORCE_TEST_STORAGE, '1');
  for (const key of ['ZK_AGENT_STORAGE_DIR', 'PRIVATE_KEY', 'OPENAI_API_KEY', 'NODE_PATH', 'npm_config_userconfig', 'HTTP_PROXY']) {
    assert.equal(env[key], undefined);
  }
  assert.equal(env.COREPACK_ENABLE_NETWORK, '0');
});
test('pnpm requires exact installed version, no shim or network fallback', () => fixture(root => {
  const { repo, pnpm } = workspace(root);
  assert.equal(resolvePnpm(repo, pnpm), pnpm);
  write(root, 'pnpm/package.json', JSON.stringify({ name: 'pnpm', version: '0.0.0' }));
  assert.throws(() => resolvePnpm(repo, pnpm), /No installed pnpm@10.30.3/);
  assert.throws(() => resolvePnpm(repo, '/missing/pnpm'), /no install\/download fallback/);
}));
test('arguments and phase order are bounded, workspace tests run serial packages', () => {
  assert.deepEqual(parseArgs(['--', '--suite', 'cli']), { suite: 'cli' });
  assert.throws(() => parseArgs(['--suite', 'install']));
  assert.throws(() => parseArgs(['--pnpm']));
  assert.throws(() => parseArgs(['--unknown']));
  assert.deepEqual(validationSteps('workspace').map(step => step.id), ['release-script-tests', 'workspace-tests', 'typecheck', 'build', 'cli-help', 'doc-links']);
  assert.ok(validationSteps('workspace')[1].args.includes('--workspace-concurrency=1'));
});
test('guard allows loopback HTTP and temporary synthetic dotenv', () => fixture(root => {
  write(root, 'tmp/.env', 'SYNTHETIC=true');
  const { result, entries } = guarded(root, `
    import {createServer} from 'node:http'; import fs from 'node:fs';
    const server = createServer((req,res) => res.end('local'));
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const res = await fetch('http://127.0.0.1:' + server.address().port);
    if (await res.text() !== 'local') throw Error('local failed');
    fs.readFileSync(${JSON.stringify(path.join(root, 'tmp/.env'))});
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
  `);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(entries, []);
}));
for (const expression of [
  `net.connect({host:'external.invalid',port:443})`,
  `net.connect(443,'external.invalid')`,
  `net.connect('443','external.invalid')`,
  `new net.Socket().connect([{host:'external.invalid',port:443}])`,
  `tls.connect({host:'external.invalid',port:443})`
]) {
  test(`guard rejects and attributes external connection: ${expression}`, () => fixture(root => {
    const { result, entries } = guarded(root, `import net from 'node:net'; import tls from 'node:tls';
      try { ${expression}; } catch {} `);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(entries.length, 1);
    assert.equal(entries[0].host, 'external.invalid');
    assert.equal(entries[0].phase, 'synthetic');
    assert.equal(entries[0].kind, 'NON_LOOPBACK_CONNECT');
  }));
}
test('guard never logs URL-like hosts, inherited secrets or full argv', () => fixture(root => {
  const { result, entries } = guarded(root, `import net from 'node:net';
    try { net.connect({host:'user:synthetic-password@example.invalid/private',port:1}); } catch {}`);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(entries[0].host, '<redacted>');
  assert.doesNotMatch(JSON.stringify(entries), /synthetic-password|private|argv|NODE_OPTIONS/);
}));
test('guard covers sync/callback/promise/stream reads and file URLs', () => fixture(root => {
  const forbidden = write(root, 'original/.env', 'SYNTHETIC_SECRET');
  const { result, entries } = guarded(root, `import fs from 'node:fs'; import {readFileSync} from 'node:fs'; import {pathToFileURL} from 'node:url';
    const file = ${JSON.stringify(forbidden)};
    for (const read of [() => fs.readFileSync(file), () => readFileSync(pathToFileURL(file)),
      () => fs.readFile(file,()=>{}), () => fs.openSync(file,'r'), () => fs.open(file,'r',()=>{}),
      () => fs.createReadStream(file), () => fs.promises.readFile(file), () => fs.promises.open(file)]) {
      try { await read(); } catch {}
    }`, { forbiddenRoots: [path.dirname(forbidden)] });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(entries.length, 8);
  assert.ok(entries.every(event => event.kind === 'REAL_CREDENTIAL_ACCESS'));
  assert.doesNotMatch(JSON.stringify(entries), /SYNTHETIC_SECRET/);
}));
test('Node child inherits guard and blocked attempt is recorded even if caught', () => fixture(root => {
  const { result, entries } = guarded(root, `import {spawnSync} from 'node:child_process';
    const child = spawnSync(process.execPath, ['--input-type=module','-e',
      "import net from 'node:net'; try { net.connect({host:'child.invalid',port:1}); } catch {}"], {env:process.env});
    if(child.status !== 0) throw Error(child.stderr);`);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(entries.length, 1);
  assert.notEqual(entries[0].pid, result.pid);
  assert.equal(entries[0].host, 'child.invalid');
}));
test('runner cleans failed/caught-denial state, reports failure and preserves original source', () => fixture(async root => {
  const { repo, pnpm } = workspace(root);
  write(repo, 'scripts/probe.mjs', `import net from 'node:net'; import fs from 'node:fs';
    fs.writeFileSync('package.json', '{}');
    if (process.env.PRIVATE_KEY || process.env.ZK_AGENT_STORAGE_DIR) throw Error('inherited env');
    try {net.connect({host:'caught.invalid',port:1});} catch {}`);
  const before = fs.readFileSync(path.join(repo, 'package.json'), 'utf8');
  const report = await runIsolatedRegression({ root: repo, tempParent: root, pnpm,
    steps: [{ id: 'caught-denial', command: process.execPath, args: ['scripts/probe.mjs'] }] });
  assert.equal(report.ok, false);
  assert.equal(report.steps[0].exitCode, 0);
  assert.equal(report.guardEvents.length, 1);
  assert.equal(report.guardEvents[0].frames.some(frame => frame.includes('scripts/probe.mjs')), true);
  assert.equal(report.sourceUnchanged, true);
  assert.equal(fs.readFileSync(path.join(repo, 'package.json'), 'utf8'), before);
  for (const name of ['workspace', 'home', 'tmp', 'bin']) assert.ok(!fs.existsSync(path.join(report.reportDirectory, name)));
  assert.ok(fs.existsSync(path.join(report.reportDirectory, 'report.json')));
}));
test('runner success uses installed pnpm wrapper, isolates HOME and cleans state', () => fixture(async root => {
  const { repo, pnpm } = workspace(root);
  write(root, 'pnpm/bin/pnpm.cjs', `const fs=require('node:fs');
    if(!process.env.HOME.endsWith('/home') || process.env.ZK_AGENT_STORAGE_DIR) process.exit(9);
    fs.writeFileSync(process.env.HOME + '/synthetic-state', 'test'); console.log('installed fixture');`);
  const report = await runIsolatedRegression({ root: repo, tempParent: root, pnpm,
    steps: [{ id: 'installed-pnpm', command: 'pnpm', args: [] }] });
  assert.equal(report.ok, true, JSON.stringify(report));
  assert.equal(report.sourceUnchanged, true);
  assert.equal(report.disposableStateRemoved, true);
  assert.match(fs.readFileSync(path.join(report.reportDirectory, 'installed-pnpm.log'), 'utf8'), /installed fixture/);
}));
test('runner rejects escaping dependency symlinks, cleans setup failures', () => fixture(async root => {
  const { repo, pnpm } = workspace(root);
  fs.symlinkSync(root, path.join(repo, 'node_modules/escape'));
  const report = await runIsolatedRegression({ root: repo, tempParent: root, pnpm, steps: [] });
  assert.equal(report.ok, false);
  assert.equal(report.failedStage, 'dependency-copy');
  assert.equal(report.disposableStateRemoved, true);
}));
test('runner rejects dotenv ancestor and temp parent inside checkout', () => fixture(async root => {
  const { repo, pnpm } = workspace(root);
  await assert.rejects(runIsolatedRegression({ root: repo, tempParent: repo, pnpm }), /outside/);
  write(root, '.env', 'SYNTHETIC_ONLY');
  await assert.rejects(runIsolatedRegression({ root: repo, tempParent: root, pnpm }), /dotenv ancestor/);
}));

test('runner retains internal dangling dependency links without repairing/installing', () => fixture(async root => {
  const { repo, pnpm } = workspace(root);
  fs.symlinkSync('../packages/removed-optional-package', path.join(repo, 'node_modules/optional'));
  write(repo, 'scripts/probe.mjs', `import fs from 'node:fs';
    if(fs.readlinkSync('node_modules/optional') !== '../packages/removed-optional-package') process.exit(8);`);
  const report = await runIsolatedRegression({ root: repo, tempParent: root, pnpm,
    steps: [{ id: 'dangling-link', command: process.execPath, args: ['scripts/probe.mjs'] }] });
  assert.equal(report.ok, true, JSON.stringify(report));
}));
test('nonzero test exit stops later phases and removes disposable state', () => fixture(async root => {
  const { repo, pnpm } = workspace(root);
  const report = await runIsolatedRegression({ root: repo, tempParent: root, pnpm, steps: [
    { id: 'failure', command: process.execPath, args: ['-e', 'process.exit(7)'] },
    { id: 'must-not-run', command: process.execPath, args: ['-e', 'process.exit(0)'] }
  ] });
  assert.equal(report.ok, false);
  assert.equal(report.steps.length, 1);
  assert.equal(report.steps[0].exitCode, 7);
  assert.equal(report.sourceUnchanged, true);
  assert.equal(report.disposableStateRemoved, true);
}));

test('dependency copies cannot mutate the installed original files', () => fixture(async root => {
  const { repo, pnpm } = workspace(root);
  write(repo, 'node_modules/synthetic/package.json', '{"name":"synthetic"}');
  write(repo, 'scripts/probe.mjs', `import fs from 'node:fs'; fs.writeFileSync('node_modules/synthetic/package.json', '{}');`);
  const report = await runIsolatedRegression({ root: repo, tempParent: root, pnpm,
    steps: [{ id: 'dependency-copy', command: process.execPath, args: ['scripts/probe.mjs'] }] });
  assert.equal(report.ok, true);
  assert.equal(fs.readFileSync(path.join(repo, 'node_modules/synthetic/package.json'), 'utf8'), '{"name":"synthetic"}');
}));
test('source seals fail the result if an original synthetic input changes during execution', () => fixture(async root => {
  const { repo, pnpm } = workspace(root);
  const original = write(repo, 'README.md', '# Before');
  // Deliberately mutate only this disposable fixture, never the real checkout.
  // The Node read/network guard is not an OS write sandbox; the seal catches it.
  write(repo, 'scripts/probe.mjs', `import fs from 'node:fs'; fs.writeFileSync(${JSON.stringify(original)}, '# After');`);
  const report = await runIsolatedRegression({ root: repo, tempParent: root, pnpm,
    steps: [{ id: 'source-seal', command: process.execPath, args: ['scripts/probe.mjs'] }] });
  assert.equal(report.steps[0].exitCode, 0);
  assert.equal(report.sourceUnchanged, false);
  assert.equal(report.ok, false);
  assert.equal(report.disposableStateRemoved, true);
}));

test('guard ancestry attributes a CLI-like child to its owning test file', () => fixture(async root => {
  const { repo, pnpm } = workspace(root);
  write(repo, 'scripts/owner.test.mjs', `import {spawnSync} from 'node:child_process';
    spawnSync(process.execPath, ['-e', "try {require('node:net').connect({host:'ancestry.invalid',port:1})} catch {}"], {env:process.env});`);
  const report = await runIsolatedRegression({ root: repo, tempParent: root, pnpm,
    steps: [{ id: 'ancestry', command: process.execPath, args: ['scripts/owner.test.mjs'] }] });
  assert.equal(report.steps[0].exitCode, 0);
  assert.equal(report.ok, false);
  assert.equal(report.guardEvents[0].testOrigin, 'scripts/owner.test.mjs');
  assert.ok(report.guardEvents[0].ppid);
}));

test('source inventory seal also detects newly added synthetic source files', () => fixture(async root => {
  const { repo, pnpm } = workspace(root);
  write(repo, 'scripts/probe.mjs', `import fs from 'node:fs';
    fs.writeFileSync(${JSON.stringify(path.join(repo, 'scripts/added.mjs'))}, '// synthetic addition');`);
  const report = await runIsolatedRegression({ root: repo, tempParent: root, pnpm,
    steps: [{ id: 'inventory-seal', command: process.execPath, args: ['scripts/probe.mjs'] }] });
  assert.equal(report.steps[0].exitCode, 0);
  assert.equal(report.sourceUnchanged, false);
  assert.equal(report.ok, false);
}));

test('minimal-env workers retaining only NODE_OPTIONS still inherit guard config and phase', () => fixture(async root => {
  const { repo, pnpm } = workspace(root);
  write(repo, 'scripts/owner.test.mjs', `import {spawnSync} from 'node:child_process';
    const child = spawnSync(process.execPath, ['-e', "try {require('node:net').connect({host:'minimal.invalid',port:1})} catch {}"],
      {env:{PATH:process.env.PATH, HOME:process.env.HOME, NODE_OPTIONS:process.env.NODE_OPTIONS}});
    if(child.status !== 0) {process.stderr.write(child.stderr);process.exit(8);}`);
  const report = await runIsolatedRegression({ root: repo, tempParent: root, pnpm,
    steps: [{ id: 'minimal-worker', command: process.execPath, args: ['scripts/owner.test.mjs'] }] });
  assert.equal(report.steps[0].exitCode, 0, JSON.stringify(report));
  assert.equal(report.steps[0].guardEvents, 1);
  assert.equal(report.guardEvents[0].host, 'minimal.invalid');
  assert.equal(report.guardEvents[0].phase, 'minimal-worker');
  assert.equal(report.guardEvents[0].testOrigin, 'scripts/owner.test.mjs');
  assert.equal(report.ok, false);
}));

test('serial CLI profile preserves every existing test glob and only changes file/package scheduling', () => fixture(root => {
  write(root, 'packages/zk-agent-cli/tests/a.test.mjs', '');
  write(root, 'packages/zk-agent-cli/tests/b.test.ts', '');
  write(root, 'packages/zk-agent-cli/tests/pty.integration.ts', '');
  write(root, 'packages/zk-agent-cli/tests/helper.mjs', '');
  const args = cliTestArguments(root);
  assert.ok(args.includes('--test-concurrency=1'));
  assert.deepEqual(args.filter(arg => arg.startsWith('packages/')), [
    'packages/zk-agent-cli/tests/a.test.mjs', 'packages/zk-agent-cli/tests/b.test.ts'
  ]);
  const steps = validationSteps('cli-serial');
  assert.deepEqual(steps.map(step => step.id), ['release-script-tests', 'core-build', 'cli-build',
    'cli-tests', 'typecheck', 'build', 'cli-help', 'doc-links']);
  assert.deepEqual(steps.find(step => step.id === 'typecheck').args,
    ['--workspace-concurrency=1', '-r', 'run', 'typecheck']);
  assert.equal(parseArgs(['--suite', 'cli-serial']).suite, 'cli-serial');
}));
