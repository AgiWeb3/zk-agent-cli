# zk-agent-cli Docs

This directory is the reference set for product contracts, release rules, and
deeper architecture notes.

It is not the primary first-run path for CLI users.

## Front Door

If you only need the current public shell, remember this order first:

1. `zk-agent start`
2. `zk-agent next`
3. `zk-agent pay --wallet main --to <address> --amount <amount>`
4. `zk-agent suite`

Open these only when the question is already narrower or different:

- `zk-agent submit`
- `zk-agent workspace`
- `zk-agent handoff --request-id <id>`
- `zk-agent feed`
- `zk-agent relay baseline --relay-url <relay-url>`
- `zk-agent doctor`

## Start Here by Question

- I want the shortest public first touch:
  [README.md](../README.md)
- I want the canonical CLI manual after that first proof:
  [packages/zk-agent-cli/README.md](../packages/zk-agent-cli/README.md)
- I want the shortest verified operator path:
  [skills/QUICKSTART.md](../skills/QUICKSTART.md)
- I need the native Codex plugin install path:
  [15-codex-plugin-onboarding.md](./15-codex-plugin-onboarding.md)
- I need the machine-readable product and routing contract:
  [10-operator-json-contract.md](./10-operator-json-contract.md)
- I need the hosted remote-approval fallback contract:
  [16-hosted-approval-operated-baseline.md](./16-hosted-approval-operated-baseline.md)
- I need the shortest Agent Pay product demo narrative:
  [20-agent-pay-demo-narrative.md](./20-agent-pay-demo-narrative.md)
- I need the clean-machine first-run walkthrough:
  [21-clean-machine-first-run-walkthrough.md](./21-clean-machine-first-run-walkthrough.md)

## Current Public Shell

The current public proof paths live in the root and package READMEs:

- flagship zkSync-native pay through `pay` / `workflow pay`
- Agent Pay request capture through `submit` / `payment submit`, plus
  follow-up plus the `workspace` / `payment workspace` workbench anchor and
  the `handoff` / `payment handoff` and `feed` / `payment feed` export
  surfaces
- hosted approval recovery

Treat those three proof paths as the current public product shell before
dropping into the deeper reference docs below.

- public flagship entry:
  `zk-agent pay`
- public Agent Pay ingress:
  `zk-agent submit`
- public Agent Pay workbench:
  `zk-agent workspace`
- public Agent Pay single-request export:
  `zk-agent handoff --request-id <id>`
- public Agent Pay cross-request export:
  `zk-agent feed`
- scoped equivalents:
  `zk-agent workflow pay`, `zk-agent payment submit`,
  `zk-agent payment workspace`, `zk-agent payment handoff`,
  `zk-agent payment feed`

The machine-readable contract for those same bounded routes lives in
[10-operator-json-contract.md](./10-operator-json-contract.md).
That `suite` contract now also includes a top-level `platformLayer` summary so
product demos and wrappers can read the current product shell directly.

## Public Product Docs

- [README.md](../README.md)
  product front door and current public proof paths
- [packages/zk-agent-cli/README.md](../packages/zk-agent-cli/README.md)
  canonical CLI manual
- [../skills/QUICKSTART.md](../skills/QUICKSTART.md)
  shortest verified path
- [10-operator-json-contract.md](./10-operator-json-contract.md)
  machine-readable product and routing contracts
- [16-hosted-approval-operated-baseline.md](./16-hosted-approval-operated-baseline.md)
  current hosted approval claim and recovery contract
- [20-agent-pay-demo-narrative.md](./20-agent-pay-demo-narrative.md)
  shortest current Agent Pay product story and demo path
- [21-clean-machine-first-run-walkthrough.md](./21-clean-machine-first-run-walkthrough.md)
  exact clean-machine first-run walkthrough for `setup -> next -> wallet create -> pay`

## Release Docs

- [11-npm-release-gate.md](./11-npm-release-gate.md)
  full RC and `1.0.0` release policy
- [17-release-checklist.md](./17-release-checklist.md)
  short release runbook
- [19-1.0.0-readiness-checklist.md](./19-1.0.0-readiness-checklist.md)
  short actionable `rc -> 1.0.0` go/no-go checklist
- [21-clean-machine-first-run-walkthrough.md](./21-clean-machine-first-run-walkthrough.md)
  exact clean-machine first-run walkthrough still needed for the final
  first-screen `1.0.0` judgment
- [release-stage-reviews/README.md](./release-stage-reviews/README.md)
  repo-tracked RC review artifacts
- [release-final-reviews/README.md](./release-final-reviews/README.md)
  repo-tracked final-release rehearsal artifacts for the `rc -> 1.0.0` path

## Architecture And Reference Docs

Start here when you need repository reference context rather than day-one
product steps:

1. [10-operator-json-contract.md](./10-operator-json-contract.md)
2. [11-npm-release-gate.md](./11-npm-release-gate.md)
3. [16-hosted-approval-operated-baseline.md](./16-hosted-approval-operated-baseline.md)
4. [17-release-checklist.md](./17-release-checklist.md)
5. [19-1.0.0-readiness-checklist.md](./19-1.0.0-readiness-checklist.md)
6. [21-clean-machine-first-run-walkthrough.md](./21-clean-machine-first-run-walkthrough.md)
7. [release-stage-reviews/README.md](./release-stage-reviews/README.md)
8. [release-final-reviews/README.md](./release-final-reviews/README.md)
9. [18-agent-pay-architecture.md](./18-agent-pay-architecture.md)
10. [01-core-differences.md](./01-core-differences.md)
11. [02-aa-transactions.md](./02-aa-transactions.md)
12. [03-paymasters.md](./03-paymasters.md)
13. [04-sessions-and-accounts.md](./04-sessions-and-accounts.md)
14. [05-bridging-and-network-model.md](./05-bridging-and-network-model.md)
15. [06-sdk-and-tooling.md](./06-sdk-and-tooling.md)
16. [07-source-map.md](./07-source-map.md)
17. [08-daily-spend-limit-profile.md](./08-daily-spend-limit-profile.md)
18. [09-sed-lite-profile.md](./09-sed-lite-profile.md)
19. [12-hosted-relay-prototype.md](./12-hosted-relay-prototype.md)
20. [13-session-key-separation.md](./13-session-key-separation.md)
21. [14-best-session-model.md](./14-best-session-model.md)
22. [15-codex-plugin-onboarding.md](./15-codex-plugin-onboarding.md)

Use the root [README.md](../README.md) for the public front door and
[packages/zk-agent-cli/README.md](../packages/zk-agent-cli/README.md) for the
canonical CLI manual.
