import assert from 'node:assert/strict';
import test from 'node:test';
import { Provider } from 'zksync-ethers';

import { ZkSyncWalletProvider } from '@zk-agent/provider-zksync-wallet';
import { createCallContractTool, createGetBalancesTool, type AgentToolContext } from '@zk-agent/agent-tools';
import { createZkAgentMcpServer, runZkAgentTool } from '../src/sdk.js';

const address = `0x${'11'.repeat(20)}`;
const context = {
  provider: new ZkSyncWalletProvider(),
  async loadWallet() { return { walletName: 'public-read', walletAddress: address, chain: 'zksync-sepolia' }; }
} as unknown as AgentToolContext;

for (const kind of ['call', 'balances'] as const) {
  for (const [chain, code] of [['0x138', 'RPC_CHAIN_MISMATCH'], ['0x012c', 'RPC_CHAIN_INVALID'],
    [new Error('https://private-rpc-sentinel/?apiKey=private-key-sentinel'), 'RPC_CHAIN_QUERY_FAILED']] as const) {
    test(`${kind} tool propagates ${code} without success, raw RPC text or downstream reads`, async (t) => {
      const calls: string[] = [];
      t.mock.method(Provider.prototype, '_getConnection', () => ({
        setThrottleParams() {}, setHeader() {},
        async send() {
          calls.push('eth_chainId');
          if (chain instanceof Error) throw chain;
          return { assertOk() {}, bodyJson: { jsonrpc: '2.0', id: 1, result: chain } };
        }
      }));
      t.mock.method(Provider.prototype, 'getBalance', () => { assert.fail('Must not read balance'); });
      t.mock.method(Provider.prototype, 'call', () => { assert.fail('Must not call contract'); });
      const result = kind === 'call'
        ? await createCallContractTool(context).execute({ chain: 'zksync-sepolia', to: address, data: '0x' })
        : await createGetBalancesTool(context).execute({ walletName: 'public-read' });
      assert.equal(result.ok, false);
      if (result.ok) throw new Error('Expected tool failure');
      assert.equal(result.error.code, code);
      assert.equal(result.error.details!.expectedChainId, 300);
      if (code === 'RPC_CHAIN_MISMATCH') assert.equal(result.error.details!.actualChainId, '312');
      assert.doesNotMatch(JSON.stringify(result), /private-rpc-sentinel|private-key-sentinel|https:/);
      assert.deepEqual(calls, ['eth_chainId']);
    });
  }
}

test('matching RPC preserves existing successful balance and call tool envelopes', async (t) => {
  const calls: string[] = [];
  t.mock.method(Provider.prototype, '_getConnection', () => ({
    setThrottleParams() {}, setHeader() {},
    async send() { calls.push('eth_chainId'); return { assertOk() {}, bodyJson: { jsonrpc: '2.0', id: 1, result: '0x12c' } }; }
  }));
  t.mock.method(Provider.prototype, 'getBalance', async () => { calls.push('eth_getBalance'); return 0n; });
  t.mock.method(Provider.prototype, 'call', async () => { calls.push('eth_call'); return '0x1234'; });
  const balance = await createGetBalancesTool(context).execute({ walletName: 'public-read' });
  const call = await createCallContractTool(context).execute({ chain: 'zksync-sepolia', to: address, data: '0x' });
  assert.equal(balance.ok, true);
  assert.equal(call.ok, true);
  if (!balance.ok || !call.ok) throw new Error('Expected success');
  assert.equal(call.data.chainId, 300);
  assert.equal(call.data.result, '0x1234');
  assert.deepEqual(calls, ['eth_chainId', 'eth_getBalance', 'eth_chainId', 'eth_call']);
});

test('SDK and MCP retain structured RPC chain errors rather than successful tool content', async (t) => {
  const calls: string[] = [];
  t.mock.method(Provider.prototype, '_getConnection', () => ({
    setThrottleParams() {}, setHeader() {},
    async send() { calls.push('eth_chainId'); return { assertOk() {}, bodyJson: { jsonrpc: '2.0', id: 1, result: '0x138' } }; }
  }));
  t.mock.method(Provider.prototype, 'send', () => { assert.fail('No SDK bootstrap or downstream RPC'); });
  const input = { chain: 'zksync-sepolia', to: address, data: '0x' };
  const sdk = await runZkAgentTool('callContractTool', input, context);
  assert.equal(sdk.ok, false);
  if (sdk.ok) throw new Error('Expected SDK failure');
  assert.equal(sdk.error.code, 'RPC_CHAIN_MISMATCH');
  const server = createZkAgentMcpServer({ context, profile: 'trusted' });
  try {
    const registered = (server as any)._registeredTools.callContractTool;
    const mcp = await registered.handler(input);
    assert.equal(mcp.isError, true);
    const payload = JSON.parse(mcp.content[0].text);
    assert.equal(payload.result.ok, false);
    assert.equal(payload.result.error.code, sdk.error.code);
    assert.deepEqual(payload.result.error.details, sdk.error.details);
    assert.deepEqual(calls, ['eth_chainId', 'eth_chainId']);
  } finally { await server.close(); }
});

test('312 tool reads use the new network and keep old-wallet mismatch protection', async (t) => {
  const calls: string[] = [];
  t.mock.method(Provider.prototype, '_getConnection', () => ({
    setThrottleParams() {}, setHeader() {},
    async send() { calls.push('eth_chainId'); return { assertOk() {}, bodyJson: { jsonrpc: '2.0', id: 1, result: '0x138' } }; }
  }));
  t.mock.method(Provider.prototype, 'call', async () => { calls.push('eth_call'); return '0x1234'; });
  const current = await createCallContractTool(context).execute({ chain: 'zksync-era-testnet', to: address, data: '0x' });
  assert.equal(current.ok, true);
  if (!current.ok) throw new Error('Expected new testnet success');
  assert.equal(current.data.chainId, 312);
  const legacy = await createGetBalancesTool(context).execute({ walletName: 'public-read' });
  assert.equal(legacy.ok, false);
  if (legacy.ok) throw new Error('Legacy identity must not be relabeled');
  assert.equal(legacy.error.code, 'RPC_CHAIN_MISMATCH');
  assert.deepEqual(calls, ['eth_chainId', 'eth_call', 'eth_chainId']);
});
