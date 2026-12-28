// Public synthetic review. Encoding/signature correctness is tested by provider composition.
import { defineWorkflowPaymentPolicy, workflowPaymentPolicyBinding } from '@zk-agent/agent-core';
import { defineBusinessPaymentTerms, businessPaymentTermsBinding } from '../../src/business-terms.ts';
import { businessTerms, businessRequest, mockTxHash } from './business-payment.mjs';
export const approvalClock = Date.parse('2026-12-27T12:00:00.000Z');
export const approvalExpiry = { expiresAt: '2026-12-27T13:00:00.000Z' };
export function approvalReview() {
  const terms = defineBusinessPaymentTerms(businessTerms());
  const { businessKey, termsDigest } = businessPaymentTermsBinding(terms);
  const request = businessRequest({ terms, workflowRequestId: `b2b-${businessKey}` });
  const paymentPolicy = defineWorkflowPaymentPolicy({ id: `b2b-${termsDigest}`, requestId: request.requestId,
    chainId: terms.payment.chainId, sender: terms.payment.payer, recipient: terms.payment.recipient,
    asset: terms.payment.asset, amount: '1.25', maxGasFeeWei: terms.payment.maxGasFeeWei,
    confirmation: terms.payment.confirmation });
  return structuredClone({ businessKey, termsDigest, terms, paymentPolicy, payment: {
    scope: 'os-evm-payment-workflow', mode: 'preview', request, paymentPolicy: workflowPaymentPolicyBinding(paymentPolicy),
    unsignedTransactionHash: mockTxHash,
    transaction: { type: 2, chainId: terms.payment.chainId, nonce: 0, to: terms.payment.asset.address,
      data: `0xa9059cbb${terms.payment.recipient.slice(2).padStart(64, '0')}${BigInt(terms.payment.amountBaseUnits).toString(16).padStart(64, '0')}`,
      value: '0', gasLimit: '53000', maxFeePerGas: '100', maxPriorityFeePerGas: '10' },
    authorizationVerified: false, assetIdentityVerified: false, paymentVerified: false,
    finality: 'not-assessed', resubmissionAllowed: false
  } });
}
