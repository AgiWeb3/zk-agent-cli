---
name: zk-aa
description: AA-specific decision guide for zk-agent-cli on zkSync. Covers smart-account readiness, the public flagship `pay` path with scoped `workflow pay`, relay-backed AA reapproval, sponsored-vs-default paymaster variants, built-in smart-account profiles, and the bounded AA smoke surface. Use this skill only when the task is clearly about AA readiness or the flagship AA path rather than broader operator routing, relay operations, or DeFi coverage.
---

# zk-agent-cli AA Skill

For the unreleased OS EOA/Keystore path, use
[the OS payment skill](../zk-os-payment/SKILL.md) instead. These Era session and
relay commands do not configure OS signing or approval. Do not ask for secrets
in chat, argv, environment variables or tool inputs. `signer show` below only
inspects legacy signer availability; it does not attach or repair a key. Legacy
attachment requires a separately approved local procedure, not Agent-collected
private-key parameters.

Fresh workspaces select Era312; legacy chain300 AA examples and profiles do not
prove AA deployment, paymaster or payment acceptance on312. Do not copy deployment
addresses across chains or auto-deploy to repair missing code. Inspect the actual
wallet chain and preserve its existing config unless a migration is approved.

## Scope

Use this skill when the task is specifically about:

- smart-account readiness
- wallet create or reapprove for the flagship AA path
- relay-backed reapproval before execution
- public `pay` or scoped `workflow pay` on the AA path
- built-in smart-account profiles

If the task is mainly about relay health, use [../zk-relay/SKILL.md](../zk-relay/SKILL.md).
If the task is broader than AA, use [../SKILL.md](../SKILL.md).

Role boundary:

- the core [../SKILL.md](../SKILL.md) chooses the default product route
- this skill takes over only once the task is clearly on AA readiness,
  flagship execution, or smart-account profile handling
- the package README remains the human-facing CLI manual

## Current AA boundary

- `sed-lite` is the default AA/operator baseline
- `daily-spend-limit` remains available only for narrower policy testing
- `pay` is the public flagship zkSync-native AA native-send path
- `workflow pay` remains the scoped AA execution form
- relay-backed reapproval exists and is the normal remote-browser fallback

Do not assume multisig, passkey, or broad AA-module support.

## AA-specific routing

Do not restart from setup here unless the environment is still uninitialized.
Enter this skill once the task is already on wallet readiness, wallet
recovery, or flagship execution.

Local AA path:

```bash
zk-agent wallet create --await-local
zk-agent next
zk-agent pay --wallet main --to <address> --amount <amount>
```

Remote-browser fallback:

```bash
zk-agent relay inspect --relay-url <url>
zk-agent wallet reapprove --name main --relay-url <url> --wait-relay --prompt-code
zk-agent next
zk-agent pay --wallet main --to <address> --amount <amount>
```

If approval is still present but the local execution signer is missing, inspect
its status before choosing a separately approved repair procedure:

```bash
zk-agent wallet signer show --name main
zk-agent next
```

If the task becomes broader than the flagship AA write path, hand back to
`zk-agent suite` or the core skill instead of expanding this skill into general
discovery/funding routing.

## Scoped flagship execution

Use `pay` for the public proof path. Drop to `workflow pay` once you are
already inside the workflow surface or when you need the exact AA execution
shape for checkpoint follow-up or diagnostics.

Preview:

```bash
zk-agent workflow pay --wallet main --to <address> --amount <amount>
```

Broadcast the SAME previously previewed new request (unreleased `2.0.0`):

```bash
zk-agent workflow show --request-id <returned-id>
zk-agent workflow resume --request-id <returned-id> --broadcast
```

Do not create a new pay ID to retry an unknown/submitting payment. Legacy requests
without provenance cannot broadcast automatically; stale locks need operator
review, not deletion. A returned hash is submitted, not confirmed.

Sponsored variant:

```bash
zk-agent workflow pay --wallet main --to <address> --amount <amount> --paymaster-mode sponsored
```

Keep `workflow auto` for broader guided intent execution.

## Built-in profiles

Inspect built-in profiles:

```bash
zk-agent wallet smart-account profiles --json
```

Default packaged path:

```bash
zk-agent wallet smart-account predict --profile sed-lite
zk-agent wallet smart-account deploy --profile sed-lite
```

Use `sed-lite` as the main acceptance baseline.

## AA smoke

```bash
pnpm smoke:flagship-workflow -- --wallet <name>
pnpm smoke:flagship-workflow -- --wallet <name> --relay-url <url> --manual-approval --prompt-code
pnpm smoke:flagship-workflow -- --wallet <name> --paymaster-mode sponsored
```

Use this smoke when you need one bounded check that AA session recovery and
flagship pay execution still work together.

## Related guides

- full operator path: [../SKILL.md](../SKILL.md)
- hosted relay / remote approval: [../zk-relay/SKILL.md](../zk-relay/SKILL.md)
- paymaster readiness: [../zk-paymaster/SKILL.md](../zk-paymaster/SKILL.md)
- broader DeFi paths: [../zk-defi/SKILL.md](../zk-defi/SKILL.md)


### Read-only receipt follow-up (unreleased 2.0.0 development target)

Use `zk-agent workflow reconcile --request-id <original-id>` or MCP/SDK
`workflowReconcileTool` with only `{ requestId }` for an explicit RPC receipt snapshot
when the original journal has a hash. This is a network read; obtain operator
permission before querying a real endpoint. No wallet/checkpoint is required.
No hash/network override, lock deletion, retry or execution-state update is allowed.
`no-hash` / `not-found` / `included-reverted` / `inconsistent` never authorize another
payment; `included-success` is neither finality nor verified token settlement.
`resubmissionAllowed` stays false. Do not repair missing evidence by creating a new ID.
