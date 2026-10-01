import assert from 'node:assert/strict';
import test from 'node:test';

import {
  plansReleaseStageGatePattern,
  projectStateReleaseStageAssessmentPattern
} from '../packages/zk-agent-cli/scripts/release-check.mjs';

test('release-check accepts the stable PLANS gate wording', () => {
  const plans = `# zk-agent-cli Plan

## Current stage

- release stage: \`stable\`

## Next stable gate

- \`validate:release\` passes
- \`validate:rc\` passes whenever hosted approval or relay behavior changes
`;

  assert.match(plans, plansReleaseStageGatePattern);
});

test('release-check accepts the post-1.0.0 PROJECT_STATE focus wording', () => {
  const projectState = `# zk-agent-cli Project State

## Snapshot

- package stage: \`1.0.0\`
- current focus: post-\`1.0.0\` product-shell tightening, benchmark-gap closure
  versus \`polygon-agent-cli\`, and Agent Pay platform shaping
`;

  assert.match(projectState, projectStateReleaseStageAssessmentPattern);
});
