import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  releaseNotesRelativeDir,
  releaseNotesRelativePath as buildReleaseNotesRelativePath,
  resolveReleaseNotesPath
} from './release-doc-paths.mjs';

const rootDir = dirname(fileURLToPath(import.meta.url));
const workspaceRoot = resolve(rootDir, '..');

function parseArgs(argv) {
  const args = {
    version: null,
    date: null,
    latestTag: null,
    betaTag: null,
    rcTag: null,
    pluginCacheVersion: null,
    unpublished: false
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = argv[index + 1];

    if (arg === '--version') {
      args.version = next || null;
      index += 1;
      continue;
    }

    if (arg === '--date') {
      args.date = next || null;
      index += 1;
      continue;
    }

    if (arg === '--latest-tag') {
      args.latestTag = next || null;
      index += 1;
      continue;
    }

    if (arg === '--beta-tag') {
      args.betaTag = next || null;
      index += 1;
      continue;
    }

    if (arg === '--rc-tag') {
      args.rcTag = next || null;
      index += 1;
      continue;
    }

    if (arg === '--plugin-cache-version') {
      args.pluginCacheVersion = next || null;
      index += 1;
      continue;
    }

    if (arg === '--unpublished') {
      args.unpublished = true;
      continue;
    }

    if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    }

    throw new Error(`Unknown argument: ${arg}`);
  }

  return args;
}

function printHelp() {
  process.stdout.write(
    [
      'Usage:',
      '  pnpm release:sync-version --version <version> [--date <YYYY-MM-DD>] [--latest-tag <version>] [--beta-tag <version>] [--rc-tag <version>] [--plugin-cache-version <version>] [--unpublished]',
      '',
      'Behavior:',
      '  Syncs workspace/package/plugin manifest versions plus current public-version references,',
      '  changelog metadata, and the versioned release-notes scaffold.',
      '  Files updated include README.md, PLANS.md, PROJECT_STATE.md,',
      `  docs/11-npm-release-gate.md, CHANGELOG.md, and ${releaseNotesRelativeDir}/<version>.md.`,
      '',
      'Notes:',
      '  --unpublished prepares local versions/notes without changing published history or observed npm tags.',
      '  With --unpublished, --date is the preparation date and tag/cache overrides are rejected.',
      '  --date otherwise updates the current published-release date references.',
      '  --latest-tag and --beta-tag default to --version when omitted.',
      '  --rc-tag defaults to --version for rc releases and is otherwise omitted.',
      '  --plugin-cache-version defaults to --version when omitted.'
    ].join('\n') + '\n'
  );
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function writeJson(path, value) {
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
}

function readText(path) {
  return readFileSync(path, 'utf8');
}

function writeText(path, value) {
  writeFileSync(path, value);
}

function ensureParentDir(path) {
  mkdirSync(dirname(path), { recursive: true });
}

function replaceOne(text, pattern, replacement, description) {
  const matches = [...text.matchAll(new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`))];
  if (matches.length !== 1) {
    throw new Error(`${description}: expected exactly 1 match, found ${matches.length}`);
  }

  return text.replace(pattern, replacement);
}

function replaceOptionalOne(text, pattern, replacement, description) {
  const matches = [...text.matchAll(new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`))];
  if (matches.length > 1) {
    throw new Error(`${description}: expected at most 1 match, found ${matches.length}`);
  }

  if (matches.length === 0) {
    return text;
  }

  return text.replace(pattern, replacement);
}

function replaceBlock(text, startMarker, endMarker, replacement, description) {
  const start = text.indexOf(startMarker);
  const end = text.indexOf(endMarker);

  if (start === -1 || end === -1 || end < start) {
    throw new Error(`${description}: expected marker pair ${startMarker} ... ${endMarker}`);
  }

  const before = text.slice(0, start + startMarker.length);
  const after = text.slice(end);
  return `${before}\n${replacement}\n${after}`;
}

function upsertCandidateLine(text, pattern, line, anchor, description) {
  if (pattern.test(text)) return replaceOne(text, pattern, line, description);
  return replaceOne(text, anchor, (match) => `${match}\n\n${line}`, description);
}

function assertDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error(`Invalid --date value: ${date}. Expected YYYY-MM-DD.`);
  }
}

function inferReleaseStage(version) {
  if (version.includes('-rc')) return 'rc';
  if (version.includes('-beta')) return 'beta';
  return 'stable';
}

function inferPublishTag(version) {
  const stage = inferReleaseStage(version);
  if (stage === 'rc') return 'rc';
  if (stage === 'beta') return 'beta';
  return 'latest';
}

function currentPublicLabel(version) {
  const stage = inferReleaseStage(version);
  if (stage === 'rc') return 'current public release candidate';
  if (stage === 'beta') return 'current public beta';
  return 'current public stable release';
}

function resolveRcTag(options) {
  if (options.rcTag) return options.rcTag;
  return inferReleaseStage(options.version) === 'rc' ? options.version : null;
}

function distTagEntries(options) {
  return [
    ['beta', options.betaTag],
    ['rc', resolveRcTag(options)],
    ['latest', options.latestTag]
  ].filter(([, version]) => Boolean(version));
}

function formatDistTagInline(options) {
  return distTagEntries(options)
    .map(([tag, version]) => `\`${tag} -> ${version}\``)
    .join(', ');
}

function formatDistTagJson(options) {
  return JSON.stringify(Object.fromEntries(distTagEntries(options)));
}

function formatReleaseNotesTagLines(options) {
  return distTagEntries(options).map(([tag, version]) => `- \`${tag} -> ${version}\``).join('\n');
}

function releaseNotesRelativePath(version) {
  return buildReleaseNotesRelativePath(version, { dotSlash: true });
}

function releaseNotesPath(version) {
  return resolveReleaseNotesPath(workspaceRoot, version);
}

function isDirectExecution(metaUrl) {
  const entryPath = process.argv[1];
  if (!entryPath) return false;
  return resolve(fileURLToPath(metaUrl)) === resolve(entryPath);
}

function extractFirstMatch(text, pattern) {
  const match = text.match(pattern);
  return match?.[1] || null;
}

function resolveReleaseDate(options, existingText) {
  if (options.date) return options.date;

  if (existingText) {
    const existingDate = extractFirstMatch(existingText, /Release date: `([^`]+)`/);
    if (existingDate) return existingDate;
  }

  return 'TBD';
}

function syncJsonVersions(options) {
  const workspacePackagePath = join(workspaceRoot, 'package.json');
  const packagePath = join(workspaceRoot, 'packages', 'zk-agent-cli', 'package.json');
  const pluginManifestPath = join(workspaceRoot, '.codex-plugin', 'plugin.json');

  const workspacePackage = readJson(workspacePackagePath);
  const publishedPackage = readJson(packagePath);
  const pluginManifest = readJson(pluginManifestPath);

  workspacePackage.version = options.version;
  publishedPackage.version = options.version;
  pluginManifest.version = options.version;
  publishedPackage.publishConfig = {
    ...(publishedPackage.publishConfig || {}),
    tag: inferPublishTag(options.version)
  };

  writeJson(workspacePackagePath, workspacePackage);
  writeJson(packagePath, publishedPackage);
  writeJson(pluginManifestPath, pluginManifest);
}

export function syncReadmeVersionText(readme, options) {
  if (options.unpublished) {
    return upsertCandidateLine(readme, /^Prepared candidate: `[^`]+` \(unpublished\)\.$/m,
      `Prepared candidate: \`${options.version}\` (unpublished).`, /^Current public stage: `[^`]+`\.[^\r\n]*(?:\r?\n[^\r\n]+)*/m,
      'README unpublished candidate line');
  }
  let nextReadme = readme.replace(/^Prepared candidate: `[^`]+` \(unpublished\)\.\r?\n\r?\n?/m, '');
  const releaseNotesPathPattern = 'docs\\/(?:history\\/)?releases\\/[^)]+';

  nextReadme = replaceOptionalOne(
    nextReadme,
    /Current public stage: `[^`]+`\./,
    `Current public stage: \`${options.version}\`.`,
    'README current public stage line'
  );
  nextReadme = replaceOptionalOne(
    nextReadme,
    /- the current public [^\n]+ is `zk-agent-cli@[^`]+`/,
    `- ${currentPublicLabel(options.version)} is \`zk-agent-cli@${options.version}\``,
    'README current public release line'
  );
  nextReadme = replaceOptionalOne(
    nextReadme,
    /`beta -> \d[^`]*`(?:, `rc -> \d[^`]*`)?(?:, `latest -> \d[^`]*`)?/,
    formatDistTagInline(options),
    'README dist-tag line'
  );
  nextReadme = replaceOptionalOne(
    nextReadme,
    new RegExp(
      `- release notes live in \\[CHANGELOG\\.md\\]\\(\\.\\/CHANGELOG\\.md\\) and \\[${releaseNotesPathPattern}\\]\\(\\.\\/${releaseNotesPathPattern}\\)`
    ),
    `- release notes live in [CHANGELOG.md](./CHANGELOG.md) and [${buildReleaseNotesRelativePath(options.version)}](${releaseNotesRelativePath(options.version)})`,
    'README release notes line'
  );

  if (options.date) {
    nextReadme = replaceOptionalOne(
      nextReadme,
      /- that release was published on `[^`]+`/,
      `- that release was published on \`${options.date}\``,
      'README release date line'
    );
  }

  return nextReadme;
}

function syncReadmeVersionReferences(options) {
  const readmePath = join(workspaceRoot, 'README.md');
  const readme = readText(readmePath);
  writeText(readmePath, syncReadmeVersionText(readme, options));
}

export function syncPlansVersionText(plans, version) {
  return replaceOne(
    plans,
    /- release stage: `[^`]+`/,
    `- release stage: \`${inferReleaseStage(version)}\``,
    'PLANS release stage line'
  );
}

function syncPlansVersionReferences(version) {
  const plansPath = join(workspaceRoot, 'PLANS.md');
  const plans = readText(plansPath);
  writeText(plansPath, syncPlansVersionText(plans, version));
}

export function syncProjectStateVersionText(projectState, options) {
  const stablePattern = /- current stable release: `[^`]+`/;
  let nextProjectState = options.unpublished
    ? upsertCandidateLine(projectState, /^- package stage: `[^`]+`$/m,
      `- package stage: \`${options.version}\``, /^- current stable release: `[^`]+`$/m,
      'PROJECT_STATE unpublished package stage')
    : replaceOne(projectState, stablePattern.test(projectState) ? stablePattern : /- package stage: `[^`]+`/,
      `- current stable release: \`${options.version}\``, 'PROJECT_STATE current stable release line');
  if (!options.unpublished && stablePattern.test(projectState)) {
    nextProjectState = replaceOptionalOne(nextProjectState, /^- package stage: `[^`]+`\r?\n/m, '',
      'PROJECT_STATE candidate stage removal');
  }
  if (options.date) {
    nextProjectState = replaceOne(
      nextProjectState,
      /- updated: `[^`]+`/,
      `- updated: \`${options.date}\``,
      'PROJECT_STATE updated date line'
    );
  }
  if (options.unpublished) return nextProjectState;
  nextProjectState = replaceOptionalOne(
    nextProjectState,
    /\/Users\/mac\/\.codex\/plugins\/cache\/personal\/zk-agent-cli\/[^`]+`,/,
    `/Users/mac/.codex/plugins/cache/personal/zk-agent-cli/${options.pluginCacheVersion}\`,`,
    'PROJECT_STATE plugin cache path'
  );

  return nextProjectState;
}

function syncProjectStateVersionReferences(options) {
  const projectStatePath = join(workspaceRoot, 'PROJECT_STATE.md');
  const projectState = readText(projectStatePath);
  writeText(projectStatePath, syncProjectStateVersionText(projectState, options));
}

function syncReleaseGateReferences(options) {
  const releaseGatePath = join(workspaceRoot, 'docs', '11-npm-release-gate.md');
  let releaseGate = readText(releaseGatePath);
  if (options.unpublished) {
    releaseGate = upsertCandidateLine(releaseGate, /^Prepared candidate: `[^`]+` \(unpublished\)\.$/m,
      `Prepared candidate: \`${options.version}\` (unpublished).`, /^# npm Release Gate$/m,
      'Release gate unpublished candidate line');
    writeText(releaseGatePath, releaseGate);
    return;
  }
  releaseGate = releaseGate.replace(/^Prepared candidate: `[^`]+` \(unpublished\)\.\r?\n\r?\n?/m, '');

  releaseGate = replaceOptionalOne(
    releaseGate,
    /(- current prepared [^\n]+ baseline for `)[^`]+(`:\n  )`zk-agent-cli@[^`]+`/,
    `$1${options.date || 'TBD'}$2\`zk-agent-cli@${options.version}\``,
    'Release gate current baseline package version'
  );
  releaseGate = replaceOptionalOne(
    releaseGate,
    /- current prepared [^\n]+ baseline for `[^`]+`:/,
    `- current prepared ${inferReleaseStage(options.version) === 'rc' ? 'release candidate' : inferReleaseStage(options.version)} baseline for \`${options.date || 'TBD'}\`:`,
    'Release gate current baseline date line'
  );
  releaseGate = replaceOptionalOne(
    releaseGate,
    /`npm view zk-agent-cli version -> [^`]+`/,
    `\`npm view zk-agent-cli version -> ${options.version}\``,
    'Release gate npm view version line'
  );
  releaseGate = replaceOptionalOne(
    releaseGate,
    /`npm view zk-agent-cli@latest version -> [^`]+`/,
    `\`npm view zk-agent-cli@latest version -> ${options.latestTag}\``,
    'Release gate npm view latest line'
  );
  releaseGate = replaceOptionalOne(
    releaseGate,
    /`npm view zk-agent-cli@beta version -> [^`]+`/,
    `\`npm view zk-agent-cli@beta version -> ${options.betaTag}\``,
    'Release gate npm view beta line'
  );
  releaseGate = replaceOptionalOne(
    releaseGate,
    /`npm view zk-agent-cli@rc version -> [^`]+`/,
    `\`npm view zk-agent-cli@rc version -> ${resolveRcTag(options)}\``,
    'Release gate npm view rc line'
  );
  releaseGate = replaceOptionalOne(
    releaseGate,
    /`npm view zk-agent-cli dist-tags --json -> \{[^`]+\}`/,
    `\`npm view zk-agent-cli dist-tags --json -> ${formatDistTagJson(options)}\``,
    'Release gate dist-tags json line'
  );

  writeText(releaseGatePath, releaseGate);
}

export function syncUnpublishedChangelogText(changelog, options) {
  const block = [
    `- version: \`${options.version}\``,
    '- publication status: `unpublished`',
    `- prepared date: \`${options.date || 'TBD'}\``,
    `- intended dist-tag: \`${inferPublishTag(options.version)}\` (not assigned)`,
    `- notes: [${options.version}](${releaseNotesRelativePath(options.version)})`
  ].join('\n');
  if (changelog.includes('<!-- release-prepared:')) {
    return replaceBlock(changelog, '<!-- release-prepared:start -->', '<!-- release-prepared:end -->',
      block, 'CHANGELOG unpublished candidate block');
  }
  return replaceOne(changelog, /^## Current Release$/m,
    `## Prepared Candidate\n\n<!-- release-prepared:start -->\n${block}\n<!-- release-prepared:end -->\n\n## Current Release`,
    'CHANGELOG current release heading');
}

function syncChangelog(options) {
  const changelogPath = join(workspaceRoot, 'CHANGELOG.md');
  const notePath = releaseNotesRelativePath(options.version);
  const original = existsSync(changelogPath) ? readText(changelogPath) : null;
  const existing = options.unpublished ? original : original?.replace(
    /^## Prepared Candidate\r?\n[\s\S]*?<!-- release-prepared:end -->\r?\n*/m, '');
  if (options.unpublished) {
    if (!existing) throw new Error('Unpublished preparation requires existing published-history markers.');
    writeText(changelogPath, syncUnpublishedChangelogText(existing, options));
    return;
  }
  const releaseDate =
    options.date ||
    (existing ? extractFirstMatch(existing, /- date: `([^`]+)`/) : null) ||
    'TBD';

  const currentBlock = [
    `- version: \`${options.version}\``,
    `- date: \`${releaseDate}\``,
    `- dist-tags: ${formatDistTagInline(options)}`,
    `- notes: [${options.version}](${notePath})`
  ].join('\n');
  const historyLine = `- \`${options.version}\` (\`${releaseDate}\`) - [release notes](${notePath})`;

  if (!existing) {
    const content = [
      '# Changelog',
      '',
      'Public release index for `zk-agent-cli`.',
      '',
      'Every shipped version should have:',
      '',
      `- one versioned release note under \`${releaseNotesRelativeDir}/\``,
      '- one current-release pointer here',
      '- dates/dist-tags aligned with `README.md` and `docs/11-npm-release-gate.md`',
      '',
      '## Current Release',
      '',
      '<!-- release-current:start -->',
      currentBlock,
      '<!-- release-current:end -->',
      '',
      '## History',
      '',
      '<!-- release-history:start -->',
      historyLine,
      '<!-- release-history:end -->',
      ''
    ].join('\n');
    writeText(changelogPath, content);
    return;
  }

  let changelog = replaceBlock(
    existing,
    '<!-- release-current:start -->',
    '<!-- release-current:end -->',
    currentBlock,
    'CHANGELOG current block'
  );

  const historyStart = '<!-- release-history:start -->';
  const historyEnd = '<!-- release-history:end -->';
  const start = changelog.indexOf(historyStart);
  const end = changelog.indexOf(historyEnd);

  if (start === -1 || end === -1 || end < start) {
    throw new Error('CHANGELOG history block: expected release-history markers.');
  }

  const existingHistory = changelog
    .slice(start + historyStart.length, end)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !line.includes(`\`${options.version}\``));

  const updatedHistory = [historyLine, ...existingHistory].join('\n');
  changelog = replaceBlock(
    changelog,
    historyStart,
    historyEnd,
    updatedHistory,
    'CHANGELOG history block'
  );

  writeText(changelogPath, changelog);
}

function syncReleaseNotes(options) {
  const path = releaseNotesPath(options.version);
  const existing = existsSync(path) ? readText(path) : null;
  const releaseDate = resolveReleaseDate(options, existing);
  const releaseStage = inferReleaseStage(options.version);
  const metadataBlock = options.unpublished ? [
    'Release date: `TBD`',
    `Prepared date: \`${options.date || 'TBD'}\``,
    'Publication status: `unpublished`',
    'Dist-tags:',
    `- Intended publish tag: \`${inferPublishTag(options.version)}\` (not assigned; registry not queried)`,
    `Release stage: \`${releaseStage}\``
  ].join('\n') : [
    `Release date: \`${releaseDate}\``,
    'Dist-tags:',
    formatReleaseNotesTagLines(options),
    `Release stage: \`${releaseStage}\``
  ].join('\n');

  ensureParentDir(path);

  if (!existing) {
    const content = [
      `# zk-agent-cli ${options.version}`,
      '',
      '<!-- release-meta:start -->',
      metadataBlock,
      '<!-- release-meta:end -->',
      '',
      '## Summary',
      '',
      '- Fill in the public-facing summary for this release before publish.',
      '',
      '## Highlights',
      '',
      '- Fill in the most important operator-visible or user-visible changes.',
      '',
      '## Draft Input',
      '',
      '<!-- release-draft:start -->',
      '- Run `pnpm release:draft-notes --from <git-ref> --apply` before finalizing this note.',
      '<!-- release-draft:end -->',
      '',
      '## Validation',
      '',
      '- `pnpm validate:release`',
      '- `pnpm --filter zk-agent-cli pack:check`',
      '',
      '## Known Limits',
      '',
      '- Do not claim a broader capability boundary than the current docs and release gate support.',
      '',
      '## References',
      '',
      '- [CHANGELOG.md](../../../CHANGELOG.md)',
      '- [docs/11-npm-release-gate.md](../../11-npm-release-gate.md)',
      '- [docs/16-hosted-approval-operated-baseline.md](../../16-hosted-approval-operated-baseline.md)',
      ''
    ].join('\n');
    writeText(path, content);
    return;
  }

  let notes = existing;
  notes = replaceOne(
    notes,
    /^# zk-agent-cli .+$/m,
    `# zk-agent-cli ${options.version}`,
    'release notes title'
  );
  notes = replaceBlock(
    notes,
    '<!-- release-meta:start -->',
    '<!-- release-meta:end -->',
    metadataBlock,
    'release notes metadata block'
  );
  writeText(path, notes);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const workspacePackage = readJson(join(workspaceRoot, 'package.json'));
  const version = args.version || workspacePackage.version;

  if (!version) {
    throw new Error('Unable to resolve target version. Pass --version explicitly.');
  }

  if (args.date) {
    assertDate(args.date);
  }

  if (args.unpublished && (args.latestTag || args.betaTag || args.rcTag || args.pluginCacheVersion)) {
    throw new Error('--unpublished cannot assign registry tags or claim a plugin-cache update.');
  }
  const options = {
    version,
    unpublished: args.unpublished,
    date: args.date,
    latestTag: args.latestTag || version,
    betaTag: args.betaTag || version,
    pluginCacheVersion: args.pluginCacheVersion || version
  };

  syncJsonVersions(options);
  syncReadmeVersionReferences(options);
  syncPlansVersionReferences(options.version);
  syncProjectStateVersionReferences(options);
  syncReleaseGateReferences(options);
  syncChangelog(options);
  syncReleaseNotes(options);

  process.stdout.write(
    [
      'Synced release version references:',
      `  version: ${options.version}`,
      ...(options.unpublished ? [
        '  publication status: unpublished (published history and registry observations unchanged)',
        `  intended publish tag: ${inferPublishTag(options.version)} (not assigned)`
      ] : [
        `  latest tag: ${options.latestTag}`,
        `  beta tag: ${options.betaTag}`,
        `  plugin cache version: ${options.pluginCacheVersion}`
      ]),
      `  date: ${options.date || '(unchanged)'}`,
      `  changelog: CHANGELOG.md`,
      `  release notes: ${buildReleaseNotesRelativePath(options.version)}`
    ].join('\n') + '\n'
  );
}

if (isDirectExecution(import.meta.url)) {
  main();
}
