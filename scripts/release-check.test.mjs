import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  assertCurrentVersionDocs,
  assertReleaseStageDocs,
  assertRepositoryDocs,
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

test('release-check accepts the EVM-first/B2B focus without prescribing a roadmap', () => {
  const state = `## Snapshot
- current stable release: \`1.1.0\`
- next planned product line: \`2.0.0\` development target; package versions unchanged
- current focus: accepted ADR-0002/EVM-first capability batch, then reliable payment
  and a supervised B2B pilot; existing execution boundaries remain required.

## Current public baseline
`;
  assert.match(state, projectStateReleaseStageAssessmentPattern);
});

test('release-check requires non-empty snapshot fields within the Snapshot section', () => {
  const state = `## Snapshot
- current stable release: \`1.1.0\`
- next planned product line: \`2.0.0\`
- current focus: protected native/token workflow execution and explicit legacy /
  custom-adapter boundaries, before protocol breadth or hosted platform expansion
`;
  for (const invalidState of [
    state.replace(/^- current focus:.*\n/m, '- current focus:   \n'),
    state.replace(/^- current focus:.*\n/m, '- current focus:\t\n'),
    state.replace(/^- current focus:[\s\S]*/m, '- current focus: \n\n## Later section\n- current focus: move from `1.0.1` shell tightening into machine-contract hardening, AI-native distribution, guardrailed DeFi, and early Agent Pay platform primitives\n'),
    state.replace('## Snapshot', '## Historical snapshot'),
    state.replace('- current stable release:', '## Later section\n- current stable release:'),
    state.replace('`1.1.0`', '``'),
    state.replace('- next planned product line:', '- previous planned product line:'),
    state.replace('`2.0.0`', '``'),
    state.replace(/^- current focus:[\s\S]*/m, '')
  ]) {
    assert.doesNotMatch(invalidState, projectStateReleaseStageAssessmentPattern);
  }
  assert.match(state.replaceAll('\n', '\r\n'), projectStateReleaseStageAssessmentPattern);
});


test('current repository docs satisfy the actual release-document assertions', () => {
  const readDoc = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const version = JSON.parse(readDoc('package.json')).version;
  const rootReadme = readDoc('README.md');
  const plans = readDoc('PLANS.md');
  const projectState = readDoc('PROJECT_STATE.md');
  const releaseGateDoc = readDoc('docs/11-npm-release-gate.md');

  assertRepositoryDocs(
    rootReadme,
    readDoc('skills/QUICKSTART.md'),
    readDoc('skills/SKILL.md'),
    readDoc('docs/21-clean-machine-first-run-walkthrough.md')
  );
  assertReleaseStageDocs({
    packageReadme: readDoc('packages/zk-agent-cli/README.md'),
    rootReadme,
    plans,
    projectState,
    releaseGateDoc,
    hostedBaselineDoc: readDoc('docs/16-hosted-approval-operated-baseline.md'),
    agentPayDemoDoc: readDoc('docs/20-agent-pay-demo-narrative.md')
  });
  assertCurrentVersionDocs({
    version,
    rootReadme,
    changelog: readDoc('CHANGELOG.md'),
    releaseNotes: readDoc(`docs/history/releases/${version}.md`),
    plans,
    projectState,
    releaseGateDoc
  });
});

function unpublishedCandidateFixture() {
  const version = '2.0.0-beta.1';
  const notes = `./docs/history/releases/${version}.md`;
  return {
    version,
    rootReadme: `Current public stage: \`1.1.0\`.\nPrepared candidate: \`${version}\` (unpublished).`,
    changelog: `<!-- release-prepared:start -->\n- version: \`${version}\`\n- publication status: \`unpublished\`\n- notes: [${version}](${notes})\n<!-- release-prepared:end -->\n<!-- release-current:start -->\n- version: \`1.1.0\`\n<!-- release-current:end -->\n<!-- release-history:start -->\n- \`1.1.0\`\n<!-- release-history:end -->`,
    releaseNotes: `# zk-agent-cli ${version}\nRelease date: \`TBD\`\nPublication status: \`unpublished\`\n- Intended publish tag: \`beta\` (not assigned; registry not queried)\nRelease stage: \`beta\``,
    plans: '- release stage: `beta`',
    projectState: `- current stable release: \`1.1.0\`\n- package stage: \`${version}\``,
    releaseGateDoc: `Prepared candidate: \`${version}\` (unpublished).`
  };
}

test('release alignment accepts a separately marked unpublished candidate without changing latest', () => {
  assertCurrentVersionDocs(unpublishedCandidateFixture());
});

for (const [label, mutate] of [
  ['candidate mismatch', x => { x.rootReadme = x.rootReadme.replace('Prepared candidate: `2.0.0-beta.1`', 'Prepared candidate: `2.0.0-beta.2`'); }],
  ['candidate falsely called published', x => { x.rootReadme = x.rootReadme.replace('Current public stage: `1.1.0`', 'Current public stage: `2.0.0-beta.1`'); }],
  ['stable baseline mismatch', x => { x.projectState = x.projectState.replace('1.1.0', '1.0.0'); }],
  ['candidate inserted into shipped history', x => { x.changelog = x.changelog.replace('<!-- release-history:end -->', '- `2.0.0-beta.1`\n<!-- release-history:end -->'); }],
  ['claimed publication date', x => { x.releaseNotes = x.releaseNotes.replace('`TBD`', '`2026-12-26`'); }],
  ['fabricated registry tags', x => { x.releaseNotes += '\n- `latest -> 2.0.0-beta.1`'; }],
  ['wrong publish tag', x => { x.releaseNotes = x.releaseNotes.replace('tag: `beta`', 'tag: `latest`'); }],
  ['wrong release stage', x => { x.releaseNotes = x.releaseNotes.replace('stage: `beta`', 'stage: `stable`'); }],
  ['missing candidate gate', x => { x.releaseGateDoc = ''; }]
]) {
  test(`unpublished alignment rejects ${label}`, () => {
    const fixture = unpublishedCandidateFixture(); mutate(fixture);
    assert.throws(() => assertCurrentVersionDocs(fixture));
  });
}


function nextBetaCandidateFixture() {
  const fixture = unpublishedCandidateFixture();
  for (const key of Object.keys(fixture)) fixture[key] = fixture[key].replaceAll('2.0.0-beta.1', '2.0.0-beta.2');
  fixture.rootReadme = fixture.rootReadme.replace('Current public stage: `1.1.0`', 'Current public stage: `2.0.0-beta.1`');
  fixture.changelog = fixture.changelog.replace('<!-- release-current:start -->\n- version: `1.1.0`',
    '<!-- release-current:start -->\n- version: `2.0.0-beta.1`\n- dist-tags: `beta -> 2.0.0-beta.1`, `latest -> 1.1.0`');
  return fixture;
}

test('next unpublished beta preserves distinct published beta and stable latest baselines', () => {
  assertCurrentVersionDocs(nextBetaCandidateFixture());
});

for (const [label, mutate] of [
  ['missing stable latest', x => { x.changelog = x.changelog.replace(', `latest -> 1.1.0`', ''); }],
  ['prerelease latest', x => { x.changelog = x.changelog.replace('latest -> 1.1.0', 'latest -> 2.0.0-beta.1'); }],
  ['state promotes old beta to stable', x => { x.projectState = x.projectState.replace('current stable release: `1.1.0`', 'current stable release: `2.0.0-beta.1`'); }],
  ['mismatched stable state', x => { x.projectState = x.projectState.replace('1.1.0', '1.0.0'); }],
  ['mismatched published release', x => { x.changelog = x.changelog.replace('- version: `2.0.0-beta.1`', '- version: `1.1.0`'); }]
]) {
  test(`next unpublished beta rejects ${label}`, () => {
    const fixture = nextBetaCandidateFixture(); mutate(fixture);
    assert.throws(() => assertCurrentVersionDocs(fixture));
  });
}

test('npm beta manual pins installation and does not escape the published package', () => {
  const readme = readFileSync(new URL('../packages/zk-agent-cli/README.md', import.meta.url), 'utf8');
  const pkg = JSON.parse(readFileSync(new URL('../packages/zk-agent-cli/package.json', import.meta.url), 'utf8'));
  assert.ok(readme.includes(`npx ${pkg.name}@${pkg.version} --help`));
  assert.ok(readme.includes(`npm install -g ${pkg.name}@${pkg.version}`));
  assert.doesNotMatch(readme, /\]\(\.\.\//, 'npm docs must not depend on omitted parent directories');
  assert.doesNotMatch(readme, /npx zk-agent-cli(?=\s|`)/, 'beta examples must select the beta version');
  assert.match(readme, /Node\.js \*\*>=24\*\*/);
  assert.match(readme, /8022833[\s\S]*separate from[\s\S]*Era312/);
  assert.match(readme, /not USDC\/USDT/);
  assert.match(readme, /not permission to resend/);
  assert.match(readme, /No profile is an OS sandbox/);
});


function publishedBetaFixture() {
  const version = '2.0.0-beta.1';
  const notes = `./docs/history/releases/${version}.md`;
  return {
    version,
    rootReadme: `Current public stage: \`${version}\`.`,
    changelog: `- notes: [${version}](${notes})\n- \`${version}\` (\`2026-12-26\`) - [release notes](${notes})`,
    releaseNotes: `# zk-agent-cli ${version}\n- \`latest -> 1.1.0\`\n- \`beta -> ${version}\``,
    plans: '- release stage: `beta`',
    projectState: `- current stable release: \`1.1.0\`\n- package stage: \`${version}\``,
    releaseGateDoc: ''
  };
}

test('published beta records beta while preserving the stable latest tag', () => {
  assertCurrentVersionDocs(publishedBetaFixture());
});

test('published beta rejects a latest promotion or missing beta tag', () => {
  const promoted = publishedBetaFixture();
  promoted.releaseNotes = promoted.releaseNotes.replace('latest -> 1.1.0', 'latest -> 2.0.0-beta.1');
  assert.throws(() => assertCurrentVersionDocs(promoted), /preserved stable latest/);
  const untagged = publishedBetaFixture();
  untagged.releaseNotes = untagged.releaseNotes.replace('beta -> 2.0.0-beta.1', 'rc -> 2.0.0-beta.1');
  assert.throws(() => assertCurrentVersionDocs(untagged), /beta dist-tag/);
});
