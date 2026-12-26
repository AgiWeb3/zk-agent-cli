import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { withEvaluationStorage } from '../../agent-tools/evals/workflow-fixture.mjs';
import { snapshotFiles, assertFilesUnchanged } from '../../agent-tools/tests/fixtures/workflow-reconciliation.mjs';
import { acceptanceFixture } from './fixtures/os-payment-acceptance.js';

const entry = fileURLToPath(new URL('../dist/index.js', import.meta.url));
const host = fileURLToPath(new URL('../scripts/os-payment-acceptance.ts', import.meta.url));
const preload = fileURLToPath(new URL('./fixtures/os-payment-preload.mjs', import.meta.url));
const driver = fileURLToPath(new URL('./fixtures/os-payment-pty.py', import.meta.url));
const tsx = createRequire(import.meta.url).resolve('tsx');
const importSteps = [
  { prompt: 'Dedicated TEST EOA private key (hidden; never use your main wallet): ', answer: 'privateKey' },
  { prompt: 'New independent Keystore passphrase (at least 16 characters, hidden): ', answer: 'passphrase' },
  { prompt: 'Confirm Keystore passphrase (hidden): ', answer: 'passphrase' }
];
const approval = { prompt: '(hidden input; anything else cancels): ', answer: 'approval' };
const unlock = { prompt: 'Unlock this OS signer for ONE approved payment (hidden): ', answer: 'passphrase' };
interface Step { prompt: string; answer?: string; action?: string }
interface Event { kind: string; method?: string; queryHash?: string }
interface Trace { events: Event[]; submitted?: { hash: string } }

for (const outcome of ['matching-ack', 'decline', 'wrong-password', 'ctrl-c', 'sigterm', 'non-tty', 'budget']) {
  test(`one-shot host actual POSIX PTY: ${outcome}, cold recovery/replay boundary`, async () => withEvaluationStorage(async (home: string) => {
    const f = await acceptanceFixture(home);
    if (outcome === 'budget') f.raw.maxReadRpcAttempts = 1;
    const seal = f.inspect().seal;
    const passphrase = 'SYNTHETIC-only-acceptance-passphrase';
    const planFile = path.join(home, 'plan.json'), fixtureFile = path.join(home, 'synthetic-only.json'), traceFile = path.join(home, 'trace.json');
    fs.writeFileSync(planFile, JSON.stringify(f.raw), { mode: 0o600 });
    fs.writeFileSync(path.join(home, '.env'), 'SYNTHETIC_MUST_NOT_BE_READ=true\n', { mode: 0o600 });
    fs.writeFileSync(fixtureFile, JSON.stringify({ privateKey: f.wallet.privateKey, passphrase, sender: f.wallet.address,
      recipient: f.start.goal.to, rpcUrl: f.config.rpcUrl, lostAck: false, killAfterBroadcast: false,
      token: { address: f.start.goal.tokenAddress, code: '0x60006000', amountBaseUnits: '1250000' } }), { mode: 0o600 });
    function run(command: string[], steps?: Step[]) {
      const traceBefore = fs.existsSync(traceFile) ? (JSON.parse(fs.readFileSync(traceFile, 'utf8')) as Trace).events.length : 0;
      const env = { ...process.env, HOME: home, TEST_OS_FIXTURE: fixtureFile, TEST_OS_TRACE: traceFile, TEST_OS_TTY: '0' };
      const child = steps ? spawnSync('python3', [driver], { cwd: home, env, encoding: 'utf8', timeout: 45_000,
        input: JSON.stringify({ command, cwd: home, steps }) }) :
        spawnSync(command[0], command.slice(1), { cwd: home, env, encoding: 'utf8', timeout: 30_000 });
      assert.equal(child.error, undefined, 'Explicit PTY acceptance requires POSIX/Python3');
      for (const secret of [f.wallet.privateKey, f.wallet.privateKey.slice(2), passphrase]) assert.ok(!(child.stdout + child.stderr).includes(secret));
      const pty = steps ? JSON.parse(child.stdout) : undefined;
      if (steps) {
        assert.equal(child.status, 0, `PTY driver failed: ${pty.error ?? 'unknown'}`);
        assert.equal(pty.promptsMatched, steps.length);
        assert.ok(pty.hiddenRawModeChecks.every((v: boolean) => v));
        assert.equal(pty.terminalRestored, true); assert.equal(pty.syntheticSecretLeaks, false);
      }
      const payload = JSON.parse(pty ? pty.stdout : child.stdout);
      assert.equal(pty ? pty.exitCode : child.status, payload.ok ? 0 : 1);
      const trace = JSON.parse(fs.readFileSync(traceFile, 'utf8')) as Trace;
      assert.equal(trace.events.some(e => ['dotenv-read', 'real-network'].includes(e.kind)), false);
      return { payload, trace, events: trace.events.slice(traceBefore) };
    }
    const cli = (args: string[]) => [process.execPath, '--import', preload, entry, '--json', 'workflow', ...args];
    const hostCommand = (phase: string, claimedSeal = seal) => [process.execPath, '--import', tsx, '--import', preload, host, phase, '--plan', planFile,
      ...(phase === 'inspect' ? [] : ['--seal', claimedSeal])];
    assert.equal(run(cli(['evm-signer', 'import', '--name', f.config.signerName]), importSteps).payload.address, f.wallet.address);
    const before = snapshotFiles();
    const inspected = run(hostCommand('inspect'));
    assert.equal(inspected.payload.seal, seal); assert.equal(inspected.events.some(e => ['rpc', 'signer-file-read'].includes(e.kind)), false);
    assertFilesUnchanged(before); assert.equal(fs.existsSync(f.raw.auditDirectory), false);
    const mismatch = run(hostCommand('submit', '0'.repeat(64)));
    assert.equal(mismatch.payload.code, 'ACCEPTANCE_SEAL_MISMATCH'); assert.equal(mismatch.events.some(e => ['rpc', 'signer-file-read'].includes(e.kind)), false);
    let steps: Step[] | undefined = [approval, unlock];
    if (outcome === 'decline') steps = [{ ...approval, answer: 'decline' }];
    if (outcome === 'wrong-password') steps = [approval, { ...unlock, answer: 'wrongPassword' }];
    if (['ctrl-c', 'sigterm'].includes(outcome)) steps = [approval, { prompt: unlock.prompt, action: outcome }];
    if (outcome === 'non-tty') steps = undefined;
    if (outcome === 'budget') steps = [];
    const submitted = run(hostCommand('submit'), steps);
    assert.equal(submitted.payload.faultInjected, outcome === 'matching-ack');
    assert.equal(submitted.payload.counts.signatures, outcome === 'matching-ack' ? 1 : 0);
    assert.equal(submitted.payload.counts.broadcasts, outcome === 'matching-ack' ? 1 : 0);
    assert.equal(submitted.events.filter(e => e.method === 'eth_sendRawTransaction').length, outcome === 'matching-ack' ? 1 : 0);
    if (['ctrl-c', 'sigterm'].includes(outcome)) assert.equal(submitted.payload.code, 'OS_PAYMENT_INPUT_CANCELLED');
    if (outcome === 'wrong-password') assert.equal(submitted.payload.code, 'OS_PAYMENT_KEYSTORE_UNLOCK_FAILED');
    if (outcome === 'non-tty') assert.equal(submitted.payload.code, 'OS_PAYMENT_TERMINAL_REQUIRED');
    const after = snapshotFiles();
    const replay = run(hostCommand('submit'));
    assert.equal(replay.payload.code, 'ACCEPTANCE_ALREADY_CLAIMED');
    assert.equal(replay.events.some(e => ['rpc', 'signer-file-read'].includes(e.kind)), false);
    if (outcome === 'matching-ack') {
      const txHash = submitted.trace.submitted!.hash;
      assert.equal(submitted.payload.transactionHash, txHash);
      assert.equal((await f.store.inspect(f.start.requestId))?.txHash, txHash);
      const recovered = run(hostCommand('recover'));
      assert.equal(recovered.payload.ok, true); assert.equal(recovered.payload.recovery.status, 'included-success');
      assert.equal(recovered.payload.recovery.execution.txHash, txHash);
      assert.equal(recovered.payload.recovery.paymentEvidence.asset, 'token-event-observed');
      assert.equal(recovered.payload.recovery.paymentEvidence.assetIdentityVerified, false);
      assert.equal(recovered.payload.recovery.paymentPolicy.approvalBindingVerified, false);
      assert.equal(recovered.payload.recovery.paymentVerified, false); assert.equal(recovered.payload.recovery.resubmissionAllowed, false);
      assert.equal(recovered.payload.recovery.finality, 'not-assessed');
      assert.equal(recovered.events.some(e => e.kind === 'signer-file-read' || e.method === 'eth_sendRawTransaction'), false);
      assert.ok(recovered.events.some(e => e.queryHash === txHash));
      assert.equal(recovered.payload.counts.signatures, 1); assert.equal(recovered.payload.counts.broadcasts, 1);
      assert.ok(recovered.payload.counts.reads <= f.raw.maxReadRpcAttempts);
      assert.equal(run(hostCommand('recover')).payload.code, 'ACCEPTANCE_ALREADY_CLAIMED');
    } else assertFilesUnchanged(before);
    assertFilesUnchanged(after);
  }));
}
