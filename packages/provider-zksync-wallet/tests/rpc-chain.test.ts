import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Network, Wallet as EthersWallet } from 'ethers';
import { ContractFactory, Provider, Wallet } from 'zksync-ethers';

import type { WalletSessionRecord } from '@zk-agent/agent-core';
import { ZkSyncWalletProvider } from '../src/provider.js';

const address = `0x${'11'.repeat(20)}`;
const target = `0x${'22'.repeat(20)}`;
const provider = new ZkSyncWalletProvider();
const balanceInput = { walletName: 'public-read', walletAddress: address, chain: 'zksync-sepolia' };
const callInput = { chain: 'zksync-sepolia', to: target, data: '0x1234' };

function stubRpc(t: TestContext, initialChain: unknown = '0x12c') {
  let chain = initialChain;
  let responseOverride: { payload: unknown } | undefined;
  const calls: string[] = [];
  const callChainIds: unknown[] = [];
  t.mock.method(Provider.prototype, '_getConnection', () => {
    const request = {
      timeout: 0, body: '',
      setThrottleParams(value: unknown) { assert.deepEqual(value, { maxAttempts: 1 }); },
      setHeader() {},
      async send() {
        assert.equal(request.timeout, 15_000);
        const input = JSON.parse(request.body);
        calls.push(input.method);
        assert.equal(input.method, 'eth_chainId', 'Unexpected RPC method');
        if (chain instanceof Error) throw chain;
        return { assertOk() {}, bodyJson: responseOverride ? responseOverride.payload : { jsonrpc: '2.0', id: input.id, result: chain } };
      }
    };
    return request;
  });
  t.mock.method(Provider.prototype, 'send', () => { assert.fail('Unexpected SDK bootstrap or RPC request'); });
  t.mock.method(Provider.prototype, 'getNetwork', async () => {
    calls.push('sdk.getNetwork');
    return Network.from(312);
  });
  t.mock.method(Provider.prototype, 'getBalance', async () => {
    calls.push('eth_getBalance');
    return 42n;
  });
  t.mock.method(Provider.prototype, 'call', async (input: { chainId?: number }) => {
    calls.push('eth_call');
    callChainIds.push(input.chainId);
    return '0x1234';
  });
  t.mock.method(Provider.prototype, 'getCode', async () => {
    calls.push('eth_getCode');
    return '0x';
  });
  t.mock.method(Provider.prototype, 'getDefaultBridgeAddresses', async () => {
    calls.push('zks_getBridgeContracts');
    return { sharedL1: target, erc20L1: address };
  });
  return { calls, callChainIds, setPayload(payload: unknown) { responseOverride = { payload }; }, setChain(value: unknown) { chain = value; } };
}

function wallet(kind: WalletSessionRecord['accountKind'] = 'eoa'): WalletSessionRecord {
  return { walletName: 'no-key', walletAddress: address, ownerAddress: address,
    chain: 'zksync-sepolia', chainId: 300, provider: 'zksync-sso', accountKind: kind,
    createdAt: '2026-12-24T00:00:00.000Z' };
}

for (const operation of ['balances', 'call'] as const) {
  test(`${operation} rejects RPC 312 before downstream reads, not success labeled 300`, async (t) => {
    const rpc = stubRpc(t, '0x138');
    await assert.rejects(() => operation === 'balances' ? provider.getBalances(balanceInput) : provider.call(callInput),
      { code: 'RPC_CHAIN_MISMATCH', details: { chain: 'zksync-sepolia', expectedChainId: 300, actualChainId: '312' } });
    assert.deepEqual(rpc.calls, ['eth_chainId']);
  });
}

for (const [chain, chainId, raw] of [['zksync-sepolia', 300, '0x12c'], ['zksync-era', 324, '0x144']] as const) {
  test(`matching ${chain} balance fixture preserves result shape without cached SDK network trust`, async (t) => {
    const rpc = stubRpc(t, raw);
    assert.deepEqual(await provider.getBalances({ ...balanceInput, chain }), {
      ...balanceInput, chain, chainId,
      balances: [{ type: 'native', symbol: 'ETH', balance: '0.000000000000000042', decimals: 18 }]
    });
    assert.deepEqual(rpc.calls, ['eth_chainId', 'eth_getBalance']);
  });
}

test('matching call preserves data/from/value and uses verified registry ID, not SDK-cached network', async (t) => {
  const rpc = stubRpc(t, '0x12C');
  const input = { ...callInput, from: address, value: '7' };
  assert.deepEqual(await provider.call(input), { ...input, chainId: 300, result: '0x1234' });
  assert.deepEqual(rpc.calls, ['eth_chainId', 'eth_call']);
  assert.deepEqual(rpc.callChainIds, [300]);
});

for (const raw of [undefined, null, 300, 300n, '300', '0x', '0x012c', '0X12c', '0xprivate-rpc-sentinel', {}]) {
  test(`malformed chain ID ${String(raw)} is a sanitized failure`, async (t) => {
    const rpc = stubRpc(t, raw);
    // Passing undefined explicitly must remain malformed, not the stub's default.
    rpc.setChain(raw);
    for (const operation of [() => provider.getBalances(balanceInput), () => provider.call(callInput)]) {
      await assert.rejects(operation, (error: any) => {
        assert.equal(error.code, 'RPC_CHAIN_INVALID');
        assert.doesNotMatch(JSON.stringify(error) + String(error), /private-rpc-sentinel/);
        return true;
      });
    }
    assert.deepEqual(rpc.calls, ['eth_chainId', 'eth_chainId']);
  });
}

test('malformed or mismatched JSON-RPC envelopes reject without reflecting response content', async (t) => {
  const rpc = stubRpc(t);
  for (const payload of [null, [], { jsonrpc: '2.0', id: 2, result: '0x12c' },
    { jsonrpc: '1.0', id: 1, result: '0x12c' }, { jsonrpc: '2.0', id: 1 },
    { jsonrpc: '2.0', id: 1, result: { private: 'private-response-sentinel' } }]) {
    rpc.setPayload(payload);
    await assert.rejects(() => provider.getBalances(balanceInput), (error: any) => {
      assert.equal(error.code, 'RPC_CHAIN_INVALID');
      assert.doesNotMatch(JSON.stringify(error), /private-response-sentinel/);
      return true;
    });
  }
  assert.deepEqual(rpc.calls, Array(6).fill('eth_chainId'));
});

test('transport failures preserve no raw RPC error, endpoint or credentials and are not success/null', async (t) => {
  const rpc = stubRpc(t, new Error('https://private-rpc-sentinel/?apiKey=private-key-sentinel'));
  for (const operation of [() => provider.getBalances(balanceInput), () => provider.call(callInput)]) {
    await assert.rejects(operation, (error: any) => {
      assert.equal(error.code, 'RPC_CHAIN_QUERY_FAILED');
      assert.doesNotMatch(JSON.stringify(error) + String(error), /private-rpc-sentinel|private-key-sentinel|https:/);
      return true;
    });
  }
  assert.deepEqual(rpc.calls, ['eth_chainId', 'eth_chainId']);
});

test('same cached provider revalidates every call after both success and failure', async (t) => {
  const rpc = stubRpc(t);
  await provider.getBalances(balanceInput);
  rpc.setChain('0x138');
  await assert.rejects(() => provider.getBalances(balanceInput), { code: 'RPC_CHAIN_MISMATCH' });
  rpc.setChain('0x12c');
  await provider.getBalances(balanceInput);
  assert.deepEqual(rpc.calls, ['eth_chainId', 'eth_getBalance', 'eth_chainId', 'eth_chainId', 'eth_getBalance']);
});

test('large mismatched chain ID remains an exact decimal string, without unsafe number coercion', async (t) => {
  const rpc = stubRpc(t, '0x20000000000001');
  await assert.rejects(() => provider.getBalances(balanceInput), {
    code: 'RPC_CHAIN_MISMATCH', details: { chain: 'zksync-sepolia', expectedChainId: 300, actualChainId: '9007199254740993' }
  });
  assert.deepEqual(rpc.calls, ['eth_chainId']);
});

test('invalid read inputs and unsupported L1 key still fail before RPC', async (t) => {
  const rpc = stubRpc(t);
  await assert.rejects(() => provider.getBalances({ ...balanceInput, walletAddress: 'bad' }), /Invalid wallet address/);
  for (const input of [{ ...callInput, to: 'bad' }, { ...callInput, from: 'bad' }, { ...callInput, data: '0x1' }]) {
    await assert.rejects(() => provider.call(input));
  }
  await assert.rejects(() => provider.call({ ...callInput, chain: 'ethereum-sepolia' }), /Unknown chain/);
  assert.deepEqual(rpc.calls, []);
});

for (const broadcast of [false, true]) {
  for (const intent of ['send-native', 'send-token', 'write-contract'] as const) {
    test(`${intent} broadcast=${broadcast} stops before wallet key access, estimation or signing on mismatch`, async (t) => {
      const rpc = stubRpc(t, '0x138');
      const input = wallet();
      Object.defineProperty(input, 'sessionPayload', { get() { assert.fail('Must reject before accessing key-bearing payload'); } });
      t.mock.method(Wallet.prototype, 'sendTransaction', () => { assert.fail('Must not submit'); });
      t.mock.method(Wallet.prototype, 'populateTransaction', () => { assert.fail('Must not prepare/sign'); });
      const operation = intent === 'send-native' ? () => provider.sendNative({ wallet: input, to: target, amount: '0.001', broadcast })
        : intent === 'send-token' ? () => provider.sendToken({ wallet: input, to: target, tokenAddress: target, amount: '1', decimals: 6, broadcast })
        : () => provider.writeContract({ wallet: input, to: target, data: '0x1234', broadcast });
      await assert.rejects(operation, { code: 'RPC_CHAIN_MISMATCH' });
      assert.deepEqual(rpc.calls, ['eth_chainId']);
    });
  }
}

for (const operation of ['inspect', 'funding', 'plan-deployment', 'deploy', 'deploy-create2'] as const) {
  test(`${operation} rejects mismatched RPC before downstream metadata/code/deployment`, async (t) => {
    const rpc = stubRpc(t, '0x138');
    const input = wallet('smart-account');
    Object.defineProperty(input, 'sessionPayload', { get() { assert.fail('Must reject before accessing key-bearing payload'); } });
    t.mock.method(ContractFactory.prototype, 'deploy', () => { assert.fail('Must not deploy'); });
    const deployment = { wallet: input, artifact: { abi: [], bytecode: `0x${'11'.repeat(32)}` }, deploymentType: operation === 'deploy-create2' ? 'create2Account' as const : 'createAccount' as const, salt: '0x00' };
    await assert.rejects(() => operation === 'inspect' ? provider.inspectWallet(input)
      : operation === 'funding' ? provider.getFundingInfo(balanceInput)
      : operation === 'plan-deployment' ? provider.planSmartAccountDeployment(deployment)
      : provider.deploySmartAccount(deployment), { code: 'RPC_CHAIN_MISMATCH' });
    assert.deepEqual(rpc.calls, ['eth_chainId']);
  });
}

test('wallet record chain metadata cannot silently override the registry identity', async (t) => {
  const rpc = stubRpc(t);
  for (const chainId of [324, 312, undefined, null, '300']) {
    const input = { ...wallet(), chainId } as unknown as WalletSessionRecord;
    await assert.rejects(() => provider.inspectWallet(input), { code: 'WALLET_CHAIN_MISMATCH' });
  }
  assert.deepEqual(rpc.calls, []);
});

test('matching inspection and funding keep their existing results after chain verification', async (t) => {
  const rpc = stubRpc(t);
  const inspected = await provider.inspectWallet(wallet());
  assert.equal(inspected.writeReady, false);
  const funding = await provider.getFundingInfo(balanceInput);
  assert.equal(funding.chainId, 300);
  assert.equal(funding.sourceChainId, 11155111);
  assert.deepEqual(rpc.calls, ['eth_chainId', 'eth_getCode', 'eth_chainId', 'zks_getBridgeContracts']);
});

test('create2 address prediction stays offline, without declaring deployed or network-ready state', async (t) => {
  const rpc = stubRpc(t, '0x138');
  // Ephemeral test-only key: never loaded from storage, logged, saved or signed.
  const signer = EthersWallet.createRandom();
  const input = wallet('smart-account');
  input.ownerAddress = signer.address;
  input.sessionPayload = { sessionPrivateKey: signer.privateKey } as WalletSessionRecord['sessionPayload'];
  const predicted = await provider.planSmartAccountDeployment({ wallet: input,
    artifact: { abi: [], bytecode: `0x${'11'.repeat(32)}` }, deploymentType: 'create2Account', salt: '0x00' });
  assert.equal(predicted.chainId, 300);
  assert.equal(predicted.deploymentType, 'create2Account');
  assert.match(predicted.predictedAddress, /^0x[0-9a-f]{40}$/i);
  assert.deepEqual(rpc.calls, []);
});

test('offline create2 prediction still rejects unsupported networks before key or RPC access', async (t) => {
  const rpc = stubRpc(t);
  const input = { ...wallet('smart-account'), chain: 'unsupported-network' };
  Object.defineProperty(input, 'sessionPayload', { get() { assert.fail('Must reject before key access'); } });
  await assert.rejects(() => provider.planSmartAccountDeployment({ wallet: input,
    artifact: { abi: [], bytecode: `0x${'11'.repeat(32)}` }, deploymentType: 'create2Account', salt: '0x00' }), /Unknown chain/);
  assert.deepEqual(rpc.calls, []);
});

test('new Era Testnet balances/calls use 312 while legacy Sepolia remains 300', async (t) => {
  const rpc = stubRpc(t, '0x138');
  const balance = await provider.getBalances({ ...balanceInput, chain: 'zksync-era-testnet' });
  const call = await provider.call({ ...callInput, chain: 'zksync-era-testnet' });
  assert.equal(balance.chainId, 312);
  assert.equal(call.chainId, 312);
  assert.deepEqual(rpc.callChainIds, [312]);
  await assert.rejects(() => provider.getBalances(balanceInput), { code: 'RPC_CHAIN_MISMATCH' });
});

test('new Era Testnet cannot accept old RPC or relabeled wallet metadata', async (t) => {
  const rpc = stubRpc(t, '0x12c');
  await assert.rejects(() => provider.getBalances({ ...balanceInput, chain: 'zksync-era-testnet' }), {
    code: 'RPC_CHAIN_MISMATCH', details: { chain: 'zksync-era-testnet', expectedChainId: 312, actualChainId: '300' }
  });
  const before = [...rpc.calls];
  await assert.rejects(() => provider.inspectWallet({ ...wallet(), chain: 'zksync-era-testnet' }), { code: 'WALLET_CHAIN_MISMATCH' });
  assert.deepEqual(rpc.calls, before);
});

test('new Era Testnet funding guidance never suggests mainnet or unvalidated CLI bridge execution', async (t) => {
  stubRpc(t, '0x138');
  const funding = await provider.getFundingInfo({ ...balanceInput, chain: 'zksync-era-testnet' });
  assert.equal(funding.chainId, 312);
  assert.equal(funding.sourceChainId, 11155111);
  assert.equal(funding.route, 'ethereum-sepolia -> zksync-era-testnet');
  assert.equal(funding.suggestedCommands, undefined);
  assert.equal(funding.recommendedAction, 'portal');
  assert.doesNotMatch(JSON.stringify(funding), /ethereum-mainnet/);
});

test('new session requests bind 312 without rewriting the legacy network', async () => {
  const request = await provider.createSessionRequest({ walletName: 'testnet312', chain: 'zksync-era-testnet', connectorUrl: 'http://localhost:4444', policies: {} });
  assert.equal(request.chain, 'zksync-era-testnet');
  assert.equal(request.chainId, 312);
  assert.equal(new URL(request.approvalUrl).searchParams.get('chainId'), '312');
  const legacy = await provider.createSessionRequest({ walletName: 'legacy', chain: 'zksync-sepolia', connectorUrl: 'http://localhost:4444', policies: {} });
  assert.equal(legacy.chainId, 300);
});
