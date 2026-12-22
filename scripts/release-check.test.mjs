import assert from 'node:assert/strict';
import test from 'node:test';

import {
  plansReleaseStageGatePattern,
  projectStateReleaseStageAssessmentPattern
} from '../packages/zk-agent-cli/scripts/release-check.mjs';

test('release-check accepts the stable PLANS gate wording', () => {
  const plans = `# zk-agent-cli Plan

## Current baseline

- current public hosted-preview proof:
  \`payment publish -> payment serve -> verify-preview\`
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
- next planned product line: \`1.1.x\`
- current focus: move from \`1.0.1\` shell tightening into machine-contract
  hardening, AI-native distribution, guardrailed DeFi, and early Agent Pay
  platform primitives

## Current public baseline

- current public hosted-preview proof:
  \`payment publish -> payment serve -> verify-preview\`
`;

  assert.match(projectState, projectStateReleaseStageAssessmentPattern);
});

test('release-check accepts the approved protected-workflow focus but not an empty assessment', () => {
  const state = `## Snapshot
- current stable release: \`1.1.0\`
- next planned product line: \`2.0.0\` development target; package versions unchanged
- current focus: protected native/token workflow execution and explicit legacy /
  custom-adapter boundaries, before protocol breadth or hosted platform expansion
`;
  assert.match(state, projectStateReleaseStageAssessmentPattern);
  assert.doesNotMatch(state.replace(/current focus:[\s\S]*/, 'current focus: '), projectStateReleaseStageAssessmentPattern);
});
