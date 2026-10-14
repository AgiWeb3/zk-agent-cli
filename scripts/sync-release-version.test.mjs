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
