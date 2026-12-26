import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { Wallet } from 'ethers';
import { createLocalWorkflowExecutionStore } from '@zk-agent/agent-core';
import { policyFor, mockTokenCode } from '../../provider-zksync-wallet/tests/fixtures/evm-payment-policy.js';
import { withEvaluationStorage } from '../../agent-tools/evals/workflow-fixture.mjs';
import { snapshotFiles, assertFilesUnchanged } from '../../agent-tools/tests/fixtures/workflow-reconciliation.mjs';

const entry = fileURLToPath(new URL('../dist/index.js', import.meta.url));
const preload = fileURLToPath(new URL('./fixtures/os-payment-preload.mjs', import.meta.url));
const driver = fileURLToPath(new URL('./fixtures/os-payment-pty.py', import.meta.url));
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

for (const token of [false, true]) for (const outcome of ['success', 'lost-ack', 'sigkill'] as const) {
  test(`real PTY ${token ? 'ERC20' : 'native'} Keystore payment and cold recovery: ${outcome} (synthetic RPC only)`, async () => {
    await withEvaluationStorage(async (home: string) => {
      const wallet = Wallet.createRandom(), passphrase = 'SYNTHETIC-only-密🔐-passphrase-2026';
      const recipient = `0x${'22'.repeat(20)}`, tokenAddress = `0x${'33'.repeat(20)}`;
      const requestId = `pty-${token ? 'token' : 'native'}-${outcome}`;
      const fees = { nonce: 0, gasLimit: '60000', maxFeePerGas: '1000000000', maxPriorityFeePerGas: '1000000' };
      const start = { ...fees, requestId, walletName: 'pty-test-only', from: wallet.address, chainId: 8022833,
        goal: token ? { intent: 'send-token' as const, to: recipient, amount: '1.25', tokenAddress, decimals: 6, symbol: 'SYNTHETIC', paymaster: { mode: 'none' as const } }
          : { intent: 'send-native' as const, to: recipient, amount: '0.000001', paymaster: { mode: 'none' as const } } };
      const config = { schemaVersion: 1, rpcUrl: 'https://synthetic.invalid/', signerName: 'pty-only', paymentPolicy: policyFor(start) };
      const configFile = path.join(home, 'operator.json'), fixtureFile = path.join(home, 'synthetic-only.json'), traceFile = path.join(home, 'trace.json');
      fs.writeFileSync(configFile, JSON.stringify(config), { mode: 0o600 });
      fs.writeFileSync(path.join(home, '.env'), 'THIS_FILE_MUST_NOT_BE_LOADED=SYNTHETIC\n', { mode: 0o600 });
      const fixture = { privateKey: wallet.privateKey, passphrase, sender: wallet.address, recipient, rpcUrl: config.rpcUrl,
        lostAck: outcome === 'lost-ack', killAfterBroadcast: outcome === 'sigkill',
        ...(token ? { token: { address: tokenAddress, code: mockTokenCode, amountBaseUnits: '1250000' } } : {}) };
      function run(args: string[], steps?: Step[], overrides = {}) {
        fs.writeFileSync(fixtureFile, JSON.stringify({ ...fixture, ...overrides }), { mode: 0o600 });
        const traceBefore = fs.existsSync(traceFile) ? (JSON.parse(fs.readFileSync(traceFile, 'utf8')) as Trace).events.length : 0;
        const command = [process.execPath, '--import', preload, entry, '--json', 'workflow', ...args];
        const env = { ...process.env, HOME: home, TEST_OS_FIXTURE: fixtureFile, TEST_OS_TRACE: traceFile, TEST_OS_TTY: '0' };
        const child = steps ? spawnSync('python3', [driver], { cwd: home, env, encoding: 'utf8', timeout: 45_000,
          input: JSON.stringify({ command, cwd: home, steps }) }) :
          spawnSync(command[0], command.slice(1), { cwd: home, env, encoding: 'utf8', timeout: 30_000 });
        assert.equal(child.error, undefined, 'POSIX/Python3 standard-library PTY support is required for this explicit acceptance command');
        for (const secret of [wallet.privateKey, wallet.privateKey.slice(2), passphrase]) {
          assert.ok(!(child.stdout + child.stderr).includes(secret), 'Synthetic credentials must not appear in command output');
        }
        const pty = steps ? JSON.parse(child.stdout) : undefined;
        if (steps) {
          assert.equal(child.status, 0, `Real PTY driver failed: ${pty.error ?? 'unknown'}`);
          assert.equal(pty.promptsMatched, steps.length);
          assert.ok(pty.hiddenRawModeChecks.every((hidden: boolean) => hidden));
          assert.equal(pty.terminalRestored, true); assert.equal(pty.syntheticSecretLeaks, false);
        }
        const stdout = pty ? pty.stdout : child.stdout;
        const payload = stdout.trim() ? JSON.parse(stdout) : undefined;
        const exitCode = pty ? pty.exitCode : child.status;
        const trace = JSON.parse(fs.readFileSync(traceFile, 'utf8')) as Trace;
        assert.equal(trace.events.some(e => ['dotenv-read', 'real-network'].includes(e.kind)), false);
        if (payload) assert.equal(exitCode, payload.ok ? 0 : 1);
        return { payload, trace, exitCode, events: trace.events.slice(traceBefore) };
      }
      const configArgs = ['--config', configFile];
      const imported = run(['evm-signer', 'import', '--name', 'pty-only'], importSteps);
      assert.equal(imported.payload.address, wallet.address);
      assert.equal(imported.events.some(e => e.kind === 'rpc'), false);
      assert.equal(fs.existsSync(path.join(process.env.ZK_AGENT_STORAGE_DIR!, '.encryption-key')), false);
      assert.equal(run(['evm-signer', 'show', '--name', 'pty-only']).payload.address, wallet.address);
      const started = run(['evm-start', ...configArgs, '--input', JSON.stringify(start)]);
      assert.equal(started.payload.state, 'reserved'); assert.equal(started.events.some(e => e.kind === 'rpc'), false);
      const runArgs = ['evm-run', ...configArgs, '--input', JSON.stringify({ ...fees, requestId, broadcast: true })];
      if (!token && outcome === 'success') {
        const before = snapshotFiles();
        const declined = run(runArgs, [{ ...approval, answer: 'decline' }]);
        assert.equal(declined.payload.code, 'OS_PAYMENT_APPROVAL_DECLINED');
        assert.equal(declined.events.some(e => e.kind === 'signer-file-read'), false);
        const wrong = run(runArgs, [approval, { ...unlock, answer: 'wrongPassword' }]);
        assert.equal(wrong.payload.code, 'OS_PAYMENT_KEYSTORE_UNLOCK_FAILED');
        for (const action of ['ctrl-c', 'sigterm']) {
          const cancelled = run(runArgs, [approval, { prompt: unlock.prompt, action }]);
          assert.equal(cancelled.payload.code, 'OS_PAYMENT_INPUT_CANCELLED');
          assert.equal(cancelled.events.some(e => e.kind === 'rpc' && e.method === 'eth_sendRawTransaction'), false);
        }
        assertFilesUnchanged(before);
      }
      const submitted = run(runArgs, [approval, unlock]);
      if (outcome === 'sigkill') { assert.equal(submitted.exitCode, -9); assert.equal(submitted.payload, undefined); }
      else if (outcome === 'lost-ack') assert.equal(submitted.payload.code, 'WORKFLOW_EXECUTION_UNCERTAIN');
      else assert.equal(submitted.payload.mode, 'broadcast');
      assert.equal(submitted.events.filter(e => e.kind === 'rpc' && e.method === 'eth_sendRawTransaction').length, 1);
      assert.equal(submitted.events.filter(e => e.kind === 'validated-synthetic-signature').length, 1);
      const hash = submitted.trace.submitted!.hash;
      const record = await createLocalWorkflowExecutionStore().inspect(requestId);
      assert.equal(record?.txHash, hash);
      if (outcome === 'sigkill') assert.equal(record?.state, 'submitting');
      const after = snapshotFiles();
      const replay = run(runArgs);
      assert.equal(replay.payload.code, 'WORKFLOW_EXECUTION_UNCERTAIN');
      assert.equal(replay.events.some(e => ['rpc', 'signer-file-read'].includes(e.kind)), false);
      const local = run(['recovery-plan', ...configArgs, '--request-id', requestId]);
      assert.equal(local.payload.execution.txHash, hash);
      assert.equal(local.events.some(e => ['rpc', 'signer-file-read'].includes(e.kind)), false);
      const recoverArgs = ['recovery-plan', ...configArgs, '--request-id', requestId, '--query-receipt', '--include-payment-evidence'];
      const recovery = run(recoverArgs);
      assert.equal(recovery.payload.status, 'included-success');
      assert.equal(recovery.payload.paymentPolicy.confirmationStatus, 'observed-canonical-inclusion');
      assert.equal(recovery.payload.paymentPolicy.approvalBindingVerified, false);
      assert.equal(recovery.payload.paymentEvidence.asset, token ? 'token-event-observed' : 'native-call-observed');
      assert.equal(recovery.payload.paymentEvidence.assetIdentityVerified, false);
      assert.equal(recovery.payload.paymentVerified, false); assert.equal(recovery.payload.resubmissionAllowed, false);
      assert.equal(recovery.payload.finality, 'not-assessed');
      assert.ok(recovery.events.some(e => e.queryHash === hash));
      assert.equal(recovery.events.some(e => e.kind === 'signer-file-read'), false);
      assert.ok(recovery.events.filter(e => e.kind === 'rpc').every(e =>
        ['eth_chainId', 'eth_getTransactionReceipt', 'eth_getTransactionByHash', 'eth_getBlockByNumber'].includes(e.method!)));
      if (token && outcome === 'sigkill') for (const recoveryFault of ['missing', 'reverted', 'rpc']) {
        const result = run(recoverArgs, undefined, { recoveryFault });
        if (recoveryFault === 'rpc') assert.equal(result.payload.code, 'WORKFLOW_EVIDENCE_QUERY_FAILED');
        else assert.equal(result.payload.status, recoveryFault === 'missing' ? 'receipt-not-found' : 'included-reverted');
        assert.equal(result.events.some(e => e.kind === 'signer-file-read' || e.method === 'eth_sendRawTransaction'), false);
      }
      assertFilesUnchanged(after);
      assert.equal((await createLocalWorkflowExecutionStore().inspect(requestId))?.txHash, hash);
    });
  });
}
