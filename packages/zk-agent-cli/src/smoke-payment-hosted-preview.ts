import { storageDir } from '@zk-agent/agent-core';

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { fetchJsonWithFallback, fetchTextWithFallback } from './lib/http.js';

export interface SmokePaymentHostedPreviewOptions {
  url: string;
  requestId?: string;
  plan: boolean;
  repeatCount: number;
  saveReport: boolean;
  reportFile?: string;
  allowLocalUrl: boolean;
}

export type SmokePaymentHostedPreviewStepId =
  | 'health'
  | 'index'
  | 'manifest'
  | 'workspace'
  | 'feed'
  | 'handoff';

interface SmokeStepTemplate {
  id: SmokePaymentHostedPreviewStepId;
  title: string;
  command: string;
}

interface StepStatus {
  id: SmokePaymentHostedPreviewStepId;
  title: string;
  ok: boolean;
  status?: number;
}

interface FailedStepSummary {
  id: SmokePaymentHostedPreviewStepId;
  title: string;
  status?: number;
  errorMessage: string;
}

interface SmokePaymentHostedPreviewRunFailure {
  runNumber: number;
  ok: false;
  phase: 'failed';
  publicOrigin: string;
  publicOriginLooksLocal: boolean;
  externallyReachable: boolean;
  failedStep: SmokePaymentHostedPreviewStepId;
  failure: FailedStepSummary;
  steps: StepStatus[];
}

interface SmokePaymentHostedPreviewRunSuccess {
  runNumber: number;
  ok: true;
  phase: 'payment-hosted-preview-validated';
  publicOrigin: string;
  publicOriginLooksLocal: boolean;
  externallyReachable: boolean;
  requestId?: string;
  summary: {
    totalRequests: number | null;
    workspaceRequests: number | null;
    feedItems: number | null;
    queueItems: number | null;
    handoffCount: number;
  };
  health: {
    service: 'zk-agent-payment-static';
    mode: 'operator-controlled-static-export';
    publicOrigin: string;
  };
  manifest: {
    generatedAt: string | null;
    publicBaseUrl: string | null;
    filters: PublishManifestPayload['filters'] | null;
    summary: PublishManifestPayload['summary'] | null;
    selectedHandoff: PublishManifestHandoffEntry;
  };
  workspace: {
    walletName: string | null;
    totalRequests: number | null;
    recentActivityCount: number | null;
    queueItems: number | null;
  };
  feed: {
    walletName: string | null;
    items: number | null;
  };
  handoff: {
    requestId: string | null;
    settlementStatus: string | null;
    publicUrl: string | null;
    path: string | null;
  };
  steps: StepStatus[];
}

type SmokePaymentHostedPreviewRun =
  | SmokePaymentHostedPreviewRunFailure
  | SmokePaymentHostedPreviewRunSuccess;

interface HealthPayload {
  ok?: boolean;
  service?: string;
  mode?: string;
  origin?: string;
  publicOrigin?: string;
  outputDir?: string;
}

export interface SmokePaymentHostedPreviewPlanPayload {
  ok: true;
  plan: true;
  url: string;
  requestId: string | null;
  allowLocalUrl: boolean;
  repeatCount: number;
  totalSteps: number;
  steps: SmokeStepTemplate[];
  totalRuns?: number;
  seriesIntent?: 'repeat-hosted-preview-rehearsal';
  runs?: Array<{
    runNumber: number;
    steps: SmokeStepTemplate[];
  }>;
  reportRequested?: true;
  reportFile?: string;
}

export interface SmokePaymentHostedPreviewExecutionSummary {
  ok: boolean;
  phase:
    | 'failed'
    | 'payment-hosted-preview-series-validated'
    | 'payment-hosted-preview-validated';
  url: string;
  requestId: string | null;
  allowLocalUrl: boolean;
  repeatCount: number;
  completedRuns: number;
  failedRun?: number;
  failedStep?: SmokePaymentHostedPreviewStepId;
  failure?: FailedStepSummary;
  publicOrigin: string;
  publicOriginLooksLocal: boolean;
  externallyReachable: boolean;
  summary?: SmokePaymentHostedPreviewRunSuccess['summary'];
  health?: SmokePaymentHostedPreviewRunSuccess['health'];
  manifest?: SmokePaymentHostedPreviewRunSuccess['manifest'];
  workspace?: SmokePaymentHostedPreviewRunSuccess['workspace'];
  feed?: SmokePaymentHostedPreviewRunSuccess['feed'];
  handoff?: SmokePaymentHostedPreviewRunSuccess['handoff'];
  steps: StepStatus[];
  runs: SmokePaymentHostedPreviewRun[];
  reportType?: 'payment-hosted-preview-report';
  reportGeneratedAt?: string;
  reportFile?: string;
  reportSaved?: true;
}

export type SmokePaymentHostedPreviewPayload =
  | SmokePaymentHostedPreviewPlanPayload
  | SmokePaymentHostedPreviewExecutionSummary;

interface PublishManifestEntry {
  path?: string;
  publicUrl?: string | null;
}

interface PublishManifestHandoffEntry {
  requestId?: string;
  status?: string;
  path?: string;
  publicUrl?: string | null;
}

interface PublishManifestPayload {
  format?: string;
  generatedAt?: string;
  mode?: string;
  output?: {
    publicBaseUrl?: string | null;
  };
  filters?: {
    walletName?: string | null;
    status?: string | null;
    recentActivityLimit?: number | null;
    queueLimit?: number | null;
    walletLimit?: number | null;
    feedLimit?: number | null;
  };
  summary?: {
    totalRequests?: number;
    workspaceRequests?: number;
    feedItems?: number;
    queueItems?: number;
    recentActivityCount?: number;
    handoffCount?: number;
  };
  entrypoints?: {
    index?: PublishManifestEntry;
    manifest?: PublishManifestEntry;
    workspace?: PublishManifestEntry;
    feed?: PublishManifestEntry;
    handoffs?: PublishManifestEntry;
  };
  handoffs?: PublishManifestHandoffEntry[];
}

interface PublishedWorkspacePayload {
  ok?: boolean;
  integrationLayer?: {
    serveSurface?: string;
  };
  workspace?: {
    filters?: {
      walletName?: string | null;
    };
    summary?: {
      totalRequests?: number;
      recentActivityCount?: number;
    };
    queue?: {
      items?: unknown[];
    };
  };
  recommendedCommands?: Record<string, string>;
}

interface PublishedFeedPayload {
  ok?: boolean;
  integrationLayer?: {
    serveSurface?: string;
  };
  feed?: {
    filters?: {
      walletName?: string | null;
    };
    items?: unknown[];
  };
  recommendedCommands?: Record<string, string>;
}

interface PublishedHandoffPayload {
  ok?: boolean;
  requestId?: string;
  handoff?: {
    settlement?: {
      status?: string;
    };
  };
  integrationLayer?: {
    serveSurface?: string;
  };
  recommendedCommands?: Record<string, string>;
}

export interface SmokePaymentHostedPreviewRuntime {
  fetchJson?: <T>(
    url: string
  ) => Promise<{ ok: boolean; status: number; json: T; body: string; headers: Headers }>;
  fetchText?: (
    url: string
  ) => Promise<{ ok: boolean; status: number; body: string; headers: Headers }>;
  nowIso?: () => string;
  writeReport?: (reportFile: string, payload: unknown) => Promise<void>;
}

class SmokePaymentHostedPreviewError extends Error {
  status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'SmokePaymentHostedPreviewError';
    this.status = status;
  }
}

function printUsage(): void {
  process.stdout.write(
    [
      'Usage:',
      '  pnpm --filter zk-agent-cli smoke:payment-hosted-preview -- --url <url> [--request-id <id>] [--repeat <count>] [--save-report] [--report-file <path>] [--allow-local-url] [--plan]',
      '',
      'What it does:',
      '  1. Verifies the hosted Agent Pay preview health endpoint.',
      '  2. Verifies index.html, manifest.json, workspace.json, and feed.json at the supplied URL.',
      '  3. Verifies one published handoff entry, either the requested id or the first manifest handoff.',
      '  4. Confirms the hosted bundle advertises the same non-local public origin and stable export contract.',
      '',
      'Defaults:',
      '  --url is required and should point at the externally reachable payment serve origin',
      '  --request-id is optional; omit it to validate the first published handoff entry from manifest.json',
      '  --repeat defaults to 1; use --repeat 2 when you want repeated hosted-preview evidence',
      '  --save-report writes the final structured result to the default local evidence path under ~/.zk-agent/reports/payment-hosted-preview/',
      '  --report-file <path> writes the same structured result to an explicit file path',
      '  --allow-local-url is only for local development; real hosted-preview proof should keep the URL externally reachable'
    ].join('\n') + '\n'
  );
}

function requireOptionValue(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith('--')) {
    throw new Error(`${flag} requires a value`);
  }

  return value;
}

function parsePositiveInteger(value: string, flag: string): number {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${flag} must be a positive integer.`);
  }

  return parsed;
}

function normalizeBaseUrl(value: string): string {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`Invalid --url value: ${value}. Use an absolute http(s) URL.`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Invalid --url value: ${value}. Use an absolute http(s) URL.`);
  }

  return parsed.href.replace(/\/+$/, '');
}

function publicOriginLooksLocal(origin: string): boolean {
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

function parseArgs(argv: string[]): SmokePaymentHostedPreviewOptions {
  let url = '';
  let requestId: string | undefined;
  let plan = false;
  let repeatCount = 1;
  let saveReport = false;
  let reportFile: string | undefined;
  let allowLocalUrl = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === '--') continue;

    if (arg === '--help' || arg === '-h') {
      printUsage();
      process.exit(0);
    }

    if (arg === '--url') {
      url = normalizeBaseUrl(requireOptionValue(argv, index, arg).trim());
      index += 1;
      continue;
    }

    if (arg === '--request-id') {
      requestId = requireOptionValue(argv, index, arg).trim();
      index += 1;
      continue;
    }

    if (arg === '--plan') {
      plan = true;
      continue;
    }

    if (arg === '--repeat') {
      repeatCount = parsePositiveInteger(requireOptionValue(argv, index, arg).trim(), arg);
      index += 1;
      continue;
    }

    if (arg === '--save-report') {
      saveReport = true;
      continue;
    }

    if (arg === '--report-file') {
      reportFile = requireOptionValue(argv, index, arg).trim();
      index += 1;
      continue;
    }

    if (arg === '--allow-local-url') {
      allowLocalUrl = true;
      continue;
    }

    throw new Error(`Unknown argument: ${arg}`);
  }

  if (!url) {
    throw new Error('A hosted preview URL is required. Pass --url <url>.');
  }

  if (!allowLocalUrl && publicOriginLooksLocal(url)) {
    throw new Error(
      'The hosted preview URL still looks local. Pass the externally reachable hosted URL or use --allow-local-url only for local development.'
    );
  }

  return {
    url,
    requestId,
    plan,
    repeatCount,
    saveReport,
    reportFile,
    allowLocalUrl
  };
}

function writeJson(payload: unknown): void {
  process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
}

function buildSteps(options: SmokePaymentHostedPreviewOptions): SmokeStepTemplate[] {
  const requestPath = options.requestId
    ? `handoffs/${options.requestId}.json`
    : 'handoffs/<first-manifest-request-id>.json';

  return [
    {
      id: 'health',
      title: 'Hosted preview health validation',
      command: `GET ${options.url}/health`
    },
    {
      id: 'index',
      title: 'Hosted preview landing page validation',
      command: `GET ${options.url}/`
    },
    {
      id: 'manifest',
      title: 'Published manifest contract validation',
      command: `GET ${options.url}/manifest.json`
    },
    {
      id: 'workspace',
      title: 'Published workspace contract validation',
      command: `GET ${options.url}/workspace.json`
    },
    {
      id: 'feed',
      title: 'Published feed contract validation',
      command: `GET ${options.url}/feed.json`
    },
    {
      id: 'handoff',
      title: options.requestId
        ? 'Requested published handoff validation'
        : 'First published handoff validation',
      command: `GET ${options.url}/${requestPath}`
    }
  ];
}

function buildPlan(options: SmokePaymentHostedPreviewOptions): SmokePaymentHostedPreviewPlanPayload {
  const steps = buildSteps(options);
  const payload: SmokePaymentHostedPreviewPlanPayload = {
    ok: true,
    plan: true,
    url: options.url,
    requestId: options.requestId ?? null,
    allowLocalUrl: options.allowLocalUrl,
    repeatCount: options.repeatCount,
    totalSteps: steps.length * options.repeatCount,
    steps
  };

  if (options.repeatCount > 1) {
    payload.totalRuns = options.repeatCount;
    payload.seriesIntent = 'repeat-hosted-preview-rehearsal';
    payload.runs = Array.from({ length: options.repeatCount }, (_, index) => ({
      runNumber: index + 1,
      steps
    }));
  }

  if (options.saveReport || options.reportFile) {
    payload.reportRequested = true;
    payload.reportFile = options.reportFile ?? '<default ~/.zk-agent/reports/payment-hosted-preview path>';
  }

  return payload;
}

function sanitizeSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]+/g, '-');
}

function defaultReportFilePath(
  options: SmokePaymentHostedPreviewOptions,
  generatedAt: string
): string {
  const reportDirectory = path.join(storageDir(), 'reports', 'payment-hosted-preview');
  const hostname = (() => {
    try {
      return new URL(options.url).hostname;
    } catch {
      return 'hosted-preview';
    }
  })();
  const requestSuffix = options.requestId ? `-${sanitizeSegment(options.requestId)}` : '';
  const fileName =
    `${sanitizeSegment(generatedAt)}-${sanitizeSegment(hostname)}${requestSuffix}.json`;
  return path.join(reportDirectory, fileName);
}

async function writeReportFile(reportFile: string, payload: unknown): Promise<void> {
  await mkdir(path.dirname(reportFile), { recursive: true, mode: 0o700 });
  await writeFile(reportFile, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 });
}

function requireHtmlContentType(contentType: string | null, endpoint: string): void {
  if (!contentType || !/text\/html/i.test(contentType)) {
    throw new SmokePaymentHostedPreviewError(`${endpoint} did not return text/html content.`);
  }
}

function assertResponseOk(
  ok: boolean,
  status: number,
  endpoint: string,
  body: string
): void {
  if (!ok) {
    throw new SmokePaymentHostedPreviewError(
      `${endpoint} returned HTTP ${status}. ${body.trim() || 'Empty response body.'}`,
      status
    );
  }
}

function assertHealthPayload(payload: HealthPayload, options: SmokePaymentHostedPreviewOptions): void {
  if (payload.ok !== true) {
    throw new SmokePaymentHostedPreviewError('/health did not return ok=true.');
  }
  if (payload.service !== 'zk-agent-payment-static') {
    throw new SmokePaymentHostedPreviewError(
      `/health returned unexpected service: ${String(payload.service)}.`
    );
  }
  if (payload.mode !== 'operator-controlled-static-export') {
    throw new SmokePaymentHostedPreviewError(
      `/health returned unexpected mode: ${String(payload.mode)}.`
    );
  }
  if (payload.publicOrigin !== options.url) {
    throw new SmokePaymentHostedPreviewError(
      `/health publicOrigin mismatch: expected ${options.url}, got ${String(payload.publicOrigin)}.`
    );
  }
  if (!options.allowLocalUrl && publicOriginLooksLocal(String(payload.publicOrigin || ''))) {
    throw new SmokePaymentHostedPreviewError(
      '/health still reports a local-only public origin.'
    );
  }
}

function assertManifestPayload(
  payload: PublishManifestPayload,
  options: SmokePaymentHostedPreviewOptions
): PublishManifestHandoffEntry {
  if (payload.format !== 'zk-agent-payment-publish-manifest') {
    throw new SmokePaymentHostedPreviewError(
      `manifest.json returned unexpected format: ${String(payload.format)}.`
    );
  }
  if (payload.mode !== 'operator-controlled-static-export') {
    throw new SmokePaymentHostedPreviewError(
      `manifest.json returned unexpected mode: ${String(payload.mode)}.`
    );
  }
  if (payload.output?.publicBaseUrl !== options.url) {
    throw new SmokePaymentHostedPreviewError(
      `manifest.json publicBaseUrl mismatch: expected ${options.url}, got ${String(payload.output?.publicBaseUrl)}.`
    );
  }

  const workspacePublicUrl = payload.entrypoints?.workspace?.publicUrl;
  if (workspacePublicUrl !== `${options.url}/workspace.json`) {
    throw new SmokePaymentHostedPreviewError(
      `manifest.json workspace publicUrl mismatch: expected ${options.url}/workspace.json, got ${String(workspacePublicUrl)}.`
    );
  }
  const feedPublicUrl = payload.entrypoints?.feed?.publicUrl;
  if (feedPublicUrl !== `${options.url}/feed.json`) {
    throw new SmokePaymentHostedPreviewError(
      `manifest.json feed publicUrl mismatch: expected ${options.url}/feed.json, got ${String(feedPublicUrl)}.`
    );
  }
  const handoffsPublicUrl = payload.entrypoints?.handoffs?.publicUrl;
  if (handoffsPublicUrl !== `${options.url}/handoffs/`) {
    throw new SmokePaymentHostedPreviewError(
      `manifest.json handoffs publicUrl mismatch: expected ${options.url}/handoffs/, got ${String(handoffsPublicUrl)}.`
    );
  }

  const handoffs = Array.isArray(payload.handoffs) ? payload.handoffs : [];
  if (handoffs.length === 0) {
    throw new SmokePaymentHostedPreviewError(
      'manifest.json does not contain any published handoff entry.'
    );
  }

  const selected = options.requestId
    ? handoffs.find((entry) => entry.requestId === options.requestId)
    : handoffs[0];
  if (!selected) {
    throw new SmokePaymentHostedPreviewError(
      `manifest.json does not contain the requested handoff entry: ${options.requestId}.`
    );
  }
  if (!selected.path) {
    throw new SmokePaymentHostedPreviewError('manifest.json handoff entry is missing path.');
  }
  if (selected.publicUrl !== `${options.url}/${selected.path}`) {
    throw new SmokePaymentHostedPreviewError(
      `manifest.json handoff publicUrl mismatch for ${String(selected.requestId)}.`
    );
  }

  return selected;
}

function assertWorkspacePayload(payload: PublishedWorkspacePayload): void {
  if (payload.ok !== true) {
    throw new SmokePaymentHostedPreviewError('workspace.json did not return ok=true.');
  }
  if (payload.recommendedCommands?.serve !== 'zk-agent payment serve') {
    throw new SmokePaymentHostedPreviewError(
      'workspace.json does not advertise `zk-agent payment serve`.'
    );
  }
  if (payload.integrationLayer?.serveSurface !== 'zk-agent payment serve') {
    throw new SmokePaymentHostedPreviewError(
      'workspace.json integrationLayer.serveSurface is not `zk-agent payment serve`.'
    );
  }
}

function assertFeedPayload(payload: PublishedFeedPayload): void {
  if (payload.ok !== true) {
    throw new SmokePaymentHostedPreviewError('feed.json did not return ok=true.');
  }
  if (payload.recommendedCommands?.serve !== 'zk-agent payment serve') {
    throw new SmokePaymentHostedPreviewError(
      'feed.json does not advertise `zk-agent payment serve`.'
    );
  }
  if (payload.integrationLayer?.serveSurface !== 'zk-agent payment serve') {
    throw new SmokePaymentHostedPreviewError(
      'feed.json integrationLayer.serveSurface is not `zk-agent payment serve`.'
    );
  }
}

function assertHandoffPayload(
  payload: PublishedHandoffPayload,
  handoffEntry: PublishManifestHandoffEntry
): void {
  if (payload.ok !== true) {
    throw new SmokePaymentHostedPreviewError('handoff payload did not return ok=true.');
  }
  if (payload.requestId !== handoffEntry.requestId) {
    throw new SmokePaymentHostedPreviewError(
      `handoff payload requestId mismatch: expected ${String(handoffEntry.requestId)}, got ${String(payload.requestId)}.`
    );
  }
  if (payload.recommendedCommands?.serve !== 'zk-agent payment serve') {
    throw new SmokePaymentHostedPreviewError(
      'handoff payload does not advertise `zk-agent payment serve`.'
    );
  }
  if (payload.integrationLayer?.serveSurface !== 'zk-agent payment serve') {
    throw new SmokePaymentHostedPreviewError(
      'handoff payload integrationLayer.serveSurface is not `zk-agent payment serve`.'
    );
  }
}

async function validateRun(
  options: SmokePaymentHostedPreviewOptions,
  runNumber: number,
  runtime: Required<SmokePaymentHostedPreviewRuntime>
): Promise<SmokePaymentHostedPreviewRun> {
  const steps: StepStatus[] = [];
  const publicOriginLooksLocalFlag = publicOriginLooksLocal(options.url);

  const fail = (
    step: SmokePaymentHostedPreviewStepId,
    title: string,
    error: unknown,
    status?: number
  ): SmokePaymentHostedPreviewRunFailure => {
    const message = error instanceof Error ? error.message : String(error);
    steps.push({
      id: step,
      title,
      ok: false,
      status: status ?? (error instanceof SmokePaymentHostedPreviewError ? error.status : undefined)
    });
    return {
      runNumber,
      ok: false,
      phase: 'failed',
      publicOrigin: options.url,
      publicOriginLooksLocal: publicOriginLooksLocalFlag,
      externallyReachable: !publicOriginLooksLocalFlag,
      failedStep: step,
      failure: {
        id: step,
        title,
        status: status ?? (error instanceof SmokePaymentHostedPreviewError ? error.status : undefined),
        errorMessage: message
      },
      steps
    };
  };

  const healthTitle = 'Hosted preview health validation';
  try {
    const response = await runtime.fetchJson<HealthPayload>(`${options.url}/health`);
    assertResponseOk(response.ok, response.status, '/health', response.body);
    if (!/application\/json/i.test(response.headers.get('content-type') || '')) {
      throw new SmokePaymentHostedPreviewError('/health did not return application/json content.');
    }
    assertHealthPayload(response.json, options);
    steps.push({ id: 'health', title: healthTitle, ok: true, status: response.status });

    const indexTitle = 'Hosted preview landing page validation';
    const indexResponse = await runtime.fetchText(`${options.url}/`);
    assertResponseOk(indexResponse.ok, indexResponse.status, '/', indexResponse.body);
    requireHtmlContentType(indexResponse.headers.get('content-type'), '/');
    steps.push({ id: 'index', title: indexTitle, ok: true, status: indexResponse.status });
  } catch (error) {
    return fail(steps.length === 0 ? 'health' : 'index', steps.length === 0 ? healthTitle : 'Hosted preview landing page validation', error);
  }

  let manifest: PublishManifestPayload;
  let selectedHandoff: PublishManifestHandoffEntry;
  const manifestTitle = 'Published manifest contract validation';
  try {
    const response = await runtime.fetchJson<PublishManifestPayload>(`${options.url}/manifest.json`);
    assertResponseOk(response.ok, response.status, '/manifest.json', response.body);
    if (!/application\/json/i.test(response.headers.get('content-type') || '')) {
      throw new SmokePaymentHostedPreviewError(
        '/manifest.json did not return application/json content.'
      );
    }
    manifest = response.json;
    selectedHandoff = assertManifestPayload(manifest, options);
    steps.push({ id: 'manifest', title: manifestTitle, ok: true, status: response.status });
  } catch (error) {
    return fail('manifest', manifestTitle, error);
  }

  let workspace: PublishedWorkspacePayload;
  const workspaceTitle = 'Published workspace contract validation';
  try {
    const response = await runtime.fetchJson<PublishedWorkspacePayload>(`${options.url}/workspace.json`);
    assertResponseOk(response.ok, response.status, '/workspace.json', response.body);
    if (!/application\/json/i.test(response.headers.get('content-type') || '')) {
      throw new SmokePaymentHostedPreviewError(
        '/workspace.json did not return application/json content.'
      );
    }
    workspace = response.json;
    assertWorkspacePayload(workspace);
    steps.push({ id: 'workspace', title: workspaceTitle, ok: true, status: response.status });
  } catch (error) {
    return fail('workspace', workspaceTitle, error);
  }

  let feed: PublishedFeedPayload;
  const feedTitle = 'Published feed contract validation';
  try {
    const response = await runtime.fetchJson<PublishedFeedPayload>(`${options.url}/feed.json`);
    assertResponseOk(response.ok, response.status, '/feed.json', response.body);
    if (!/application\/json/i.test(response.headers.get('content-type') || '')) {
      throw new SmokePaymentHostedPreviewError('/feed.json did not return application/json content.');
    }
    feed = response.json;
    assertFeedPayload(feed);
    steps.push({ id: 'feed', title: feedTitle, ok: true, status: response.status });
  } catch (error) {
    return fail('feed', feedTitle, error);
  }

  let handoff: PublishedHandoffPayload;
  const handoffTitle = options.requestId
    ? 'Requested published handoff validation'
    : 'First published handoff validation';
  try {
    const response = await runtime.fetchJson<PublishedHandoffPayload>(
      `${options.url}/${selectedHandoff.path}`
    );
    assertResponseOk(
      response.ok,
      response.status,
      `/${String(selectedHandoff.path)}`,
      response.body
    );
    if (!/application\/json/i.test(response.headers.get('content-type') || '')) {
      throw new SmokePaymentHostedPreviewError(
        `/${String(selectedHandoff.path)} did not return application/json content.`
      );
    }
    handoff = response.json;
    assertHandoffPayload(handoff, selectedHandoff);
    steps.push({ id: 'handoff', title: handoffTitle, ok: true, status: response.status });
  } catch (error) {
    return fail('handoff', handoffTitle, error);
  }

  return {
    runNumber,
    ok: true,
    phase: 'payment-hosted-preview-validated',
    publicOrigin: options.url,
    publicOriginLooksLocal: publicOriginLooksLocalFlag,
    externallyReachable: !publicOriginLooksLocalFlag,
    requestId: selectedHandoff.requestId,
    summary: {
      totalRequests: manifest.summary?.totalRequests ?? null,
      workspaceRequests: manifest.summary?.workspaceRequests ?? null,
      feedItems: manifest.summary?.feedItems ?? null,
      queueItems: manifest.summary?.queueItems ?? null,
      handoffCount: manifest.summary?.handoffCount ?? (Array.isArray(manifest.handoffs) ? manifest.handoffs.length : 0)
    },
    health: {
      service: 'zk-agent-payment-static',
      mode: 'operator-controlled-static-export',
      publicOrigin: options.url
    },
    manifest: {
      generatedAt: manifest.generatedAt ?? null,
      publicBaseUrl: manifest.output?.publicBaseUrl ?? null,
      filters: manifest.filters ?? null,
      summary: manifest.summary ?? null,
      selectedHandoff
    },
    workspace: {
      walletName: workspace.workspace?.filters?.walletName ?? null,
      totalRequests: workspace.workspace?.summary?.totalRequests ?? null,
      recentActivityCount: workspace.workspace?.summary?.recentActivityCount ?? null,
      queueItems: Array.isArray(workspace.workspace?.queue?.items)
        ? workspace.workspace?.queue?.items.length
        : null
    },
    feed: {
      walletName: feed.feed?.filters?.walletName ?? null,
      items: Array.isArray(feed.feed?.items) ? feed.feed?.items.length : null
    },
    handoff: {
      requestId: handoff.requestId ?? null,
      settlementStatus: handoff.handoff?.settlement?.status ?? selectedHandoff.status ?? null,
      publicUrl: selectedHandoff.publicUrl ?? null,
      path: selectedHandoff.path ?? null
    },
    steps
  };
}

function buildExecutionSummary(
  options: SmokePaymentHostedPreviewOptions,
  runs: SmokePaymentHostedPreviewRun[]
): SmokePaymentHostedPreviewExecutionSummary {
  const failedRun = runs.find((entry) => !entry.ok);
  const lastRun = runs.at(-1);
  const lastSuccessRun = [...runs].reverse().find(
    (entry): entry is SmokePaymentHostedPreviewRunSuccess => entry.ok
  );

  return {
    ok: !failedRun,
    phase: failedRun
      ? 'failed'
      : options.repeatCount > 1
      ? 'payment-hosted-preview-series-validated'
        : (lastRun?.phase ?? 'failed'),
    url: options.url,
    requestId: options.requestId ?? lastSuccessRun?.requestId ?? null,
    allowLocalUrl: options.allowLocalUrl,
    repeatCount: options.repeatCount,
    completedRuns: failedRun ? failedRun.runNumber - 1 : runs.length,
    failedRun: failedRun?.runNumber,
    failedStep: failedRun?.failedStep,
    failure: failedRun?.failure,
    publicOrigin: lastRun?.publicOrigin ?? options.url,
    publicOriginLooksLocal:
      lastRun?.publicOriginLooksLocal ?? publicOriginLooksLocal(options.url),
    externallyReachable: lastRun?.externallyReachable ?? !publicOriginLooksLocal(options.url),
    summary: lastSuccessRun?.summary,
    health: lastSuccessRun?.health,
    manifest: lastSuccessRun?.manifest,
    workspace: lastSuccessRun?.workspace,
    feed: lastSuccessRun?.feed,
    handoff: lastSuccessRun?.handoff,
    steps: lastRun?.steps ?? [],
    runs
  };
}

async function maybeAttachReport(
  options: SmokePaymentHostedPreviewOptions,
  payload: SmokePaymentHostedPreviewExecutionSummary,
  nowIso: () => string,
  persistReport: (reportFile: string, reportPayload: unknown) => Promise<void>
): Promise<SmokePaymentHostedPreviewExecutionSummary> {
  if (!options.saveReport && !options.reportFile) {
    return payload;
  }

  const generatedAt = nowIso();
  const reportFile = options.reportFile?.trim() || defaultReportFilePath(options, generatedAt);
  const reportPayload: SmokePaymentHostedPreviewExecutionSummary = {
    ...payload,
    reportType: 'payment-hosted-preview-report',
    reportGeneratedAt: generatedAt,
    reportFile,
    reportSaved: true
  };

  await persistReport(reportFile, reportPayload);
  return reportPayload;
}

export async function runSmokePaymentHostedPreview(
  options: SmokePaymentHostedPreviewOptions,
  runtime: SmokePaymentHostedPreviewRuntime = {}
): Promise<SmokePaymentHostedPreviewPayload> {
  if (!options.allowLocalUrl && publicOriginLooksLocal(options.url)) {
    throw new Error(
      'The hosted preview URL still looks local. Pass the externally reachable hosted URL or use --allow-local-url only for local development.'
    );
  }

  if (options.plan) {
    return buildPlan(options);
  }

  const runtimeWithDefaults: Required<SmokePaymentHostedPreviewRuntime> = {
    fetchJson: runtime.fetchJson ?? (async <T>(url: string) => {
      const response = await fetchJsonWithFallback<T>(url);
      return {
        ok: response.ok,
        status: response.status,
        json: response.json,
        body: response.body,
        headers: response.headers
      };
    }),
    fetchText: runtime.fetchText ?? (async (url: string) => {
      const response = await fetchTextWithFallback(url);
      return {
        ok: response.ok,
        status: response.status,
        body: response.body,
        headers: response.headers
      };
    }),
    nowIso: runtime.nowIso ?? (() => new Date().toISOString()),
    writeReport: runtime.writeReport ?? writeReportFile
  };

  const runs: SmokePaymentHostedPreviewRun[] = [];
  for (let runNumber = 1; runNumber <= options.repeatCount; runNumber += 1) {
    const result = await validateRun(options, runNumber, runtimeWithDefaults);
    runs.push(result);
    if (!result.ok) {
      break;
    }
  }

  const payload = buildExecutionSummary(options, runs);
  return await maybeAttachReport(
    options,
    payload,
    runtimeWithDefaults.nowIso,
    runtimeWithDefaults.writeReport
  );
}

function isDirectExecution(metaUrl: string): boolean {
  const entryPath = process.argv[1];
  if (!entryPath) return false;
  const modulePath = fileURLToPath(metaUrl);
  const moduleBaseName = path.basename(modulePath);
  if (!moduleBaseName.startsWith('smoke-payment-hosted-preview.')) {
    return false;
  }

  return path.resolve(modulePath) === path.resolve(entryPath);
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const payload = await runSmokePaymentHostedPreview(options);
  writeJson(payload);

  if (!payload.ok) {
    process.exitCode = 1;
  }
}

if (isDirectExecution(import.meta.url)) {
  await main();
}
