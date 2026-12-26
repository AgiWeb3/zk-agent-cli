# Agent Pay Demo Narrative

This document defines the shortest current product demo for Agent Pay in
`zk-agent-cli`.

Use this document when you need the product story, demo route, or public
boundary for Agent Pay.

Do not use this document as the architecture source of truth. For package
boundaries, service layering, and long-term platform design, use
[18-agent-pay-architecture.md](./18-agent-pay-architecture.md).

This is the current public Agent Pay story on the stable line and the current
`1.1.0` packaged release scope.

It is not a claim that Agent Pay is already a hosted control plane. This demo
is not the future B2B acceptance flow: buyer/supplier authority, business-document
deduplication, independent merchant settlement and delivery reconciliation remain
requirements in the [B2B plan](./32-b2b-agent-payment-product-plan.md).
The [version roadmap](./24-next-release-roadmap.md) owns sequencing.

## One-line product story

Today, Agent Pay in `zk-agent-cli` is a local-first payment-request workbench
attached to the same zkSync wallet runtime:

- capture one payment request
- inspect that request's wallet approval readiness
- open one cross-request operator workspace
- export one stable handoff bundle and one stable feed view

The public shell for that story is:

`submit -> payment next -> approval -> workspace -> handoff -> feed`

## Use this demo when

Use this demo when:

- you already proved the first direct send path or already know execution
  alone is not the whole question
- execution is no longer the whole story
- you need a durable payment request before or after the write path
- you need one current operator workbench plus export surfaces around the same
  wallet runtime

Use `zk-agent pay` instead when the question is only "send value now".

## Fastest demo path

```bash
zk-agent submit --wallet main --to <address> --amount <amount>
zk-agent payment next --request-id <id>
zk-agent approval --request-id <id>
zk-agent workspace
zk-agent handoff --request-id <id>
zk-agent feed
```

## What each step proves

1. `submit` proves compact local-first request ingress.
2. `payment next` proves the request now has one bounded follow-up contract.
3. `approval` proves the request can inspect the linked wallet
   approval state instead of guessing.
4. `workspace` proves there is one current cross-request workbench above the
   narrower dashboard, queue, report, and feed slices.
5. `handoff` proves one request can be exported as a stable integration-ready
   bundle.
6. `feed` proves the current request set can be exported as a stable
   cross-request batch view.

## Current product claim

The current Agent Pay product claim is:

- local-first request capture
- wallet-aware follow-up and approval inspection
- one cross-request workbench on the same runtime
- stable handoff and feed exports for external agents, dashboards, or
  backends

## Current hosted-preview proof

The current public hosted-preview proof above that same request/export layer
is:

```bash
zk-agent payment publish --public-base-url <https-url>
zk-agent payment serve --public-origin <https-url>
zk-agent payment verify-preview --url <https-url>
```

Interpret it this way:

- `payment publish` is the static half of the proof
- `payment serve` is the hosted half of the proof
- `payment verify-preview` is the validation follow-up against that hosted URL
- this proves one operator-controlled hosted-preview boundary, not a
  multi-tenant control plane

## Current boundary

Agent Pay is not yet:

- a hosted control plane
- a multi-tenant SaaS product
- a shared remote queue
- a remote-first settlement platform

Today, the storage and workbench baseline is still local-first under:

```text
~/.zk-agent/requests/
```

The public shortcut to the workbench is `zk-agent workspace`.

The public shortcut to the single-request export is
`zk-agent handoff --request-id <id>`.

The public shortcut to the cross-request export is `zk-agent feed`.

The scoped forms remain `zk-agent payment submit`,
`zk-agent payment workspace`, `zk-agent payment handoff`, and
`zk-agent payment feed`.
