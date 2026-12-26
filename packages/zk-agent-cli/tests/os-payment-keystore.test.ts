import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { Wallet } from 'ethers';
import { AgentError } from '@zk-agent/agent-core';

import { importOsPaymentSigner, showOsPaymentSigner, unlockOsPaymentSigner } from '../src/lib/os-payment-keystore.js';
import { osSignerPath, readOsOperatorFile } from '../src/lib/os-payment-files.js';
import type { OperatorTerminal } from '../src/lib/operator-terminal.js';
import { withEvaluationStorage, withoutEvaluationNetwork } from '../../agent-tools/evals/workflow-fixture.mjs';

const passphrase = 'SYNTHETIC-only-keystore-passphrase-2026';
function terminal(answers: string[], interactive = true): OperatorTerminal {
  return { assertInteractive() { if (!interactive) throw Object.assign(new Error('Synthetic non-TTY'), { code: 'OS_PAYMENT_TERMINAL_REQUIRED' }); },
    async readSecret() { assert.ok(answers.length, 'Unexpected secret prompt'); return answers.shift()!; },
    async approve() { assert.fail('Keystore operations never approve payments'); } };
}
function storage() { return process.env.ZK_AGENT_STORAGE_DIR!; }

test('password Keystore import/unlock is isolated, exclusive, one-signature and contains no plaintext credentials', async () => {
  await withoutEvaluationNetwork(async (network: { attempts: number }) => withEvaluationStorage(async () => {
    const wallet = Wallet.createRandom();
    const result = await importOsPaymentSigner('test-only', terminal([wallet.privateKey, passphrase, passphrase]));
    assert.equal(result.address, wallet.address); assert.equal(result.passwordStored, false);
    const file = osSignerPath('test-only'), original = fs.readFileSync(file, 'utf8');
    assert.equal(fs.statSync(storage()).mode & 0o777, 0o700);
    assert.equal(fs.statSync(path.dirname(file)).mode & 0o777, 0o700);
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
    assert.ok(!original.includes(wallet.privateKey.slice(2))); assert.ok(!original.includes(passphrase));
    assert.ok(!JSON.stringify(result).includes(wallet.privateKey));
    assert.equal(fs.existsSync(path.join(storage(), '.encryption-key')), false);
    assert.deepEqual(showOsPaymentSigner('test-only'), { name: 'test-only', address: wallet.address,
      format: 'password-encrypted-json-keystore', passwordStored: false });
    await assert.rejects(unlockOsPaymentSigner('test-only', terminal(['incorrect-synthetic-passphrase'])), { code: 'OS_PAYMENT_KEYSTORE_UNLOCK_FAILED' });
    assert.equal(fs.readFileSync(file, 'utf8'), original);
    const handle = await unlockOsPaymentSigner('test-only', terminal([passphrase]));
    assert.equal(await handle.signer.getAddress(), wallet.address);
    const tx = { type: 2, chainId: 8022833, nonce: 0, to: `0x${'22'.repeat(20)}`, value: 1n,
      gasLimit: 21000n, maxFeePerGas: 1000000000n, maxPriorityFeePerGas: 1n };
    assert.match(await handle.signer.signTransaction(tx), /^0x02/);
    await assert.rejects(handle.signer.signTransaction(tx), { code: 'OS_PAYMENT_SIGNER_CLOSED' });
    handle.dispose();
    await assert.rejects(importOsPaymentSigner('test-only', terminal([wallet.privateKey, passphrase, passphrase])), { code: 'OS_PAYMENT_SIGNER_EXISTS' });
    assert.equal(fs.readFileSync(file, 'utf8'), original);
    assert.deepEqual(fs.readdirSync(storage()), ['os-signers']);
    assert.equal(network.attempts, 0);
  }));
});
for (const scenario of ['short', 'mismatch', 'invalid-key', 'invalid-name', 'non-tty'] as const) {
  test(`Keystore ${scenario} rejects without storage initialization or secret errors`, async () => withEvaluationStorage(async () => {
    const wallet = Wallet.createRandom();
    const answers = scenario === 'invalid-key' ? ['not-a-key-SYNTHETIC'] :
      [wallet.privateKey, scenario === 'short' ? 'short' : passphrase, 'different-synthetic-confirmation'];
    await assert.rejects(importOsPaymentSigner(scenario === 'invalid-name' ? '../escape' : 'safe', terminal(answers, scenario !== 'non-tty')), (error: Error) => {
      assert.ok(!String(error).includes(wallet.privateKey)); assert.ok(!String(error).includes(passphrase)); return true;
    });
    assert.equal(fs.existsSync(storage()), false);
  }));
}
for (const scenario of ['directory-mode', 'file-mode', 'symlink-directory', 'symlink-root', 'symlink-file', 'hardlink-file', 'oversized', 'directory-file', 'malformed'] as const) {
  test(`Keystore/file safety rejects ${scenario} without repair or fallback`, async () => withEvaluationStorage(async (home: string) => {
    const file = osSignerPath('safe', true), dir = path.dirname(file);
    fs.writeFileSync(file, '{}', { mode: 0o600 });
    if (scenario === 'directory-mode') fs.chmodSync(dir, 0o755);
    if (scenario === 'file-mode') fs.chmodSync(file, 0o644);
    if (scenario === 'symlink-directory' || scenario === 'symlink-root') {
      const target = scenario === 'symlink-root' ? storage() : dir, backup = path.join(home, 'elsewhere');
      fs.renameSync(target, backup); fs.symlinkSync(backup, target);
    }
    if (scenario === 'symlink-file') { fs.renameSync(file, `${file}.original`); fs.symlinkSync(`${file}.original`, file); }
    if (scenario === 'hardlink-file') fs.linkSync(file, `${file}.alias`);
    if (scenario === 'oversized') fs.writeFileSync(file, 'x'.repeat(65_537));
    if (scenario === 'directory-file') { fs.unlinkSync(file); fs.mkdirSync(file, { mode: 0o700 }); }
    assert.throws(() => showOsPaymentSigner('safe'));
    assert.equal(fs.existsSync(path.join(storage(), '.encryption-key')), false);
  }));
}
test('public config reader permits owned 0644 but rejects writable files', async () => withEvaluationStorage(async (home: string) => {
  const file = path.join(home, 'config.json'); fs.writeFileSync(file, '{}', { mode: 0o644 });
  assert.equal(readOsOperatorFile(file), '{}');
  fs.chmodSync(file, 0o666); assert.throws(() => readOsOperatorFile(file), { code: 'OS_PAYMENT_STORAGE_UNSAFE' });
}));

test('opened file with a different owner is rejected before any content is read', async (context) => withEvaluationStorage(async (home: string) => {
  const file = path.join(home, 'owned.json'); fs.writeFileSync(file, '{}', { mode: 0o600 });
  const original = fs.fstatSync;
  const mocked = context.mock.method(fs, 'fstatSync', (fd: number) => {
    const stat = original(fd); return Object.assign(stat, { uid: stat.uid + 1 });
  });
  try { assert.throws(() => readOsOperatorFile(file, true), { code: 'OS_PAYMENT_STORAGE_UNSAFE' }); }
  finally { mocked.mock.restore(); }
}));

for (const code of ['OS_PAYMENT_INPUT_CANCELLED', 'OS_PAYMENT_TERMINAL_FAILED']) {
  test(`Keystore unlock preserves ${code} before decryption without changing signer storage`, async () => withEvaluationStorage(async () => {
    const wallet = Wallet.createRandom();
    await importOsPaymentSigner('cancel-only', terminal([wallet.privateKey, passphrase, passphrase]));
    const file = osSignerPath('cancel-only'), original = fs.readFileSync(file, 'utf8');
    const cancelled = terminal([]);
    cancelled.readSecret = async () => { throw new AgentError(code, 'Synthetic terminal interruption.'); };
    await assert.rejects(unlockOsPaymentSigner('cancel-only', cancelled), { code });
    assert.equal(fs.readFileSync(file, 'utf8'), original);
    assert.equal(fs.existsSync(path.join(storage(), '.encryption-key')), false);
  }));
}
