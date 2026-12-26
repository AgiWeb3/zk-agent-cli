import { createHash } from 'node:crypto';

import { AgentError } from './errors.js';
import { OS_EVM_PAYMENT_CANDIDATE } from './payment-capabilities.js';
import type { WorkflowExecutionRequest } from './workflow-execution.js';
import type { WorkflowRecoveryPlan } from './workflow-recovery-plan.js';

/** Trusted host pins, never agent input or proof of merchant/token identity. */
export interface WorkflowPaymentPolicy {
  id: string;
  requestId: string;
  chainId: number;
  sender: string;
  recipient: string;
  amount: string;
  asset: { kind: 'native' } | { kind: 'erc20'; address: string; decimals: number; runtimeCodeHash: string };
  maxGasFeeWei: string;
  confirmation: 'testnet-inclusion-only';
}
export interface WorkflowPaymentPolicyBinding {
  id: string;
  digest: string;
  confirmation: 'testnet-inclusion-only';
}
export interface WorkflowPaymentPolicyAssessment extends WorkflowPaymentPolicyBinding {
  configuration: 'current-host-policy';
  requestMatch: 'not-assessed' | 'matched-request-pins' | 'mismatch';
  confirmationStatus: 'not-observed' | 'observed-canonical-inclusion';
  runtimeCodePin: 'not-observed-by-recovery';
  feeExposure: 'not-observed-by-recovery';
  approvalBindingVerified: false;
  authorizationVerified: false;
  assetIdentityVerified: false;
  paymentVerified: false;
  finality: 'not-assessed';
  resubmissionAllowed: false;
}
const idPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
const addressPattern = /^0x[a-fA-F0-9]{40}$/;
const maxUint256 = (1n << 256n) - 1n;
function invalid(): never {
  throw new AgentError('WORKFLOW_PAYMENT_POLICY_INVALID',
    'Use explicit host pins for one OS testnet request, distinct nonzero sender/recipient, exact positive amount, native/ERC20 asset, gas ceiling and testnet-inclusion-only policy. No input grants authority or finality.');
}
function mismatch(): never {
  throw new AgentError('WORKFLOW_PAYMENT_POLICY_MISMATCH',
    'The original request or fee exposure does not match the host payment policy. No new submission is authorized; preserve any existing journal.');
}
function shape(value: unknown, keys: string[]): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(key => !keys.includes(key))) invalid();
}
function address(value: unknown): string {
  if (typeof value !== 'string' || !addressPattern.test(value) || BigInt(value) === 0n) invalid();
  return value.toLowerCase();
}

/** Validate, normalize and freeze before any storage/network await. No discovery or defaults. */
export function defineWorkflowPaymentPolicy(original: WorkflowPaymentPolicy): WorkflowPaymentPolicy {
  let input: WorkflowPaymentPolicy;
  try { input = structuredClone(original); } catch { return invalid(); }
  shape(input, ['id', 'requestId', 'chainId', 'sender', 'recipient', 'amount', 'asset', 'maxGasFeeWei', 'confirmation']);
  if (typeof input.id !== 'string' || !idPattern.test(input.id) ||
      typeof input.requestId !== 'string' || !idPattern.test(input.requestId) ||
      input.chainId !== OS_EVM_PAYMENT_CANDIDATE.chainId || input.confirmation !== 'testnet-inclusion-only') invalid();
  const sender = address(input.sender), recipient = address(input.recipient);
  if (sender === recipient) invalid();
  shape(input.asset, input.asset?.kind === 'native' ? ['kind'] : ['kind', 'address', 'decimals', 'runtimeCodeHash']);
  let asset: WorkflowPaymentPolicy['asset'];
  if (input.asset.kind === 'native') asset = { kind: 'native' };
  else if (input.asset.kind === 'erc20') {
    if (!Number.isInteger(input.asset.decimals) || input.asset.decimals < 0 || input.asset.decimals > 255 ||
        typeof input.asset.runtimeCodeHash !== 'string' || !/^0x[a-fA-F0-9]{64}$/.test(input.asset.runtimeCodeHash)) invalid();
    asset = { kind: 'erc20', address: address(input.asset.address), decimals: input.asset.decimals,
      runtimeCodeHash: input.asset.runtimeCodeHash.toLowerCase() };
  } else return invalid();
  const decimals = asset.kind === 'native' ? 18 : asset.decimals;
  if (typeof input.amount !== 'string' || input.amount.length > 335 ||
      !/^(0|[1-9][0-9]*)(\.[0-9]+)?$/.test(input.amount)) invalid();
  const [whole, fraction = ''] = input.amount.split('.');
  if (fraction.length > decimals) invalid();
  const units = BigInt(whole + fraction.padEnd(decimals, '0'));
  if (units <= 0n || units > maxUint256 || typeof input.maxGasFeeWei !== 'string' ||
      input.maxGasFeeWei.length > 78 || !/^[1-9][0-9]*$/.test(input.maxGasFeeWei) ||
      BigInt(input.maxGasFeeWei) > maxUint256) invalid();
  return Object.freeze({ id: input.id, requestId: input.requestId, chainId: input.chainId,
    sender, recipient, amount: input.amount, asset: Object.freeze(asset),
    maxGasFeeWei: input.maxGasFeeWei, confirmation: input.confirmation });
}

/** @internal The digest binds configuration, not its authenticity or business authority. */
export function workflowPaymentPolicyBinding(policy: WorkflowPaymentPolicy): WorkflowPaymentPolicyBinding {
  return { id: policy.id, digest: createHash('sha256').update(JSON.stringify(policy)).digest('hex'),
    confirmation: policy.confirmation };
}

/** @internal Requires an already captured policy. Exact amount spelling is intentional. */
export function assertWorkflowPaymentPolicy(
  policy: WorkflowPaymentPolicy, request: WorkflowExecutionRequest, gasFeeWei?: bigint
): void {
  const goal = request.goal, asset = policy.asset;
  if (request.requestId !== policy.requestId || request.chainId !== policy.chainId ||
      request.walletAddress.toLowerCase() !== policy.sender || goal.to.toLowerCase() !== policy.recipient ||
      goal.amount !== policy.amount || (goal.paymaster !== undefined &&
        (goal.paymaster.mode !== 'none' || goal.paymaster.address !== undefined || goal.paymaster.token !== undefined)) ||
      (asset.kind === 'native' ? goal.intent !== 'send-native' :
        goal.intent !== 'send-token' || goal.tokenAddress.toLowerCase() !== asset.address || goal.decimals !== asset.decimals) ||
      (gasFeeWei !== undefined && (gasFeeWei < 0n || gasFeeWei > BigInt(policy.maxGasFeeWei)))) mismatch();
}

/** @internal Assess current host pins over validated existing recovery; never selects RPC or verifies settlement. */
export function assessWorkflowPaymentPolicy(
  policy: WorkflowPaymentPolicy, recovery: WorkflowRecoveryPlan
): WorkflowPaymentPolicyAssessment {
  let requestMatch: WorkflowPaymentPolicyAssessment['requestMatch'] = 'not-assessed';
  const execution = recovery.execution;
  if (execution?.provenance === 'new-request' && execution.request) {
    try { assertWorkflowPaymentPolicy(policy, execution.request); requestMatch = 'matched-request-pins'; }
    catch { requestMatch = 'mismatch'; }
  }
  const evidence = recovery.paymentEvidence;
  const included = requestMatch === 'matched-request-pins' && recovery.status === 'included-success' &&
    recovery.observation?.receipt?.canonical === true && evidence?.collection === 'collected' &&
    evidence.consistency === 'matched-bookends' && evidence.action === 'matched-envelope' &&
    (evidence.asset === 'native-call-observed' || evidence.asset === 'token-event-observed');
  return { ...workflowPaymentPolicyBinding(policy), configuration: 'current-host-policy', requestMatch,
    confirmationStatus: included ? 'observed-canonical-inclusion' : 'not-observed',
    runtimeCodePin: 'not-observed-by-recovery', feeExposure: 'not-observed-by-recovery', approvalBindingVerified: false,
    authorizationVerified: false, assetIdentityVerified: false, paymentVerified: false,
    finality: 'not-assessed', resubmissionAllowed: false };
}
