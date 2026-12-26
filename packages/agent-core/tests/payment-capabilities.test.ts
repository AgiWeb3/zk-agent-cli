import assert from 'node:assert/strict';
import test from 'node:test';

import { listBuiltinChains, resolveChain } from '../src/chains.js';
import { assertEvmPaymentCapability, OS_EVM_PAYMENT_CANDIDATE,
  type PaymentCapability } from '../src/payment-capabilities.js';

test('OS tuple is an immutable offline candidate, not a registered network or a legacy migration', () => {
  const before = listBuiltinChains();
  assert.deepEqual(OS_EVM_PAYMENT_CANDIDATE, { chainId: 8022833, vm: 'evm', accountKind: 'eoa',
    encoding: 'evm-eip1559-direct-v1', feeModel: 'native' });
  assert.equal(Object.isFrozen(OS_EVM_PAYMENT_CANDIDATE), true);
  assert.doesNotThrow(() => assertEvmPaymentCapability(OS_EVM_PAYMENT_CANDIDATE, 'prepare-unsigned'));
  assert.throws(() => resolveChain(8022833), /Unknown chain/);
  assert.deepEqual(listBuiltinChains(), before);
  for (const id of [300, 312, 324]) assert.equal(resolveChain(id).chainId, id);
});

for (const patch of [
  { chainId: 300 }, { chainId: 312 }, { chainId: 324 }, { chainId: 1 }, { chainId: 11155111 },
  { chainId: 31337 }, { chainId: '8022833' }, { chainId: NaN }, { chainId: 0 },
  { vm: 'eravm' }, { vm: 'unknown' }, { vm: undefined },
  { accountKind: 'smart-account' }, { accountKind: 'session-key' }, { accountKind: 'erc4337' },
  { accountKind: 'unknown' }, { accountKind: undefined },
  { encoding: 'eoa-direct-v1' }, { encoding: 'eravm-native-direct-v1' },
  { encoding: 'eravm-native-self-call-v1' }, { encoding: 'user-operation' }, { encoding: undefined },
  { feeModel: 'eravm-paymaster' }, { feeModel: 'erc4337-paymaster' }, { feeModel: 'unknown' },
  { feeModel: undefined }
]) {
  test(`unknown/mixed candidate fails closed: ${JSON.stringify(patch)}`, () => {
    const capability = { ...OS_EVM_PAYMENT_CANDIDATE, ...patch } as PaymentCapability;
    assert.throws(() => assertEvmPaymentCapability(capability, 'prepare-unsigned'), {
      code: 'PAYMENT_CAPABILITY_UNVERIFIED'
    });
  });
}

for (const value of [null, undefined, [], {}, 'secret-input']) {
  test(`malformed capability is sanitized: ${typeof value}`, () => {
    assert.throws(() => assertEvmPaymentCapability(value as PaymentCapability, 'prepare-unsigned'),
      (error: unknown) => error instanceof Error && !error.message.includes('secret-input') &&
        'code' in error && error.code === 'PAYMENT_CAPABILITY_UNVERIFIED');
  });
}

test('offline/read claims cannot promote the candidate to broadcasts or signed authorizations', () => {
  const capability = { ...OS_EVM_PAYMENT_CANDIDATE, evidence: ['documentation', 'offline', 'live-read', 'live-write'],
    writeValidated: true };
  for (const operation of ['broadcast', 'sign-authorization', undefined]) {
    assert.throws(() => assertEvmPaymentCapability(capability, operation as 'broadcast'), {
      code: 'PAYMENT_CAPABILITY_UNVERIFIED'
    });
  }
});
