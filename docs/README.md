# zk-agent-cli Docs

Read by purpose. Current decisions, implementation references, dated evidence
and superseded plans are separate; an older proposal is not an active task.

## Current decisions and execution

| Question | Authoritative entrypoint |
| --- | --- |
| What are we building and how is B2B accepted? | [32 — B2B product plan](./32-b2b-agent-payment-product-plan.md) |
| Which version comes next? | [24 — Version roadmap](./24-next-release-roadmap.md) |
| What do we implement now? | [PLANS.md](../PLANS.md): E2.22 fresh bounded preflight complete, exact native handoff ready; human Keystore/TTY payment and publication still pending |
| What is implemented, validated or blocked? | [PROJECT_STATE.md](../PROJECT_STATE.md) |
| What VM/account direction is accepted? | [ADR-0002](./adr/0002-zksync-os-capability-boundary.md): option B Accepted on 2026-12-25 |
| What protects workflow submission/recovery? | [ADR-0001](./adr/0001-workflow-execution-recovery.md) and [26 — execution protocol](./26-local-execution-store.md) |

Product mainline: Polygon-class basic payment capability → reliable payment →
supervised B2B purchase/reconciliation → enforceable automation → conditional
enterprise integration. No default-chain switch, wallet migration, new signature,
funds movement, deployment or release is authorized by this sequence.

## Use first — existing product surface

- [Project README](../README.md): product front door and implemented boundaries.
- [Packaged CLI manual](../packages/zk-agent-cli/README.md): command reference.
- [Skills quickstart](../skills/QUICKSTART.md): shortest operator path.
- [20 — Agent Pay demo](./20-agent-pay-demo-narrative.md): local workbench/export
  demonstration, not the future B2B or production settlement acceptance.
- [21 — Clean-machine walkthrough](./21-clean-machine-first-run-walkthrough.md).

The existing first-proof shell remains
`setup -> start -> wallet create --await-local -> next -> pay`, then `suite`.
Request follow-up remains
`submit -> payment next -> approval -> workspace -> handoff -> feed`;
operator-hosted preview remains `payment publish -> payment serve -> verify-preview`.
These paths do not imply that writes, AA or B2B have passed on312/OS.

## Prepared release

- [2.0.0-beta.1 scope and migration](./history/releases/2.0.0-beta.1.md): unpublished
  supervised-test candidate, intended beta only; no stable2.0/B2B claim.

## Implementation references

- [44 — Keystore/TTY live acceptance](./44-keystore-tty-live-acceptance.md):
  real-PTY tests, human-only import, proposed new grant and release hold.

- [43 — Minimal ERC20 live baseline / retained stopped-run history](./43-os-erc20-test-asset-baseline.md):
  E2.17 actual ZKTEST contract/runtime, deployment and1.25-token protected payment,
  original-ID recovery/replay, fees and evidence; E2.16 history retained.

- [42 — ERC20 / ERC-3643 contract reference reuse](./42-contract-reference-reuse-assessment.md):
  existing MIT test-token candidate, local ATK / ERC-3643 source and license
  boundaries; restricted assets / XvP are not prerequisites for basic payment.

- [41 — Interface, MCP and Skills review](./41-interface-mcp-skills-review.md):
  public contract inventory, host-controlled MCP profiles, SDK declaration
  delivery/validation and remaining B2B gaps.

- [40 — OS native operator and key safety](./40-os-payment-operator.md):
  password Keystore, explicit config, terminal approval and original-ID recovery.

- [39 — Host payment policy and testnet inclusion](./39-host-payment-policy.md):
  host-only pins, pre-sign runtime-code check and current-policy recovery assessment.

- [38 — Public OS EVM payment workflow](./38-public-evm-payment-workflow.md):
  explicit v3 request/preview, read-only preflight, host-gated submission and live-test boundaries.

- [37 — Original-ID read-only recovery and live-test preparation](./37-readonly-recovery-and-live-validation.md):
  existing CLI/SDK/MCP opt-in, explicit read-only source and staged live-test gates.

- [36 — E2.3 read-only complete-log evidence](./36-readonly-payment-evidence.md):
  bounded single-RPC snapshots, mock-only handoff; no finality or write support.

- [35 — E2.2 offline payment evidence](./35-offline-payment-evidence.md):
  original-ID action/asset projection through recovery; not production settlement.

- [34 — E2.1 unsigned EVM journal adapter](./34-unsigned-evm-journal-adapter.md):
  local preparation only; cannot sign/submit or promote an evaluation identity.

- [33 — E1 capability/OS read/offline baseline](./33-evm-capability-baseline.md):
  real preview reads and unsigned EVM construction; no writable network registration.

- [10 — Operator JSON contract](./10-operator-json-contract.md).
- [15 — Codex plugin onboarding](./15-codex-plugin-onboarding.md).
- [16 — Hosted approval baseline](./16-hosted-approval-operated-baseline.md):
  single-host remote-browser fallback, not default onboarding or multi-tenancy.
- [18 — Agent Pay architecture reference](./18-agent-pay-architecture.md):
  current responsibilities and compatibility boundaries, not a second roadmap.
- [22 — MCP client onboarding](./22-mcp-client-onboarding.md).
- [25 — Versioned offline workflow evaluation](./25-workflow-evaluation.md):
  v2 30/30 and retained v1 29/30 are offline catalogs, not model/chain success rates.
- [26 — Protected workflow / 2.0 upgrade boundaries](./26-local-execution-store.md).
- [27 — Offline settlement evidence](./27-settlement-evidence-contract.md): test-only.
- [28 — sed-lite execution binding](./28-sed-lite-execution-binding.md):
  offline AA interpretation, not a new-chain deployment or settlement acceptance.
- [09 — sed-lite profile](./09-sed-lite-profile.md): existing EraVM profile reference.
- [08 — Daily spend limit](./08-daily-spend-limit-profile.md): experimental profile.

## Dated observations and research

These preserve dates and limitations; they do not choose the next release order.

- [29 — Testnet baseline](./29-testnet-baseline.md): December24 observations,
  product gaps and historical recommendations.
- [30 — Era312 reference](./30-era-testnet-312.md): independent identity/config,
  read integration, completed one-off funding, estimates and paused deployment.
- [31 — ZKsync research entrypoint](./31-zksync-roadmap-assessment.md):
  December24 official-source snapshot, with subsequent accepted decision links.
- [23 — Product audit](./23-agent-product-audit.md): dated audit findings/gates;
  current VM/account/version decisions are in the entries above.
- [Evidence index](./evidence/README.md): immutable chain, offline and release records.

## Release discipline

- [11 — npm release gate](./11-npm-release-gate.md): machine/manual gate policy.
- [17 — Release checklist](./17-release-checklist.md): release runbook.
- [1.1.0 release record](./history/releases/1.1.0.md): repository's current release
  label, not a fresh npm dist-tag lookup.
- [19 — 1.0.0 readiness checklist](./19-1.0.0-readiness-checklist.md): historical gate.

A development checkpoint or passing release-script tests is not a new release,
production settlement proof or permission to publish.

## History and superseded proposals

- [History index](./history/README.md): release evolution and archived material.
- [Pre-E1 checkpoints](./history/checkpoints/README.md): old phase plans,
  batch logs and full research/architecture snapshots preserved during cleanup.
- [Archived design notes](./archive/README.md): earlier AA/session/relay proposals.

Do not execute an old “next step” from history. Use PLANS and the current version
roadmap; keep historical evidence unchanged when later facts supersede it.
