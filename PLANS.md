# zk-agent-cli Plan

## Objective

Move `zk-agent-cli` from a shipped `1.0.1` local-first CLI into a stronger
AI-native zkSync product without losing the current proof path:

- keep one obvious local-first zkSync-native pay path as the base claim
- keep Agent Pay on the same runtime instead of splitting into a separate
  product too early
- make machine-readable contracts explicit before expanding distribution
- expand into DeFi only behind policy and session guardrails
- grow hosted Agent Pay toward platform primitives without over-claiming a
  control plane

## Current stage

- release stage: `stable`
- current package line: `1.1.0`
- next product line: `1.2.x`
- default AA path: `sed-lite`
- immediate strategy: Phase 0 machine-contract hardening is in place; Phase 1
  AI-native distribution is now active through the first MCP stdio entrypoint
  and the first SDK/tool-export layer; safe DeFi stays next, platform
  primitives after that

## Current baseline

- first proof path:
  `setup -> start -> wallet create --await-local -> next -> pay`
- explicit shell machine contract:
  `zk-agent --json ...` or `zk-agent --format json|text ...`
- post-flagship packaged surface:
  `suite`
- AI-native entrypoint:
  `npx zk-agent-cli mcp`
- AI-native import surface:
  `import { ... } from 'zk-agent-cli'` and `import { ... } from 'zk-agent-cli/mcp'`
- Agent Pay public shell:
  `submit -> payment next -> approval -> workspace -> handoff -> feed`
- current public hosted-preview proof:
  `payment publish -> payment serve -> verify-preview`
- hosted approval remains the single-host fallback path, not the default
  onboarding story
- `validate:release` is the current stable-line minimum machine gate

## Product rules for the next cycle

- do not turn the next cycle into a bag of unrelated chain commands
- do not build AI integrations on top of unstable CLI text output
- do not broaden AA around third-party vendors before the native `sed-lite`
  path is stronger
- do not expand DeFi breadth before policy and session guardrails exist
- do not claim a hosted multi-tenant Agent Pay platform before the hosted API,
  audit, and tenant boundary primitives exist

## Execution order

### Phase 0: Machine contract hardening

Goal:

- make CLI, tool, and hosted-preview outputs stable for agents and automation

Scope:

- add an explicit global machine-readable output contract such as
  `--json` or `--format json`
- keep structured errors minimal, deterministic, and versionable
- normalize exit codes, error codes, and top-level payload shape
- keep hosted-preview validation output and release evidence machine-readable

Why first:

- MCP, SDK adapters, and framework integrations should consume stable payloads,
  not parse evolving terminal prose

Exit gate:

- core public commands expose explicit JSON mode
- top-level error contract is documented and covered by tests
- `validate:release` still passes on packaged install

### Phase 1: AI-native distribution

Goal:

- let external AI runtimes use `zk-agent-cli` as tools, not only as a shell

Scope:

- add an `mcp` entrypoint for a standard MCP server
- build the MCP surface on top of `packages/agent-tools`, not by scraping CLI
  stdout
- keep one official fast path:
  `npx zk-agent-cli mcp`
- expose a small stable SDK/tool-export layer after the MCP contract is clear

Why this order:

- the repo already has reusable tool primitives; MCP should wrap those first
- framework adapters should be thin surfaces above one shared tool contract

Exit gate:

- one documented MCP startup path works locally
- tool listing and tool execution reuse the existing structured tool contract
- README/onboarding docs explain MCP without drifting from the CLI baseline

Current status:

- `1.1.0` closes the MCP baseline for this phase
- the packaged claim now includes:
  `zk-agent mcp`, `zk-agent-cli`, and `zk-agent-cli/mcp`
- the remaining Phase 1 work is productization, not first-availability

Remaining productization after `1.1.0`:

- tighten and maintain the explicit MCP tool schemas as the catalog evolves
  - current progress: the full standard MCP tool catalog now uses explicit
    input schemas end-to-end; example-driven inference remains only as a
    forward-compatibility fallback outside the current standard catalog
- add thin framework adapters only on top of the current stable export layer
- add more explicit MCP client onboarding for real host runtimes

### Phase 2: Safe DeFi baseline

Goal:

- move from transfer-only proof to one credible DeFi execution baseline

Scope:

- add one validated swap route
- add one validated bridge/interoperability route
- keep token resolution, paymaster path, preview, and execution follow-up
  explicit
- keep command forms flag-based and deterministic for AI/tooling use

Deliberate limit:

- do not start with broad DEX or bridge coverage
- do not add many protocols before one route is repeatable and testable

Exit gate:

- one swap path and one bridge path are documented, tested, and smoke-covered
- workflow preview -> policy check -> execute remains legible

### Phase 3: Policy and session hardening

Goal:

- turn local-first execution into a safer agent runtime, not just a wallet
  wrapper

Scope:

- add a local `policy.json` or equivalent policy surface
- support per-tx spend caps, rolling/day limits, contract allowlists, transfer
  allowlists, and expiry controls
- map those policy concepts onto the native `sed-lite` session path
- strengthen wallet create/reapprove around constrained session presets

Explicit decision:

- keep `sed-lite` as the primary AA/session path
- do not pivot the mainline to ZeroDev, Biconomy, or other vendor AA flows in
  this cycle

Exit gate:

- policy checks block unsafe writes locally before signing
- constrained session flows are documented and reproducible
- DeFi write paths consume the same guardrail model

### Phase 4: Agent Pay platform primitives

Goal:

- grow Agent Pay from a local-first workbench into the first real hosted
  platform primitives

Scope:

- hosted request/operator APIs
- event feed and webhook-friendly exports
- approval broker and hosted approval coordination surfaces
- audit/evidence export
- workspace or tenant boundary primitives

Why this phase exists:

- identity, attestation, and TEE deployment become more credible after the
  platform surface is real

Exit gate:

- hosted Agent Pay is more than one preview URL
- runtime docs can explain operator API, evidence, and tenancy boundaries
  without hand-waving

### Phase 5: Identity, attestation, and TEE

Goal:

- extend the product from local or hosted operator tooling into institution-
  grade agent identity and runtime hosting

Scope:

- agent registration and attestation surfaces
- report binding or security evidence attachment
- TEE-oriented deployment flows

Constraint:

- keep this as a later platform phase, not the next implementation sprint

## Current non-goals

- Polygon-specific browser-login or `x402` parity
- Polymarket parity
- broad multichain surface area for its own sake
- vendor-first AA migration away from `sed-lite`
- hosted multi-tenant claims before platform primitives are implemented

## Working files for the next cycle

- `PLANS.md`
- `PROJECT_STATE.md`
- `README.md`
- `packages/zk-agent-cli/README.md`
- `skills/QUICKSTART.md`
- `docs/10-operator-json-contract.md`
- `docs/18-agent-pay-architecture.md`
- `packages/zk-agent-cli/src/cli.ts`
- `packages/zk-agent-cli/src/lib/io.ts`
- `packages/zk-agent-cli/src/commands/payment.ts`
- `packages/zk-agent-cli/src/commands/suite.ts`
- `packages/agent-tools/src/create-toolset.ts`
- `packages/agent-tools/src/create-zksync-toolset.ts`
- `packages/agent-tools/src/run-tool.ts`

## Default restart checks

- doc-only changes:
  `git diff --check`
- machine-contract, public-shell, or packaged-surface changes:
  `pnpm validate:release`
- hosted-approval behavior changes:
  `pnpm validate:rc`
