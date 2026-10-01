import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { checkMarkdownLinks } from './check-doc-links.mjs';

function withTempWorkspace(run) {
  const rootPath = mkdtempSync(join(tmpdir(), 'zk-agent-doc-links-'));
  try {
    run(rootPath);
  } finally {
    rmSync(rootPath, { recursive: true, force: true });
  }
}

test('checkMarkdownLinks accepts existing relative markdown links and anchors', () => {
  withTempWorkspace((rootPath) => {
    const docsDir = join(rootPath, 'docs');
    const nestedDir = join(docsDir, 'nested');
    mkdirSync(nestedDir, { recursive: true });

    writeFileSync(
      join(rootPath, 'README.md'),
      ['# Root', '', '- [Guide](./docs/guide.md#first-section)', '- [Nested](./docs/nested/)'].join('\n')
    );
    writeFileSync(join(nestedDir, 'README.md'), '# Nested\n');
    writeFileSync(join(docsDir, 'guide.md'), ['# Guide', '', '## First Section', 'Body'].join('\n'));

    const errors = checkMarkdownLinks(rootPath);
    assert.deepEqual(errors, []);
  });
});

test('checkMarkdownLinks reports missing relative files', () => {
  withTempWorkspace((rootPath) => {
    writeFileSync(join(rootPath, 'README.md'), ['# Root', '', '- [Missing](./docs/missing.md)'].join('\n'));

    const errors = checkMarkdownLinks(rootPath);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /missing-path/);
    assert.match(errors[0], /docs\/missing\.md/);
  });
});

test('checkMarkdownLinks reports missing anchors', () => {
  withTempWorkspace((rootPath) => {
    const docsDir = join(rootPath, 'docs');
    mkdirSync(docsDir, { recursive: true });

    writeFileSync(join(rootPath, 'README.md'), ['# Root', '', '- [Guide](./docs/guide.md#missing-section)'].join('\n'));
    writeFileSync(join(docsDir, 'guide.md'), ['# Guide', '', '## First Section'].join('\n'));

    const errors = checkMarkdownLinks(rootPath);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /missing-anchor/);
    assert.match(errors[0], /guide\.md#missing-section/);
  });
});
