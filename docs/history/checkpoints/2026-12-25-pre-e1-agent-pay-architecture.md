> Historical snapshot of `docs/18-agent-pay-architecture.md`, archived on 2026-12-25.
> Not an active plan, implementation claim, or authorization. Earlier proposals
> and status wording are preserved as history; ADR-0002 option B is Accepted.
> Use the [current version plan](../../24-next-release-roadmap.md),
> [current execution plan](../../../PLANS.md), and
> [latest state](../../../PROJECT_STATE.md). Relative Markdown links were relocated.

# Agent Pay Architecture Baseline

This document is the architectural source of truth for the Agent Pay layer in
`zk-agent-cli`.

It exists to prevent drift while the project evolves from a local-first CLI
payment primitive into a broader Agent Pay platform.

Use this document when deciding package boundaries, service layering, or what
must stay inside the Agent Pay domain.

Do not use this document as the first-run product story. For the public
front-door path, use:

- [README.md](../../../README.md)
- [packages/zk-agent-cli/README.md](../../../packages/zk-agent-cli/README.md)
- [skills/QUICKSTART.md](../../../skills/QUICKSTART.md)
- [20-agent-pay-demo-narrative.md](../../20-agent-pay-demo-narrative.md)

Use this document when deciding:

- what belongs in `agent-pay` versus `agent-core`
- where payment orchestration logic should live
- how payment records should relate to wallets, workflow, relay, and providers
- which future refactors are required before the platform layer is considered
  stable

Current public product shell, before the architecture details:

- first proof stays `setup -> start -> wallet create --await-local -> next -> pay`
- Agent Pay stays `submit -> payment next -> approval -> workspace -> handoff -> feed`
- current public hosted-preview proof stays
  `payment publish -> payment serve -> verify-preview`
- this document exists to keep the implementation behind that shell coherent

## Product direction update — 2026-12-25

The owner confirmed **B2B Agent Payment as the mainline**, with Polygon-class
basic agent capability as the foundation. The [B2B product plan](../../32-b2b-agent-payment-product-plan.md)
and [version roadmap](../../24-next-release-roadmap.md) now define target scope and
sequencing; this document continues to describe domain/package boundaries and
implementation history, not the active order of every older platform proposal.
[ADR-0002](../../adr/0002-zksync-os-capability-boundary.md) option B is accepted.

B2B requires trusted buyer/supplier information, business-document deduplication,
bound authorization, protected execution, independent payment evidence,
fulfillment and reconciliation. Current payer/payee/metadata/history alone do not
satisfy that contract. x402 is an optional channel, not the entire domain model.
No B2B schema/API, enterprise identity, tenant isolation or hosted platform is
implemented merely by updating these plans. Preserve current schemas and
records until a concrete compatibility design and tests justify changes.

## Status

Current implementation status:

- a dedicated `packages/agent-pay` package now exists
- local-first payment request records exist through `zk-agent payment`
- a first payment application-service layer now exists inside `agent-pay`
- linked-wallet resolution inside `agent-pay` now prefers stable `walletId`
  and only falls back to mutable `walletName` for older records
- a first compact payment ingress write surface now exists through
  `zk-agent payment submit`
- a first dedicated payment intent read surface now exists through
  `zk-agent payment intent`
- a first dedicated aggregate payment inspection read surface now exists
  through `zk-agent payment inspect`
- a first compact payment follow-up route surface now exists through
  `zk-agent payment next`
- a first execution-plan contract now exists inside `agent-pay`, so the CLI
  consumes execution planning instead of inventing it ad hoc
- a first append-only payment history baseline now exists on payment records,
  with legacy local records migrated forward on read
- a first dedicated payment-history read surface now exists through
  `zk-agent payment history`
- a first dedicated cross-request payment reporting surface now exists through
  `zk-agent payment report`
- that local report now also emits wallet-level aggregates suitable for a
  later dashboard or platform reporting layer
- a first product-style cross-request Agent Pay workspace now exists through
  `zk-agent payment workspace`, with `zk-agent workspace` as the public
  shortcut, packaging the current report, dashboard, actionable queue, and
  feed into one higher-level public surface
- a first cross-request Agent Pay dashboard summary now exists through
  `zk-agent payment dashboard`, exposing the dashboard slice inside that
  larger workspace surface
- a first integration-ready cross-request Agent Pay feed now exists through
  `zk-agent payment feed`, with `zk-agent feed` as the public shortcut, so a
  later external dashboard, agent, or backend can ingest one stable batch
  contract instead of rebuilding it from `report`, `queue`, and repeated
  per-request `handoff` reads
- the current `workspace`, `handoff`, and `feed` surfaces now also expose one
  shared integration-layer preview so the operator-controlled hosted direction
  is explicit without claiming a hosted control plane yet
- a first static publish surface now exists through `zk-agent payment publish`
  so the current `workspace` / `feed` / `handoff` bundle can be materialized
  as one hostable export directory with stable JSON contracts plus a simple
  static entrypoint
- a first hosted preview surface now exists through `zk-agent payment serve`
  so that same export bundle can be served from one operator-controlled
  endpoint without inventing a control plane first
- a first dedicated payment-approval inspection surface now exists through
  `zk-agent payment approval`
- a first dedicated local approval-orchestration write surface now exists
  through `zk-agent payment sync-approval`
- a first dedicated payment request-descriptor read surface now exists through
  `zk-agent payment describe`
- a first stable request parties model now exists through
  `zk-agent payment parties`, separating local payer linkage snapshots from
  the share-safe payer projection
- a first integration-ready payment handoff bundle now exists through
  `zk-agent payment handoff`, with `zk-agent handoff --request-id <id>` as the
  public shortcut, so a later external dashboard, agent, or backend can
  ingest one stable handoff object instead of rebuilding it from several
  local reads
- a first share-safe payee-facing request view now exists through
  `zk-agent payment share`
- a first dedicated payment execution read surface now exists through
  `zk-agent payment execution`
- a first dedicated payment quote read surface now exists through
  `zk-agent payment quote`
- a first dedicated payment quote-refresh write surface now exists through
  `zk-agent payment refresh-quote`
- a first dedicated payment settlement read surface now exists through
  `zk-agent payment settlement`
- a first dedicated payment reconciliation write surface now exists through
  `zk-agent payment reconcile`
- the current read surfaces now also distinguish
  `ready-to-execute -> broadcasted -> confirmed` without breaking the original
  local settlement-status compatibility layer
- the local request layer now also carries first explicit blocked/failed
  operator states through `approval_pending`, `failed`, and `expired`
- the local request history now also distinguishes approval-required from
  approval-satisfied through dedicated append-only events
- the current implementation is still an early primitive, not the final
  architecture described below

Target architecture status:

- this document defines the intended steady-state design for Agent Pay
- when code and this document disagree, treat the document as the product and
  architecture target unless another newer design doc explicitly replaces it

## Design Goal

Agent Pay must become a first-class payment orchestration domain, not a thin
wrapper around existing CLI commands.

That means:

- the CLI is only one entry surface
- wallet/session and workflow infrastructure remain reusable lower layers
- zkSync-specific execution details stay behind provider and adapter boundaries
- payment semantics, lifecycle, and settlement logic live in one coherent
  payment domain

## Public Product Contract

The public product split must stay explicit:

- `pay` remains the public direct execution surface for "send value now"
- `workflow pay` remains the scoped workflow execution form behind that public
  surface
- `payment` is the request, follow-up, export, and repair layer around that
  execution surface
- `submit` / `workspace` / `handoff` / `feed` are the current public Agent
  Pay shortcuts, while `payment submit` / `payment workspace` /
  `payment handoff` / `payment feed` remain the scoped subcommands
- the eventual write path still resolves back to execution adapters such as
  `workflow pay` or `send-token`

Current hosted-direction rule:

- today, stable `workspace`, `feed`, and `handoff` exports may be consumed by
  an external dashboard, agent, or backend on the same runtime or one
  operator-controlled host, `payment publish` may snapshot those same
  contracts into one static export bundle, and `payment serve` may host that
  bundle from one operator-controlled endpoint, while
  `payment verify-preview` validates that hosted URL against the same public
  export contract
- the repeated hosted-preview proof command for that current direction is
  `zk-agent payment verify-preview --url <https-url>`, which validates
  `/health`, `/`, `manifest.json`, `workspace.json`, `feed.json`, and one
  published handoff from the advertised public URL
- the current saved public proof is the repeated run against
  `https://zk.frp.meroar.fun`, recorded at
  `~/.zk-agent/reports/payment-hosted-preview/2026-10-02T10-48-12.949Z-zk.frp.meroar.fun.json`
- next, preserve that public hosted-preview proof while growing toward
  clearer hosted platform semantics and multi-tenant persistence
- do not describe that as a hosted multi-tenant control plane until
  multi-tenant persistence, service boundaries, and control-plane semantics
  actually exist

Do not let `payment` drift into a second competing direct-send surface. The
product rule is execution path first, request layer around it.

## Package Boundary

The long-term package responsibilities are:

- `packages/agent-core`
  generic storage primitives, wallet/session records, chain and token
  registries, workflow checkpoints, provider contracts, and shared runtime
  utilities
- `packages/agent-pay`
  payment domain models, payment application services, payment repositories,
  quote and settlement contracts, execution planning, and Agent Pay history
- `packages/provider-zksync-wallet`
  zkSync-native execution capability, smart-account integration, paymaster
  behavior, and chain-specific write semantics
- `packages/provider-zksync-defi`
  swap, bridge, deposit, withdraw, and other DeFi route execution capabilities
- `packages/zk-agent-cli`
  human and machine-facing command surfaces only

Rule:

- `agent-pay` may depend on `agent-core` and provider interfaces
- `agent-core` must not depend on `agent-pay`
- `agent-pay` must not depend on CLI command modules

## Layering

Agent Pay should follow this direction:

```text
CLI / tools / future API
  -> Agent Pay application services
  -> Agent Pay ports
  -> zkSync or local adapters
  -> agent-core storage and provider contracts
```

The important consequence is that command handlers should call Agent Pay
services, not directly assemble payment behavior out of storage helpers and
command-specific assumptions.

## Internal Structure Of `agent-pay`

The target internal structure is:

```text
packages/agent-pay/src/
  domain/
  application/
  ports/
  adapters/
```

Recommended responsibilities:

- `domain/`
  payment intent, request descriptor, quote, execution record, settlement
  record, history event, and payment-domain errors
- `application/`
  use-case services such as create intent, refresh quote, prepare execution,
  execute payment, reconcile settlement, cancel payment, and list history
- `ports/`
  repository and capability interfaces such as payment repository, quote
  engine, wallet capability, execution adapter, and settlement tracker
- `adapters/`
  local encrypted persistence, zkSync execution adapters, settlement polling,
  and other environment-specific integrations

## Core Domain Objects

The target domain is not one large `PaymentRequestRecord`.

It should separate at least these concepts:

- `PaymentIntent`
  the business truth: payer, payee, asset, amount, constraints, purpose, and
  commercial status
- `PaymentQuote`
  a time-scoped execution proposal for a specific route or execution method
- `PaymentExecution`
  one concrete attempt to execute the payment
- `PaymentSettlement`
  the final or latest known onchain settlement result
- `PaymentHistoryEvent`
  append-only lifecycle events for audit and debugging

One intent may have:

- multiple quotes
- multiple execution attempts
- one current settlement view
- many history events

## Identity And Reference Rules

The payment domain must not use mutable wallet names as its primary reference.

Target rule:

- wallets need a stable `walletId`
- payment records should store `payerWalletId`
- payment records may also store wallet name and address snapshots for
  readability and audit trails

Preferred shape:

```ts
payer: {
  walletId: 'wal_...',
  walletNameSnapshot: 'main',
  walletAddressSnapshot: '0x...'
}
```

Why this matters:

- wallet rename should not require rewriting payment history
- historical payment records should preserve the original display context
- platform reporting and audit should not depend on mutable operator labels

Until `walletId` exists, any wallet-name-based linkage is a transitional
compatibility layer, not a desired end state.

## Execution Planning Rules

Payment intent and execution plan must stay separate.

Do:

- model the business intent independently from how it will be executed
- let an execution planner decide whether native payment uses workflow pay,
  ERC-20 transfer uses send-token, or a later platform path uses another
  adapter
- keep paymaster choice, relay needs, approval readiness, and route
  constraints in the execution-planning layer

Do not:

- treat `workflow-pay` or `send-token` as the payment domain itself
- bake CLI command strings into core domain records
- make the domain model depend on one current command surface

## State Model

The current `draft | ready | paid | cancelled` model is acceptable only for
the first local primitive.

The target lifecycle should evolve toward explicit operational states such as:

- `draft`
- `quoted`
- `approval_pending`
- `executable`
- `broadcasting`
- `broadcasted`
- `confirmed`
- `failed`
- `cancelled`
- `expired`

Minimum requirement before Agent Pay is considered platform-ready:

- separate “ready to execute” from “broadcasted”
- separate “broadcasted” from “confirmed”
- represent failure explicitly rather than overloading a generic unpaid state

## History And Audit

Agent Pay must keep append-only lifecycle history rather than only storing the
latest snapshot.

At minimum, history should be able to record:

- intent created
- quote prepared or refreshed
- approval required or approval satisfied
- execution planned
- transaction broadcasted
- transaction confirmed
- reconciliation corrected
- payment cancelled
- payment failed

This is required for:

- operator debugging
- agent harness consumption
- later platform reconciliation and reporting

## Wallet, Session, And Relay Integration

Agent Pay should consume wallet/session capability through ports, not by
reaching into low-level session payload internals.

Examples of the right dependency shape:

- wallet readiness checks
- execution authority availability
- approval requirement detection
- relay-assisted approval recovery

Examples of the wrong dependency shape:

- payment services directly reading connector payload formats
- payment services directly depending on CLI approval request objects
- payment services embedding local-only or relay-only assumptions into the
  domain model

## Provider Integration

Provider packages should stay execution-oriented.

That means:

- provider packages expose chain capability and transaction behavior
- `agent-pay` decides when and why to use those capabilities
- `agent-pay` owns payment orchestration and settlement meaning

In other words:

- providers execute
- Agent Pay plans, coordinates, and interprets

## CLI Contract

The CLI remains a surface, not the payment engine.

Target command behavior:

- commands parse input and validate surface-level arguments
- commands call Agent Pay application services
- commands render human and JSON output from service results

The CLI should not be the place where:

- payment domain state transitions are invented
- settlement semantics are encoded
- wallet rename propagation rules are defined
- execution planning logic is duplicated

## Anti-Drift Rules

When implementing new Agent Pay features, do not:

- move payment domain logic back into `agent-core`
- make `agent-core` depend on `agent-pay`
- let `agent-pay` depend on CLI command files
- use mutable `walletName` as the long-term payment foreign key
- collapse payment intent, execution attempt, and settlement into one record
- encode command strings or CLI-only assumptions as domain truth

When implementing new Agent Pay features, do:

- add or update explicit domain types in `agent-pay`
- introduce application services before adding more command-side branching
- define ports first when the integration crosses package boundaries
- store immutable snapshots when historical readability matters
- append history events when payment lifecycle meaning changes

## Recommended Implementation Order

The recommended sequence from the current codebase is:

1. add a stable wallet identifier to wallet records and migrate payment linkage
   away from `walletName`
2. split the current payment primitive into intent, execution, and settlement
   records
3. introduce an `AgentPayService`-style application layer and move command-side
   orchestration into it
4. move zkSync-specific execution selection behind Agent Pay ports and adapters
5. add quote refresh and settlement reconciliation
6. add history and reporting surfaces suitable for a future platform or API

## Replacement Rule

This document may be replaced only by a newer, explicit Agent Pay architecture
document that:

- states why this baseline is no longer sufficient
- preserves or deliberately revises the package boundary decisions
- updates `PLANS.md`, `PROJECT_STATE.md`, and `docs/README.md` in the same
  change
