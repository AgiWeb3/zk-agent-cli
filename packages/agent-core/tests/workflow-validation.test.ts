import assert from 'node:assert/strict';
import test from 'node:test';

import { AgentError, runWorkflow, type WorkflowRunDeps, type WorkflowRunInput } from '../src/index.js';

const address = `0x${'11'.repeat(20)}`;
const base = { intent: 'send-native', broadcast: false, goal: { intent: 'send-native', to: address, amount: '0.001' } };
const invalid = [
  ['intent mismatch', { ...base, intent: 'send-token' }, 'WORKFLOW_GOAL_INTENT_MISMATCH'],
  ['missing goal', { ...base, goal: undefined }, 'WORKFLOW_INPUT_INVALID'],
  ['array goal', { ...base, goal: [] }, 'WORKFLOW_INPUT_INVALID'],
  ['unknown intent', { ...base, intent: 'other' }, 'WORKFLOW_INPUT_INVALID'],
  ['missing recipient', { ...base, goal: { ...base.goal, to: undefined } }, 'WORKFLOW_INPUT_INVALID'],
  ['malformed recipient', { ...base, goal: { ...base.goal, to: 'recipient' } }, 'WORKFLOW_INPUT_INVALID'],
  ['missing amount', { ...base, goal: { ...base.goal, amount: undefined } }, 'WORKFLOW_INPUT_INVALID'],
  ['numeric amount', { ...base, goal: { ...base.goal, amount: 1 } }, 'WORKFLOW_INPUT_INVALID'],
  ['negative amount', { ...base, goal: { ...base.goal, amount: '-1' } }, 'WORKFLOW_INPUT_INVALID'],
  ['exponent amount', { ...base, goal: { ...base.goal, amount: '1e3' } }, 'WORKFLOW_INPUT_INVALID'],
  ['excess precision', { ...base, goal: { ...base.goal, amount: '0.0000000000000000001' } }, 'WORKFLOW_INPUT_INVALID'],
  ['string broadcast', { ...base, broadcast: 'false' }, 'WORKFLOW_INPUT_INVALID'],
  ['string sync', { ...base, autoSync: 'true' }, 'WORKFLOW_INPUT_INVALID'],
  ['missing token', { ...base, intent: 'send-token', goal: { ...base.goal, intent: 'send-token', decimals: 6 } }, 'WORKFLOW_INPUT_INVALID'],
  ['fractional decimals', { ...base, intent: 'send-token', goal: { ...base.goal, intent: 'send-token', tokenAddress: address, decimals: 1.5 } }, 'WORKFLOW_INPUT_INVALID']
] as const;

for (const [label, input, code] of invalid) {
  test(`invalid workflow ${label} fails before any provider access`, async () => {
    let accesses = 0;
    const deps = new Proxy({}, { get() { accesses++; throw new Error('Provider was accessed'); } });
    await assert.rejects(() => runWorkflow(input as unknown as WorkflowRunInput, deps as WorkflowRunDeps), (error) => {
      assert.ok(error instanceof AgentError);
      assert.equal(error.code, code);
      return true;
    });
    assert.equal(accesses, 0);
  });
}

test('valid native/token decimal inputs preserve zero and provider-supported whitespace', async () => {
  const { assertWorkflowExecutionInput } = await import('../src/index.js');
  for (const amount of ['0', '0.000', ' 0.001 ', '1000000000000000000000000.1']) {
    assert.doesNotThrow(() => assertWorkflowExecutionInput({ ...base, goal: { ...base.goal, amount } }));
  }
  assert.doesNotThrow(() => assertWorkflowExecutionInput({ intent: 'send-token', goal: {
    intent: 'send-token', to: address, tokenAddress: address, decimals: 6, amount: '1.000001'
  } }));
  assert.throws(() => assertWorkflowExecutionInput({ intent: 'send-token', goal: {
    intent: 'send-token', to: address, tokenAddress: address, decimals: 6, amount: '1.0000001'
  } }), { code: 'WORKFLOW_INPUT_INVALID' });
});
