---
name: zk-funding
description: Choose route-aware Era funding guidance and workflow fund follow-up for zk-agent-cli when gas or a top-up is the active blocker. Covers deposit versus bridge expectations, stored-workflow funding and bounded funding smoke validation. Not default OS funding support, generic approval repair or paymaster compatibility.
---

# zk-agent-cli Funding Skill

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

- whether a workflow really needs a separate funding step
- reading route-aware funding guidance
- executing `workflow fund`
- continuing a workflow blocked on funding

If the task is broader than funding readiness, use [../SKILL.md](../SKILL.md).

Role boundary:

- the core [../SKILL.md](../SKILL.md) decides whether funding is actually the
  current blocker
- this skill takes over only after `next`, `doctor`, `wallet status`, or a
  stored workflow says funding is required
- if the task is mainly about approval-based fee-token coverage rather than gas
  funding, hand off to [../zk-paymaster/SKILL.md](../zk-paymaster/SKILL.md)

## Preferred funding path

Enter this skill only when funding is already confirmed as the active blocker:

```bash
zk-agent next
zk-agent workflow fund --wallet main
zk-agent workflow fund --wallet main --amount <amount> --execute
```

Interpretation:

- `next` confirms funding is actually the current blocker
- `workflow fund` returns route-aware guidance
- `workflow fund --execute` runs the suggested route

Do not guess deposit vs bridge from memory. Read the guidance first.

## Current route expectation

- on `zksync-sepolia`, the strongest validated funding route prefers deposit
  from `ethereum-sepolia`
- on `zksync-era`, treat portal guidance cautiously unless the repo has
  explicitly validated an executable route

## Tokenized funding

```bash
zk-agent workflow fund --wallet main --amount 10 --symbol USDC
zk-agent fund --wallet main --amount 10 --symbol USDC
```

Recover token metadata first when needed:

```bash
zk-agent resolve-token --chain zksync-sepolia --symbol USDC
```

## Funding follow-up on stored workflows

```bash
zk-agent workflow status --request-id <id>
zk-agent workflow next --request-id <id>
zk-agent workflow resume --request-id <id>
```

Use these instead of restarting from scratch when a workflow checkpoint is
already blocked on funding.

## Funding smoke

```bash
pnpm smoke:funding-readiness -- --wallet <name>
pnpm smoke:funding-readiness -- --wallet <name> --amount 0.02 --execute
```

## Related guides

- full operator path: [../SKILL.md](../SKILL.md)
- paymaster readiness: [../zk-paymaster/SKILL.md](../zk-paymaster/SKILL.md)
- discovery/defaults: [../zk-discovery/SKILL.md](../zk-discovery/SKILL.md)
