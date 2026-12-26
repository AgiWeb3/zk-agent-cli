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
for (const token of [false, true]) for (const lostAck of [false, true]) test(`packaged OS ${token ? 'ERC20' : 'native'} user path (${lostAck ? 'lost acknowledgment' : 'success'}) with synthetic terminal/HTTP only`, async () => {
  await withEvaluationStorage(async (home: string) => {
    const wallet = Wallet.createRandom(), passphrase = 'SYNTHETIC-only-packaged-passphrase-2026';
    const recipient = `0x${'22'.repeat(20)}`, requestId = `offline-${token ? 'token' : 'native'}-${lostAck ? 'lost-ack' : 'success'}`;
    const tokenAddress = `0x${'33'.repeat(20)}`;
    const fees = { nonce: 0, gasLimit: '60000', maxFeePerGas: '1000000000', maxPriorityFeePerGas: '1000000' };
    const start = { ...fees, requestId, walletName: 'test-only', from: wallet.address, chainId: 8022833,
      goal: token ? { intent: 'send-token' as const, to: recipient, amount: '1.25', tokenAddress, decimals: 6, symbol: 'SYNTHETIC', paymaster: { mode: 'none' as const } }
        : { intent: 'send-native' as const, to: recipient, amount: '0.000001', paymaster: { mode: 'none' as const } } };
    const config = { schemaVersion: 1, rpcUrl: 'https://synthetic.invalid/', signerName: 'offline-only', paymentPolicy: policyFor(start) };
    const configFile = path.join(home, 'operator.json'), fixtureFile = path.join(home, 'synthetic-terminal.json'), traceFile = path.join(home, 'trace.json');
    fs.writeFileSync(configFile, JSON.stringify(config), { mode: 0o600 });
    fs.writeFileSync(path.join(home, '.env'), 'THIS_FILE_MUST_NOT_BE_LOADED=SYNTHETIC\n', { mode: 0o600 });
    const fixture = { privateKey: wallet.privateKey, passphrase, sender: wallet.address, recipient, rpcUrl: config.rpcUrl, lostAck,
      ...(token ? { token: { address: tokenAddress, code: mockTokenCode, amountBaseUnits: '1250000' } } : {}) };
    function run(args: string[], tty = false, overrides = {}) {
      fs.writeFileSync(fixtureFile, JSON.stringify({ ...fixture, ...overrides }), { mode: 0o600 });
      const traceBefore = fs.existsSync(traceFile) ? JSON.parse(fs.readFileSync(traceFile, 'utf8')).events.length : 0;
      const child = spawnSync(process.execPath, ['--import', preload, entry, '--json', 'workflow', ...args], {
        cwd: home, encoding: 'utf8', timeout: 30_000,
        env: { ...process.env, HOME: home, TEST_OS_FIXTURE: fixtureFile, TEST_OS_TRACE: traceFile, TEST_OS_TTY: tty ? '1' : '0' }
      });
      assert.equal(child.error, undefined);
      for (const secret of [wallet.privateKey, wallet.privateKey.slice(2), passphrase]) {
        assert.ok(!(child.stdout + child.stderr).includes(secret), 'CLI output must not contain synthetic secrets');
      }
      const trace = JSON.parse(fs.readFileSync(traceFile, 'utf8'));
      assert.equal(trace.events.some((e: { kind: string }) => ['dotenv-read', 'real-network'].includes(e.kind)), false);
      const payload = JSON.parse(child.stdout);
      assert.equal(child.status, payload.ok ? 0 : 1, child.stderr);
      return { payload, trace, events: trace.events.slice(traceBefore) as { kind: string; method?: string; queryHash?: string }[] };
    }
    const configArgs = ['--config', configFile];
    for (const option of ['--private-key', '--password', '--yes']) {
      const refused = run(['evm-signer', 'import', '--name', 'offline-only', option, 'SYNTHETIC_ARGV_NOT_ACCEPTED']);
      assert.equal(refused.payload.code, 'commander.unknownOption');
      assert.equal(refused.events.some(e => e.kind === 'signer-file-read'), false);
      assert.ok(!JSON.stringify(refused.payload).includes('SYNTHETIC_ARGV_NOT_ACCEPTED'));
    }
    const imported = run(['evm-signer', 'import', '--name', 'offline-only'], true);
    assert.equal(imported.payload.address, wallet.address);
    assert.equal(fs.existsSync(path.join(process.env.ZK_AGENT_STORAGE_DIR!, '.encryption-key')), false);
    const shown = run(['evm-signer', 'show', '--name', 'offline-only']); assert.equal(shown.payload.address, wallet.address);
    const started = run(['evm-start', ...configArgs, '--input', JSON.stringify(start)]);
    assert.equal(started.payload.state, 'reserved'); assert.equal(started.events.some(e => e.kind === 'rpc'), false);
    const runInput = { ...fees, requestId, broadcast: true };
    if (token) {
      const mismatched = run(['evm-start', ...configArgs, '--input', JSON.stringify({ ...start, goal: { ...start.goal, decimals: 18 } })]);
      assert.equal(mismatched.payload.code, 'WORKFLOW_PAYMENT_POLICY_MISMATCH');
      assert.equal(mismatched.events.some(e => ['rpc', 'signer-file-read'].includes(e.kind)), false);
    }
    const before = snapshotFiles();
    const preview = run(['evm-run', ...configArgs, '--input', JSON.stringify({ ...runInput, broadcast: false })]);
    assert.equal(preview.payload.mode, 'preview'); assert.equal(preview.events.some(e => ['rpc', 'signer-file-read'].includes(e.kind)), false);
    const { broadcast: _, ...check } = runInput;
    const checked = run(['evm-check', ...configArgs, '--input', JSON.stringify(check)]);
    assert.equal(checked.payload.runtimeCodePin, token ? 'matched-pending-code' : 'not-configured');
    assert.equal(checked.payload.tokenBalance, 'not-assessed');
    assert.equal(checked.payload.readiness, 'pending-checks-passed'); assert.equal(checked.events.some(e => e.kind === 'signer-file-read'), false);
    const nonTty = run(['evm-run', ...configArgs, '--input', JSON.stringify(runInput)]);
    assert.equal(nonTty.payload.code, 'OS_PAYMENT_TERMINAL_REQUIRED'); assert.equal(nonTty.events.some(e => e.kind === 'rpc'), false);
    const declined = run(['evm-run', ...configArgs, '--input', JSON.stringify(runInput)], true, { decline: true });
    assert.equal(declined.payload.code, 'OS_PAYMENT_APPROVAL_DECLINED'); assert.equal(declined.events.some(e => e.kind === 'signer-file-read'), false);
    const incorrect = run(['evm-run', ...configArgs, '--input', JSON.stringify(runInput)], true, { wrongPassword: true });
    assert.equal(incorrect.payload.code, 'OS_PAYMENT_KEYSTORE_UNLOCK_FAILED');
    assert.equal(incorrect.events.some(e => e.kind === 'rpc' && e.method === 'eth_sendRawTransaction'), false);
    assertFilesUnchanged(before);
    const submitted = run(['evm-run', ...configArgs, '--input', JSON.stringify(runInput)], true);
    assert.equal(submitted.payload.ok, !lostAck);
    if (lostAck) assert.equal(submitted.payload.code, 'WORKFLOW_EXECUTION_UNCERTAIN');
    else assert.equal(submitted.payload.mode, 'broadcast');
    assert.equal(submitted.events.filter(e => e.kind === 'rpc' && e.method === 'eth_sendRawTransaction').length, 1);
    const hash = submitted.trace.submitted.hash, after = snapshotFiles();
    assert.equal((await createLocalWorkflowExecutionStore().inspect(requestId))?.txHash, hash);
    const replay = run(['evm-run', ...configArgs, '--input', JSON.stringify(runInput)], true);
    assert.equal(replay.payload.code, 'WORKFLOW_EXECUTION_UNCERTAIN');
    assert.equal(replay.events.some(e => ['rpc', 'unlock-prompt', 'signer-file-read'].includes(e.kind)), false);
    const local = run(['recovery-plan', ...configArgs, '--request-id', requestId]);
    assert.equal(local.payload.execution.txHash, hash); assert.equal(local.events.some(e => e.kind === 'rpc'), false);
    const recovery = run(['recovery-plan', ...configArgs, '--request-id', requestId, '--query-receipt', '--include-payment-evidence']);
    assert.equal(recovery.payload.status, 'included-success');
    assert.equal(recovery.payload.paymentPolicy.confirmationStatus, 'observed-canonical-inclusion');
    assert.equal(recovery.payload.paymentPolicy.approvalBindingVerified, false);
    assert.equal(recovery.payload.paymentEvidence.asset, token ? 'token-event-observed' : 'native-call-observed');
    assert.equal(recovery.payload.paymentEvidence.assetIdentityVerified, false);
    if (token) assert.equal(recovery.payload.paymentEvidence.amountBaseUnits, '1250000');
    assert.equal(recovery.payload.paymentVerified, false); assert.equal(recovery.payload.finality, 'not-assessed');
    assert.equal(recovery.payload.resubmissionAllowed, false);
    assert.equal(recovery.events.some(e => ['signer-file-read', 'unlock-prompt'].includes(e.kind)), false);
    assert.ok(recovery.events.filter(e => e.kind === 'rpc').every(e =>
      ['eth_chainId', 'eth_getTransactionReceipt', 'eth_getTransactionByHash', 'eth_getBlockByNumber'].includes(e.method!)));
    assertFilesUnchanged(after);
    if (token && lostAck) {
      const cases = [
        { fault: 'missing', status: 'receipt-not-found', asset: 'not-assessed' },
        { fault: 'reverted', status: 'included-reverted', asset: 'not-assessed' },
        { fault: 'no-log', status: 'included-success', asset: 'token-event-missing' },
        { fault: 'wrong-recipient', status: 'included-success', asset: 'token-event-missing' },
        { fault: 'wrong-contract', status: 'included-success', asset: 'token-event-missing' },
        { fault: 'wrong-amount', status: 'included-success', asset: 'token-event-missing' },
        { fault: 'ambiguous-logs', status: 'included-success', asset: 'ambiguous-token-events' },
        { fault: 'envelope', status: 'included-success', asset: 'not-assessed', action: 'mismatch' },
        { fault: 'reorg', status: 'inconsistent', asset: 'not-assessed' },
        { fault: 'bookend', code: 'WORKFLOW_EVIDENCE_INCONSISTENT' },
        { fault: 'chain', code: 'WORKFLOW_RECEIPT_CHAIN_MISMATCH' },
        { fault: 'rpc', code: 'WORKFLOW_EVIDENCE_QUERY_FAILED' }
      ];
      for (const item of cases) {
        const result = run(['recovery-plan', ...configArgs, '--request-id', requestId,
          '--query-receipt', '--include-payment-evidence'], false, { recoveryFault: item.fault });
        if (item.code) {
          assert.equal(result.payload.ok, false, item.fault);
          assert.equal(result.payload.code, item.code, item.fault);
        } else {
          assert.equal(result.payload.ok, true, item.fault);
          assert.equal(result.payload.status, item.status, item.fault);
          assert.equal(result.payload.paymentEvidence.asset, item.asset, item.fault);
          if (item.action) assert.equal(result.payload.paymentEvidence.action, item.action, item.fault);
          assert.equal(result.payload.execution.txHash, hash, item.fault);
          assert.equal(result.payload.paymentVerified, false); assert.equal(result.payload.resubmissionAllowed, false);
          assert.equal(result.payload.paymentEvidence.assetIdentityVerified, false);
          assert.equal(result.payload.finality, 'not-assessed');
        }
        assert.ok(result.events.filter(e => e.kind === 'rpc').every(e =>
          ['eth_chainId', 'eth_getTransactionReceipt', 'eth_getTransactionByHash', 'eth_getBlockByNumber'].includes(e.method!)), item.fault);
        assert.ok(result.events.filter(e => e.queryHash).every(e => e.queryHash === hash), item.fault);
        assert.equal(result.events.some(e => ['signer-file-read', 'unlock-prompt', 'approval-prompt'].includes(e.kind)), false, item.fault);
        assertFilesUnchanged(after);
        const refused = run(['evm-run', ...configArgs, '--input', JSON.stringify(runInput)], true);
        assert.equal(refused.payload.code, 'WORKFLOW_EXECUTION_UNCERTAIN', item.fault);
        assert.equal(refused.events.some(e => ['rpc', 'signer-file-read', 'unlock-prompt'].includes(e.kind)), false, item.fault);
        assertFilesUnchanged(after);
      }
      const final = JSON.parse(fs.readFileSync(traceFile, 'utf8'));
      assert.equal(final.events.filter((e: { kind: string; method?: string }) => e.method === 'eth_sendRawTransaction').length, 1);
      assert.equal(final.events.filter((e: { kind: string }) => e.kind === 'validated-synthetic-signature').length, 1);
    }
  });
});
