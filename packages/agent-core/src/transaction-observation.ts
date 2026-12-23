import { AgentError } from './errors.js';
import type { TransactionReceiptQuery } from './workflow-reconcile.js';

/** RPC transaction envelope only; not an account's internal execution or authorization. */
export interface TransactionEnvelopeObservation {
  txHash: string;
  from: string;
  to: string | null;
  value: string;
  input: string;
  /** Decimal RPC transaction type; null means the node did not report it. */
  type: string | null;
  blockNumber: string | null;
  blockHash: string | null;
}

export interface TransactionObservation extends TransactionReceiptQuery {
  transaction: TransactionEnvelopeObservation | null;
}

const hashPattern = /^0x[a-fA-F0-9]{64}$/;
const addressPattern = /^0x[a-fA-F0-9]{40}$/;
const integerPattern = /^(0|[1-9][0-9]*)$/;

/** @internal Validate and whitelist custom-provider output as well as default RPC output. */
export function checkedTransactionObservation(query: TransactionReceiptQuery, value: TransactionObservation): TransactionObservation {
  const transaction = value?.transaction;
  if (!Number.isSafeInteger(query.chainId) || query.chainId <= 0 || !hashPattern.test(query.txHash) ||
      value?.chainId !== query.chainId || typeof value?.txHash !== 'string' ||
      value.txHash.toLowerCase() !== query.txHash.toLowerCase() || transaction === undefined ||
      (transaction !== null && (typeof transaction !== 'object' || Array.isArray(transaction) ||
        typeof transaction.txHash !== 'string' || !hashPattern.test(transaction.txHash) ||
        transaction.txHash.toLowerCase() !== query.txHash.toLowerCase() ||
        typeof transaction.from !== 'string' || !addressPattern.test(transaction.from) ||
        (transaction.to !== null && (typeof transaction.to !== 'string' || !addressPattern.test(transaction.to))) ||
        typeof transaction.value !== 'string' || !integerPattern.test(transaction.value) ||
        typeof transaction.input !== 'string' || !/^0x(?:[a-fA-F0-9]{2})*$/.test(transaction.input) ||
        (transaction.type !== null && (typeof transaction.type !== 'string' || !integerPattern.test(transaction.type))) ||
        (transaction.blockNumber === null ? transaction.blockHash !== null :
          typeof transaction.blockNumber !== 'string' || !integerPattern.test(transaction.blockNumber) ||
          typeof transaction.blockHash !== 'string' || !hashPattern.test(transaction.blockHash))))) {
    throw new AgentError('WORKFLOW_TRANSACTION_INVALID',
      'Transaction observation does not match the original transaction or has invalid fields. No execution state was changed.');
  }
  return { chainId: query.chainId, txHash: query.txHash, transaction: transaction === null ? null : {
    txHash: transaction.txHash, from: transaction.from, to: transaction.to,
    value: transaction.value, input: transaction.input, type: transaction.type,
    blockNumber: transaction.blockNumber, blockHash: transaction.blockHash
  } };
}
