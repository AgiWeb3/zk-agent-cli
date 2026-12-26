import fs from 'node:fs';
import path from 'node:path';
import { Interface, Transaction, Wallet } from 'ethers';
import { AgentError, createLocalWorkflowExecutionStore } from '@zk-agent/agent-core';
import { executeConfiguredOsPayment } from '../../src/lib/os-payment-host.js';
import { inspectAcceptancePlan, type AcceptanceDependencies } from '../../scripts/os-payment-acceptance.js';
import { policyFor, mockTokenCode } from '../../../provider-zksync-wallet/tests/fixtures/evm-payment-policy.js';

/** Unfunded random key, fake endpoint, synthetic RPC. Never accepts real credentials. */
export async function acceptanceFixture(home: string) {
  const wallet = Wallet.createRandom();
  const storage = fs.realpathSync(home) + '/.zk-agent';
  process.env.ZK_AGENT_STORAGE_DIR = storage;
  const fees = { nonce: 0, gasLimit: '50000', maxFeePerGas: '2', maxPriorityFeePerGas: '1' };
  const start = { ...fees, requestId: 'acceptance-synthetic', walletName: 'synthetic-only', from: wallet.address, chainId: 8022833,
    goal: { intent: 'send-token' as const, to: `0x${'22'.repeat(20)}`, amount: '1.25',
      tokenAddress: `0x${'33'.repeat(20)}`, decimals: 6, paymaster: { mode: 'none' as const } } };
  const config = { schemaVersion: 1 as const, rpcUrl: 'https://synthetic.invalid/', signerName: 'synthetic-only', paymentPolicy: policyFor(start) };
  const raw = { schemaVersion: 1, authorizationId: 'OFFLINE-SYNTHETIC-ONLY', expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    storageDirectory: storage, auditDirectory: path.join(fs.realpathSync(home), 'audit'), maxReadRpcAttempts: 32, config,
    run: { ...fees, requestId: start.requestId, broadcast: true as const } };
  const store = createLocalWorkflowExecutionStore();
  await executeConfiguredOsPayment('start', start, config, { executionStore: store });
  fs.chmodSync(storage, 0o700);
  const node = { rawSigned: '', fault: '', methods: [] as string[], unlocks: 0, signatures: 0, disposals: 0, approvals: 0, hash: undefined as string | undefined };
  const erc20 = new Interface(['event Transfer(address indexed from,address indexed to,uint256 value)']);
  const blockHash = `0x${'bb'.repeat(32)}`;
  let submitted: Record<string, unknown> | undefined;
  const deps: AcceptanceDependencies = {
    terminal: { assertInteractive() {}, async readSecret() { throw new Error('No synthetic secret needed'); },
      async approve() { node.approvals++; if (node.fault === 'cancel') throw new AgentError('OS_PAYMENT_INPUT_CANCELLED', 'SYNTHETIC_SECRET_ERROR'); return node.fault !== 'decline'; } },
    async unlockSigner() {
      node.unlocks++;
      if (node.fault === 'unlock') throw new Error(`SYNTHETIC_SECRET_ERROR:${wallet.privateKey}`);
      return { dispose() { node.disposals++; }, signer: { async getAddress() { return wallet.address; },
        async signTransaction(tx) { node.signatures++; return wallet.signTransaction(tx); } } };
    },
    fetch: async (_url, init) => {
      const { id, method, params } = JSON.parse(String(init?.body)); node.methods.push(method);
      if (node.fault === 'rpc' || node.fault === 'receipt-rpc' && method === 'eth_getTransactionReceipt') throw new Error(`SYNTHETIC_SECRET_ERROR:${wallet.privateKey}`);
      let result: unknown;
      if (method === 'eth_chainId') result = node.fault === 'chain' ? '0x138' : `0x${(8022833).toString(16)}`;
      else if (method === 'eth_getCode') result = params[0].toLowerCase() === start.goal.tokenAddress && node.fault !== 'code' ? mockTokenCode : '0x';
      else if (method === 'eth_getTransactionCount') result = node.fault === 'nonce' ? '0x1' : '0x0';
      else if (method === 'eth_getBalance') result = '0x3635c9adc5dea00000';
      else if (method === 'eth_sendRawTransaction') {
        node.rawSigned = params[0]; const tx = Transaction.from(params[0]); node.hash = tx.hash!;
        submitted = { hash: tx.hash, chainId: `0x${(8022833).toString(16)}`, type: '0x2', from: tx.from, to: tx.to, input: tx.data,
          value: '0x0', blockHash, blockNumber: '0x123' };
        if (node.fault === 'broadcast') throw new Error(`SYNTHETIC_SECRET_ERROR:${wallet.privateKey}:${params[0]}`);
        result = node.fault === 'wrong-ack' ? `0x${'cc'.repeat(32)}` : tx.hash;
      } else if (method === 'eth_getTransactionReceipt') {
        const event = erc20.encodeEventLog(erc20.getEvent('Transfer')!, [wallet.address, start.goal.to, 1250000n]);
        result = node.fault === 'missing' ? null : { transactionHash: node.hash, status: node.fault === 'reverted' ? '0x0' : '0x1', blockHash, blockNumber: '0x123',
          logs: node.fault === 'reverted' ? [] : [{ ...event, address: start.goal.tokenAddress, transactionHash: node.hash, blockHash, blockNumber: '0x123', logIndex: '0x0', removed: false }] };
      } else if (method === 'eth_getTransactionByHash') result = node.fault === 'missing' ? null : submitted;
      else if (method === 'eth_getBlockByNumber') result = { hash: blockHash, number: '0x123', transactions: [node.hash] };
      else throw new Error('Unexpected synthetic RPC');
      return { ok: node.fault !== 'http', async json() { return { jsonrpc: '2.0', id, result }; } } as Response;
    }
  };
  return { wallet, start, config, raw, store, node, deps, inspect: () => inspectAcceptancePlan(raw) };
}
