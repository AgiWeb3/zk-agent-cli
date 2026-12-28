import { createHash } from 'node:crypto';

import { AgentError } from '@zk-agent/agent-core';

/** Internal B1 draft. References and content pins never establish identity or authority. */
export interface BusinessPaymentTerms {
  format: 'zk-agent-business-payment-terms';
  version: 1;
  namespace: string;
  buyerId: string;
  supplierId: string;
  businessId: string;
  service: { reference: string; termsHash: string };
  payment: {
    chainId: number;
    payer: string;
    recipient: string;
    asset: { kind: 'native' } | {
      kind: 'erc20'; address: string; decimals: number; runtimeCodeHash: string;
    };
    amountBaseUnits: string;
    maxGasFeeWei: string;
    confirmation: 'testnet-inclusion-only';
  };
  validity: { notBefore: string; expiresAt: string };
}

export interface BusinessPaymentTermsBinding {
  businessKey: string;
  termsDigest: string;
  authorizationVerified: false;
  paymentVerified: false;
  resubmissionAllowed: false;
}

const idPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
const maxUint256 = (1n << 256n) - 1n;

function invalid(): never {
  throw new AgentError('BUSINESS_PAYMENT_TERMS_INVALID',
    'Use explicit v1 business references, pinned service/payment terms, positive base units and a canonical UTC validity interval. Terms grant no identity, authorization or submission permission.');
}

function shape(value: unknown, keys: string[]): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length ||
      !keys.every(key => Object.hasOwn(value, key))) invalid();
}

function id(value: unknown): string {
  if (typeof value !== 'string' || !idPattern.test(value)) invalid();
  return value;
}

function address(value: unknown): string {
  if (typeof value !== 'string' || !/^0x[a-fA-F0-9]{40}$/.test(value) || BigInt(value) === 0n) invalid();
  return value.toLowerCase();
}

function hash(value: unknown): string {
  if (typeof value !== 'string' || !/^0x[a-fA-F0-9]{64}$/.test(value)) invalid();
  return value.toLowerCase();
}

function positiveUnits(value: unknown): string {
  if (typeof value !== 'string' || !/^[1-9][0-9]{0,77}$/.test(value) || BigInt(value) > maxUint256) invalid();
  return value;
}

function timestamp(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) ||
      !Number.isFinite(Date.parse(value)) || new Date(value).toISOString() !== value) invalid();
  return value;
}

/** Pure syntax/normalization only: no clock, storage, network, key or legacy metadata lookup. */
export function defineBusinessPaymentTerms(original: unknown): BusinessPaymentTerms {
  let input: unknown;
  try { input = structuredClone(original); } catch { return invalid(); }
  shape(input, ['format', 'version', 'namespace', 'buyerId', 'supplierId', 'businessId', 'service', 'payment', 'validity']);
  if (input.format !== 'zk-agent-business-payment-terms' || input.version !== 1) invalid();
  shape(input.service, ['reference', 'termsHash']);
  shape(input.payment, ['chainId', 'payer', 'recipient', 'asset', 'amountBaseUnits', 'maxGasFeeWei', 'confirmation']);
  shape(input.validity, ['notBefore', 'expiresAt']);
  const payment = input.payment;
  if (typeof payment.chainId !== 'number' || !Number.isSafeInteger(payment.chainId) || payment.chainId <= 0 ||
      payment.confirmation !== 'testnet-inclusion-only') invalid();
  const payer = address(payment.payer), recipient = address(payment.recipient);
  if (payer === recipient) invalid();
  shape(payment.asset, (payment.asset as { kind?: unknown } | null)?.kind === 'native'
    ? ['kind'] : ['kind', 'address', 'decimals', 'runtimeCodeHash']);
  let asset: BusinessPaymentTerms['payment']['asset'];
  if (payment.asset.kind === 'native') asset = { kind: 'native' };
  else if (payment.asset.kind === 'erc20') {
    const decimals = payment.asset.decimals;
    if (typeof decimals !== 'number' || !Number.isInteger(decimals) || decimals < 0 || decimals > 255) invalid();
    asset = { kind: 'erc20', address: address(payment.asset.address), decimals,
      runtimeCodeHash: hash(payment.asset.runtimeCodeHash) };
  } else return invalid();
  const notBefore = timestamp(input.validity.notBefore), expiresAt = timestamp(input.validity.expiresAt);
  if (Date.parse(notBefore) >= Date.parse(expiresAt)) invalid();
  return Object.freeze({
    format: 'zk-agent-business-payment-terms', version: 1,
    namespace: id(input.namespace), buyerId: id(input.buyerId),
    supplierId: id(input.supplierId), businessId: id(input.businessId),
    service: Object.freeze({ reference: id(input.service.reference), termsHash: hash(input.service.termsHash) }),
    payment: Object.freeze({ chainId: payment.chainId, payer, recipient, asset: Object.freeze(asset),
      amountBaseUnits: positiveUnits(payment.amountBaseUnits), maxGasFeeWei: positiveUnits(payment.maxGasFeeWei),
      confirmation: 'testnet-inclusion-only' }),
    validity: Object.freeze({ notBefore, expiresAt })
  });
}

/** Deterministic equality handles, not signatures, approval receipts or a deduplication ledger. */
export function businessPaymentTermsBinding(original: unknown): BusinessPaymentTermsBinding {
  const terms = defineBusinessPaymentTerms(original);
  const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
  return {
    businessKey: digest(['zk-agent-business-key-v1', terms.namespace, terms.buyerId, terms.supplierId, terms.businessId]),
    termsDigest: digest(['zk-agent-business-terms-v1', terms]),
    authorizationVerified: false, paymentVerified: false, resubmissionAllowed: false
  };
}

export function compareBusinessPaymentTerms(original: unknown, proposed: unknown): {
  relation: 'different-business' | 'same-business-same-terms' | 'same-business-conflict';
  authorizationVerified: false;
  paymentVerified: false;
  resubmissionAllowed: false;
} {
  const left = businessPaymentTermsBinding(original), right = businessPaymentTermsBinding(proposed);
  return {
    relation: left.businessKey !== right.businessKey ? 'different-business'
      : left.termsDigest === right.termsDigest ? 'same-business-same-terms' : 'same-business-conflict',
    authorizationVerified: false, paymentVerified: false, resubmissionAllowed: false
  };
}
