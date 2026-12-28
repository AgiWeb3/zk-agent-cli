# npm Release Gate

Prepared candidate: `2.0.0-beta.2` (unpublished).

E2.34 (2026-12-28): reviewed source `0d6a20a` was committed/pushed and its remote
SHA verified before one actual exact-tarball publication. npm identity now passes,
but publish was rejected E403 for required publication2FA. Direct readback shows
beta.2 HTTP404 and beta.1/latest1.1.0/rc0.1.0-rc.9 unchanged. No automatic retry or
post-publish install. Owner must complete publication2FA locally; never send OTP
or tokens in chat or disable account security. Identity success alone does not
establish publication authority. [Delivery receipt](./evidence/evm-capability/2026-12-28-e234-source-delivery.json).

E2.33 (2026-12-28): owner approved publication; exact-archive comparison and npm
beta/public dry-run passed. Fresh registry still reports beta.1/latest1.1.0/rc0.1.0-rc.9,
with beta.2 absent (E404). Neutral-directory npm identity failed E401. No actual
publish or tag write was attempted. Authenticate locally outside this pnpm-only
workspace before resuming identity/owner/version checks. Never send credentials
or OTP in chat. [Preflight receipt](./evidence/evm-capability/2026-12-28-e233-npm-publication-preflight.json).

E2.32 has passed local candidate acceptance: all four release stages without skips,
185 script/160 tool/532 CLI cases, workspace build/typecheck and13 synthetic real-PTY
cases. The exact retained gate tarball passed supplementary independent offline
CLI/SDK/MCP use,104 strict declarations and read-only MCP stdio refusal/recovery.
The supplementary archive heuristic correction and separate same-source rerun are
recorded, not hidden. [Candidate receipt](./evidence/evm-capability/2026-12-27-e232-beta2-local-candidate.json).
No commit, push, publication, registry read or new live/model authority was used.
Publish only after a separate review/approval, using the exact retained archive;
root documentation closeout does not authorize rebuilding a different tarball.

Published beta: `2.0.0-beta.1` (2026-12-26); `latest -> 1.1.0` unchanged.

E2.25 is published and verified: beta2.0.0-beta.1, stable latest1.1.0 and
rc0.1.0-rc.9. Registry bytes match the frozen reviewed tarball. A fresh npm
installation passed both CLI aliases, pinned read-only MCP config, SDK/MCP imports
and104 strict installed declarations. No second publish, latest promotion, new
chain call or paid model API call.
[Publication receipt](./evidence/evm-capability/2026-12-26-e225-npm-publication.json).
This supervised-test developer beta is not stable2.0 or B2B acceptance.

Use `release:sync-version --unpublished` (or `release:prepare --unpublished`)
for preparation only; it must not change shipped history or observed tags. Beta
must retain `publishConfig.tag: beta`; preparation never grants publication rights.
The E2.25 host gate is one real current Codex model-directed round through the
installed CLI/MCP exec adapter, including schema/authority refusal and local
no-evidence recovery. No chain or paid model API is used. It is not a native
third-party MCP-client integration or the stable20-scenario/3-round benchmark.
Live operator evidence remains E2.22, with no new chain authority.

For this cut, publish the **exact frozen reviewed tarball** from a neutral directory
outside the pnpm workspace; the existing directory wrapper rebuilds and therefore
is not the exact-artifact publishing path. First review/commit/push the source on
an approved feature branch and confirm its remote SHA; retain a clean worktree.
Then verify npm identity/owner/version, publication2FA, explicit beta and preserved
latest. npm identity success is not proof of permission to publish:

```bash
npm publish /absolute/path/zk-agent-cli-2.0.0-beta.2.tgz --tag beta --access public --ignore-scripts --registry=https://registry.npmjs.org/
npm view zk-agent-cli@2.0.0-beta.2 version dist.integrity --json
npm view zk-agent-cli dist-tags --json
```

A successful write followed by uncertain readback authorizes readback only, not a
second publish. Record registry integrity and compare it with the chosen tarball,
then perform independent installed smoke checks. Keep old artifacts/evidence.
Do not use the stable-line metadata sync path to relabel beta as the current stable
release or fabricate historical registry observations. Update current release
records only after actual readback; latest must remain1.1.0.
The legacy validate:rc hosted-relay contract remains separate and is not claimed.
[Host acceptance](./evidence/evm-capability/2026-12-26-e225-host-acceptance.json) and
[artifact/gate validation](./evidence/evm-capability/2026-12-26-e225-beta-release-validation.json).

This checklist is the release gate for current beta, rc, or stable cuts of
`zk-agent-cli`.

Do not use this document as the public product story or onboarding guide. For
the front-door product shell, use:

- [README.md](../README.md)
- [packages/zk-agent-cli/README.md](../packages/zk-agent-cli/README.md)
- [skills/QUICKSTART.md](../skills/QUICKSTART.md)

Use this document only when the question is release safety, release evidence,
or publish gating.

If you only need the short operator runbook and current command order, use
[17-release-checklist.md](./17-release-checklist.md) or
`pnpm release:checklist`.

If you only need the short actionable go/no-go list for the final
`rc -> 1.0.0` decision, use
[19-1.0.0-readiness-checklist.md](./19-1.0.0-readiness-checklist.md).

The goal is not to prove that the project has "many features". The goal is to
prove that:

1. the package can be published and used legitimately
2. a new user can complete the shortest success path using only the npm package
   and the README
3. the publicly claimed capability surface is covered by local validation

## SDK/MCP consumer gate (2.0 development)

The tarball must contain `dist/sdk.d.ts`, `dist/mcp.d.ts` and their generated
transitive declaration graph. Package exports map types before the existing JS
default targets. No declaration may depend on unpublished `@zk-agent/*` imports.
`release:check` installs the tarball offline into a temporary independent project
and strict-checks both public entrypoints with `skipLibCheck:false`, positive and
negative assertions and resolution confined to installed files/TypeScript libs.
A workspace-only typecheck or an `any` shim is not sufficient. TypeScript is the
existing development compiler, not a new production dependency.

Runtime import smoke checks default-profile exclusions and explicitly exercises
full-catalog compatibility under a trusted host. Actual stdio tests cover default
and trusted discovery/calls, authority injection refusal and EOF shutdown. These
checks do not authorize a trusted host profile or a real chain payment.

## Release-stage progression

This gate now serves two related but distinct decisions:

1. whether the next npm cut is safe to publish
2. whether the project is ready to remain on the current `rc` track and later
   move from `rc` to `1.0.0`

Current judgment (2026-12-26):

- `1.1.0` is the last shipped stable line according to repository release records;
  this cleanup does not query live npm dist-tags
- the active release question is no longer `beta -> rc` or `rc -> 1.0.0`
- the current development target is `2.0.0`; E2.18 prepared the candidate and
  E2.25 published `2.0.0-beta.1` as a supervised-test beta, not stable/B2B acceptance
- the breaking development branch requires compatibility-break review, upgrade
  documentation and payment/agent acceptance from the
  [version roadmap](./24-next-release-roadmap.md), not only the generic machine gate
- `1.1.1` is an optional isolated maintenance patch; do not publish the whole
  breaking branch as a patch or treat `1.1.0` as a still-pending minor release
- the `rc` sections below remain historical gate context and a supported
  maintenance flow when older hosted-approval evidence still matters
- the current stable-line question is narrower: can an explicitly selected cut
  be published safely with its compatibility and capability claims supported
- passing a gate is not a publication authorization; obtain separate release approval

Historical reason it could claim `rc` before `1.0.0`:

- one canonical operator path is now aligned across the root README, package
  README, CLI help, skills, and the machine-readable onboarding/workflow
  summaries
- the hosted approval contract is now documented and evidenced on both the
  repeated public operated path and the deterministic local recovery path
- release/version/doc synchronization is now repeatable enough for RC through
  `release:prepare`, `validate:release`, `validate:rc`, and `review:rc`
- the public machine-readable JSON contracts are now explicit release
  boundaries under `release:check`
- that remaining release-stage gap is now historical because `1.0.0` has
  already shipped

Generic stable-line gate interpretation (not the 2.0 product exit criteria):

- keep `validate:release` as the minimum machine gate
- add `review:release --write` when the cut needs one tracked stable-line
  rehearsal artifact
- add `zk-agent payment verify-preview` only when the public Agent Pay hosted
  preview is part of the release claim
- use the `rc` sections below only when an RC-era hosted-approval evidence
  question still needs to be reopened

For the current hosted deployment boundary, see
[16-hosted-approval-operated-baseline.md](./16-hosted-approval-operated-baseline.md).

### Closed gate: `beta -> rc`

The current product baseline already satisfies this gate. Keep the following
criteria as the historical contract that justified the move from `beta` to
`rc`:

- one canonical operator path is aligned across the root README, package README,
  CLI help, skills, and machine-readable onboarding/output summaries
- hosted approval is documented and exercised as an operated product contract,
  not only as a prototype validation path
  - repeated real public reapprove rehearsal now exists on the current hosted
    path, but that still does not close the recovery-stability part of the RC
    gate by itself
- the release flow is repeatable without hidden operator memory
- the public machine-readable contracts are frozen:
  `onboardingSummary`, `workflowEntrySummary`, `walletApprovalSummary`, and the
  recovery-focused next-step command surfaces
- the freeze policy is declared in
  [10-operator-json-contract.md](./10-operator-json-contract.md) and enforced
  by `release:check`, not only by reviewer memory
- local and hosted recovery semantics are stable with no known blocker on the
  default approval path

### Machine-checkable RC subset

Run:

```bash
pnpm validate:rc
pnpm validate:rc -- --wallet <name> --relay-url <relay-url>
pnpm validate:rc -- --wallet <name> --relay-url <relay-url> --report-file <path>
pnpm review:rc -- --wallet <name> --relay-url <relay-url> --write
pnpm review:rc -- --wallet <name> --relay-url <relay-url> --report-file <path> --write
```

This command currently reruns:

- `pnpm validate:release`
- `pnpm smoke:hosted-operated-baseline -- --wallet <name> --relay-url <url> --reapprove --prompt-code --repeat 2 --plan`
- `pnpm smoke:hosted-recovery -- --wallet <name> --save-report`

What it means:

- it closes the machine-checkable RC subset on the supported host runtime
- it keeps the standard hosted operated-baseline rehearsal command and the
  deterministic hosted recovery rehearsal evidence command from drifting out
  of the RC contract
- it auto-detects the newest matching public hosted evidence report under
  `~/.zk-agent/reports/hosted-operated-baseline/` when one already exists
- `--report-file <path>` can pin one exact public evidence artifact instead of
  relying on newest-match discovery
- it now also executes the bounded local hosted recovery drill for the named
  wallet and saves that result under `~/.zk-agent/reports/hosted-recovery/`
  so RC review no longer depends on plan-only proof for expiry recovery
- it is necessary for ongoing `rc` maintenance and eventual `rc -> 1.0.0`
  review, but not sufficient by itself
- it does not replace the real public browser/manual rehearsal on the actual
  hosted relay URL
- the remaining public rehearsal should be run with `--save-report` so the
  request ids, share URLs, and final series outcome are captured as local RC
  evidence under `~/.zk-agent/reports/hosted-operated-baseline/`

### RC review artifact

After `pnpm validate:rc` is green, run:

```bash
pnpm review:rc -- --wallet <name> --relay-url <relay-url> --write
pnpm review:rc -- --wallet <name> --relay-url <relay-url> --report-file <path> --write
```

What this adds:

- it reruns `validate:rc` in JSON mode and preserves the current machine gate
  result as one markdown review artifact
- it records the deterministic hosted recovery evidence summary from the local
  saved report alongside the public hosted rehearsal evidence
- it records the accepted hosted-operated-baseline evidence summary and the
  remaining explicit manual decision in one repo-tracked file
- it still does not promote the package to `1.0.0` by itself

Default output path:

- `docs/evidence/release-stage-reviews/<YYYY-MM-DD>-<wallet>-rc.md`

### Gate: `rc -> 1.0.0`

For the short actionable version of this gate, use
[19-1.0.0-readiness-checklist.md](./19-1.0.0-readiness-checklist.md).

Do not move from `rc` to `1.0.0` until all of the following are true:

- every `rc` gate remains closed under repeated real release validation
- at least one additional zkSync-native product slice exists beyond the current
  public flagship `pay` path
- two consecutive end-to-end release rehearsals complete without public
  contract churn
- no known release-blocking issue remains on packaged install, local-first
  wallet bootstrap/recovery, hosted approval, or the flagship `pay` /
  scoped `workflow pay` path

### Final release rehearsal artifact

When the release question is specifically the final `rc -> 1.0.0` path, run:

```bash
pnpm review:release --write
```

What this adds:

- it reruns `validate:release` in JSON mode and records that machine gate as
  one repo-tracked rehearsal artifact
- it fingerprints the current public shell, release checklist/gate, and
  operator JSON contract source files that define the current public release
  boundary
- it compares those fingerprints with the newest earlier final-release
  rehearsal artifact under `docs/evidence/release-final-reviews/`
- it makes the "two consecutive final rehearsals without contract churn" gate
  explicit instead of leaving it to reviewer memory
- it still does not promote the package to `1.0.0` by itself

Default output path:

- `docs/evidence/release-final-reviews/<YYYY-MM-DDTHH-mm-ss>-release.md`

### Not required for `1.0.0`

The following are useful, but they are not release prerequisites for the first
formal version:

- broad DeFi breadth
- Polygon feature-count parity
- broad ecosystem integration breadth
- broader AA profile expansion beyond the current `sed-lite` default path

## How to use this gate

- Run it in order before each release.
- Each item only accepts two states:
  - `PASS`
  - `BLOCKED`
- If any item is `BLOCKED`, do not release.

## Gate 0: publishing identity and permissions

Before release, confirm:

- [ ] the current npm account has permission to publish `zk-agent-cli`
- [ ] the `zk-agent-cli` name and current version are publishable
- [ ] the version has been confirmed and will not overwrite the wrong release

Suggested commands:

```bash
npm whoami
npm view zk-agent-cli version
npm publish --dry-run
```

Supported host publish wrapper:

```bash
pnpm release:publish --tag rc
pnpm release:publish --tag rc --promote-latest
```

Supported combined version/doc prep wrapper:

```bash
pnpm release:prepare --version <version> --from <git-ref> [--date <YYYY-MM-DD>]
```

Both wrappers now require a clean git worktree by default before they mutate
version/docs or publish to npm. Only bypass that guard with `--allow-dirty`
when the dirty state is explicitly intentional.

`release:publish` also waits for npm registry readback from a neutral temp
directory before it declares success. In practice that propagation can lag by
several minutes after npm already acknowledges the publish, so slow registry
readback should be treated as a publish-verification delay first, not
immediately as proof that the publish itself failed. When needed, rerun with a
higher `--readback-attempts`, or rerun with `--skip-publish` once the target
version is already visible on npm and only the finalize/readback phase needs
to resume.

If you need the lower-level building blocks separately, sync the local version
references first:

```bash
pnpm release:sync-version --version <version> --date <YYYY-MM-DD> --latest-tag <version> --beta-tag <beta-version> --rc-tag <version>
```

Then refresh the versioned release-note draft input from the intended git
range:

```bash
pnpm release:draft-notes --from <git-ref> [--to <git-ref>] [--version <version>] [--apply]
```

Pass criteria:

- `npm whoami` returns the expected account
- if the package has not been published yet, `npm view` should not return an
  already-published version that conflicts with the planned release
- `npm publish --dry-run` does not fail with packaging or permission errors
- the supported wrapper can do the same checks from a neutral temp directory,
  so repo-root `devEngines` do not distort `npm view` or `npx` readback

Blockers:

- publishing-account permissions are unclear
- package-name or version policy is not confirmed
- `dry-run` already returns publish-level errors

## Gate 1: license and legal distribution surface

Before public npm distribution, the following must be true:

- [ ] a clear root `LICENSE` file exists
- [ ] `packages/zk-agent-cli/package.json` no longer uses `UNLICENSED`
- [ ] the root README and package README describe the license consistently

Files to inspect:

- `LICENSE`
- `packages/zk-agent-cli/package.json`
- `README.md`
- `packages/zk-agent-cli/README.md`

Pass criteria:

- the usage license is clear to anyone installing the public package

Blockers:

- the package is still `UNLICENSED`
- the root repository has no license file

## Gate 2: package README must stand on its own

`packages/zk-agent-cli/README.md` must be usable without repository context.

Before release, it must cover:

- [ ] prerequisites
- [ ] installation paths: `npx` and `npm install -g`
- [ ] the shortest success path:
      `setup -> start -> wallet create --await-local -> next -> pay`
- [ ] the local storage path `~/.zk-agent/`
- [ ] the minimum required environment variables, or when `.env` / RPC values
      are actually needed
- [ ] the shortest relay / remote-approval path
- [ ] common failures and the shortest repair actions

Pass criteria:

- a first-time user can get through the first success path from the npm page
  README alone
- the current `release:check` script also enforces the minimum package-README
  anchors for public entrypoints, shortest path, relay path, storage path,
  runtime floor, and common repair guidance so this gate is not purely manual
  anymore
- the same gate also keeps the hosted operated-baseline link and the root
  release-stage judgment visible instead of leaving them as manual doc review
  items
- the same gate now also rejects drift between the published package version
  and the current-version references kept in the repo-level public state docs

Blockers:

- the README still mostly redirects users back to monorepo documentation
- it is missing a first-run quickstart or failure-recovery guidance

## Gate 3: package contents and metadata

The package itself must be distributable, not only runnable inside the local
monorepo.

- [ ] `release:check` passes
- [ ] the tarball only contains expected contents
- [ ] runtime dependencies do not include `workspace:*`
- [ ] `bin`, `repository`, `homepage`, `bugs`, and `engines` are correct

Command:

```bash
pnpm --filter zk-agent-cli release:check
```

Current script location:

- `packages/zk-agent-cli/scripts/release-check.mjs`

Pass criteria:

- the tarball is built successfully
- the package contains at least:
  - `dist/index.js`
  - `package.json`
  - `README.md`
- after extraction into a system temp directory, these commands still start
  correctly from an isolated cwd:
  - `zk-agent --help`
  - `zk-agent wallet --help`
  - `zk-agent wallet request --help`
    including the colocated vs relay-completion request contract
  - `zk-agent wallet signer --help`
    including the local execution-signer repair contract
  - `zk-agent wallet smart-account --help`
    including the built-in `sed-lite` predict/deploy contract
  - `zk-agent workflow --help`
    including the flagship-pay ordering and the token/discovery recovery path
  - `zk-agent bridge|send-token|swap|fund|deposit|withdraw --help`
    including the direct-command symbol-resolution and tracked-default
    contracts
  - `zk-agent relay --help`
    including the hosted remote-approval fallback contract
  - `zk-agent agent --help`
    including the optional local operator-identity contract
  - `zk-agent defaults --json`
  - `zk-agent wallet smart-account profiles --json`
- the same tarball can also be installed into a temporary project outside the
  repository with `pnpm add --offline <tarball>` and the installed
  `zk-agent` / `zksync-agent` binaries still start correctly, including the
  public-entrypoint and canonical-path help contract
- that packaged runtime also keeps the default onboarding JSON contract stable:
  `next --json`, `setup --json`, and `doctor --json` still emit the expected
  shared `onboardingSummary` fields and first-run follow-up commands
- that same packaged runtime now also keeps the wallet-ready `doctor` contract
  stable, including `suiteAvailable`, `recommendedCommands.suite`, and the
  `suiteHandoffSummary.recommendedJourney` handoff into `zk-agent suite`
- that installed package can also start `relay serve --public-origin ...`,
  create a real relay request, redirect `/r/<id>` into the connector UI
  entrypoint, and still serve the bundled hashed frontend asset from the relay

Blockers:

- packaging fails
- tarball structure is wrong
- runtime startup still depends on workspace-only resolution
- tarball install smoke outside the repository fails even though direct unpack
  smoke passes

## Gate 4: local validation gate

Before release, rerun the full local release validation at least once.

- [ ] `pnpm validate:release` passes

Command:

```bash
pnpm validate:release
```

Notes:

- this command currently covers:
  - `node --test ./scripts/release-git-state.test.mjs ./scripts/release-publish.test.mjs`
  - `zk-agent-cli release:check`
  - `@zk-agent/agent-tools test`
  - `zk-agent-cli test`
- `pnpm validate:rc` is the stricter RC-oriented wrapper above this release
  gate; it keeps the machine-checkable RC subset explicit without pretending
  that the public hosted rehearsal can be automated away

Pass criteria:

- all sub-checks are green
- current baseline fact:
  `pnpm validate:release` passed again on the supported host runtime on
  `2026-08-27`

Blockers:

- any sub-check fails

## Gate 5: local listener / relay test environment

This is not an extra test. It verifies that the validation environment itself
is trustworthy.

- [ ] if the sandbox blocks `127.0.0.1` listeners, the same checks have been
      rerun in an environment that allows them
- [ ] relay / await-local / workflow-await-local tests are not passing only
      because they were skipped

Files worth checking:

- `packages/zk-agent-cli/tests/await-local.test.mjs`
- `packages/zk-agent-cli/tests/relay-cli.test.mjs`
- `packages/zk-agent-cli/tests/workflow-await-local-cli.test.mjs`
- `packages/zk-agent-cli/tests/smoke-remote-approval-runtime.test.mjs`

Pass criteria:

- listener-dependent tests pass in a real environment that allows local binds
- current baseline facts:
  - the managed sandbox can fail with `listen EPERM 127.0.0.1`
  - the same `pnpm validate:release` gate was rerun successfully on the host
    environment on `2026-07-31`
  - it was rerun again successfully on `2026-08-27` after extending the
    listener/relay-heavy waits that were too tight at `5000ms` under host load
  - `pnpm validate:rc -- --wallet main --relay-url https://zk.frp.meroar.fun
    --json` also passed again on `2026-08-30`, consuming the saved repeated
    hosted evidence report under
    `~/.zk-agent/reports/hosted-operated-baseline/2026-08-27T14-10-33.792Z-main-reapprove.json`
    and writing deterministic local hosted recovery evidence under
    `~/.zk-agent/reports/hosted-recovery/*.json`

Blockers:

- the checks were only run inside the restricted sandbox, so relay /
  await-local behavior is still unproven

## Gate 6: command surface and documentation must agree

Before public release, README text, skills, and CLI help must not contradict
each other.

- [ ] the root README install/run paths match the package README
- [ ] `skills/SKILL.md` and `skills/QUICKSTART.md` use the same canonical path
      as CLI help
- [ ] README/skills keep the install boundary honest:
      `npx skills add ...` is still the repo-skill path for compatible
      harnesses, and native plugin packaging is only claimed through the real
      `.codex-plugin/plugin.json` manifest now shipped by the repo
- [ ] `zk-agent doctor --help` exposes the same local-only diagnostic and
      recovery contract claimed by README/skills
- [ ] `zk-agent --help` exposes the same main capability surface claimed by the
      README
- [ ] docs no longer imply that an unpublished install surface is already live

Suggested checks:

```bash
pnpm codex:plugin:doctor
npx zk-agent-cli --help
npx zk-agent-cli doctor --help
npx zk-agent-cli wallet --help
npx zk-agent-cli payment --help
npx zk-agent-cli workflow --help
npx zk-agent-cli suite --help
zk-agent --help
zk-agent doctor --help
zk-agent payment --help
zk-agent suite --help
zksync-agent --help
PATH=/Users/mac/.nvm/versions/node/v24.14.1/bin:$PATH npx --yes skills add https://github.com/AgiWeb3/zk-agent-cli --list
```

Pass criteria:

- the same capability entrypoints, command names, and default path remain
  aligned across:
  - the package README
  - the root README / skills
  - packaged help entrypoints reached through `npx zk-agent-cli ...` or the
    installed `zk-agent` / `zksync-agent` binaries
- the same docs also keep the install boundary honest:
  - `npx skills add ...` is described as the repo skill surface for
    compatible harnesses
  - native ChatGPT/Codex plugin packaging is only claimed because the repo
    actually ships `.codex-plugin/plugin.json`
- the current `release:check` script now also machine-checks that contract
  across:
  - root `.codex-plugin/plugin.json` version and skill-path alignment
  - package README public entrypoints
  - root README public entrypoints
  - `skills/SKILL.md` and `skills/QUICKSTART.md`
  - packed `zk-agent --help`
  - packed `zk-agent doctor --help`
  - packed `zk-agent setup --help`
  - packed `zk-agent next --help`
  - packed `zk-agent payment --help`
  - packed `zk-agent suite --help`
  - packed `zk-agent defaults|assets|tokens|resolve-token --help`
  - packed `zk-agent wallet --help`
  - packed `zk-agent workflow --help`
  - `docs/10-operator-json-contract.md` doctor / setup / wallet-bootstrap / wallet discovery examples
  - current-version references in `README.md`, `PLANS.md`,
    `PROJECT_STATE.md`, and this release-gate doc

Blockers:

- the README claims one default path while CLI help claims another
- the root docs still default to the repo-local wrapper while the packaged
  install surface is already the public promise
- docs deny native ChatGPT/Codex plugin packaging even though the repo now
  ships `.codex-plugin/plugin.json`
- deferred capability is described as stable and shipped

## Gate 7: public promise boundary must stay clear

The package being released is a zkSync / ZK Stack CLI, not a direct Polygon
feature clone.

Before release, confirm:

- [ ] no Polygon-only feature is described as a finished zkSync capability
- [ ] README/skills describe missing verticals and boundaries clearly
- [ ] release copy emphasizes the current real strengths:
  - workflow-first path
  - relay-backed approval
  - defaults/registry
  - bridge/deposit/withdraw lifecycle

Pass criteria:

- public description is accurate without underselling or overclaiming

Blockers:

- release copy overpromises just to look like a "Polygon equivalent"

## Gate 8: minimum manual smoke

Even after automation passes, complete one short manual path.

- [ ] `npx zk-agent-cli --help` behaves as expected
- [ ] `npm install -g zk-agent-cli` then `zk-agent --help` behaves correctly
- [ ] `npm install -g zk-agent-cli` then `zksync-agent --help` behaves correctly
- [ ] `pnpm codex:plugin:doctor` reports the current local Codex plugin
      readiness without mismatched marketplace/link state
- [ ] `PATH=/Users/mac/.nvm/versions/node/v24.14.1/bin:$PATH npx --yes skills add https://github.com/AgiWeb3/zk-agent-cli --list`
      recognizes the repo and shows the expected skill names before any real
      install attempt
- [ ] from one compatible external harness or temporary project, `PATH=/Users/mac/.nvm/versions/node/v24.14.1/bin:$PATH npx --yes skills add https://github.com/AgiWeb3/zk-agent-cli --skill '*' --agent codex --copy -y`
      installs the repo skill bundle and the main `zk-agent-cli` skill is
      visible
- [ ] `zk-agent setup`
- [ ] `zk-agent doctor`
- [ ] `zk-agent next`
- [ ] at least one wallet create or reapprove path works in the target
      environment
- [ ] at least one `workflow auto` preview path works

Notes:

- if the release machine is not intended for live chain broadcast at this
  stage, at minimum complete the help, setup, next, and preview path
- for a single-agent install smoke, do not use `--all --agent codex`:
  the external `skills` CLI currently treats `--all` as `--skill '*' --agent '*'`
- if the local Codex build does not expose `codex plugin add`, use `/plugins`
  after marketplace wiring instead of guessing unsupported CLI flags
  and installs broadly; use `--skill '*' --agent codex -y` instead

Blockers:

- the npm-installed entrypoint does not work
- the published package behaves materially differently from the repo-local
  entrypoint

## Gate 9: release execution

Only after Gate 0-8 all pass should the actual release happen.

- [ ] final version number confirmed
- [ ] working tree is clean and only contains intended release changes
- [ ] the release commit is recorded
- [ ] `CHANGELOG.md` points at the current versioned release note
- [ ] the versioned release note draft input has been regenerated from the
      intended git range when release copy is being refreshed
- [ ] `docs/history/releases/<version>.md` exists and is filled in without placeholder text
- [ ] the publish tag matches the intended release stage (`beta` or `rc`)
- [ ] `latest` is only promoted after post-publish readback succeeds
- [ ] real `npm publish` executed
- [ ] post-publish npm page, dist-tags, and install commands read back successfully

Minimum post-publish readback:

```bash
npm view zk-agent-cli version
npm view zk-agent-cli dist-tags --json
npx zk-agent-cli --help
```

Prefer the supported wrapper for the actual post-publish path:

```bash
pnpm release:publish --tag rc --promote-latest
```

If npm already accepted the publish but the wrapper stopped before final
readback or `latest` promotion, resume from the post-publish phase only:

```bash
pnpm release:publish --tag rc --skip-publish
pnpm release:publish --tag rc --skip-publish --promote-latest
```

If you run the three manual readback commands yourself, run them from a
neutral working directory rather than the repo root. The workspace root now
declares `devEngines.packageManager = pnpm`, and that can make `npm view` or
`npx` fail for the wrong reason when the current cwd is the repository.

Dist-tag policy:

- if you drop below the supported wrapper, publish with the tag that matches
  the intended release stage
- promote `latest` explicitly with:

```bash
npm dist-tag add zk-agent-cli@<version> latest
```

- only do that `latest` promotion after:
  - version readback is correct
  - at least one package-outside-the-repo smoke passes

## Current repo-backed baseline

- the active package line and current release-stage judgment live in
  [../PLANS.md](../PLANS.md) and [../PROJECT_STATE.md](../PROJECT_STATE.md)
- the current RC evidence baseline lives under
  [evidence/release-stage-reviews/README.md](./evidence/release-stage-reviews/README.md)
- the current final-release rehearsal baseline lives under
  [evidence/release-final-reviews/README.md](./evidence/release-final-reviews/README.md)
- the supported release runtime remains `node >=24` with the
  workspace-declared `pnpm@10.30.3`
- `release:prepare` is the supported version/doc sync entrypoint before any
  candidate cut
- `release:publish` is the supported publish/readback/promote wrapper, and
  `release:check` remains the packaging/doc-contract gate before any real npm
  publish

## Historical lessons already baked into the gate

- a previous published cut exposed a hosted-relay packaging regression where
  the public relay contract existed but the bundled connector UI was not
  actually available
- `release:check` now prevents that class of failure by requiring the
  installed tarball to pass hosted-relay readiness and share-link entrypoint
  checks before publish

## Post-release follow-up to keep

- rerun `npm install -g zk-agent-cli` then `zk-agent --help` from a directory
  outside the repository
- keep the release runtime aligned with `node >=24` and `pnpm@10.30.3` unless
  the declared support floor is intentionally changed first
- keep the root README, package README, and `skills/` aligned with the actual
  published surface

## Go / No-Go rule

It is only `GO` when all of the following are true:

1. Gate 0-9 are all `PASS`
2. there are no validation blind spots caused by environment shortcuts
3. public release copy only covers the real shipped capability boundary

Otherwise the answer is `NO-GO`.
