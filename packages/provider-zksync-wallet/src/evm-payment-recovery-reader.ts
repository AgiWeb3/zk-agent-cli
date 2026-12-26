import { AgentError } from '@zk-agent/agent-core';

import { readTransactionEvidence } from './transaction-evidence.js';
import { createTransactionEvidenceRpc } from './transaction-evidence-rpc.js';
import { readTransactionObservation } from './transaction-observation.js';
import { readTransactionReceipt } from './transaction-receipt.js';

/** Explicit read-only endpoint for original-journal recovery; no provider registry or defaults. */
export function createEvmPaymentRecoveryReader(options: { rpcUrl: string; fetch: typeof globalThis.fetch }) {
  let rpcUrl: string;
  try {
    const url = new URL(options.rpcUrl);
    if (url.protocol !== 'https:' || url.username || url.password || url.hash || typeof options.fetch !== 'function') throw new Error('Invalid source');
    rpcUrl = url.href;
  } catch {
    throw new AgentError('OS_PAYMENT_RECOVERY_SOURCE_INVALID', 'Recovery requires an explicit HTTPS endpoint and read-only fetch dependency. No fallback source exists.');
  }
  const rpc = createTransactionEvidenceRpc(rpcUrl, options.fetch);
  return {
    getTransactionReceipt: (input: Parameters<typeof readTransactionReceipt>[0]) => readTransactionReceipt(input, rpc),
    getTransaction: (input: Parameters<typeof readTransactionObservation>[0]) => readTransactionObservation(input, rpc),
    getTransactionEvidence: (input: Parameters<typeof readTransactionEvidence>[0]) => readTransactionEvidence(input, rpc)
  };
}

export type EvmPaymentRecoveryReader = ReturnType<typeof createEvmPaymentRecoveryReader>;
