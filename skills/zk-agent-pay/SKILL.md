---
name: zk-agent-pay
description: Operate the local-first zk-agent-cli Agent Pay request layer, including submit, approval readiness, workspace, handoff, feed, hosted previews and local lifecycle follow-up. Use when business request state or exports matter beyond a direct send. Not the OS Keystore executor, independent merchant settlement verification, or a managed multi-tenant payment service.
---

# zk-agent-cli Agent Pay Skill

This `payment` request layer is not the new OS execution/Keystore path; use
[the OS payment skill](../zk-os-payment/SKILL.md) for that. Local status updates,
`reconcile --status`, hosted previews and exported reports do not independently
prove a merchant was paid. Do not mark an uncertain execution as settled to
bypass recovery. Enterprise authorization, invoice-level deduplication across
request IDs, merchant verification and fulfillment remain incomplete.

## Scope

Use this skill when the task is specifically about:

- local-first payment request capture
- Agent Pay queue, dashboard, feed, or report inspection
- approval repair around a stored payment request
- stable per-request reads such as `intent`, `handoff`, `parties`, `share`,
  `execution`, `quote`, `settlement`, `history`, or `next`
- local settlement correction or quote refresh on a stored payment request

If the task is broader than Agent Pay routing, use [../SKILL.md](../SKILL.md).

Role boundary:

- the core [../SKILL.md](../SKILL.md) owns the default product path
- `suite` is the packaged post-flagship catalog that now routes into this
  payment surface through the `request` slice
- this skill takes over only when the operator question is clearly about the
  request layer around the write path, not about general wallet readiness or
  direct workflow execution

## Current boundary

- Agent Pay is local-first today
- it provides stable request capture, routing, read models, and approval
  repair above the wallet/workflow layers
- the current hosted-preview proof is
  `payment publish -> payment serve -> verify-preview`
- it does not yet provide a hosted multi-tenant control plane or remote
  persistence above the local request store

Do not assume service-grade settlement tracking, hosted request storage, or a
managed payment backend already exists.

## When to choose `payment`

Use `payment` instead of direct workflow execution when the write path is not
the whole question:

```bash
zk-agent submit --wallet main --to <address> --amount <amount>
zk-agent workspace
zk-agent payment dashboard
zk-agent feed
zk-agent payment report
zk-agent approval --request-id <id>
```

Interpretation:

- `submit`
  compact ingress write surface for one local-first payment request
- `workspace`
  product-style cross-request workspace that packages dashboard, queue,
  report, and feed into one public surface
- `dashboard`
  operator-facing runtime summary above wallets, queue, and recent activity
- `feed`
  integration-ready cross-request batch feed for external dashboards, agents,
  or backend ingestion
- `report`
  local cross-request status and next-action distribution
- `approval`
  linked-wallet approval readiness for one stored request

The public shortcuts on this product shell are `zk-agent submit`,
`zk-agent approval --request-id <id>`, `zk-agent workspace`,
`zk-agent handoff --request-id <id>`, and `zk-agent feed`.
The scoped equivalents remain `zk-agent payment submit`,
`zk-agent payment workspace`, `zk-agent payment handoff`,
`zk-agent payment feed`, and `zk-agent payment approval`. If the task is only
“send native value now,” stay on `pay` instead.

## Preferred Agent Pay order

Use Agent Pay in this order when the request layer is the real question:

```bash
zk-agent submit --wallet main --to <address> --amount <amount>
zk-agent payment next --request-id <id>
zk-agent approval --request-id <id>
zk-agent workspace
zk-agent handoff --request-id <id>
zk-agent feed
```

Interpretation:

- `next`
  shortest follow-up route for one stored request
- `approval`
  linked-wallet approval readiness for one stored request
- `workspace`
  public cross-request proof surface above the lower-level dashboard, queue,
  report, and feed slices
- `dashboard`
  higher-level dashboard summary
- `handoff`
  public integration-ready single-request bundle
- `feed`
  public higher-level integration-ready batch export

Use `payment queue` when the task is specifically about actionable stored
requests, and `payment history` when the task is specifically about audit
events.

## Approval repair

Use these when the payment request is blocked on linked-wallet approval:

```bash
zk-agent approval --request-id <id>
zk-agent payment sync-approval --request-id <id>
zk-agent payment next --request-id <id>
```

If the linked wallet itself still needs repair, hand back to `wallet` or the
core skill instead of expanding Agent Pay into wallet recovery logic.

## Stable per-request reads

Use the narrowest read that answers the question:

```bash
zk-agent payment intent --request-id <id>
zk-agent payment handoff --request-id <id>
zk-agent payment parties --request-id <id>
zk-agent payment share --request-id <id>
zk-agent payment execution --request-id <id>
zk-agent payment quote --request-id <id>
zk-agent payment settlement --request-id <id>
zk-agent payment history --request-id <id>
```

Quick routing:

- `intent`
  business intent only
- `handoff`
  single-request integration-ready bundle
- `parties`
  local payer linkage plus share-safe payer projection
- `share`
  payee-facing safe request view
- `execution`
  current execution path and state
- `quote`
  local execution quote snapshot
- `settlement`
  local settlement-state view
- `history`
  append-only lifecycle events

## Local write-side maintenance

Use the write-side maintenance commands only when the request record itself
must change:

```bash
zk-agent payment refresh-quote --request-id <id>
zk-agent payment reconcile --request-id <id> --status <status>
zk-agent payment set-status --request-id <id> --status <status>
zk-agent payment remove --request-id <id>
```

Prefer `reconcile` for explicit settlement correction and `sync-approval` for
approval-state repair. Do not use `set-status` as a substitute for wallet
recovery when the real blocker is missing approval or signer readiness.

## Hosted-preview proof

Use this only when you need to materialize or host the local-first request
layer without implying a hosted control plane:

```bash
zk-agent payment publish --public-base-url <https-url>
zk-agent payment serve --public-origin <https-url>
zk-agent payment verify-preview --url <https-url>
```

`payment publish` materializes the current `workspace` / `feed` / `handoff`
bundle as a hostable static export. `payment serve` hosts that same bundle
from one operator-controlled endpoint. `payment verify-preview` validates
that one hosted URL still exposes the same `health` / `index` / `manifest` /
`workspace` / `feed` / `handoff` contract.

## Related guides

- full operator path: [../SKILL.md](../SKILL.md)
- flagship AA path: [../zk-aa/SKILL.md](../zk-aa/SKILL.md)
- hosted relay / remote approval: [../zk-relay/SKILL.md](../zk-relay/SKILL.md)
- Agent Pay architecture: [../../docs/18-agent-pay-architecture.md](../../docs/18-agent-pay-architecture.md)
