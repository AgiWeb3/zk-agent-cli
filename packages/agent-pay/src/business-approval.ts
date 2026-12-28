// Internal trusted-operator capability. Never expose approval writes to agent tools.
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import {
  AgentError, assertWorkflowPaymentPolicy, createLocalWorkflowExecutionStore,
  defineWorkflowPaymentPolicy, loadEncryptedStorageRecord, storageDir, syncLocalDirectory,
  workflowPaymentPolicyBinding, writeEncryptedStorageRecordDurably, writeLocalFileDurably
} from '@zk-agent/agent-core';

import type { BusinessPaymentApproval } from './business-execution.js';
import { createLocalBusinessPaymentStore, type BusinessPaymentScope } from './business-reservation.js';
import { businessPaymentTermsBinding, defineBusinessPaymentTerms } from './business-terms.js';

interface ApprovalRecord {
  format: 'zk-agent-business-payment-approval';
  version: 1;
  review: BusinessPaymentApproval;
  approvedAt: string;
  expiresAt: string;
}
interface RevocationRecord {
  format: 'zk-agent-business-payment-revocation';
  version: 1;
  businessKey: string;
  termsDigest: string;
  revokedAt: string;
}
const approvals = 'business-payment-approvals', revocations = 'business-payment-revocations';
function refuse(code: string): never {
  throw new AgentError(`BUSINESS_PAYMENT_APPROVAL_${code}`,
    'Current exact host approval is unavailable. Preserve original records and locks; do not renew, replace identities or retry an uncertain payment.');
}
function freeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}
function shape(input: unknown, keys: string[]): asserts input is Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).length !== keys.length || !keys.every(key => Object.hasOwn(input, key))) refuse('INPUT_INVALID');
}
function timestamp(value: unknown): number {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value)) ||
      new Date(value).toISOString() !== value) refuse('INPUT_INVALID');
  return Date.parse(value);
}
function uint(value: unknown): asserts value is string {
  if (typeof value !== 'string' || !/^(0|[1-9][0-9]{0,77})$/.test(value) || BigInt(value) >= 1n << 256n) refuse('INPUT_INVALID');
}
function reviewSnapshot(original: BusinessPaymentApproval): BusinessPaymentApproval {
  let input: BusinessPaymentApproval;
  try {
    input = structuredClone(original);
    // Approval is an exact JSON snapshot: no lossy undefined, cycles or prototypes.
    if (!isDeepStrictEqual(input, JSON.parse(JSON.stringify(input)))) refuse('INPUT_INVALID');
  } catch { return refuse('INPUT_INVALID'); }
  shape(input, ['businessKey', 'termsDigest', 'terms', 'paymentPolicy', 'payment']);
  const terms = defineBusinessPaymentTerms(input.terms), binding = businessPaymentTermsBinding(terms);
  if (input.businessKey !== binding.businessKey || input.termsDigest !== binding.termsDigest ||
      !isDeepStrictEqual(input.terms, terms)) refuse('INPUT_INVALID');
  const payment = input.payment;
  shape(payment, ['scope', 'mode', 'request', 'paymentPolicy', 'unsignedTransactionHash', 'transaction',
    'authorizationVerified', 'assetIdentityVerified', 'paymentVerified', 'finality', 'resubmissionAllowed']);
  // Extra preview fields exist in the actual runtime's structural review.
  const preview = payment as typeof payment & Record<string, unknown>;
  if (preview.scope !== 'os-evm-payment-workflow' || preview.mode !== 'preview' ||
      preview.authorizationVerified !== false || preview.assetIdentityVerified !== false ||
      preview.paymentVerified !== false || preview.resubmissionAllowed !== false || preview.finality !== 'not-assessed' ||
      typeof payment.unsignedTransactionHash !== 'string' || !/^0x[a-f0-9]{64}$/.test(payment.unsignedTransactionHash)) refuse('INPUT_INVALID');
  shape(payment.request, ['requestId', 'walletName', 'walletAddress', 'chainId', 'goal']);
  if (payment.request.requestId !== `b2b-${binding.businessKey}` ||
      typeof payment.request.walletName !== 'string' || !payment.request.walletName.trim() || payment.request.walletName.length > 128) refuse('INPUT_INVALID');
  const policy = defineWorkflowPaymentPolicy({ ...input.paymentPolicy });
  const expected = defineWorkflowPaymentPolicy({ id: `b2b-${binding.termsDigest}`, requestId: payment.request.requestId,
    chainId: terms.payment.chainId, sender: terms.payment.payer, recipient: terms.payment.recipient,
    asset: terms.payment.asset, amount: policy.amount, maxGasFeeWei: terms.payment.maxGasFeeWei,
    confirmation: terms.payment.confirmation });
  if (!isDeepStrictEqual(input.paymentPolicy, expected) ||
      !isDeepStrictEqual(payment.paymentPolicy, workflowPaymentPolicyBinding(expected))) refuse('INPUT_INVALID');
  // The trusted runtime remains responsible for encoding/hash/asset checks. Bind all
  // actual preview fields, including nonce/priority fee; never rebuild its hash here.
  shape(payment.transaction, ['type', 'chainId', 'nonce', 'to', 'data', 'value', 'gasLimit', 'maxFeePerGas', 'maxPriorityFeePerGas']);
  const tx = payment.transaction as typeof payment.transaction & Record<string, unknown>;
  for (const value of [tx.value, tx.gasLimit, tx.maxFeePerGas, tx.maxPriorityFeePerGas]) uint(value);
  if (tx.type !== 2 || tx.chainId !== terms.payment.chainId || !Number.isSafeInteger(tx.nonce) || (tx.nonce as number) < 0 ||
      typeof tx.to !== 'string' || !/^0x[a-fA-F0-9]{40}$/.test(tx.to) ||
      typeof tx.data !== 'string' || !/^0x(?:[a-fA-F0-9]{2})*$/.test(tx.data) ||
      BigInt(tx.gasLimit) === 0n || BigInt(tx.maxFeePerGas) === 0n || BigInt(tx.maxPriorityFeePerGas as string) > BigInt(tx.maxFeePerGas)) refuse('INPUT_INVALID');
  assertWorkflowPaymentPolicy(expected, payment.request, BigInt(tx.gasLimit) * BigInt(tx.maxFeePerGas));
  // Exact base units are already in B1; check their decimal rendering without floats.
  const decimals = terms.payment.asset.kind === 'native' ? 18 : terms.payment.asset.decimals;
  const [whole, fraction = ''] = policy.amount.split('.');
  if (fraction.length > decimals || BigInt(whole + fraction.padEnd(decimals, '0')).toString() !== terms.payment.amountBaseUnits) refuse('INPUT_INVALID');
  return freeze(input);
}

/** Internal local approval store, NOT a signing/payment journal or enterprise auth.
 * approve/revoke belong only to a trusted operator after independent review.
 * Give the executor ONLY verifyApproval, never the write-capable object.
 */
export function createLocalBusinessPaymentApprovalStore(options: {
  scope: BusinessPaymentScope;
  now?: () => number;
}) {
  const businesses = createLocalBusinessPaymentStore(options.scope);
  const executions = createLocalWorkflowExecutionStore(), root = storageDir(false);
  if (options.now !== undefined && typeof options.now !== 'function') refuse('INPUT_INVALID');
  const now = options.now?.bind(options) ?? Date.now;
  function clock(): number {
    const time = now();
    if (!Number.isSafeInteger(time) || time < 0 || time > 8.64e15) refuse('INPUT_INVALID');
    return time;
  }
  function ready(): void {
    if (storageDir(false) !== root) refuse('STORAGE_ROOT_CHANGED');
    try {
      const key = fs.statSync(path.join(root, '.encryption-key'));
      if (!key.isFile() || key.size !== 32) throw new Error('Not initialized');
    } catch { refuse('STORAGE_NOT_INITIALIZED'); }
  }
  const lockPath = (key: string) => path.join(root, approvals, `${key}.lock`);
  function unlocked(key: string): void {
    ready();
    if (fs.existsSync(lockPath(key))) refuse('LOCKED');
  }
  function current(review: BusinessPaymentApproval, expiresAt: string, approvedAt = review.terms.validity.notBefore): void {
    ready();
    const time = clock();
    if (time < timestamp(review.terms.validity.notBefore) || time < timestamp(approvedAt) || time >= timestamp(review.terms.validity.expiresAt) ||
        time >= timestamp(expiresAt)) refuse('OUTSIDE_VALIDITY');
  }
  async function original(review: BusinessPaymentApproval, unused = false): Promise<void> {
    ready();
    const business = await businesses.inspect(review.terms);
    const execution = await executions.inspect(review.payment.request.requestId);
    ready();
    if (business.locked || !business.reservation || business.reservation.termsDigest !== review.termsDigest ||
        business.reservation.workflowRequestId !== review.payment.request.requestId ||
        execution?.schemaVersion !== 3 || execution.provenance !== 'new-request' ||
        !isDeepStrictEqual(execution.request, review.payment.request) ||
        (unused && (execution.locked || !['reserved', 'prepared'].includes(execution.state)))) refuse('ORIGINAL_BLOCKED');
  }
  async function loadApproval(key: string): Promise<ApprovalRecord | null> {
    ready();
    try {
      const saved = await loadEncryptedStorageRecord<ApprovalRecord>(approvals, key);
      ready();
      if (saved === null) return null;
      shape(saved, ['format', 'version', 'review', 'approvedAt', 'expiresAt']);
      const review = reviewSnapshot(saved.review);
      if (saved.format !== 'zk-agent-business-payment-approval' || saved.version !== 1 || review.businessKey !== key ||
          timestamp(saved.approvedAt) < timestamp(review.terms.validity.notBefore) ||
          timestamp(saved.approvedAt) >= timestamp(saved.expiresAt) || timestamp(saved.expiresAt) > timestamp(review.terms.validity.expiresAt)) refuse('CORRUPT');
      return freeze({ ...saved, review });
    } catch { return refuse('CORRUPT'); }
  }
  async function revoked(key: string): Promise<boolean> {
    ready();
    try {
      const saved = await loadEncryptedStorageRecord<RevocationRecord>(revocations, key);
      ready();
      if (saved === null) return false;
      shape(saved, ['format', 'version', 'businessKey', 'termsDigest', 'revokedAt']);
      if (saved.format !== 'zk-agent-business-payment-revocation' || saved.version !== 1 || saved.businessKey !== key ||
          !/^[a-f0-9]{64}$/.test(saved.termsDigest)) refuse('CORRUPT');
      timestamp(saved.revokedAt);
      return true;
    } catch { return refuse('CORRUPT'); }
  }
  async function writeLocked<T>(key: string, operation: () => Promise<T>): Promise<T> {
    ready();
    const directory = path.join(root, approvals), owner = randomUUID();
    let acquired: boolean;
    try {
      fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
      syncLocalDirectory(root);
      acquired = writeLocalFileDurably(lockPath(key), owner, { exclusive: true });
    } catch { return refuse('STORAGE_FAILED'); }
    if (!acquired) refuse('LOCKED');
    let release = false;
    try {
      const result = await operation();
      release = true;
      return result;
    } finally {
      // Any failed operation keeps its lock: no automatic unlock/retry/reapproval.
      if (release) {
        try {
          ready();
          if (fs.readFileSync(lockPath(key), 'utf8') !== owner) refuse('LOCK_CHANGED');
          fs.unlinkSync(lockPath(key)); syncLocalDirectory(directory);
        } catch {
          // If release/unlink succeeded but its directory flush failed, try to
          // restore a deny lock exclusively. Never replace a different owner.
          try { writeLocalFileDurably(lockPath(key), owner, { exclusive: true }); } catch { /* Filesystem may remain unavailable. */ }
          refuse('STORAGE_FAILED');
        }
      }
    }
  }
  async function publish(collection: string, key: string, record: ApprovalRecord | RevocationRecord) {
    try {
      ready();
      if (!await writeEncryptedStorageRecordDurably(collection, key, record, true)) refuse('STORAGE_FAILED');
      ready();
    } catch { refuse('STORAGE_FAILED'); }
  }
  return Object.freeze({
    /** Explicit trusted operator action, never called by the verifier/authorize hook. */
    async approve(input: BusinessPaymentApproval, expiry: { expiresAt: string }) {
      const review = reviewSnapshot(input);
      shape(expiry, ['expiresAt']);
      const expiresAt = expiry.expiresAt;
      if (timestamp(expiresAt) > timestamp(review.terms.validity.expiresAt)) refuse('INPUT_INVALID');
      current(review, expiresAt);
      await original(review, true);
      return writeLocked(review.businessKey, async () => {
        if (await revoked(review.businessKey)) refuse('REVOKED');
        const existing = await loadApproval(review.businessKey);
        if (existing && (!isDeepStrictEqual(existing.review, review) || existing.expiresAt !== expiresAt)) refuse('CONFLICT');
        await original(review, true); current(review, expiresAt);
        if (existing) { current(review, expiresAt, existing.approvedAt); return existing; }
        const record: ApprovalRecord = freeze({ format: 'zk-agent-business-payment-approval', version: 1,
          review, approvedAt: new Date(clock()).toISOString(), expiresAt });
        await publish(approvals, review.businessKey, record);
        current(review, expiresAt);
        return record;
      });
    },
    /** Permanent business-level deny, even if approval has not yet been recorded. */
    async revoke(input: unknown) {
      ready();
      const terms = defineBusinessPaymentTerms(input), { businessKey, termsDigest } = businessPaymentTermsBinding(terms);
      const business = await businesses.inspect(terms);
      if (!business.reservation || business.locked) refuse('ORIGINAL_BLOCKED');
      await writeLocked(businessKey, async () => {
        if (!await revoked(businessKey)) await publish(revocations, businessKey, {
          format: 'zk-agent-business-payment-revocation', version: 1, businessKey, termsDigest,
          revokedAt: new Date(clock()).toISOString() });
      });
    },
    /** Read-only current-state check. No approval creation, prompt, signing or retry. */
    async verifyApproval(input: BusinessPaymentApproval): Promise<boolean> {
      const review = reviewSnapshot(input), key = review.businessKey;
      unlocked(key);
      if (await revoked(key)) return false;
      const record = await loadApproval(key);
      if (!record || !isDeepStrictEqual(record.review, review)) return false;
      await original(review);
      current(review, record.expiresAt, record.approvedAt);
      // A cooperating approval/revocation writer in flight is never interpreted as approval.
      if (await revoked(key)) return false;
      unlocked(key); current(review, record.expiresAt, record.approvedAt);
      return true;
    }
  });
}
