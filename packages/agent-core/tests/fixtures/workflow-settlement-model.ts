// Executable design only: imported by tests, not built/exported or wired to a provider.
// Evidence is supplied by offline fixtures. No assertion here verifies an RPC or token.
import { isDeepStrictEqual } from 'node:util';

import { AgentError } from '../../src/errors.js';
import type { WorkflowExecutionInspection } from '../../src/workflow-execution.js';
import type { TransactionReceiptObservation } from '../../src/workflow-reconcile.js';
import { assertWorkflowExecutionInput } from '../../src/workflow-validation.js';

interface BlockIdentity {
  blockNumber: string;
  blockHash: string;
}

export interface SettlementTransaction extends BlockIdentity {
  chainId: number;
  txHash: string;
  from: string;
  to: string | null;
  value: string; // normalized base units, never a JS number
  data: string;
}

export interface SettlementLog extends BlockIdentity {
  txHash: string;
  logIndex: string;
  address: string;
  topics: string[];
  data: string;
  removed: boolean;
}

export interface SettlementModelInput {
  requestId: string;
  execution: WorkflowExecutionInspection | null;
  observation?: TransactionReceiptObservation;
  // Fixture-only declaration. Current journal cannot establish this discriminator.
  accountPath?: 'eoa-direct' | 'eravm-native-aa' | 'unknown';
  transaction?: SettlementTransaction | null;
  logs?: { complete: boolean; entries: SettlementLog[] };
  finalizedMarker?: { chainId: number; blockNumber: string; blockHash: string };
}

export interface SettlementAssessment {
  model: 'offline-settlement-contract-v1';
  inclusion: 'no-evidence' | 'untrusted-evidence' | 'no-hash' | 'not-observed' |
    'not-found' | 'included-success' | 'included-reverted' | 'inconsistent';
  action: 'not-assessed' | 'missing-transaction' | 'unsupported-account-path' | 'matched-envelope' | 'mismatch';
  asset: 'not-assessed' | 'zero-amount' | 'self-transfer' | 'native-call-observed' |
    'incomplete-token-logs' | 'token-event-missing' | 'token-event-observed' | 'ambiguous-token-events';
  finality: {
    status: 'not-assessed' | 'unsupported' | 'inconsistent';
    marker?: 'behind' | 'same-block' | 'ahead-unlinked';
  };
  amountBaseUnits?: string;
  paymentVerified: false;
  resubmissionAllowed: false;
}

// ABI constants checked offline with installed ethers Interface; not inferred from RPC.
const transferTopic = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const addressPattern = /^0x[a-fA-F0-9]{40}$/;
const hashPattern = /^0x[a-fA-F0-9]{64}$/;
const bytesPattern = /^0x(?:[a-fA-F0-9]{2})*$/;
const maxUint256 = (1n << 256n) - 1n;

function invalid(): never {
  throw new AgentError('WORKFLOW_SETTLEMENT_MODEL_INPUT_INVALID',
    'Offline settlement evidence is malformed or has inconsistent identity. No execution decision is authorized.');
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function matches(value: unknown, pattern: RegExp): value is string {
  return typeof value === 'string' && pattern.test(value);
}

function unsigned(value: unknown): bigint {
  if (!matches(value, /^(0|[1-9][0-9]*)$/) || value.length > 78) invalid();
  const parsed = BigInt(value);
  if (parsed > maxUint256) invalid();
  return parsed;
}

function sameHex(left: string, right: string): boolean {
  return left.toLowerCase() === right.toLowerCase();
}

function blockIdentity(value: BlockIdentity): void {
  if (!record(value) || !matches(value.blockHash, hashPattern)) invalid();
  unsigned(value.blockNumber);
}

function sameBlock(left: BlockIdentity, right: BlockIdentity): boolean {
  return left.blockNumber === right.blockNumber && sameHex(left.blockHash, right.blockHash);
}

/** A pure reference model, NOT a payment verifier or a source of retry permission. */
export function assessOfflineSettlement(input: SettlementModelInput): SettlementAssessment {
  if (!record(input) || !matches(input.requestId, /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/)) invalid();
  const result: SettlementAssessment = { model: 'offline-settlement-contract-v1', inclusion: 'no-evidence',
    action: 'not-assessed', asset: 'not-assessed', finality: { status: 'not-assessed' },
    paymentVerified: false, resubmissionAllowed: false };
  const execution = input.execution;
  if (execution === null) return result;
  if (!record(execution)) invalid();
  if (execution.provenance !== 'new-request') return { ...result, inclusion: 'untrusted-evidence' };
  if (execution.txHash === undefined) return { ...result, inclusion: 'no-hash' };
  const { request, action, txHash } = execution;
  if (!matches(txHash, hashPattern) || !record(request) || !record(action) || action.phase !== 'goal' ||
      !matches(action.approvalReference, /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/) ||
      request.requestId !== input.requestId || action.requestId !== request.requestId ||
      !Number.isSafeInteger(request.chainId) || request.chainId <= 0 || action.chainId !== request.chainId ||
      !matches(request.walletAddress, addressPattern) || action.walletAddress !== request.walletAddress ||
      typeof request.walletName !== 'string' || !request.walletName.trim() || action.walletName !== request.walletName) invalid();
  try {
    assertWorkflowExecutionInput({ intent: request.goal?.intent, goal: request.goal });
    assertWorkflowExecutionInput({ intent: action.goal?.intent, goal: action.goal });
  } catch { invalid(); }
  if (!['send-native', 'send-token'].includes(request.goal.intent)) invalid();
  // Effective fees can be completed after reservation; payment identity cannot change.
  const { paymaster: requestedFees, ...requestedGoal } = request.goal;
  const { paymaster: boundFees, ...boundGoal } = action.goal;
  if (!isDeepStrictEqual(requestedGoal, boundGoal) ||
      (requestedFees !== undefined && !record(requestedFees)) ||
      (boundFees !== undefined && !record(boundFees)) ||
      Object.entries(requestedFees ?? {}).some(([key, value]) => value !== undefined &&
        value !== boundFees?.[key as keyof typeof boundFees])) invalid();
  const goal = action.goal;
  const decimals = goal.intent === 'send-native' ? 18 : goal.decimals;
  const amountText = goal.amount.trim();
  if (amountText.length > 335) invalid();
  const [whole, fraction = ''] = amountText.split('.');
  const amount = BigInt(whole + fraction.padEnd(decimals, '0'));
  if (amount > maxUint256) invalid();
  result.amountBaseUnits = amount.toString();
  result.inclusion = 'not-observed';
  const observation = input.observation;
  if (observation === undefined) return result;
  if (!record(observation) || observation.chainId !== action.chainId ||
      !matches(observation.txHash, hashPattern) || !sameHex(observation.txHash, txHash)) invalid();
  const receipt = observation.receipt;
  if (receipt === null) return { ...result, inclusion: 'not-found' };
  if (!record(receipt) || !matches(receipt.txHash, hashPattern) || !sameHex(receipt.txHash, txHash) ||
      typeof receipt.canonical !== 'boolean' || !['success', 'reverted'].includes(receipt.status)) invalid();
  blockIdentity(receipt);
  result.inclusion = !receipt.canonical ? 'inconsistent' :
    receipt.status === 'success' ? 'included-success' : 'included-reverted';
  if (!receipt.canonical) return result;

  const marker = input.finalizedMarker;
  if (marker !== undefined) {
    blockIdentity(marker);
    if (!Number.isSafeInteger(marker.chainId) || marker.chainId <= 0) invalid();
    if (marker.chainId !== action.chainId ||
        (marker.blockNumber === receipt.blockNumber && !sameHex(marker.blockHash, receipt.blockHash))) {
      result.finality = { status: 'inconsistent' };
    } else {
      const relation = unsigned(marker.blockNumber) < unsigned(receipt.blockNumber) ? 'behind' :
        marker.blockNumber === receipt.blockNumber ? 'same-block' : 'ahead-unlinked';
      // Even same-block is only an RPC assertion. No chain finality policy is enabled.
      result.finality = { status: 'unsupported', marker: relation };
    }
  }
  if (receipt.status !== 'success') return result;
  if (input.accountPath !== 'eoa-direct') return { ...result, action: 'unsupported-account-path' };
  const tx = input.transaction;
  if (tx === undefined || tx === null) return { ...result, action: 'missing-transaction' };
  if (!record(tx) || !Number.isSafeInteger(tx.chainId) || tx.chainId <= 0 ||
      !matches(tx.txHash, hashPattern) || !matches(tx.from, addressPattern) ||
      (tx.to !== null && !matches(tx.to, addressPattern)) || !matches(tx.data, bytesPattern)) invalid();
  blockIdentity(tx);
  const value = unsigned(tx.value);
  if (tx.chainId !== action.chainId || !sameHex(tx.txHash, txHash) || !sameBlock(tx, receipt)) invalid();
  const data = goal.intent === 'send-native' ? '0x' :
    `0xa9059cbb${goal.to.slice(2).padStart(64, '0')}${amount.toString(16).padStart(64, '0')}`;
  const target = goal.intent === 'send-native' ? goal.to : goal.tokenAddress;
  if (!sameHex(tx.from, action.walletAddress) || tx.to === null || !sameHex(tx.to, target) ||
      !sameHex(tx.data, data) || value !== (goal.intent === 'send-native' ? amount : 0n)) {
    return { ...result, action: 'mismatch' };
  }
  result.action = 'matched-envelope';
  if (amount === 0n) return { ...result, asset: 'zero-amount' };
  if (sameHex(goal.to, action.walletAddress)) return { ...result, asset: 'self-transfer' };
  if (goal.intent === 'send-native') return { ...result, asset: 'native-call-observed' };
  const logs = input.logs;
  if (logs === undefined) return { ...result, asset: 'incomplete-token-logs' };
  if (!record(logs) || typeof logs.complete !== 'boolean' || !Array.isArray(logs.entries)) invalid();
  const seen = new Set<string>();
  const transfers: SettlementLog[] = [];
  for (const log of logs.entries) {
    if (!record(log) || !matches(log.address, addressPattern) || !matches(log.txHash, hashPattern) ||
        !matches(log.data, bytesPattern) || !Array.isArray(log.topics) ||
        !log.topics.every((topic: unknown) => matches(topic, hashPattern)) || typeof log.removed !== 'boolean') invalid();
    blockIdentity(log);
    unsigned(log.logIndex);
    if (seen.has(log.logIndex) || !sameHex(log.txHash, txHash) || !sameBlock(log, receipt) || log.removed) invalid();
    seen.add(log.logIndex);
    if (sameHex(log.address, goal.tokenAddress) && log.topics[0]?.toLowerCase() === transferTopic) {
      // An ERC721-shaped event or noncanonical address padding cannot be ERC20 evidence.
      if (log.topics.length !== 3 || !matches(log.data, hashPattern) ||
          !log.topics.slice(1).every((topic) => /^0x0{24}[a-fA-F0-9]{40}$/.test(topic))) invalid();
      transfers.push(log);
    }
  }
  if (!logs.complete) return { ...result, asset: 'incomplete-token-logs' };
  // Multiple token movements (including fees/refunds) require a token-specific policy.
  if (transfers.length > 1) return { ...result, asset: 'ambiguous-token-events' };
  const transfer = transfers[0];
  const matched = transfer && sameHex(`0x${transfer.topics[1]!.slice(-40)}`, action.walletAddress) &&
    sameHex(`0x${transfer.topics[2]!.slice(-40)}`, goal.to) && BigInt(transfer.data) === amount;
  return { ...result, asset: matched ? 'token-event-observed' : 'token-event-missing' };
}
