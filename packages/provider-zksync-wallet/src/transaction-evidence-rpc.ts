import { AgentError } from '@zk-agent/agent-core';

import type { ReceiptRpc } from './transaction-receipt.js';

const methods = new Set(['eth_chainId', 'eth_getTransactionReceipt', 'eth_getTransactionByHash', 'eth_getBlockByNumber']);

/** Internal transport using the same bounded HTTP contract as the OS read-only probe.
 * No SDK network-discovery, redirects, retries, signing, environment or wallet reads.
 */
export function createTransactionEvidenceRpc(rpcUrl: string, fetch: typeof globalThis.fetch = globalThis.fetch): ReceiptRpc {
  let id = 0;
  return { async send(method, params) {
    if (!methods.has(method)) throw new AgentError('WORKFLOW_EVIDENCE_METHOD_FORBIDDEN',
      'Only the four read-only transaction evidence methods are permitted.');
    const requestId = ++id;
    try {
      const response = await fetch(rpcUrl, { method: 'POST', headers: { 'content-type': 'application/json' },
        redirect: 'error', body: JSON.stringify({ jsonrpc: '2.0', id: requestId, method, params }),
        signal: AbortSignal.timeout(15_000) });
      if (!response.ok) throw new Error('HTTP response failed');
      const data: unknown = await response.json();
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid RPC response');
      const raw = data as Record<string, unknown>;
      if (raw.jsonrpc !== '2.0' || raw.id !== requestId || !Object.hasOwn(raw, 'result') || Object.hasOwn(raw, 'error')) {
        throw new Error('Invalid RPC envelope');
      }
      return raw.result;
    } catch {
      throw new AgentError('WORKFLOW_EVIDENCE_QUERY_FAILED', 'Unable to read complete transaction evidence. No retry was performed.');
    }
  } };
}
