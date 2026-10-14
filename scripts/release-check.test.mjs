import assert from 'node:assert/strict';
import test from 'node:test';

import {
  plansReleaseStageGatePattern,
  projectStateReleaseStageAssessmentPattern
} from '../packages/zk-agent-cli/scripts/release-check.mjs';

test('release-check accepts the stable PLANS gate wording', () => {
  const plans = `# zk-agent-cli Plan

## Current baseline

- \`validate:release\` is the stable-line minimum machine gate

## Default restart checks

- public-shell or packaged-surface changes:
  \`pnpm validate:release\`
- hosted-approval behavior changes:
  \`pnpm validate:rc\`
`;

  assert.match(plans, plansReleaseStageGatePattern);
});

test('release-check accepts the stable-line PROJECT_STATE focus wording', () => {
  const projectState = `# zk-agent-cli Project State

## Snapshot

- current stable release: \`1.0.1\`
- next patch target: \`1.0.2\`
- current focus: tighten the public shell, keep release/docs low-drift, and
  make the Agent Pay hosted-preview proof easier to understand
`;

  assert.match(projectState, projectStateReleaseStageAssessmentPattern);
});
