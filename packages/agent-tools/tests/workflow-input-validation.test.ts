import assert from 'node:assert/strict';
import test from 'node:test';

import { withEvaluationStorage, withoutEvaluationNetwork, createWorkflowEvaluationFixture } from '../evals/workflow-fixture.mjs';

for (const tool of ['workflowRunTool', 'workflowSendNativeTool', 'workflowAutoTool', 'workflowPayTool', 'workflowRunByCheckpointTool']) {
  test(`${tool} rejects missing amount before a mock write or checkpoint update`, async () => {
    await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
      const fixture = await createWorkflowEvaluationFixture();
      const goal = { ...fixture.goal, amount: undefined };
      if (tool === 'workflowRunByCheckpointTool') await fixture.updateCheckpoint({ goal });
      const before = await fixture.checkpoint();
      const result = await fixture.call(tool, tool === 'workflowRunByCheckpointTool'
        ? { requestId: before.requestId }
        : { walletName: fixture.wallet.walletName, intent: 'send-native', goal,
          to: goal.to, broadcast: true, createCheckpoint: true, executeWhenReady: true });
      assert.equal(result.ok, false);
      assert.equal(result.error?.code, 'WORKFLOW_INPUT_INVALID');
      assert.equal(fixture.metrics.writeCalls, 0);
      assert.deepEqual(await fixture.checkpoint(), before);
    }));
  });
}

test('direct workflow does not coerce a string false to a broadcast', async () => {
  await withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
    const fixture = await createWorkflowEvaluationFixture();
    const result = await fixture.call('workflowRunTool', {
      walletName: fixture.wallet.walletName, intent: 'send-native', goal: fixture.goal, broadcast: 'false'
    });
    assert.equal(result.ok, false);
    assert.equal(result.error?.code, 'WORKFLOW_INPUT_INVALID');
    assert.equal(fixture.metrics.writeCalls, 0);
  }));
});
