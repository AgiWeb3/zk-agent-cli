# Final Release Rehearsal Reviews

This directory stores repo-tracked final-release rehearsal artifacts generated
by:

```bash
pnpm review:release --write
```

Use these artifacts when the release question is no longer only "is RC still
healthy?" but "have we now completed consecutive final rehearsals without
public contract churn?"

Each artifact records:

- the current `validate:release` machine gate result
- tracked fingerprints for the public shell, release gate/checklist, and
  operator JSON contract sources
- a comparison against the newest earlier final-release rehearsal artifact
- the current consecutive stable-rehearsal count

## Current artifact

- newest final-release rehearsal artifact:
  [2026-09-29T04-13-01-release.md](./2026-09-29T04-13-01-release.md)
- newest comparison baseline:
  [2026-09-29T04-08-30-release.md](./2026-09-29T04-08-30-release.md)

Current baseline:

- `consecutiveStableRuns = 2`
- `finalRehearsalSeriesReady = true`

Current interpretation:

- these files are the recorded evidence set behind the first stable cut
- keep them for traceability and future release-discipline reference
- do not treat them as the main current product entrypoint

Use with:

- [release-stage-reviews/README.md](../release-stage-reviews/README.md) for RC
  evidence artifacts
- [11-npm-release-gate.md](../../11-npm-release-gate.md) for the actual release
  policy
