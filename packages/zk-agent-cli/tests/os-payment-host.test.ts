import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createLocalWorkflowExecutionStore } from '@zk-agent/agent-core';
import { defineOsPaymentConfig, loadOsPaymentConfig, executeConfiguredOsPayment, recoverConfiguredOsPayment,
  type OsPaymentOperatorDependencies } from '../src/lib/os-payment-host.js';
import { workflowFixture } from '../../provider-zksync-wallet/tests/fixtures/evm-payment-workflow.js';
import { policyFor, mockTokenCode } from '../../provider-zksync-wallet/tests/fixtures/evm-payment-policy.js';
import { withEvaluationStorage, withoutEvaluationNetwork } from '../../agent-tools/evals/workflow-fixture.mjs';
import { snapshotFiles, assertFilesUnchanged } from '../../agent-tools/tests/fixtures/workflow-reconciliation.mjs';

function fixture(token = false) {
  const store = createLocalWorkflowExecutionStore(), f = workflowFixture(store, token);
  const getCode = f.submission.transport.getCode;
  f.submission.transport.getCode = async (address, tag) => {
    if (f.start.goal.intent === 'send-token' && address.toLowerCase() === f.start.goal.tokenAddress.toLowerCase()) return mockTokenCode;
    return getCode(address, tag);
  };
  const rawConfig = { schemaVersion: 1, rpcUrl: 'https://synthetic.invalid/', signerName: 'offline-only', paymentPolicy: policyFor(f.start) };
  const config = defineOsPaymentConfig(rawConfig), events: string[] = [];
  const deps: OsPaymentOperatorDependencies = { executionStore: store,
    createTransport() { events.push('transport'); return f.submission.transport; },
    terminal: { assertInteractive() { events.push('tty'); }, async readSecret() { assert.fail('Use mock unlock'); },
      async approve(review, token) {
        events.push('approve');
        const shown = JSON.parse(review.split('\n').slice(1, review.split('\n').findIndex(line => line === '}') + 1).join('\n'));
        assert.equal(shown.recipient.toLowerCase(), f.start.goal.to.toLowerCase());
        assert.match(review, /maxGasFeeWei/);
        if (f.start.goal.intent === 'send-token') {
          assert.deepEqual(shown.asset, config.paymentPolicy.asset);
          assert.equal(shown.amountBaseUnits, '1250000'); assert.equal(shown.valueWei, '0');
          assert.equal(shown.transaction.to.toLowerCase(), f.start.goal.tokenAddress.toLowerCase());
          assert.notEqual(shown.recipient.toLowerCase(), shown.transaction.to.toLowerCase());
          assert.ok(!review.includes('SYNTHETIC')); // Symbol is not trusted asset identity.
          assert.match(review, /no execution simulation/);
        } else {
          assert.equal(shown.asset, 'native ETH'); assert.equal(shown.amountBaseUnits, '1000000000000000');
        }
        assert.ok(review.includes(f.signed.unsignedHash)); assert.equal(token, `approve ${f.signed.unsignedHash.slice(-8)}`);
        return true;
      } },
    async unlockSigner(name) {
      events.push('unlock'); assert.equal(name, config.signerName);
      assert.ok(['reserved', 'prepared'].includes((await store.inspect(f.run.requestId))!.state));
      return { signer: f.submission.signer, dispose() { events.push('dispose'); } };
    } };
  return { store, f, rawConfig, config, deps, events };
}
test('OS config freezes exact native host policy; invalid/credential/unknown fields fail closed', async () => withEvaluationStorage(async () => {
  const t = fixture(); assert.equal(Object.isFrozen(t.config), true); assert.equal(Object.isFrozen(t.config.paymentPolicy), true);
  for (const update of [{ schemaVersion: 2 }, { rpcUrl: 'http://localhost/' }, { rpcUrl: 'https://user:password@synthetic.invalid/' },
    { rpcUrl: 'https://synthetic.invalid/?apiKey=SYNTHETIC' }, { rpcUrl: 'https://synthetic.invalid/#fragment' },
    { signerName: '../escape' }, { privateKey: 'SYNTHETIC' }, { password: 'SYNTHETIC' }, { approved: true },
    { paymentPolicy: { ...t.rawConfig.paymentPolicy, chainId: 312 } },
    { paymentPolicy: { ...t.rawConfig.paymentPolicy, asset: { kind: 'erc20' } } }]) {
    assert.throws(() => defineOsPaymentConfig({ ...t.rawConfig, ...update }), { code: 'OS_PAYMENT_CONFIG_INVALID' });
  }
}));
test('explicit config parse errors never include file contents', async () => withEvaluationStorage(async (home: string) => {
  const file = path.join(home, 'invalid.json'); fs.writeFileSync(file, 'SYNTHETIC_SECRET_INVALID_JSON', { mode: 0o600 });
  assert.throws(() => loadOsPaymentConfig(file), (error: Error) => { assert.ok(!String(error).includes('SYNTHETIC_SECRET')); return true; });
}));
test('start, preview, check and local recovery never unlock or prompt, and checks leave storage unchanged', async () => {
  await withoutEvaluationNetwork(async (network: { attempts: number }) => withEvaluationStorage(async () => {
    const t = fixture();
    await executeConfiguredOsPayment('start', t.f.start, t.config, t.deps);
    const before = snapshotFiles();
    await executeConfiguredOsPayment('run', { ...t.f.run, broadcast: false }, t.config, t.deps);
    assert.deepEqual(t.events, []);
    const { broadcast: _, ...check } = t.f.run;
    const checked = await executeConfiguredOsPayment('check', check, t.config, t.deps);
    assert.equal(checked.mode, 'check'); assert.deepEqual(t.events, ['transport']);
    const result = await recoverConfiguredOsPayment({ requestId: t.f.run.requestId }, t.config, t.store, () => assert.fail('Local recovery must not create RPC reader'));
    assert.equal(result.status, 'awaiting-authorization'); assert.equal(result.resubmissionAllowed, false);
    assertFilesUnchanged(before); assert.equal(network.attempts, 0);
  }));
});
for (const token of [false, true]) for (const fault of ['none', 'decline', 'wrong-password', 'non-tty', 'mismatched-signer', 'lost-ack', 'preflight'] as const) {
  test(`OS ${token ? 'ERC20' : 'native'} operator ${fault}: exact approval/unlock ordering, durable hash, safe recovery and no replacement`, async () => {
    await withoutEvaluationNetwork(async (network: { attempts: number }) => withEvaluationStorage(async () => {
      const t = fixture(token); await executeConfiguredOsPayment('start', t.f.start, t.config, t.deps);
      if (fault === 'decline') t.deps.terminal!.approve = async () => { t.events.push('decline'); return false; };
      if (fault === 'wrong-password') t.deps.unlockSigner = async () => { throw Object.assign(new Error('Unable to unlock'), { code: 'OS_PAYMENT_KEYSTORE_UNLOCK_FAILED' }); };
      if (fault === 'non-tty') t.deps.terminal!.assertInteractive = () => { throw Object.assign(new Error('TTY required'), { code: 'OS_PAYMENT_TERMINAL_REQUIRED' }); };
      if (fault === 'mismatched-signer') t.f.submission.signer.getAddress = async () => `0x${'99'.repeat(20)}`;
      if (fault === 'lost-ack') {
        const send = t.f.submission.transport.broadcastTransaction;
        t.f.submission.transport.broadcastTransaction = async (raw) => { await send(raw); throw new Error('SYNTHETIC_LOST_ACK'); };
      }
      if (fault === 'preflight') t.f.submission.transport.getBalance = async () => 0n;
      const before = snapshotFiles();
      if (fault === 'none') {
        const result = await executeConfiguredOsPayment('run', t.f.run, t.config, t.deps);
        assert.equal(result.mode, 'broadcast'); assert.equal(result.paymentVerified, false);
      } else await assert.rejects(executeConfiguredOsPayment('run', t.f.run, t.config, t.deps));
      const attempted = fault === 'none' || fault === 'lost-ack';
      if (!attempted) {
        assertFilesUnchanged(before); assert.equal(t.f.events.includes('sign'), false); assert.equal(t.f.events.includes('broadcast'), false);
        assert.equal((await t.store.inspect(t.f.run.requestId))?.state, 'reserved');
        if (fault === 'non-tty') assert.deepEqual(t.events, []);
      } else {
        const inspection = await t.store.inspect(t.f.run.requestId);
        assert.equal(inspection?.txHash, t.f.signed.hash);
        assert.equal(inspection?.state, fault === 'none' ? 'submitted' : 'unknown');
        assert.equal(t.f.events.filter(e => e === 'sign').length, 1); assert.equal(t.f.events.filter(e => e === 'broadcast').length, 1);
        assert.ok(t.events.indexOf('approve') < t.events.indexOf('unlock')); assert.equal(t.events.at(-1), 'dispose');
        const after = snapshotFiles(), count = t.events.length;
        await assert.rejects(executeConfiguredOsPayment('run', t.f.run, t.config, t.deps), { code: 'WORKFLOW_EXECUTION_UNCERTAIN' });
        assert.equal(t.events.length, count);
        const recovered = await recoverConfiguredOsPayment({ requestId: t.f.run.requestId }, t.config, t.store);
        assert.equal(recovered.execution?.txHash, t.f.signed.hash); assert.equal(recovered.resubmissionAllowed, false);
        assertFilesUnchanged(after);
      }
      assert.equal(network.attempts, 0);
    }));
  });
}
test('operator captures config and input before asynchronous approval; mutation cannot change the payment', async () => withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
  const t = fixture(); await executeConfiguredOsPayment('start', t.f.start, t.config, t.deps);
  const input = { ...t.f.run }, config = structuredClone(t.config);
  const approve = t.deps.terminal!.approve;
  t.deps.terminal!.approve = async (review, token) => {
    input.maxFeePerGas = '1'; config.paymentPolicy.recipient = `0x${'99'.repeat(20)}`; config.rpcUrl = 'https://changed.invalid/';
    return approve(review, token);
  };
  const result = await executeConfiguredOsPayment('run', input, config, t.deps);
  assert.equal(result.mode, 'broadcast'); assert.equal(t.f.events.filter(e => e === 'sign').length, 1);
})));
test('operator refuses broadcast/input overrides before RPC or unlocking', async () => withEvaluationStorage(async () => {
  const t = fixture(); await executeConfiguredOsPayment('start', t.f.start, t.config, t.deps);
  for (const update of [{ broadcast: 'yes' }, { approved: true }, { rpcUrl: 'https://changed.invalid' }, { signerName: 'other' }, { password: 'SYNTHETIC' }]) {
    await assert.rejects(executeConfiguredOsPayment('run', { ...t.f.run, ...update }, t.config, t.deps), { code: 'EVM_PAYMENT_WORKFLOW_INPUT_INVALID' });
  }
  assert.deepEqual(t.events, []); assert.deepEqual(t.f.events, []);
}));
test('recovery rejects replacement IDs before constructing RPC readers', async () => withEvaluationStorage(async () => {
  const t = fixture();
  await assert.rejects(recoverConfiguredOsPayment({ requestId: 'replacement-id', queryReceipt: true }, t.config, t.store,
    () => assert.fail('Must not construct a reader')), { code: 'WORKFLOW_PAYMENT_POLICY_MISMATCH' });
}));

test('two independently approved concurrent operator calls still sign and broadcast at most once', async () => withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
  const t = fixture(); await executeConfiguredOsPayment('start', t.f.start, t.config, t.deps);
  let arrivals = 0, release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  t.deps.terminal!.approve = async () => { if (++arrivals === 2) release(); await gate; return true; };
  const results = await Promise.allSettled([
    executeConfiguredOsPayment('run', t.f.run, t.config, t.deps),
    executeConfiguredOsPayment('run', t.f.run, t.config, t.deps)
  ]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(results.filter(result => result.status === 'rejected').length, 1);
  assert.equal(t.f.events.filter(e => e === 'sign').length, 1);
  assert.equal(t.f.events.filter(e => e === 'broadcast').length, 1);
})));
test('changed journal request after approval never gains signing authority', async () => withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
  const t = fixture(); await executeConfiguredOsPayment('start', t.f.start, t.config, t.deps);
  let changed = false;
  t.deps.executionStore = new Proxy(t.store, { get(target, key) {
    if (key === 'inspect') return async (id: string) => {
      const record = await target.inspect(id);
      if (changed && record?.request) record.request.walletName = 'changed-after-approval';
      return record;
    };
    const value = Reflect.get(target, key); return typeof value === 'function' ? value.bind(target) : value;
  } });
  const unlock = t.deps.unlockSigner!;
  t.deps.unlockSigner = async (...args) => { const handle = await unlock(...args); changed = true; return handle; };
  await assert.rejects(executeConfiguredOsPayment('run', t.f.run, t.config, t.deps));
  assert.equal(t.f.events.includes('sign'), false); assert.equal(t.f.events.includes('broadcast'), false);
  assert.equal(t.events.at(-1), 'dispose');
})));
test('pending state may change after approval; barrier recheck refuses signing and preserves unknown', async () => withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
  const t = fixture(); await executeConfiguredOsPayment('start', t.f.start, t.config, t.deps);
  let checks = 0;
  t.f.submission.transport.getBalance = async () => ++checks === 1 ? 10n ** 25n : 0n;
  await assert.rejects(executeConfiguredOsPayment('run', t.f.run, t.config, t.deps), { code: 'WORKFLOW_EXECUTION_UNCERTAIN' });
  assert.equal(checks, 2); assert.equal(t.f.events.includes('sign'), false); assert.equal(t.f.events.includes('broadcast'), false);
  assert.equal((await t.store.inspect(t.f.run.requestId))?.state, 'unknown'); assert.equal(t.events.at(-1), 'dispose');
})));

for (const decimals of [0, 6, 18]) test(`OS ERC20 config accepts explicit ${decimals}-decimal pins without symbol lookup`, async () => withEvaluationStorage(async () => {
  const t = fixture(true), policy = t.rawConfig.paymentPolicy;
  assert.ok(policy.asset.kind === 'erc20');
  const config = defineOsPaymentConfig({ ...t.rawConfig,
    paymentPolicy: { ...policy, amount: decimals === 0 ? '1' : '1.25', asset: { ...policy.asset, decimals } } });
  assert.equal(config.paymentPolicy.asset.kind, 'erc20'); assert.ok(Object.isFrozen(config.paymentPolicy.asset));
  assert.deepEqual(t.events, []); assert.deepEqual(t.f.events, []);
}));
test('OS ERC20 config rejects incomplete identity, malformed precision and non-exact amounts', async () => withEvaluationStorage(async () => {
  const t = fixture(true), policy = t.rawConfig.paymentPolicy;
  assert.ok(policy.asset.kind === 'erc20');
  for (const asset of [
    { kind: 'erc20', symbol: 'USDC' }, { ...policy.asset, runtimeCodeHash: undefined },
    { ...policy.asset, address: `0x${'00'.repeat(20)}` }, { ...policy.asset, runtimeCodeHash: '0x1234' },
    { ...policy.asset, decimals: -1 }, { ...policy.asset, decimals: 256 }, { ...policy.asset, decimals: '6' },
    { ...policy.asset, symbol: 'USDT' }
  ]) assert.throws(() => defineOsPaymentConfig({ ...t.rawConfig, paymentPolicy: { ...policy, asset } }), { code: 'OS_PAYMENT_CONFIG_INVALID' });
  for (const amount of ['0', '-1', '1e6', '1.2500001', ' 1.25', ((1n << 256n) - 1n).toString()]) {
    assert.throws(() => defineOsPaymentConfig({ ...t.rawConfig, paymentPolicy: { ...policy, amount } }), { code: 'OS_PAYMENT_CONFIG_INVALID' });
  }
}));
for (const field of ['recipient', 'address', 'decimals', 'amount', 'fee'] as const) test(`OS ERC20 mismatched ${field} fails before journal creation or prompting`, async () => withEvaluationStorage(async () => {
  const t = fixture(true), input = structuredClone(t.f.start);
  assert.ok(input.goal.intent === 'send-token');
  if (field === 'recipient') input.goal.to = `0x${'44'.repeat(20)}`;
  if (field === 'address') input.goal.tokenAddress = `0x${'44'.repeat(20)}`;
  if (field === 'decimals') input.goal.decimals = 18;
  if (field === 'amount') input.goal.amount = '1.26';
  if (field === 'fee') input.maxFeePerGas = '1000000001';
  await assert.rejects(executeConfiguredOsPayment('start', input, t.config, t.deps), { code: 'WORKFLOW_PAYMENT_POLICY_MISMATCH' });
  assert.equal(await t.store.inspect(input.requestId), null); assert.deepEqual(t.events, []); assert.deepEqual(t.f.events, []);
}));
for (const stage of ['preflight', 'after-approval']) test(`OS ERC20 runtime changes at ${stage} never sign or broadcast`, async () => withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
  const t = fixture(true); await executeConfiguredOsPayment('start', t.f.start, t.config, t.deps);
  const getCode = t.f.submission.transport.getCode;
  let reads = 0;
  t.f.submission.transport.getCode = async (address, tag) => {
    if (t.f.start.goal.intent === 'send-token' && address.toLowerCase() === t.f.start.goal.tokenAddress.toLowerCase()) {
      reads++; return stage === 'preflight' || reads > 1 ? '0x6001' : mockTokenCode;
    }
    return getCode(address, tag);
  };
  const before = snapshotFiles();
  await assert.rejects(executeConfiguredOsPayment('run', t.f.run, t.config, t.deps), {
    code: stage === 'preflight' ? 'EVM_PAYMENT_CHECK_RUNTIME_MISMATCH' : 'WORKFLOW_EXECUTION_UNCERTAIN'
  });
  assert.equal(t.f.events.includes('sign'), false); assert.equal(t.f.events.includes('broadcast'), false);
  if (stage === 'preflight') {
    assertFilesUnchanged(before); assert.equal(t.events.includes('approve'), false); assert.equal(t.events.includes('unlock'), false);
  } else {
    const record = await t.store.inspect(t.f.run.requestId);
    assert.equal(record?.state, 'unknown'); assert.equal(record?.txHash, undefined);
    // Normal callback unwind releases its own mutex; the durable unknown journal
    // (not a permanently held lock) must still reject every submission replay.
    assert.equal(record?.locked, false);
    const after = snapshotFiles(), count = t.events.length;
    const recovery = await recoverConfiguredOsPayment({ requestId: t.f.run.requestId }, t.config, t.store);
    assert.equal(recovery.status, 'manual-review'); assert.equal(recovery.resubmissionAllowed, false);
    await assert.rejects(executeConfiguredOsPayment('run', t.f.run, t.config, t.deps), { code: 'WORKFLOW_EXECUTION_UNCERTAIN' });
    assert.equal(t.events.length, count); assertFilesUnchanged(after);
  }
})));
