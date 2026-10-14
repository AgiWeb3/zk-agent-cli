# zk-agent-cli Project State

## Snapshot

- updated: `2026-10-10`
- branch: `main`
- current stable release: `1.0.1`
- next patch target: `1.0.2`
- current focus: tighten the public shell, keep release/docs low-drift, and
  make the Agent Pay hosted-preview proof easier to understand
- latest RC review artifact:
  `docs/evidence/release-stage-reviews/2026-09-29-main-rc.md`
- latest final release rehearsal artifact:
  `docs/evidence/release-final-reviews/2026-09-29T04-13-01-release.md`
- latest hosted Agent Pay preview evidence report:
  `~/.zk-agent/reports/payment-hosted-preview/2026-10-02T10-48-12.949Z-zk.frp.meroar.fun.json`

## Current public baseline

- first proof path:
  `setup -> start -> wallet create --await-local -> next -> pay`
- `start` is the public first-touch command; `next` remains the canonical
  runtime contract
- `pay` is the public flagship send shortcut; `workflow pay` remains the
  scoped execution form
- `suite` is the default post-flagship packaged surface
- Agent Pay public shell:
  `submit -> payment next -> approval -> workspace -> handoff -> feed`
- current public hosted-preview proof:
  `payment publish -> payment serve`
- hosted approval remains the single-host fallback path, not the default
  onboarding story
- current public boundary:
  local-first workbench and operator-controlled hosted preview, not a
  multi-tenant control plane

## Current stable-line focus

- keep the front-door product story aligned across README, package README,
  help, quickstart, onboarding docs, and state docs
- keep the first-minute path explicit:
  install -> setup/start -> wallet create -> pay -> suite
- keep `pay` versus Agent Pay split obvious, including the bounded
  `payment next` follow-up step on the Agent Pay side
- keep hosted-preview proof readable as part of the shipped `1.0.1` claim
- keep release validation and packaged install behavior low-drift

## Main remaining gaps

- product differentiation versus `polygon-agent-cli` is still stronger in
  engineering terms than in first-screen product language
- the hosted-preview proof exists, but the next hosted-platform step is still
  clearer in architecture docs than in the product front door
- state, release, and contract docs had too much historical repetition; keep
  compressing them so restart context stays short and current

## Deferred beyond `1.0.1`

- hosted multi-tenant control plane
- identity or reputation product surfaces
- Polygon-style `x402` parity
- broad DeFi expansion
- broader AA/profile expansion

## Restart points

Read first:

- `README.md`
- `packages/zk-agent-cli/README.md`
- `skills/QUICKSTART.md`
- `PLANS.md`
- `docs/10-operator-json-contract.md`
- `docs/11-npm-release-gate.md`
- `docs/17-release-checklist.md`
- `docs/18-agent-pay-architecture.md`
- `docs/20-agent-pay-demo-narrative.md`

Primary implementation entrypoints:

- `packages/zk-agent-cli/src/commands/setup.ts`
- `packages/zk-agent-cli/src/commands/payment.ts`
- `packages/zk-agent-cli/src/commands/suite.ts`
- `packages/zk-agent-cli/src/commands/next.ts`
- `packages/zk-agent-cli/src/commands/relay.ts`
- `packages/zk-agent-cli/src/lib/operator-suite.ts`
- `packages/zk-agent-cli/scripts/release-check.mjs`

Validation shortcuts:

- doc-only changes:
  `git diff --check`
- public-shell changes:
  `pnpm validate:release`
- hosted-approval behavior changes:
  `pnpm validate:rc`
