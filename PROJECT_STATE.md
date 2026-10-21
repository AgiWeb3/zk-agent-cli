# zk-agent-cli Project State

## Snapshot

- updated: `2026-10-21`
- branch: `main`
- current stable release: `1.1.0`
- next planned product line: `1.2.x`
- current focus: move from `1.0.1` shell tightening into machine-contract
  hardening, AI-native distribution, guardrailed DeFi, and early Agent Pay
  platform primitives
- current execution note: Phase 0 machine-contract hardening is landed and
  Phase 1 now has a first MCP stdio entrypoint plus the first SDK/tool-export
  layer, both backed by `packages/agent-tools`
- current MCP judgment: baseline complete in `1.1.0`; remaining work is MCP
  productization such as stronger schemas, client onboarding, and thin
  framework adapters
- current MCP implementation note: the full standard MCP tool catalog now uses
  explicit input schemas; example-driven inference remains only as a
  forward-compatibility fallback outside the current standard catalog
- latest RC review artifact:
  `docs/evidence/release-stage-reviews/2026-09-29-main-rc.md`
- latest final release rehearsal artifact:
  `docs/evidence/release-final-reviews/2026-09-29T04-13-01-release.md`
- latest hosted Agent Pay preview evidence report:
  `~/.zk-agent/reports/payment-hosted-preview/2026-10-02T10-48-12.949Z-zk.frp.meroar.fun.json`

## Current public baseline

- first proof path:
  `setup -> start -> wallet create --await-local -> next -> pay`
- explicit machine output path:
  `zk-agent --json ...` or `zk-agent --format json|text ...`
- `start` is the public first-touch command; `next` remains the canonical
  runtime contract
- `pay` is the public flagship send shortcut; `workflow pay` remains the
  scoped execution form
- `mcp` is the AI-native stdio entrypoint and is backed by
  `packages/agent-tools`
- package imports now expose a small AI-native library surface through
  `zk-agent-cli` and `zk-agent-cli/mcp`
- `suite` is the default post-flagship packaged surface
- Agent Pay public shell:
  `submit -> payment next -> approval -> workspace -> handoff -> feed`
- current public hosted-preview proof:
  `payment publish -> payment serve -> verify-preview`
- hosted approval remains the single-host fallback path, not the default
  onboarding story
- current public boundary:
  local-first workbench and operator-controlled hosted preview, not a
  multi-tenant control plane

## Current stable-line focus

- keep the shipped baseline stable:
  `setup -> start -> wallet create --await-local -> next -> pay`
- keep the shell machine contract explicit through:
  `--json` and `--format json|text`
- keep the MCP entrypoint thin and tool-backed:
  `npx zk-agent-cli mcp`
- treat `1.1.0` as the first packaged MCP baseline, not as the final
  ecosystem-integration endpoint
- keep Agent Pay attached to the same runtime through:
  `submit -> payment next -> approval -> workspace -> handoff -> feed`
- keep hosted-preview proof bounded as:
  `payment publish -> payment serve -> verify-preview`
- make machine-readable output explicit before adding new distribution surfaces
- keep `sed-lite` as the primary AA/session path
- keep `validate:release` as the minimum release gate while broader product
  work continues

## Active roadmap order

1. machine contract hardening
2. MCP and AI-native distribution
3. one validated DeFi baseline
4. policy and session guardrails on top of `sed-lite`
5. Agent Pay platform primitives
6. identity / attestation / TEE later, after the platform surface is real

## Main execution constraints

- do not build MCP or framework adapters on top of evolving human-readable CLI
  text
- prefer `packages/agent-tools` as the reusable tool contract
- do not broaden DeFi into many protocols before one swap path and one bridge
  path are validated
- do not move the default AA path to third-party vendor stacks in this cycle
- do not present Agent Pay as a hosted control plane before API, evidence, and
  tenant-boundary primitives exist

## Deferred beyond `1.1.0`

- broad multichain or protocol breadth without validated guardrails
- vendor-first AA migration beyond the current `sed-lite` default path
- hosted multi-tenant claims before platform primitives exist
- public identity or reputation surfaces as a near-term release goal
- Polygon-style `x402` parity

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

- `packages/zk-agent-cli/src/cli.ts`
- `packages/zk-agent-cli/src/lib/io.ts`
- `packages/zk-agent-cli/src/commands/setup.ts`
- `packages/zk-agent-cli/src/commands/payment.ts`
- `packages/zk-agent-cli/src/commands/suite.ts`
- `packages/zk-agent-cli/src/commands/next.ts`
- `packages/zk-agent-cli/src/commands/relay.ts`
- `packages/zk-agent-cli/src/lib/operator-suite.ts`
- `packages/agent-tools/src/create-toolset.ts`
- `packages/agent-tools/src/create-zksync-toolset.ts`
- `packages/agent-tools/src/run-tool.ts`
- `packages/zk-agent-cli/scripts/release-check.mjs`

Validation shortcuts:

- doc-only changes:
  `git diff --check`
- machine-contract or public-shell changes:
  `pnpm validate:release`
- hosted-approval behavior changes:
  `pnpm validate:rc`
