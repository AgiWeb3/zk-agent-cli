import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { writeLocalFileDurably } from '../src/local-file-persistence.js';

async function temporary(run: (directory: string) => Promise<void> | void) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-agent-persistence-'));
  try { await run(directory); } finally { fs.rmSync(directory, { recursive: true, force: true }); }
}

test('exclusive publication never replaces a complete existing file', async () => temporary((directory) => {
  const file = path.join(directory, 'record');
  assert.equal(writeLocalFileDurably(file, 'original', { exclusive: true }), true);
  assert.equal(writeLocalFileDurably(file, 'replacement', { exclusive: true }), false);
  assert.equal(fs.readFileSync(file, 'utf8'), 'original');
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.deepEqual(fs.readdirSync(directory), ['record']);
}));

test('replacement publishes a complete file and cleans temporary files', async () => temporary((directory) => {
  const file = path.join(directory, 'record');
  writeLocalFileDurably(file, 'old');
  writeLocalFileDurably(file, 'new');
  assert.equal(fs.readFileSync(file, 'utf8'), 'new');
  assert.deepEqual(fs.readdirSync(directory), ['record']);
}));

for (const operation of ['writeFileSync', 'fsyncSync', 'renameSync', 'linkSync'] as const) {
  test(`${operation} failure never truncates an existing record`, async (t) => temporary((directory) => {
    const file = path.join(directory, 'record');
    writeLocalFileDurably(file, 'old');
    const mocked = t.mock.method(fs, operation, () => { throw new Error('injected IO failure'); });
    try {
      assert.throws(() => writeLocalFileDurably(file, 'new', { exclusive: operation === 'linkSync' }), /injected/);
    } finally { mocked.mock.restore(); }
    assert.equal(fs.readFileSync(file, 'utf8'), 'old');
    assert.deepEqual(fs.readdirSync(directory), ['record']);
  }));
}

test('directory flush failure after replacement is an error, even if the new file exists', async (t) => temporary((directory) => {
  const file = path.join(directory, 'record');
  writeLocalFileDurably(file, 'old');
  const original = fs.fsyncSync;
  let calls = 0;
  const mocked = t.mock.method(fs, 'fsyncSync', (fd: number) => {
    if (++calls === 2) throw new Error('injected directory flush failure');
    return original(fd);
  });
  try { assert.throws(() => writeLocalFileDurably(file, 'new'), /directory flush/); }
  finally { mocked.mock.restore(); }
  assert.equal(fs.readFileSync(file, 'utf8'), 'new');
  assert.deepEqual(fs.readdirSync(directory), ['record']);
}));

test('legacy exclusive initialization can avoid requiring directory-fsync support', async (t) => temporary((directory) => {
  const original = fs.fsyncSync;
  let calls = 0;
  const mocked = t.mock.method(fs, 'fsyncSync', (fd: number) => {
    calls++;
    if (fs.fstatSync(fd).isDirectory()) throw new Error('Directory flush is unavailable');
    return original(fd);
  });
  try { assert.equal(writeLocalFileDurably(path.join(directory, 'key'), 'mock-key', {
    exclusive: true, flushDirectory: false
  }), true); } finally { mocked.mock.restore(); }
  assert.equal(calls, 1);
}));
