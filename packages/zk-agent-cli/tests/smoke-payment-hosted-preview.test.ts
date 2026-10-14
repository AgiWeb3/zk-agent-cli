import assert from 'node:assert/strict';
import test from 'node:test';

import {
  runSmokePaymentHostedPreview,
  type SmokePaymentHostedPreviewOptions,
  type SmokePaymentHostedPreviewRuntime
} from '../src/smoke-payment-hosted-preview.ts';

function baseOptions(
  overrides: Partial<SmokePaymentHostedPreviewOptions> = {}
): SmokePaymentHostedPreviewOptions {
  return {
    url: 'https://pay.example.test',
    requestId: undefined,
    plan: false,
    repeatCount: 1,
    saveReport: false,
    reportFile: undefined,
    allowLocalUrl: false,
    ...overrides
  };
}

function mockRuntime(options: {
  url?: string;
  handoffRequestIds?: string[];
  nowIso?: string;
  requestedHandoffId?: string;
} = {}): SmokePaymentHostedPreviewRuntime {
  const url = options.url || 'https://pay.example.test';
  const handoffRequestIds = options.handoffRequestIds || ['req-1'];
  const manifest = {
    format: 'zk-agent-payment-publish-manifest',
    generatedAt: '2026-10-02T08:00:00.000Z',
    mode: 'operator-controlled-static-export',
    output: {
      publicBaseUrl: url
    },
    filters: {
      walletName: 'main',
      status: null,
      recentActivityLimit: 20,
      queueLimit: 20,
      walletLimit: 10,
      feedLimit: 20
    },
    summary: {
      totalRequests: handoffRequestIds.length,
      workspaceRequests: handoffRequestIds.length,
      feedItems: handoffRequestIds.length,
      queueItems: handoffRequestIds.length,
      recentActivityCount: handoffRequestIds.length,
      handoffCount: handoffRequestIds.length
    },
    entrypoints: {
      index: { path: 'index.html', publicUrl: `${url}/index.html` },
      manifest: { path: 'manifest.json', publicUrl: `${url}/manifest.json` },
      workspace: { path: 'workspace.json', publicUrl: `${url}/workspace.json` },
      feed: { path: 'feed.json', publicUrl: `${url}/feed.json` },
      handoffs: { path: 'handoffs/', publicUrl: `${url}/handoffs/` }
    },
    handoffs: handoffRequestIds.map((requestId) => ({
      requestId,
      status: 'approval_pending',
      path: `handoffs/${requestId}.json`,
      publicUrl: `${url}/handoffs/${requestId}.json`
    }))
  };

  const workspace = {
    ok: true,
    integrationLayer: {
      serveSurface: 'zk-agent payment serve'
    },
    workspace: {
      filters: {
        walletName: 'main'
      },
      summary: {
        totalRequests: handoffRequestIds.length,
        recentActivityCount: handoffRequestIds.length
      },
      queue: {
        items: handoffRequestIds.map((requestId) => ({ requestId }))
      }
    },
    recommendedCommands: {
      serve: 'zk-agent payment serve'
    }
  };

  const feed = {
    ok: true,
    integrationLayer: {
      serveSurface: 'zk-agent payment serve'
    },
    feed: {
      filters: {
        walletName: 'main'
      },
      items: handoffRequestIds.map((requestId) => ({ requestId }))
    },
    recommendedCommands: {
      serve: 'zk-agent payment serve'
    }
  };

  const handoffs = new Map(
    handoffRequestIds.map((requestId) => [
      `${url}/handoffs/${requestId}.json`,
      {
        ok: true,
        requestId,
        handoff: {
          settlement: {
            status: 'approval_pending'
          }
        },
        integrationLayer: {
          serveSurface: 'zk-agent payment serve'
        },
        recommendedCommands: {
          serve: 'zk-agent payment serve'
        }
      }
    ])
  );

  return {
    fetchText: async (requestUrl) => {
      assert.equal(requestUrl, `${url}/`);
      return {
        ok: true,
        status: 200,
        body: '<html><body>Operator-controlled publish bundle</body></html>',
        headers: new Headers({
          'content-type': 'text/html; charset=utf-8'
        })
      };
    },
    fetchJson: async (requestUrl) => {
      if (requestUrl === `${url}/health`) {
        return {
          ok: true,
          status: 200,
          body: JSON.stringify({
            ok: true,
            service: 'zk-agent-payment-static',
            mode: 'operator-controlled-static-export',
            origin: 'http://127.0.0.1:4495',
            publicOrigin: url
          }),
          json: {
            ok: true,
            service: 'zk-agent-payment-static',
            mode: 'operator-controlled-static-export',
            origin: 'http://127.0.0.1:4495',
            publicOrigin: url
          },
          headers: new Headers({
            'content-type': 'application/json; charset=utf-8'
          })
        };
      }

      if (requestUrl === `${url}/manifest.json`) {
        return {
          ok: true,
          status: 200,
          body: JSON.stringify(manifest),
          json: manifest,
          headers: new Headers({
            'content-type': 'application/json; charset=utf-8'
          })
        };
      }

      if (requestUrl === `${url}/workspace.json`) {
        return {
          ok: true,
          status: 200,
          body: JSON.stringify(workspace),
          json: workspace,
          headers: new Headers({
            'content-type': 'application/json; charset=utf-8'
          })
        };
      }

      if (requestUrl === `${url}/feed.json`) {
        return {
          ok: true,
          status: 200,
          body: JSON.stringify(feed),
          json: feed,
          headers: new Headers({
            'content-type': 'application/json; charset=utf-8'
          })
        };
      }

      const handoff = handoffs.get(requestUrl);
      if (handoff) {
        return {
          ok: true,
          status: 200,
          body: JSON.stringify(handoff),
          json: handoff,
          headers: new Headers({
            'content-type': 'application/json; charset=utf-8'
          })
        };
      }

      throw new Error(`Unexpected fetchJson URL: ${requestUrl}`);
    },
    nowIso: () => options.nowIso || '2026-10-02T09:00:00.000Z'
  };
}

test('payment hosted preview plan exposes repeated hosted-preview rehearsal intent', async () => {
  const result = await runSmokePaymentHostedPreview(
    baseOptions({
      plan: true,
      repeatCount: 2,
      requestId: 'req-1'
    })
  );

  assert.equal(result.ok, true);
  assert.equal(result.plan, true);
  assert.equal(result.repeatCount, 2);
  assert.equal(result.totalRuns, 2);
  assert.equal(result.totalSteps, 12);
  assert.equal(result.steps.length, 6);
  assert.equal(result.runs.length, 2);
  assert.equal(result.seriesIntent, 'repeat-hosted-preview-rehearsal');
});

test('payment hosted preview aggregates repeated successful runs into one evidence summary', async () => {
  const result = await runSmokePaymentHostedPreview(
    baseOptions({
      repeatCount: 2
    }),
    mockRuntime({
      handoffRequestIds: ['req-1', 'req-2']
    })
  );

  assert.equal(result.ok, true);
  assert.equal(result.phase, 'payment-hosted-preview-series-validated');
  assert.equal(result.repeatCount, 2);
  assert.equal(result.completedRuns, 2);
  assert.equal(result.failedRun, undefined);
  assert.equal(result.publicOrigin, 'https://pay.example.test');
  assert.equal(result.publicOriginLooksLocal, false);
  assert.equal(result.externallyReachable, true);
  assert.equal(result.handoff.requestId, 'req-1');
  assert.equal(result.summary.handoffCount, 2);
  assert.equal(result.runs.length, 2);
  assert.equal(result.runs[0]?.phase, 'payment-hosted-preview-validated');
  assert.equal(result.runs[1]?.feed.items, 2);
});

test('payment hosted preview can persist a structured evidence report', async () => {
  const writes: Array<{ reportFile: string; payload: unknown }> = [];

  const result = await runSmokePaymentHostedPreview(
    baseOptions({
      saveReport: true,
      reportFile: '/tmp/payment-hosted-preview-report.json'
    }),
    {
      ...mockRuntime(),
      writeReport: async (reportFile, payload) => {
        writes.push({ reportFile, payload });
      }
    }
  );

  assert.equal(result.ok, true);
  assert.equal(result.reportType, 'payment-hosted-preview-report');
  assert.equal(result.reportGeneratedAt, '2026-10-02T09:00:00.000Z');
  assert.equal(result.reportFile, '/tmp/payment-hosted-preview-report.json');
  assert.equal(result.reportSaved, true);
  assert.equal(writes.length, 1);
  assert.equal(writes[0]?.reportFile, '/tmp/payment-hosted-preview-report.json');
  assert.equal(
    (writes[0]?.payload as { reportType?: string }).reportType,
    'payment-hosted-preview-report'
  );
});

test('payment hosted preview rejects local URLs unless explicitly allowed', async () => {
  await assert.rejects(
    async () =>
      await runSmokePaymentHostedPreview(
        baseOptions({
          url: 'http://127.0.0.1:4495'
        }),
        mockRuntime({
          url: 'http://127.0.0.1:4495'
        })
      ),
    /still looks local/
  );
});

test('payment hosted preview reports manifest-selection failures cleanly', async () => {
  const result = await runSmokePaymentHostedPreview(
    baseOptions({
      requestId: 'missing'
    }),
    mockRuntime({
      handoffRequestIds: ['req-1']
    })
  );

  assert.equal(result.ok, false);
  assert.equal(result.phase, 'failed');
  assert.equal(result.failedRun, 1);
  assert.equal(result.failedStep, 'manifest');
  assert.equal(result.failure?.id, 'manifest');
  assert.match(result.failure?.errorMessage || '', /does not contain the requested handoff entry/);
  assert.equal(result.runs.length, 1);
  assert.equal(result.runs[0]?.ok, false);
  assert.equal(result.runs[0]?.failure?.id, 'manifest');
});
