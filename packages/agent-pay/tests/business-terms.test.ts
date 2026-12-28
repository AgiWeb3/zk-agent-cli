import assert from 'node:assert/strict';
import test from 'node:test';

import { AgentError } from '@zk-agent/agent-core';

import {
  businessPaymentTermsBinding,
  compareBusinessPaymentTerms,
  defineBusinessPaymentTerms,
  type BusinessPaymentTerms
} from '../src/business-terms.ts';

const payer = `0x${'aB'.repeat(20)}`;
const recipient = `0x${'cD'.repeat(20)}`;
const token = `0x${'eF'.repeat(20)}`;
const codeHash = `0x${'Ab'.repeat(32)}`;
const serviceHash = `0x${'Cd'.repeat(32)}`;

function terms(): BusinessPaymentTerms {
  return {
    format: 'zk-agent-business-payment-terms', version: 1,
    namespace: 'host-a', buyerId: 'buyer-a', supplierId: 'supplier-a', businessId: 'invoice-001',
    service: { reference: 'fixed-price-data-v1', termsHash: serviceHash },
    payment: { chainId: 8022833, payer, recipient,
      asset: { kind: 'erc20', address: token, decimals: 6, runtimeCodeHash: codeHash },
      amountBaseUnits: '1250000', maxGasFeeWei: '10000000000000', confirmation: 'testnet-inclusion-only' },
    validity: { notBefore: '2026-12-27T00:00:00.000Z', expiresAt: '2026-12-28T00:00:00.000Z' }
  };
}

function invalid(input: unknown): void {
  assert.throws(() => defineBusinessPaymentTerms(input), (error: unknown) =>
    error instanceof AgentError && error.code === 'BUSINESS_PAYMENT_TERMS_INVALID');
}

test('B1 normalizes only hexadecimal case, snapshots and freezes terms without mutating caller', () => {
  const original = terms(), before = structuredClone(original);
  const normalized = defineBusinessPaymentTerms(original);
  assert.deepEqual(original, before);
  assert.equal(normalized.payment.payer, payer.toLowerCase());
  assert.equal(normalized.payment.recipient, recipient.toLowerCase());
  assert.deepEqual(normalized.payment.asset, {
    kind: 'erc20', address: token.toLowerCase(), decimals: 6, runtimeCodeHash: codeHash.toLowerCase()
  });
  assert.equal(normalized.service.termsHash, serviceHash.toLowerCase());
  for (const object of [normalized, normalized.service, normalized.payment, normalized.payment.asset, normalized.validity]) {
    assert.ok(Object.isFrozen(object));
  }
  original.service.reference = 'modified';
  original.payment.asset = { kind: 'native' };
  assert.equal(normalized.service.reference, before.service.reference);
  assert.equal(normalized.payment.asset.kind, 'erc20');
});

test('B1 stable bindings ignore property insertion order and hexadecimal case', () => {
  const original = terms(), normalized = defineBusinessPaymentTerms(original);
  const reordered = Object.fromEntries(Object.entries(normalized).reverse());
  assert.deepEqual(businessPaymentTermsBinding(original), businessPaymentTermsBinding(reordered));
  assert.equal(compareBusinessPaymentTerms(original, normalized).relation, 'same-business-same-terms');
  assert.match(businessPaymentTermsBinding(original).businessKey, /^[a-f0-9]{64}$/);
  assert.match(businessPaymentTermsBinding(original).termsDigest, /^[a-f0-9]{64}$/);
});

test('B1 draft v1 has an explicit binding vector; format changes require deliberate review', () => {
  assert.deepEqual(businessPaymentTermsBinding(terms()), {
    businessKey: '84361277a31c29d48ac27fa428ba0e26a8e57884aa941c8e76a5c882f6a71901',
    termsDigest: 'ebfdb929401bdb52fd72c1cc17d0db016d71fc1c201dc2100bc2dd0c572993b6',
    authorizationVerified: false, paymentVerified: false, resubmissionAllowed: false
  });
  const changedCase = terms(); changedCase.buyerId = 'BUYER-A';
  assert.notEqual(businessPaymentTermsBinding(terms()).businessKey, businessPaymentTermsBinding(changedCase).businessKey);
});

for (const field of ['namespace', 'buyerId', 'supplierId', 'businessId'] as const) {
  test(`B1 ${field} separates business identities rather than trusting an invoice number alone`, () => {
    const original = terms(), changed = terms();
    changed[field] += '-other';
    assert.notEqual(businessPaymentTermsBinding(original).businessKey, businessPaymentTermsBinding(changed).businessKey);
    assert.notEqual(businessPaymentTermsBinding(original).termsDigest, businessPaymentTermsBinding(changed).termsDigest);
    assert.equal(compareBusinessPaymentTerms(original, changed).relation, 'different-business');
  });
}

test('B1 key uses a structured tuple, not ambiguous delimiter concatenation', () => {
  const left = terms(), right = terms();
  left.buyerId = 'a-b'; left.supplierId = 'c';
  right.buyerId = 'a'; right.supplierId = 'b-c';
  assert.notEqual(businessPaymentTermsBinding(left).businessKey, businessPaymentTermsBinding(right).businessKey);
});

const mutations: [string, (value: BusinessPaymentTerms) => void][] = [
  ['service reference', value => { value.service.reference = 'other-service'; }],
  ['service content', value => { value.service.termsHash = `0x${'12'.repeat(32)}`; }],
  ['chain', value => { value.payment.chainId = 11155111; }],
  ['payer', value => { value.payment.payer = `0x${'12'.repeat(20)}`; }],
  ['recipient', value => { value.payment.recipient = `0x${'34'.repeat(20)}`; }],
  ['asset kind', value => { value.payment.asset = { kind: 'native' }; }],
  ['token address', value => { if (value.payment.asset.kind === 'erc20') value.payment.asset.address = payer; }],
  ['token decimals', value => { if (value.payment.asset.kind === 'erc20') value.payment.asset.decimals = 18; }],
  ['runtime pin', value => { if (value.payment.asset.kind === 'erc20') value.payment.asset.runtimeCodeHash = serviceHash; }],
  ['exact amount', value => { value.payment.amountBaseUnits = '1250001'; }],
  ['fee ceiling', value => { value.payment.maxGasFeeWei = '10000000000001'; }],
  ['validity start', value => { value.validity.notBefore = '2026-12-27T01:00:00.000Z'; }],
  ['validity end', value => { value.validity.expiresAt = '2026-12-29T00:00:00.000Z'; }]
];
for (const [label, mutate] of mutations) {
  test(`B1 same-business ${label} change is a terms conflict, never a new business`, () => {
    const original = terms(), changed = terms();
    mutate(changed);
    assert.equal(businessPaymentTermsBinding(original).businessKey, businessPaymentTermsBinding(changed).businessKey);
    assert.notEqual(businessPaymentTermsBinding(original).termsDigest, businessPaymentTermsBinding(changed).termsDigest);
    assert.deepEqual(compareBusinessPaymentTerms(original, changed), {
      relation: 'same-business-conflict', authorizationVerified: false, paymentVerified: false, resubmissionAllowed: false
    });
  });
}

const malformed: [string, unknown][] = [
  ['null', null], ['array', []], ['legacy metadata', { metadata: { invoiceId: 'invoice-001' } }],
  ['function', () => terms()], ['primitive', 'invoice-001'],
  ['unsupported format', { ...terms(), format: 'zk-agent-payment-request' }],
  ['future schema', { ...terms(), version: 2 }],
  ['request ID', { ...terms(), requestId: 'replacement-002' }],
  ['approval reference', { ...terms(), approvalReference: 'not-an-approval' }],
  ['verified flag', { ...terms(), paymentVerified: true }],
  ['unknown field', { ...terms(), metadata: {} }]
];
for (const [label, value] of malformed) {
  test(`B1 rejects ${label} with a stable, value-free error`, () => {
    invalid(value);
    assert.throws(() => businessPaymentTermsBinding(value), { code: 'BUSINESS_PAYMENT_TERMS_INVALID' });
    assert.throws(() => compareBusinessPaymentTerms(terms(), value), { code: 'BUSINESS_PAYMENT_TERMS_INVALID' });
  });
}

for (const field of Object.keys(terms())) {
  test(`B1 requires ${field}; no defaults or legacy inference`, () => {
    const value = { ...terms() } as Record<string, unknown>;
    delete value[field];
    invalid(value);
  });
}

for (const value of ['', ' buyer-a', 'buyer-a ', '../buyer', 'a/b', 'a:b', 'a\n', 'x'.repeat(129), 5, null]) {
  test(`B1 rejects noncanonical identity ${JSON.stringify(value)}`, () => invalid({ ...terms(), buyerId: value }));
}

for (const value of ['', '0', '-1', '+1', '01', '1.25', '1e6', ' 1', 1250000, null,
  ((1n << 256n)).toString(), '9'.repeat(10000)]) {
  test(`B1 rejects noncanonical or overflowing units ${String(value).slice(0, 40)}`, () => {
    invalid({ ...terms(), payment: { ...terms().payment, amountBaseUnits: value } });
    invalid({ ...terms(), payment: { ...terms().payment, maxGasFeeWei: value } });
  });
}

test('B1 accepts exact uint256 maximum without floating-point conversion', () => {
  const value = terms();
  value.payment.amountBaseUnits = ((1n << 256n) - 1n).toString();
  assert.equal(defineBusinessPaymentTerms(value).payment.amountBaseUnits, value.payment.amountBaseUnits);
});

for (const value of [0, -1, 1.1, Number.MAX_SAFE_INTEGER + 1, '8022833', NaN, Infinity]) {
  test(`B1 rejects invalid chain ID ${String(value)}`, () => invalid({ ...terms(), payment: { ...terms().payment, chainId: value } }));
}

for (const value of ['0x1234', `0x${'00'.repeat(20)}`, 'alice.eth', 1, null]) {
  test(`B1 rejects non-explicit/nonzero address ${String(value)}`, () => {
    for (const field of ['payer', 'recipient']) invalid({ ...terms(), payment: { ...terms().payment, [field]: value } });
    invalid({ ...terms(), payment: { ...terms().payment, asset: { ...terms().payment.asset, address: value } } });
  });
}

test('B1 rejects self payment, asset ambiguity, unsupported confirmation and unknown nested fields', () => {
  invalid({ ...terms(), payment: { ...terms().payment, recipient: payer.toLowerCase() } });
  for (const asset of [null, [], { kind: 'erc20' }, { kind: 'usdc' }, { kind: 'native', address: token },
    { ...terms().payment.asset, symbol: 'USDC' }, { ...terms().payment.asset, runtimeCodeHash: 'unverified' }]) {
    invalid({ ...terms(), payment: { ...terms().payment, asset } });
  }
  for (const decimals of [-1, 256, 1.5, '6', null]) {
    invalid({ ...terms(), payment: { ...terms().payment, asset: { ...terms().payment.asset, decimals } } });
  }
  invalid({ ...terms(), payment: { ...terms().payment, confirmation: 'finalized' } });
  invalid({ ...terms(), payment: { ...terms().payment, approved: true } });
  invalid({ ...terms(), service: { ...terms().service, supplierVerified: true } });
  invalid({ ...terms(), service: { ...terms().service, termsHash: 'not-a-content-pin' } });
  invalid({ ...terms(), validity: { ...terms().validity, noExpiry: true } });
});

for (const value of ['tomorrow', '2026-12-28', '2026-12-28T00:00:00Z', '2026-12-28T00:00:00.000+00:00',
  '2026-02-30T00:00:00.000Z', '2026-13-28T00:00:00.000Z', '2026-12-28T24:00:00.000Z', null]) {
  test(`B1 rejects noncanonical validity ${String(value)}`, () => {
    for (const field of ['notBefore', 'expiresAt']) invalid({ ...terms(), validity: { ...terms().validity, [field]: value } });
  });
}

test('B1 requires an ordered interval but does not silently grant authorization or assess current validity', () => {
  const original = terms();
  invalid({ ...original, validity: { notBefore: original.validity.expiresAt, expiresAt: original.validity.notBefore } });
  invalid({ ...original, validity: { ...original.validity, expiresAt: original.validity.notBefore } });
  const historical = { ...original, validity: { notBefore: '2020-01-01T00:00:00.000Z', expiresAt: '2020-01-02T00:00:00.000Z' } };
  assert.equal(compareBusinessPaymentTerms(historical, historical).relation, 'same-business-same-terms');
  const binding = businessPaymentTermsBinding(historical);
  assert.equal(binding.authorizationVerified, false);
  assert.equal(binding.paymentVerified, false);
  assert.equal(binding.resubmissionAllowed, false);
  const native = terms(); native.payment.asset = { kind: 'native' };
  assert.deepEqual(defineBusinessPaymentTerms(native).payment.asset, { kind: 'native' });
});
