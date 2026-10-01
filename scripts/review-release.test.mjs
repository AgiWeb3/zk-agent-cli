import assert from 'node:assert/strict';
import test from 'node:test';

import { releaseFinalReviewRelativePath } from './release-doc-paths.mjs';
import {
  buildMarkdown,
  buildReview,
  compareFingerprints,
  extractEmbeddedMetadata,
  parseArgs
} from './review-release.mjs';

test('parseArgs keeps review:release flags explicit', () => {
  assert.deepEqual(parseArgs([]), {
    previous: '',
    output: '',
    write: false,
    json: false
  });

  assert.deepEqual(
    parseArgs([
      '--previous',
      '/tmp/earlier.md',
      '--output',
      releaseFinalReviewRelativePath('example'),
      '--write',
      '--json'
    ]),
    {
      previous: '/tmp/earlier.md',
      output: releaseFinalReviewRelativePath('example'),
      write: true,
      json: true
    }
  );
});

test('compareFingerprints increments the stable run count only when all tracked groups match', () => {
  const current = {
    groups: [
      { id: 'public-shell', title: 'Public shell contract', sha256: 'aaa' },
      { id: 'release-gate', title: 'Release gate and checklist contract', sha256: 'bbb' }
    ],
    overallSha256: 'overall-a'
  };

  const matchingPrevious = {
    path: '/tmp/previous.md',
    metadata: {
      generatedAt: '2026-09-23T00:00:00.000Z',
      consecutiveStableRuns: 1,
      contractFingerprints: {
        overallSha256: 'overall-a',
        groups: [
          { id: 'public-shell', sha256: 'aaa' },
          { id: 'release-gate', sha256: 'bbb' }
        ]
      }
    }
  };

  const matching = compareFingerprints(current, matchingPrevious);
  assert.equal(matching.previousFound, true);
  assert.equal(matching.allGroupsMatch, true);
  assert.equal(matching.changedGroups.length, 0);
  assert.equal(matching.consecutiveStableRuns, 2);

  const changed = compareFingerprints(current, {
    ...matchingPrevious,
    metadata: {
      ...matchingPrevious.metadata,
      contractFingerprints: {
        overallSha256: 'overall-b',
        groups: [
          { id: 'public-shell', sha256: 'changed' },
          { id: 'release-gate', sha256: 'bbb' }
        ]
      }
    }
  });
  assert.equal(changed.previousFound, true);
  assert.equal(changed.allGroupsMatch, false);
  assert.equal(changed.changedGroups.length, 1);
  assert.equal(changed.changedGroups[0]?.id, 'public-shell');
  assert.equal(changed.consecutiveStableRuns, 1);
});

test('review:release markdown embeds machine-readable metadata and final-rehearsal judgment', () => {
  const review = buildReview(
    {
      previous: '',
      output: releaseFinalReviewRelativePath('example'),
      write: false,
      json: false
    },
    {
      command: 'node scripts/validate-release.mjs --json',
      summary: {
        ok: true,
        steps: [
          {
            id: 'release-script-tests',
            title: 'Release-script unit tests',
            command: 'pnpm run test:release-scripts',
            ok: true,
            durationMs: 1000
          }
        ]
      }
    },
    {
      overallSha256: 'overall-a',
      groups: [
        {
          id: 'public-shell',
          title: 'Public shell contract',
          sha256: 'aaa',
          files: [{ path: 'README.md' }]
        }
      ]
    },
    {
      previousFound: true,
      previousPath: '/tmp/previous.md',
      previousGeneratedAt: '2026-09-23T00:00:00.000Z',
      previousOverallSha256: 'overall-a',
      allGroupsMatch: true,
      changedGroups: [],
      consecutiveStableRuns: 2
    },
    '/tmp/example-release.md'
  );

  assert.equal(review.finalRehearsalSeriesReady, true);

  const markdown = buildMarkdown(review);
  assert.match(markdown, /# Final Release Rehearsal Review/);
  assert.match(markdown, /final rehearsal series ready: `true`/);
  assert.match(markdown, /Ready for the final `1\.0\.0` judgment/);
  assert.match(markdown, /<!-- release-rehearsal-json:start -->/);
  assert.match(markdown, /<!-- release-rehearsal-json:end -->/);

  const metadata = extractEmbeddedMetadata(markdown);
  assert.equal(metadata?.consecutiveStableRuns, 2);
  assert.equal(metadata?.finalRehearsalSeriesReady, true);
  assert.equal(metadata?.contractFingerprints?.overallSha256, 'overall-a');
});
