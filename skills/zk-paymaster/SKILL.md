---
name: zk-paymaster
description: Paymaster-specific decision guide for zk-agent-cli on zkSync. Covers validated `none|sponsored|approval-based` mode selection, tracked paymaster defaults from `zk-agent defaults`, approval-based fee-token recovery through the discovery surface, the public paymaster-backed `pay` path with scoped `workflow pay`, and the bounded `smoke:paymaster-success` validation smoke. Use this skill only when the task is specifically about paymaster-backed execution, fee-token compatibility, or paymaster fallback interpretation rather than default product routing, broad discovery, or generic DeFi breadth.
---

# zk-agent-cli Paymaster Skill

These are legacy Era capabilities, not OS candidate defaults or proof that its
bridges, paymasters or USDC/USDT are accepted. For OS native payments use
[the OS payment skill](../zk-os-payment/SKILL.md). Never retry an uncertain
payment by changing an ID, paymaster, fee, route or storage root. Diagnose or
preview alternatives only after establishing that no submission was attempted;
otherwise preserve the original evidence and use read-only recovery.

`zksync-sepolia` examples below refer to legacy chain300 and its historical
assets/deployments, not fresh-workspace default `zksync-era-testnet`312.
Chain312 execution/AA/paymaster/DeFi is not accepted by those examples; the
standard DeFi provider explicitly stops with `ERA_TESTNET_DEFI_NOT_VALIDATED`.
Do not switch to300, reuse its contract addresses on312, or fund a route merely
to make an old example run. Inspect the selected original chain and report an
unsupported capability when the required current registry/evidence is absent.

## Scope

Use this skill when the task is specifically about:

- choosing between `none`, `sponsored`, and `approval-based`
- inspecting tracked paymaster defaults
- recovering approval-based fee-token candidates
- validating the flagship paymaster-backed path

If the task is broader than paymaster readiness, use [../SKILL.md](../SKILL.md).

Role boundary:

- the core [../SKILL.md](../SKILL.md) owns the default product route
- this skill takes over only when paymaster mode selection, paymaster-backed
  retry logic, or fee-token compatibility is the actual blocker
- use `zk-agent suite` first when the operator still wants the packaged
  post-flagship surface instead of a dedicated paymaster diagnostic path
- if the task is mainly about token lookup rather than paymaster execution,
  hand off to [../zk-discovery/SKILL.md](../zk-discovery/SKILL.md)

## Current modes

- `approval-based`: current default flagship mode on zkSync Sepolia
- `sponsored`: validated alternative
- `none`: diagnostic fallback to isolate base transaction success from
  paymaster-specific failure

Do not assume every ERC-20 is valid for approval-based fee payment.

## Preferred paymaster path

Enter this skill only after paymaster readiness is already the active concern:

```bash
zk-agent defaults
zk-agent next --paymaster-mode approval-based
zk-agent pay --wallet main --to <address> --amount <amount> --paymaster-mode approval-based
```

Sponsored variant:

```bash
zk-agent pay --wallet main --to <address> --amount <amount> --paymaster-mode sponsored
```

Diagnostic no-paymaster retry:

```bash
zk-agent pay --wallet main --to <address> --amount <amount> --paymaster-mode none
```

If `--paymaster-mode none` succeeds, the blocker is on the paymaster or fee-token side.
Use `pay` for the public product proof. Drop to `workflow pay` once you are
already inside workflow checkpoint control or need the exact scoped execution
shape for debugging.

For protected native/token requests on the unreleased `2.0.0` development line,
inspect the original request's execution evidence before any retry or mode change.
An unknown/submitting/submitted request cannot be retried under a new ID or with
another fee mode. A bound action's approval/fees are immutable; readiness alone is
not evidence of no earlier submission.

## Fee-token recovery

```bash
zk-agent tokens --chain zksync-sepolia --role paymaster-fee-token
zk-agent resolve-token --chain zksync-sepolia --symbol USDC --role paymaster-fee-token
```

Use these when the approval-based path needs a concrete candidate token before
retrying.

## Paymaster smoke

```bash
pnpm smoke:paymaster-success -- --wallet <name>
pnpm smoke:paymaster-success -- --wallet <name> --paymaster-mode sponsored
pnpm smoke:paymaster-success -- --wallet <name> --execute
```

## Related guides

- full operator path: [../SKILL.md](../SKILL.md)
- discovery/defaults: [../zk-discovery/SKILL.md](../zk-discovery/SKILL.md)
- flagship AA path: [../zk-aa/SKILL.md](../zk-aa/SKILL.md)


### Read-only receipt follow-up (unreleased 2.0.0 development target)

Use `zk-agent workflow reconcile --request-id <original-id>` or MCP/SDK
`workflowReconcileTool` with only `{ requestId }` for an explicit RPC receipt snapshot
when the original journal has a hash. This is a network read; obtain operator
permission before querying a real endpoint. No wallet/checkpoint is required.
No hash/network override, lock deletion, retry or execution-state update is allowed.
`no-hash` / `not-found` / `included-reverted` / `inconsistent` never authorize another
payment; `included-success` is neither finality nor verified token settlement.
`resubmissionAllowed` stays false. Do not repair missing evidence by creating a new ID.
