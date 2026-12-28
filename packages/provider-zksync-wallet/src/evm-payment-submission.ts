import { isDeepStrictEqual } from 'node:util';
import { AgentError, requireWorkflowExecutionStore, requireSignedHashWorkflowExecutionStore,
  type LocalWorkflowPaymentAction, type WorkflowExecutionRequest, type WorkflowExecutionStore, type WorkflowSignedHashSubmissionContext } from '@zk-agent/agent-core';
import { Transaction, type Signer } from 'ethers';

import { buildUnsignedEvmPayment, type UnsignedEvmPaymentInput } from './evm-payment-candidate.js';
import { inspectPendingEvmPayment, inspectPendingAssetCode } from './evm-payment-preflight.js';

/** Explicit standard-shaped dependencies, not a configured RPC or a wallet loader. */
export interface EvmPaymentTransport {
  getNetwork(): Promise<{ chainId: bigint }>;
  getCode(address: string, blockTag: 'pending'): Promise<string>;
  getTransactionCount(address: string, blockTag: 'pending'): Promise<number>;
  getBalance(address: string, blockTag: 'pending'): Promise<bigint>;
  broadcastTransaction(signedTransaction: string): Promise<{ hash: string }>;
}

export interface ProtectedEvmPaymentInput {
  request: WorkflowExecutionRequest;
  action: LocalWorkflowPaymentAction;
  payment: UnsignedEvmPaymentInput;
  broadcast: true;
  /** Explicit v3 opt-in, never upgrades an existing v1/v2 request. */
  signedHashBeforeBroadcast?: true;
  /** Host policy pin only; pending runtime code is not token semantics or inclusion-time code. */
  assetCodePin?: { address: string; runtimeCodeHash: string };
}

function invalid(): never {
  throw new AgentError('EVM_PAYMENT_SUBMISSION_INPUT_INVALID',
    'Explicit matching EOA payment, original action, broadcast intent and injected signer/transport are required. No signing or broadcast was performed.');
}

/** Internal, unregistered adapter. Uses the shared durable submission boundary.
 * Explicit v3 opt-in flushes the validated signed hash before the final chain check.
 * No environment, wallet/key loading, RPC construction, population, polling or retry.
 * The caller must enforce operator authority; approval fingerprints are not policy.
 */
export async function submitProtectedEvmPayment(original: ProtectedEvmPaymentInput, dependencies: {
  executionStore: WorkflowExecutionStore;
  signer: Pick<Signer, 'getAddress' | 'signTransaction'>;
  transport: EvmPaymentTransport;
  /** Trusted host gate, run under the durable barrier before signer/transport callbacks. */
  authorize?: () => Promise<void>;
  /** Optional trusted non-interactive lease check, immediately before sign/send. */
  revalidate?: () => Promise<void>;
}) {
  let input: ProtectedEvmPaymentInput;
  try { input = structuredClone(original); } catch { return invalid(); }
  if (!input || input.broadcast !== true ||
      (input.signedHashBeforeBroadcast !== undefined && input.signedHashBeforeBroadcast !== true)) invalid();
  const { request, action, payment, assetCodePin } = input;
  if (assetCodePin !== undefined && (!assetCodePin || payment?.goal?.intent !== 'send-token' ||
      typeof assetCodePin.address !== 'string' || typeof payment.goal.tokenAddress !== 'string' || assetCodePin.address.toLowerCase() !== payment.goal.tokenAddress.toLowerCase() ||
      typeof assetCodePin.runtimeCodeHash !== 'string' || !/^0x[a-fA-F0-9]{64}$/.test(assetCodePin.runtimeCodeHash))) invalid();
  const candidate = buildUnsignedEvmPayment(payment);
  const execution = action?.execution;
  if (!request || !action || action.unsignedEvaluation !== undefined ||
      !/^approval-v1:[a-f0-9]{64}$/.test(action.approvalReference) ||
      action.phase !== 'goal' || !execution || execution.accountKind !== 'eoa' || execution.profile !== null ||
      execution.encoding !== payment.capability.encoding ||
      typeof execution.executionAddress !== 'string' ||
      execution.executionAddress.toLowerCase() !== candidate.declaredSender.toLowerCase() ||
      request.chainId !== payment.capability.chainId || action.chainId !== request.chainId ||
      typeof request.walletAddress !== 'string' || typeof action.walletAddress !== 'string' ||
      request.walletAddress.toLowerCase() !== candidate.declaredSender.toLowerCase() ||
      action.walletAddress.toLowerCase() !== candidate.declaredSender.toLowerCase() ||
      !isDeepStrictEqual(payment.goal, action.goal)) invalid();
  const store = requireWorkflowExecutionStore(dependencies?.executionStore, true);
  const signedStore = input.signedHashBeforeBroadcast === true
    ? requireSignedHashWorkflowExecutionStore(store) : undefined;
  const { signer, transport } = dependencies;
  if (!signer || !transport || typeof signer.getAddress !== 'function' || typeof signer.signTransaction !== 'function' ||
      typeof transport.getNetwork !== 'function' || typeof transport.getCode !== 'function' ||
      typeof transport.getTransactionCount !== 'function' || typeof transport.getBalance !== 'function' ||
      typeof transport.broadcastTransaction !== 'function') invalid();
  // Capture methods too: delayed storage/RPC must not switch dependencies mid-flight.
  if ((dependencies.authorize !== undefined && typeof dependencies.authorize !== 'function') ||
      (dependencies.revalidate !== undefined && typeof dependencies.revalidate !== 'function')) invalid();
  const authorize = dependencies.authorize?.bind(dependencies);
  const revalidate = dependencies.revalidate?.bind(dependencies);
  const execute = store.execute.bind(store);
  const executeWithSignedHash = signedStore?.executeWithSignedHash.bind(signedStore);
  const getAddress = signer.getAddress.bind(signer);
  const signTransaction = signer.signTransaction.bind(signer);
  const getNetwork = transport.getNetwork.bind(transport);
  const getCode = transport.getCode.bind(transport);
  const getTransactionCount = transport.getTransactionCount.bind(transport);
  const getBalance = transport.getBalance.bind(transport);
  const broadcastTransaction = transport.broadcastTransaction.bind(transport);

  const submit = async (context?: WorkflowSignedHashSubmissionContext) => {
    // The local store has durably entered submitting before ANY external callback.
    // Its existing unknown barrier also applies to failed preflight/signing.
    try {
      await authorize?.();
      const checkChain = async () => {
        if ((await getNetwork())?.chainId !== BigInt(request.chainId)) throw new Error('Chain mismatch');
      };
      const sender = candidate.declaredSender;
      const readTransport = { getNetwork, getCode, getTransactionCount, getBalance };
      await inspectPendingEvmPayment(candidate, readTransport);
      const signerAddress = await getAddress();
      if (typeof signerAddress !== 'string' || signerAddress.toLowerCase() !== sender.toLowerCase()) {
        throw new Error('Signer mismatch');
      }
      if (assetCodePin) await inspectPendingAssetCode(assetCodePin, readTransport);
      await revalidate?.();
      const raw = await signTransaction({ ...candidate.transaction, from: sender });
      if (typeof raw !== 'string') throw new Error('Invalid signer result');
      const signed = Transaction.from(raw);
      if (!signed.isSigned() || signed.unsignedSerialized !== candidate.unsignedSerialized ||
          signed.from?.toLowerCase() !== sender.toLowerCase()) throw new Error('Signed payment mismatch');
      const hash = signed.hash;
      if (typeof hash !== 'string') throw new Error('Missing signed hash');
      const serialized = signed.serialized;
      if (executeWithSignedHash) {
        if (!context) throw new Error('Missing signed-hash context');
        await context.persistSignedTransactionHash(hash);
      }
      await checkChain();
      await revalidate?.();
      const response = await broadcastTransaction(serialized);
      if (typeof response?.hash !== 'string' || response.hash.toLowerCase() !== hash) {
        throw new Error('Broadcast hash mismatch');
      }
      return { txHash: hash, chainId: request.chainId, from: sender,
        to: candidate.transaction.to, data: candidate.transaction.data, value: candidate.transaction.value.toString(),
        scope: 'unregistered-injected-adapter' as const, mode: 'broadcast' as const,
        authorizationVerified: false as const, assetIdentityVerified: false as const,
        paymentVerified: false as const, finality: 'not-assessed' as const, resubmissionAllowed: false as const };
    } catch {
      // Neither signer errors, signed bytes nor RPC error data may escape this boundary.
      throw new AgentError('EVM_PAYMENT_SUBMISSION_FAILED',
        'Injected EVM submission did not complete consistently. Preserve the original journal; do not retry or create another identity.');
    }
  };
  return executeWithSignedHash ? executeWithSignedHash(request, action, submit)
    : execute(request, action, () => submit());
}
