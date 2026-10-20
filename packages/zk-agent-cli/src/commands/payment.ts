import { randomBytes } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { Command } from 'commander';

import {
  AgentError,
  loadWalletSession,
  storageDir,
} from '@zk-agent/agent-core';
import {
  buildStoredPaymentRequestsDashboard,
  buildStoredPaymentRequestsFeed,
  buildStoredPaymentRequestsQueue,
  buildStoredPaymentRequestsReport,
  buildStoredPaymentRequestsWorkspace,
  getStoredPaymentRequestApproval,
  createStoredPaymentRequest,
  describeStoredPaymentRequest,
  reconcileStoredPaymentRequest,
  refreshStoredPaymentRequestQuote,
  shareStoredPaymentRequest,
  syncStoredPaymentRequestApproval,
  submitStoredPaymentRequest,
  type CreateStoredPaymentRequestInput,
  type PaymentRequestApprovalView,
  getStoredPaymentRequestExecution,
  getStoredPaymentRequestHandoff,
  getStoredPaymentRequestIntent,
  getStoredPaymentRequestNext,
  getStoredPaymentRequestParties,
  getStoredPaymentRequest,
  inspectStoredPaymentRequest,
  listStoredPaymentRequestHistory,
  listStoredPaymentRequests,
  quoteStoredPaymentRequest,
  removeStoredPaymentRequest,
  settleStoredPaymentRequest,
  updateStoredPaymentRequestStatus,
  type PaymentHistoryEvent,
  type PaymentHistoryEventType,
  type PaymentExecutionPlan,
  type PaymentRequestsReportView,
  type PaymentRequestsDashboardView,
  type PaymentRequestsFeedView,
  type PaymentRequestHandoffView,
  type PaymentRequestIntentView,
  type PaymentRequestPartiesView,
  type PaymentRequestExecutionView,
  type PaymentRequestDescriptor,
  type PaymentRequestShareView,
  type PaymentRequestNextView,
  type PaymentRequestQuote,
  type PaymentRequestRecord,
  type PaymentRequestsQueueView,
  type PaymentRequestSettlementView,
  type PaymentRequestStatus,
  type PaymentRequestsWorkspaceView
} from '@zk-agent/agent-pay';
import type { PaymasterMode } from '@zk-agent/agent-session-protocol';

import { printResult } from '../lib/io.js';
import {
  buildApprovalRecommendedCommand,
  buildFeedRecommendedCommand,
  buildHandoffRecommendedCommand,
  buildPaymentApprovalRecommendedCommand,
  buildPaymentDashboardRecommendedCommand,
  buildPaymentFeedRecommendedCommand,
  buildPaymentInspectRecommendedCommand,
  buildPaymentNextRecommendedCommand,
  buildPaymentDescribeRecommendedCommand,
  buildPaymentExecutionRecommendedCommand,
  buildPaymentHandoffRecommendedCommand,
  buildPaymentHistoryRecommendedCommand,
  buildPaymentIntentRecommendedCommand,
  buildPaymentPartiesRecommendedCommand,
  buildPaymentPublishRecommendedCommand,
  buildPaymentServeRecommendedCommand,
  buildPaymentListRecommendedCommand,
  buildPaymentQueueRecommendedCommand,
  buildPaymentQuoteRecommendedCommand,
  buildPaymentReportRecommendedCommand,
  buildPaymentWorkspaceRecommendedCommand,
  buildPaymentVerifyPreviewRecommendedCommand,
  buildPaymentReconcileRecommendedCommand,
  buildPaymentRefreshQuoteRecommendedCommand,
  buildPaymentRemoveRecommendedCommand,
  buildPaymentShareRecommendedCommand,
  buildPaymentSubmitRecommendedCommand,
  buildPaymentSyncApprovalRecommendedCommand,
  buildPaymentSettlementRecommendedCommand,
  buildPaymentSetStatusRecommendedCommand,
  buildPaymentShowRecommendedCommand,
  buildSubmitRecommendedCommand,
  buildWorkspaceRecommendedCommand,
  buildWalletListRecommendedCommand,
  buildWalletReapproveRecommendedCommand,
  buildWalletSignerAttachRecommendedCommand,
  buildSendTokenRecommendedCommand,
  buildWorkflowPayRecommendedCommand
} from '../lib/recommended-commands.js';
import { startStaticServer } from '../lib/static-server.js';
import { resolveRequiredTokenInput } from '../lib/token-input.js';
import {
  runSmokePaymentHostedPreview,
  type SmokePaymentHostedPreviewExecutionSummary,
  type SmokePaymentHostedPreviewPayload,
  type SmokePaymentHostedPreviewPlanPayload
} from '../smoke-payment-hosted-preview.js';

interface PaymentCreateOptions {
  wallet: string;
  to: string;
  amount: string;
  token?: string;
  symbol?: string;
  decimals?: string;
  payeeName?: string;
  payerName?: string;
  description?: string;
  memo?: string;
  metadata: string[];
  paymasterMode?: string;
  status?: string;
  requestId?: string;
}

interface PaymentSubmitOptions extends PaymentCreateOptions {}

interface PaymentListOptions {
  wallet?: string;
  status?: string;
}

interface PaymentQueueOptions {
  wallet?: string;
  status?: string;
  limit?: string;
}

interface PaymentReportOptions {
  wallet?: string;
  status?: string;
  limit?: string;
}

interface PaymentDashboardOptions {
  wallet?: string;
  status?: string;
  queueLimit?: string;
  walletLimit?: string;
  activityLimit?: string;
}

interface PaymentFeedOptions {
  wallet?: string;
  status?: string;
  limit?: string;
}

interface PaymentWorkspaceOptions {
  wallet?: string;
  status?: string;
  queueLimit?: string;
  walletLimit?: string;
  activityLimit?: string;
  feedLimit?: string;
}

interface PaymentPublishOptions extends PaymentWorkspaceOptions {
  dir?: string;
  publicBaseUrl?: string;
}

interface PaymentServeOptions extends PaymentWorkspaceOptions {
  dir?: string;
  host?: string;
  port?: string;
  publicOrigin?: string;
}

interface PaymentVerifyPreviewOptions {
  url: string;
  requestId?: string;
  repeat?: string;
  saveReport?: boolean;
  reportFile?: string;
  allowLocalUrl?: boolean;
  plan?: boolean;
}

type PaymentServePublicOriginSource = 'configured' | 'bind-origin-default';

interface PaymentPublishLoadedData {
  outputDir: string;
  workspace: PaymentRequestsWorkspaceView;
  requests: PaymentRequestRecord[];
  handoffResults: Array<{
    paymentRequest: PaymentRequestRecord;
    executionPlan: PaymentExecutionPlan;
    handoff: PaymentRequestHandoffView;
  }>;
}

interface PaymentPublishBundleHandoffPayload {
  requestId: string;
  status: PaymentRequestStatus;
  relativePath: string;
  payload: unknown;
}

interface PaymentPublishBundle {
  outputDir: string;
  publicBaseUrl: string | null;
  workspacePayload: unknown;
  feedPayload: unknown;
  handoffPayloads: PaymentPublishBundleHandoffPayload[];
  manifest: PaymentPublishManifest;
}

interface PaymentApprovalOptions {
  requestId: string;
}

interface PaymentSyncApprovalOptions {
  requestId: string;
}

interface PaymentShowOptions {
  requestId: string;
}

interface PaymentInspectOptions {
  requestId: string;
}

interface PaymentNextOptions {
  requestId: string;
}

interface PaymentDescribeOptions {
  requestId: string;
}

interface PaymentHandoffOptions {
  requestId: string;
}

interface PaymentPartiesOptions {
  requestId: string;
}

interface PaymentShareOptions {
  requestId: string;
}

interface PaymentIntentOptions {
  requestId: string;
}

interface PaymentExecutionOptions {
  requestId: string;
}

interface PaymentQuoteOptions {
  requestId: string;
}

interface PaymentRefreshQuoteOptions {
  requestId: string;
  note?: string;
}

interface PaymentSettlementOptions {
  requestId: string;
}

interface PaymentReconcileOptions {
  requestId: string;
  status: string;
  txHash?: string;
  note?: string;
}

interface PaymentHistoryOptions {
  requestId: string;
  type?: string;
  status?: string;
}

interface PaymentSetStatusOptions {
  requestId: string;
  status: string;
  txHash?: string;
  note?: string;
}

interface PaymentRemoveOptions {
  requestId: string;
}

function parseMetadataEntries(entries: string[]): Record<string, string> {
  const metadata: Record<string, string> = {};

  for (const entry of entries) {
    const separatorIndex = entry.indexOf('=');
    if (separatorIndex <= 0 || separatorIndex === entry.length - 1) {
      throw new AgentError(
        'PAYMENT_METADATA_INVALID',
        `Invalid metadata entry: ${entry}. Use key=value.`
      );
    }

    const key = entry.slice(0, separatorIndex).trim();
    const value = entry.slice(separatorIndex + 1).trim();
    if (!key || !value) {
      throw new AgentError(
        'PAYMENT_METADATA_INVALID',
        `Invalid metadata entry: ${entry}. Use key=value.`
      );
    }

    metadata[key] = value;
  }

  return metadata;
}

function resolvePaymentStatus(value: string | undefined): PaymentRequestStatus {
  const normalized = value?.trim().toLowerCase();
  if (!normalized) return 'ready';
  if (
    normalized === 'draft' ||
    normalized === 'approval_pending' ||
    normalized === 'ready' ||
    normalized === 'paid' ||
    normalized === 'failed' ||
    normalized === 'expired' ||
    normalized === 'cancelled'
  ) {
    return normalized;
  }

  throw new AgentError(
    'PAYMENT_STATUS_INVALID',
    `Unsupported payment status: ${value}. Use draft, approval_pending, ready, paid, failed, expired, or cancelled.`
  );
}

function resolvePaymasterMode(value: string | undefined): PaymasterMode | undefined {
  const normalized = value?.trim().toLowerCase();
  if (!normalized) return undefined;
  if (
    normalized === 'none' ||
    normalized === 'sponsored' ||
    normalized === 'approval-based'
  ) {
    return normalized;
  }

  throw new AgentError(
    'PAYMENT_PAYMASTER_MODE_INVALID',
    `Unsupported paymaster mode: ${value}. Use none, sponsored, or approval-based.`
  );
}

function resolvePaymentHistoryType(
  value: string | undefined
): PaymentHistoryEventType | undefined {
  const normalized = value?.trim().toLowerCase();
  if (!normalized) return undefined;
  if (
    normalized === 'created' ||
    normalized === 'status-updated' ||
    normalized === 'approval-pending' ||
    normalized === 'approval-satisfied' ||
    normalized === 'quote-refreshed' ||
    normalized === 'broadcasted' ||
    normalized === 'confirmed' ||
    normalized === 'failed' ||
    normalized === 'expired' ||
    normalized === 'reconciled'
  ) {
    return normalized;
  }

  throw new AgentError(
    'PAYMENT_HISTORY_TYPE_INVALID',
    `Unsupported payment history type: ${value}. Use created, status-updated, approval-pending, approval-satisfied, quote-refreshed, broadcasted, confirmed, failed, expired, or reconciled.`
  );
}

function buildPaymentRequestId(value: string | undefined): string {
  const trimmed = value?.trim();
  if (trimmed) return trimmed;
  return `payreq-${randomBytes(4).toString('hex')}`;
}

function resolvePositiveInteger(
  value: string | undefined,
  optionLabel: string
): number | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;

  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new AgentError(
      'PAYMENT_LIMIT_INVALID',
      `Invalid ${optionLabel}: ${value}. Use a positive integer.`
    );
  }

  return parsed;
}

function formatPaymentAsset(source: {
  asset: PaymentRequestRecord['asset'];
}): string {
  const symbol =
    source.asset.kind === 'native'
      ? source.asset.symbol || 'native'
      : source.asset.symbol || source.asset.tokenAddress || 'erc20';
  return `${source.asset.amount} ${symbol}`;
}

function buildPaymentExecuteCommand(plan: PaymentExecutionPlan): string {
  if (plan.asset.kind === 'native') {
    return buildWorkflowPayRecommendedCommand(
      plan.walletName,
      plan.paymasterMode
    )
      .replace('--to <address>', `--to ${plan.payeeAddress}`)
      .replace('--amount <amount>', `--amount ${plan.asset.amount}`);
  }

  return buildSendTokenRecommendedCommand({
    walletName: plan.walletName,
    to: plan.payeeAddress,
    amount: plan.asset.amount,
    tokenAddress: plan.asset.tokenAddress,
    symbol: plan.asset.symbol,
    decimals: plan.asset.decimals,
    paymasterMode: plan.paymasterMode
  });
}

function buildPaymentRecommendedCommands(
  record: PaymentRequestRecord,
  executionPlan: PaymentExecutionPlan,
  options: {
    topLevel?: boolean;
  } = {}
) {
  const walletName = executionPlan.walletName;
  const topLevel = options.topLevel ?? false;
  const markPaidCommand = buildPaymentSetStatusRecommendedCommand(
    record.requestId,
    'paid',
    record.settlement.txHash || '<tx-hash>'
  );

  return {
    submit: topLevel
      ? buildSubmitRecommendedCommand(walletName)
      : buildPaymentSubmitRecommendedCommand(walletName),
    workspace: topLevel
      ? buildWorkspaceRecommendedCommand()
      : buildPaymentWorkspaceRecommendedCommand(),
    dashboard: buildPaymentDashboardRecommendedCommand(),
    feed: topLevel ? buildFeedRecommendedCommand() : buildPaymentFeedRecommendedCommand(),
    queue: buildPaymentQueueRecommendedCommand(),
    report: buildPaymentReportRecommendedCommand(),
    approval: topLevel
      ? buildApprovalRecommendedCommand(record.requestId)
      : buildPaymentApprovalRecommendedCommand(record.requestId),
    ...(topLevel
      ? {
          paymentSubmit: buildPaymentSubmitRecommendedCommand(walletName),
          paymentWorkspace: buildPaymentWorkspaceRecommendedCommand(),
          paymentFeed: buildPaymentFeedRecommendedCommand(),
          paymentApproval: buildPaymentApprovalRecommendedCommand(record.requestId)
        }
      : {}),
    syncApproval: buildPaymentSyncApprovalRecommendedCommand(record.requestId),
    list: buildPaymentListRecommendedCommand(),
    show: buildPaymentShowRecommendedCommand(record.requestId),
    inspect: buildPaymentInspectRecommendedCommand(record.requestId),
    next: buildPaymentNextRecommendedCommand(record.requestId),
    handoff: topLevel
      ? buildHandoffRecommendedCommand(record.requestId)
      : buildPaymentHandoffRecommendedCommand(record.requestId),
    ...(topLevel
      ? {
          paymentHandoff: buildPaymentHandoffRecommendedCommand(record.requestId)
        }
      : {}),
    intent: buildPaymentIntentRecommendedCommand(record.requestId),
    parties: buildPaymentPartiesRecommendedCommand(record.requestId),
    describe: buildPaymentDescribeRecommendedCommand(record.requestId),
    share: buildPaymentShareRecommendedCommand(record.requestId),
    execution: buildPaymentExecutionRecommendedCommand(record.requestId),
    quote: buildPaymentQuoteRecommendedCommand(record.requestId),
    refreshQuote: buildPaymentRefreshQuoteRecommendedCommand(record.requestId),
    settlement: buildPaymentSettlementRecommendedCommand(record.requestId),
    history: buildPaymentHistoryRecommendedCommand(record.requestId),
    reconcile: buildPaymentReconcileRecommendedCommand(record.requestId),
    execute: buildPaymentExecuteCommand(executionPlan),
    ...(record.settlement.status === 'draft'
      ? {
          markApprovalPending: buildPaymentSetStatusRecommendedCommand(
            record.requestId,
            'approval_pending'
          ),
          markReady: buildPaymentSetStatusRecommendedCommand(record.requestId, 'ready'),
          markExpired: buildPaymentSetStatusRecommendedCommand(record.requestId, 'expired'),
          cancel: buildPaymentSetStatusRecommendedCommand(record.requestId, 'cancelled')
        }
      : {}),
    ...(record.settlement.status === 'approval_pending'
      ? {
          markDraft: buildPaymentSetStatusRecommendedCommand(record.requestId, 'draft'),
          markReady: buildPaymentSetStatusRecommendedCommand(record.requestId, 'ready'),
          markFailed: buildPaymentSetStatusRecommendedCommand(record.requestId, 'failed'),
          markExpired: buildPaymentSetStatusRecommendedCommand(record.requestId, 'expired'),
          cancel: buildPaymentSetStatusRecommendedCommand(record.requestId, 'cancelled')
        }
      : {}),
    ...(record.settlement.status === 'ready'
      ? {
          markApprovalPending: buildPaymentSetStatusRecommendedCommand(
            record.requestId,
            'approval_pending'
          ),
          markDraft: buildPaymentSetStatusRecommendedCommand(record.requestId, 'draft'),
          markPaid: markPaidCommand,
          markFailed: buildPaymentSetStatusRecommendedCommand(record.requestId, 'failed'),
          markExpired: buildPaymentSetStatusRecommendedCommand(record.requestId, 'expired'),
          cancel: buildPaymentSetStatusRecommendedCommand(record.requestId, 'cancelled')
        }
      : {}),
    ...(record.settlement.status === 'failed'
      ? {
          markApprovalPending: buildPaymentSetStatusRecommendedCommand(
            record.requestId,
            'approval_pending'
          ),
          markReady: buildPaymentSetStatusRecommendedCommand(record.requestId, 'ready'),
          markDraft: buildPaymentSetStatusRecommendedCommand(record.requestId, 'draft'),
          markExpired: buildPaymentSetStatusRecommendedCommand(record.requestId, 'expired'),
          cancel: buildPaymentSetStatusRecommendedCommand(record.requestId, 'cancelled')
        }
      : {}),
    ...(record.settlement.status === 'expired'
      ? {
          markDraft: buildPaymentSetStatusRecommendedCommand(record.requestId, 'draft'),
          markApprovalPending: buildPaymentSetStatusRecommendedCommand(
            record.requestId,
            'approval_pending'
          ),
          markReady: buildPaymentSetStatusRecommendedCommand(record.requestId, 'ready'),
          cancel: buildPaymentSetStatusRecommendedCommand(record.requestId, 'cancelled')
        }
      : {}),
    remove: buildPaymentRemoveRecommendedCommand(record.requestId)
  };
}

function formatPaymentReportCountLine<
  T extends {
    count: number;
  },
  K extends keyof T
>(input: {
  label: string;
  counts: T[];
  valueKey: K;
}): string {
  return input.counts
    .filter((entry) => Number(entry.count) > 0)
    .map((entry) => `${String(entry[input.valueKey])}=${String(entry.count)}`)
    .join(', ');
}

function buildPaymentNextCommand(
  nextView: PaymentRequestNextView,
  executionPlan: PaymentExecutionPlan
): string | null {
  return buildPaymentRouteCommand(
    {
      requestId: nextView.requestId,
      walletName: nextView.walletName,
      route: nextView.route
    },
    executionPlan
  );
}

function buildPaymentRouteCommand(
  input: {
    requestId: string;
    walletName: string;
    route: PaymentRequestNextView['route'];
  },
  executionPlan: PaymentExecutionPlan
): string | null {
  if (input.route.kind === 'set-status') {
    return buildPaymentSetStatusRecommendedCommand(
      input.requestId,
      input.route.status,
      input.route.txHash
    );
  }

  if (input.route.kind === 'wallet-reapprove') {
    return buildWalletReapproveRecommendedCommand(input.walletName);
  }

  if (input.route.kind === 'wallet-list') {
    return buildWalletListRecommendedCommand();
  }

  if (input.route.kind === 'wallet-attach-signer') {
    return buildWalletSignerAttachRecommendedCommand(input.walletName);
  }

  if (input.route.kind === 'execute') {
    return buildPaymentExecuteCommand(executionPlan);
  }

  return null;
}

function buildPaymentApprovalCommand(
  approval: PaymentRequestApprovalView
): string | null {
  if (approval.route.kind === 'wallet-list') {
    return buildWalletListRecommendedCommand();
  }

  if (approval.route.kind === 'wallet-reapprove') {
    return buildWalletReapproveRecommendedCommand(approval.walletName);
  }

  if (approval.route.kind === 'wallet-attach-signer') {
    return buildWalletSignerAttachRecommendedCommand(approval.walletName);
  }

  if (approval.route.kind === 'payment-set-status') {
    return buildPaymentSetStatusRecommendedCommand(
      approval.requestId,
      approval.route.status
    );
  }

  if (approval.route.kind === 'payment-next') {
    return buildPaymentNextRecommendedCommand(approval.requestId);
  }

  return null;
}

function paymentRequestLines(
  record: PaymentRequestRecord,
  executionPlan: PaymentExecutionPlan
): Array<[string, string]> {
  const lines: Array<[string, string]> = [
    ['request', record.requestId],
    ['status', record.settlement.status],
    ['wallet', record.walletName],
    ['chain', `${record.chain} (${record.chainId})`],
    ['payer', `${record.payer.name || record.payer.walletName} ${record.payer.walletAddress}`],
    ['payee', `${record.payee.name || 'payee'} ${record.payee.address}`],
    ['asset', formatPaymentAsset(record)],
    ['execution surface', record.executionPreference.surface],
    ['paymaster mode', record.executionPreference.paymasterMode],
    ['execute', buildPaymentExecuteCommand(executionPlan)],
    ['show', buildPaymentShowRecommendedCommand(record.requestId)],
    ['inspect', buildPaymentInspectRecommendedCommand(record.requestId)],
    ['intent', buildPaymentIntentRecommendedCommand(record.requestId)],
    ['handoff', buildPaymentHandoffRecommendedCommand(record.requestId)],
    ['parties', buildPaymentPartiesRecommendedCommand(record.requestId)],
    ['describe', buildPaymentDescribeRecommendedCommand(record.requestId)],
    ['execution', buildPaymentExecutionRecommendedCommand(record.requestId)],
    ['quote', buildPaymentQuoteRecommendedCommand(record.requestId)],
    ['settlement', buildPaymentSettlementRecommendedCommand(record.requestId)],
    ['remove', buildPaymentRemoveRecommendedCommand(record.requestId)]
  ];

  if (record.description) lines.splice(7, 0, ['description', record.description]);
  if (record.memo) lines.splice(record.description ? 8 : 7, 0, ['memo', record.memo]);
  if (record.settlement.broadcastedAt) {
    lines.push(['broadcasted at', record.settlement.broadcastedAt]);
  }
  if (record.settlement.approvalPendingAt) {
    lines.push(['approval pending at', record.settlement.approvalPendingAt]);
  }
  if (record.settlement.txHash) lines.push(['txHash', record.settlement.txHash]);
  if (record.settlement.note) lines.push(['note', record.settlement.note]);
  if (record.settlement.paidAt) lines.push(['paid at', record.settlement.paidAt]);
  if (record.settlement.failedAt) lines.push(['failed at', record.settlement.failedAt]);
  if (record.settlement.expiredAt) lines.push(['expired at', record.settlement.expiredAt]);
  if (record.settlement.cancelledAt) lines.push(['cancelled at', record.settlement.cancelledAt]);
  lines.push(['history events', String(record.history.length)]);
  lines.push(['metadata keys', String(Object.keys(record.metadata).length)]);

  return lines;
}

function formatPaymentHistoryEvent(event: PaymentHistoryEvent): string {
  return `${event.at} ${event.type} ${event.status}${event.previousStatus ? ` (from ${event.previousStatus})` : ''}`;
}

function paymentHistoryLines(
  record: PaymentRequestRecord,
  history: PaymentHistoryEvent[]
): Array<[string, string]> {
  const lines: Array<[string, string]> = [
    ['request', record.requestId],
    ['wallet', record.walletName],
    ['status', record.settlement.status],
    ['count', String(history.length)],
    ['show', buildPaymentShowRecommendedCommand(record.requestId)],
    ['inspect', buildPaymentInspectRecommendedCommand(record.requestId)],
    ['intent', buildPaymentIntentRecommendedCommand(record.requestId)],
    ['handoff', buildPaymentHandoffRecommendedCommand(record.requestId)],
    ['parties', buildPaymentPartiesRecommendedCommand(record.requestId)],
    ['describe', buildPaymentDescribeRecommendedCommand(record.requestId)],
    ['execution', buildPaymentExecutionRecommendedCommand(record.requestId)],
    ['quote', buildPaymentQuoteRecommendedCommand(record.requestId)],
    ['settlement', buildPaymentSettlementRecommendedCommand(record.requestId)],
    ['remove', buildPaymentRemoveRecommendedCommand(record.requestId)]
  ];

  if (history.length === 0) {
    lines.push(['history', 'No matching payment history events']);
    return lines;
  }

  for (const event of history) {
    lines.push(['event', formatPaymentHistoryEvent(event)]);
    if (event.txHash) lines.push(['txHash', event.txHash]);
    if (event.note) lines.push(['note', event.note]);
  }

  return lines;
}

function paymentQuoteLines(
  quote: PaymentRequestQuote,
  inspectCommand: string,
  executionCommand: string,
  descriptorCommand: string,
  historyCommand: string,
  executeCommand: string
): Array<[string, string]> {
  return [
    ['request', quote.requestId],
    ['status', quote.settlementStatus],
    ['lifecycle', quote.lifecycleState],
    ['quote kind', quote.quoteKind],
    ['quoted at', quote.quotedAt],
    ['asset', formatPaymentAsset({ asset: quote.execution.asset })],
    ['execution surface', quote.execution.surface],
    ['paymaster mode', quote.execution.paymasterMode],
    ['inspect', inspectCommand],
    ['execution', executionCommand],
    ['describe', descriptorCommand],
    ['settlement', buildPaymentSettlementRecommendedCommand(quote.requestId)],
    ['history', historyCommand],
    ['execute', executeCommand]
  ];
}

function paymentExecutionLines(
  execution: PaymentRequestExecutionView,
  inspectCommand: string,
  intentCommand: string,
  descriptorCommand: string,
  quoteCommand: string,
  settlementCommand: string,
  historyCommand: string,
  executeCommand: string
): Array<[string, string]> {
  const lines: Array<[string, string]> = [
    ['request', execution.requestId],
    ['execution state', execution.executionState],
    ['lifecycle', execution.lifecycleState],
    ['settlement status', execution.settlementStatus],
    ['wallet', execution.walletName],
    ['chain', `${execution.chain} (${execution.chainId})`],
    ['asset', formatPaymentAsset({ asset: execution.asset })],
    ['execution surface', execution.surface],
    ['paymaster mode', execution.paymasterMode],
    ['updated', execution.updatedAt],
    ['inspect', inspectCommand],
    ['intent', intentCommand],
    ['describe', descriptorCommand],
    ['quote', quoteCommand],
    ['settlement', settlementCommand],
    ['history', historyCommand],
    ['execute', executeCommand]
  ];

  if (execution.broadcastedAt) lines.push(['broadcasted at', execution.broadcastedAt]);
  if (execution.approvalPendingAt) lines.push(['approval pending at', execution.approvalPendingAt]);
  if (execution.paidAt) lines.push(['paid at', execution.paidAt]);
  if (execution.failedAt) lines.push(['failed at', execution.failedAt]);
  if (execution.expiredAt) lines.push(['expired at', execution.expiredAt]);
  if (execution.txHash) lines.push(['txHash', execution.txHash]);
  if (execution.note) lines.push(['note', execution.note]);

  return lines;
}

function paymentIntentLines(
  intent: PaymentRequestIntentView,
  inspectCommand: string,
  handoffCommand: string,
  partiesCommand: string,
  descriptorCommand: string,
  shareCommand: string,
  executionCommand: string,
  quoteCommand: string,
  settlementCommand: string,
  historyCommand: string
): Array<[string, string]> {
  const lines: Array<[string, string]> = [
    ['request', intent.requestId],
    ['payer', `${intent.payer.name || intent.payer.walletName} ${intent.payer.walletAddress}`],
    ['payee', `${intent.payee.name || 'payee'} ${intent.payee.address}`],
    ['asset', formatPaymentAsset(intent)],
    ['created', intent.createdAt],
    ['updated', intent.updatedAt],
    ['inspect', inspectCommand],
    ['handoff', handoffCommand],
    ['parties', partiesCommand],
    ['describe', descriptorCommand],
    ['share', shareCommand],
    ['execution', executionCommand],
    ['quote', quoteCommand],
    ['settlement', settlementCommand],
    ['history', historyCommand]
  ];

  if (intent.description) lines.splice(4, 0, ['description', intent.description]);
  if (intent.memo) lines.splice(intent.description ? 5 : 4, 0, ['memo', intent.memo]);
  lines.push(['metadata keys', String(Object.keys(intent.metadata).length)]);

  return lines;
}

type AgentPayProductLayerSurface = 'workspace' | 'handoff' | 'feed';

function buildAgentPayProductLayer(surface: AgentPayProductLayerSurface) {
  return {
    stage: 'local-first-workbench',
    publicShell: 'submit -> payment next -> approval -> workspace -> handoff -> feed',
    productClaim:
      'compact ingress, wallet-aware follow-up, one cross-request workspace, and stable exports',
    surfaceRole:
      surface === 'workspace'
        ? 'cross-request-workbench'
        : surface === 'handoff'
          ? 'single-request-export'
          : 'cross-request-export',
    platformDirection:
      'handoff and feed are already shaped for external dashboards, agents, or backend ingestion',
    boundary: 'local-first only today; not a hosted multi-tenant control plane'
  } as const;
}

function buildAgentPayIntegrationLayer() {
  return {
    stage: 'operator-controlled-export',
    currentMode: 'same-runtime, static export, or operator-controlled hosted preview',
    currentProof:
      'stable workspace/feed/handoff JSON can already be published and served as a static bundle for external dashboards, agents, or backends from the same runtime or one operator-controlled host',
    workbenchSurface: buildWorkspaceRecommendedCommand(),
    singleRequestSurface: buildHandoffRecommendedCommand('<request-id>'),
    batchSurface: buildFeedRecommendedCommand(),
    publishSurface: buildPaymentPublishRecommendedCommand(),
    serveSurface: buildPaymentServeRecommendedCommand(),
    nextHostedStep:
      'prove the served static workspace/feed/handoff bundle behind one externally reachable operator URL before adding multi-tenant persistence',
    boundary: 'not yet a hosted multi-tenant control plane'
  } as const;
}

type HostedPreviewSummarySurface = 'static-export' | 'operator-controlled-hosted-preview';
type HostedPreviewSummaryUrlMode =
  | 'not-configured'
  | 'local-only-advertised'
  | 'externally-routable-advertised';

function buildHostedPreviewSummary(input: {
  manifest: PaymentPublishManifest;
  currentSurface: HostedPreviewSummarySurface;
  publicUrl?: string | null;
  publicOriginSource?: PaymentServePublicOriginSource;
}) {
  const publicUrl = input.publicUrl ?? input.manifest.output.publicBaseUrl;
  const publicUrlMode: HostedPreviewSummaryUrlMode = publicUrl
    ? paymentPublicOriginLooksLocal(publicUrl)
      ? 'local-only-advertised'
      : 'externally-routable-advertised'
    : 'not-configured';

  return {
    stage: 'hosted-preview-proof',
    currentSurface: input.currentSurface,
    proofRoute: `${buildPaymentPublishRecommendedCommand()} -> ${buildPaymentServeRecommendedCommand()} -> ${buildPaymentVerifyPreviewRecommendedCommand()}`,
    proofStatus:
      input.currentSurface === 'static-export'
        ? 'static workspace/feed/handoff bundle materialized and ready for operator hosting'
        : 'static workspace/feed/handoff bundle is live behind one operator-controlled endpoint',
    publicUrl,
    publicUrlMode,
    ...(input.publicOriginSource ? { publicOriginSource: input.publicOriginSource } : {}),
    nextHostedStep: input.manifest.integrationLayer.nextHostedStep,
    boundary: input.manifest.integrationLayer.boundary
  } as const;
}

interface PaymentPublishArtifactLink {
  path: string;
  publicUrl: string | null;
}

interface PaymentPublishManifest {
  format: 'zk-agent-payment-publish-manifest';
  version: 1;
  generatedAt: string;
  source: 'local-first';
  mode: 'operator-controlled-static-export';
  productLayer: ReturnType<typeof buildAgentPayProductLayer>;
  integrationLayer: ReturnType<typeof buildAgentPayIntegrationLayer>;
  filters: {
    walletName: string | null;
    status: PaymentRequestStatus | null;
    recentActivityLimit: number | null;
    queueLimit: number | null;
    walletLimit: number | null;
    feedLimit: number | null;
  };
  summary: {
    totalRequests: number;
    workspaceRequests: number;
    feedItems: number;
    queueItems: number;
    recentActivityCount: number;
    handoffCount: number;
  };
  output: {
    directory: string;
    publicBaseUrl: string | null;
  };
  entrypoints: {
    index: PaymentPublishArtifactLink;
    manifest: PaymentPublishArtifactLink;
    workspace: PaymentPublishArtifactLink;
    feed: PaymentPublishArtifactLink;
    handoffs: PaymentPublishArtifactLink;
  };
  handoffs: Array<{
    requestId: string;
    status: PaymentRequestStatus;
    path: string;
    publicUrl: string | null;
  }>;
}

function sanitizePublishSegment(value: string): string {
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized || 'all';
}

function defaultPaymentPublishDir(
  filters: Pick<PaymentRequestsWorkspaceView['filters'], 'walletName' | 'status'>
): string {
  const generatedAt = new Date().toISOString().replace(/[:]/g, '-');
  const walletSegment = sanitizePublishSegment(filters.walletName || 'all-wallets');
  const statusSegment = sanitizePublishSegment(filters.status || 'all-statuses');
  return path.join(
    storageDir(),
    'exports',
    'agent-pay',
    `${generatedAt}-${walletSegment}-${statusSegment}`
  );
}

function resolvePaymentPublishDir(
  dir: string | undefined,
  filters: Pick<PaymentRequestsWorkspaceView['filters'], 'walletName' | 'status'>
): string {
  const trimmed = dir?.trim();
  return trimmed ? path.resolve(trimmed) : defaultPaymentPublishDir(filters);
}

function resolvePaymentPublishPublicBaseUrl(value: string | undefined): string | null {
  return resolvePaymentAbsoluteHttpUrl(
    value,
    '--public-base-url',
    'PAYMENT_PUBLISH_PUBLIC_BASE_URL_INVALID'
  );
}

function resolvePaymentServePublicOrigin(value: string | undefined): string | null {
  return resolvePaymentAbsoluteHttpUrl(
    value,
    '--public-origin',
    'PAYMENT_SERVE_PUBLIC_ORIGIN_INVALID'
  );
}

function resolvePaymentAbsoluteHttpUrl(
  value: string | undefined,
  optionLabel: string,
  errorCode: string
): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new AgentError(
      errorCode,
      `Invalid ${optionLabel} value: ${value}. Use an absolute http(s) URL.`
    );
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new AgentError(
      errorCode,
      `Invalid ${optionLabel} value: ${value}. Use an absolute http(s) URL.`
    );
  }

  return parsed.href.replace(/\/+$/, '');
}

function paymentPublicOriginLooksLocal(origin: string): boolean {
  try {
    const { hostname } = new URL(origin);
    return (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '0.0.0.0' ||
      hostname === '::1' ||
      hostname === '[::1]'
    );
  } catch {
    return false;
  }
}

function resolvePaymentServePort(value: string | undefined): number {
  const parsed = Number.parseInt(value?.trim() || '4495', 10);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
    throw new AgentError(
      'PAYMENT_SERVE_PORT_INVALID',
      `Invalid payment serve port: ${value}. Use an integer between 0 and 65535.`
    );
  }

  return parsed;
}

function buildPaymentPublishArtifactLink(
  relativePath: string,
  publicBaseUrl: string | null
): PaymentPublishArtifactLink {
  const normalizedPath = relativePath.replace(/\\/g, '/');
  return {
    path: normalizedPath,
    publicUrl: publicBaseUrl ? `${publicBaseUrl}/${normalizedPath}` : null
  };
}

async function writePublishJsonFile(filePath: string, payload: unknown): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true, mode: 0o700 });
  await writeFile(filePath, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 });
}

async function writePublishTextFile(filePath: string, content: string): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true, mode: 0o700 });
  await writeFile(filePath, content, { mode: 0o600 });
}

function resolvePaymentPublishSelection(options: PaymentWorkspaceOptions): {
  walletName?: string;
  status?: PaymentRequestStatus;
  queueLimit?: number;
  walletLimit?: number;
  recentActivityLimit?: number;
  feedLimit?: number;
} {
  return {
    walletName: options.wallet,
    status: options.status ? resolvePaymentStatus(options.status) : undefined,
    queueLimit: resolvePositiveInteger(options.queueLimit, '--queue-limit'),
    walletLimit: resolvePositiveInteger(options.walletLimit, '--wallet-limit'),
    recentActivityLimit: resolvePositiveInteger(options.activityLimit, '--activity-limit'),
    feedLimit: resolvePositiveInteger(options.feedLimit, '--feed-limit')
  };
}

async function loadPaymentPublishData(input: {
  walletName?: string;
  status?: PaymentRequestStatus;
  queueLimit?: number;
  walletLimit?: number;
  recentActivityLimit?: number;
  feedLimit?: number;
  dir?: string;
}): Promise<PaymentPublishLoadedData> {
  const workspaceResult = await buildStoredPaymentRequestsWorkspace({
    walletName: input.walletName,
    status: input.status,
    queueLimit: input.queueLimit,
    walletLimit: input.walletLimit,
    recentActivityLimit: input.recentActivityLimit,
    feedLimit: input.feedLimit
  });
  const requests = await listStoredPaymentRequests({
    walletName: input.walletName,
    status: input.status
  });
  const handoffResults = await Promise.all(
    requests.map((record) => getStoredPaymentRequestHandoff(record.requestId))
  );

  return {
    outputDir: resolvePaymentPublishDir(input.dir, workspaceResult.workspace.filters),
    workspace: workspaceResult.workspace,
    requests,
    handoffResults
  };
}

function buildPaymentPublishBundle(input: {
  data: PaymentPublishLoadedData;
  publicBaseUrl: string | null;
}): PaymentPublishBundle {
  const workspaceRelativePath = 'workspace.json';
  const feedRelativePath = 'feed.json';
  const manifestRelativePath = 'manifest.json';
  const indexRelativePath = 'index.html';
  const handoffsRelativeDir = 'handoffs';
  const workspacePayload = buildPublishedWorkspacePayload(input.data.workspace);
  const feedPayload = buildPublishedFeedPayload(input.data.workspace.feed);
  const handoffPayloads = input.data.handoffResults.map((result) => {
    const relativePath = `${handoffsRelativeDir}/${result.paymentRequest.requestId}.json`;
    return {
      requestId: result.paymentRequest.requestId,
      status: result.paymentRequest.settlement.status,
      relativePath,
      payload: buildPublishedHandoffPayload(result)
    };
  });

  const manifest: PaymentPublishManifest = {
    format: 'zk-agent-payment-publish-manifest',
    version: 1,
    generatedAt: new Date().toISOString(),
    source: 'local-first',
    mode: 'operator-controlled-static-export',
    productLayer: buildAgentPayProductLayer('workspace'),
    integrationLayer: buildAgentPayIntegrationLayer(),
    filters: {
      walletName: input.data.workspace.filters.walletName,
      status: input.data.workspace.filters.status,
      recentActivityLimit: input.data.workspace.filters.recentActivityLimit,
      queueLimit: input.data.workspace.filters.queueLimit,
      walletLimit: input.data.workspace.filters.walletLimit,
      feedLimit: input.data.workspace.filters.feedLimit
    },
    summary: {
      totalRequests: input.data.requests.length,
      workspaceRequests: input.data.workspace.summary.totalRequests,
      feedItems: input.data.workspace.feed.items.length,
      queueItems: input.data.workspace.queue.items.length,
      recentActivityCount: input.data.workspace.summary.recentActivityCount,
      handoffCount: handoffPayloads.length
    },
    output: {
      directory: input.data.outputDir,
      publicBaseUrl: input.publicBaseUrl
    },
    entrypoints: {
      index: buildPaymentPublishArtifactLink(indexRelativePath, input.publicBaseUrl),
      manifest: buildPaymentPublishArtifactLink(manifestRelativePath, input.publicBaseUrl),
      workspace: buildPaymentPublishArtifactLink(workspaceRelativePath, input.publicBaseUrl),
      feed: buildPaymentPublishArtifactLink(feedRelativePath, input.publicBaseUrl),
      handoffs: buildPaymentPublishArtifactLink(`${handoffsRelativeDir}/`, input.publicBaseUrl)
    },
    handoffs: handoffPayloads.map((entry) => ({
      requestId: entry.requestId,
      status: entry.status,
      path: entry.relativePath,
      publicUrl: buildPaymentPublishArtifactLink(entry.relativePath, input.publicBaseUrl).publicUrl
    }))
  };

  return {
    outputDir: input.data.outputDir,
    publicBaseUrl: input.publicBaseUrl,
    workspacePayload,
    feedPayload,
    handoffPayloads,
    manifest
  };
}

async function writePaymentPublishBundle(bundle: PaymentPublishBundle): Promise<void> {
  await mkdir(bundle.outputDir, { recursive: true, mode: 0o700 });
  await rm(path.join(bundle.outputDir, 'handoffs'), { recursive: true, force: true });
  await Promise.all([
    writePublishJsonFile(path.join(bundle.outputDir, 'workspace.json'), bundle.workspacePayload),
    writePublishJsonFile(path.join(bundle.outputDir, 'feed.json'), bundle.feedPayload),
    writePublishJsonFile(path.join(bundle.outputDir, 'manifest.json'), bundle.manifest),
    writePublishTextFile(
      path.join(bundle.outputDir, 'index.html'),
      buildPaymentPublishIndexHtml({
        manifest: bundle.manifest,
        workspaceLink: bundle.manifest.entrypoints.workspace,
        feedLink: bundle.manifest.entrypoints.feed
      })
    ),
    ...bundle.handoffPayloads.map((entry) =>
      writePublishJsonFile(path.join(bundle.outputDir, entry.relativePath), entry.payload)
    )
  ]);
}

function buildPaymentPublishPayload(bundle: PaymentPublishBundle) {
  return {
    productLayer: bundle.manifest.productLayer,
    integrationLayer: bundle.manifest.integrationLayer,
    hostedPreviewSummary: buildHostedPreviewSummary({
      manifest: bundle.manifest,
      currentSurface: 'static-export'
    }),
    publish: {
      format: 'zk-agent-payment-publish',
      version: 1,
      generatedAt: bundle.manifest.generatedAt,
      source: bundle.manifest.source,
      mode: bundle.manifest.mode,
      outputDir: bundle.outputDir,
      publicBaseUrl: bundle.publicBaseUrl,
      filters: bundle.manifest.filters,
      summary: bundle.manifest.summary,
      entrypoints: bundle.manifest.entrypoints
    },
    manifest: bundle.manifest
  };
}

function buildPaymentServeRecommendedCommands(options: {
  publicOrigin: string;
  publicOriginLooksLocal: boolean;
  requestId?: string;
}): {
  serve: string;
  publish: string;
  verifyPreview: string;
  workspace: string;
  handoff: string;
  feed: string;
  restartWithPublicOrigin?: string;
} {
  return {
    serve: buildPaymentServeRecommendedCommand(),
    publish: buildPaymentPublishRecommendedCommand(),
    verifyPreview: buildPaymentVerifyPreviewRecommendedCommand(options.publicOrigin, {
      requestId: options.requestId,
      allowLocalUrl: options.publicOriginLooksLocal
    }),
    workspace: buildPaymentWorkspaceRecommendedCommand(),
    handoff: buildPaymentHandoffRecommendedCommand(options.requestId || '<request-id>'),
    feed: buildPaymentFeedRecommendedCommand(),
    ...(options.publicOriginLooksLocal
      ? {
          restartWithPublicOrigin:
            'zk-agent payment serve --public-origin https://pay.example.com'
        }
      : {})
  };
}

function buildPaymentServeNotes(options: {
  publicOrigin: string;
  publicOriginLooksLocal: boolean;
}): string[] {
  if (!options.publicOriginLooksLocal) {
    return [];
  }

  return [
    options.publicOrigin.startsWith('http://127.0.0.1') ||
    options.publicOrigin.startsWith('http://localhost')
      ? 'Static bundle is still advertising a local bind origin. Set --public-origin to the externally reachable URL before using this as an externally hosted Agent Pay preview.'
      : 'Static bundle is still advertising a local-only public origin. Set --public-origin to the externally reachable URL before using this as an externally hosted Agent Pay preview.'
  ];
}

function buildPaymentVerifyPreviewRecommendedCommands(input: {
  url: string;
  requestId?: string | null;
  allowLocalUrl: boolean;
  externallyReachable: boolean;
}) {
  return {
    verifyPreview: buildPaymentVerifyPreviewRecommendedCommand(input.url, {
      requestId: input.requestId || undefined,
      allowLocalUrl: input.allowLocalUrl
    }),
    serve: buildPaymentServeRecommendedCommand(),
    publish: buildPaymentPublishRecommendedCommand(),
    workspace: buildPaymentWorkspaceRecommendedCommand(),
    feed: buildPaymentFeedRecommendedCommand(),
    ...(input.requestId
      ? { handoff: buildPaymentHandoffRecommendedCommand(input.requestId) }
      : { handoff: buildPaymentHandoffRecommendedCommand('<request-id>') }),
    ...(!input.externallyReachable
      ? {
          restartWithPublicOrigin:
            'zk-agent payment serve --public-origin https://pay.example.com'
        }
      : {})
  };
}

function buildPaymentPublishIndexHtml(input: {
  manifest: PaymentPublishManifest;
  workspaceLink: PaymentPublishArtifactLink;
  feedLink: PaymentPublishArtifactLink;
}): string {
  const handoffItems =
    input.manifest.handoffs.length === 0
      ? '<li>No handoff files were published for the current filter.</li>'
      : input.manifest.handoffs
          .slice(0, 20)
          .map(
            (entry) =>
              `<li><a href="./${entry.path}">${entry.requestId}</a> <span>${entry.status}</span></li>`
          )
          .join('\n');

  const publicBaseUrl = input.manifest.output.publicBaseUrl
    ? `<p><strong>Public base URL:</strong> <code>${input.manifest.output.publicBaseUrl}</code></p>`
    : '';
  const proofRoute = `${input.manifest.integrationLayer.publishSurface} -> ${input.manifest.integrationLayer.serveSurface} -> ${buildPaymentVerifyPreviewRecommendedCommand()}`;

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>zk-agent Agent Pay Publish Bundle</title>
    <style>
      :root {
        color-scheme: light;
        --bg: #f6f1e8;
        --panel: #fffaf2;
        --text: #1f2a22;
        --muted: #5e675f;
        --line: #d6c9b4;
        --accent: #0d7a52;
      }
      body {
        margin: 0;
        font-family: "Iowan Old Style", "Palatino Linotype", "Book Antiqua", serif;
        background:
          radial-gradient(circle at top right, rgba(13, 122, 82, 0.08), transparent 28rem),
          linear-gradient(180deg, #fcf8f1 0%, var(--bg) 100%);
        color: var(--text);
      }
      main {
        max-width: 960px;
        margin: 0 auto;
        padding: 48px 20px 72px;
      }
      section {
        background: rgba(255, 250, 242, 0.92);
        border: 1px solid var(--line);
        border-radius: 20px;
        padding: 24px;
        margin-top: 20px;
        box-shadow: 0 18px 40px rgba(52, 45, 29, 0.08);
      }
      h1, h2 {
        margin: 0 0 12px;
        font-weight: 600;
      }
      p, li {
        line-height: 1.5;
      }
      ul {
        padding-left: 20px;
      }
      a {
        color: var(--accent);
      }
      code {
        background: rgba(31, 42, 34, 0.06);
        padding: 0.1rem 0.35rem;
        border-radius: 0.35rem;
      }
      .meta {
        color: var(--muted);
      }
      .grid {
        display: grid;
        gap: 12px;
        grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      }
      .card {
        border: 1px solid var(--line);
        border-radius: 14px;
        padding: 14px 16px;
        background: rgba(255, 255, 255, 0.72);
      }
    </style>
  </head>
  <body>
    <main>
      <section>
        <p class="meta">zk-agent Agent Pay static export</p>
        <h1>Operator-controlled publish bundle</h1>
        <p>This directory is the current static export proof for Agent Pay. It snapshots the stable <code>workspace</code>, <code>feed</code>, and per-request <code>handoff</code> contracts without claiming a hosted multi-tenant control plane.</p>
        <p class="meta">Generated at ${input.manifest.generatedAt}</p>
        ${publicBaseUrl}
      </section>
      <section>
        <h2>Hosted preview proof</h2>
        <p>This bundle is the current public hosted-preview proof for Agent Pay.</p>
        <ul>
          <li><strong>Proof route:</strong> <code>${proofRoute}</code></li>
          <li><strong>Current proof:</strong> ${input.manifest.integrationLayer.currentProof}</li>
          <li><strong>Boundary:</strong> ${input.manifest.integrationLayer.boundary}</li>
          <li><strong>Next hosted step:</strong> ${input.manifest.integrationLayer.nextHostedStep}</li>
        </ul>
      </section>
      <section>
        <h2>Bundle summary</h2>
        <div class="grid">
          <div class="card"><strong>${input.manifest.summary.totalRequests}</strong><br />requests</div>
          <div class="card"><strong>${input.manifest.summary.feedItems}</strong><br />feed items</div>
          <div class="card"><strong>${input.manifest.summary.queueItems}</strong><br />queue items</div>
          <div class="card"><strong>${input.manifest.summary.handoffCount}</strong><br />handoff files</div>
        </div>
      </section>
      <section>
        <h2>Entry points</h2>
        <ul>
          <li><a href="./manifest.json">manifest.json</a></li>
          <li><a href="./${input.workspaceLink.path}">${input.workspaceLink.path}</a></li>
          <li><a href="./${input.feedLink.path}">${input.feedLink.path}</a></li>
        </ul>
      </section>
      <section>
        <h2>Published handoffs</h2>
        <ul>
${handoffItems}
        </ul>
      </section>
    </main>
  </body>
</html>
`;
}

function paymentPublishLines(input: {
  manifest: PaymentPublishManifest;
  outputDir: string;
}): Array<[string, string]> {
  const hostedPreviewSummary = buildHostedPreviewSummary({
    manifest: input.manifest,
    currentSurface: 'static-export'
  });
  return [
    ['mode', input.manifest.mode],
    ['hosted preview stage', hostedPreviewSummary.stage],
    ['hosted preview surface', hostedPreviewSummary.currentSurface],
    ['proof route', hostedPreviewSummary.proofRoute],
    ['proof status', hostedPreviewSummary.proofStatus],
    ['public url mode', hostedPreviewSummary.publicUrlMode],
    ['next hosted step', hostedPreviewSummary.nextHostedStep],
    ['boundary', hostedPreviewSummary.boundary],
    ['output dir', input.outputDir],
    ['requests', String(input.manifest.summary.totalRequests)],
    ['feed items', String(input.manifest.summary.feedItems)],
    ['handoffs', String(input.manifest.summary.handoffCount)],
    ['workspace', input.manifest.entrypoints.workspace.path],
    ['feed', input.manifest.entrypoints.feed.path],
    ['manifest', input.manifest.entrypoints.manifest.path],
    ['index', input.manifest.entrypoints.index.path],
    ['publish', buildPaymentPublishRecommendedCommand()],
    ['serve', buildPaymentServeRecommendedCommand()],
    ['workspace command', buildPaymentWorkspaceRecommendedCommand()],
    ['feed command', buildPaymentFeedRecommendedCommand()]
  ];
}

function paymentServeLines(input: {
  origin: string;
  publicOrigin: string;
  publicOriginSource: PaymentServePublicOriginSource;
  bundle: PaymentPublishBundle;
}): Array<[string, string]> {
  const hostedPreviewSummary = buildHostedPreviewSummary({
    manifest: input.bundle.manifest,
    currentSurface: 'operator-controlled-hosted-preview',
    publicUrl: input.publicOrigin,
    publicOriginSource: input.publicOriginSource
  });
  return [
    ['status', 'payment-serving'],
    ['hosted preview stage', hostedPreviewSummary.stage],
    ['hosted preview surface', hostedPreviewSummary.currentSurface],
    ['proof route', hostedPreviewSummary.proofRoute],
    ['proof status', hostedPreviewSummary.proofStatus],
    ['public url mode', hostedPreviewSummary.publicUrlMode],
    ['next hosted step', hostedPreviewSummary.nextHostedStep],
    ['boundary', hostedPreviewSummary.boundary],
    ['origin', input.origin],
    ['public origin', input.publicOrigin],
    ['public origin source', input.publicOriginSource],
    ['output dir', input.bundle.outputDir],
    [
      'workspace',
      input.bundle.manifest.entrypoints.workspace.publicUrl ||
        input.bundle.manifest.entrypoints.workspace.path
    ],
    [
      'feed',
      input.bundle.manifest.entrypoints.feed.publicUrl ||
        input.bundle.manifest.entrypoints.feed.path
    ],
    [
      'manifest',
      input.bundle.manifest.entrypoints.manifest.publicUrl ||
        input.bundle.manifest.entrypoints.manifest.path
    ],
    [
      'index',
      input.bundle.manifest.entrypoints.index.publicUrl ||
        input.bundle.manifest.entrypoints.index.path
    ],
    ['health', `${input.origin}/health`],
    ['publish', buildPaymentPublishRecommendedCommand()],
    ['serve', buildPaymentServeRecommendedCommand()]
  ];
}

function isPaymentVerifyPreviewPlanPayload(
  payload: SmokePaymentHostedPreviewPayload
): payload is SmokePaymentHostedPreviewPlanPayload {
  return 'plan' in payload && payload.plan === true;
}

function paymentVerifyPreviewPlanLines(
  payload: SmokePaymentHostedPreviewPlanPayload
): Array<[string, string]> {
  return [
    ['plan', 'true'],
    ['url', payload.url],
    ['repeat count', String(payload.repeatCount)],
    ['allow local url', payload.allowLocalUrl ? 'yes' : 'no'],
    ['total steps', String(payload.totalSteps)],
    ['request', payload.requestId ?? 'first published handoff from manifest.json']
  ];
}

function paymentVerifyPreviewLines(
  payload: SmokePaymentHostedPreviewExecutionSummary
): Array<[string, string]> {
  const lines: Array<[string, string]> = [
    ['phase', payload.phase],
    ['url', payload.url],
    ['externally reachable', payload.externallyReachable ? 'yes' : 'no'],
    ['public origin looks local', payload.publicOriginLooksLocal ? 'yes' : 'no'],
    ['completed runs', String(payload.completedRuns)],
    ['repeat count', String(payload.repeatCount)]
  ];

  if (payload.requestId) {
    lines.push(['request', payload.requestId]);
  }

  if (payload.summary) {
    lines.push(['requests', String(payload.summary.totalRequests ?? 0)]);
    lines.push(['feed items', String(payload.summary.feedItems ?? 0)]);
    lines.push(['handoffs', String(payload.summary.handoffCount ?? 0)]);
  }

  if (payload.health?.publicOrigin) {
    lines.push(['health public origin', payload.health.publicOrigin]);
  }

  if (payload.manifest?.publicBaseUrl) {
    lines.push(['manifest public base', payload.manifest.publicBaseUrl]);
  }

  if (payload.handoff?.publicUrl) {
    lines.push(['handoff public url', payload.handoff.publicUrl]);
  }

  if (!payload.ok) {
    if (payload.failedRun) {
      lines.push(['failed run', String(payload.failedRun)]);
    }
    if (payload.failedStep) {
      lines.push(['failed step', payload.failedStep]);
    }
    if (payload.failure?.errorMessage) {
      lines.push(['error', payload.failure.errorMessage]);
    }
  }

  if ('reportSaved' in payload && payload.reportSaved && payload.reportFile) {
    lines.push(['report', payload.reportFile]);
  }

  lines.push(['verify preview', buildPaymentVerifyPreviewRecommendedCommand(payload.url, {
    requestId: payload.requestId ?? undefined,
    allowLocalUrl: payload.publicOriginLooksLocal
  })]);
  lines.push(['serve', buildPaymentServeRecommendedCommand()]);
  lines.push(['publish', buildPaymentPublishRecommendedCommand()]);

  return lines;
}

function paymentHandoffLines(
  handoff: PaymentRequestHandoffView,
  inspectCommand: string,
  partiesCommand: string,
  shareCommand: string,
  settlementCommand: string
): Array<[string, string]> {
  const productLayer = buildAgentPayProductLayer('handoff');
  const integrationLayer = buildAgentPayIntegrationLayer();
  const lines: Array<[string, string]> = [
    ['request', handoff.requestId],
    ['product stage', productLayer.stage],
    ['product claim', productLayer.productClaim],
    ['surface role', productLayer.surfaceRole],
    ['platform direction', productLayer.platformDirection],
    ['boundary', productLayer.boundary],
    ['integration stage', integrationLayer.stage],
    ['integration mode', integrationLayer.currentMode],
    ['integration proof', integrationLayer.currentProof],
    [
      'integration surfaces',
      `${integrationLayer.workbenchSurface} -> ${integrationLayer.singleRequestSurface} -> ${integrationLayer.batchSurface}`
    ],
    ['hosted direction', integrationLayer.nextHostedStep],
    ['integration boundary', integrationLayer.boundary],
    ['source', handoff.source],
    ['chain', `${handoff.chain} (${handoff.chainId})`],
    ['status', handoff.summary.settlementStatus],
    ['lifecycle', handoff.summary.lifecycleState],
    ['readiness', handoff.summary.readinessClass],
    ['next action', handoff.next.recommendedAction],
    ['route', handoff.next.route.kind],
    ['exported', handoff.exportedAt],
    ['inspect', inspectCommand],
    ['parties', partiesCommand],
    ['share', shareCommand],
    ['settlement', settlementCommand]
  ];

  if (handoff.next.route.kind === 'set-status' && handoff.next.route.status) {
    lines.push(['route status', handoff.next.route.status]);
  }

  return lines;
}

function paymentPartiesLines(
  parties: PaymentRequestPartiesView,
  inspectCommand: string,
  intentCommand: string,
  descriptorCommand: string,
  shareCommand: string
): Array<[string, string]> {
  const lines: Array<[string, string]> = [
    ['request', parties.requestId],
    ['chain', `${parties.chain} (${parties.chainId})`],
    ['linkage', parties.linkage.type],
    ['payer role', parties.payer.role],
    ...(parties.payer.local.walletId
      ? ([['payer wallet id', parties.payer.local.walletId]] as Array<[string, string]>)
      : []),
    ['payer wallet name', parties.payer.local.walletNameSnapshot],
    ['payer wallet address', parties.payer.local.walletAddressSnapshot],
    ...(parties.payer.local.displayName
      ? ([['payer display', parties.payer.local.displayName]] as Array<[string, string]>)
      : []),
    ['payer share label', parties.payer.shareSafe.label],
    ...(parties.payer.shareSafe.displayName
      ? ([['payer share display', parties.payer.shareSafe.displayName]] as Array<
          [string, string]
        >)
      : []),
    ['payee role', parties.payee.role],
    ['payee address', parties.payee.profile.address],
    ...(parties.payee.profile.displayName
      ? ([['payee display', parties.payee.profile.displayName]] as Array<[string, string]>)
      : []),
    ['created', parties.createdAt],
    ['updated', parties.updatedAt],
    ['inspect', inspectCommand],
    ['intent', intentCommand],
    ['describe', descriptorCommand],
    ['share', shareCommand]
  ];

  return lines;
}

function paymentSettlementLines(
  settlement: PaymentRequestSettlementView,
  inspectCommand: string,
  intentCommand: string,
  partiesCommand: string,
  descriptorCommand: string,
  executionCommand: string,
  quoteCommand: string,
  historyCommand: string,
  executeCommand: string
): Array<[string, string]> {
  const lines: Array<[string, string]> = [
    ['request', settlement.requestId],
    ['status', settlement.status],
    ['lifecycle', settlement.lifecycleState],
    ['wallet', settlement.walletName],
    ['chain', `${settlement.chain} (${settlement.chainId})`],
    ['updated', settlement.updatedAt],
    ['history events', String(settlement.historyCount)],
    ['inspect', inspectCommand],
    ['intent', intentCommand],
    ['parties', partiesCommand],
    ['describe', descriptorCommand],
    ['execution', executionCommand],
    ['quote', quoteCommand],
    ['history', historyCommand],
    ['execute', executeCommand]
  ];

  if (settlement.broadcastedAt) lines.push(['broadcasted at', settlement.broadcastedAt]);
  if (settlement.approvalPendingAt) {
    lines.push(['approval pending at', settlement.approvalPendingAt]);
  }
  if (settlement.txHash) lines.push(['txHash', settlement.txHash]);
  if (settlement.note) lines.push(['note', settlement.note]);
  if (settlement.paidAt) lines.push(['paid at', settlement.paidAt]);
  if (settlement.failedAt) lines.push(['failed at', settlement.failedAt]);
  if (settlement.expiredAt) lines.push(['expired at', settlement.expiredAt]);
  if (settlement.cancelledAt) lines.push(['cancelled at', settlement.cancelledAt]);
  if (settlement.reconciledAt) lines.push(['reconciled at', settlement.reconciledAt]);
  if (settlement.latestEventType) lines.push(['latest event', settlement.latestEventType]);
  if (settlement.latestEventAt) lines.push(['latest event at', settlement.latestEventAt]);

  return lines;
}

function paymentDescriptorLines(
  descriptor: PaymentRequestDescriptor,
  executeCommand: string,
  partiesCommand: string,
  shareCommand: string
): Array<[string, string]> {
  const lines: Array<[string, string]> = [
    ['request', descriptor.requestId],
    ['status', descriptor.settlement.status],
    [
      'payer',
      `${descriptor.payer.name || descriptor.payer.walletName} ${descriptor.payer.walletAddress}`
    ],
    ['payee', `${descriptor.payee.name || 'payee'} ${descriptor.payee.address}`],
    ['asset', formatPaymentAsset(descriptor)],
    ['execution surface', descriptor.executionPreference.surface],
    ['paymaster mode', descriptor.executionPreference.paymasterMode],
    ['created', descriptor.createdAt],
    ['updated', descriptor.updatedAt],
    ['show', buildPaymentShowRecommendedCommand(descriptor.requestId)],
    ['inspect', buildPaymentInspectRecommendedCommand(descriptor.requestId)],
    ['intent', buildPaymentIntentRecommendedCommand(descriptor.requestId)],
    ['parties', partiesCommand],
    ['share', shareCommand],
    ['execution', buildPaymentExecutionRecommendedCommand(descriptor.requestId)],
    ['settlement', buildPaymentSettlementRecommendedCommand(descriptor.requestId)],
    ['history', buildPaymentHistoryRecommendedCommand(descriptor.requestId)],
    ['execute', executeCommand]
  ];

  if (descriptor.description) lines.splice(4, 0, ['description', descriptor.description]);
  if (descriptor.memo) lines.splice(descriptor.description ? 5 : 4, 0, ['memo', descriptor.memo]);
  if (descriptor.settlement.broadcastedAt) {
    lines.push(['broadcasted at', descriptor.settlement.broadcastedAt]);
  }
  if (descriptor.settlement.approvalPendingAt) {
    lines.push(['approval pending at', descriptor.settlement.approvalPendingAt]);
  }
  if (descriptor.settlement.txHash) lines.push(['txHash', descriptor.settlement.txHash]);
  if (descriptor.settlement.note) lines.push(['note', descriptor.settlement.note]);
  if (descriptor.settlement.paidAt) lines.push(['paid at', descriptor.settlement.paidAt]);
  if (descriptor.settlement.failedAt) lines.push(['failed at', descriptor.settlement.failedAt]);
  if (descriptor.settlement.expiredAt) lines.push(['expired at', descriptor.settlement.expiredAt]);
  if (descriptor.settlement.cancelledAt) {
    lines.push(['cancelled at', descriptor.settlement.cancelledAt]);
  }
  lines.push(['metadata keys', String(Object.keys(descriptor.metadata).length)]);

  return lines;
}

function paymentShareLines(
  share: PaymentRequestShareView,
  inspectCommand: string,
  partiesCommand: string,
  settlementCommand: string,
  historyCommand: string
): Array<[string, string]> {
  const lines: Array<[string, string]> = [
    ['request', share.requestId],
    ['status', share.status],
    ['lifecycle', share.lifecycleState],
    ['payer', share.payer.label],
    ['payee', `${share.payee.name || 'payee'} ${share.payee.address}`],
    ['asset', formatPaymentAsset(share)],
    ['created', share.createdAt],
    ['updated', share.updatedAt],
    ['history events', String(share.historyCount)],
    ['share', buildPaymentShareRecommendedCommand(share.requestId)],
    ['inspect', inspectCommand],
    ['parties', partiesCommand],
    ['settlement', settlementCommand],
    ['history', historyCommand]
  ];

  if (share.description) lines.splice(6, 0, ['description', share.description]);
  if (share.memo) lines.splice(share.description ? 7 : 6, 0, ['memo', share.memo]);
  if (share.approvalPendingAt) lines.push(['approval pending at', share.approvalPendingAt]);
  if (share.broadcastedAt) lines.push(['broadcasted at', share.broadcastedAt]);
  if (share.txHash) lines.push(['txHash', share.txHash]);
  if (share.paidAt) lines.push(['paid at', share.paidAt]);
  if (share.failedAt) lines.push(['failed at', share.failedAt]);
  if (share.expiredAt) lines.push(['expired at', share.expiredAt]);
  if (share.cancelledAt) lines.push(['cancelled at', share.cancelledAt]);
  if (share.latestEventType) lines.push(['latest event', share.latestEventType]);
  if (share.latestEventAt) lines.push(['latest event at', share.latestEventAt]);

  return lines;
}

function paymentInspectLines(input: {
  requestId: string;
  walletName: string;
  chain: string;
  chainId: number;
  status: string;
  lifecycleState: string;
  readinessClass: string;
  recommendedAction: string;
  nextCommand: string | null;
  historyCount: number;
  inspectCommand: string;
  intentCommand: string;
  handoffCommand: string;
  partiesCommand: string;
  describeCommand: string;
  executionCommand: string;
  quoteCommand: string;
  settlementCommand: string;
  historyCommand: string;
  executeCommand: string;
}): Array<[string, string]> {
  return [
    ['request', input.requestId],
    ['wallet', input.walletName],
    ['chain', `${input.chain} (${input.chainId})`],
    ['status', input.status],
    ['lifecycle', input.lifecycleState],
    ['readiness', input.readinessClass],
    ['next action', input.recommendedAction],
    ...(input.nextCommand ? ([['next', input.nextCommand]] as Array<[string, string]>) : []),
    ['history events', String(input.historyCount)],
    ['inspect', input.inspectCommand],
    ['intent', input.intentCommand],
    ['handoff', input.handoffCommand],
    ['parties', input.partiesCommand],
    ['describe', input.describeCommand],
    ['execution', input.executionCommand],
    ['quote', input.quoteCommand],
    ['settlement', input.settlementCommand],
    ['history', input.historyCommand],
    ['execute', input.executeCommand]
  ];
}

function paymentNextLines(input: {
  requestId: string;
  walletName: string;
  chain: string;
  chainId: number;
  settlementStatus: string;
  lifecycleState: string;
  executionState: string;
  recommendedAction: string;
  routeKind: string;
  nextCommand: string | null;
  historyCount: number;
  inspectCommand: string;
  executionCommand: string;
  settlementCommand: string;
  historyCommand: string;
}): Array<[string, string]> {
  return [
    ['request', input.requestId],
    ['wallet', input.walletName],
    ['chain', `${input.chain} (${input.chainId})`],
    ['status', input.settlementStatus],
    ['lifecycle', input.lifecycleState],
    ['execution state', input.executionState],
    ['next action', input.recommendedAction],
    ['route', input.routeKind],
    ...(input.nextCommand ? ([['next', input.nextCommand]] as Array<[string, string]>) : []),
    ['history events', String(input.historyCount)],
    ['inspect', input.inspectCommand],
    ['execution', input.executionCommand],
    ['settlement', input.settlementCommand],
    ['history', input.historyCommand]
  ];
}

function paymentApprovalLines(input: {
  approval: PaymentRequestApprovalView;
  nextCommand: string | null;
}): Array<[string, string]> {
  const lines: Array<[string, string]> = [
    ['request', input.approval.requestId],
    ['wallet', input.approval.walletName],
    ['chain', `${input.approval.chain} (${input.approval.chainId})`],
    ['status', input.approval.settlementStatus],
    ['lifecycle', input.approval.lifecycleState],
    ['wallet state', input.approval.walletState],
    ['approval state', input.approval.approvalState],
    ['approval ready', input.approval.approvalReady ? 'yes' : 'no'],
    ['local signer', input.approval.localExecutionReady ? 'present' : 'missing'],
    ['orchestration', input.approval.orchestrationStatus],
    ['next action', input.approval.recommendedAction],
    ...(input.nextCommand ? ([['next', input.nextCommand]] as Array<[string, string]>) : []),
    ['inspect', buildPaymentInspectRecommendedCommand(input.approval.requestId)],
    ['payment next', buildPaymentNextRecommendedCommand(input.approval.requestId)],
    ['history', buildPaymentHistoryRecommendedCommand(input.approval.requestId)]
  ];

  if (input.approval.sessionExpiresAt) {
    lines.push(['session expires', input.approval.sessionExpiresAt]);
  }
  if (input.approval.localExecutionSignerType) {
    lines.push(['signer type', input.approval.localExecutionSignerType]);
  }
  for (const note of input.approval.notes) {
    lines.push(['note', note]);
  }

  return lines;
}

function paymentApprovalSyncLines(input: {
  approval: PaymentRequestApprovalView;
  sync: {
    attemptedAt: string;
    applied: boolean;
    action: 'none' | 'marked-ready' | 'marked-approval-pending';
    previousStatus: PaymentRequestStatus;
    nextStatus: PaymentRequestStatus;
    reason: string;
  };
  nextCommand: string | null;
}): Array<[string, string]> {
  return [
    ['request', input.approval.requestId],
    ['sync action', input.sync.action],
    ['applied', input.sync.applied ? 'yes' : 'no'],
    ['previous status', input.sync.previousStatus],
    ['next status', input.sync.nextStatus],
    ['attempted at', input.sync.attemptedAt],
    ['reason', input.sync.reason],
    ['wallet', input.approval.walletName],
    ['chain', `${input.approval.chain} (${input.approval.chainId})`],
    ['wallet state', input.approval.walletState],
    ['approval state', input.approval.approvalState],
    ['orchestration', input.approval.orchestrationStatus],
    ['next action', input.approval.recommendedAction],
    ...(input.nextCommand ? ([['next', input.nextCommand]] as Array<[string, string]>) : [])
  ];
}

function paymentIngressLines(input: {
  requestId: string;
  walletName: string;
  chain: string;
  chainId: number;
  settlementStatus: string;
  lifecycleState: string;
  action: string;
  surface: string;
  submissionState: string;
  ingressMode: string;
  acceptedAt: string;
  routeKind: string;
  nextCommand: string | null;
  inspectCommand: string;
  nextInspectCommand: string;
  historyCommand: string;
}): Array<[string, string]> {
  return [
    ['request', input.requestId],
    ['wallet', input.walletName],
    ['chain', `${input.chain} (${input.chainId})`],
    ['status', input.settlementStatus],
    ['lifecycle', input.lifecycleState],
    ['action', input.action],
    ['surface', input.surface],
    ['submission', input.submissionState],
    ['ingress mode', input.ingressMode],
    ['accepted at', input.acceptedAt],
    ['route', input.routeKind],
    ...(input.nextCommand ? ([['next', input.nextCommand]] as Array<[string, string]>) : []),
    ['inspect', input.inspectCommand],
    ['payment next', input.nextInspectCommand],
    ['history', input.historyCommand]
  ];
}

function paymentWorkspaceLines(
  workspace: PaymentRequestsWorkspaceView,
  workspaceCommand = buildDefaultPaymentWorkspaceCommand(),
  submitCommand = buildDefaultPaymentSubmitCommand(),
  approvalCommand = buildPaymentApprovalRecommendedCommand('<request-id>'),
  handoffCommand = buildPaymentHandoffRecommendedCommand('<request-id>'),
  feedCommand = buildPaymentFeedRecommendedCommand()
): Array<[string, string]> {
  const walletName = workspace.filters.walletName || 'main';
  const productLayer = buildAgentPayProductLayer('workspace');
  const integrationLayer = buildAgentPayIntegrationLayer();
  const lines: Array<[string, string]> = [
    ['surface', 'cross-request Agent Pay workspace'],
    [
      'use when',
      'request capture is no longer enough and you need one current operator view across requests'
    ],
    ['product stage', productLayer.stage],
    ['product claim', productLayer.productClaim],
    ['surface role', productLayer.surfaceRole],
    ['public shell', productLayer.publicShell],
    ['platform direction', productLayer.platformDirection],
    ['boundary', productLayer.boundary],
    ['integration stage', integrationLayer.stage],
    ['integration mode', integrationLayer.currentMode],
    ['integration proof', integrationLayer.currentProof],
    [
      'integration surfaces',
      `${integrationLayer.workbenchSurface} -> ${integrationLayer.singleRequestSurface} -> ${integrationLayer.batchSurface}`
    ],
    ['hosted direction', integrationLayer.nextHostedStep],
    ['integration boundary', integrationLayer.boundary],
    ['generated', workspace.generatedAt],
    ['source', workspace.source],
    ['submit', submitCommand || buildPaymentSubmitRecommendedCommand(walletName)],
    ['payment next', buildPaymentNextRecommendedCommand('<request-id>')],
    ['approval', approvalCommand],
    ['handoff', handoffCommand],
    ['requests', String(workspace.summary.totalRequests)],
    ['wallet groups', String(workspace.summary.distinctWalletCount)],
    ['actionable', String(workspace.summary.actionableRequests)],
    ['ready to execute', String(workspace.summary.readyToExecuteRequests)],
    ['approval blocked', String(workspace.summary.approvalBlockedRequests)],
    ['signer blocked', String(workspace.summary.signerBlockedRequests)],
    ['wallet link blocked', String(workspace.summary.walletLinkBlockedRequests)],
    ['awaiting confirmation', String(workspace.summary.awaitingConfirmationRequests)],
    ['retryable', String(workspace.summary.retryableRequests)],
    ['queue items', String(workspace.summary.queuedRequests)],
    ['feed items', String(workspace.summary.feedItems)],
    ['recent activity', String(workspace.summary.recentActivityCount)],
    ['workspace', workspaceCommand],
    ['dashboard', buildPaymentDashboardRecommendedCommand()],
    ['feed', feedCommand],
    ['queue', buildPaymentQueueRecommendedCommand()],
    ['report', buildPaymentReportRecommendedCommand()]
  ];

  if (workspace.filters.walletName) {
    lines.splice(2, 0, ['wallet filter', workspace.filters.walletName]);
  }
  if (workspace.filters.status) {
    lines.splice(workspace.filters.walletName ? 3 : 2, 0, [
      'status filter',
      workspace.filters.status
    ]);
  }
  if (workspace.summary.latestActivityAt) {
    lines.push(['latest activity', workspace.summary.latestActivityAt]);
  }

  for (const wallet of workspace.dashboard.wallets.slice(0, 3)) {
    lines.push([
      'wallet',
      `${wallet.walletName} actionable=${wallet.actionableRequests} next=${wallet.primaryNextAction} route=${wallet.primaryRouteKind}`
    ]);
  }

  for (const item of workspace.queue.items.slice(0, 3)) {
    lines.push([
      'queue item',
      `${item.descriptor.requestId} ${formatPaymentAsset(item.descriptor)} -> ${item.descriptor.payee.address} (${item.descriptor.payer.walletName})`
    ]);
    lines.push(['next action', `${item.next.recommendedAction} (${item.next.route.kind})`]);
  }

  for (const item of workspace.feed.items.slice(0, 3)) {
    lines.push([
      'feed item',
      `${item.requestId} ${item.handoff.intent.asset.amount} ${item.handoff.intent.asset.symbol || item.handoff.intent.asset.kind} -> ${item.handoff.intent.payee.address} (${item.walletName})`
    ]);
    lines.push(['feed next', `${item.nextAction} (${item.routeKind})`]);
  }

  return lines;
}

function buildDefaultPaymentWorkspaceCommand(): string {
  return buildPaymentWorkspaceRecommendedCommand();
}

function buildDefaultPaymentSubmitCommand(): string {
  return buildPaymentSubmitRecommendedCommand();
}

function buildPublishedWorkspacePayload(
  workspace: PaymentRequestsWorkspaceView
): {
  ok: true;
  productLayer: ReturnType<typeof buildAgentPayProductLayer>;
  integrationLayer: ReturnType<typeof buildAgentPayIntegrationLayer>;
  workspace: PaymentRequestsWorkspaceView;
  recommendedCommands: Record<string, string>;
} {
  const walletName = workspace.filters.walletName || 'main';
  return {
    ok: true,
    productLayer: buildAgentPayProductLayer('workspace'),
    integrationLayer: buildAgentPayIntegrationLayer(),
    workspace: {
      ...workspace,
      queue: {
        ...workspace.queue,
        items: workspace.queue.items.map((item) => ({
          descriptor: item.descriptor,
          executionPlan: buildPaymentExecutionPlanJson(item.executionPlan),
          next: item.next
        }))
      }
    },
    recommendedCommands: {
      workspace: buildPaymentWorkspaceRecommendedCommand(),
      approval: buildPaymentApprovalRecommendedCommand('<request-id>'),
      handoff: buildPaymentHandoffRecommendedCommand('<request-id>'),
      feed: buildPaymentFeedRecommendedCommand(),
      dashboard: buildPaymentDashboardRecommendedCommand(),
      queue: buildPaymentQueueRecommendedCommand(),
      report: buildPaymentReportRecommendedCommand(),
      submit: buildPaymentSubmitRecommendedCommand(walletName),
      next: buildPaymentNextRecommendedCommand('<request-id>'),
      publish: buildPaymentPublishRecommendedCommand(),
      serve: buildPaymentServeRecommendedCommand()
    }
  };
}

function buildPublishedFeedPayload(feed: PaymentRequestsFeedView): {
  ok: true;
  productLayer: ReturnType<typeof buildAgentPayProductLayer>;
  integrationLayer: ReturnType<typeof buildAgentPayIntegrationLayer>;
  feed: PaymentRequestsFeedView;
  recommendedCommands: Record<string, string>;
} {
  const walletName = feed.filters.walletName || 'main';
  return {
    ok: true,
    productLayer: buildAgentPayProductLayer('feed'),
    integrationLayer: buildAgentPayIntegrationLayer(),
    feed,
    recommendedCommands: {
      workspace: buildPaymentWorkspaceRecommendedCommand(),
      handoff: buildPaymentHandoffRecommendedCommand('<request-id>'),
      feed: buildPaymentFeedRecommendedCommand(),
      dashboard: buildPaymentDashboardRecommendedCommand(),
      queue: buildPaymentQueueRecommendedCommand(),
      report: buildPaymentReportRecommendedCommand(),
      submit: buildPaymentSubmitRecommendedCommand(walletName),
      publish: buildPaymentPublishRecommendedCommand(),
      serve: buildPaymentServeRecommendedCommand()
    }
  };
}

function buildPublishedHandoffPayload(input: {
  paymentRequest: PaymentRequestRecord;
  executionPlan: PaymentExecutionPlan;
  handoff: PaymentRequestHandoffView;
}): {
  ok: true;
  requestId: string;
  productLayer: ReturnType<typeof buildAgentPayProductLayer>;
  integrationLayer: ReturnType<typeof buildAgentPayIntegrationLayer>;
  handoff: PaymentRequestHandoffView;
  recommendedCommands: Record<string, string>;
} {
  return {
    ok: true,
    requestId: input.paymentRequest.requestId,
    productLayer: buildAgentPayProductLayer('handoff'),
    integrationLayer: buildAgentPayIntegrationLayer(),
    handoff: input.handoff,
    recommendedCommands: {
      ...buildPaymentRecommendedCommands(input.paymentRequest, input.executionPlan),
      publish: buildPaymentPublishRecommendedCommand(),
      serve: buildPaymentServeRecommendedCommand()
    }
  };
}

function buildWorkspaceSurfaceHelpText(options: {
  workspaceCommand: string;
  submitCommand: string;
  approvalCommand: string;
  handoffCommand: string;
  feedCommand: string;
  topLevel: boolean;
}): string {
  if (options.topLevel) {
    return [
      '',
      '  Public workspace shortcut:',
      '    Use this when you already know the current question is the cross-request Agent Pay workbench.',
      '    This is the top-level shortcut for `zk-agent payment workspace`.',
      '    Today this same workspace -> handoff -> feed chain already gives one operator-controlled external export path.',
      '    `zk-agent payment publish` now materializes that same workspace/feed/handoff bundle as a hostable static export.',
      '    `zk-agent payment serve` now turns that same bundle into the current operator-controlled hosted preview.',
      '    The next hosted step is to keep that served bundle stable behind one externally reachable operator URL without claiming a multi-tenant control plane yet.',
      '    Stay on `suite` when the question is broader than the Agent Pay workbench.',
      '    Stay on `payment next`, `approval`, or `handoff` when the question is still one request lifecycle.',
      '',
      '  Common commands:',
      `    ${options.workspaceCommand}`,
      `    ${options.submitCommand}`,
      '    zk-agent payment next --request-id <id>',
      `    ${options.approvalCommand}`,
      `    ${options.handoffCommand}`,
      `    ${options.feedCommand}`
    ].join('\n');
  }

  return [
    '',
      '  Product workspace surface:',
      '    Use this when you need one cross-request Agent Pay workspace instead of stitching dashboard, queue, report, and feed together manually.',
      '    Public shortcut: zk-agent workspace.',
      '    Shortest route into workspace: submit -> payment next -> approval -> workspace.',
      '    Today this same workspace -> handoff -> feed chain already gives one operator-controlled external export path.',
      '    `zk-agent payment publish` now materializes that same workspace/feed/handoff bundle as a hostable static export.',
      '    `zk-agent payment serve` now turns that same bundle into the current operator-controlled hosted preview.',
      '    The next hosted step is to keep that served bundle stable behind one externally reachable operator URL without claiming a multi-tenant control plane yet.',
      '    Stay on `dashboard`, `queue`, `report`, or `feed` only when the workspace question has already narrowed to one slice.',
      '    Stay on `payment next`, `payment approval`, or `payment handoff` when the question is still one request lifecycle.',
      '',
    '  Common commands:',
    `    ${options.workspaceCommand}`,
    `    ${options.submitCommand}`,
    '    zk-agent payment next --request-id <id>',
    '    zk-agent payment approval --request-id <id>',
    '    zk-agent payment handoff --request-id <id>',
    `    ${options.feedCommand}`
  ].join('\n');
}

function addWorkspaceSurfaceCommand(
  command: Command,
  options: {
    workspaceCommand: string;
    submitCommand: string;
    approvalCommand: string;
    handoffCommand: string;
    feedCommand: string;
    topLevel: boolean;
  }
): Command {
  return command
    .option('--wallet <name>', 'Optional payer wallet filter')
    .option(
      '--status <status>',
      'Optional status filter: draft, approval_pending, ready, paid, failed, expired, or cancelled'
    )
    .option('--queue-limit <count>', 'Optional maximum number of queue items to return')
    .option('--wallet-limit <count>', 'Optional maximum number of wallet summaries')
    .option('--activity-limit <count>', 'Optional recent-activity limit for the report/dashboard slices')
    .option('--feed-limit <count>', 'Optional maximum number of feed items to return')
    .addHelpText(
      'after',
      buildWorkspaceSurfaceHelpText({
        workspaceCommand: options.workspaceCommand,
        submitCommand: options.submitCommand,
        approvalCommand: options.approvalCommand,
        handoffCommand: options.handoffCommand,
        feedCommand: options.feedCommand,
        topLevel: options.topLevel
      })
    )
    .action(async (workspaceOptions: PaymentWorkspaceOptions) => {
      const statusFilter = workspaceOptions.status
        ? resolvePaymentStatus(workspaceOptions.status)
        : undefined;
      const queueLimit = resolvePositiveInteger(workspaceOptions.queueLimit, '--queue-limit');
      const walletLimit = resolvePositiveInteger(workspaceOptions.walletLimit, '--wallet-limit');
      const recentActivityLimit = resolvePositiveInteger(
        workspaceOptions.activityLimit,
        '--activity-limit'
      );
      const feedLimit = resolvePositiveInteger(workspaceOptions.feedLimit, '--feed-limit');
      const result = await buildStoredPaymentRequestsWorkspace({
        walletName: workspaceOptions.wallet,
        status: statusFilter,
        queueLimit,
        walletLimit,
        recentActivityLimit,
        feedLimit
      });

      const walletName = result.workspace.filters.walletName || 'main';
      const submitCommand = options.topLevel
        ? buildSubmitRecommendedCommand(walletName)
        : buildPaymentSubmitRecommendedCommand(walletName);
      const feedCommand = options.topLevel
        ? buildFeedRecommendedCommand()
        : buildPaymentFeedRecommendedCommand();

      printResult(
        paymentWorkspaceLines(
          result.workspace,
          options.workspaceCommand,
          submitCommand,
          options.topLevel
            ? buildApprovalRecommendedCommand('<request-id>')
            : buildPaymentApprovalRecommendedCommand('<request-id>'),
          options.topLevel
            ? buildHandoffRecommendedCommand('<request-id>')
            : buildPaymentHandoffRecommendedCommand('<request-id>'),
          feedCommand
        ),
        {
          ok: true,
          productLayer: buildAgentPayProductLayer('workspace'),
          integrationLayer: buildAgentPayIntegrationLayer(),
          workspace: {
            ...result.workspace,
            queue: {
              ...result.workspace.queue,
              items: result.workspace.queue.items.map((item) => ({
                descriptor: item.descriptor,
                executionPlan: buildPaymentExecutionPlanJson(item.executionPlan),
                next: item.next
              }))
            }
          },
          recommendedCommands: {
            workspace: options.workspaceCommand,
            ...(options.topLevel
              ? {
                  approval: buildApprovalRecommendedCommand('<request-id>'),
                  paymentApproval: buildPaymentApprovalRecommendedCommand('<request-id>'),
                  handoff: buildHandoffRecommendedCommand('<request-id>'),
                  paymentHandoff: buildPaymentHandoffRecommendedCommand('<request-id>'),
                  feed: buildFeedRecommendedCommand(),
                  paymentFeed: buildPaymentFeedRecommendedCommand(),
                  paymentSubmit: buildPaymentSubmitRecommendedCommand(walletName),
                  paymentWorkspace: buildPaymentWorkspaceRecommendedCommand()
                }
              : {
                  approval: buildPaymentApprovalRecommendedCommand('<request-id>'),
                  handoff: buildPaymentHandoffRecommendedCommand('<request-id>'),
                  feed: buildPaymentFeedRecommendedCommand()
                }),
            dashboard: buildPaymentDashboardRecommendedCommand(),
            queue: buildPaymentQueueRecommendedCommand(),
            report: buildPaymentReportRecommendedCommand(),
            submit: submitCommand,
            next: buildPaymentNextRecommendedCommand('<request-id>')
          }
        }
      );
    });
}

export function createWorkspaceCommand(): Command {
  return addWorkspaceSurfaceCommand(
    new Command('workspace').description(
      'Open the current Agent Pay workbench anchor as a top-level public shortcut'
    ),
    {
      workspaceCommand: buildWorkspaceRecommendedCommand(),
      submitCommand: buildSubmitRecommendedCommand(),
      approvalCommand: buildApprovalRecommendedCommand('<request-id>'),
      handoffCommand: buildHandoffRecommendedCommand('<request-id>'),
      feedCommand: buildFeedRecommendedCommand(),
      topLevel: true
    }
  );
}

function buildSubmitSurfaceHelpText(options: {
  submitCommand: string;
  handoffCommand: string;
  feedCommand: string;
  topLevel: boolean;
}): string {
  if (options.topLevel) {
    return [
      '',
      '  Public submit shortcut:',
      '    Use this when execution is no longer the whole story and you want the shortest Agent Pay ingress path.',
      '    This is the top-level shortcut for `zk-agent payment submit`.',
      '    Stay on `pay` when the question is simply "send value now".',
      '    Stay on `workspace` when the current question is already the cross-request Agent Pay workbench.',
      '',
      '  Common commands:',
      `    ${options.submitCommand}`,
      '    zk-agent payment next --request-id <id>',
      '    zk-agent approval --request-id <id>',
      '    zk-agent workspace',
      `    ${options.handoffCommand}`,
      `    ${options.feedCommand}`
    ].join('\n');
  }

  return [
    '',
    '  Compact ingress surface:',
    '    Use this when you need one local-first Agent Pay request before moving to next, approval, workspace, handoff, or feed.',
    '    Public shortcut: zk-agent submit.',
    '    Stay on `payment create` only when you need the lower-level local record primitive.',
    '    Stay on `pay` when the question is simply "send value now".',
    '',
    '  Common commands:',
    `    ${options.submitCommand}`,
    '    zk-agent payment next --request-id <id>',
    '    zk-agent payment approval --request-id <id>',
    '    zk-agent workspace',
    '    zk-agent payment handoff --request-id <id>',
    `    ${options.feedCommand}`
  ].join('\n');
}

async function executePaymentSubmitSurface(
  options: PaymentSubmitOptions,
  topLevel: boolean
) {
  const input = await resolvePaymentCreateInput(options);
  const result = await submitStoredPaymentRequest(input);
  const nextCommand = buildPaymentNextCommand(result.next, result.executionPlan);
  const walletName = result.ingress.walletName;

  printResult(
    paymentIngressLines({
      requestId: result.ingress.requestId,
      walletName,
      chain: result.ingress.chain,
      chainId: result.ingress.chainId,
      settlementStatus: result.ingress.settlementStatus,
      lifecycleState: result.ingress.lifecycleState,
      action: result.ingress.action,
      surface: result.ingress.surface,
      submissionState: result.ingress.submissionState,
      ingressMode: result.ingress.ingressMode,
      acceptedAt: result.ingress.acceptedAt,
      routeKind: result.ingress.route.kind,
      nextCommand,
      inspectCommand: buildPaymentInspectRecommendedCommand(result.ingress.requestId),
      nextInspectCommand: buildPaymentNextRecommendedCommand(result.ingress.requestId),
      historyCommand: buildPaymentHistoryRecommendedCommand(result.ingress.requestId)
    }),
    {
      ok: true,
      requestId: result.ingress.requestId,
      ingress: result.ingress,
      next: result.next,
      nextCommand,
      recommendedCommands: {
        ...buildPaymentRecommendedCommands(result.paymentRequest, result.executionPlan, {
          topLevel
        })
      }
    }
  );
}

function addSubmitSurfaceCommand(
  command: Command,
  options: {
    submitCommand: string;
    handoffCommand: string;
    feedCommand: string;
    topLevel: boolean;
  }
): Command {
  return command
    .option('--wallet <name>', 'Stored payer wallet name', 'main')
    .requiredOption('--to <address>', 'Payee address')
    .requiredOption('--amount <value>', 'Amount in human-readable units')
    .option('--token <address>', 'ERC-20 token contract address')
    .option('--symbol <symbol>', 'ERC-20 token symbol for registry-backed resolution')
    .option('--decimals <value>', 'ERC-20 token decimals when registry metadata is unavailable')
    .option('--payee-name <name>', 'Optional payee display name')
    .option('--payer-name <name>', 'Optional payer display name')
    .option('--description <text>', 'Short payment description')
    .option('--memo <text>', 'Optional memo or invoice reference')
    .option('--metadata <key=value>', 'Additional payment metadata', collectRepeatedString, [])
    .option('--paymaster-mode <mode>', 'Optional execution preference: none, sponsored, or approval-based')
    .option(
      '--status <status>',
      'Initial local payment status: draft, approval_pending, ready, paid, failed, expired, or cancelled'
    )
    .option('--request-id <id>', 'Optional explicit payment request id')
    .addHelpText(
      'after',
      buildSubmitSurfaceHelpText({
        submitCommand: options.submitCommand,
        handoffCommand: options.handoffCommand,
        feedCommand: options.feedCommand,
        topLevel: options.topLevel
      })
    )
    .action(async (submitOptions: PaymentSubmitOptions) => {
      await executePaymentSubmitSurface(
        submitOptions,
        options.topLevel
      );
    });
}

export function createSubmitCommand(): Command {
  return addSubmitSurfaceCommand(
    new Command('submit').description(
      'Public shortcut for the compact Agent Pay ingress path'
    ),
    {
      submitCommand: buildSubmitRecommendedCommand(),
      handoffCommand: buildHandoffRecommendedCommand('<request-id>'),
      feedCommand: buildFeedRecommendedCommand(),
      topLevel: true
    }
  );
}

function paymentDashboardLines(
  dashboard: PaymentRequestsDashboardView
): Array<[string, string]> {
  const lines: Array<[string, string]> = [
    ['generated', dashboard.generatedAt],
    ['requests', String(dashboard.summary.totalRequests)],
    ['wallet groups', String(dashboard.summary.distinctWalletCount)],
    ['actionable', String(dashboard.summary.actionableRequests)],
    ['ready to execute', String(dashboard.summary.readyToExecuteRequests)],
    ['approval blocked', String(dashboard.summary.approvalBlockedRequests)],
    ['signer blocked', String(dashboard.summary.signerBlockedRequests)],
    ['wallet link blocked', String(dashboard.summary.walletLinkBlockedRequests)],
    ['awaiting confirmation', String(dashboard.summary.awaitingConfirmationRequests)],
    ['retryable', String(dashboard.summary.retryableRequests)],
    ['queue shown', String(dashboard.queue.length)],
    ['wallets shown', String(dashboard.wallets.length)],
    ['workspace', buildPaymentWorkspaceRecommendedCommand()],
    ['dashboard', buildPaymentDashboardRecommendedCommand()],
    ['feed', buildPaymentFeedRecommendedCommand()],
    ['queue', buildPaymentQueueRecommendedCommand()],
    ['report', buildPaymentReportRecommendedCommand()]
  ];

  if (dashboard.filters.walletName) {
    lines.splice(1, 0, ['wallet filter', dashboard.filters.walletName]);
  }
  if (dashboard.filters.status) {
    lines.splice(dashboard.filters.walletName ? 2 : 1, 0, [
      'status filter',
      dashboard.filters.status
    ]);
  }
  if (dashboard.summary.latestActivityAt) {
    lines.push(['latest activity', dashboard.summary.latestActivityAt]);
  }

  for (const wallet of dashboard.wallets.slice(0, 3)) {
    lines.push([
      'wallet',
      `${wallet.walletName} actionable=${wallet.actionableRequests} next=${wallet.primaryNextAction} route=${wallet.primaryRouteKind}`
    ]);
  }

  for (const item of dashboard.queue.slice(0, 5)) {
    lines.push([
      'queue item',
      `${item.requestId} ${item.amount} ${item.symbol || item.assetKind} -> ${item.payeeAddress} (${item.walletName})`
    ]);
    lines.push(['next action', `${item.nextAction} (${item.routeKind})`]);
  }

  for (const event of dashboard.recentActivity.slice(0, 3)) {
    lines.push([
      'activity',
      `${event.at} ${event.type} ${event.requestId} ${event.status} (${event.walletName})`
    ]);
  }

  return lines;
}

function paymentFeedLines(
  feed: PaymentRequestsFeedView,
  options: {
    workspaceCommand?: string;
    feedCommand?: string;
  } = {}
): Array<[string, string]> {
  const productLayer = buildAgentPayProductLayer('feed');
  const integrationLayer = buildAgentPayIntegrationLayer();
  const workspaceCommand = options.workspaceCommand ?? buildPaymentWorkspaceRecommendedCommand();
  const feedCommand = options.feedCommand ?? buildPaymentFeedRecommendedCommand();
  const lines: Array<[string, string]> = [
    ['product stage', productLayer.stage],
    ['product claim', productLayer.productClaim],
    ['surface role', productLayer.surfaceRole],
    ['platform direction', productLayer.platformDirection],
    ['boundary', productLayer.boundary],
    ['integration stage', integrationLayer.stage],
    ['integration mode', integrationLayer.currentMode],
    ['integration proof', integrationLayer.currentProof],
    [
      'integration surfaces',
      `${integrationLayer.workbenchSurface} -> ${integrationLayer.singleRequestSurface} -> ${integrationLayer.batchSurface}`
    ],
    ['hosted direction', integrationLayer.nextHostedStep],
    ['integration boundary', integrationLayer.boundary],
    ['generated', feed.generatedAt],
    ['source', feed.source],
    ['requests', String(feed.summary.totalRequests)],
    ['wallet groups', String(feed.summary.distinctWalletCount)],
    ['actionable', String(feed.summary.actionableRequests)],
    ['ready to execute', String(feed.summary.readyToExecuteRequests)],
    ['approval blocked', String(feed.summary.approvalBlockedRequests)],
    ['signer blocked', String(feed.summary.signerBlockedRequests)],
    ['wallet link blocked', String(feed.summary.walletLinkBlockedRequests)],
    ['awaiting confirmation', String(feed.summary.awaitingConfirmationRequests)],
    ['retryable', String(feed.summary.retryableRequests)],
    ['items shown', String(feed.items.length)],
    ['workspace', workspaceCommand],
    ['feed', feedCommand],
    ['dashboard', buildPaymentDashboardRecommendedCommand()],
    ['queue', buildPaymentQueueRecommendedCommand()],
    ['report', buildPaymentReportRecommendedCommand()]
  ];

  if (feed.filters.walletName) {
    lines.splice(2, 0, ['wallet filter', feed.filters.walletName]);
  }
  if (feed.filters.status) {
    lines.splice(feed.filters.walletName ? 3 : 2, 0, ['status filter', feed.filters.status]);
  }
  if (feed.summary.latestActivityAt) {
    lines.push(['latest activity', feed.summary.latestActivityAt]);
  }

  for (const item of feed.items.slice(0, 5)) {
    lines.push([
      'feed item',
      `${item.requestId} ${item.handoff.intent.asset.amount} ${item.handoff.intent.asset.symbol || item.handoff.intent.asset.kind} -> ${item.handoff.intent.payee.address} (${item.walletName})`
    ]);
    lines.push(['next action', `${item.nextAction} (${item.routeKind})`]);
  }

  return lines;
}

function buildFeedSurfaceHelpText(options: {
  feedCommand: string;
  workspaceCommand: string;
  handoffCommand: string;
  submitCommand: string;
  topLevel: boolean;
}): string {
  if (options.topLevel) {
    return [
      '',
      '  Public feed shortcut:',
      '    Use this when the current question is already the integration-ready cross-request Agent Pay export.',
      '    This is the top-level shortcut for `zk-agent payment feed`.',
      '    This already works as the current operator-controlled external export proof on the same runtime or host.',
      '    `zk-agent payment publish` now snapshots the same feed/handoff bundle as a hostable static export.',
      '    `zk-agent payment serve` now turns that same bundle into the current operator-controlled hosted preview.',
      '    The next hosted step is to keep that served bundle stable behind one externally reachable operator URL before claiming a control plane.',
      '    Stay on `workspace` when you still need the broader cross-request Agent Pay workbench.',
      '    Stay on `handoff` when the current question is still one single-request export.',
      '',
      '  Common commands:',
      `    ${options.feedCommand}`,
      `    ${options.workspaceCommand}`,
      `    ${options.handoffCommand}`,
      '    zk-agent payment dashboard',
      '    zk-agent payment queue',
      '    zk-agent payment report',
      `    ${options.submitCommand}`
    ].join('\n');
  }

  return [
    '',
    '  Integration-ready feed surface:',
    '    Use this when you need the stable cross-request Agent Pay batch export for dashboards, agents, or backend ingestion.',
    '    Public shortcut: zk-agent feed.',
    '    This already works as the current operator-controlled external export proof on the same runtime or host.',
    '    `zk-agent payment publish` now snapshots the same feed/handoff bundle as a hostable static export.',
    '    `zk-agent payment serve` now turns that same bundle into the current operator-controlled hosted preview.',
    '    The next hosted step is to keep that served bundle stable behind one externally reachable operator URL before claiming a control plane.',
    '    Stay on `payment workspace` when you still need the broader cross-request workbench first.',
    '    Stay on `payment handoff` when the current question is still one single-request export.',
    '',
    '  Common commands:',
    `    ${options.feedCommand}`,
    `    ${options.workspaceCommand}`,
    '    zk-agent payment handoff --request-id <id>',
    '    zk-agent payment dashboard',
    '    zk-agent payment queue',
    '    zk-agent payment report',
    `    ${options.submitCommand}`
  ].join('\n');
}

function addFeedSurfaceCommand(
  command: Command,
  options: {
    feedCommand: string;
    workspaceCommand: string;
    handoffCommand: string;
    submitCommand: string;
    topLevel: boolean;
  }
): Command {
  return command
    .option('--wallet <name>', 'Optional payer wallet filter')
    .option(
      '--status <status>',
      'Optional status filter: draft, approval_pending, ready, paid, failed, expired, or cancelled'
    )
    .option('--limit <count>', 'Optional maximum number of feed items to return')
    .addHelpText(
      'after',
      buildFeedSurfaceHelpText({
        feedCommand: options.feedCommand,
        workspaceCommand: options.workspaceCommand,
        handoffCommand: options.handoffCommand,
        submitCommand: options.submitCommand,
        topLevel: options.topLevel
      })
    )
    .action(async (feedOptions: PaymentFeedOptions) => {
      const statusFilter = feedOptions.status ? resolvePaymentStatus(feedOptions.status) : undefined;
      const limit = resolvePositiveInteger(feedOptions.limit, '--limit');
      const result = await buildStoredPaymentRequestsFeed({
        walletName: feedOptions.wallet,
        status: statusFilter,
        limit
      });
      const walletName = result.feed.filters.walletName || 'main';
      const workspaceCommand = options.topLevel
        ? buildWorkspaceRecommendedCommand()
        : buildPaymentWorkspaceRecommendedCommand();
      const feedCommand = options.topLevel
        ? buildFeedRecommendedCommand()
        : buildPaymentFeedRecommendedCommand();
      const submitCommand = options.topLevel
        ? buildSubmitRecommendedCommand(walletName)
        : buildPaymentSubmitRecommendedCommand(walletName);

      printResult(
        paymentFeedLines(result.feed, { workspaceCommand, feedCommand }),
        {
          ok: true,
          productLayer: buildAgentPayProductLayer('feed'),
          integrationLayer: buildAgentPayIntegrationLayer(),
          feed: result.feed,
          recommendedCommands: {
            workspace: workspaceCommand,
            ...(options.topLevel
              ? {
                  handoff: buildHandoffRecommendedCommand('<request-id>'),
                  paymentHandoff: buildPaymentHandoffRecommendedCommand('<request-id>'),
                  feed: buildFeedRecommendedCommand(),
                  paymentFeed: buildPaymentFeedRecommendedCommand(),
                  paymentWorkspace: buildPaymentWorkspaceRecommendedCommand(),
                  paymentSubmit: buildPaymentSubmitRecommendedCommand(walletName)
                }
              : {
                  feed: buildPaymentFeedRecommendedCommand()
                }),
            dashboard: buildPaymentDashboardRecommendedCommand(),
            queue: buildPaymentQueueRecommendedCommand(),
            report: buildPaymentReportRecommendedCommand(),
            submit: submitCommand
          }
        }
      );
    });
}

export function createFeedCommand(): Command {
  return addFeedSurfaceCommand(
    new Command('feed').description(
      'Public shortcut for the integration-ready cross-request Agent Pay feed export'
    ),
    {
      feedCommand: buildFeedRecommendedCommand(),
      workspaceCommand: buildWorkspaceRecommendedCommand(),
      handoffCommand: buildHandoffRecommendedCommand('<request-id>'),
      submitCommand: buildSubmitRecommendedCommand(),
      topLevel: true
    }
  );
}

function buildHandoffSurfaceHelpText(options: {
  handoffCommand: string;
  workspaceCommand: string;
  feedCommand: string;
  topLevel: boolean;
}): string {
  if (options.topLevel) {
    return [
      '',
      '  Public handoff shortcut:',
      '    Use this when the current question is already the stable single-request Agent Pay export.',
      '    This is the top-level shortcut for `zk-agent payment handoff`.',
      '    This is already the single-request export proof for the current operator-controlled hosted direction.',
      '    `zk-agent payment publish` now snapshots this handoff alongside workspace/feed as a hostable static export bundle.',
      '    `zk-agent payment serve` now turns that same bundle into the current operator-controlled hosted preview.',
      '    The next hosted step is to keep that served bundle stable behind one externally reachable operator URL before claiming a control plane.',
      '    Stay on `workspace` when you still need the broader cross-request Agent Pay workbench.',
      '    Stay on `feed` when the current question has already widened to the cross-request batch export.',
      '',
      '  Common commands:',
      `    ${options.handoffCommand}`,
      `    ${options.workspaceCommand}`,
      `    ${options.feedCommand}`,
      '    zk-agent payment inspect --request-id <id>',
      '    zk-agent payment parties --request-id <id>',
      '    zk-agent payment share --request-id <id>',
      '    zk-agent payment settlement --request-id <id>'
    ].join('\n');
  }

  return [
    '',
    '  Integration-ready handoff surface:',
    '    Use this when you need one stable local-first Agent Pay export bundle for an external dashboard, agent, or backend.',
    '    Public shortcut: zk-agent handoff.',
    '    This is already the single-request export proof for the current operator-controlled hosted direction.',
    '    `zk-agent payment publish` now snapshots this handoff alongside workspace/feed as a hostable static export bundle.',
    '    `zk-agent payment serve` now turns that same bundle into the current operator-controlled hosted preview.',
    '    The next hosted step is to keep that served bundle stable behind one externally reachable operator URL before claiming a control plane.',
    '    Stay on `payment inspect` when you still need the broader single-request aggregate view.',
    '    Stay on `payment share` or `payment parties` when the question has already narrowed to one projection.',
    '',
    '  Common commands:',
    `    ${options.handoffCommand}`,
    '    zk-agent payment inspect --request-id <id>',
    '    zk-agent payment parties --request-id <id>',
    '    zk-agent payment share --request-id <id>',
    '    zk-agent payment settlement --request-id <id>',
    `    ${options.workspaceCommand}`,
    `    ${options.feedCommand}`
  ].join('\n');
}

async function executePaymentHandoffSurface(
  requestId: string,
  topLevel: boolean
): Promise<void> {
  const result = await getStoredPaymentRequestHandoff(requestId);

  printResult(
    paymentHandoffLines(
      result.handoff,
      buildPaymentInspectRecommendedCommand(result.paymentRequest.requestId),
      buildPaymentPartiesRecommendedCommand(result.paymentRequest.requestId),
      buildPaymentShareRecommendedCommand(result.paymentRequest.requestId),
      buildPaymentSettlementRecommendedCommand(result.paymentRequest.requestId)
    ),
    {
      ok: true,
      requestId: result.paymentRequest.requestId,
      productLayer: buildAgentPayProductLayer('handoff'),
      integrationLayer: buildAgentPayIntegrationLayer(),
      handoff: result.handoff,
      recommendedCommands: buildPaymentRecommendedCommands(
        result.paymentRequest,
        result.executionPlan,
        { topLevel }
      )
    }
  );
}

function addHandoffSurfaceCommand(
  command: Command,
  options: {
    handoffCommand: string;
    workspaceCommand: string;
    feedCommand: string;
    topLevel: boolean;
  }
): Command {
  return command
    .requiredOption('--request-id <id>', 'Stored payment request id')
    .addHelpText(
      'after',
      buildHandoffSurfaceHelpText({
        handoffCommand: options.handoffCommand,
        workspaceCommand: options.workspaceCommand,
        feedCommand: options.feedCommand,
        topLevel: options.topLevel
      })
    )
    .action(async (optionsWithRequest: PaymentHandoffOptions) => {
      await executePaymentHandoffSurface(optionsWithRequest.requestId, options.topLevel);
    });
}

export function createHandoffCommand(): Command {
  return addHandoffSurfaceCommand(
    new Command('handoff').description(
      'Public shortcut for the stable single-request Agent Pay export bundle'
    ),
    {
      handoffCommand: buildHandoffRecommendedCommand('<request-id>'),
      workspaceCommand: buildWorkspaceRecommendedCommand(),
      feedCommand: buildFeedRecommendedCommand(),
      topLevel: true
    }
  );
}

function buildApprovalSurfaceHelpText(options: {
  approvalCommand: string;
  topLevel: boolean;
}): string {
  if (options.topLevel) {
    return [
      '',
      '  Public approval shortcut:',
      '    Use this when the current question is approval readiness for one stored Agent Pay request.',
      '    This is the top-level shortcut for `zk-agent payment approval`.',
      '    Stay on `workspace` when the question has widened to the cross-request workbench.',
      '    Stay on `handoff` when you already need the stable single-request export bundle.',
      '',
      '  Common commands:',
      `    ${options.approvalCommand}`,
      '    zk-agent payment next --request-id <id>',
      '    zk-agent workspace',
      '    zk-agent handoff --request-id <id>',
      '    zk-agent payment sync-approval --request-id <id>'
    ].join('\n');
  }

  return [
    '',
    '  Approval readiness surface:',
    '    Use this when you need the request-linked wallet approval state before moving back to execution or export.',
    '    Public shortcut: zk-agent approval.',
    '    Stay on `payment sync-approval` when you want to reconcile the local request status with the current wallet approval state.',
    '',
    '  Common commands:',
    `    ${options.approvalCommand}`,
    '    zk-agent payment next --request-id <id>',
    '    zk-agent payment sync-approval --request-id <id>',
    '    zk-agent payment inspect --request-id <id>',
    '    zk-agent payment history --request-id <id>'
  ].join('\n');
}

async function executePaymentApprovalSurface(
  requestId: string,
  topLevel: boolean
): Promise<void> {
  const result = await getStoredPaymentRequestApproval(requestId);
  const nextCommand = buildPaymentApprovalCommand(result.approval);

  printResult(
    paymentApprovalLines({
      approval: result.approval,
      nextCommand
    }),
    {
      ok: true,
      requestId: result.paymentRequest.requestId,
      approval: result.approval,
      nextCommand,
      recommendedCommands: buildPaymentRecommendedCommands(
        result.paymentRequest,
        result.executionPlan,
        { topLevel }
      )
    }
  );
}

function addApprovalSurfaceCommand(
  command: Command,
  options: {
    approvalCommand: string;
    topLevel: boolean;
  }
): Command {
  return command
    .requiredOption('--request-id <id>', 'Stored payment request id')
    .addHelpText(
      'after',
      buildApprovalSurfaceHelpText({
        approvalCommand: options.approvalCommand,
        topLevel: options.topLevel
      })
    )
    .action(async (approvalOptions: PaymentApprovalOptions) => {
      await executePaymentApprovalSurface(approvalOptions.requestId, options.topLevel);
    });
}

export function createApprovalCommand(): Command {
  return addApprovalSurfaceCommand(
    new Command('approval').description(
      'Public shortcut for approval readiness on one stored Agent Pay request'
    ),
    {
      approvalCommand: buildApprovalRecommendedCommand('<request-id>'),
      topLevel: true
    }
  );
}

function paymentReportLines(report: PaymentRequestsReportView): Array<[string, string]> {
  const lines: Array<[string, string]> = [
    ['generated', report.generatedAt],
    ['requests', String(report.summary.totalRequests)],
    ['wallet groups', String(report.summary.distinctWalletCount)],
    ['open', String(report.summary.openRequests)],
    ['blocked', String(report.summary.blockedRequests)],
    ['completed', String(report.summary.completedRequests)],
    ['failed', String(report.summary.failedRequests)],
    ['expired', String(report.summary.expiredRequests)],
    ['cancelled', String(report.summary.cancelledRequests)],
    ['history events', String(report.summary.historyEventCount)],
    ['workspace', buildPaymentWorkspaceRecommendedCommand()],
    ['queue', buildPaymentQueueRecommendedCommand()],
    ['report', buildPaymentReportRecommendedCommand()],
    ['list', buildPaymentListRecommendedCommand()]
  ];

  if (report.filters.walletName) {
    lines.splice(1, 0, ['wallet filter', report.filters.walletName]);
  }
  if (report.filters.status) {
    lines.splice(report.filters.walletName ? 2 : 1, 0, ['status filter', report.filters.status]);
  }
  if (report.summary.latestActivityAt) {
    lines.push(['latest activity', report.summary.latestActivityAt]);
  }

  const statusCounts = formatPaymentReportCountLine({
    label: 'status counts',
    counts: report.countsByStatus,
    valueKey: 'status'
  });
  if (statusCounts) lines.push(['status counts', statusCounts]);

  const lifecycleCounts = formatPaymentReportCountLine({
    label: 'lifecycle counts',
    counts: report.countsByLifecycle,
    valueKey: 'lifecycleState'
  });
  if (lifecycleCounts) lines.push(['lifecycle counts', lifecycleCounts]);

  const surfaceCounts = formatPaymentReportCountLine({
    label: 'surface counts',
    counts: report.countsBySurface,
    valueKey: 'surface'
  });
  if (surfaceCounts) lines.push(['surface counts', surfaceCounts]);

  const paymasterCounts = formatPaymentReportCountLine({
    label: 'paymaster counts',
    counts: report.countsByPaymasterMode,
    valueKey: 'paymasterMode'
  });
  if (paymasterCounts) lines.push(['paymaster counts', paymasterCounts]);

  const nextActionCounts = formatPaymentReportCountLine({
    label: 'next action counts',
    counts: report.countsByNextAction,
    valueKey: 'recommendedAction'
  });
  if (nextActionCounts) lines.push(['next action counts', nextActionCounts]);

  const routeKindCounts = formatPaymentReportCountLine({
    label: 'route counts',
    counts: report.countsByRouteKind,
    valueKey: 'routeKind'
  });
  if (routeKindCounts) lines.push(['route counts', routeKindCounts]);

  for (const wallet of report.wallets.slice(0, 3)) {
    lines.push([
      'wallet',
      `${wallet.walletName} ${wallet.requestCount} requests open=${wallet.openRequests} failed=${wallet.failedRequests} blocked=${wallet.blockedRequests}`
    ]);
  }

  for (const request of report.requests.slice(0, 5)) {
    lines.push([
      'request',
      `${request.requestId} ${request.settlementStatus} ${request.amount} ${request.symbol || request.assetKind} -> ${request.payeeAddress} (${request.walletName})`
    ]);
    lines.push(['next action', `${request.nextAction} (${request.routeKind})`]);
  }

  for (const event of report.recentActivity) {
    lines.push([
      'activity',
      `${event.at} ${event.type} ${event.requestId} ${event.status} (${event.walletName})`
    ]);
  }

  return lines;
}

function paymentQueueLines(queue: PaymentRequestsQueueView): Array<[string, string]> {
  const lines: Array<[string, string]> = [
    ['generated', queue.generatedAt],
    ['items', String(queue.count)],
    ['workspace', buildPaymentWorkspaceRecommendedCommand()],
    ['queue', buildPaymentQueueRecommendedCommand()],
    ['report', buildPaymentReportRecommendedCommand()],
    ['list', buildPaymentListRecommendedCommand()]
  ];

  if (queue.filters.walletName) {
    lines.splice(1, 0, ['wallet filter', queue.filters.walletName]);
  }
  if (queue.filters.status) {
    lines.splice(queue.filters.walletName ? 2 : 1, 0, ['status filter', queue.filters.status]);
  }
  if (queue.filters.limit !== null) {
    lines.splice(
      queue.filters.walletName && queue.filters.status
        ? 3
        : queue.filters.walletName || queue.filters.status
          ? 2
          : 1,
      0,
      ['limit', String(queue.filters.limit)]
    );
  }

  if (queue.items.length === 0) {
    lines.push(['status', 'No matching payment requests']);
    return lines;
  }

  for (const item of queue.items) {
    const nextCommand = buildPaymentNextCommand(item.next, item.executionPlan);

    lines.push([
      'request',
      `${item.descriptor.requestId} ${formatPaymentAsset(item.descriptor)} -> ${item.descriptor.payee.address} (${item.descriptor.payer.walletName})`
    ]);
    lines.push(['next action', item.next.recommendedAction]);
    lines.push(['route', item.next.route.kind]);
    if (nextCommand) {
      lines.push(['next', nextCommand]);
    }
  }

  return lines;
}

function buildPaymentExecutionPlanJson(plan: PaymentExecutionPlan) {
  return {
    ...plan,
    command: buildPaymentExecuteCommand(plan)
  };
}

async function resolvePaymentCreateInput(
  options: PaymentCreateOptions
): Promise<CreateStoredPaymentRequestInput> {
  const wallet = await loadWalletSession(options.wallet);
  if (!wallet) {
    throw new AgentError('PAYMENT_WALLET_NOT_FOUND', `Wallet not found: ${options.wallet}`);
  }
  if (!wallet.walletId) {
    throw new AgentError(
      'WALLET_ID_MISSING',
      `Wallet ${wallet.walletName} is missing a stable walletId. Re-save or reapprove the wallet session before creating a payment request.`
    );
  }

  const paymasterMode =
    resolvePaymasterMode(options.paymasterMode) ?? wallet.paymasterMode ?? 'none';
  const status = resolvePaymentStatus(options.status);
  const metadata = parseMetadataEntries(options.metadata);
  const requestId = buildPaymentRequestId(options.requestId);
  const hasTokenInput = Boolean(options.token?.trim() || options.symbol?.trim());
  const asset = hasTokenInput
    ? await resolveRequiredTokenInput({
        tokenAddress: options.token,
        symbol: options.symbol,
        decimals: options.decimals,
        chain: wallet.chain,
        tokenOptionLabel: '--token',
        symbolOptionLabel: '--symbol',
        decimalsOptionLabel: '--decimals'
      }).then((token) => ({
        kind: 'erc20' as const,
        amount: options.amount,
        tokenAddress: token.address,
        decimals: token.decimals,
        symbol: token.symbol
      }))
    : ({
        kind: 'native' as const,
        amount: options.amount
      });

  return {
    requestId,
    walletId: wallet.walletId,
    walletName: wallet.walletName,
    walletAddress: wallet.walletAddress,
    chain: wallet.chain,
    chainId: wallet.chainId,
    payerName: options.payerName,
    payeeAddress: options.to,
    payeeName: options.payeeName,
    asset,
    description: options.description,
    memo: options.memo,
    metadata,
    paymasterMode,
    status
  };
}

function buildPaymentListSummary(record: PaymentRequestRecord): string {
  return `${record.requestId} ${record.settlement.status} ${formatPaymentAsset(record)} -> ${record.payee.address} (${record.walletName})`;
}

export function createPaymentCommand(): Command {
  const payment = new Command('payment').description(
    'Capture and operate local-first Agent Pay requests around the direct execution-layer workflow and send commands'
  );

  payment.addHelpText(
    'after',
    [
      '',
      '  Agent Pay public shell:',
      '    `submit`: capture one request through the compact local-first ingress surface.',
      '    `workspace`: review the cross-request operator view.',
      '    `handoff`: export one stable single-request integration bundle.',
      '    `feed`: export the stable cross-request batch view.',
      '    `publish`: materialize the same stable workspace/feed/handoff bundle as a hostable static export.',
      '    `serve`: host that same bundle from one operator-controlled endpoint.',
      '    `verify-preview`: validate that one hosted preview URL still matches the current public export contract.',
      '    If you only remember one route: submit -> payment next -> approval -> workspace -> handoff -> feed.',
      '    Current public hosted proof: publish -> serve the same workspace/feed/handoff bundle behind one operator-controlled URL.',
      '',
      '  Payment request surface:',
      '    Use this layer when execution is not the whole story and you need request capture, follow-up, sharing, reporting, or approval repair around the write path.',
      '    Use `pay` when the wallet is ready and the goal is "send value now".',
      '    Use `payment` when you need a durable local request and follow-up surface before or after execution.',
      '    Use `suite` when wallet readiness is already clear but the question is still broader than one request surface.',
      '    `pay` is the public shortcut; `workflow pay` remains the scoped workflow form.',
      '    `payment` does not replace the write path; it surrounds `pay`, `workflow pay`, and `send-token` with request state, exports, and repair guidance.',
      '    `submit` is the compact ingress write surface; `create` remains the lower-level local record primitive.',
      '    `workspace` is the product-style cross-request workspace that packages dashboard, queue, report, and feed into one public surface.',
      '    `dashboard` is the cross-request dashboard summary above the local report and queue primitives.',
      '    `feed` is the integration-ready cross-request batch feed for external dashboards, agents, or backend ingestion.',
      '    `handoff` is the integration-ready single-request bundle for external dashboards, agents, or backend ingestion.',
      '    `parties` is the stable request parties model with separate local and share-safe payer views.',
      '    `share` is the payee-facing, share-safe request view that hides local wallet linkage and execution preferences.',
      '    `pay`, `workflow pay`, and `send-token` still execute the transfer; `payment` stores the request record and status lifecycle around them.',
      '',
      '  Fastest proof path:',
      '    zk-agent submit --wallet main --to <address> --amount <amount>',
      '    zk-agent payment next --request-id <id>',
      '    zk-agent approval --request-id <id>',
      '    zk-agent workspace',
      '    zk-agent handoff --request-id <id>',
      '    zk-agent feed',
      '    zk-agent payment publish --public-base-url <https-url>',
      '    zk-agent payment serve --public-origin <https-url>',
      '    zk-agent payment verify-preview --url <https-url>',
      '    This proves compact ingress -> wallet-aware follow-up -> approval readiness -> cross-request workspace -> integration-ready export.',
      '    `payment publish` turns those same exports into one static bundle that can be hosted by the operator.',
      '    `payment serve` turns that same bundle into the current operator-controlled hosted preview.',
      '    `payment verify-preview` validates that one hosted URL still exposes the same health/index/manifest/workspace/feed/handoff contract.',
      '    Together, publish -> serve -> verify-preview is the current public Agent Pay proof on the hosted-preview boundary.',
      '    The next hosted step is to keep that served bundle stable behind one externally reachable operator URL before claiming a multi-tenant control plane.',
      '',
      '  Public start here:',
      '    zk-agent submit --wallet main --to <address> --amount <amount>',
      '    zk-agent workspace',
      '    zk-agent handoff --request-id <id>',
      '    zk-agent feed',
      '    zk-agent payment publish --public-base-url <https-url>',
      '    zk-agent payment serve --public-origin <https-url>',
      '    zk-agent payment verify-preview --url <https-url>',
      '    zk-agent approval --request-id <id>',
      '    zk-agent payment next --request-id <id>',
      '',
      '  Operator views when the request layer gets broader:',
      '    zk-agent payment dashboard',
      '    zk-agent payment queue',
      '    zk-agent payment report',
      '    zk-agent payment publish',
      '    zk-agent payment serve',
      '    zk-agent payment verify-preview --url <https-url>',
      '    zk-agent payment sync-approval --request-id <id>',
      '    zk-agent payment inspect --request-id <id>',
      '    zk-agent payment parties --request-id <id>',
      '',
      '  Choose by question:',
      '    `submit`: I need to capture one payment request now.',
      '    `next` / `approval`: what is blocking this one request right now?',
      '    `workspace`: what is the current cross-request operator workspace?',
      '    `dashboard`: what is the current dashboard summary across requests?',
      '    `handoff`: what is the stable single-request integration bundle?',
      '    `feed`: what is the stable cross-request integration feed?',
      '    `publish`: what is the hostable static export bundle for the current Agent Pay surface?',
      '    `serve`: what is the operator-controlled hosted preview for the current Agent Pay surface?',
      '    `verify-preview`: does this hosted preview URL still match the current public contract?',
      '    `suite`: I still need the packaged catalog across requests, discovery, funding, paymaster, and remote recovery.',
      '',
      '  Deeper per-request reads and writes:',
      '    zk-agent payment create --wallet main --to <address> --amount <amount>',
      '    zk-agent payment show --request-id <id>',
      '    zk-agent payment intent --request-id <id>',
      '    zk-agent payment handoff --request-id <id>',
      '    zk-agent payment parties --request-id <id>',
      '    zk-agent payment describe --request-id <id>',
      '    zk-agent payment share --request-id <id>',
      '    zk-agent payment execution --request-id <id>',
      '    zk-agent payment quote --request-id <id>',
      '    zk-agent payment refresh-quote --request-id <id>',
      '    zk-agent payment settlement --request-id <id>',
      '    zk-agent payment reconcile --request-id <id> --status <status>',
      '    zk-agent payment history --request-id <id>',
      '    zk-agent payment set-status --request-id <id> --status approval_pending',
      '    zk-agent payment set-status --request-id <id> --status ready --tx-hash <tx-hash>',
      '    zk-agent payment set-status --request-id <id> --status paid --tx-hash <tx-hash>',
      '    zk-agent payment set-status --request-id <id> --status failed --note <reason>',
      '',
      '  ERC-20 request path:',
      '    zk-agent payment create --wallet main --to <address> --amount <amount> --symbol USDC',
      '',
      '  Stored request management:',
      '    zk-agent workspace',
      '    zk-agent payment dashboard',
      '    zk-agent feed',
      '    zk-agent payment queue',
      '    zk-agent payment report',
      '    zk-agent payment publish',
      '    zk-agent payment serve',
      '    zk-agent approval --request-id <id>',
      '    zk-agent payment sync-approval --request-id <id>',
      '    zk-agent payment list',
      '    zk-agent payment history --request-id <id>',
      '    zk-agent payment remove --request-id <id>'
    ].join('\n')
  );

  addSubmitSurfaceCommand(
    payment.command('submit').description(
      'Submit a local-first Agent Pay request through the compact ingress write surface'
    ),
    {
      submitCommand: buildPaymentSubmitRecommendedCommand(),
      handoffCommand: buildPaymentHandoffRecommendedCommand('<request-id>'),
      feedCommand: buildPaymentFeedRecommendedCommand(),
      topLevel: false
    }
  );

  payment
    .command('create')
    .description('Create a local payment request record for native value or an ERC-20 transfer')
    .option('--wallet <name>', 'Stored payer wallet name', 'main')
    .requiredOption('--to <address>', 'Payee address')
    .requiredOption('--amount <value>', 'Amount in human-readable units')
    .option('--token <address>', 'ERC-20 token contract address')
    .option('--symbol <symbol>', 'ERC-20 token symbol for registry-backed resolution')
    .option('--decimals <value>', 'ERC-20 token decimals when registry metadata is unavailable')
    .option('--payee-name <name>', 'Optional payee display name')
    .option('--payer-name <name>', 'Optional payer display name')
    .option('--description <text>', 'Short payment description')
    .option('--memo <text>', 'Optional memo or invoice reference')
    .option('--metadata <key=value>', 'Additional payment metadata', collectRepeatedString, [])
    .option('--paymaster-mode <mode>', 'Optional execution preference: none, sponsored, or approval-based')
    .option(
      '--status <status>',
      'Initial local payment status: draft, approval_pending, ready, paid, failed, expired, or cancelled'
    )
    .option('--request-id <id>', 'Optional explicit payment request id')
    .action(async (options: PaymentCreateOptions) => {
      const input = await resolvePaymentCreateInput(options);
      const result = await createStoredPaymentRequest(input);
      const nextCommand = buildPaymentNextCommand(result.next, result.executionPlan);

      printResult(
        [
          ...paymentRequestLines(result.paymentRequest, result.executionPlan),
          ...(nextCommand ? ([['next', nextCommand]] as Array<[string, string]>) : [])
        ],
        {
          ok: true,
          paymentRequest: result.paymentRequest,
          executionPlan: buildPaymentExecutionPlanJson(result.executionPlan),
          next: result.next,
          nextCommand,
          recommendedCommands: buildPaymentRecommendedCommands(
            result.paymentRequest,
            result.executionPlan
          )
        }
      );
    });

  payment
    .command('list')
    .description('List stored local payment request records')
    .option('--wallet <name>', 'Optional payer wallet filter')
    .option(
      '--status <status>',
      'Optional status filter: draft, approval_pending, ready, paid, failed, expired, or cancelled'
    )
    .action(async (options: PaymentListOptions) => {
      const statusFilter = options.status ? resolvePaymentStatus(options.status) : undefined;
      const requests = await listStoredPaymentRequests({
        walletName: options.wallet,
        status: statusFilter
      });

      printResult(
        requests.length > 0
          ? requests.flatMap((record) => [
              ['payment', buildPaymentListSummary(record)] as [string, string],
              ['show', buildPaymentShowRecommendedCommand(record.requestId)] as [string, string]
            ])
          : [
              ['status', 'No stored payment requests'],
              ['next', buildPaymentSubmitRecommendedCommand()]
            ],
        {
          ok: true,
          count: requests.length,
          filters: {
            walletName: options.wallet || null,
            status: statusFilter || null
          },
          requests,
          recommendedCommands:
            requests.length === 0
              ? {
                  submit: buildPaymentSubmitRecommendedCommand(),
                  create: 'zk-agent payment create --wallet main --to <address> --amount <amount>'
                }
              : {
                  list: buildPaymentListRecommendedCommand()
                }
        }
      );
    });

  payment.addCommand(
    addWorkspaceSurfaceCommand(
      new Command('workspace').description(
        'Build the product-style Agent Pay workspace that packages dashboard, queue, report, and feed'
      ),
      {
        workspaceCommand: buildPaymentWorkspaceRecommendedCommand(),
        submitCommand: buildPaymentSubmitRecommendedCommand(),
        approvalCommand: buildPaymentApprovalRecommendedCommand('<request-id>'),
        handoffCommand: buildPaymentHandoffRecommendedCommand('<request-id>'),
        feedCommand: buildPaymentFeedRecommendedCommand(),
        topLevel: false
      }
    )
  );

  payment
    .command('dashboard')
    .description(
      'Build the dashboard slice inside the cross-request Agent Pay workspace'
    )
    .option('--wallet <name>', 'Optional payer wallet filter')
    .option(
      '--status <status>',
      'Optional status filter: draft, approval_pending, ready, paid, failed, expired, or cancelled'
    )
    .option('--queue-limit <count>', 'Optional maximum number of actionable queue items')
    .option('--wallet-limit <count>', 'Optional maximum number of wallet summaries')
    .option('--activity-limit <count>', 'Optional recent-activity limit')
    .action(async (options: PaymentDashboardOptions) => {
      const statusFilter = options.status ? resolvePaymentStatus(options.status) : undefined;
      const queueLimit = resolvePositiveInteger(options.queueLimit, '--queue-limit');
      const walletLimit = resolvePositiveInteger(options.walletLimit, '--wallet-limit');
      const recentActivityLimit = resolvePositiveInteger(
        options.activityLimit,
        '--activity-limit'
      );
      const result = await buildStoredPaymentRequestsDashboard({
        walletName: options.wallet,
        status: statusFilter,
        queueLimit,
        walletLimit,
        recentActivityLimit
      });

      printResult(paymentDashboardLines(result.dashboard), {
        ok: true,
        dashboard: result.dashboard,
        recommendedCommands: {
          workspace: buildPaymentWorkspaceRecommendedCommand(),
          dashboard: buildPaymentDashboardRecommendedCommand(),
          feed: buildPaymentFeedRecommendedCommand(),
          queue: buildPaymentQueueRecommendedCommand(),
          report: buildPaymentReportRecommendedCommand(),
          submit: buildPaymentSubmitRecommendedCommand()
        }
      });
    });

  payment.addCommand(
    addFeedSurfaceCommand(
      new Command('feed').description(
        'Build the integration-ready feed slice inside the cross-request Agent Pay workspace'
      ),
      {
        feedCommand: buildPaymentFeedRecommendedCommand(),
        workspaceCommand: buildPaymentWorkspaceRecommendedCommand(),
        handoffCommand: buildPaymentHandoffRecommendedCommand('<request-id>'),
        submitCommand: buildPaymentSubmitRecommendedCommand(),
        topLevel: false
      }
    )
  );

  payment
    .command('publish')
    .description(
      'Materialize the current Agent Pay workspace/feed/handoff bundle as a hostable static export'
    )
    .option('--wallet <name>', 'Optional payer wallet filter')
    .option(
      '--status <status>',
      'Optional status filter: draft, approval_pending, ready, paid, failed, expired, or cancelled'
    )
    .option('--queue-limit <count>', 'Optional maximum number of queue items to include in workspace.json')
    .option('--wallet-limit <count>', 'Optional maximum number of wallet summaries in workspace.json')
    .option('--activity-limit <count>', 'Optional recent-activity limit in workspace.json')
    .option('--feed-limit <count>', 'Optional maximum number of feed items in workspace.json and feed.json')
    .option('--dir <path>', 'Optional explicit output directory for the static export bundle')
    .option(
      '--public-base-url <url>',
      'Optional absolute public base URL used to precompute public artifact URLs in the manifest'
    )
    .addHelpText(
      'after',
      [
        '',
        '  Hosted static export surface:',
        '    Use this when the current Agent Pay question is no longer just local inspection and you need one hostable static bundle.',
        '    This command writes `index.html`, `manifest.json`, `workspace.json`, `feed.json`, and one `handoffs/<request-id>.json` file per matching request.',
        '    This is the static half of the current public Agent Pay proof.',
        '    It does not start a service or claim a hosted multi-tenant control plane.',
        '    Pass `--public-base-url` when you already know where the bundle will be hosted and you want absolute artifact URLs in the manifest.',
        '',
        '  Common commands:',
        `    ${buildPaymentPublishRecommendedCommand()}`,
        '    zk-agent payment publish --wallet main --public-base-url <https-url>',
        '    zk-agent payment verify-preview --url <https-url>',
        '    zk-agent payment workspace',
        '    zk-agent payment handoff --request-id <id>',
        '    zk-agent payment feed'
      ].join('\n')
    )
    .action(async (options: PaymentPublishOptions) => {
      const selection = resolvePaymentPublishSelection(options);
      const publicBaseUrl = resolvePaymentPublishPublicBaseUrl(options.publicBaseUrl);
      const data = await loadPaymentPublishData({
        ...selection,
        dir: options.dir
      });
      const bundle = buildPaymentPublishBundle({
        data,
        publicBaseUrl
      });
      await writePaymentPublishBundle(bundle);

      printResult(paymentPublishLines({ manifest: bundle.manifest, outputDir: bundle.outputDir }), {
        ok: true,
        ...buildPaymentPublishPayload(bundle),
        recommendedCommands: {
          publish: buildPaymentPublishRecommendedCommand(),
          serve: buildPaymentServeRecommendedCommand(),
          workspace: buildPaymentWorkspaceRecommendedCommand(),
          handoff: buildPaymentHandoffRecommendedCommand('<request-id>'),
          feed: buildPaymentFeedRecommendedCommand()
        }
      });
    });

  payment
    .command('serve')
    .description(
      'Serve the current Agent Pay workspace/feed/handoff bundle from one operator-controlled static endpoint'
    )
    .option('--wallet <name>', 'Optional payer wallet filter')
    .option(
      '--status <status>',
      'Optional status filter: draft, approval_pending, ready, paid, failed, expired, or cancelled'
    )
    .option('--queue-limit <count>', 'Optional maximum number of queue items to include in workspace.json')
    .option('--wallet-limit <count>', 'Optional maximum number of wallet summaries in workspace.json')
    .option('--activity-limit <count>', 'Optional recent-activity limit in workspace.json')
    .option('--feed-limit <count>', 'Optional maximum number of feed items in workspace.json and feed.json')
    .option('--dir <path>', 'Optional explicit output directory for the static export bundle')
    .option('--host <host>', 'Host to bind', '127.0.0.1')
    .option('--port <port>', 'Port to bind (0 = choose a free port)', '4495')
    .option(
      '--public-origin <url>',
      'Optional absolute public origin to advertise when this static bundle is behind a tunnel or reverse proxy'
    )
    .addHelpText(
      'after',
      [
        '',
        '  Hosted preview surface:',
        '    Use this when the static Agent Pay bundle is no longer enough on disk and you need one operator-controlled hosted endpoint.',
        '    This command regenerates the same `index.html`, `manifest.json`, `workspace.json`, `feed.json`, and `handoffs/<request-id>.json` bundle before serving it.',
        '    This is the hosted half of the current public Agent Pay proof.',
        '    Pass `--public-origin` when the bind origin is not the externally reachable URL.',
        '',
        '  Common commands:',
        `    ${buildPaymentServeRecommendedCommand()}`,
        '    zk-agent payment serve --public-origin <https-url>',
        '    zk-agent payment verify-preview --url <https-url>',
        '    zk-agent payment publish --public-base-url <https-url>',
        '    zk-agent workspace',
        '    zk-agent feed'
      ].join('\n')
    )
    .action(async (options: PaymentServeOptions) => {
      const selection = resolvePaymentPublishSelection(options);
      const host = options.host?.trim() || '127.0.0.1';
      const port = resolvePaymentServePort(options.port);
      const data = await loadPaymentPublishData({
        ...selection,
        dir: options.dir
      });

      let origin = '';
      let publicOrigin = '';
      let hostedPreviewSummary:
        | ReturnType<typeof buildHostedPreviewSummary>
        | null = null;
      const server = await startStaticServer({
        rootDir: data.outputDir,
        host,
        port,
        healthPayload: () => ({
          ok: true,
          service: 'zk-agent-payment-static',
          mode: 'operator-controlled-static-export',
          origin,
          publicOrigin,
          outputDir: data.outputDir,
          hostedPreviewSummary
        })
      });
      origin = server.origin;
      publicOrigin = resolvePaymentServePublicOrigin(options.publicOrigin) || server.origin;
      const publicOriginSource: PaymentServePublicOriginSource = options.publicOrigin?.trim()
        ? 'configured'
        : 'bind-origin-default';
      const publicOriginLooksLocal = paymentPublicOriginLooksLocal(publicOrigin);
      const bundle = buildPaymentPublishBundle({
        data,
        publicBaseUrl: publicOrigin
      });
      await writePaymentPublishBundle(bundle);
      hostedPreviewSummary = buildHostedPreviewSummary({
        manifest: bundle.manifest,
        currentSurface: 'operator-controlled-hosted-preview',
        publicUrl: publicOrigin,
        publicOriginSource
      });
      const recommendedCommands = buildPaymentServeRecommendedCommands({
        publicOrigin,
        publicOriginLooksLocal
        ,
        requestId:
          bundle.manifest.handoffs.length === 1 ? bundle.manifest.handoffs[0]?.requestId : undefined
      });
      const notes = buildPaymentServeNotes({
        publicOrigin,
        publicOriginLooksLocal
      });

      printResult(
        paymentServeLines({
          origin,
          publicOrigin,
          publicOriginSource,
          bundle
        }),
        {
          ok: true,
          status: 'payment-serving',
          origin,
          publicOrigin,
          publicOriginSource,
          publicOriginLooksLocal,
          port: server.port,
          outputDir: bundle.outputDir,
          healthUrl: `${origin}/health`,
          publicHealthUrl: `${publicOrigin}/health`,
          ...buildPaymentPublishPayload(bundle),
          hostedPreviewSummary,
          recommendedCommands,
          notes
        }
      );

      const shutdown = async () => {
        process.off('SIGINT', handleSignal);
        process.off('SIGTERM', handleSignal);
        await server.close();
        process.exit(0);
      };
      const handleSignal = () => {
        void shutdown();
      };

      process.on('SIGINT', handleSignal);
      process.on('SIGTERM', handleSignal);
      await new Promise(() => {});
    });

  payment
    .command('verify-preview')
    .description(
      'Validate one hosted Agent Pay preview URL against the current health/index/manifest/workspace/feed/handoff contract'
    )
    .requiredOption('--url <url>', 'Hosted preview base URL to validate')
    .option('--request-id <id>', 'Optional specific published handoff request id to validate')
    .option('--repeat <count>', 'Optional repeat count for repeated hosted-preview validation')
    .option('--save-report', 'Persist the structured validation report', false)
    .option('--report-file <path>', 'Optional explicit validation report file path')
    .option('--allow-local-url', 'Allow localhost/127.0.0.1 validation for local development', false)
    .option('--plan', 'Print the validation plan instead of executing it', false)
    .addHelpText(
      'after',
      [
        '',
        '  Hosted preview validation surface:',
        '    Use this when you already have one served Agent Pay preview URL and need to confirm it still matches the current public export contract.',
        '    This is the operator validation follow-up after `zk-agent payment serve`.',
        '    It checks `/health`, `/`, `manifest.json`, `workspace.json`, `feed.json`, and one published handoff entry.',
        '    Pass `--allow-local-url` only for local development; the real hosted-preview proof should validate an externally reachable URL.',
        '',
        '  Common commands:',
        '    zk-agent payment verify-preview --url <https-url>',
        '    zk-agent payment serve --public-origin <https-url>',
        '    zk-agent payment publish --public-base-url <https-url>',
        '    zk-agent workspace',
        '    zk-agent feed'
      ].join('\n')
    )
    .action(async (options: PaymentVerifyPreviewOptions) => {
      const repeatCount = resolvePositiveInteger(options.repeat, '--repeat') ?? 1;
      const payload = await runSmokePaymentHostedPreview({
        url: options.url,
        requestId: options.requestId?.trim() || undefined,
        plan: options.plan ?? false,
        repeatCount,
        saveReport: options.saveReport ?? false,
        reportFile: options.reportFile?.trim() || undefined,
        allowLocalUrl: options.allowLocalUrl ?? false
      });

      if (isPaymentVerifyPreviewPlanPayload(payload)) {
        printResult(paymentVerifyPreviewPlanLines(payload), {
          ...payload,
          recommendedCommands: {
            verifyPreview: buildPaymentVerifyPreviewRecommendedCommand(payload.url, {
              requestId: payload.requestId ?? undefined,
              allowLocalUrl: payload.allowLocalUrl
            }),
            serve: buildPaymentServeRecommendedCommand(),
            publish: buildPaymentPublishRecommendedCommand(),
            workspace: buildPaymentWorkspaceRecommendedCommand(),
            feed: buildPaymentFeedRecommendedCommand()
          }
        });
        return;
      }

      const recommendedCommands = buildPaymentVerifyPreviewRecommendedCommands({
        url: payload.url,
        requestId: payload.requestId,
        allowLocalUrl: payload.publicOriginLooksLocal,
        externallyReachable: payload.externallyReachable
      });
      const notes =
        payload.publicOriginLooksLocal && payload.ok
          ? [
              'Hosted preview validation passed, but the URL still looks local-only. Restart payment serve with --public-origin set to the externally reachable URL before treating this as public proof.'
            ]
          : [];

      printResult(paymentVerifyPreviewLines(payload), {
        ...payload,
        recommendedCommands,
        notes
      });
    });

  payment
    .command('queue')
    .description(
      'Build the wallet-aware queue slice inside the cross-request Agent Pay workspace'
    )
    .option('--wallet <name>', 'Optional payer wallet filter')
    .option(
      '--status <status>',
      'Optional status filter: draft, approval_pending, ready, paid, failed, expired, or cancelled'
    )
    .option('--limit <count>', 'Optional maximum number of queue items to return')
    .action(async (options: PaymentQueueOptions) => {
      const statusFilter = options.status ? resolvePaymentStatus(options.status) : undefined;
      const limit = resolvePositiveInteger(options.limit, '--limit');
      const result = await buildStoredPaymentRequestsQueue({
        walletName: options.wallet,
        status: statusFilter,
        limit
      });

      printResult(paymentQueueLines(result.queue), {
        ok: true,
        queue: {
          ...result.queue,
          items: result.queue.items.map((item) => ({
            descriptor: item.descriptor,
            executionPlan: buildPaymentExecutionPlanJson(item.executionPlan),
            next: item.next
          }))
        },
        recommendedCommands: {
          workspace: buildPaymentWorkspaceRecommendedCommand(),
          dashboard: buildPaymentDashboardRecommendedCommand(),
          feed: buildPaymentFeedRecommendedCommand(),
          queue: buildPaymentQueueRecommendedCommand(),
          report: buildPaymentReportRecommendedCommand(),
          list: buildPaymentListRecommendedCommand(),
          submit: buildPaymentSubmitRecommendedCommand()
        }
      });
    });

  payment
    .command('report')
    .description('Build the local report slice inside the cross-request Agent Pay workspace')
    .option('--wallet <name>', 'Optional payer wallet filter')
    .option(
      '--status <status>',
      'Optional status filter: draft, approval_pending, ready, paid, failed, expired, or cancelled'
    )
    .option('--limit <count>', 'Optional recent-activity limit')
    .action(async (options: PaymentReportOptions) => {
      const statusFilter = options.status ? resolvePaymentStatus(options.status) : undefined;
      const recentActivityLimit = resolvePositiveInteger(options.limit, '--limit');
      const result = await buildStoredPaymentRequestsReport({
        walletName: options.wallet,
        status: statusFilter,
        recentActivityLimit
      });

      printResult(paymentReportLines(result.report), {
        ok: true,
        report: result.report,
        recommendedCommands: {
          workspace: buildPaymentWorkspaceRecommendedCommand(),
          dashboard: buildPaymentDashboardRecommendedCommand(),
          feed: buildPaymentFeedRecommendedCommand(),
          queue: buildPaymentQueueRecommendedCommand(),
          report: buildPaymentReportRecommendedCommand(),
          submit: buildPaymentSubmitRecommendedCommand(),
          list: buildPaymentListRecommendedCommand()
        }
      });
    });

  payment.addCommand(
    addApprovalSurfaceCommand(
      new Command('approval').description(
        'Inspect linked wallet approval readiness for one stored payment request'
      ),
      {
        approvalCommand: buildPaymentApprovalRecommendedCommand('<request-id>'),
        topLevel: false
      }
    )
  );

  payment
    .command('sync-approval')
    .description(
      'Synchronize one stored payment request with the linked wallet approval state'
    )
    .requiredOption('--request-id <id>', 'Stored payment request id')
    .action(async (options: PaymentSyncApprovalOptions) => {
      const result = await syncStoredPaymentRequestApproval(options.requestId);
      const nextCommand = buildPaymentApprovalCommand(result.approval);

      printResult(
        paymentApprovalSyncLines({
          approval: result.approval,
          sync: result.sync,
          nextCommand
        }),
        {
          ok: true,
          requestId: result.paymentRequest.requestId,
          sync: result.sync,
          approval: result.approval,
          paymentRequest: result.paymentRequest,
          executionPlan: buildPaymentExecutionPlanJson(result.executionPlan),
          nextCommand,
          recommendedCommands: buildPaymentRecommendedCommands(
            result.paymentRequest,
            result.executionPlan
          )
        }
      );
    });

  payment
    .command('next')
    .description('Return the shortest follow-up route for one stored payment request')
    .requiredOption('--request-id <id>', 'Stored payment request id')
    .action(async (options: PaymentNextOptions) => {
      const result = await getStoredPaymentRequestNext(options.requestId);
      const nextCommand = buildPaymentNextCommand(result.next, result.executionPlan);

      printResult(
        paymentNextLines({
          requestId: result.next.requestId,
          walletName: result.next.walletName,
          chain: result.next.chain,
          chainId: result.next.chainId,
          settlementStatus: result.next.settlementStatus,
          lifecycleState: result.next.lifecycleState,
          executionState: result.next.executionState,
          recommendedAction: result.next.recommendedAction,
          routeKind: result.next.route.kind,
          nextCommand,
          historyCount: result.next.historyCount,
          inspectCommand: buildPaymentInspectRecommendedCommand(result.next.requestId),
          executionCommand: buildPaymentExecutionRecommendedCommand(result.next.requestId),
          settlementCommand: buildPaymentSettlementRecommendedCommand(result.next.requestId),
          historyCommand: buildPaymentHistoryRecommendedCommand(result.next.requestId)
        }),
        {
          ok: true,
          requestId: result.next.requestId,
          next: result.next,
          nextCommand,
          recommendedCommands: buildPaymentRecommendedCommands(
            result.paymentRequest,
            result.executionPlan
          )
        }
      );
    });

  payment
    .command('show')
    .description('Show one stored payment request record')
    .requiredOption('--request-id <id>', 'Stored payment request id')
    .action(async (options: PaymentShowOptions) => {
      const result = await getStoredPaymentRequest(options.requestId);
      const nextCommand = buildPaymentNextCommand(result.next, result.executionPlan);

      printResult(
        [
          ...paymentRequestLines(result.paymentRequest, result.executionPlan),
          ...(nextCommand ? ([['next', nextCommand]] as Array<[string, string]>) : [])
        ],
        {
          ok: true,
          paymentRequest: result.paymentRequest,
          executionPlan: buildPaymentExecutionPlanJson(result.executionPlan),
          next: result.next,
          nextCommand,
          recommendedCommands: buildPaymentRecommendedCommands(
            result.paymentRequest,
            result.executionPlan
          )
        }
      );
    });

  payment
    .command('inspect')
    .description('Return one stored payment request as an aggregate Agent Pay inspection view')
    .requiredOption('--request-id <id>', 'Stored payment request id')
    .action(async (options: PaymentInspectOptions) => {
      const result = await inspectStoredPaymentRequest(options.requestId);
      const nextCommand = buildPaymentNextCommand(result.next, result.executionPlan);

      printResult(
        paymentInspectLines({
          requestId: result.paymentRequest.requestId,
          walletName: result.paymentRequest.walletName,
          chain: result.paymentRequest.chain,
          chainId: result.paymentRequest.chainId,
          status: result.paymentRequest.settlement.status,
          lifecycleState: result.summary.lifecycleState,
          readinessClass: result.summary.readinessClass,
          recommendedAction: result.next.recommendedAction,
          nextCommand,
          historyCount: result.history.length,
          inspectCommand: buildPaymentInspectRecommendedCommand(
            result.paymentRequest.requestId
          ),
          intentCommand: buildPaymentIntentRecommendedCommand(
            result.paymentRequest.requestId
          ),
          handoffCommand: buildPaymentHandoffRecommendedCommand(
            result.paymentRequest.requestId
          ),
          partiesCommand: buildPaymentPartiesRecommendedCommand(
            result.paymentRequest.requestId
          ),
          describeCommand: buildPaymentDescribeRecommendedCommand(
            result.paymentRequest.requestId
          ),
          executionCommand: buildPaymentExecutionRecommendedCommand(
            result.paymentRequest.requestId
          ),
          quoteCommand: buildPaymentQuoteRecommendedCommand(
            result.paymentRequest.requestId
          ),
          settlementCommand: buildPaymentSettlementRecommendedCommand(
            result.paymentRequest.requestId
          ),
          historyCommand: buildPaymentHistoryRecommendedCommand(
            result.paymentRequest.requestId
          ),
          executeCommand: buildPaymentExecuteCommand(result.executionPlan)
        }),
        {
          ok: true,
          requestId: result.paymentRequest.requestId,
          nextCommand,
          next: result.next,
          summary: result.summary,
          intent: result.intent,
          handoff: result.handoff,
          parties: result.parties,
          descriptor: result.descriptor,
          execution: result.execution,
          quote: result.quote,
          settlement: result.settlement,
          history: result.history,
          recommendedCommands: buildPaymentRecommendedCommands(
            result.paymentRequest,
            result.executionPlan
          )
        }
      );
    });

  payment
    .command('intent')
    .description('Render one stored payment request as a stable business-intent view')
    .requiredOption('--request-id <id>', 'Stored payment request id')
    .action(async (options: PaymentIntentOptions) => {
      const result = await getStoredPaymentRequestIntent(options.requestId);

      printResult(
        paymentIntentLines(
          result.intent,
          buildPaymentInspectRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentHandoffRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentPartiesRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentDescribeRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentShareRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentExecutionRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentQuoteRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentSettlementRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentHistoryRecommendedCommand(result.paymentRequest.requestId)
        ),
        {
          ok: true,
          requestId: result.paymentRequest.requestId,
          intent: result.intent,
          recommendedCommands: buildPaymentRecommendedCommands(
            result.paymentRequest,
            result.executionPlan
          )
        }
      );
    });

  payment.addCommand(
    addHandoffSurfaceCommand(
      new Command('handoff').description(
        'Render one stored payment request as an integration-ready bundle for external dashboards, agents, or backend ingestion'
      ),
      {
        handoffCommand: buildPaymentHandoffRecommendedCommand('<request-id>'),
        workspaceCommand: buildPaymentWorkspaceRecommendedCommand(),
        feedCommand: buildPaymentFeedRecommendedCommand(),
        topLevel: false
      }
    )
  );

  payment
    .command('parties')
    .description('Render one stored payment request as a stable request parties model')
    .requiredOption('--request-id <id>', 'Stored payment request id')
    .action(async (options: PaymentPartiesOptions) => {
      const result = await getStoredPaymentRequestParties(options.requestId);

      printResult(
        paymentPartiesLines(
          result.parties,
          buildPaymentInspectRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentIntentRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentDescribeRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentShareRecommendedCommand(result.paymentRequest.requestId)
        ),
        {
          ok: true,
          requestId: result.paymentRequest.requestId,
          parties: result.parties,
          recommendedCommands: buildPaymentRecommendedCommands(
            result.paymentRequest,
            result.executionPlan
          )
        }
      );
    });

  payment
    .command('describe')
    .description('Render one stored payment request as a stable Agent Pay request descriptor')
    .requiredOption('--request-id <id>', 'Stored payment request id')
    .action(async (options: PaymentDescribeOptions) => {
      const result = await describeStoredPaymentRequest(options.requestId);

      printResult(
        paymentDescriptorLines(
          result.descriptor,
          buildPaymentExecuteCommand(result.executionPlan),
          buildPaymentPartiesRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentShareRecommendedCommand(result.paymentRequest.requestId)
        ),
        {
          ok: true,
          requestId: result.paymentRequest.requestId,
          descriptor: result.descriptor,
          recommendedCommands: buildPaymentRecommendedCommands(
            result.paymentRequest,
            result.executionPlan
          )
        }
      );
    });

  payment
    .command('share')
    .description('Render one stored payment request as a share-safe payee-facing request view')
    .requiredOption('--request-id <id>', 'Stored payment request id')
    .action(async (options: PaymentShareOptions) => {
      const result = await shareStoredPaymentRequest(options.requestId);

      printResult(
        paymentShareLines(
          result.share,
          buildPaymentInspectRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentPartiesRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentSettlementRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentHistoryRecommendedCommand(result.paymentRequest.requestId)
        ),
        {
          ok: true,
          requestId: result.paymentRequest.requestId,
          share: result.share,
          recommendedCommands: buildPaymentRecommendedCommands(
            result.paymentRequest,
            result.executionPlan
          )
        }
      );
    });

  payment
    .command('execution')
    .description('Render one stored payment request as a stable execution-state view')
    .requiredOption('--request-id <id>', 'Stored payment request id')
    .action(async (options: PaymentExecutionOptions) => {
      const result = await getStoredPaymentRequestExecution(options.requestId);

      printResult(
        paymentExecutionLines(
          result.execution,
          buildPaymentInspectRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentIntentRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentDescribeRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentQuoteRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentSettlementRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentHistoryRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentExecuteCommand(result.executionPlan)
        ),
        {
          ok: true,
          requestId: result.paymentRequest.requestId,
          execution: result.execution,
          recommendedCommands: buildPaymentRecommendedCommands(
            result.paymentRequest,
            result.executionPlan
          )
        }
      );
    });

  payment
    .command('quote')
    .description('Render one stored payment request as a stable local execution quote')
    .requiredOption('--request-id <id>', 'Stored payment request id')
    .action(async (options: PaymentQuoteOptions) => {
      const result = await quoteStoredPaymentRequest(options.requestId);

      printResult(
        paymentQuoteLines(
          result.quote,
          buildPaymentInspectRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentExecutionRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentDescribeRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentHistoryRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentExecuteCommand(result.executionPlan)
        ),
        {
          ok: true,
          requestId: result.paymentRequest.requestId,
          quote: result.quote,
          recommendedCommands: buildPaymentRecommendedCommands(
            result.paymentRequest,
            result.executionPlan
          )
        }
      );
    });

  payment
    .command('refresh-quote')
    .description('Refresh the local execution quote snapshot for one stored payment request')
    .requiredOption('--request-id <id>', 'Stored payment request id')
    .option('--note <text>', 'Optional operator note for the quote refresh')
    .action(async (options: PaymentRefreshQuoteOptions) => {
      const result = await refreshStoredPaymentRequestQuote({
        requestId: options.requestId,
        note: options.note
      });

      printResult(
        paymentQuoteLines(
          result.quote,
          buildPaymentInspectRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentExecutionRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentDescribeRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentHistoryRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentExecuteCommand(result.executionPlan)
        ),
        {
          ok: true,
          requestId: result.paymentRequest.requestId,
          quote: result.quote,
          recommendedCommands: buildPaymentRecommendedCommands(
            result.paymentRequest,
            result.executionPlan
          )
        }
      );
    });

  payment
    .command('settlement')
    .description('Render one stored payment request as a stable settlement-state view')
    .requiredOption('--request-id <id>', 'Stored payment request id')
    .action(async (options: PaymentSettlementOptions) => {
      const result = await settleStoredPaymentRequest(options.requestId);
      const nextCommand = buildPaymentNextCommand(result.next, result.executionPlan);

      printResult(
        [
          ...paymentSettlementLines(
            result.settlement,
            buildPaymentInspectRecommendedCommand(result.paymentRequest.requestId),
            buildPaymentIntentRecommendedCommand(result.paymentRequest.requestId),
            buildPaymentPartiesRecommendedCommand(result.paymentRequest.requestId),
            buildPaymentDescribeRecommendedCommand(result.paymentRequest.requestId),
            buildPaymentExecutionRecommendedCommand(result.paymentRequest.requestId),
            buildPaymentQuoteRecommendedCommand(result.paymentRequest.requestId),
            buildPaymentHistoryRecommendedCommand(result.paymentRequest.requestId),
            buildPaymentExecuteCommand(result.executionPlan)
          ),
          ...(nextCommand ? ([['next', nextCommand]] as Array<[string, string]>) : [])
        ],
        {
          ok: true,
          requestId: result.paymentRequest.requestId,
          settlement: result.settlement,
          next: result.next,
          nextCommand,
          recommendedCommands: buildPaymentRecommendedCommands(
            result.paymentRequest,
            result.executionPlan
          )
        }
      );
    });

  payment
    .command('reconcile')
    .description('Reconcile one stored payment request to an explicit local settlement snapshot')
    .requiredOption('--request-id <id>', 'Stored payment request id')
    .requiredOption(
      '--status <status>',
      'Reconciled status: draft, approval_pending, ready, paid, failed, expired, or cancelled'
    )
    .option('--tx-hash <hash>', 'Optional settlement transaction hash')
    .option('--note <text>', 'Optional operator note for the reconciliation')
    .action(async (options: PaymentReconcileOptions) => {
      const result = await reconcileStoredPaymentRequest({
        requestId: options.requestId,
        status: resolvePaymentStatus(options.status),
        txHash: options.txHash,
        note: options.note
      });
      const nextCommand = buildPaymentNextCommand(result.next, result.executionPlan);

      printResult(
        paymentSettlementLines(
          result.settlement,
          buildPaymentInspectRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentIntentRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentPartiesRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentDescribeRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentExecutionRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentQuoteRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentHistoryRecommendedCommand(result.paymentRequest.requestId),
          buildPaymentExecuteCommand(result.executionPlan)
        ),
        {
          ok: true,
          requestId: result.paymentRequest.requestId,
          settlement: result.settlement,
          next: result.next,
          nextCommand,
          recommendedCommands: buildPaymentRecommendedCommands(
            result.paymentRequest,
            result.executionPlan
          )
        }
      );
    });

  payment
    .command('history')
    .description('List stored payment history events for one payment request')
    .requiredOption('--request-id <id>', 'Stored payment request id')
    .option(
      '--type <type>',
      'Optional history-event filter: created, status-updated, approval-pending, approval-satisfied, quote-refreshed, broadcasted, confirmed, failed, expired, or reconciled'
    )
    .option(
      '--status <status>',
      'Optional history-event status filter: draft, approval_pending, ready, paid, failed, expired, or cancelled'
    )
    .action(async (options: PaymentHistoryOptions) => {
      const typeFilter = resolvePaymentHistoryType(options.type);
      const statusFilter = options.status ? resolvePaymentStatus(options.status) : undefined;
      const result = await listStoredPaymentRequestHistory({
        requestId: options.requestId,
        type: typeFilter,
        status: statusFilter
      });

      printResult(paymentHistoryLines(result.paymentRequest, result.history), {
        ok: true,
        requestId: result.paymentRequest.requestId,
        count: result.history.length,
        filters: {
          type: typeFilter || null,
          status: statusFilter || null
        },
        history: result.history,
        recommendedCommands: buildPaymentRecommendedCommands(
          result.paymentRequest,
          result.executionPlan
        )
      });
    });

  payment
    .command('set-status')
    .description(
      'Update the local payment lifecycle of one stored request, including broadcast and confirmation markers'
    )
    .requiredOption('--request-id <id>', 'Stored payment request id')
    .requiredOption(
      '--status <status>',
      'Next status: draft, approval_pending, ready, paid, failed, expired, or cancelled'
    )
    .option('--tx-hash <hash>', 'Optional settlement transaction hash')
    .option('--note <text>', 'Optional operator note for the status update')
    .action(async (options: PaymentSetStatusOptions) => {
      const result = await updateStoredPaymentRequestStatus({
        requestId: options.requestId,
        status: resolvePaymentStatus(options.status),
        txHash: options.txHash,
        note: options.note
      });
      const nextCommand = buildPaymentNextCommand(result.next, result.executionPlan);

      printResult(
        [
          ...paymentRequestLines(result.paymentRequest, result.executionPlan),
          ...(nextCommand ? ([['next', nextCommand]] as Array<[string, string]>) : [])
        ],
        {
          ok: true,
          paymentRequest: result.paymentRequest,
          executionPlan: buildPaymentExecutionPlanJson(result.executionPlan),
          next: result.next,
          nextCommand,
          recommendedCommands: buildPaymentRecommendedCommands(
            result.paymentRequest,
            result.executionPlan
          )
        }
      );
    });

  payment
    .command('remove')
    .description('Delete one stored payment request record')
    .requiredOption('--request-id <id>', 'Stored payment request id')
    .action(async (options: PaymentRemoveOptions) => {
      const removed = await removeStoredPaymentRequest(options.requestId);
      if (!removed) {
        throw new AgentError(
          'PAYMENT_REQUEST_NOT_FOUND',
          `Payment request not found: ${options.requestId}`
        );
      }

      printResult(
        [
          ['status', 'Payment request removed'],
          ['request', options.requestId],
          ['next', buildPaymentListRecommendedCommand()]
        ],
        {
          ok: true,
          requestId: options.requestId,
          removed: true,
          recommendedCommands: {
            list: buildPaymentListRecommendedCommand(),
            create: 'zk-agent payment create --wallet main --to <address> --amount <amount>'
          }
        }
      );
    });

  return payment;
}

function collectRepeatedString(value: string, previous: string[]): string[] {
  return [...previous, value];
}
