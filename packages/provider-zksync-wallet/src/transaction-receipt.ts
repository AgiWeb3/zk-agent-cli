import { AgentError, type TransactionReceiptObservation, type TransactionReceiptQuery } from '@zk-agent/agent-core';

export interface ReceiptRpc {
  send(method: string, params: unknown[]): Promise<unknown>;
}

/** Complete only relative to the single RPC receipt response, not an independent proof. */
export interface ReceiptLogSnapshot {
  chainId: number;
  txHash: string;
  blockNumber: string;
  blockHash: string;
  complete: true;
  entries: {
    txHash: string;
    blockNumber: string;
    blockHash: string;
    logIndex: string;
    address: string;
    topics: string[];
    data: string;
    removed: false;
  }[];
}

export interface ReceiptEvidenceSnapshot {
  observation: TransactionReceiptObservation;
  logs?: ReceiptLogSnapshot;
}

const hashPattern = /^0x[a-fA-F0-9]{64}$/;
const quantityPattern = /^0x(?:0|[1-9a-fA-F][0-9a-fA-F]*)$/;

function invalid(): never {
  throw new AgentError('WORKFLOW_RECEIPT_INVALID', 'RPC returned malformed or mismatched receipt/block data.');
}

/** Only eth_chainId, eth_getTransactionReceipt and eth_getBlockByNumber; no signer or receipt-wait loop. */
export async function readTransactionReceipt(query: TransactionReceiptQuery, rpc: ReceiptRpc): Promise<TransactionReceiptObservation> {
  return (await readReceiptSnapshot(query, rpc, false)).observation;
}

/** Internal full-log variant; deliberately not exported through the provider barrel. */
export async function readTransactionReceiptEvidence(query: TransactionReceiptQuery, rpc: ReceiptRpc): Promise<ReceiptEvidenceSnapshot> {
  return readReceiptSnapshot(query, rpc, true);
}

async function readReceiptSnapshot(query: TransactionReceiptQuery, rpc: ReceiptRpc, includeLogs: boolean): Promise<ReceiptEvidenceSnapshot> {
  if (!Number.isSafeInteger(query.chainId) || query.chainId <= 0 || typeof query.txHash !== 'string' || !hashPattern.test(query.txHash)) invalid();
  const { chainId, txHash } = query;
  async function send(method: string, params: unknown[]): Promise<unknown> {
    try { return await rpc.send(method, params); }
    catch { throw new AgentError('WORKFLOW_RECEIPT_QUERY_FAILED', 'Unable to read the transaction receipt snapshot.'); }
  }
  const actualChain = await send('eth_chainId', []);
  if (typeof actualChain !== 'string' || !quantityPattern.test(actualChain)) invalid();
  if (BigInt(actualChain) !== BigInt(chainId)) throw new AgentError('WORKFLOW_RECEIPT_CHAIN_MISMATCH',
    'RPC chain ID differs from the original execution network.');
  const raw = await send('eth_getTransactionReceipt', [txHash]) as Record<string, unknown> | null;
  if (raw === null) return { observation: { chainId, txHash, receipt: null } };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) ||
      typeof raw.transactionHash !== 'string' || !hashPattern.test(raw.transactionHash) ||
      raw.transactionHash.toLowerCase() !== txHash.toLowerCase() ||
      typeof raw.blockNumber !== 'string' || !quantityPattern.test(raw.blockNumber) ||
      typeof raw.blockHash !== 'string' || !hashPattern.test(raw.blockHash) ||
      typeof raw.status !== 'string' || !['0x0', '0x1'].includes(raw.status)) invalid();
  // Capture the validated receipt before the next await, not a mutable RPC object.
  const receipt = { txHash: raw.transactionHash, blockNumber: raw.blockNumber,
    blockHash: raw.blockHash, status: raw.status };
  const logs = includeLogs ? captureLogs(chainId, receipt, raw.logs) : undefined;
  const block = await send('eth_getBlockByNumber', [receipt.blockNumber, false]) as Record<string, unknown> | null;
  let canonical = false;
  if (block !== null) {
    if (!block || typeof block !== 'object' || Array.isArray(block) ||
        typeof block.hash !== 'string' || !hashPattern.test(block.hash) ||
        typeof block.number !== 'string' || !quantityPattern.test(block.number) ||
        BigInt(block.number) !== BigInt(receipt.blockNumber) || !Array.isArray(block.transactions) ||
        !block.transactions.every((hash: unknown) => typeof hash === 'string' && hashPattern.test(hash))) invalid();
    canonical = block.hash.toLowerCase() === receipt.blockHash.toLowerCase() &&
      block.transactions.some((hash: string) => hash.toLowerCase() === txHash.toLowerCase());
  }
  return { observation: { chainId, txHash, receipt: { txHash: receipt.txHash,
    blockNumber: BigInt(receipt.blockNumber).toString(), blockHash: receipt.blockHash,
    status: receipt.status === '0x1' ? 'success' : 'reverted', canonical } }, ...(logs ? { logs } : {}) };
}

function captureLogs(chainId: number, receipt: { txHash: string; blockNumber: string; blockHash: string }, value: unknown): ReceiptLogSnapshot {
  if (!Array.isArray(value)) invalid(); // Missing logs never mean an empty, complete snapshot.
  const indices = new Set<string>();
  const entries = Array.from(value, (log: unknown) => {
    if (!log || typeof log !== 'object' || Array.isArray(log)) invalid();
    const raw = log as Record<string, unknown>;
    if (typeof raw.transactionHash !== 'string' || !hashPattern.test(raw.transactionHash) ||
        raw.transactionHash.toLowerCase() !== receipt.txHash.toLowerCase() ||
        typeof raw.blockNumber !== 'string' || !quantityPattern.test(raw.blockNumber) ||
        BigInt(raw.blockNumber) !== BigInt(receipt.blockNumber) ||
        typeof raw.blockHash !== 'string' || !hashPattern.test(raw.blockHash) ||
        raw.blockHash.toLowerCase() !== receipt.blockHash.toLowerCase() ||
        typeof raw.logIndex !== 'string' || !quantityPattern.test(raw.logIndex) ||
        typeof raw.address !== 'string' || !/^0x[a-fA-F0-9]{40}$/.test(raw.address) ||
        !Array.isArray(raw.topics) || raw.topics.length > 4 ||
        !Array.from(raw.topics).every((topic: unknown) => typeof topic === 'string' && hashPattern.test(topic)) ||
        typeof raw.data !== 'string' || !/^0x(?:[a-fA-F0-9]{2})*$/.test(raw.data) || raw.removed !== false) invalid();
    const logIndex = BigInt(raw.logIndex).toString();
    if (indices.has(logIndex)) invalid();
    indices.add(logIndex);
    return { txHash: raw.transactionHash, blockNumber: BigInt(raw.blockNumber).toString(),
      blockHash: raw.blockHash, logIndex, address: raw.address,
      topics: [...raw.topics] as string[], data: raw.data, removed: false as const };
  });
  return { chainId, txHash: receipt.txHash, blockNumber: BigInt(receipt.blockNumber).toString(),
    blockHash: receipt.blockHash, complete: true, entries };
}
