import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { Transaction, keccak256, type TransactionLike, type TransactionRequest } from 'ethers';
import { createLocalWorkflowExecutionStore, OS_EVM_PAYMENT_CANDIDATE, writeEncryptedStorageRecordDurably,
  defineWorkflowPaymentPolicy, workflowPaymentPolicyBinding } from '@zk-agent/agent-core';

// Test-only composition: neither private module is added to package/public exports.
import { createLocalBusinessPaymentExecutor, type BusinessPaymentApproval, type BusinessPaymentRuntimeContext } from '../../agent-pay/src/business-execution.ts';
import { createLocalBusinessPaymentApprovalStore } from '../../agent-pay/src/business-approval.ts';
import { createLocalBusinessPaymentStore } from '../../agent-pay/src/business-reservation.ts';
import { defineBusinessPaymentTerms, businessPaymentTermsBinding } from '../../agent-pay/src/business-terms.ts';
import { businessScope, businessTerms } from '../../agent-pay/tests/fixtures/business-payment.mjs';
import { buildUnsignedEvmPayment } from '../src/evm-payment-candidate.ts';
import { createEvmPaymentWorkflow } from '../src/evm-payment-workflow.ts';

const fees = { nonce: 0, gasLimit: '53000', maxFeePerGas: '100', maxPriorityFeePerGas: '10' };
const clock = Date.parse('2026-12-27T12:00:00.000Z');
const runtimeCode = '0x60006000';
async function isolated(run: (root: string) => Promise<void>) {
  const previous = process.env.ZK_AGENT_STORAGE_DIR, previousFetch = globalThis.fetch;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-b2-protected-composition-'));
  process.env.ZK_AGENT_STORAGE_DIR = root;
  globalThis.fetch = async () => { throw new Error('No external network is authorized'); };
  try {
    await writeEncryptedStorageRecordDurably('synthetic-app-setup', 'seed', { synthetic: true }, true);
    await run(root);
  } finally {
    if (previous === undefined) delete process.env.ZK_AGENT_STORAGE_DIR;
    else process.env.ZK_AGENT_STORAGE_DIR = previous;
    globalThis.fetch = previousFetch;
    fs.rmSync(root, { recursive: true, force: true });
  }
}
function fixture(token: boolean, persistentApproval = false) {
  const terms = businessTerms();
  if (!token) { terms.payment.asset = { kind: 'native' }; terms.payment.amountBaseUnits = '1000000000000'; }
  else terms.payment.asset.runtimeCodeHash = keccak256(runtimeCode);
  const goal = token ? { intent: 'send-token' as const, to: terms.payment.recipient, amount: '1.25',
    tokenAddress: terms.payment.asset.address, decimals: 6, paymaster: { mode: 'none' as const } }
    : { intent: 'send-native' as const, to: terms.payment.recipient, amount: '0.000001', paymaster: { mode: 'none' as const } };
  const candidate = buildUnsignedEvmPayment({ capability: OS_EVM_PAYMENT_CANDIDATE, from: terms.payment.payer, goal, ...fees });
  // Fixed PUBLIC signature, no private key, wallet or signing algorithm invocation.
  const signed = Transaction.from(candidate.unsignedSerialized);
  signed.signature = { r: '0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798',
    s: `0x${'22'.repeat(32)}`, yParity: 0 };
  terms.payment.payer = signed.from!.toLowerCase();
  const state = { time: clock, approved: true, signatures: 0, broadcasts: 0, verifications: 0,
    chainReads: 0, failAck: false, codeMismatch: false,
    context: undefined as BusinessPaymentRuntimeContext | undefined,
    reviews: [] as BusinessPaymentApproval[],
    onVerify: async () => {}, onCode: async () => {}, onAddress: async () => {},
    onSign: async () => {}, onBroadcast: async () => {}, onFinalChain: async () => {}, onRuntime: (_ctx: BusinessPaymentRuntimeContext) => {} };
  const approvalStore = createLocalBusinessPaymentApprovalStore({ scope: businessScope, now: () => state.time });
  const approvalExpiry = '2026-12-27T13:00:00.000Z';
  const options = { scope: businessScope, walletName: 'synthetic-buyer', now: () => state.time,
    async verifyApproval(review: BusinessPaymentApproval) {
      state.verifications++; state.reviews.push(review);
      const inspection = await createLocalWorkflowExecutionStore().inspect(review.payment.request.requestId);
      assert.equal(inspection?.state, 'submitting'); assert.equal(inspection.locked, true);
      await state.onVerify();
      return persistentApproval ? approvalStore.verifyApproval(review) : state.approved;
    },
    createRuntime(ctx: BusinessPaymentRuntimeContext) {
      state.context = ctx; state.onRuntime(ctx);
      return createEvmPaymentWorkflow({ executionStore: ctx.executionStore, paymentPolicy: ctx.paymentPolicy,
        submission: { authorize: ctx.authorize, revalidate: ctx.revalidate,
          signer: {
            async getAddress() { await state.onAddress(); return terms.payment.payer; },
            async signTransaction(tx: TransactionRequest) {
              state.signatures++; await state.onSign();
              const { from, ...fields } = tx;
              assert.equal(from?.toString().toLowerCase(), signed.from!.toLowerCase());
              assert.equal(Transaction.from(fields as TransactionLike<string>).unsignedSerialized, signed.unsignedSerialized);
              return signed.serialized;
            }
          }, transport: {
            async getNetwork() { state.chainReads++; if (state.chainReads === 2) await state.onFinalChain(); return { chainId: 8022833n }; },
            async getCode(address: string) { await state.onCode(); return address.toLowerCase() === terms.payment.payer ? '0x' : state.codeMismatch ? '0x6001' : runtimeCode; },
            async getTransactionCount() { return fees.nonce; }, async getBalance() { return 10n ** 20n; },
            async broadcastTransaction(raw: string) {
              state.broadcasts++; await state.onBroadcast(); assert.equal(raw, signed.serialized);
              assert.equal((await ctx.executionStore.inspect(ctx.request.requestId))?.txHash, signed.hash);
              if (state.failAck) throw new Error('SYNTHETIC_RPC_SECRET');
              return { hash: signed.hash! };
            }
          }
        } });
    }
  };
  return { terms, state, signed, options, approvalStore, approvalExpiry,
    async prepareApproval() {
      // Independent explicit operator step, BEFORE execute/authorize. No signer or
      // transport is supplied; use the actual runtime preview rather than a hash stub.
      const canonical = defineBusinessPaymentTerms(terms);
      const binding = businessPaymentTermsBinding(canonical);
      const { reservation } = await createLocalBusinessPaymentStore(businessScope).reserve(canonical);
      const requestId = reservation.workflowRequestId;
      const paymentPolicy = defineWorkflowPaymentPolicy({ id: `b2b-${binding.termsDigest}`, requestId,
        chainId: canonical.payment.chainId, sender: canonical.payment.payer, recipient: canonical.payment.recipient,
        asset: canonical.payment.asset, amount: goal.amount, maxGasFeeWei: canonical.payment.maxGasFeeWei,
        confirmation: canonical.payment.confirmation });
      const preview = await createEvmPaymentWorkflow({ executionStore: createLocalWorkflowExecutionStore(), paymentPolicy })
        .start({ ...fees, requestId, walletName: 'synthetic-buyer', from: canonical.payment.payer,
          chainId: canonical.payment.chainId, goal });
      const { schemaVersion: _schema, state: _state, ...payment } = preview;
      return approvalStore.approve({ businessKey: binding.businessKey, termsDigest: binding.termsDigest, terms: canonical, paymentPolicy, payment }, { expiresAt: approvalExpiry });
    },
    execute: () => createLocalBusinessPaymentExecutor(options).execute(terms, fees) };
}

for (const token of [false, true]) {
  const label = token ? 'ERC20' : 'native';
  test(`${label} B2 uses existing exact-byte v3 runtime and binds complete terms in approval action`, () => isolated(async () => {
    const f = fixture(token); const result = await f.execute();
    const ctx = f.state.context!, saved = await ctx.executionStore.inspect(result.requestId);
    assert.equal(result.txHash, f.signed.hash); assert.equal(saved?.state, 'submitted');
    const policy = workflowPaymentPolicyBinding(ctx.paymentPolicy);
    const expected = createHash('sha256').update(JSON.stringify({ request: f.state.reviews[0].payment.request,
      unsignedTransactionHash: f.state.reviews[0].payment.unsignedTransactionHash, paymentPolicy: policy })).digest('hex');
    assert.equal(saved?.action?.approvalReference, `approval-v1:${expected}`);
    assert.equal(policy.id, `b2b-${businessPaymentTermsBinding(f.terms).termsDigest}`);
    assert.equal(f.state.verifications, 3); assert.equal(f.state.signatures, 1); assert.equal(f.state.broadcasts, 1);
    assert.equal(result.paymentVerified, false); assert.equal(result.authorizationVerified, false);
    assert.equal(result.finality, 'not-assessed'); assert.equal(result.resubmissionAllowed, false);
    await assert.rejects(f.execute(), { code: 'BUSINESS_PAYMENT_ORIGINAL_EXECUTION_BLOCKED' });
    assert.equal(f.state.signatures, 1);
  }));
  for (const stage of ['approval', 'code-read', 'signer-address', 'sign', 'final-chain'] as const) {
    for (const fault of ['expiry', 'revocation'] as const) {
      test(`${label} ${fault} during ${stage}: no next sign/send`, () => isolated(async () => {
        const f = fixture(token);
        const change = async () => { await Promise.resolve();
          if (fault === 'expiry') f.state.time = Date.parse(f.terms.validity.expiresAt);
          else f.state.approved = false;
        };
        if (stage === 'approval') f.state.onVerify = change;
        if (stage === 'code-read') f.state.onCode = change;
        if (stage === 'signer-address') f.state.onAddress = change;
        if (stage === 'sign') f.state.onSign = change;
        if (stage === 'final-chain') f.state.onFinalChain = change;
        await assert.rejects(f.execute(), { code: 'WORKFLOW_EXECUTION_UNCERTAIN' });
        const didSign = stage === 'sign' || stage === 'final-chain';
        assert.equal(f.state.signatures, didSign ? 1 : 0); assert.equal(f.state.broadcasts, 0);
        const saved = await f.state.context!.executionStore.inspect(f.state.context!.request.requestId);
        assert.equal(saved?.state, 'unknown'); assert.equal(saved.txHash, didSign ? f.signed.hash : undefined);
        await assert.rejects(f.execute()); assert.equal(f.state.broadcasts, 0);
      }));
    }
  }
  test(`${label} ACK-loss cold recovery retains original hash and ciphertext with zero second callbacks`, () => isolated(async root => {
    const f = fixture(token); f.state.failAck = true;
    await assert.rejects(f.execute(), { code: 'WORKFLOW_EXECUTION_UNCERTAIN' });
    const id = f.state.context!.request.requestId;
    const filename = path.join(root, 'workflow-executions', `${id}.goal.json`), before = fs.readFileSync(filename);
    const fresh = fixture(token); await assert.rejects(fresh.execute(), { code: 'BUSINESS_PAYMENT_ORIGINAL_EXECUTION_BLOCKED' });
    assert.equal(fresh.state.signatures, 0); assert.equal(fresh.state.verifications, 0);
    assert.deepEqual(fs.readFileSync(filename), before);
    assert.equal((await createLocalWorkflowExecutionStore().inspect(id))?.txHash, f.signed.hash);
  }));
}

test('ERC20 runtime code mismatch remains a protected pre-sign refusal', () => isolated(async () => {
  const f = fixture(true); f.state.codeMismatch = true;
  await assert.rejects(f.execute(), { code: 'WORKFLOW_EXECUTION_UNCERTAIN' });
  assert.equal(f.state.signatures, 0); assert.equal(f.state.broadcasts, 0);
}));
test('captured revalidation method cannot be replaced during preflight', () => isolated(async () => {
  const f = fixture(false); f.state.onCode = async () => { f.state.approved = false; };
  f.state.onRuntime = ctx => {
    assert.throws(() => { ctx.revalidate = async () => {}; }, TypeError);
  };
  await assert.rejects(f.execute()); assert.equal(f.state.signatures, 0);
}));

for (const token of [false, true]) test('expiry after broadcast does not turn a submitted result into retry permission', () => isolated(async () => {
  const f = fixture(token);
  f.state.onBroadcast = async () => { f.state.time = Date.parse(f.terms.validity.expiresAt); f.state.approved = false; };
  const result = await f.execute();
  assert.equal(result.txHash, f.signed.hash); assert.equal(result.resubmissionAllowed, false);
  assert.equal((await f.state.context!.executionStore.inspect(result.requestId))?.state, 'submitted');
  assert.equal(f.state.signatures, 1); assert.equal(f.state.broadcasts, 1);
}));

for (const token of [false, true]) {
  const label = token ? 'ERC20' : 'native';
  test(`${label} persisted host approval composes with the original protected runtime`, () => isolated(async () => {
    const f = fixture(token, true); await f.prepareApproval();
    assert.equal(f.state.signatures, 0); assert.equal(f.state.broadcasts, 0);
    const result = await f.execute();
    assert.equal(f.state.verifications, 3); assert.equal(f.state.signatures, 1); assert.equal(f.state.broadcasts, 1);
    assert.equal(result.txHash, f.signed.hash); assert.equal(result.authorizationVerified, false);
    assert.equal(result.paymentVerified, false); assert.equal(result.resubmissionAllowed, false);
    await assert.rejects(f.execute(), { code: 'BUSINESS_PAYMENT_ORIGINAL_EXECUTION_BLOCKED' });
    assert.equal(f.state.signatures, 1); assert.equal(f.state.broadcasts, 1);
  }));
  test(`${label} verifier never creates missing approval or prompts`, () => isolated(async () => {
    const f = fixture(token, true);
    await assert.rejects(f.execute(), { code: 'WORKFLOW_EXECUTION_UNCERTAIN' });
    assert.equal(f.state.signatures, 0); assert.equal(f.state.broadcasts, 0);
    assert.equal(fs.existsSync(path.join(process.env.ZK_AGENT_STORAGE_DIR!, 'business-payment-approvals')), false);
  }));
  for (const stage of ['signer-address', 'sign', 'final-chain'] as const) {
    for (const fault of ['revocation', 'approval-expiry'] as const) {
      test(`${label} persisted ${fault} during ${stage} prevents the next callback`, () => isolated(async () => {
        const f = fixture(token, true); await f.prepareApproval();
        const change = async () => {
          if (fault === 'revocation') await f.approvalStore.revoke(f.terms);
          else f.state.time = Date.parse(f.approvalExpiry); // terms remain valid
        };
        if (stage === 'signer-address') f.state.onAddress = change;
        if (stage === 'sign') f.state.onSign = change;
        if (stage === 'final-chain') f.state.onFinalChain = change;
        await assert.rejects(f.execute(), { code: 'WORKFLOW_EXECUTION_UNCERTAIN' });
        const didSign = stage !== 'signer-address';
        assert.equal(f.state.signatures, didSign ? 1 : 0); assert.equal(f.state.broadcasts, 0);
        const saved = await createLocalWorkflowExecutionStore().inspect(f.state.context!.request.requestId);
        assert.equal(saved?.state, 'unknown'); assert.equal(saved.txHash, didSign ? f.signed.hash : undefined);
        await assert.rejects(f.execute(), { code: 'BUSINESS_PAYMENT_ORIGINAL_EXECUTION_BLOCKED' });
        assert.equal(f.state.broadcasts, 0);
      }));
    }
  }
  test(`${label} persisted approval cannot be issued inside the submitting authorize barrier`, () => isolated(async () => {
    const f = fixture(token, true); let attempts = 0;
    f.state.onVerify = async () => {
      attempts++;
      await assert.rejects(f.approvalStore.approve(f.state.reviews[0], { expiresAt: f.approvalExpiry }),
        { code: 'BUSINESS_PAYMENT_APPROVAL_ORIGINAL_BLOCKED' });
    };
    await assert.rejects(f.execute(), { code: 'WORKFLOW_EXECUTION_UNCERTAIN' });
    assert.equal(attempts, 1); assert.equal(f.state.signatures, 0); assert.equal(f.state.broadcasts, 0);
  }));
  test(`${label} persisted approval does not grant resubmission after ACK loss`, () => isolated(async root => {
    const f = fixture(token, true); await f.prepareApproval(); f.state.failAck = true;
    await assert.rejects(f.execute(), { code: 'WORKFLOW_EXECUTION_UNCERTAIN' });
    const ctx = f.state.context!, saved = await ctx.executionStore.inspect(ctx.request.requestId);
    assert.equal(saved?.state, 'unknown'); assert.equal(saved.txHash, f.signed.hash);
    const file = path.join(root, 'workflow-executions', `${ctx.request.requestId}.goal.json`), bytes = fs.readFileSync(file);
    const fresh = fixture(token, true);
    await assert.rejects(fresh.execute(), { code: 'BUSINESS_PAYMENT_ORIGINAL_EXECUTION_BLOCKED' });
    assert.equal(fresh.state.signatures, 0); assert.equal(fresh.state.broadcasts, 0); assert.equal(fresh.state.verifications, 0);
    assert.deepEqual(fs.readFileSync(file), bytes);
    await assert.rejects(fresh.approvalStore.approve(f.state.reviews[0], { expiresAt: f.approvalExpiry }),
      { code: 'BUSINESS_PAYMENT_APPROVAL_ORIGINAL_BLOCKED' });
  }));
}
