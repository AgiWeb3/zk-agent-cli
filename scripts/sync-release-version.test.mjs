import assert from 'node:assert/strict';
import test from 'node:test';

import { releaseNotesRelativePath } from './release-doc-paths.mjs';
import {
  syncProjectStateVersionText,
  syncPlansVersionText,
  syncReadmeVersionText
} from './sync-release-version.mjs';

test('syncReadmeVersionText updates the current public stage line', () => {
  const input = [
    '# zk-agent-cli',
    '',
    'Current public stage: `0.1.0-rc.2`.',
    '',
    `- release notes live in [CHANGELOG.md](./CHANGELOG.md) and [${releaseNotesRelativePath('0.1.0-rc.2')}](${releaseNotesRelativePath('0.1.0-rc.2', { dotSlash: true })})`
  ].join('\n');

  const output = syncReadmeVersionText(input, {
    version: '0.1.0-rc.3',
    latestTag: '0.1.0-rc.3',
    betaTag: '0.1.0-beta.11',
    date: '2026-09-05'
  });

  assert.match(output, /Current public stage: `0\.1\.0-rc\.3`\./);
  assert.match(
    output,
    new RegExp(`\\[${releaseNotesRelativePath('0.1.0-rc.3').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\]`)
  );
});

test('syncPlansVersionText keeps semantic release stage instead of full version', () => {
  const input = [
    '# zk-agent-cli Plan',
    '',
    '## Current stage',
    '',
    '- release stage: `rc`'
  ].join('\n');

  const output = syncPlansVersionText(input, '0.1.0-rc.3');

  assert.match(output, /- release stage: `rc`/);
  assert.doesNotMatch(output, /- release stage: `0\.1\.0-rc\.3`/);
});

test('syncProjectStateVersionText updates the stable release line', () => {
  const input = [
    '# zk-agent-cli Project State',
    '',
    '## Snapshot',
    '',
    '- updated: `2026-10-08`',
    '- current stable release: `1.0.0`'
  ].join('\n');

  const output = syncProjectStateVersionText(input, {
    version: '1.0.1',
    date: '2026-10-10',
    pluginCacheVersion: '1.0.1'
  });

  assert.match(output, /- updated: `2026-10-10`/);
  assert.match(output, /- current stable release: `1\.0\.1`/);
});

test('unpublished README preparation preserves public version, tags and publication date', () => {
  const original = 'Current public stage: `1.1.0`.\n\n- that release was published on `2026-10-20`\n- `latest -> 1.1.0`\n';
  const options = { version: '2.0.0-beta.1', date: '2026-12-26', unpublished: true };
  const prepared = syncReadmeVersionText(original, options);
  assert.match(prepared, /Current public stage: `1\.1\.0`\./);
  assert.match(prepared, /Prepared candidate: `2\.0\.0-beta\.1` \(unpublished\)\./);
  assert.match(prepared, /published on `2026-10-20`/);
  assert.match(prepared, /`latest -> 1\.1\.0`/);
  assert.equal(syncReadmeVersionText(prepared, options), prepared);
  assert.match(syncReadmeVersionText(prepared, { ...options, version: '2.0.0-beta.2' }), /Prepared candidate: `2\.0\.0-beta\.2`/);
});

test('unpublished state keeps stable and package stages distinct without claiming cache installation', () => {
  const original = '- updated: `2026-10-20`\n- current stable release: `1.1.0`\n- cache: `<operator-cache>/personal/zk-agent-cli/1.1.0`,\n';
  const options = { version: '2.0.0-beta.1', date: '2026-12-26', unpublished: true };
  const prepared = syncProjectStateVersionText(original, options);
  assert.match(prepared, /current stable release: `1\.1\.0`/);
  assert.match(prepared, /package stage: `2\.0\.0-beta\.1`/);
  assert.match(prepared, /zk-agent-cli\/1\.1\.0/);
  assert.equal(syncProjectStateVersionText(prepared, options), prepared);
  const published = syncProjectStateVersionText(prepared, { version: '2.0.0', date: '2027-01-01' });
  assert.match(published, /current stable release: `2\.0\.0`/);
  assert.doesNotMatch(published, /- package stage:/);
});

test('unpublished preparation refuses duplicate candidate metadata', () => {
  assert.throws(() => syncReadmeVersionText('Current public stage: `1.1.0`.\nPrepared candidate: `a` (unpublished).\nPrepared candidate: `b` (unpublished).', { version: '2.0.0-beta.1', unpublished: true }), /expected exactly 1 match/);
});

test('actual unpublished sync keeps shipped history unchanged, is idempotent and rejects tag overrides before writes', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { spawnSync } = await import('node:child_process');
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'zk-unpublished-sync-')));
  const write = (name, value) => { const file = path.join(root, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, value); };
  const read = name => fs.readFileSync(path.join(root, name), 'utf8');
  try {
    for (const name of ['sync-release-version.mjs', 'release-doc-paths.mjs']) write(`scripts/${name}`, fs.readFileSync(new URL(name, import.meta.url)));
    for (const name of ['package.json', 'packages/zk-agent-cli/package.json', '.codex-plugin/plugin.json']) write(name, JSON.stringify({ version: '1.1.0' }));
    write('README.md', 'Current public stage: `1.1.0`. This is a repository release label,\nnot a live registry lookup.\n');
    write('PLANS.md', '- release stage: `stable`\n');
    write('PROJECT_STATE.md', '- updated: `2026-10-20`\n- current stable release: `1.1.0`\n');
    const gate = '# npm Release Gate\n\n`npm view zk-agent-cli@latest version -> 1.1.0`\n';
    write('docs/11-npm-release-gate.md', gate);
    const changelog = '# Changelog\n\n## Current Release\n<!-- release-current:start -->\n- version: `1.1.0`\n<!-- release-current:end -->\n\n## History\n<!-- release-history:start -->\n- `1.1.0`\n<!-- release-history:end -->\n';
    write('CHANGELOG.md', changelog);
    const run = extra => spawnSync(process.execPath, [path.join(root, 'scripts/sync-release-version.mjs'), '--version', '2.0.0-beta.1', '--date', '2026-12-26', '--unpublished', ...extra], { cwd: root, encoding: 'utf8' });
    const first = run([]); assert.equal(first.status, 0, first.stderr);
    for (const name of ['package.json', 'packages/zk-agent-cli/package.json', '.codex-plugin/plugin.json']) assert.equal(JSON.parse(read(name)).version, '2.0.0-beta.1');
    assert.equal(JSON.parse(read('packages/zk-agent-cli/package.json')).publishConfig.tag, 'beta');
    assert.match(read('README.md'), /Current public stage: `1\.1\.0`/);
    assert.match(read('README.md'), /release label,\nnot a live registry lookup\.\n\nPrepared candidate:/);
    assert.match(read('PROJECT_STATE.md'), /current stable release: `1\.1\.0`/);
    assert.match(read('PROJECT_STATE.md'), /package stage: `2\.0\.0-beta\.1`/);
    assert.match(read('docs/11-npm-release-gate.md'), /npm view zk-agent-cli@latest version -> 1\.1\.0/);
    for (const marker of ['current', 'history']) {
      const re = new RegExp(`<!-- release-${marker}:start -->([\\s\\S]*?)<!-- release-${marker}:end -->`);
      assert.equal(read('CHANGELOG.md').match(re)[0], changelog.match(re)[0]);
    }
    const notes = 'docs/history/releases/2.0.0-beta.1.md';
    assert.match(read(notes), /Publication status: `unpublished`/);
    assert.match(read(notes), /Release date: `TBD`/);
    assert.doesNotMatch(read(notes), /- `(?:latest|beta|rc) -> /);
    assert.doesNotMatch(first.stdout, /latest tag:|plugin cache version:/);
    const paths = ['README.md', 'PROJECT_STATE.md', 'CHANGELOG.md', notes, 'docs/11-npm-release-gate.md', 'package.json'];
    const snapshot = paths.map(read); assert.equal(run([]).status, 0); assert.deepEqual(paths.map(read), snapshot);
    for (const flag of ['--latest-tag', '--beta-tag', '--rc-tag', '--plugin-cache-version']) {
      const refused = run(['--version', '2.0.0-beta.9', flag, '9.0.0']); assert.notEqual(refused.status, 0);
      assert.match(refused.stderr, /cannot assign registry tags/); assert.deepEqual(paths.map(read), snapshot);
    }
    // Exercise the real supported wrapper; only commit-log drafting is stubbed.
    for (const name of ['release-prepare.mjs', 'release-git-state.mjs']) write(`scripts/${name}`, fs.readFileSync(new URL(name, import.meta.url)));
    write('scripts/release-notes-draft.mjs', "import fs from 'node:fs'; fs.writeFileSync('draft-args.json', JSON.stringify(process.argv.slice(2)));");
    const init = spawnSync('git', ['init', '-q'], { cwd: root, encoding: 'utf8' }); assert.equal(init.status, 0, init.stderr);
    const wrapper = spawnSync(process.execPath, [path.join(root, 'scripts/release-prepare.mjs'), '--version', '2.0.0-beta.2', '--from', 'HEAD', '--date', '2026-12-26', '--unpublished', '--allow-dirty'], { cwd: root, encoding: 'utf8' });
    assert.equal(wrapper.status, 0, wrapper.stderr);
    assert.match(read('README.md'), /Current public stage: `1\.1\.0`/);
    assert.match(read('README.md'), /Prepared candidate: `2\.0\.0-beta\.2`/);
    assert.match(read('docs/history/releases/2.0.0-beta.2.md'), /Publication status: `unpublished`/);
    assert.deepEqual(JSON.parse(read('draft-args.json')), ['--from', 'HEAD', '--to', 'HEAD', '--version', '2.0.0-beta.2', '--apply']);
    // The existing explicit published-reference mode remains usable after preparation.
    const promoted = spawnSync(process.execPath, [path.join(root, 'scripts/sync-release-version.mjs'), '--version', '2.0.0-beta.2', '--date', '2026-12-26'], { cwd: root, encoding: 'utf8' });
    assert.equal(promoted.status, 0, promoted.stderr);
    assert.doesNotMatch(read('README.md'), /Prepared candidate:/);
    assert.doesNotMatch(read('CHANGELOG.md'), /release-prepared:|Prepared Candidate/);
    assert.doesNotMatch(read('PROJECT_STATE.md'), /- package stage:/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
