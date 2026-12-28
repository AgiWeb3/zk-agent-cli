---
name: zk-agent-cli
description: Route zk-agent-cli tasks between legacy Era wallet/workflow operations, local Agent Pay requests, discovery/funding/relay skills, and supervised OS native/ERC20 payments in 2.0.0-beta.1. Use for CLI, MCP or SDK operating guidance and recovery. Select the network and installed release surface before choosing a signing path; this is not autonomous B2B settlement.
---

# zk-agent-cli Skill

## Select the network and release surface first

For the `2.0.0-beta.1` supervised OS native/ERC20 path or its MCP/SDK integration,
read [zk-os-payment/SKILL.md](./zk-os-payment/SKILL.md) before any onboarding or
signer command below. OS testnet8022833 is separate from Era312; no default
migration or autonomous B2B settlement is implied. The bounded ZKTEST/Keystore/TTY
baseline is not stablecoin/commercial acceptance or permission for another payment.
The beta is published under `beta`, while `latest` remains1.1.0. Check the actual
binary help; do not assume installed1.1.0 or a cached plugin contains beta commands.
With operator-approved beta installation, use
`npx --yes zk-agent-cli@2.0.0-beta.1 workflow --help`; source checkouts use
`pnpm zk-agent`. No upgrade or chain action is authorized by reading this skill.

The source/plugin candidate is `2.0.0-beta.2` (unpublished). For an explicitly
approved local candidate install, inspect that installed `zk-agent workflow --help`
instead of fetching the public beta.1 command above. The same supervised safety
boundaries apply; candidate preparation is not upgrade or payment authorization.

Beta MCP defaults to a reviewed read-only allowlist; unavailable tools
cannot be enabled by tool JSON. Only the operator may select `--profile trusted`
in host startup config; it permits legacy writes/signing and secret exports.
Never enable it as an Agent repair step or request sensitive backups through a
model. Published 1.1.0 predates profiles; no profile is an OS/storage sandbox.

The remaining default flow is the legacy Era/sed-lite product surface. Never
route an OS payment through it or collect secrets in chat/argv/env/tool JSON.

## Scope

Use this skill as the default-path routing guide for the stable product
surface:

- local wallet bootstrap
- wallet recovery and reapproval
- readiness inspection
- flagship workflow execution
- local-first Agent Pay request routing
- post-flagship `suite` routing
- funding follow-up
- balances and asset inspection
- built-in `sed-lite` smart-account usage

Current posture:

- `sed-lite` is the default AA baseline
- `daily-spend-limit` remains available only for narrower policy testing
- current public hosted-preview proof is
  `payment publish -> payment serve -> verify-preview`
- do not assume Polygon-style identity, Polymarket, or x402 surfaces exist

Role boundary:

- use [../packages/zk-agent-cli/README.md](../packages/zk-agent-cli/README.md)
  as the canonical CLI manual for terminal users
- use [QUICKSTART.md](./QUICKSTART.md) for the shortest verified happy path
- keep this skill focused on default routing, escalation rules, and which
  narrower skill to open next

## Sub-skills

Use focused skills when the task is narrower than the full default flow:

- [zk-os-payment/SKILL.md](./zk-os-payment/SKILL.md)
- [zk-aa/SKILL.md](./zk-aa/SKILL.md)
- [zk-agent-pay/SKILL.md](./zk-agent-pay/SKILL.md)
- [zk-discovery/SKILL.md](./zk-discovery/SKILL.md)
- [zk-funding/SKILL.md](./zk-funding/SKILL.md)
- [zk-paymaster/SKILL.md](./zk-paymaster/SKILL.md)
- [zk-relay/SKILL.md](./zk-relay/SKILL.md)
- [zk-defi/SKILL.md](./zk-defi/SKILL.md)

## Entry points

Choose the surface that matches the environment:

- packaged CLI:

```bash
zk-agent <command>
```

- one-shot packaged execution:

```bash
npx zk-agent-cli <command>
```

- source-checkout fallback:

```bash
pnpm zk-agent <command>
```

- skill-bundle install:

```bash
npx skills add https://github.com/AgiWeb3/zk-agent-cli
```

This skill assumes the current packaged command name is `zk-agent`. Use the
package README when the full install surface or alias details matter.

Public first-touch command:

```bash
zk-agent start
```

`start` is the public onboarding command that keeps the same output contract
as `zk-agent next`. Keep `next` as the canonical operator/runtime contract in
scripts and JSON examples.

Start here by question (legacy Era path):

- `start` / `next`: first touch / canonical bootstrap, recovery or continuation routing.
- `pay`: the wallet is ready and the task is one flagship send.
- `submit` / `payment`: a durable local request and business follow-up are needed.
- `workspace` / `handoff` / `feed`: cross-request workbench / single-request export / batch export.
- `suite`: readiness is clear and the question is broader than one immediate send.
- `relay baseline`: approval is remote or cannot return to this terminal.

For step-by-step examples, use [QUICKSTART.md](./QUICKSTART.md). OS tasks must use
[the separate OS skill](./zk-os-payment/SKILL.md), not these legacy routes.

## Defaults

- Node.js `>=24`
- fresh-workspace default chain: `zksync-era-testnet` (312); existing config is preserved
- default local approval callback: `http://localhost:4444`
- chain 312 reads are verified; transfer/AA/paymaster/payment/DeFi execution is not yet accepted.
  Do not reuse chain-300 deployment addresses; see [312 migration](../docs/30-era-testnet-312.md).
- `.env` is usually not required for `setup`, `next`, `doctor`, or wallet
  request creation
- live reads and broadcasts usually do require RPC values

Local state lives under:

```text
~/.zk-agent/
```

Most relevant paths:

```text
~/.zk-agent/config.json
~/.zk-agent/agent/profile.json
~/.zk-agent/wallets/
~/.zk-agent/requests/
~/.zk-agent/workflows/
```

## Default routing contract

Stay on this path unless the task explicitly needs a narrower surface:

```bash
zk-agent setup
zk-agent start
zk-agent wallet create --await-local
zk-agent next
zk-agent pay --wallet main --to <address> --amount <amount>
zk-agent suite
```

If you are already inside the runtime contract or scripting the JSON follow-up
surface, `zk-agent next` can replace `zk-agent start` on the same path.

`zk-agent pay` is the public shortcut for the flagship send path. The scoped
form remains `zk-agent workflow pay`.

Unreleased `2.0.0` workflow safety boundary: `pay` previews and returns a request
ID. Preserve it; inspect `workflow show --request-id <id>`, then explicitly use
`workflow resume --request-id <id> --broadcast` only when authorized. Native/token
workflow broadcast requires trusted new-request provenance. Legacy v1 without it
and custom storage without an execution-store adapter are refused, not migrated.
`unknown`, `submitting` or a stale lock means stop and reconcile; never delete the
lock/checkpoint, change roots or create a fresh pay ID to retry. Low-level send,
DeFi and funding are outside this goal protection. Readiness is not confirmation.

`zk-agent submit` is the public shortcut for the compact Agent Pay ingress
path. The scoped form remains `zk-agent payment submit`.
`zk-agent handoff --request-id <id>` is the public shortcut for the
single-request integration-ready Agent Pay export. The scoped form remains
`zk-agent payment handoff`.
`zk-agent feed` is the public shortcut for the integration-ready Agent Pay
cross-request export. The scoped form remains `zk-agent payment feed`.
`zk-agent payment publish` materializes the current `workspace` / `feed` /
`handoff` Agent Pay bundle as a hostable static export.
`zk-agent payment serve` hosts that same bundle from one operator-controlled
static endpoint.
`zk-agent payment verify-preview` validates that one hosted preview URL still
matches the current `health` / `index` / `manifest` / `workspace` / `feed` /
`handoff` export contract.

For first-time onboarding, stop at the first successful
`zk-agent pay`. Ignore remote approval and Agent Pay until that
baseline path works once. Use `suite` only after that first success or when
you want the broader question-first packaged surface.

Interpret the steps like this:

- `setup`
  write local defaults once
- `start`
  public first-touch onboarding with the same routing contract as `next`
- `next`
  ask the product for the shortest valid follow-up after setup or approval
- `wallet create --await-local`
  preferred local approval path when browser and terminal are colocated
- `pay`
  default flagship zkSync-native public native-send shortcut
- `suite`
  default broader question-first packaged surface for Agent Pay,
  discovery/defaults, funding, and paymaster readiness

The packaged default story is payment-first: send native value now, stay on
the approval-based pay path when fee-token/default state matters, and recover
funding only when the workflow says the write path is blocked.

Use the current local-first Agent Pay entry surface when the write path is not
the whole question:

- `submit`
  capture one payment request
- `workspace`
  review the cross-request operator surface
- `handoff`
  export one stable single-request integration bundle
- `feed`
  export the stable cross-request batch view
- `payment publish -> payment serve -> verify-preview`
  current hosted-preview proof on top of that same local-first request/export
  surface

Broader operator views still exist through `dashboard`, `queue`, `report`,
and `approval` when the request layer matters more than one immediate send.

Fastest Agent Pay proof path:

```bash
zk-agent submit --wallet main --to <address> --amount <amount>
zk-agent payment next --request-id <id>
zk-agent approval --request-id <id>
zk-agent workspace
zk-agent handoff --request-id <id>
zk-agent feed
```

That path shows compact ingress, wallet-aware follow-up, approval readiness,
workspace summary, single-request handoff bundling, and cross-request feed
export without leaving the local-first product surface.

When you need the current hosted-preview proof on top of that same request
layer, materialize and host the exported bundle like this:

```bash
zk-agent payment publish --public-base-url <https-url>
zk-agent payment serve --public-origin <https-url>
zk-agent payment verify-preview --url <https-url>
```

If request capture is no longer enough and you need one current cross-request
operator view, open:

```bash
zk-agent workspace
```

That is the current public shortcut to the Agent Pay workbench anchor above
`dashboard`, `queue`, `report`, and `feed`. The scoped form remains
`zk-agent payment workspace`.

If the question is already one stable single-request export bundle, open:

```bash
zk-agent handoff --request-id <id>
```

That is the current public shortcut to the single-request Agent Pay export.
The scoped form remains `zk-agent payment handoff`.

Choose between the two Agent Pay-facing surfaces this way:

- `payment`
  the packaged question has already narrowed to one request layer and its
  follow-up surface, with `workspace` as the current public workbench
  shortcut
- `suite`
  wallet readiness is already clear, but you still want the broader packaged
  catalog across requests, discovery, paymaster, funding, and hosted recovery

Use `zk-agent doctor` before choosing a remediation path when readiness is
unclear.

## When to leave the default path

Use wallet-specific commands only when the blocker is clearly wallet-local:

```bash
zk-agent wallet status --name main
zk-agent wallet next --name main
zk-agent wallet reapprove --name main --await-local
zk-agent wallet signer show --name main
```

Use session-policy flags only when the goal is to replace the stored session
permissions instead of preserving them:

```bash
zk-agent wallet create --await-local --session-preset transfer-only
zk-agent wallet create --await-local --session-hours 12 --allow-contract <contract-address> --allow-transfer-to <recipient-address>
zk-agent wallet reapprove --name main --session-preset full-access
zk-agent wallet reapprove --name main --disallow-contract-calls
```

Keep `workflow auto` for broader multi-intent guided execution. Do not replace
the flagship native-send path with it by default.

## Remote approval path

Use the relay-backed path only when the browser is not colocated with the
terminal.

Shortest hosted path:

```bash
zk-agent relay baseline --relay-url <relay-url>
zk-agent wallet create --relay-url <relay-url> --wait-relay --prompt-code
zk-agent next
```

Existing-wallet variant:

```bash
zk-agent relay baseline --relay-url <relay-url>
zk-agent wallet reapprove --name main --relay-url <relay-url> --wait-relay --prompt-code
zk-agent next
```

Built-in relay server:

```bash
zk-agent relay serve --public-origin https://relay.example.com
```

Manual approval fallbacks:

```bash
zk-agent wallet request approve --request-id <id> --payload @approved-session.json
zk-agent wallet request approve --request-id <id> --encrypted-payload @encrypted-session.json --code <code>
```

Use `relay baseline` as the packaged public hosted-approval entrypoint. Open
`relay inspect` only when you need the lower-level readiness, URL-shape,
persistence-mode, and exact create or reapprove follow-up detail.

## Readiness, suite, funding, and payment

Preferred routing after setup:

```bash
zk-agent next
zk-agent pay --wallet main --to <address> --amount <amount>
zk-agent suite
```

Use `zk-agent doctor` only when local state is unclear or the normal path
stops making sense.

When `doctor` shows local readiness is clear and you want the broader
question-first packaged surface, move to:

```bash
zk-agent suite
```

Inside `suite`, the smallest question-first entry layer is:

- `send now`
- `track payments`
- `inspect before token action`
- `unstick write`
- `recover remote approval`

Use `suite` instead of assembling post-flagship discovery/funding/paymaster
commands manually:

```bash
zk-agent suite
```

Use `payment` instead of direct execution when the workflow needs a durable
local request plus follow-up, sharing, reporting, export, or approval repair
around the same wallet:

```bash
zk-agent submit --wallet main --to <address> --amount <amount>
zk-agent workspace
zk-agent payment dashboard
zk-agent feed
zk-agent payment queue
zk-agent payment report
zk-agent approval --request-id <id>
```

`workspace` is the current public workbench shortcut when you want one
cross-request operator view before dropping into `dashboard`, `queue`,
`report`, or `feed`. The scoped form remains `payment workspace`.

Route by question:

- `start`: public first-touch onboarding with the same output contract as
  `next`
- `next`: the CLI still needs to choose across setup, recovery, or workflow
  continuation
- `pay`: the wallet is ready and you want the flagship native-send path now
- `submit`: execution is no longer the whole story and you want one compact
  Agent Pay ingress request now
- `suite`: wallet readiness is already clear and the question is broader than
  one immediate flagship step
- `payment`: you need a durable local request plus follow-up, sharing,
  reporting, export, or approval repair around that write path
- `relay baseline`: the browser is remote and approval must move to the hosted
  fallback path

Only fund when the CLI says funding is required:

```bash
zk-agent workflow fund --wallet main
zk-agent workflow fund --wallet main --amount <amount> --execute
```

Do not guess the route. Use the exact funding command suggested by `next`,
`doctor`, `wallet status`, a blocked workflow, or `suite`.

Keep `sed-lite` as the default AA baseline. Use `daily-spend-limit` only when
you intentionally need that narrower policy profile.

## Direct command escape hatches

Use the workflow layer first. Drop to direct commands only when the task
explicitly needs a narrower direct path than `suite` or `workflow pay`.

Examples:

```bash
zk-agent assets --wallet main
zk-agent defaults
zk-agent resolve-token --chain zksync-sepolia --symbol USDC
zk-agent tokens --chain zksync-sepolia --role paymaster-fee-token
zk-agent send-token --wallet main --symbol USDC --to <address> --amount <amount>
zk-agent swap --wallet main --token-in-symbol USDC --token-out-symbol ETH --amount-in <amount>
zk-agent deposit --wallet main --symbol USDC --amount <amount>
zk-agent withdraw --wallet main --symbol USDC --amount <amount>
zk-agent bridge --wallet main --amount <amount>
```

## Command help

Use `zk-agent --help` or the relevant group's `--help`; prefer the actual installed
help over assuming development commands exist in an older binary.

## Use the right deeper guide

- shortest verified path: [QUICKSTART.md](./QUICKSTART.md)
- canonical CLI manual:
  [../packages/zk-agent-cli/README.md](../packages/zk-agent-cli/README.md)
- flagship AA path: [zk-aa/SKILL.md](./zk-aa/SKILL.md)
- Agent Pay request layer: [zk-agent-pay/SKILL.md](./zk-agent-pay/SKILL.md)
- discovery/defaults: [zk-discovery/SKILL.md](./zk-discovery/SKILL.md)
- funding readiness: [zk-funding/SKILL.md](./zk-funding/SKILL.md)
- paymaster readiness: [zk-paymaster/SKILL.md](./zk-paymaster/SKILL.md)
- hosted relay / remote approval: [zk-relay/SKILL.md](./zk-relay/SKILL.md)
- broader DeFi paths: [zk-defi/SKILL.md](./zk-defi/SKILL.md)


### Structured recovery plan (2.0.0-beta.1 supervised developer preview)

Start with `zk-agent workflow recovery-plan --request-id <original-id>` or
`workflowRecoveryPlanTool({ requestId })` for local-only recovery guidance, even
without a wallet/checkpoint. Follow typed `nextActions` only within the operator's
explicit approval: `queryReceipt: true` / `--query-receipt` performs an RPC read.
Manual actions are stops, not tool calls. `automaticRetry: false` prohibits polling
loops; no plan authorizes signing, clearing locks, replacing IDs or resending.
An included receipt still keeps payment verification false and finality unassessed.

### Read-only receipt follow-up (2.0.0-beta.1 supervised developer preview)

Use `zk-agent workflow reconcile --request-id <original-id>` or MCP/SDK
`workflowReconcileTool` with `{ requestId }` for the default explicit RPC receipt snapshot
when the original journal has a hash. This is a network read; obtain operator
permission before querying a real endpoint. No wallet/checkpoint is required.
No hash/network override, lock deletion, retry or execution-state update is allowed.
`no-hash` / `not-found` / `included-reverted` / `inconsistent` never authorize another
payment; `included-success` is neither finality nor verified token settlement.
`resubmissionAllowed` stays false. Do not repair missing evidence by creating a new ID.

To additionally observe the original RPC transaction envelope, explicitly add
`--include-transaction` or tool input `includeTransaction: true`. This requires
optional provider `getTransaction`; absent capability is an error, not fallback.
The returned envelope is not internal AA execution, a trusted execution struct,
deployed profile or payment verification. It never authorizes a retry. Default
receipt-only calls do not perform this extra lookup; real endpoint access still
requires operator permission.
