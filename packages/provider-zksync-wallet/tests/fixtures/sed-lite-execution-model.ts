// Test-only adapter proposal. No provider, wallet, storage, signer or network access.
// A normalized fixture struct is NOT a new RPC method or evidence of deployed code.
import { AgentError } from '../../../agent-core/src/errors.js';
import { assessOfflineSettlement, type SettlementAssessment, type SettlementModelInput,
  type SettlementTransaction } from '../../../agent-core/tests/fixtures/workflow-settlement-model.js';

export interface CandidateSedLiteBinding {
  // Detached fixture context; in a future journal the parent action would bind these.
  requestId: string;
  chainId: number;
  approvalReference: string;
  execution: {
    accountKind: string;
    profile: string;
    executionAddress: string;
    encoding: string;
  };
}

export interface SedLiteEnvelope extends SettlementTransaction {
  type: string; // normalized decimal transaction type, not raw RPC hex
}

export interface SedLiteStructFixture extends Omit<SedLiteEnvelope, 'type' | 'to'> {
  source: 'bootloader-struct-fixture';
  txType: string;
  to: string;
  // Reduced normalized subset of Transaction, NOT its raw ABI uint256 from/to.
  reserved: string[];
}

export interface SedLiteModelInput {
  settlement: SettlementModelInput;
  binding?: CandidateSedLiteBinding;
  envelope?: SedLiteEnvelope | null;
  executionStruct?: SedLiteStructFixture | null;
}

export interface SedLiteAssessment {
  model: 'offline-sed-lite-execution-v1';
  inclusion: SettlementAssessment['inclusion'];
  finality: SettlementAssessment['finality'];
  binding: 'not-assessed' | 'required' | 'unsupported' | 'candidate';
  action: 'not-assessed' | 'missing-envelope' | 'missing-struct' | 'unsupported-type' |
    'unsupported-self-call' | 'unsupported-system-call' | 'unsupported-reserved' |
    'value-out-of-range' | 'mismatch' | 'conditional-direct-call';
  effectiveValue?: string;
  valueSource?: 'value' | 'reserved[1]';
  call?: { from: string; to: string; value: string; data: string; failurePolicy: 'propagate-low-level-failure-only' };
  asset: 'not-assessed';
  profileVerified: false;
  paymentVerified: false;
  resubmissionAllowed: false;
}

const addressPattern = /^0x[a-fA-F0-9]{40}$/;
const hashPattern = /^0x[a-fA-F0-9]{64}$/;
const dataPattern = /^0x(?:[a-fA-F0-9]{2})*$/;
const maxUint256 = (1n << 256n) - 1n;
const maxUint128 = (1n << 128n) - 1n;
const deployerAddress = '0x0000000000000000000000000000000000008006';

function invalid(): never {
  throw new AgentError('WORKFLOW_AA_MODEL_EVIDENCE_INVALID',
    'Offline AA evidence is malformed or has inconsistent identity. No execution decision is authorized.');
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

function sameHex(left: string, right: string): boolean { return left.toLowerCase() === right.toLowerCase(); }

/** Only conditional interpretation of the reviewed repository profile, never settlement. */
export function assessOfflineSedLite(input: SedLiteModelInput): SedLiteAssessment {
  if (!record(input) || !record(input.settlement)) invalid();
  // Reuse original request/action/receipt/marker checks WITHOUT pretending AA is EOA.
  const base = assessOfflineSettlement({ ...input.settlement, accountPath: 'eravm-native-aa' });
  const result: SedLiteAssessment = { model: 'offline-sed-lite-execution-v1', inclusion: base.inclusion,
    finality: { ...base.finality }, binding: 'not-assessed', action: 'not-assessed', asset: 'not-assessed',
    profileVerified: false, paymentVerified: false, resubmissionAllowed: false };
  if (base.inclusion !== 'included-success') return result;
  const action = input.settlement.execution!.action!;
  const receipt = input.settlement.observation!.receipt!;
  const txHash = input.settlement.execution!.txHash!;
  const binding = input.binding;
  if (binding === undefined) return { ...result, binding: 'required' };
  if (!record(binding) || binding.requestId !== action.requestId || binding.chainId !== action.chainId ||
      binding.approvalReference !== action.approvalReference || !record(binding.execution) ||
      !matches(binding.execution.executionAddress, addressPattern)) invalid();
  const account = binding.execution;
  if (account.accountKind !== 'smart-account' || account.profile !== 'sed-lite' ||
      account.encoding !== 'eravm-native-direct-v1') return { ...result, binding: 'unsupported' };
  result.binding = 'candidate';
  const envelope = input.envelope;
  if (envelope === undefined || envelope === null) return { ...result, action: 'missing-envelope' };
  function identity(tx: SettlementTransaction): void {
    if (!record(tx) || tx.chainId !== action.chainId || !matches(tx.txHash, hashPattern) || !sameHex(tx.txHash, txHash) ||
        !matches(tx.blockHash, hashPattern) || !sameHex(tx.blockHash, receipt.blockHash) ||
        tx.blockNumber !== receipt.blockNumber || !matches(tx.from, addressPattern) ||
        (tx.to !== null && !matches(tx.to, addressPattern)) || !matches(tx.data, dataPattern)) invalid();
    unsigned(tx.value);
  }
  identity(envelope);
  unsigned(envelope.type);
  if (envelope.type !== '113') return { ...result, action: 'unsupported-type' };
  if (!sameHex(envelope.from, account.executionAddress)) return { ...result, action: 'mismatch' };
  if (envelope.to === null) return { ...result, action: 'unsupported-system-call' };
  if (sameHex(envelope.to, account.executionAddress)) return { ...result, action: 'unsupported-self-call' };
  if (sameHex(envelope.to, deployerAddress)) return { ...result, action: 'unsupported-system-call' };
  const struct = input.executionStruct;
  if (struct === undefined || struct === null) return { ...result, action: 'missing-struct' };
  identity(struct);
  unsigned(struct.txType);
  if (struct.source !== 'bootloader-struct-fixture' || !Array.isArray(struct.reserved) || struct.reserved.length !== 4 ||
      struct.txType !== envelope.type || !sameHex(struct.from, envelope.from) || struct.to === null ||
      !sameHex(struct.to, envelope.to) || struct.value !== envelope.value || !sameHex(struct.data, envelope.data)) invalid();
  const reserved = Array.from(struct.reserved, unsigned);
  const effective = reserved[1] !== 0n ? reserved[1]! : unsigned(struct.value);
  result.effectiveValue = effective.toString();
  result.valueSource = reserved[1] !== 0n ? 'reserved[1]' : 'value';
  if (effective > maxUint128) return { ...result, action: 'value-out-of-range' };
  // Source semantics can be described, but no real type-113 reserved mapping was verified.
  if (reserved.some((value) => value !== 0n)) return { ...result, action: 'unsupported-reserved' };
  const goal = action.goal;
  const amount = BigInt(base.amountBaseUnits!);
  const target = goal.intent === 'send-native' ? goal.to : goal.tokenAddress;
  const data = goal.intent === 'send-native' ? '0x' :
    `0xa9059cbb${goal.to.slice(2).padStart(64, '0')}${amount.toString(16).padStart(64, '0')}`;
  if (!sameHex(struct.to, target) || !sameHex(struct.data, data) || effective !== (goal.intent === 'send-native' ? amount : 0n)) {
    return { ...result, action: 'mismatch' };
  }
  return { ...result, action: 'conditional-direct-call', call: { from: struct.from, to: struct.to,
    value: effective.toString(), data: struct.data, failurePolicy: 'propagate-low-level-failure-only' } };
}
