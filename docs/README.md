# zk-agent-cli Docs

This directory is the deeper reference set for product contracts, release
discipline, architecture notes, and historical evidence.

It is not the primary first-run path for ordinary CLI users.

## Next cycle

- [Versioned execution roadmap](./24-next-release-roadmap.md)
  approved `2.0.0` development target after the replay patch, exit gates and authorization boundaries
- [Workflow offline evaluation](./25-workflow-evaluation.md)
  30 versioned submission scenarios; v2 30/30, preserved v1 29/30, not model/chain success
- [ADR-0001: execution recovery](./adr/0001-workflow-execution-recovery.md)
  approved single-host journal and protected payment wiring; finality/settlement still pending

- [Protected local workflow submission and 2.0.0 upgrade boundaries](./26-local-execution-store.md)
  shared runtime validation, cross-process/fault tests, and legacy/adapter boundaries
- [Offline settlement evidence contract](./27-settlement-evidence-contract.md)
  test-only evidence model, AA/token/finality limits and production integration gates
- [sed-lite execution evidence and versioned binding](./28-sed-lite-execution-binding.md)
  real-SDK offline population, test-only AA interpretation and approved new-request v2 binding

## Use First

- [README.md](../README.md)
  public product front door
- [packages/zk-agent-cli/README.md](../packages/zk-agent-cli/README.md)
  canonical packaged CLI manual
- [../skills/QUICKSTART.md](../skills/QUICKSTART.md)
  shortest verified operator path

Current public shell:

1. `zk-agent setup`
2. `zk-agent start`
3. `zk-agent wallet create --await-local`
4. `zk-agent next`
5. `zk-agent pay --wallet main --to <address> --amount <amount>`
6. `zk-agent suite`

Only branch off earlier when the question is already narrower:

- `zk-agent submit`
- `zk-agent workspace`
- `zk-agent handoff --request-id <id>`
- `zk-agent feed`
- `zk-agent payment publish --public-base-url <https-url>`
- `zk-agent payment serve --public-origin <https-url>`
- `zk-agent relay baseline --relay-url <relay-url>`
- `zk-agent doctor`

## Active Product Docs

- [23-agent-product-audit.md](./23-agent-product-audit.md)
  December 2026 product assessment, ecosystem compatibility decisions, and
  measurable agent-task acceptance criteria
- [10-operator-json-contract.md](./10-operator-json-contract.md)
  machine-readable routing and product contract
- [15-codex-plugin-onboarding.md](./15-codex-plugin-onboarding.md)
  native Codex plugin install path
- [16-hosted-approval-operated-baseline.md](./16-hosted-approval-operated-baseline.md)
  current hosted remote-approval fallback contract
- [18-agent-pay-architecture.md](./18-agent-pay-architecture.md)
  current Agent Pay architecture baseline
- [20-agent-pay-demo-narrative.md](./20-agent-pay-demo-narrative.md)
  shortest Agent Pay product demo path
- [21-clean-machine-first-run-walkthrough.md](./21-clean-machine-first-run-walkthrough.md)
  exact clean-machine first-run walkthrough
- [22-mcp-client-onboarding.md](./22-mcp-client-onboarding.md)
  real host onboarding for the packaged MCP stdio entrypoint

## Active Release Docs

- [11-npm-release-gate.md](./11-npm-release-gate.md)
  release policy and gate semantics
- [17-release-checklist.md](./17-release-checklist.md)
  short release runbook
- [docs/history/releases/1.0.0.md](./history/releases/1.0.0.md)
  current stable release note
- [evidence/README.md](./evidence/README.md)
  aggregated entrypoint for repo-tracked release evidence

Historical but still useful release records:

- [19-1.0.0-readiness-checklist.md](./19-1.0.0-readiness-checklist.md)
  archived gate for the first stable cut
- [history/README.md](./history/README.md)
  aggregated entrypoint for release-note history and archived design material

## Secondary Technical References

- [09-sed-lite-profile.md](./09-sed-lite-profile.md)
  current default AA profile deep reference
- [08-daily-spend-limit-profile.md](./08-daily-spend-limit-profile.md)
  narrower experimental profile reference
- [archive/12-hosted-relay-prototype.md](./archive/12-hosted-relay-prototype.md)
  prototype-level hosted relay detail behind the supported baseline

## Archived Design Notes

These files are kept for historical architecture context. Do not treat them as
the current source of truth for the product shell or release stage.

- [archive/README.md](./archive/README.md)
  archive index
- [archive/01-core-differences.md](./archive/01-core-differences.md)
- [archive/02-aa-transactions.md](./archive/02-aa-transactions.md)
- [archive/03-paymasters.md](./archive/03-paymasters.md)
- [archive/04-sessions-and-accounts.md](./archive/04-sessions-and-accounts.md)
- [archive/05-bridging-and-network-model.md](./archive/05-bridging-and-network-model.md)
- [archive/06-sdk-and-tooling.md](./archive/06-sdk-and-tooling.md)
- [archive/07-source-map.md](./archive/07-source-map.md)
- [archive/13-session-key-separation.md](./archive/13-session-key-separation.md)
- [archive/14-best-session-model.md](./archive/14-best-session-model.md)

## Historical Evidence

- [archive/](./archive/)
  older design notes and prototype references no longer kept in the main docs
  path
- [evidence/README.md](./evidence/README.md)
  repo-tracked RC and final-release evidence entrypoint
- [history/README.md](./history/README.md)
  release-note history and archived design entrypoint
