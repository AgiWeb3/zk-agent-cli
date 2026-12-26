# Release Checklist

This is the short runbook for a real npm release cut.

Use this when you already understand the broader policy in
[11-npm-release-gate.md](./11-npm-release-gate.md) and only need the actual
sequence.

Do not use this document as the product story or release-readiness narrative.
Use it only as the execution order once the release claim is already settled.

## Stage-aware use

- use this file for the real execution order
- use [11-npm-release-gate.md](./11-npm-release-gate.md) for the actual gate
  semantics
- use [evidence/release-stage-reviews/README.md](./evidence/release-stage-reviews/README.md) for
  repo-tracked RC evidence

Current practical rule:

- if the package is still on the `rc` track, run both `validate:release` and
  `validate:rc`
- if the package is already on the stable track, keep `validate:release` as
  the minimum machine gate, add `review:release --write` when the release
  needs a tracked rehearsal artifact, and only keep `validate:rc` when the RC
  hosted-approval contract still applies to that cut

Current stable-line default:

- treat this file as the execution runbook for the current stable-line cut,
  whether maintenance or an explicitly approved breaking major; the
  [version roadmap](./24-next-release-roadmap.md) defines product exit gates,
  and this runbook does not authorize publication
- start from `validate:release`
- add `review:release --write` when the stable-line public shell changed
- add `zk-agent payment verify-preview` only when the hosted-preview proof is
  part of the release claim

## Unpublished supervised-test candidate

The currently prepared local target is `2.0.0-beta.1`; its intended tag is `beta`,
not `latest`. It has not been published or checked for registry availability.
Use `pnpm release:prepare --version <version> --from <git-ref> --unpublished`
on a reviewed clean tree; for version-only local preparation use
`pnpm release:sync-version --version <version> --date <YYYY-MM-DD> --unpublished`.
Published history, public version/date and registry observations must not change.
Do not combine this mode with tag/cache overrides or assume a cached plugin updated.

Complete full local gates and review the [candidate scope](./history/releases/2.0.0-beta.1.md).
A beta preview is not a stable2.0, Keystore live, abnormal-live-recovery or B2B
sign-off. Actual publish/remote tags need explicit approval and the clean-tree
checks below; do not use `--allow-dirty` to publish the development workspace.

## Canonical order

1. Prepare version references and release notes.
2. Run the publish-safe machine gate.
3. Record the final-release rehearsal artifact when the cut needs tracked
   stable-release evidence.
4. Refresh RC evidence when the cut still lives on the `rc` track.
5. Confirm npm identity and dry-run packaging.
6. Publish through the supported wrapper.

## Commands

Prepare version/docs:

```bash
pnpm release:prepare --version <version> --from <git-ref> [--date <YYYY-MM-DD>]
```

Baseline release gate:

```bash
pnpm validate:release
```

Tracked final-release rehearsal artifact when the cut needs stable-release
evidence:

```bash
pnpm review:release --write
```

RC evidence refresh when the cut still lives on the `rc` track:

```bash
pnpm validate:rc -- --wallet <name> --relay-url <relay-url>
pnpm review:rc -- --wallet <name> --relay-url <relay-url> --write
```

Optional Agent Pay hosted-preview evidence when the cut also needs one saved
externally reachable Agent Pay proof:

```bash
pnpm zk-agent payment verify-preview --url <https-url> --repeat 2 --save-report
```

Identity and dry-run:

```bash
npm whoami
npm view zk-agent-cli version
pnpm release:publish --tag <tag> --dry-run
```

Real publish:

```bash
pnpm release:publish --tag <tag>
pnpm release:publish --tag <tag> --promote-latest
```

If npm accepted the publish but the wrapper later failed only on registry
readback or final dist-tag promotion, resume the post-publish verification
without republishing:

```bash
pnpm release:publish --tag <tag> --skip-publish
pnpm release:publish --tag <tag> --skip-publish --promote-latest
```

## Supported helper

Use:

```bash
pnpm release:checklist
pnpm release:checklist --version <version> --from <git-ref> --tag <tag>
pnpm release:checklist --wallet <name> --relay-url <relay-url>
pnpm release:checklist --json
```

This helper does not mutate the repository or publish anything. It only prints
the current supported sequence and fills in the RC evidence commands when you
provide the wallet and relay URL.

## Quick interpretation

- `validate:release` answers: can this package still be built, packed, and
  claimed safely, including the packaged clean-machine `help -> start/next ->
  setup -> start/next` shell contract?
- `review:release` answers: did the current final-release rehearsal keep the
  same tracked public contract as the newest earlier rehearsal artifact?
- `validate:rc` answers: does the current RC hosted-approval contract still
  hold on the supported path?
- `review:rc` answers: do we have one repo-tracked review artifact for the
  current RC evidence set?
- `payment verify-preview` answers: does the current externally reachable
  Agent Pay hosted preview still serve the published
  `health/index/manifest/workspace/feed/handoff` contract repeatedly from the
  advertised public URL?

When the release question is specifically a stable-cut readiness judgment,
also rerun the human-facing clean-machine walkthrough in:

- [21-clean-machine-first-run-walkthrough.md](./21-clean-machine-first-run-walkthrough.md)

## What this document is not

This is not the full release policy.

For:

- gate semantics, use [11-npm-release-gate.md](./11-npm-release-gate.md)
- RC review artifacts, use
  [evidence/release-stage-reviews/README.md](./evidence/release-stage-reviews/README.md)
