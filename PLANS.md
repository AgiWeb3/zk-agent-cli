# zk-agent-cli Plan

## Objective

Strengthen `zk-agent-cli` after `1.0.0` into a more competitive
zkSync-native, local-first product shell with:

- a clear first-run path
- an obvious post-flagship product surface
- an Agent Pay story that reads like a product layer, not only local tooling
- explicit benchmark closure against `polygon-agent-cli` on product packaging
  and first-screen clarity, not Polygon-specific vertical parity

## Current stage

- release stage: `stable`
- current package line: `1.0.0`
- default AA path: `sed-lite`
- broad DeFi expansion: deferred
- current work: post-`1.0.0` product-shell tightening, onboarding
  differentiation, benchmark-gap closure, and Agent Pay platform shaping

## Landed baseline

- flagship path is validated:
  `setup -> next -> wallet create|reapprove -> next -> pay`
- `pay` now exists as the public shortcut to the flagship native-send surface,
  while `workflow pay` remains the scoped workflow form
- `start` exists as the public first-touch command; `next` remains the
  canonical operator/runtime contract
- top-level help plus `setup` / `start` / `next` now share one shorter
  first-run public shell centered on:
  `setup -> next -> wallet create/reapprove -> next -> pay`
- `doctor`, `next`, `wallet`, `workflow`, and `suite` now share one
  question-first routing story
- hosted approval is documented and exercised as the current single-host
  operated baseline
- `suite` is now the default post-flagship packaged surface
- `suite` now exposes:
  - question-first entry layer
  - journeys
  - deeper-surface handoff
  - bounded proof paths
- Agent Pay is now a first-class packaged slice through `payment` and
  `suite`
- `submit` now exists as the public shortcut to the compact Agent Pay ingress
  path, while `payment submit` remains the scoped subcommand
- `workspace` now exists as the public shortcut to the current Agent Pay
  workbench anchor above `dashboard`, `queue`, `report`, and `feed`, while
  `payment workspace` remains the scoped subcommand and `suite` remains the
  broader post-flagship shell
- `handoff` now exists as the public shortcut to the single-request
  integration-ready Agent Pay export, while `payment handoff` remains the
  scoped subcommand
- `feed` now exists as the public shortcut to the integration-ready
  cross-request Agent Pay export, while `payment feed` remains the scoped
  subcommand
- `suite` and `suiteHandoffSummary` now preserve their scoped machine
  commands while also exposing additive public-read command fields for the
  shorter `pay` / `submit` / `workspace` / `handoff` product shell
- Agent Pay now has an explicit product demo narrative centered on:
  `submit -> next -> approval -> workspace -> handoff -> feed`
- release validation and packaged install checks are in place
- packaged release validation now emits stage progress and no longer spends
  minutes in silent operator-JSON regex backtracking before pack/install smoke
- pre-pack release-contract checks now stay in the sub-second range on the
  current RC line, with no remaining operator-contract regex hotspot above
  the 50 ms profiling threshold; the remaining gate time is mostly packaged
  smoke coverage rather than doc-regex overhead

## Current priorities

1. Keep the first screen short and obvious:
   `start -> next -> wallet create/reapprove -> next -> pay -> suite`.
2. Keep one canonical product story across README, package README, help,
   skills, JSON contracts, `PLANS.md`, and `PROJECT_STATE.md`.
3. Keep the hosted approval operated baseline explicit, supportable, and easy
   to explain as a fallback path rather than baseline complexity.
4. Keep the post-flagship product surface centered on `suite`, while keeping
   `submit` and `workspace` explicit as the current public Agent Pay ingress
   and workbench shortcuts under that broader shell.
5. Turn the `polygon-agent-cli` comparison into explicit product decisions
   instead of vague parity language.
6. Keep Agent Pay moving toward a hosted platform layer without pretending the
   current local request store is already that platform.
7. Keep release validation, docs, dist-tags, and packaged behavior aligned so
   RC refreshes stay low-drift.

## Main remaining gaps

- onboarding is still stronger technically than it is market-facing; the
  packaged release gate now covers the clean-machine `help -> start/next ->
  setup -> start/next` shell contract, and one real local wallet-create plus
  first-pay confirmation now completes on the local-first path
- Agent Pay now has a stronger public local proof surface and a clearer
  workbench anchor plus an explicit demo narrative, but not yet a hosted
  control-plane proof
- public differentiation versus `polygon-agent-cli` is still clearer in
  engineering terms than in first-screen product terms
- root README, package README, npm presentation, and top-level help still need
  to converge on one sharper market-facing story

## Release gates

### Ready for the next RC refresh

- `validate:release` passes
- `validate:rc` passes whenever hosted approval or relay behavior changes
- packaged install, flagship path, and hosted approval path stay green
- README, package README, help, skills, JSON contracts, `PLANS.md`, and
  `PROJECT_STATE.md`
  stay aligned on the same product story
- no known blocker exists on `sed-lite`, `workflow pay`, local recovery, or
  hosted reapprove

### Ready for `1.0.0`

- historical gate reference: the first stable cut already shipped; keep this
  section so the packaged release contract and future reviews can compare
  against the original stable threshold
- every RC gate remains green across repeated rehearsals
- the tracked final-release review pair stays readable as the historical
  stable-cut evidence set
- first-run onboarding is short enough for a new public user to understand
  without learning connector or relay internals first
- the post-flagship product surface centered on `suite` is clear enough to use
  without reading deep docs
- Agent Pay is visibly more than a local helper and has at least one easy
  platform-facing proof surface
- hosted approval and local-first recovery remain stable under repetition
- the public shell explains zkSync-native value clearly enough beside
  `polygon-agent-cli`
- no release-blocking issue remains on install, onboarding, approval,
  flagship pay, or release scripts

## Next execution cycle

### Milestone 1: sharpen the first screen

- keep first-run docs/help short
  status: done on the current public shell; keep README/package
  README/quickstart aligned as wording tightens
- confirm that shell once on a true clean machine without relying on relay or
  connector internals
  status: done through `wallet create --await-local -> next -> pay`; the happy
  path no longer depends on a manual `wallet sync`
- keep `doctor -> next -> suite` wording aligned
- keep the question-first `suite` entry layer visible everywhere
- keep `suite` usable as the compact platform-facing readout, not only as a
  command catalog
  status: done; `suite --json` exposes `platformLayer` for wrappers, demos,
  and docs without changing the scoped contract
- tighten the market-facing message on the first screen
  status: next; make the zkSync-native, local-first, and Agent Pay value
  proposition more obvious from npm/README/help without adding new commands

### Milestone 2: make Agent Pay easier to demo

- keep `payment` and `suite` routing obvious
- expose the shortest public proof paths directly
  status: done on `submit`, `workspace`, `handoff`, and `feed`; keep docs and
  JSON contracts aligned around the public-vs-scoped split
- keep one compact demo narrative attached to that surface
  status: done on
  `submit -> next -> approval -> workspace -> handoff -> feed`
- keep the Agent Pay proof surfaces product-readable without turning them into
  hosted claims
  status: done; `workspace`, `handoff`, and `feed` carry additive
  product-layer summaries without changing the stored-request contract
- make the hosted Agent Pay direction legible without over-claiming
  status: next; add a clearer integration-facing proof story above the
  current local-first workbench baseline

### Milestone 3: tighten benchmark closure

- keep the comparison versus `polygon-agent-cli` anchored in visible product
  wins instead of internal architecture language
- make the hosted fallback story feel shorter and more understandable to new
  users
- keep the payment-first narrative clearer on the first screen than it is now

### Milestone 4: keep release discipline low-drift

- keep docs, versioning, release notes, and dist-tags synchronized
- keep packaged validation authoritative
- keep state docs short and restart-oriented

## Current non-goals

- Polygon-specific chain breadth or browser-login semantics
- Polymarket parity
- public identity/reputation parity
- multi-host relay durability
- broad DeFi expansion beyond the current validated operator path
- broader AA profile expansion beyond the current `sed-lite` default path

## Working files

- `README.md`
- `packages/zk-agent-cli/README.md`
- `PLANS.md`
- `PROJECT_STATE.md`
- `docs/10-operator-json-contract.md`
- `docs/11-npm-release-gate.md`
- `docs/16-hosted-approval-operated-baseline.md`
- `docs/17-release-checklist.md`
- `docs/18-agent-pay-architecture.md`
- `docs/19-1.0.0-readiness-checklist.md`
- `packages/zk-agent-cli/src/commands/doctor.ts`
- `packages/zk-agent-cli/src/commands/next.ts`
- `packages/zk-agent-cli/src/commands/relay.ts`
- `packages/zk-agent-cli/src/commands/suite.ts`
- `packages/zk-agent-cli/src/commands/payment.ts`
- `packages/zk-agent-cli/scripts/release-check.mjs`
