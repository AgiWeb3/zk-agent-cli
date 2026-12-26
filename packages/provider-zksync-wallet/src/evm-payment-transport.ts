import { AgentError } from '@zk-agent/agent-core';

import type { EvmPaymentTransport } from './evm-payment-submission.js';

const quantityPattern = /^0x(?:0|[1-9a-fA-F][0-9a-fA-F]*)$/;
const dataPattern = /^0x(?:[a-fA-F0-9]{2})*$/;
const addressPattern = /^0x[a-fA-F0-9]{40}$/;
const hashPattern = /^0x[a-fA-F0-9]{64}$/;

function invalid(): never {
  throw new AgentError('EVM_PAYMENT_TRANSPORT_INPUT_INVALID',
    'An explicit HTTPS endpoint, fetch implementation and valid payment transport arguments are required. No request was sent.');
}

function failed(): never {
  throw new AgentError('EVM_PAYMENT_TRANSPORT_FAILED',
    'The single-attempt payment RPC did not complete consistently. No retry was performed; preserve the original journal and do not resubmit.');
}

function quantity(value: unknown): bigint {
  if (typeof value !== 'string' || value.length > 66 || !quantityPattern.test(value)) failed();
  return BigInt(value);
}

function pending(address: string, blockTag: 'pending'): void {
  if (typeof address !== 'string' || !addressPattern.test(address) || blockTag !== 'pending') invalid();
}

/** Internal, unregistered HTTP adapter for the existing EOA submission boundary.
 * Explicit dependencies only; no environment, wallet, cached network, SDK retry,
 * fee population, receipt waiting or automatic submission/recovery.
 * One fetch invocation per method call; the injected fetch must not hide retries.
 */
export function createEvmPaymentTransport(options: {
  rpcUrl: string;
  fetch: typeof globalThis.fetch;
}): EvmPaymentTransport {
  if (!options || typeof options.rpcUrl !== 'string' || typeof options.fetch !== 'function') invalid();
  let rpcUrl: string;
  try {
    const url = new URL(options.rpcUrl);
    if (url.protocol !== 'https:' || url.username || url.password || url.hash) invalid();
    rpcUrl = url.href;
  } catch { return invalid(); }
  // Capture before the first await: caller mutation cannot change source or client.
  const fetch = options.fetch;
  let id = 0;
  async function send(method: string, params: unknown[]): Promise<unknown> {
    if (!Number.isSafeInteger(id + 1)) failed();
    const requestId = ++id;
    try {
      const response = await fetch(rpcUrl, { method: 'POST', headers: { 'content-type': 'application/json' },
        redirect: 'error', credentials: 'omit', cache: 'no-store',
        body: JSON.stringify({ jsonrpc: '2.0', id: requestId, method, params }),
        signal: AbortSignal.timeout(15_000) });
      if (!response.ok) failed();
      const data: unknown = await response.json();
      if (!data || typeof data !== 'object' || Array.isArray(data)) failed();
      const raw = data as Record<string, unknown>;
      if (raw.jsonrpc !== '2.0' || raw.id !== requestId ||
          !Object.hasOwn(raw, 'result') || Object.hasOwn(raw, 'error')) failed();
      return raw.result;
    } catch { return failed(); }
  }
  return {
    async getNetwork() {
      const chainId = quantity(await send('eth_chainId', []));
      if (chainId === 0n) failed();
      return { chainId };
    },
    async getCode(address, blockTag) {
      pending(address, blockTag);
      const code = await send('eth_getCode', [address, blockTag]);
      if (typeof code !== 'string' || !dataPattern.test(code)) failed();
      return code;
    },
    async getTransactionCount(address, blockTag) {
      pending(address, blockTag);
      const nonce = quantity(await send('eth_getTransactionCount', [address, blockTag]));
      if (nonce > BigInt(Number.MAX_SAFE_INTEGER)) failed();
      return Number(nonce);
    },
    async getBalance(address, blockTag) {
      pending(address, blockTag);
      return quantity(await send('eth_getBalance', [address, blockTag]));
    },
    async broadcastTransaction(signedTransaction) {
      if (typeof signedTransaction !== 'string' || signedTransaction === '0x' || !dataPattern.test(signedTransaction)) invalid();
      const hash = await send('eth_sendRawTransaction', [signedTransaction]);
      if (typeof hash !== 'string' || !hashPattern.test(hash)) failed();
      // Exact signed-byte/hash equality is enforced by submitProtectedEvmPayment.
      return { hash };
    }
  };
}
