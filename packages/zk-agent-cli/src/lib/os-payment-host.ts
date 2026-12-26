import { createHash } from 'node:crypto';
import { parseUnits } from 'ethers';

import { AgentError, defineWorkflowPaymentPolicy, planWorkflowRecovery,
  type WorkflowExecutionStore, type WorkflowPaymentPolicy } from '@zk-agent/agent-core';
import { createEvmPaymentWorkflow, createEvmPaymentTransport, createEvmPaymentRecoveryReader,
  type EvmPaymentWorkflowStartInput, type EvmPaymentWorkflowRunInput, type EvmPaymentWorkflowCheckInput,
  type EvmPaymentWorkflowPreview, type EvmPaymentTransport } from '@zk-agent/provider-zksync-wallet';

import { readOsOperatorFile } from './os-payment-files.js';
import { unlockOsPaymentSigner, type UnlockedOsPaymentSigner } from './os-payment-keystore.js';
import { createOperatorTerminal, type OperatorTerminal } from './operator-terminal.js';

export interface OsPaymentOperatorConfig {
  schemaVersion: 1;
  rpcUrl: string;
  signerName: string;
  paymentPolicy: WorkflowPaymentPolicy;
}
function invalidConfig(): never {
  throw new AgentError('OS_PAYMENT_CONFIG_INVALID',
    'Select an explicit non-secret JSON config with schemaVersion:1, public HTTPS rpcUrl, signerName and exact native/ERC20 testnet paymentPolicy. ERC20 requires address, decimals and runtimeCodeHash pins; unknown fields, credentials and symbol-based asset discovery are not supported.');
}
export function defineOsPaymentConfig(original: unknown): OsPaymentOperatorConfig {
  try {
    const snapshot = structuredClone(original);
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) invalidConfig();
    const input = snapshot as Record<string, unknown>;
    if (Object.keys(input).some(key => !['schemaVersion', 'rpcUrl', 'signerName', 'paymentPolicy'].includes(key)) ||
        input.schemaVersion !== 1 || typeof input.rpcUrl !== 'string' || typeof input.signerName !== 'string' ||
        !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(input.signerName)) invalidConfig();
    const url = new URL(input.rpcUrl);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) invalidConfig();
    const paymentPolicy = defineWorkflowPaymentPolicy(input.paymentPolicy as WorkflowPaymentPolicy);
    return Object.freeze({ schemaVersion: 1, rpcUrl: url.href, signerName: input.signerName, paymentPolicy });
  } catch { return invalidConfig(); }
}
export function loadOsPaymentConfig(file: string): OsPaymentOperatorConfig {
  const json = readOsOperatorFile(file);
  try { return defineOsPaymentConfig(JSON.parse(json)); }
  catch { return invalidConfig(); }
}
function binding(review: EvmPaymentWorkflowPreview): string {
  return createHash('sha256').update(JSON.stringify(review)).digest('hex');
}
function reviewText(review: EvmPaymentWorkflowPreview, config: OsPaymentOperatorConfig): string {
  const goal = review.request.goal;
  const decimals = goal.intent === 'send-token' ? goal.decimals : 18;
  return [
    'OS TESTNET payment — one local signature and at most one broadcast; NOT merchant settlement or L1 finality.',
    JSON.stringify({ requestId: review.request.requestId, rpcUrl: config.rpcUrl, signerName: config.signerName,
      chainId: review.request.chainId, sender: review.request.walletAddress, recipient: goal.to,
      asset: config.paymentPolicy.asset.kind === 'native' ? 'native ETH' : config.paymentPolicy.asset,
      amount: goal.amount, amountBaseUnits: parseUnits(goal.amount, decimals).toString(),
      valueWei: review.transaction.value,
      maxGasFeeWei: (BigInt(review.transaction.gasLimit) * BigInt(review.transaction.maxFeePerGas)).toString(),
      policyMaxGasFeeWei: config.paymentPolicy.maxGasFeeWei, transaction: review.transaction,
      unsignedTransactionHash: review.unsignedTransactionHash, paymentPolicy: review.paymentPolicy }, null, 2),
    ...(goal.intent === 'send-token' ? [
      'ERC20: transaction.to is the token contract, NOT the recipient. Symbol is not asset identity.',
      'Runtime code pin does not verify proxy/storage behavior, token balance or transfer semantics; no execution simulation was performed.'
    ] : []),
    'An EOA key is not chain-restricted. Same-user/root malware is outside this local-host boundary.',
    'On an unknown outcome preserve this request ID and journal; NEVER make a replacement payment.'
  ].join('\n');
}

/** Trusted CLI host dependencies only. Not forwarded to SDK/tool/MCP agent inputs. */
export interface OsPaymentOperatorDependencies {
  executionStore: WorkflowExecutionStore;
  terminal?: OperatorTerminal;
  createTransport?: (config: OsPaymentOperatorConfig) => EvmPaymentTransport;
  unlockSigner?: (name: string, terminal: OperatorTerminal) => Promise<UnlockedOsPaymentSigner>;
}

export async function executeConfiguredOsPayment(
  method: 'start' | 'check' | 'run', input: unknown, originalConfig: OsPaymentOperatorConfig,
  dependencies: OsPaymentOperatorDependencies
) {
  const config = defineOsPaymentConfig(originalConfig), executionStore = dependencies.executionStore;
  const service = createEvmPaymentWorkflow({ executionStore, paymentPolicy: config.paymentPolicy });
  if (method === 'start') return service.start(input as EvmPaymentWorkflowStartInput);
  const makeTransport = () => dependencies.createTransport?.(config) ??
    createEvmPaymentTransport({ rpcUrl: config.rpcUrl, fetch: globalThis.fetch });
  if (method === 'check') return createEvmPaymentWorkflow({ executionStore, paymentPolicy: config.paymentPolicy,
    readTransport: makeTransport() }).check(input as EvmPaymentWorkflowCheckInput);
  // Validate the full untrusted object before overriding the broadcast flag for preview.
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      ('broadcast' in input && typeof input.broadcast !== 'boolean')) {
    throw new AgentError('EVM_PAYMENT_WORKFLOW_INPUT_INVALID', 'Expected a strict payment object and optional boolean broadcast flag.');
  }
  const run = structuredClone(input) as EvmPaymentWorkflowRunInput;
  if (!run.broadcast) return service.run(run);
  const preview = await service.run({ ...run, broadcast: false });
  if (preview.mode !== 'preview') throw new AgentError('OS_PAYMENT_PREVIEW_REQUIRED', 'An unsigned preview is required before operator approval.');
  const terminal = dependencies.terminal ?? createOperatorTerminal();
  terminal.assertInteractive();
  const transport = makeTransport();
  const { broadcast: _broadcast, ...checkInput } = run;
  await createEvmPaymentWorkflow({ executionStore, paymentPolicy: config.paymentPolicy,
    readTransport: transport }).check(checkInput);
  const approvedBinding = binding(preview);
  if (await terminal.approve(reviewText(preview, config), `approve ${preview.unsignedTransactionHash.slice(-8)}`) !== true) {
    throw new AgentError('OS_PAYMENT_APPROVAL_DECLINED', 'Payment approval declined. No signing or submission attempt was made.');
  }
  // Unlock and address check are deliberately OUTSIDE the non-retryable barrier.
  const handle = await (dependencies.unlockSigner ?? unlockOsPaymentSigner)(config.signerName, terminal);
  try {
    if ((await handle.signer.getAddress()).toLowerCase() !== config.paymentPolicy.sender) {
      throw new AgentError('OS_PAYMENT_SIGNER_MISMATCH', 'The unlocked signer does not match the approved sender. No submission attempt was made.');
    }
    return await createEvmPaymentWorkflow({ executionStore, paymentPolicy: config.paymentPolicy,
      submission: { signer: handle.signer, transport,
        async authorize(review) { return binding(review) === approvedBinding; } }
    }).run(run);
  } finally { handle.dispose(); }
}

export async function recoverConfiguredOsPayment(
  input: Parameters<typeof planWorkflowRecovery>[0], originalConfig: OsPaymentOperatorConfig,
  executionStore: WorkflowExecutionStore,
  createReader: (config: OsPaymentOperatorConfig) => ReturnType<typeof createEvmPaymentRecoveryReader> = (config) => createEvmPaymentRecoveryReader({ rpcUrl: config.rpcUrl, fetch: globalThis.fetch })
) {
  const config = defineOsPaymentConfig(originalConfig);
  if (input.requestId !== config.paymentPolicy.requestId) {
    throw new AgentError('WORKFLOW_PAYMENT_POLICY_MISMATCH', 'Recovery must use the original request ID pinned by the selected operator config.');
  }
  return planWorkflowRecovery(input, { executionStore, paymentPolicy: config.paymentPolicy,
    ...(input.queryReceipt ? createReader(config) : {}) });
}
