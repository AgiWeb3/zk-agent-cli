# zk-agent-cli Project State

## Snapshot

- updated: `2026-09-29`
- branch: `main`
- package stage: `0.1.0-rc.9`
- current focus: final `rc -> 1.0.0` promotion judgment, benchmark-gap
  assessment versus `polygon-agent-cli`, and Agent Pay platform planning
- latest RC review artifact:
  `docs/release-stage-reviews/2026-09-29-main-rc.md`
- latest final release rehearsal artifact:
  `docs/release-final-reviews/2026-09-29T02-32-30-release.md`

## Current public baseline

- workspace layout is stable
- `sed-lite` is the default AA profile
- flagship path is validated:
  `setup -> next -> wallet create|reapprove -> next -> pay`
- `pay` is now the public shortcut to the flagship native-send surface, while
  `workflow pay` remains the scoped workflow form
- hosted approval exists as the current single-host operated baseline
- `start` is the public onboarding command; `next` remains the canonical
  runtime contract
- top-level help plus `setup` / `start` / `next` now share one shorter
  first-run shell centered on:
  `setup -> next -> wallet create|reapprove -> next -> pay`
- `doctor`, `next`, `wallet`, `workflow`, and `suite` now share one
  question-first product-routing story
- `suite` is now the default post-flagship packaged surface
- `suite` now exposes:
  - a smallest question-first entry layer
  - journeys
  - deeper-surface handoff
  - bounded proof paths
- Agent Pay is a first-class slice through `payment` and `suite`
- `submit` is now the public shortcut to the compact Agent Pay ingress path,
  while `payment submit` remains the scoped subcommand
- `workspace` is now the public shortcut to the cross-request Agent Pay
  workbench anchor above `dashboard`, `queue`, `report`, and `feed`, while
  `payment workspace` remains the scoped subcommand and `suite` remains the
  broader post-flagship shell
- `handoff` is now the public shortcut to the single-request
  integration-ready Agent Pay export, while `payment handoff` remains the
  scoped subcommand
- `feed` is now the public shortcut to the integration-ready cross-request
  Agent Pay export, while `payment feed` remains the scoped subcommand
- the Agent Pay product demo story is now explicit as:
  `submit -> next -> approval -> workspace -> handoff -> feed`
- the Agent Pay `workspace`, `handoff`, and `feed` surfaces now expose one
  additive product-layer summary for direct product demos and external-facing
  readouts:
  - current stage: local-first workbench
  - product claim: compact ingress + wallet-aware follow-up + cross-request
    workspace + stable exports
  - boundary: not yet a hosted multi-tenant control plane
- `suite` and `suiteHandoffSummary` now keep the scoped machine command
  contract while also exposing additive public-read command fields for the
  shorter `pay` / `submit` / `workspace` / `handoff` shell
- `suite --json` now also exposes a top-level `platformLayer` summary so
  wrappers and demos can read the current product shell directly:
  - stage: `local-first-product-shell`
  - proof surfaces: flagship pay, Agent Pay requests, hosted approval recovery
  - explicit boundary: Agent Pay is still local-first, not yet a hosted
    multi-tenant control plane
- packaged validation now checks docs, JSON contracts, help text, install
  shape, and release-stage invariants
- packaged release validation now emits stage progress, and the pre-pack
  operator-JSON contract gate no longer stalls behind catastrophic regex
  backtracking
- pre-pack release-contract checks now stay in the sub-second range on the
  current RC line, with no remaining operator-contract regex hotspot above
  the 50 ms profiling threshold; the remaining packaged gate time is
  dominated by real install/help/JSON/relay smoke coverage

## Current priorities

1. Keep the first-run shell and README obvious enough for a true clean-machine
   public user.
2. Keep the hosted approval operated baseline explicit, repeatable, and short
   enough to explain as a remote-browser fallback.
3. Keep the post-flagship product surface centered on `suite`, with one
   obvious question-first default after wallet readiness and clear `submit`
   and `workspace` shortcuts for the Agent Pay ingress and workbench.
4. Keep the benchmark work versus `polygon-agent-cli` explicit and tied to
   release-critical product gaps instead of broad parity language.
5. Keep Agent Pay moving from a strong local request layer toward a believable
   hosted platform direction.
6. Keep release validation and dist-tag behavior repeatable with minimal
   manual judgment.

## Main remaining gaps

- first-run onboarding is now shorter and more explicit, and the packaged
  release gate now covers the clean-machine `help -> start/next -> setup ->
  start/next` shell contract, and one real local wallet-create plus first-pay
  walkthrough now completes on the local-first path; the remaining gap is
  stronger market-facing differentiation
- Agent Pay now has a stronger public local proof surface and clearer
  workbench anchor plus an explicit demo narrative, but still lacks a hosted
  control-plane proof surface
- public differentiation versus `polygon-agent-cli` is still clearer in
  engineering terms than in first-screen product terms
- final `1.0.0` promotion still needs one explicit reviewer decision
- the tracked final-release rehearsal series is green again with two
  consecutive stable artifacts; the remaining release gap is now the explicit
  final promotion judgment rather than contract drift
- the clean-machine local-first walkthrough now completes through
  `setup -> next -> wallet create --await-local -> next -> pay`; keep that
  happy path stable as docs and defaults tighten

## Benchmark view versus `polygon-agent-cli`

Current judgment:

- `zk-agent-cli` is already strong on engineering quality and wallet/session
  depth
- it is **not yet** stronger than `polygon-agent-cli` on overall product
  competitiveness
- the remaining gap is mainly onboarding, public packaging, and hosted
  platform perception rather than raw operator capability

Current `zk-agent-cli` advantages:

- stronger zkSync-native AA posture with `sed-lite` as the default profile
- explicit session-scope and paymaster-aware approval semantics
- stronger local-first recovery and signer repair flows
- explicit hosted relay recovery with repeated public operated evidence and a
  refreshed RC review artifact on the current supported baseline
- cleaner internal separation across session protocol, wallet provider, DeFi
  provider, connector UI, Agent Pay, and CLI surfaces

Current `polygon-agent-cli` advantages:

- broader market-facing story at first glance
- lower-friction browser-login feel for new users
- first-class payment language and `x402` entrypoint
- public identity/reputation surface
- visible ecosystem verticals

Release interpretation:

- `zk-agent-cli` does not need Polygon-specific vertical parity for `1.0.0`
- it does need a comparably clear public shell, a stronger payment narrative,
  and a more obvious post-flagship path

## Agent Pay platform status

Source of truth:

- `docs/18-agent-pay-architecture.md`

Current baseline:

- local-first request records and service orchestration already live in
  `packages/agent-pay`
- the current public shell is
  `submit -> next -> approval -> workspace -> handoff -> feed`
- wallet-aware follow-up and relay-backed approval primitives already exist
  underneath the request layer

Still missing:

- hosted control plane and multi-tenant persistence
- simpler public narrative for why Agent Pay matters
- one easy hosted proof surface that reads like product, not only local state

## Restart points

Read first:

- `README.md`
- `packages/zk-agent-cli/README.md`
- `PLANS.md`
- `docs/10-operator-json-contract.md`
- `docs/11-npm-release-gate.md`
- `docs/16-hosted-approval-operated-baseline.md`
- `docs/17-release-checklist.md`
- `docs/18-agent-pay-architecture.md`

Primary implementation entrypoints:

- `packages/zk-agent-cli/src/commands/doctor.ts`
- `packages/zk-agent-cli/src/commands/next.ts`
- `packages/zk-agent-cli/src/commands/relay.ts`
- `packages/zk-agent-cli/src/commands/suite.ts`
- `packages/zk-agent-cli/src/commands/payment.ts`
- `packages/zk-agent-cli/src/commands/wallet.ts`
- `packages/zk-agent-cli/src/commands/workflow.ts`
- `packages/zk-agent-cli/src/lib/operator-suite.ts`
- `packages/zk-agent-cli/src/lib/suite-handoff.ts`
- `packages/agent-pay/src/service.ts`
- `packages/zk-agent-cli/scripts/release-check.mjs`

## Default restart checks

- `pnpm validate:release`
- `pnpm validate:rc`

If the change is narrower, run the smallest relevant check instead of the full
gate.
