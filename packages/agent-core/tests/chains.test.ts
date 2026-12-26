import test from 'node:test';
import assert from 'node:assert/strict';

import { listBuiltinChains, resolveChain } from '../src/chains.js';

test('resolveChain applies RPC URL override from environment', () => {
  const previous = process.env.ZKSYNC_SEPOLIA_RPC_URL;
  process.env.ZKSYNC_SEPOLIA_RPC_URL = 'https://rpc.example.invalid/zksync-sepolia';

  try {
    const chain = resolveChain('zksync-sepolia');
    assert.equal(chain.rpcUrl, 'https://rpc.example.invalid/zksync-sepolia');
  } finally {
    if (previous === undefined) {
      delete process.env.ZKSYNC_SEPOLIA_RPC_URL;
    } else {
      process.env.ZKSYNC_SEPOLIA_RPC_URL = previous;
    }
  }
});

test('listBuiltinChains returns overridden RPC URL without mutating builtin defaults', () => {
  const previous = process.env.ZKSYNC_SEPOLIA_RPC_URL;
  process.env.ZKSYNC_SEPOLIA_RPC_URL = 'https://rpc.example.invalid/zksync-sepolia';

  try {
    const listed = listBuiltinChains();
    const sepolia = listed.find((chain) => chain.key === 'zksync-sepolia');
    assert.equal(sepolia?.rpcUrl, 'https://rpc.example.invalid/zksync-sepolia');

    delete process.env.ZKSYNC_SEPOLIA_RPC_URL;
    const reset = resolveChain('zksync-sepolia');
    assert.equal(reset.rpcUrl, 'https://sepolia.era.zksync.dev');
  } finally {
    if (previous === undefined) {
      delete process.env.ZKSYNC_SEPOLIA_RPC_URL;
    } else {
      process.env.ZKSYNC_SEPOLIA_RPC_URL = previous;
    }
  }
});

test('Era Testnet 312 has a distinct identity and cannot relabel legacy Sepolia 300', () => {
  const current = resolveChain('zksync-era-testnet');
  assert.equal(current.chainId, 312);
  assert.equal(current.explorerUrl, 'https://block-explorer.zksync-era-testnet.zksync.dev');
  assert.equal(resolveChain(312).key, current.key);
  assert.equal(resolveChain('312').key, current.key);
  assert.equal(resolveChain('zksync-sepolia').chainId, 300);
  assert.equal(resolveChain(300).key, 'zksync-sepolia');
  assert.equal(resolveChain('zksync-era').chainId, 324);
  assert.equal(listBuiltinChains().filter((chain) => chain.chainId === 312).length, 1);
});

test('Era Testnet RPC overrides apply to numeric and named resolution without inheriting legacy endpoints', () => {
  const previous = process.env.ZKSYNC_ERA_TESTNET_RPC_URL;
  const legacy = process.env.ZKSYNC_SEPOLIA_RPC_URL;
  process.env.ZKSYNC_ERA_TESTNET_RPC_URL = 'https://new.invalid/312';
  process.env.ZKSYNC_SEPOLIA_RPC_URL = 'https://legacy.invalid/300';
  try {
    for (const key of ['zksync-era-testnet', 'ZKsync Era Testnet', '312', 312]) {
      assert.equal(resolveChain(key).rpcUrl, 'https://new.invalid/312');
    }
    assert.equal(resolveChain('zksync-sepolia').rpcUrl, 'https://legacy.invalid/300');
    delete process.env.ZKSYNC_ERA_TESTNET_RPC_URL;
    assert.equal(resolveChain(312).rpcUrl, 'https://rpc.zksync-era-testnet.zksync.dev');
  } finally {
    if (previous === undefined) delete process.env.ZKSYNC_ERA_TESTNET_RPC_URL;
    else process.env.ZKSYNC_ERA_TESTNET_RPC_URL = previous;
    if (legacy === undefined) delete process.env.ZKSYNC_SEPOLIA_RPC_URL;
    else process.env.ZKSYNC_SEPOLIA_RPC_URL = legacy;
  }
});
