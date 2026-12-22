// Internal fixture worker: a real fresh process, but still only mock providers.
import assert from 'node:assert/strict';
import { isAbsolute } from 'node:path';

import { createWorkflowEvaluationFixture, withoutEvaluationNetwork } from './workflow-fixture.mjs';

assert.equal(process.env.ZK_AGENT_ENFORCE_TEST_STORAGE, '1');
assert.ok(process.env.ZK_AGENT_STORAGE_DIR && isAbsolute(process.env.ZK_AGENT_STORAGE_DIR));

await withoutEvaluationNetwork(async (network) => {
  const fixture = await createWorkflowEvaluationFixture({ seed: false });
  const result = await fixture.call();
  process.stdout.write(`${JSON.stringify({
    result: { ok: result.ok, errorCode: result.ok ? null : result.error.code },
    metrics: fixture.metrics,
    networkAttempts: network.attempts
  })}\n`);
});
