import { AgentError, checkedTransactionObservation, type TransactionObservation, type TransactionReceiptQuery } from '@zk-agent/agent-core';

interface TransactionRpc {
  send(method: string, params: unknown[]): Promise<unknown>;
}

const hashPattern = /^0x[a-fA-F0-9]{64}$/;
const quantityPattern = /^0x(?:0|[1-9a-fA-F][0-9a-fA-F]*)$/;

function quantity(value: unknown): string {
  if (typeof value !== 'string' || !quantityPattern.test(value)) {
    throw new AgentError('WORKFLOW_TRANSACTION_INVALID', 'RPC returned a malformed transaction quantity.');
  }
  return BigInt(value).toString();
}

/** Only eth_chainId and eth_getTransactionByHash; no signer, trace, struct synthesis or wait loop. */
export async function readTransactionObservation(input: TransactionReceiptQuery, rpc: TransactionRpc): Promise<TransactionObservation> {
  const { chainId, txHash } = input;
  if (!Number.isSafeInteger(chainId) || chainId <= 0 || typeof txHash !== 'string' || !hashPattern.test(txHash)) {
    throw new AgentError('WORKFLOW_TRANSACTION_INVALID', 'Invalid original transaction identity.');
  }
  async function send(method: string, params: unknown[]): Promise<unknown> {
    try { return await rpc.send(method, params); }
    catch { throw new AgentError('WORKFLOW_TRANSACTION_QUERY_FAILED', 'Unable to read the transaction envelope snapshot.'); }
  }
  if (quantity(await send('eth_chainId', [])) !== String(chainId)) {
    throw new AgentError('WORKFLOW_TRANSACTION_CHAIN_MISMATCH', 'RPC chain ID differs from the original execution network.');
  }
  const raw = await send('eth_getTransactionByHash', [txHash]) as Record<string, unknown> | null;
  const query = { chainId, txHash };
  if (raw === null) return { ...query, transaction: null };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new AgentError('WORKFLOW_TRANSACTION_INVALID', 'RPC returned malformed transaction data.');
  }
  if (raw.chainId !== undefined && raw.chainId !== null && quantity(raw.chainId) !== String(chainId)) {
    throw new AgentError('WORKFLOW_TRANSACTION_CHAIN_MISMATCH', 'Transaction chain ID differs from the original execution network.');
  }
  return checkedTransactionObservation(query, { ...query, transaction: {
    txHash: raw.hash as string, from: raw.from as string, to: raw.to as string | null,
    value: quantity(raw.value), input: raw.input as string,
    type: raw.type === undefined || raw.type === null ? null : quantity(raw.type),
    blockNumber: raw.blockNumber === null ? null : quantity(raw.blockNumber), blockHash: raw.blockHash as string | null
  } });
}
