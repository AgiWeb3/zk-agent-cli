import { isDeepStrictEqual } from 'node:util';

import {
  AgentError, assertWorkflowPaymentPolicy, createLocalWorkflowExecutionStore,
  defineWorkflowPaymentPolicy, storageDir, workflowPaymentPolicyBinding,
  type SignedHashWorkflowExecutionStore, type WorkflowExecutionRequest,
  type WorkflowPaymentPolicy, type WorkflowPaymentPolicyBinding
} from '@zk-agent/agent-core';

import { createLocalBusinessPaymentStore, type BusinessPaymentScope } from './business-reservation.js';
import { businessPaymentTermsBinding, defineBusinessPaymentTerms, type BusinessPaymentTerms } from './business-terms.js';

export interface BusinessPaymentFees {
  nonce: number;
  gasLimit: string;
  maxFeePerGas: string;
  maxPriorityFeePerGas: string;
}
/** Structural subset of the existing protected EVM runtime review, not a new wire protocol. */
export interface BusinessPaymentReview {
  request: WorkflowExecutionRequest;
  paymentPolicy?: WorkflowPaymentPolicyBinding;
  unsignedTransactionHash: string;
  transaction: { gasLimit: string; maxFeePerGas: string };
}
export interface BusinessPaymentApproval {
  businessKey: string;
  termsDigest: string;
  terms: BusinessPaymentTerms;
  paymentPolicy: WorkflowPaymentPolicy;
  payment: BusinessPaymentReview;
}
export interface BusinessPaymentRuntimeContext {
  request: WorkflowExecutionRequest;
  paymentPolicy: WorkflowPaymentPolicy;
  executionStore: SignedHashWorkflowExecutionStore;
  authorize(payment: BusinessPaymentReview): Promise<boolean>;
  revalidate(): Promise<void>;
}
export interface BusinessPaymentSubmission {
  txHash: string;
  paymentVerified: false;
  resubmissionAllowed: false;
  finality: 'not-assessed';
}

function refuse(code: string): never {
  throw new AgentError(`BUSINESS_PAYMENT_${code}`,
    'Business payment binding or current host approval is unavailable. Preserve the original business and workflow records; do not retry or replace the identity.');
}
function freeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}
function decimalAmount(units: string, decimals: number): string {
  if (decimals === 0) return units;
  const padded = units.padStart(decimals + 1, '0');
  const fraction = padded.slice(-decimals).replace(/0+$/, '');
  return padded.slice(0, -decimals) + (fraction ? `.${fraction}` : '');
}
function feeSnapshot(original: BusinessPaymentFees): BusinessPaymentFees {
  let input: BusinessPaymentFees;
  try { input = structuredClone(original); } catch { return refuse('EXECUTION_INPUT_INVALID'); }
  const keys = ['nonce', 'gasLimit', 'maxFeePerGas', 'maxPriorityFeePerGas'];
  if (!input || typeof input !== 'object' || Object.keys(input).length !== keys.length ||
      !keys.every(key => Object.hasOwn(input, key)) || !Number.isSafeInteger(input.nonce) || input.nonce < 0) {
    refuse('EXECUTION_INPUT_INVALID');
  }
  for (const value of [input.gasLimit, input.maxFeePerGas, input.maxPriorityFeePerGas]) {
    if (typeof value !== 'string' || !/^(0|[1-9][0-9]{0,77})$/.test(value) || BigInt(value) >= 1n << 256n) {
      refuse('EXECUTION_INPUT_INVALID');
    }
  }
  if (BigInt(input.gasLimit) === 0n || BigInt(input.maxFeePerGas) === 0n ||
      BigInt(input.maxPriorityFeePerGas) > BigInt(input.maxFeePerGas)) refuse('EXECUTION_INPUT_INVALID');
  return Object.freeze(input);
}

/** Internal trusted-host composition, NOT exported by agent-pay or any public agent surface.
 * The injected factory must use createEvmPaymentWorkflow with this exact store/policy,
 * authorize and revalidate hooks. It is not an untrusted plugin or signing boundary.
 * There is no key/signer/transport discovery, public request override or retry loop.
 */
export function createLocalBusinessPaymentExecutor(options: {
  scope: BusinessPaymentScope;
  walletName: string;
  verifyApproval(review: BusinessPaymentApproval): Promise<boolean>;
  createRuntime(context: BusinessPaymentRuntimeContext): {
    run(input: BusinessPaymentFees & { requestId: string; broadcast: true }): Promise<BusinessPaymentSubmission>;
  };
  /** Trusted host clock; tests inject time without changing production/global clocks. */
  now?: () => number;
}) {
  const businesses = createLocalBusinessPaymentStore(options.scope);
  const store = createLocalWorkflowExecutionStore();
  const root = storageDir(false), walletName = options.walletName;
  if (typeof walletName !== 'string' || !walletName.trim() || walletName.length > 128 ||
      typeof options.verifyApproval !== 'function' || typeof options.createRuntime !== 'function' ||
      (options.now !== undefined && typeof options.now !== 'function')) refuse('EXECUTION_INPUT_INVALID');
  const verifyApproval = options.verifyApproval.bind(options);
  const createRuntime = options.createRuntime.bind(options);
  const now = options.now?.bind(options) ?? Date.now;
  function current(terms: BusinessPaymentTerms): void {
    if (storageDir(false) !== root) refuse('STORAGE_ROOT_CHANGED');
    const time = now();
    if (!Number.isSafeInteger(time) || time < Date.parse(terms.validity.notBefore) ||
        time >= Date.parse(terms.validity.expiresAt)) refuse('OUTSIDE_VALIDITY');
  }

  return Object.freeze({
    async execute(originalTerms: unknown, originalFees: BusinessPaymentFees) {
      const terms = defineBusinessPaymentTerms(originalTerms), fees = feeSnapshot(originalFees);
      const { businessKey, termsDigest } = businessPaymentTermsBinding(terms);
      const requestId = `b2b-${businessKey}`, asset = terms.payment.asset;
      // The installed protected EVM runtime uses ethers FixedNumber (maximum 80 decimals).
      // B1 may retain higher-decimal terms for comparison; they are not executable here.
      if (asset.kind === 'erc20' && asset.decimals > 80) refuse('EXECUTION_ASSET_UNSUPPORTED');
      const amount = decimalAmount(terms.payment.amountBaseUnits, asset.kind === 'native' ? 18 : asset.decimals);
      const request: WorkflowExecutionRequest = freeze({ requestId, walletName,
        walletAddress: terms.payment.payer, chainId: terms.payment.chainId,
        goal: { intent: asset.kind === 'native' ? 'send-native' : 'send-token',
          to: terms.payment.recipient, amount, paymaster: { mode: 'none' },
          ...(asset.kind === 'erc20' ? { tokenAddress: asset.address, decimals: asset.decimals } : {}) }
      } as WorkflowExecutionRequest);
      // Policy identity carries the COMPLETE terms digest into the existing action fingerprint.
      // Neither this digest nor matching host pins constitutes approval.
      const policy = defineWorkflowPaymentPolicy({ id: `b2b-${termsDigest}`, requestId,
        chainId: request.chainId, sender: request.walletAddress, recipient: terms.payment.recipient,
        amount, asset, maxGasFeeWei: terms.payment.maxGasFeeWei, confirmation: terms.payment.confirmation });
      assertWorkflowPaymentPolicy(policy, request, BigInt(fees.gasLimit) * BigInt(fees.maxFeePerGas));
      current(terms);
      const { reservation } = await businesses.reserve(terms);
      current(terms);
      if (reservation.workflowRequestId !== requestId || reservation.termsDigest !== termsDigest) refuse('ORIGINAL_REQUEST_MISMATCH');
      const existing = await store.inspect(requestId);
      current(terms);
      if (existing === null) {
        // Exclusive allocation, never adopt/replace a request created by a racing process.
        await store.createSignedHashRequest(request);
      } else {
        if (existing.schemaVersion !== 3 || existing.provenance !== 'new-request' ||
            !isDeepStrictEqual(existing.request, request)) refuse('ORIGINAL_REQUEST_MISMATCH');
        if (existing.locked || !['reserved', 'prepared'].includes(existing.state)) refuse('ORIGINAL_EXECUTION_BLOCKED');
        await store.assertRequest(request);
      }
      current(terms);
      let approvedReview: BusinessPaymentApproval | undefined;
      async function revalidate(): Promise<void> {
        current(terms);
        if (!approvedReview) refuse('APPROVAL_REQUIRED');
        const state = await businesses.inspect(terms);
        current(terms);
        if (state.locked || !state.reservation || state.reservation.workflowRequestId !== requestId ||
            state.reservation.termsDigest !== termsDigest) refuse('ORIGINAL_EXECUTION_BLOCKED');
        let approved: boolean;
        try { approved = await verifyApproval(approvedReview); }
        catch { return refuse('APPROVAL_REQUIRED'); }
        current(terms);
        if (approved !== true) refuse('APPROVAL_REQUIRED');
      }
      const runtime = createRuntime(Object.freeze({ request, paymentPolicy: policy, executionStore: store,
        async authorize(original: BusinessPaymentReview): Promise<boolean> {
          current(terms);
          let review: BusinessPaymentReview;
          try { review = freeze(structuredClone(original)); } catch { return refuse('APPROVAL_REVIEW_MISMATCH'); }
          if (!review || !isDeepStrictEqual(review.request, request) ||
              !isDeepStrictEqual(review.paymentPolicy, workflowPaymentPolicyBinding(policy)) ||
              typeof review.unsignedTransactionHash !== 'string' || !/^0x[a-f0-9]{64}$/.test(review.unsignedTransactionHash) ||
              review.transaction?.gasLimit !== fees.gasLimit || review.transaction?.maxFeePerGas !== fees.maxFeePerGas) {
            refuse('APPROVAL_REVIEW_MISMATCH');
          }
          if (approvedReview) refuse('APPROVAL_REVIEW_MISMATCH');
          approvedReview = freeze({ businessKey, termsDigest, terms, paymentPolicy: policy, payment: review });
          await revalidate();
          return true;
        }, revalidate }));
      current(terms);
      const result = await runtime.run(Object.freeze({ ...fees, requestId, broadcast: true }));
      return Object.freeze({ ...result, businessKey, termsDigest, requestId,
        authorizationVerified: false as const, assetIdentityVerified: false as const,
        paymentVerified: false as const, resubmissionAllowed: false as const, finality: 'not-assessed' as const });
    }
  });
}
