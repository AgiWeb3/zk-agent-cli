import { createHash } from 'node:crypto';
import { AgentError, OS_EVM_PAYMENT_CANDIDATE, defineWorkflowPaymentPolicy, assertWorkflowPaymentPolicy, workflowPaymentPolicyBinding,
  type WorkflowPaymentPolicy, type WorkflowPaymentPolicyBinding, requireSignedHashWorkflowExecutionStore,
  type LocalWorkflowPaymentAction, type WorkflowExecutionRequest, type WorkflowExecutionStore,
  type WorkflowPaymentGoal } from '@zk-agent/agent-core';
import { Transaction, type Signer } from 'ethers';

import { buildUnsignedEvmPayment } from './evm-payment-candidate.js';
import { submitProtectedEvmPayment, type EvmPaymentTransport } from './evm-payment-submission.js';
import { inspectPendingEvmPayment, inspectPendingAssetCode, paymentReadCheckError,
  type EvmPaymentReadTransport } from './evm-payment-preflight.js';

export interface EvmPaymentWorkflowFees {
  nonce: number;
  gasLimit: string;
  maxFeePerGas: string;
  maxPriorityFeePerGas: string;
}
export interface EvmPaymentWorkflowStartInput extends EvmPaymentWorkflowFees {
  requestId: string;
  walletName: string;
  from: string;
  chainId: number;
  goal: WorkflowPaymentGoal;
}
export interface EvmPaymentWorkflowCheckInput extends EvmPaymentWorkflowFees {
  requestId: string;
}
export interface EvmPaymentWorkflowRunInput extends EvmPaymentWorkflowCheckInput {
  broadcast?: boolean;
}
export interface EvmPaymentWorkflowPreview {
  paymentPolicy?: WorkflowPaymentPolicyBinding;
  scope: 'os-evm-payment-workflow';
  mode: 'preview';
  request: WorkflowExecutionRequest;
  unsignedTransactionHash: string;
  transaction: {
    type: number; chainId: number; nonce: number; to: string; data: string;
    value: string; gasLimit: string; maxFeePerGas: string; maxPriorityFeePerGas: string;
  };
  authorizationVerified: false;
  assetIdentityVerified: false;
  paymentVerified: false;
  finality: 'not-assessed';
  resubmissionAllowed: false;
}
export interface EvmPaymentWorkflowCheck extends Omit<EvmPaymentWorkflowPreview, 'mode'> {
  mode: 'check';
  readOnly: true;
  readiness: 'pending-checks-passed';
  pendingNonce: number;
  pendingNativeBalanceWei: string;
  requiredNativeBalanceWei: string;
  runtimeCodePin: 'matched-pending-code' | 'not-configured';
  signerChecked: false;
  tokenBalance: 'not-assessed';
  executionSimulation: 'not-performed';
  consistency: 'non-atomic-pending-reads';
}

/** Configured by the trusted host, never accepted in agent/CLI JSON. No hidden retries. */
export interface EvmPaymentSubmissionDependencies {
  signer: Pick<Signer, 'getAddress' | 'signTransaction'>;
  transport: EvmPaymentTransport;
  authorize(payment: EvmPaymentWorkflowPreview): Promise<boolean>;
  /** Internal host lease check; never accepted from agent JSON or used to prompt. */
  revalidate?: () => Promise<void>;
}

const fees = ['nonce', 'gasLimit', 'maxFeePerGas', 'maxPriorityFeePerGas'];
function invalid(): never {
  throw new AgentError('EVM_PAYMENT_WORKFLOW_INPUT_INVALID',
    'Use an explicit OS EOA native/token payment, bounded request ID and exact nonce/gas/fees. Unknown fields, authority flags and credential/RPC overrides are not accepted.');
}
function shape(input: unknown, allowed: string[]): asserts input is Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some((key) => !allowed.includes(key))) invalid();
}
function snapshot<T>(input: T): T {
  try { return structuredClone(input); } catch { return invalid(); }
}
function id(value: unknown): asserts value is string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(value)) invalid();
}
function freeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}
function payment(request: WorkflowExecutionRequest, input: EvmPaymentWorkflowFees) {
  if (request.chainId !== OS_EVM_PAYMENT_CANDIDATE.chainId) invalid();
  shape(request.goal, ['intent', 'to', 'amount', 'paymaster',
    ...(request.goal?.intent === 'send-token' ? ['tokenAddress', 'decimals', 'symbol'] : [])]);
  if (request.goal.paymaster !== undefined) shape(request.goal.paymaster, ['mode']);
  return { capability: { ...OS_EVM_PAYMENT_CANDIDATE }, from: request.walletAddress, goal: request.goal,
    nonce: input.nonce, gasLimit: input.gasLimit, maxFeePerGas: input.maxFeePerGas,
    maxPriorityFeePerGas: input.maxPriorityFeePerGas };
}
function preview(request: WorkflowExecutionRequest, input: EvmPaymentWorkflowFees, policy?: WorkflowPaymentPolicy): EvmPaymentWorkflowPreview {
  const candidate = buildUnsignedEvmPayment(payment(request, input));
  const tx = candidate.transaction;
  if (policy) assertWorkflowPaymentPolicy(policy, request, tx.gasLimit * tx.maxFeePerGas);
  return { ...(policy ? { paymentPolicy: workflowPaymentPolicyBinding(policy) } : {}),
    scope: 'os-evm-payment-workflow', mode: 'preview', request: snapshot(request),
    unsignedTransactionHash: Transaction.from(candidate.unsignedSerialized).unsignedHash,
    transaction: { type: tx.type, chainId: tx.chainId, nonce: tx.nonce, to: tx.to, data: tx.data,
      value: tx.value.toString(), gasLimit: tx.gasLimit.toString(), maxFeePerGas: tx.maxFeePerGas.toString(),
      maxPriorityFeePerGas: tx.maxPriorityFeePerGas.toString() }, authorizationVerified: false,
    assetIdentityVerified: false, paymentVerified: false, finality: 'not-assessed', resubmissionAllowed: false };
}
function capture(input?: EvmPaymentSubmissionDependencies): EvmPaymentSubmissionDependencies | undefined {
  if (input === undefined) return undefined;
  try {
    return { authorize: input.authorize.bind(input),
      ...(input.revalidate === undefined ? {} : { revalidate: input.revalidate.bind(input) }), signer: {
      getAddress: input.signer.getAddress.bind(input.signer),
      signTransaction: input.signer.signTransaction.bind(input.signer)
    }, transport: {
      getNetwork: input.transport.getNetwork.bind(input.transport),
      getCode: input.transport.getCode.bind(input.transport),
      getBalance: input.transport.getBalance.bind(input.transport),
      getTransactionCount: input.transport.getTransactionCount.bind(input.transport),
      broadcastTransaction: input.transport.broadcastTransaction.bind(input.transport)
    } };
  } catch {
    throw new AgentError('EVM_PAYMENT_SUBMISSION_DEPENDENCIES_REQUIRED',
      'Broadcast requires a host-configured signer, single-attempt transport and exact-payment authorizer. No wallet, RPC or credential fallback exists.');
  }
}

function captureReadTransport(input?: EvmPaymentReadTransport): EvmPaymentReadTransport | undefined {
  if (input === undefined) return undefined;
  try {
    return { getNetwork: input.getNetwork.bind(input), getCode: input.getCode.bind(input),
      getTransactionCount: input.getTransactionCount.bind(input), getBalance: input.getBalance.bind(input) };
  } catch {
    throw new AgentError('EVM_PAYMENT_READ_TRANSPORT_REQUIRED',
      'Payment checks require an explicit host read-only transport. No signer, submission transport, wallet, RPC or credential fallback exists.');
  }
}

/** No environment/wallet reads, default network, implicit RPC, signing or retry.
 * Start reserves only a new v3 identity. Preview is not approval or a fee reservation.
 * First submission binds exact unsigned bytes; authorization runs inside its durable barrier.
 */
export function createEvmPaymentWorkflow(dependencies: {
  executionStore?: WorkflowExecutionStore;
  submission?: EvmPaymentSubmissionDependencies;
  readTransport?: EvmPaymentReadTransport;
  paymentPolicy?: WorkflowPaymentPolicy;
}) {
  const policy = dependencies.paymentPolicy === undefined ? undefined : defineWorkflowPaymentPolicy(dependencies.paymentPolicy);
  const store = dependencies.executionStore;
  const submission = capture(dependencies.submission);
  const readTransport = captureReadTransport(dependencies.readTransport);
  async function originalRequest(requestId: string) {
    const evidence = snapshot(await requireSignedHashWorkflowExecutionStore(store).inspect(requestId));
    if (!evidence || evidence.provenance !== 'new-request' || evidence.schemaVersion !== 3 || !evidence.request) {
      throw new AgentError('EVM_PAYMENT_WORKFLOW_V3_REQUIRED',
        'Use the original explicitly reserved v3 payment. No legacy migration, unsigned upgrade or new-ID retry is allowed.');
    }
    if (evidence.locked || !['reserved', 'prepared'].includes(evidence.state)) {
      throw new AgentError('WORKFLOW_EXECUTION_UNCERTAIN',
        'The original request is locked or already attempted. Use its read-only recovery plan; never retry or replace the identity.');
    }
    return evidence.request;
  }
  return {
    async start(original: EvmPaymentWorkflowStartInput) {
      const input = snapshot(original);
      shape(input, [...fees, 'requestId', 'walletName', 'from', 'chainId', 'goal']);
      id(input.requestId);
      if (typeof input.walletName !== 'string' || !input.walletName.trim() || input.walletName.length > 128) invalid();
      const request: WorkflowExecutionRequest = { requestId: input.requestId, walletName: input.walletName,
        walletAddress: input.from, chainId: input.chainId, goal: input.goal };
      const result = preview(request, input, policy);
      await requireSignedHashWorkflowExecutionStore(store).createSignedHashRequest(request);
      return { ...result, schemaVersion: 3 as const, state: 'reserved' as const };
    },
    async check(original: EvmPaymentWorkflowCheckInput): Promise<EvmPaymentWorkflowCheck> {
      const input = snapshot(original);
      shape(input, [...fees, 'requestId']); id(input.requestId);
      if (!readTransport) {
        throw new AgentError('EVM_PAYMENT_READ_TRANSPORT_REQUIRED',
          'Payment checks require an explicit host read-only transport. No signer, submission transport, wallet, RPC or credential fallback exists.');
      }
      const request = await originalRequest(input.requestId);
      const result = preview(request, input, policy);
      const candidate = buildUnsignedEvmPayment(payment(request, input));
      let observed;
      try {
        observed = await inspectPendingEvmPayment(candidate, readTransport);
        if (policy?.asset.kind === 'erc20') await inspectPendingAssetCode(policy.asset, readTransport);
        if ((await readTransport.getNetwork())?.chainId !== BigInt(request.chainId)) {
          throw new AgentError('EVM_PAYMENT_CHECK_CHAIN_MISMATCH', 'Chain changed');
        }
      } catch (error) { throw paymentReadCheckError(error); }
      const current = await originalRequest(input.requestId);
      if (JSON.stringify(current) !== JSON.stringify(request)) {
        throw new AgentError('WORKFLOW_EXECUTION_UNCERTAIN',
          'The original request changed during the check. Preserve the journal and use original-ID recovery; this check grants no submission authority.');
      }
      return { ...result, mode: 'check', readOnly: true, readiness: 'pending-checks-passed', ...observed,
        runtimeCodePin: policy?.asset.kind === 'erc20' ? 'matched-pending-code' : 'not-configured',
        signerChecked: false, tokenBalance: 'not-assessed',
        executionSimulation: 'not-performed', consistency: 'non-atomic-pending-reads' };
    },
    async run(original: EvmPaymentWorkflowRunInput) {
      const input = snapshot(original);
      shape(input, [...fees, 'requestId', 'broadcast']); id(input.requestId);
      if (input.broadcast !== undefined && typeof input.broadcast !== 'boolean') invalid();
      if (input.broadcast && !submission) {
        throw new AgentError('EVM_PAYMENT_SUBMISSION_DEPENDENCIES_REQUIRED',
          'Broadcast requires a host-configured signer, single-attempt transport and exact-payment authorizer. The stock CLI cannot load a wallet or grant authority from JSON.');
      }
      const adapter = requireSignedHashWorkflowExecutionStore(store);
      const request = await originalRequest(input.requestId);
      const result = preview(request, input, policy);
      if (!input.broadcast) return result;
      const action: LocalWorkflowPaymentAction = { ...snapshot(request), phase: 'goal',
        approvalReference: `approval-v1:${createHash('sha256').update(JSON.stringify({ request,
          unsignedTransactionHash: result.unsignedTransactionHash,
          ...(policy ? { paymentPolicy: result.paymentPolicy } : {}) })).digest('hex')}`,
        execution: { accountKind: 'eoa', profile: null, executionAddress: request.walletAddress,
          encoding: OS_EVM_PAYMENT_CANDIDATE.encoding } };
      const review = freeze(snapshot(result));
      const submitted = await submitProtectedEvmPayment({ request, action, payment: payment(request, input),
        broadcast: true, signedHashBeforeBroadcast: true,
        ...(policy?.asset.kind === 'erc20' ? { assetCodePin: { address: policy.asset.address, runtimeCodeHash: policy.asset.runtimeCodeHash } } : {}) }, { executionStore: adapter,
        signer: submission!.signer, transport: submission!.transport,
        revalidate: submission!.revalidate, authorize: async () => {
          if (await submission!.authorize(review) !== true) throw new Error('Payment not authorized');
        } });
      return { ...submitted, ...(policy ? { paymentPolicy: result.paymentPolicy } : {}),
        scope: 'os-evm-payment-workflow' as const };
    }
  };
}
