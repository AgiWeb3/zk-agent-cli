import assert from 'node:assert/strict';
import { createLocalWorkflowExecutionStore, type WorkflowExecutionStore } from '@zk-agent/agent-core';
import { Transaction, type TransactionLike, type TransactionRequest } from 'ethers';
import { buildUnsignedEvmPayment } from '../../src/evm-payment-candidate.js';
import type { EvmPaymentSubmissionDependencies, EvmPaymentWorkflowRunInput,
  EvmPaymentWorkflowStartInput } from '../../src/evm-payment-workflow.js';
import { candidateInput } from './evm-workflow-input.js';

// Fixed public synthetic signature, matching the retained E2.5/7 fixtures. No signing key/algorithm.
export function workflowFixture(store: WorkflowExecutionStore, token = false) {
  const payment = candidateInput(token);
  const signed = Transaction.from(buildUnsignedEvmPayment(payment).unsignedSerialized);
  signed.signature = { r: '0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798',
    s: `0x${'22'.repeat(32)}`, yParity: 0 };
  const requestId = token ? 'public-token' : 'public-native';
  const fees = { nonce: payment.nonce, gasLimit: payment.gasLimit,
    maxFeePerGas: payment.maxFeePerGas, maxPriorityFeePerGas: payment.maxPriorityFeePerGas };
  const start: EvmPaymentWorkflowStartInput = { ...fees, requestId, walletName: 'synthetic-only',
    chainId: payment.capability.chainId, from: signed.from!, goal: structuredClone(payment.goal) };
  const run: EvmPaymentWorkflowRunInput = { ...fees, requestId, broadcast: true };
  const events: string[] = [];
  const submission: EvmPaymentSubmissionDependencies = {
    async authorize(review) {
      events.push('authorize');
      assert.equal(review.request.requestId, requestId);
      assert.equal(review.unsignedTransactionHash, signed.unsignedHash);
      assert.equal(Object.isFrozen(review), true); assert.equal(Object.isFrozen(review.request.goal), true);
      assert.equal(Object.isFrozen(review.transaction), true);
      const record = await store.inspect(requestId);
      assert.equal(record?.state, 'submitting'); assert.equal(record.locked, true); assert.equal(record.txHash, undefined);
      return true;
    },
    signer: {
      async getAddress() { events.push('address'); return start.from; },
      async signTransaction(tx: TransactionRequest) {
        events.push('sign'); const { from, ...fields } = tx;
        assert.equal(from, start.from);
        assert.equal(Transaction.from(fields as TransactionLike<string>).unsignedSerialized, signed.unsignedSerialized);
        return signed.serialized;
      }
    },
    transport: {
      async getNetwork() { events.push('chain'); return { chainId: BigInt(start.chainId) }; },
      async getCode() { events.push('code'); return '0x'; },
      async getTransactionCount() { events.push('nonce'); return payment.nonce; },
      async getBalance() { events.push('balance'); return 10n ** 25n; },
      async broadcastTransaction(raw) {
        events.push('broadcast'); assert.equal(raw, signed.serialized);
        const record = await createLocalWorkflowExecutionStore().inspect(requestId);
        assert.equal(record?.state, 'submitting'); assert.equal(record.txHash, signed.hash); assert.equal(record.locked, true);
        return { hash: signed.hash! };
      }
    }
  };
  return { start, run, submission, events, signed };
}
