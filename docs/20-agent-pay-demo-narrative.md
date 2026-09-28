# Agent Pay Demo Narrative

This document defines the shortest current product demo for Agent Pay in
`zk-agent-cli`.

It is the current public Agent Pay story for `1.0.0` readiness.

It is not a claim that Agent Pay is already a hosted control plane.

## One-line product story

Today, Agent Pay in `zk-agent-cli` is a local-first payment-request workbench
attached to the same zkSync wallet runtime:

- capture one payment request
- inspect that request's wallet approval readiness
- open one cross-request operator workspace
- export one stable handoff bundle and one stable feed view

The public shell for that story is:

`submit -> next -> approval -> workspace -> handoff -> feed`

## Use this demo when

Use this demo when:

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
