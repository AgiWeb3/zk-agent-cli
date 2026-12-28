// Internal B2.A local-only allocation. No payment callback, migration, update or unlock API.
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import {
  AgentError,
  loadEncryptedStorageRecord,
  storageDir,
  syncLocalDirectory,
  writeEncryptedStorageRecordDurably,
  writeLocalFileDurably
} from '@zk-agent/agent-core';

import {
  businessPaymentTermsBinding,
  defineBusinessPaymentTerms,
  type BusinessPaymentTerms
} from './business-terms.js';

export interface BusinessPaymentScope {
  namespace: string;
  buyerId: string;
  supplierId: string;
}

export interface BusinessPaymentReservation {
  format: 'zk-agent-business-payment-reservation';
  version: 1;
  businessKey: string;
  termsDigest: string;
  /** Deterministic identity only; does not establish that a workflow request exists. */
  workflowRequestId: string;
  terms: BusinessPaymentTerms;
  createdAt: string;
}

const collection = 'business-payment-reservations';
const noAuthority = Object.freeze({
  authorizationVerified: false as const, paymentVerified: false as const, resubmissionAllowed: false as const
});

function refuse(code: string): never {
  throw new AgentError(code,
    'Business reservation cannot grant payment authority. Preserve the original business, execution, records and locks; do not replace identities or retry an uncertain payment.');
}

function scopeSnapshot(original: unknown): BusinessPaymentScope {
  let input: unknown;
  try { input = structuredClone(original); } catch { return refuse('BUSINESS_PAYMENT_SCOPE_INVALID'); }
  const keys = ['namespace', 'buyerId', 'supplierId'] as const;
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).length !== keys.length ||
      !keys.every(key => Object.hasOwn(input, key) && typeof (input as Record<string, unknown>)[key] === 'string' &&
        /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test((input as Record<string, string>)[key]))) {
    refuse('BUSINESS_PAYMENT_SCOPE_INVALID');
  }
  const scope = input as BusinessPaymentScope;
  return Object.freeze({ namespace: scope.namespace, buyerId: scope.buyerId, supplierId: scope.supplierId });
}

/** Host references are explicit pins, NOT authentication, isolation or authorization. */
export function createLocalBusinessPaymentStore(originalScope: BusinessPaymentScope) {
  const scope = scopeSnapshot(originalScope);
  const root = storageDir(false);

  function assertRoot(): void {
    let current: string;
    try { current = storageDir(false); } catch { return refuse('BUSINESS_PAYMENT_STORAGE_ROOT_CHANGED'); }
    if (current !== root) refuse('BUSINESS_PAYMENT_STORAGE_ROOT_CHANGED');
  }
  function assertStorageInitialized(): void {
    try {
      const key = fs.statSync(path.join(root, '.encryption-key'));
      if (!key.isFile() || key.size !== 32) throw new Error('Uninitialized storage');
    } catch { refuse('BUSINESS_PAYMENT_STORAGE_NOT_INITIALIZED'); }
  }
  function termsSnapshot(input: unknown): BusinessPaymentTerms {
    const terms = defineBusinessPaymentTerms(input);
    if (terms.namespace !== scope.namespace || terms.buyerId !== scope.buyerId || terms.supplierId !== scope.supplierId) {
      refuse('BUSINESS_PAYMENT_SCOPE_MISMATCH');
    }
    return terms;
  }
  function recordSnapshot(terms: BusinessPaymentTerms, createdAt: string): BusinessPaymentReservation {
    const { businessKey, termsDigest } = businessPaymentTermsBinding(terms);
    return Object.freeze({ format: 'zk-agent-business-payment-reservation', version: 1,
      businessKey, termsDigest, workflowRequestId: `b2b-${businessKey}`, terms, createdAt });
  }
  async function load(key: string): Promise<BusinessPaymentReservation | null> {
    assertRoot();
    let saved: BusinessPaymentReservation | null;
    try { saved = await loadEncryptedStorageRecord<BusinessPaymentReservation>(collection, key); }
    catch { return refuse('BUSINESS_PAYMENT_RESERVATION_CORRUPT'); }
    assertRoot();
    if (saved === null) return null;
    try {
      if (typeof saved.createdAt !== 'string' || !Number.isFinite(Date.parse(saved.createdAt)) ||
          new Date(saved.createdAt).toISOString() !== saved.createdAt) throw new Error('Invalid timestamp');
      const record = recordSnapshot(termsSnapshot(saved.terms), saved.createdAt);
      if (record.businessKey !== key || !isDeepStrictEqual(saved, record)) throw new Error('Invalid binding');
      return record;
    } catch { return refuse('BUSINESS_PAYMENT_RESERVATION_CORRUPT'); }
  }
  function lockPath(key: string): string {
    return path.join(root, collection, `${key}.lock`);
  }
  function release(key: string, owner: string): void {
    try {
      if (fs.readFileSync(lockPath(key), 'utf8') !== owner) refuse('BUSINESS_PAYMENT_LOCK_CHANGED');
      fs.unlinkSync(lockPath(key));
      syncLocalDirectory(path.join(root, collection));
    } catch (error) {
      if (error instanceof AgentError) throw error;
      refuse('BUSINESS_PAYMENT_STORAGE_FAILED');
    }
  }

  return Object.freeze({
    /** Local read only; missing records never initialize directories or a key. */
    async inspect(input: unknown) {
      const terms = termsSnapshot(input);
      const { businessKey, termsDigest } = businessPaymentTermsBinding(terms);
      const reservation = await load(businessKey);
      assertRoot();
      if (reservation && reservation.termsDigest !== termsDigest) refuse('BUSINESS_PAYMENT_TERMS_CONFLICT');
      return Object.freeze({ reservation, locked: fs.existsSync(lockPath(businessKey)), ...noAuthority });
    },
    /** Exclusive write-once allocation only. Repeated terms return the original mapping, not permission to execute. */
    async reserve(input: unknown) {
      const terms = termsSnapshot(input);
      const { businessKey, termsDigest } = businessPaymentTermsBinding(terms);
      assertRoot();
      assertStorageInitialized();
      const directory = path.join(root, collection);
      const owner = JSON.stringify({ version: 1, owner: randomUUID() });
      let acquired: boolean;
      try {
        storageDir();
        fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
        syncLocalDirectory(path.dirname(root));
        syncLocalDirectory(root);
        acquired = writeLocalFileDurably(lockPath(businessKey), owner, { exclusive: true });
      } catch { return refuse('BUSINESS_PAYMENT_STORAGE_FAILED'); }
      if (!acquired) refuse('BUSINESS_PAYMENT_LOCKED');
      let retainLock = false;
      try {
        const existing = await load(businessKey);
        assertRoot();
        if (existing) {
          if (existing.termsDigest !== termsDigest) refuse('BUSINESS_PAYMENT_TERMS_CONFLICT');
          return Object.freeze({ status: 'existing' as const, reservation: existing, ...noAuthority });
        }
        const reservation = recordSnapshot(terms, new Date().toISOString());
        try {
          assertRoot();
          assertStorageInitialized();
          if (!await writeEncryptedStorageRecordDurably(collection, businessKey, reservation, true)) {
            refuse('BUSINESS_PAYMENT_STORAGE_FAILED');
          }
          assertRoot();
        } catch { retainLock = true; return refuse('BUSINESS_PAYMENT_STORAGE_FAILED'); }
        return Object.freeze({ status: 'created' as const, reservation, ...noAuthority });
      } catch (error) {
        if (!(error instanceof AgentError) || ![
          'BUSINESS_PAYMENT_TERMS_CONFLICT', 'BUSINESS_PAYMENT_RESERVATION_CORRUPT'
        ].includes(error.code)) retainLock = true;
        if (error instanceof AgentError) throw error;
        return refuse('BUSINESS_PAYMENT_STORAGE_FAILED');
      } finally {
        if (!retainLock) release(businessKey, owner);
      }
    }
  });
}
