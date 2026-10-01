import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  releaseFinalReviewRelativePath,
  releaseFinalReviewsRelativeDir,
  resolveReleaseFinalReviewsDir
} from './release-doc-paths.mjs';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const workspaceRoot = resolve(scriptDir, '..');
const preferredBinDir = dirname(process.execPath);
const executionEnv = {
  ...process.env,
  PATH: process.env.PATH ? `${preferredBinDir}:${process.env.PATH}` : preferredBinDir
};

const METADATA_START = '<!-- release-rehearsal-json:start -->';
const METADATA_END = '<!-- release-rehearsal-json:end -->';

const CONTRACT_GROUPS = [
  {
    id: 'public-shell',
    title: 'Public shell contract',
    files: [
      'README.md',
      'packages/zk-agent-cli/README.md',
      'skills/QUICKSTART.md',
      'docs/16-hosted-approval-operated-baseline.md',
      'docs/20-agent-pay-demo-narrative.md',
      'docs/21-clean-machine-first-run-walkthrough.md',
      'packages/zk-agent-cli/src/cli.ts',
      'packages/zk-agent-cli/src/commands/setup.ts',
      'packages/zk-agent-cli/src/commands/next.ts',
      'packages/zk-agent-cli/src/commands/relay.ts'
    ]
  },
  {
    id: 'release-gate',
    title: 'Release gate and checklist contract',
    files: [
      'docs/11-npm-release-gate.md',
      'docs/17-release-checklist.md',
      'docs/19-1.0.0-readiness-checklist.md',
      'scripts/release-checklist.mjs',
      'scripts/validate-release.mjs'
    ]
  },
  {
    id: 'json-contract',
    title: 'Operator JSON contract boundary',
    files: [
      'docs/10-operator-json-contract.md',
      'packages/zk-agent-cli/scripts/release-check.mjs',
      'packages/zk-agent-cli/tests/setup-cli.test.mjs',
      'scripts/validate-release.test.mjs'
    ]
  }
];

function printHelp() {
  process.stdout.write(
    [
      'Usage:',
      '  pnpm review:release -- [--previous <path>] [--write] [--output <path>] [--json]',
      '',
      'What it does:',
      '  1. Re-runs validate:release in JSON mode.',
      '  2. Fingerprints the current public shell, release gate, and operator JSON contract sources.',
      '  3. Compares the current fingerprints with the newest earlier final-release rehearsal artifact.',
      '  4. Writes one repo-tracked final-release rehearsal artifact when --write is used.',
      '',
      'Defaults:',
      `  --output defaults to ${releaseFinalReviewsRelativeDir}/<YYYY-MM-DDTHH-mm-ss>-release.md when --write is used.`,
      `  --previous defaults to the newest earlier artifact under ${releaseFinalReviewsRelativeDir}/.`,
      '',
      'Notes:',
      '  This script does not promote the package to 1.0.0 by itself.',
      '  It exists to make the "two consecutive final rehearsals without contract churn" gate explicit and reviewable.'
    ].join('\n') + '\n'
  );
}

function parseArgs(argv) {
  const options = {
    previous: '',
    output: '',
    write: false,
    json: false
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === '--') {
      continue;
    }

    if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    }

    if (arg === '--previous') {
      const value = argv[index + 1];
      if (!value || value.startsWith('--')) {
        throw new Error('--previous requires a value.');
      }
      options.previous = value.trim();
      index += 1;
      continue;
    }

    if (arg === '--output') {
      const value = argv[index + 1];
      if (!value || value.startsWith('--')) {
        throw new Error('--output requires a value.');
      }
      options.output = value.trim();
      index += 1;
      continue;
    }

    if (arg === '--write') {
      options.write = true;
      continue;
    }

    if (arg === '--json') {
      options.json = true;
      continue;
    }

    throw new Error(`Unknown argument: ${arg}`);
  }

  return options;
}

function shellQuote(value) {
  return /[\s"'$`\\]/.test(value) ? JSON.stringify(value) : value;
}

function formatNodeCommand(args) {
  return [process.execPath, ...args].map(shellQuote).join(' ');
}

function formatPnpmReviewCommand(options, write) {
  const args = ['pnpm', 'review:release', '--'];
  if (options.previous) {
    args.push('--previous', options.previous);
  }
  if (write) {
    args.push('--write');
  }
  if (options.output) {
    args.push('--output', options.output);
  }
  return args.map(shellQuote).join(' ');
}

function reviewOutputPath(options) {
  const stamp = new Date().toISOString().replace(/:/g, '-').replace(/\..+$/, '');
  const relativePath = options.output || releaseFinalReviewRelativePath(stamp);
  return resolve(workspaceRoot, relativePath);
}

function validateReleaseCommandArgs() {
  return ['scripts/validate-release.mjs', '--json'];
}

function runValidateRelease() {
  const args = validateReleaseCommandArgs();

  try {
    const stdout = execFileSync(process.execPath, args, {
      cwd: workspaceRoot,
      encoding: 'utf8',
      env: executionEnv,
      stdio: ['ignore', 'pipe', 'pipe']
    }).trim();

    assert.notEqual(stdout, '', 'validate:release JSON output was empty.');
    return {
      command: formatNodeCommand(args),
      summary: JSON.parse(stdout)
    };
  } catch (error) {
    const stdout = String(error.stdout || '').trim();
    const stderr = String(error.stderr || '').trim();
    const message = [stdout, stderr].filter(Boolean).join('\n').trim();
    throw new Error(['review:release failed while running validate:release', message].filter(Boolean).join('\n'));
  }
}

function contractFileSummary(relativePath) {
  const absolutePath = join(workspaceRoot, relativePath);
  const content = fs.readFileSync(absolutePath, 'utf8');
  return {
    path: relativePath,
    bytes: Buffer.byteLength(content, 'utf8'),
    sha256: createHash('sha256').update(relativePath).update('\n').update(content).digest('hex')
  };
}

function fingerprintGroup(group) {
  const files = group.files.map((file) => contractFileSummary(file));
  const digest = createHash('sha256');
  for (const file of files) {
    digest.update(file.path);
    digest.update('\n');
    digest.update(file.sha256);
    digest.update('\n');
  }
  return {
    id: group.id,
    title: group.title,
    sha256: digest.digest('hex'),
    files
  };
}

function buildContractFingerprints() {
  const groups = CONTRACT_GROUPS.map((group) => fingerprintGroup(group));
  const overallDigest = createHash('sha256');
  for (const group of groups) {
    overallDigest.update(group.id);
    overallDigest.update('\n');
    overallDigest.update(group.sha256);
    overallDigest.update('\n');
  }
  return {
    groups,
    overallSha256: overallDigest.digest('hex')
  };
}

function extractEmbeddedMetadata(markdown) {
  const match = markdown.match(
    /<!-- release-rehearsal-json:start -->\n([\s\S]*?)\n<!-- release-rehearsal-json:end -->/
  );
  if (!match) {
    return null;
  }

  try {
    return JSON.parse(match[1]);
  } catch {
    return null;
  }
}

function releaseReviewDirectory() {
  return resolveReleaseFinalReviewsDir(workspaceRoot);
}

function locatePreviousArtifact(options, currentOutputPath) {
  if (options.previous) {
    const resolved = resolve(options.previous);
    if (!fs.existsSync(resolved)) {
      throw new Error(`Previous release rehearsal artifact not found: ${resolved}`);
    }
    const markdown = fs.readFileSync(resolved, 'utf8');
    return {
      path: resolved,
      markdown,
      metadata: extractEmbeddedMetadata(markdown)
    };
  }

  const directory = releaseReviewDirectory();
  if (!fs.existsSync(directory)) {
    return null;
  }

  const candidates = fs
    .readdirSync(directory)
    .filter((entry) => entry.endsWith('.md') && entry !== 'README.md')
    .map((entry) => join(directory, entry))
    .filter((entry) => resolve(entry) !== resolve(currentOutputPath))
    .sort()
    .reverse();

  for (const candidate of candidates) {
    const markdown = fs.readFileSync(candidate, 'utf8');
    const metadata = extractEmbeddedMetadata(markdown);
    if (!metadata) continue;
    return {
      path: candidate,
      markdown,
      metadata
    };
  }

  return null;
}

function compareFingerprints(current, previousArtifact) {
  if (!previousArtifact?.metadata?.contractFingerprints) {
    return {
      previousFound: false,
      previousPath: previousArtifact?.path || null,
      previousGeneratedAt: previousArtifact?.metadata?.generatedAt || null,
      previousOverallSha256: previousArtifact?.metadata?.contractFingerprints?.overallSha256 || null,
      allGroupsMatch: false,
      changedGroups: current.groups.map((group) => ({
        id: group.id,
        title: group.title,
        currentSha256: group.sha256,
        previousSha256: null
      })),
      consecutiveStableRuns: 1
    };
  }

  const previousGroups = new Map(
    (previousArtifact.metadata.contractFingerprints.groups || []).map((group) => [group.id, group])
  );
  const changedGroups = [];

  for (const group of current.groups) {
    const previousGroup = previousGroups.get(group.id);
    if (!previousGroup || previousGroup.sha256 !== group.sha256) {
      changedGroups.push({
        id: group.id,
        title: group.title,
        currentSha256: group.sha256,
        previousSha256: previousGroup?.sha256 || null
      });
    }
  }

  const allGroupsMatch = changedGroups.length === 0;
  const previousStableRuns = Number.isInteger(previousArtifact.metadata.consecutiveStableRuns)
    ? previousArtifact.metadata.consecutiveStableRuns
    : 1;

  return {
    previousFound: true,
    previousPath: previousArtifact.path,
    previousGeneratedAt: previousArtifact.metadata.generatedAt || null,
    previousOverallSha256: previousArtifact.metadata.contractFingerprints.overallSha256 || null,
    allGroupsMatch,
    changedGroups,
    consecutiveStableRuns: allGroupsMatch ? previousStableRuns + 1 : 1
  };
}

function buildReview(options, validation, contractFingerprints, comparison, reviewFile) {
  const generatedAt = new Date().toISOString();
  const reviewReady = validation.summary.ok === true;
  const remainingManualChecks = [];

  if (comparison.consecutiveStableRuns < 2) {
    remainingManualChecks.push({
      id: 'repeat-final-release-rehearsal',
      status: 'manual',
      title: 'Run one more final release rehearsal without contract churn',
      command: 'pnpm review:release --write',
      reason: comparison.previousFound
        ? 'The current rehearsal changed at least one tracked contract group, so the consecutive stable-run count reset.'
        : 'Two consecutive stable final release rehearsals need at least one earlier repo-tracked artifact to compare against.'
    });
  }

  remainingManualChecks.push({
    id: 'final-stage-judgment',
    status: 'manual',
    title: 'Record the explicit 1.0.0 promotion judgment',
    command: 'Review the latest RC artifact and the latest final-release rehearsal artifact together before promoting.',
    reason:
      'The final release decision remains manual even when the machine gate and rehearsal series are both green.'
  });

  return {
    ok: true,
    generatedAt,
    currentStage: 'rc',
    targetStage: '1.0.0',
    validateReleaseCommand: validation.command,
    reviewCommand: formatPnpmReviewCommand(options, true),
    reviewReady,
    promoteNow: false,
    reviewFile,
    validationSteps: validation.summary.steps,
    contractFingerprints,
    comparison,
    consecutiveStableRuns: comparison.consecutiveStableRuns,
    finalRehearsalSeriesReady: reviewReady && comparison.consecutiveStableRuns >= 2,
    remainingManualChecks
  };
}

function buildEmbeddedMetadata(review) {
  return {
    generatedAt: review.generatedAt,
    currentStage: review.currentStage,
    targetStage: review.targetStage,
    consecutiveStableRuns: review.consecutiveStableRuns,
    finalRehearsalSeriesReady: review.finalRehearsalSeriesReady,
    contractFingerprints: review.contractFingerprints
  };
}

function buildMarkdown(review) {
  const validationLines = review.validationSteps
    .map(
      (step) =>
        `- \`${step.ok ? 'passed' : 'failed'}\` ${step.title}\n  - command: \`${step.command}\`\n  - duration: \`${step.durationMs}ms\``
    )
    .join('\n');

  const fingerprintLines = review.contractFingerprints.groups
    .map(
      (group) =>
        `- ${group.title}: \`${group.sha256}\`\n  - files: ${group.files
          .map((file) => `\`${file.path}\``)
          .join(', ')}`
    )
    .join('\n');

  const comparisonLines = !review.comparison.previousFound
    ? [
        '- previous artifact found: `false`',
        '- consecutive stable runs: `1`',
        '- note: no earlier final-release rehearsal artifact was available for comparison'
      ]
    : [
        '- previous artifact found: `true`',
        `- previous artifact: \`${relative(workspaceRoot, review.comparison.previousPath)}\``,
        `- previous generated at: \`${review.comparison.previousGeneratedAt}\``,
        `- previous overall fingerprint: \`${review.comparison.previousOverallSha256}\``,
        `- all tracked groups match: \`${review.comparison.allGroupsMatch}\``,
        `- consecutive stable runs: \`${review.comparison.consecutiveStableRuns}\``,
        ...(review.comparison.changedGroups.length === 0
          ? ['- changed groups: none']
          : review.comparison.changedGroups.map(
              (group) =>
                `- changed group: ${group.title}\n  - previous: \`${group.previousSha256}\`\n  - current: \`${group.currentSha256}\``
            ))
      ];

  const manualChecks = review.remainingManualChecks.map(
    (item) =>
      `- ${item.title}\n  - command: \`${item.command}\`\n  - reason: ${item.reason}`
  );

  const embeddedMetadata = JSON.stringify(buildEmbeddedMetadata(review), null, 2);

  return [
    '# Final Release Rehearsal Review',
    '',
    `Generated at: \`${review.generatedAt}\``,
    `Current stage: \`${review.currentStage}\``,
    `Target stage: \`${review.targetStage}\``,
    '',
    'This artifact does not promote the package to `1.0.0` by itself. It records',
    'one final-release rehearsal, the tracked contract fingerprints behind that',
    'rehearsal, and whether the current run stayed stable versus the newest',
    'earlier rehearsal artifact.',
    '',
    '## Machine Gate',
    '',
    `- review ready: \`${review.reviewReady}\``,
    `- final rehearsal series ready: \`${review.finalRehearsalSeriesReady}\``,
    `- promote now: \`${review.promoteNow}\``,
    `- validate command: \`${review.validateReleaseCommand}\``,
    '',
    '### Validation Steps',
    '',
    validationLines,
    '',
    '## Contract Fingerprints',
    '',
    `- overall fingerprint: \`${review.contractFingerprints.overallSha256}\``,
    fingerprintLines,
    '',
    '## Comparison To Previous Rehearsal',
    '',
    ...comparisonLines,
    '',
    '## Remaining Manual Checks',
    '',
    ...manualChecks,
    '',
    '## Reviewer Decision',
    '',
    '- [ ] Keep rehearsing on `rc`',
    '- [ ] Ready for the final `1.0.0` judgment',
    '- Reviewer:',
    '- Decision date:',
    '- Notes:',
    '',
    '## Follow-up Commands',
    '',
    `- refresh this review: \`${review.reviewCommand}\``,
    '- release gate doc: `docs/11-npm-release-gate.md`',
    '- readiness checklist: `docs/19-1.0.0-readiness-checklist.md`',
    '',
    METADATA_START,
    embeddedMetadata,
    METADATA_END
  ].join('\n');
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const validation = runValidateRelease();
  const outputPath = reviewOutputPath(options);
  const previousArtifact = locatePreviousArtifact(options, outputPath);
  const contractFingerprints = buildContractFingerprints();
  const comparison = compareFingerprints(contractFingerprints, previousArtifact);
  const review = buildReview(
    options,
    validation,
    contractFingerprints,
    comparison,
    outputPath
  );
  const markdown = buildMarkdown(review);

  if (options.write) {
    fs.mkdirSync(dirname(review.reviewFile), { recursive: true });
    fs.writeFileSync(review.reviewFile, `${markdown}\n`);
  }

  if (options.json) {
    process.stdout.write(
      `${JSON.stringify(
        {
          ...review,
          reviewFile: options.write ? review.reviewFile : null,
          reviewWritten: options.write
        },
        null,
        2
      )}\n`
    );
    return;
  }

  if (options.write) {
    process.stdout.write(`Final release rehearsal artifact written: ${review.reviewFile}\n`);
  }
  process.stdout.write(`${markdown}\n`);
}

export {
  METADATA_END,
  METADATA_START,
  buildContractFingerprints,
  buildMarkdown,
  buildReview,
  compareFingerprints,
  extractEmbeddedMetadata,
  locatePreviousArtifact,
  parseArgs
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
