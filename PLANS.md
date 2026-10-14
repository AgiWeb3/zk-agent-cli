# zk-agent-cli Plan

## Objective

Keep `zk-agent-cli` on a clear post-`1.0.0` path:

- prove one obvious local-first zkSync-native pay path first
- keep Agent Pay readable as the next product layer on the same runtime
- make the current hosted-preview proof legible without over-claiming a
  control plane
- tighten the public product shell and release/docs discipline until the next
  stable-line cut is low-drift

## Current stage

- release stage: `stable`
- current package line: `1.0.1`
- next patch target: `1.0.2`
- default AA path: `sed-lite`
- broad DeFi expansion: deferred
- active work: front-door tightening, benchmark-gap closure versus
  `polygon-agent-cli`, Agent Pay hosted-preview framing, and low-drift release
  docs

## Current baseline

- first proof path:
  `setup -> start -> wallet create --await-local -> next -> pay`
- post-flagship packaged surface:
  `suite`
- Agent Pay public shell:
  `submit -> payment next -> approval -> workspace -> handoff -> feed`
- current public hosted-preview proof:
  `payment publish -> payment serve`
- hosted approval remains the single-host fallback path, not the default
  onboarding story
- `validate:release` is the stable-line minimum machine gate

## `1.0.1` shipped patch scope

Patch-release rule that defined `1.0.1`:

- do not turn `1.0.1` into a feature train
- use it to stabilize and clarify the shipped `1.0.0` product shell
- keep larger product surfaces for a later minor release

### Landed

- keep root README, package README, CLI help, quickstart, and state docs on
  the same product story
- keep the first-minute path explicit as:
  install -> setup/start -> wallet create -> pay -> suite
- keep the payment-first split obvious:
  `pay` for first proof, Agent Pay for follow-up/workspace/export through
  `submit -> payment next -> approval -> workspace -> handoff -> feed`
- keep the current hosted-preview proof readable as:
  `payment publish -> payment serve`
- keep packaged install, release validation, and release-note framing
  aligned with the public claim

### Still worth tightening after `1.0.1`

- compress `suite` wording further around post-flagship routing
- make the hosted direction easier to understand from the first screen
- tighten benchmark wording versus `polygon-agent-cli` without claiming
  missing Polygon-specific surfaces

### Kept out of scope

- hosted multi-tenant control plane
- identity or reputation product surfaces
- Polygon-style `x402` or browser-login parity
- broad DeFi expansion beyond the current validated operator path
- broader AA/profile expansion beyond the current `sed-lite` default path
- large new command families or deep architectural refactors

### Gate that closed the patch

- `validate:release` passes
- packaged install and first-run shell remain green
- README/package README/help/quickstart/state docs match the shipped path
- hosted-preview proof remains readable as current release evidence
- no new config burden or behavioral regression lands on the default
  local-first path

## Current gaps after `1.0.1`

- front-door differentiation versus `polygon-agent-cli` is still clearer in
  engineering language than in first-screen product language
- the hosted-preview proof is real, but the next hosted-platform step still
  reads more clearly in architecture docs than in the product front door
- stable-line state/release docs still need continued compression so restart
  context stays short and current

## Next execution cycle

1. Keep the front door aligned across README, package README, help, quickstart,
   onboarding docs, and state docs.
2. Keep `pay` versus Agent Pay split explicit at every public entrypoint.
3. Keep `payment publish -> payment serve` visible as the current hosted-proof
   boundary.
4. Keep release, contract, and state documents short enough that operators do
   not need historical context to restart.

## After `1.0.1`

- hosted platform semantics above the current preview
- stronger market-facing comparison points versus `polygon-agent-cli`
- broader product-surface expansion only after the patch line is stable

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
- `skills/QUICKSTART.md`
- `PLANS.md`
- `PROJECT_STATE.md`
- `docs/10-operator-json-contract.md`
- `docs/11-npm-release-gate.md`
- `docs/17-release-checklist.md`
- `docs/18-agent-pay-architecture.md`
- `docs/20-agent-pay-demo-narrative.md`
- `packages/zk-agent-cli/src/commands/setup.ts`
- `packages/zk-agent-cli/src/commands/payment.ts`
- `packages/zk-agent-cli/src/commands/suite.ts`
- `packages/zk-agent-cli/src/lib/operator-suite.ts`
- `packages/zk-agent-cli/scripts/release-check.mjs`

## Default restart checks

- doc-only changes:
  `git diff --check`
- public-shell or packaged-surface changes:
  `pnpm validate:release`
- hosted-approval behavior changes:
  `pnpm validate:rc`
