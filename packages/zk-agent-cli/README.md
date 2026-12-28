# zk-agent-cli

`zk-agent-cli` is being developed as a **ZKsync enterprise Agent CLI**, with
local-first wallet approval, supervised payments and original-request recovery.
CLI, SDK and MCP use the same execution and permission boundaries.

**Enterprise is the intended audience, not a production-readiness claim.** The
current public package is a supervised testnet developer beta. B2B procurement,
independent supplier settlement/delivery evidence, enterprise identity, enforceable
delegation and production acceptance are not provided by this positioning.
Base/Arbitrum, new wallet-platform integrations and mandatory ERC-4337/x402 are
outside the next beta's scope. Existing OS and EraVM paths remain distinct;
no default network, wallet or record migration is implied.

Prepared candidate: `2.0.0-beta.2` (unpublished). The last recorded public beta
is `2.0.0-beta.1`; do not assume npm provides this candidate before publication.

The legacy Era public shell described later in this manual is:
`setup -> start -> wallet create --await-local -> next -> pay -> suite`,
with `submit`, `workspace`, `handoff`, and `feed` as the current Agent Pay
shortcuts.

For npm users evaluating it quickly, the product claim is simple:

- pay first on one local-first zkSync-native path
- keep Agent Pay follow-up on the same runtime instead of splitting it into
  another product
- use `payment publish -> payment serve -> verify-preview` as the current
  public hosted-preview proof, not as a claim of multi-tenant hosting

## 2.0.0-beta.2: supervised testnet developer preview

This beta includes `workflow evm-signer import/show` and explicit
`--config <path>` on `workflow evm-start`, `evm-check`, `evm-run` and `recovery-plan`.
Import/unlock use hidden local terminal input and an independent password-encrypted
JSON Keystore; no private-key/password argv/env, dotenv loading, legacy-wallet
fallback, MCP self-approval or automatic resend. Configuration pins one native/ERC20
OS testnet request (token address, decimals and runtime hash are explicit); broadcast requires per-payment review and terminal approval.
The bounded testnet acceptance covered native Keystore/TTY payment and cold
recovery, plus1.25 ZKTEST with deliberately discarded broadcast acknowledgement
and recovery of the original transaction. Recovery added no signing or broadcast.
This is operator-provided single-RPC inclusion evidence, not independent finality
or commercial settlement. ZKTEST is a self-deployed test asset, not USDC/USDT.
Do not use this beta with mainnet funds or for unattended/B2B commercial payments.
`paymentVerified` remains false and `finality` remains `not-assessed` for that
baseline; a successful receipt never authorizes a duplicate payment.

See the [OS operator runbook](https://github.com/AgiWeb3/zk-agent-cli/blob/17f180b4dddad9d89d5454b3ba9c852bec629237/docs/40-os-payment-operator.md) for the exact
JSON config, commands, backup/recovery steps and same-user/root threat limitations.
Do not use the legacy private-key argv examples below for the new OS path.

### SDK/MCP integration boundaries

The public SDK now exports `createEvmPaymentRecoveryReader({ rpcUrl, fetch })`;
pass it as host-only `evmPaymentRecoveryReader` when creating a tool context.
It is separate from pending-preflight `evmPaymentReadTransport`. Recovery stays
local unless `queryReceipt` is explicitly authorized; a selected reader never
falls back to the wallet provider on failure. Plain stdio MCP startup does not
load an OS config or unlock a Keystore. Effect hints do not grant permission.

Legacy sensitive exports and raw session-request secrets are available only in
the development MCP `trusted` profile; the published 1.1.0 line predates this
restriction. No profile is an OS sandbox or a guarantee about arbitrary stored
metadata. Do not attach an untrusted model to valuable old signing credentials.

The 63 standard tools have matching explicit MCP schemas, but do not cover every
CLI command: the Agent Pay business request/export CLI still lacks matching
tools. Candidate SDK TypeScript declarations and the independent installed strict
consumer gate are implemented; the recorded1.1.0 line predates those fixes.
Repository typechecking alone does not prove typed package-consumer interoperability.
See the [review](https://github.com/AgiWeb3/zk-agent-cli/blob/17f180b4dddad9d89d5454b3ba9c852bec629237/docs/41-interface-mcp-skills-review.md) and
[OS skill](https://github.com/AgiWeb3/zk-agent-cli/blob/17f180b4dddad9d89d5454b3ba9c852bec629237/skills/zk-os-payment/SKILL.md) before integrating this development path.

### Release and network selection

This manual describes `2.0.0-beta.2`, intended for the **`beta` dist-tag only**.
The version-pinned npm commands below apply only after explicit publication and
registry verification; while unpublished, use the reviewed local tarball.
Use the exact version below for reproducibility; unversioned installation selects
`latest`, not necessarily this beta. Node.js **>=24** is required. `pnpm` and a
source checkout are not required for the installed CLI/SDK/MCP.

The explicit OS testnet workflow uses chain **8022833** with a per-payment JSON
configuration. It is separate from the legacy/default Era routing (including
Era312); installing this beta does not migrate wallets, change networks or approve
any transaction. The legacy `setup -> start -> pay` instructions below do not
replace the explicit OS operator workflow.

Start OS evaluation with discovery only:

```bash
zk-agent workflow evm-signer --help
zk-agent workflow evm-start --help
zk-agent workflow evm-check --help
zk-agent workflow evm-run --help
zk-agent workflow recovery-plan --help
```

Import/unlock requires a human-operated terminal. Never paste secrets into chat,
MCP arguments, command-line flags or environment variables. A refused/non-TTY
unlock is not a reason to bypass approval or switch to legacy signing. For an
uncertain payment, preserve the original request/hash and journal; recovery is
read-only, not permission to resend. Password loss has no password-reset bypass.

The version-pinned public operator/manual links in this README refer to the
reviewed source checkpoint, not to files shipped inside the npm tarball.

## Install in 30 Seconds

Use the install path that matches your environment:

```bash
npx skills add https://github.com/AgiWeb3/zk-agent-cli
npx zk-agent-cli@2.0.0-beta.2 --help
npx zk-agent-cli@2.0.0-beta.2 mcp
npm install -g zk-agent-cli@2.0.0-beta.2
```

- `skills add`: install into an agent harness
- `npx zk-agent-cli@2.0.0-beta.2`: one-shot evaluation without a global install
- `npx zk-agent-cli@2.0.0-beta.2 mcp`: start the AI-facing MCP stdio server instead of the human CLI
- `npm install -g zk-agent-cli@2.0.0-beta.2`: keep `zk-agent` on your shell path

## AI-native entrypoint

When the consumer already speaks MCP and wants tools rather than CLI text,
start:

```bash
npx zk-agent-cli@2.0.0-beta.2 mcp
```

Current boundary:

- the MCP server is built on top of `packages/agent-tools`
- the published 1.1.0 line exposes the standard catalog plus `zkAgentRecommendedSequence`;
  the 2.0 development profile change is below
- keep shell automation on `zk-agent --json ...` or
  `zk-agent --format json ...`; use `mcp` when the client already speaks MCP
- `1.1.0` completes the packaged MCP baseline; it does not yet claim
  framework-specific adapters or a fully expanded MCP ecosystem layer

**2.0 beta compatibility change:** default MCP is
`read-only`: eight reviewed local/recovery/check tools plus the sequence helper.
No wallet creation/restore/export, checkpoint mutation or broadcast tools are
registered, even if the host context contains a signer. The helper only lists
available stages and may return an empty sequence; it remains legacy Era guidance.

Only an operator-controlled trusted host may opt into the complete legacy catalog:

```bash
pnpm zk-agent mcp --profile trusted
pnpm zk-agent mcp --profile trusted --print-config workspace
```

SDK hosts may use `createZkAgentMcpServer({ context, profile: 'trusted' })`.
This permits signing, local writes and explicit sensitive exports, including raw
session-request secrets. It is not approval for any individual payment. Never let
Agent tool JSON or model-generated startup configuration select trusted mode.
`--legacy serve|reject` controls protocol compatibility only, not tool authority.
Generated npx configs pin this exact package version and use `--yes` for
non-interactive installation. Configs explicitly include `--profile read-only` even for the default,
so a pre-profile binary rejects them instead of silently running privileged tools.
Read-only restricts tools, not OS file/process permissions or read-data access;
use isolated storage and separately approved RPC dependencies. SDK context retains
legacy dotenv behavior; plain MCP still does not load OS config/unlock Keystores.

Both `zk-agent-cli` and `zk-agent-cli/mcp` now ship generated declarations in the
development build. The release gate strict-checks a separately installed consumer,
including negative type assertions, with no private workspace type resolution.
The direct SDK catalog/runner remains a trusted host API, not an MCP sandbox.

Generic stdio config blocks for MCP-capable hosts:

```bash
npx zk-agent-cli@2.0.0-beta.2 mcp --print-config npx
zk-agent mcp --print-config global
pnpm zk-agent mcp --print-config workspace
```

Use:

- `npx` for one-shot host evaluation
- `global` after `npm install -g zk-agent-cli@2.0.0-beta.2`
- `workspace` when the host should run against a local checkout from the repo root

For the host-facing onboarding checklist, use
[`docs/22-mcp-client-onboarding.md`](https://github.com/AgiWeb3/zk-agent-cli/blob/17f180b4dddad9d89d5454b3ba9c852bec629237/docs/22-mcp-client-onboarding.md).

Minimal import surface:

```ts
import {
  createZkAgentToolContext,
  listZkAgentTools,
  runZkAgentTool
} from 'zk-agent-cli';
import { createZkAgentMcpServer } from 'zk-agent-cli/mcp';
```

## First Minute After Install

If you only want the shortest public proof, do this and stop at the first
successful pay:

```bash
zk-agent setup
zk-agent start
zk-agent wallet create --await-local
zk-agent next
zk-agent pay --wallet main --to <address> --amount <amount>
zk-agent suite
```

That is the current packaged story in one minute:

- install once
- prove one zkSync-native pay path
- open the broader packaged surface only after that first success

## Product Shell

- pay first: prove one zkSync-native send path before learning the broader
  packaged surface
- stay on one runtime: keep Agent Pay follow-up, workspace, handoff, and feed
  on the same wallet runtime
- current public hosted-preview proof:
  `zk-agent payment publish` + `zk-agent payment serve` +
  `zk-agent payment verify-preview`
  already mark the hosted-preview boundary without claiming a multi-tenant
  control plane

## What Makes It Different

- local-first by default, with hosted approval only as a fallback path when
  the browser is remote
- one zkSync-native operator path from wallet readiness to paymaster-aware
  execution
- one Agent Pay layer that stays attached to the same wallet runtime instead
  of splitting into a separate product
- one public hosted-preview proof on top of that same request/export layer:
  `payment publish -> payment serve -> verify-preview`

## Best Fit

- local-first wallet and session control on zkSync is the real need
- the first proof should be one zkSync-native pay path, not broad multichain
  exploration
- the shortest path should be "prove one pay route first" instead of reading a
  broad command catalog first
- Agent Pay should stay attached to the same wallet runtime instead of
  becoming a separate operator tool

## Current Boundary

- hosted relay is still the fallback path, not the default onboarding story
- Agent Pay is a local-first workbench today, not yet a hosted multi-tenant
  control plane
- the hosted-preview proof is real, but it is still one operator-controlled
  boundary rather than a hosted platform or control plane

Use:

- [`skills/QUICKSTART.md`](https://github.com/AgiWeb3/zk-agent-cli/blob/17f180b4dddad9d89d5454b3ba9c852bec629237/skills/QUICKSTART.md) for the shortest
  verified path
- [`docs/15-codex-plugin-onboarding.md`](https://github.com/AgiWeb3/zk-agent-cli/blob/17f180b4dddad9d89d5454b3ba9c852bec629237/docs/15-codex-plugin-onboarding.md)
  for the native Codex plugin install path

## Start Here

- clean machine bootstrap: `zk-agent setup` once
- first touch: `zk-agent start`
- first successful proof: follow the one-minute path and stop at the first
  `zk-agent pay`
- compact Agent Pay ingress: `zk-agent submit`
- cross-request Agent Pay workbench: `zk-agent workspace`
- single-request Agent Pay export: `zk-agent handoff --request-id <id>`
- cross-request Agent Pay export: `zk-agent feed`
- broader post-flagship packaged surface: `zk-agent suite`
- remote-browser fallback: `zk-agent relay baseline --relay-url <relay-url>`

Rule of thumb:

- start with `start`
- prove the product once with `pay`
- stay on `suite` when the question is broader than one send
- stay on `submit` / `workspace` / `handoff` / `feed` when the question is specifically Agent Pay
- switch to relay only when the browser is remote

## One-minute path

Use this path unless the task explicitly needs a lower-level command. This is
the first proof from a clean machine:

```bash
zk-agent setup
zk-agent start
zk-agent wallet create --await-local
zk-agent next
zk-agent pay --wallet main --to <address> --amount <amount>
```

On the default local-first path, the approved wallet now auto-syncs its local
smart-account metadata when chain reads are available, so the happy path does
not depend on a separate manual `zk-agent wallet sync`.

If you are not sure whether the question is onboarding, recovery, direct send,
or Agent Pay follow-up, jump to `Start here by question` below and take the
smallest matching entrypoint.

`zk-agent start` is the public onboarding command that keeps the same output
contract as `zk-agent next`. Use `start` when you want the shortest obvious
first-touch command after install. Keep `next` as the canonical
operator/runtime contract in scripts and JSON examples. If local defaults do
not exist yet, both `start` and `next` still send you through `zk-agent setup`
first. On the public first-proof path, `start` is the front door and `next`
is the follow-up step after wallet approval.

`zk-agent pay` is the public shortcut for the flagship send path. The scoped
form remains `zk-agent workflow pay`.
`zk-agent submit` is the public shortcut for the compact Agent Pay ingress
path. The scoped form remains `zk-agent payment submit`.
`zk-agent handoff --request-id <id>` is the public shortcut for the
single-request integration-ready Agent Pay export. The scoped form remains
`zk-agent payment handoff`.
`zk-agent feed` is the public shortcut for the integration-ready Agent Pay
cross-request export. The scoped form remains `zk-agent payment feed`.
`zk-agent payment publish` materializes the current
`workspace` / `feed` / `handoff` Agent Pay bundle as a hostable static export.
`zk-agent payment serve` hosts that same bundle from one operator-controlled
static endpoint.
`zk-agent payment verify-preview` validates that one hosted preview URL still
matches the current `health` / `index` / `manifest` / `workspace` / `feed` /
`handoff` export contract.

If you are new, stop at the first successful `zk-agent pay`. Ignore
`suite`, `payment`, and `relay` until that baseline path works once, unless
the CLI explicitly points you there. Use `zk-agent suite` only after that
first success or when you want the broader question-first packaged surface.

After that first success, the default broader follow-up is:

```bash
zk-agent suite
```

What each step is doing:

- `setup` writes local defaults
- `next` gives the shortest valid follow-up step and now labels the current
  product question as `bootstrap`, `recover`, `operate`, or `workflow`
- `wallet create --await-local` is the preferred local approval path
- `pay` is the flagship zkSync-native public native-send shortcut
- `suite` is the broader question-first packaged surface

The packaged default story is payment-first: send native value now, stay on
the approval-based pay path when fee-token/default state matters, and recover
funding only when the workflow says the write path is blocked.

The four public proof paths today are:

- flagship pay: prove the default ready-wallet zkSync-native send path
- Agent Pay: prove local request capture plus follow-up surfaces around the
  same wallet runtime
- hosted Agent Pay preview: prove that the current workspace/feed/handoff
  bundle can already be published and served behind one operator-controlled URL, then validated against that same public export contract
- hosted approval recovery: prove remote-browser session recovery on the
  current single-host relay baseline

The fastest flagship proof path after wallet readiness is:

```bash
zk-agent pay --wallet main --to <address> --amount <amount>
zk-agent workflow next --request-id <id>
zk-agent workflow status --request-id <id>
```

That path proves the default ready-wallet execution route plus checkpoint
follow-up and status inspection without leaving the flagship workflow surface.

Choose between the direct flagship pay surface and Agent Pay this way:

- `pay`: the same public shortcut when you want the shortest first-screen
  flagship send path
- `workflow pay`: the same execution surface once you are already working
  inside the scoped workflow layer
- `submit`: the public shortcut when execution is no longer the whole story
  and you want the shortest Agent Pay ingress path
- `payment`: execution is no longer the whole story and you need request
  capture plus follow-up, sharing, reporting, export, or approval repair
  around the write path

`payment` does not replace the execution path. It keeps local request state,
follow-up, and export surfaces around `pay`, `submit`, `workflow pay`, and
`send-token`.

Choose between the two Agent Pay-facing surfaces this way:

- `payment`: the packaged question has already narrowed to one request layer
  and its follow-up surface
- `suite`: wallet readiness is already clear, but you still want the broader
  packaged catalog across requests, discovery, paymaster, funding, and hosted
  recovery

The shortest way to think about Agent Pay is:

- `submit`: capture one payment request
- `workspace`: review the cross-request operator surface
- `handoff`: export one stable integration bundle
- `feed`: export the stable cross-request batch view

Why Agent Pay instead of only direct execution:

- capture one request before or after the write path
- keep a cross-request operator workspace around the same wallet runtime
- export stable handoff and feed views for external agents, dashboards, or backends

The current local-first Agent Pay entry surface is:

```bash
zk-agent submit --wallet main --to <address> --amount <amount>
zk-agent workspace
zk-agent payment dashboard
zk-agent feed
zk-agent payment queue
zk-agent payment report
zk-agent approval --request-id <id>
```

The scoped equivalents remain `zk-agent payment submit`,
`zk-agent payment workspace`, `zk-agent payment handoff`,
`zk-agent payment feed`, and `zk-agent payment approval`.

The fastest Agent Pay proof path is:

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
export without leaving the local-first surface.

That same `workspace -> handoff -> feed` chain is also the current public
Agent Pay proof on the hosted-preview boundary: an external dashboard, agent,
or backend can consume the stable exports today from the same runtime or one
operator-controlled host. `zk-agent payment publish` is the static half of
that proof, `zk-agent payment serve` is the hosted half, and
`zk-agent payment verify-preview` is the operator validation follow-up against
the public URL. That preview is already proven on one stable public URL; the
next step is to grow from that proof toward clearer hosted platform semantics
without claiming a multi-tenant control plane too early.

The fastest hosted Agent Pay preview proof path is:

```bash
zk-agent payment publish --public-base-url <https-url>
zk-agent payment serve --public-origin <https-url>
zk-agent payment verify-preview --url <https-url>
```

For the shortest product demo narrative behind that path, use
[`docs/20-agent-pay-demo-narrative.md`](https://github.com/AgiWeb3/zk-agent-cli/blob/17f180b4dddad9d89d5454b3ba9c852bec629237/docs/20-agent-pay-demo-narrative.md).

If request capture is no longer enough and you need one current cross-request
operator view, open the workbench directly:

```bash
zk-agent workspace
```

That is the current public shortcut to the Agent Pay workbench anchor above
dashboard, queue, report, and feed. The scoped form remains
`zk-agent payment workspace`.

When the browser is remote, the fastest hosted approval proof path on the
current supported recovery baseline is:

```bash
zk-agent relay baseline --relay-url <relay-url>
zk-agent wallet reapprove --name main --relay-url <relay-url> --wait-relay --prompt-code
zk-agent wallet status --name main
```

That path proves outside-in relay readiness, one hosted reapproval, and the
post-approval wallet-readiness readout without claiming multi-host durability.

If the wallet does not exist yet, swap `wallet reapprove` for:

```bash
zk-agent wallet create --relay-url <relay-url> --wait-relay --prompt-code
zk-agent next
```

Current compact Agent Pay command layer:

- `submit`: capture one payment request through the compact ingress surface
- `dashboard`: review one cross-request dashboard summary above wallet groups,
  actionable queue items, and recent payment activity
- `handoff`: expose one stable single-request export bundle for external
  dashboards, agents, or backend ingestion
- `feed`: expose an integration-ready cross-request batch feed for external
  dashboards, agents, or backend ingestion
- `queue`: review the current actionable request queue
- `report`: summarize cross-request state and next-action distribution
- `approval`: inspect whether the linked wallet is still blocking execution

When you already have a request id and need the deeper local lifecycle,
integration-ready handoff bundle, request parties model, share-safe request
view, routing, quote, settlement, or reconciliation views, use:

```bash
zk-agent payment --help
```

Use `zk-agent payment share --request-id <id>` when the request must be shared
with a payee or external reviewer without exposing local wallet linkage or
execution-preference details.

Use `zk-agent payment parties --request-id <id>` when an external agent or
backend needs the stable request parties model with separate local and
share-safe payer projections.

Use `zk-agent handoff --request-id <id>` when an external dashboard,
agent, or backend needs one stable integration bundle instead of
reassembling local reads.

Use `zk-agent feed` when that same external surface needs the stable
cross-request batch feed instead of one request at a time.

If readiness is unclear before you choose a fix, use:

```bash
zk-agent doctor
```

When `doctor` shows local readiness is clear and you want the broader
question-first packaged surface, move to:

```bash
zk-agent suite
```

If you want one packaged readout that includes both first-run onboarding and
the post-flagship packaged surface, use:

```bash
zk-agent suite --include-onboarding
```

Inside `suite`, the smallest question-first entry layer is:

- `send now`
- `track payments`
- `inspect before token action`
- `unstick write`
- `recover remote approval`

The remote relay path is a fallback, not part of the default happy path. Only
open it when the browser is on another machine or cannot return directly to
the waiting terminal.

## Install

One-shot execution:

```bash
npx zk-agent-cli@2.0.0-beta.2 --help
```

Global install:

```bash
npm install -g zk-agent-cli@2.0.0-beta.2
zk-agent --help
```

The package also ships the alias:

```bash
zksync-agent --help
```

The `npx skills add ...` path belongs to the skill bundle, not the
packaged CLI install surface.

## Checkpoint replay safety

If a stored checkpoint already records a goal broadcast or goal transaction hash,
execution returns `WORKFLOW_GOAL_ALREADY_SUBMITTED` instead of sending again.
This applies to checkpoint-backed `workflow run`, `resume`, `auto` with execution,
`workflow pay`, top-level `pay`, and the corresponding SDK/MCP tools. Changing
that checkpoint back to preview does not erase the submission evidence.
Fresh previews and funding-to-goal progress are not blocked by this guard.

Use `zk-agent workflow show --request-id <id>` to inspect the saved record and
`zk-agent workflow status --request-id <id>` for workflow readiness. Readiness is
not a receipt confirmation: inspect the recorded transaction and its receipt
before any further payment. Do not delete the checkpoint or automatically
create another request just to bypass this error.

That checkpoint guard alone is sequential replay protection **after the
submission record is saved**, not exactly-once execution. The 2.0 beta
protected native/token path separately requires trusted request provenance and a
durable execution journal with cross-process exclusion and a write-before-submit
barrier. Low-level send, funding and DeFi remain outside that protection; no
receipt success or payment settlement is implied.

## Payment recovery plan (2.0 beta)

```bash
# Local-only inspection; no wallet/checkpoint or RPC needed
zk-agent workflow recovery-plan --request-id <original-id>
# Only after read-only RPC access is authorized
zk-agent workflow recovery-plan --request-id <original-id> --query-receipt
```

SDK: `runZkAgentTool('workflowRecoveryPlanTool', { requestId })`; MCP uses the
same tool name and input. The direct SDK export is
`planWorkflowRecovery(input, dependencies)`. Tool output includes
`nextActions` with exact tool arguments or a manual-review reason. RPC actions are
marked `readOnly: true`, `effect: "rpc-read"`, `requiresApproval: true`, and
`automaticRetry: false`. Only execute them under an existing explicit RPC-read grant.
`--include-transaction` additionally observes the original envelope and requires
`--query-receipt`; neither proves internal AA execution or settlement.
`--query-receipt --include-payment-evidence` instead collects bounded complete logs
and the envelope through optional `getTransactionEvidence`. SDK/MCP input is
`{ requestId, queryReceipt: true, includePaymentEvidence: true }`.
The optional `paymentEvidence` result separates collection, inclusion, action,
asset and unassessed confirmation; `paymentVerified` and resend remain false.
An explicit fixed OS preview source is read-only, not writable registry support.
Missing/unsigned hashes make no RPC calls; unavailable sources never fall back.
Standard CLI startup still loads cwd `.env`; a default SDK tool context can also
load `.env`. For credential-isolated validation, use explicitly injected dependencies
and the direct function rather than those bootstraps. The source-workspace guide is
`docs/37-readonly-recovery-and-live-validation.md` (not bundled in this package).

This additive beta capability does not migrate records, load a wallet,
clear locks, sign, broadcast or authorize another payment. Receipt success is not
finality or verified payment. All plans keep `resubmissionAllowed: false` and
`paymentVerified: false`. This is included in the 2.0 beta line, not a promotion of the stable latest release.

## Defaults

- Node.js `>=24`
- fresh setup / wallet-request default is `zksync-era-testnet` (312); existing config is preserved
- the default local approval callback is `http://localhost:4444`
- the CLI auto-loads `.env` from the current working directory

You do not need a custom `.env` just to run `setup`, `next`, `doctor`, or
create a wallet request. You usually do need RPC values for live reads or
broadcasts.

The new 312 target has verified reads, not live transfer/AA/paymaster/payment acceptance.
Legacy `zksync-sepolia` remains chain 300 and its deployment records are not migrated.
See [312 migration and execution gates](https://github.com/AgiWeb3/zk-agent-cli/blob/17f180b4dddad9d89d5454b3ba9c852bec629237/docs/30-era-testnet-312.md).

Most relevant environment variables:

```bash
ZKSYNC_ERA_TESTNET_RPC_URL=https://rpc.zksync-era-testnet.zksync.dev
# Legacy chain 300 only:
ZKSYNC_SEPOLIA_RPC_URL=
ETHEREUM_SEPOLIA_RPC_URL=
ZK_AGENT_TOKEN_DIRECTORY_ROOT=
ZK_AGENT_STORAGE_DIR=
```

## Start here by question

- `zk-agent start`: the public first-touch command when you want the shortest
  obvious entrypoint
- `zk-agent next`: the CLI still needs to choose bootstrap, recovery, or
  workflow continuation
- `zk-agent doctor`: local-only diagnosis before you choose a fix
- `zk-agent wallet status --name <wallet>` and
  `zk-agent wallet next --name <wallet>`: the blocker is clearly wallet-scoped
  but the exact repair step is still unclear
- `zk-agent pay ...`: the wallet is ready and the goal is "send value now"
- `zk-agent workflow ...`: the question is already workflow-specific and you
  need planning, persistence, status, resume, or multi-intent execution
- `zk-agent payment ...`: execution is no longer the whole story and you need
  the Agent Pay request layer around the write path
- `zk-agent workspace`: you already know you need the current cross-request
  Agent Pay workbench anchor
- `zk-agent handoff --request-id <id>`: you already need one stable
  single-request Agent Pay export bundle
- `zk-agent feed`: you already need the integration-ready cross-request Agent
  Pay export
- `zk-agent suite`: wallet readiness is clear and the question is broader than
  one immediate send
- `zk-agent relay baseline --relay-url <relay-url>`: the browser is remote and
  approval must move to the hosted fallback path

Keep the split strict: `pay` is the public direct send surface, `workflow pay`
is the scoped workflow form of that same path, and `payment` is the request
and follow-up layer around the send surface.

Use `suite` when the question is broader than one request lifecycle and you
still need the packaged catalog.

Use `workspace` when the question has already narrowed to the current
cross-request Agent Pay workbench. The scoped form remains
`payment workspace`.

## Repair locally first

If the wallet already exists and approval is missing or expired:

```bash
zk-agent wallet reapprove --name main --await-local
zk-agent next
```

If approval is still present but the local execution signer is missing:

```bash
zk-agent wallet signer attach --name main --private-key <hex>
zk-agent next
```

Use these inspection commands when the blocker is wallet-specific:

```bash
zk-agent wallet status --name main
zk-agent wallet next --name main
```

## Switch to remote approval only when needed

Use the relay-backed path only when the browser is remote and cannot return to
the waiting terminal.

Start with `relay baseline`. It is the packaged hosted-approval entrypoint and
tells you whether the relay matches the current supported fallback contract.
Open `relay inspect` only when you need the raw hosted-readiness, URL-shape,
and persistence fields directly.

Existing wallet:

```bash
zk-agent relay baseline --relay-url <relay-url>
zk-agent wallet reapprove --name main --relay-url <relay-url> --wait-relay --prompt-code
zk-agent wallet status --name main
```

No saved wallet yet:

```bash
zk-agent relay baseline --relay-url <relay-url>
zk-agent wallet create --relay-url <relay-url> --wait-relay --prompt-code
zk-agent next
```

Current supportable product shape on this path:

- one externally reachable public origin
- one relay host with same-host file persistence
- one same-origin share-link + approval UI surface

Do not assume multi-host or load-balanced durability on the current relay
surface.

If the relay is self-hosted through the built-in server:

```bash
zk-agent relay serve --public-origin https://relay.example.com
```

For the supported hosted operating contract, use
[`docs/16-hosted-approval-operated-baseline.md`](https://github.com/AgiWeb3/zk-agent-cli/blob/17f180b4dddad9d89d5454b3ba9c852bec629237/docs/16-hosted-approval-operated-baseline.md).

## After the wallet is ready

Default flagship write path:

```bash
zk-agent workflow pay --wallet main --to <address> --amount <amount>
zk-agent workflow pay --wallet main --to <address> --amount <amount> --broadcast
```

Keep `sed-lite` as the default AA baseline. Use `daily-spend-limit` only when
you intentionally need that narrower policy profile.

Default packaged surface:

```bash
zk-agent suite
```

Use `suite` when the wallet is already ready and you want one packaged surface
for flagship pay, Agent Pay request work, discovery/defaults, funding
readiness, approval-based paymaster readiness, and hosted approval recovery.

Current `suite` catalog categories:

- `operate`
- `request`
- `discover`
- `pay`
- `fund`
- `recover`

Current `suite` handoff surfaces:

- `workflow`: flagship pay, approval-based pay, and funding recovery
- `payment`: request capture, follow-up, sharing, export, approval repair,
  and hosted preview
- `discovery`: assets/defaults/token inspection
- `relay`: hosted approval recovery

Current `suite` product journeys:

- `send value now`
- `capture and track payments`
- `host current Agent Pay preview`
- `inspect before acting`
- `unstick a write`
- `recover remote approval`

In JSON mode, `suite` now also returns a top-level `platformLayer` summary so
wrappers, docs, and demos can read the current product shell directly without
reconstructing it from `proofPaths[]` and `journeys[]`.

If you only need one default starting point inside `suite`, start with
`send value now`.

Inside `suite`, the shortest way to think about Agent Pay is:

- `submit`: capture one payment request
- `workspace`: review the cross-request operator surface
- `handoff`: export one stable single-request bundle
- `feed`: export the stable cross-request batch view

The shortest tracked route inside `suite` remains:
`submit -> payment next -> approval -> workspace -> handoff -> feed`.

For the clearest Agent Pay proof path inside `suite`, follow:

```bash
zk-agent submit --wallet main --to <address> --amount <amount>
zk-agent payment next --request-id <id>
zk-agent approval --request-id <id>
zk-agent workspace
zk-agent handoff --request-id <id>
zk-agent feed
```

That is the shortest packaged route from one local request write into
wallet-aware follow-up, approval readiness, workspace summary, and
integration-ready export.

Use `--wallet <name>` or `--chain <chain>` when the returned suite commands
should stay on a non-default wallet or chain.

Only fund when the CLI tells you funding is required:

```bash
zk-agent workflow fund --wallet main
zk-agent workflow fund --wallet main --amount <amount> --execute
```

Do not guess the route. Use the exact funding command suggested by `next`,
`doctor`, `wallet status`, a blocked workflow, or `suite`.

## Leave the default path only on purpose

Prefer `suite` first when you want the packaged Agent Pay/discovery/funding/
paymaster surface. Drop to lower-level commands only when the question is
already narrower than the packaged catalog.

Preferred discovery order:

- `zk-agent assets --wallet main`
- `zk-agent tokens --wallet main --owned`
- `zk-agent defaults`
- `zk-agent resolve-token --chain zksync-sepolia --symbol <symbol>`

- direct token transfer or send path:
  `zk-agent send-token --wallet main --symbol USDC --to <address> --amount <amount>`
- explicit workflow planning, swap, bridge, deposit, withdraw, or resume:
  `zk-agent workflow --help`
- wallet lifecycle, recovery, approval requests, signer management, or
  smart-account profile operations:
  `zk-agent wallet --help`
- hosted relay inspection or built-in relay serving:
  `zk-agent relay --help`

Built-in smart-account profiles remain:

- `sed-lite`
- `daily-spend-limit`

Keep `sed-lite` as the default product baseline. Use
`zk-agent wallet smart-account --help` when the task is specifically about
predict, deploy, or profile-level self-calls rather than the normal default
path.

## Common failures

- connector callback never arrives:
  verify the connector URL saved by `zk-agent setup`; if local callback is not
  viable in the current environment, switch to the relay-backed path
- wallet is missing a writable session:
  run `zk-agent doctor --wallet <wallet>`, then inspect
  `zk-agent wallet status --name <wallet>`; reapprove when approval is missing,
  attach the signer when approval is still present
- workflow stops on funding:
  do not guess the route; run the exact `workflow fund` command suggested by
  the CLI
- locked-down environment blocks local callback or relay binding:
  rerun from a normal shell or use the relay/manual approval path that
  matches the environment

## Reference

Local storage:

By default the CLI stores local state under:

```text
~/.zk-agent/
```

Common files:

- `config.json`
- `wallets/*.json`
- `requests/*.json`
- `workflows/*.json`

Help surfaces:

```bash
zk-agent --help
zk-agent doctor --help
zk-agent wallet --help
zk-agent workflow --help
zk-agent suite --help
zk-agent relay --help
```

## License

MIT. See the project `LICENSE`.

## Shared payment input validation

Workflow execution now rejects invalid native/token payment goals before provider
access, rather than relying only on MCP schemas or provider errors:

- mismatched outer intent / goal.intent: `WORKFLOW_GOAL_INTENT_MISMATCH`
- missing or malformed recipient/decimal amount, invalid token address/decimals,
  or non-boolean execution switches: `WORKFLOW_INPUT_INVALID` with `details.field`

This applies to workflow execution via CLI run/resume/auto/pay and the shared SDK /
MCP-handler path. Valid zero amounts and provider-supported surrounding amount
whitespace remain accepted; no rounding or Number conversion is introduced.
These checks do not replace transaction/policy validation or prove payment success.

## Protected native/token workflows (2.0 beta)

CLI run/resume/auto/pay and SDK/MCP workflow tools now share a write-before-submit
journal for native/token goals with trusted new-request provenance. Old v1 requests
are not automatically migrated: no provenance means no broadcast. Preview/read-only
inspection remains available unless existing submission evidence already forbids replay.

New request envelopes and journals use v2. After sync and before submission, the
journal binds `action.execution` (accountKind, declared profile, executionAddress,
encoding) under the existing lock. `workflow show` exposes the stored schemaVersion.
Trusted v1 reserved/prepared requests keep their old path and journal version;
no execution fields are backfilled. This is not deployed-profile verification.

Use `pay` to create/preview a new native request, retain its ID, inspect with
`workflow show --request-id <id>`, then explicitly authorize the first submission
with `workflow resume --request-id <id> --broadcast`. For tokens use `workflow start
--intent send-token` first. Anonymous native/token workflow broadcast is refused.
Never create a new identity, delete a lock, or change storage roots to retry an
uncertain payment. `workflow show` includes the independent `execution` evidence.

Custom wallet/checkpoint storage must explicitly provide a `WorkflowExecutionStore`;
ordinary load/save callbacks do not establish its guarantees and do not silently use
the default disk journal. The SDK exports `createLocalWorkflowExecutionStore` for
explicit single-host local use, not as a database/distributed adapter. New allocation
requires `requestSchemaVersion: 2` and version-aware `inspect`/`execute` semantics;
pre-v2 adapters may continue existing v1 only, not silently create or downgrade v2.
The default wallet provider declares encoding without RPC/signing. Missing custom
provider encoding/profile remains `unspecified`/null, never assumed sed-lite.

Implicit funding broadcast inside native/token workflows is refused: funding and
goal are separate actions. Low-level send, DeFi and explicit funding are not covered.
Unknown/submitting/stale-lock states stop automatic execution. No automatic unlock,
legacy migration, receipt confirmation or wallet-wide exactly-once claim is provided.
See the [local protocol and upgrade guide](https://github.com/AgiWeb3/zk-agent-cli/blob/17f180b4dddad9d89d5454b3ba9c852bec629237/docs/26-local-execution-store.md)
and [versioned offline evidence](https://github.com/AgiWeb3/zk-agent-cli/blob/17f180b4dddad9d89d5454b3ba9c852bec629237/docs/25-workflow-evaluation.md). This remains
a supervised beta, not a stable `2.0.0` release.

## Explicit OS EVM payment workflow (2.0 beta)

- `zk-agent --json workflow evm-start --input <json>` reserves a genuinely new v3
  payment and returns a local unsigned preview.
- `zk-agent --json workflow evm-run --input <json>` previews that original request;
  its only fields are `requestId`, `nonce`, `gasLimit`, `maxFeePerGas`,
  `maxPriorityFeePerGas` and optional `broadcast`.
- Start additionally requires `walletName` (logical label, not a loaded wallet),
  `from`, explicit `chainId:8022833` and native/ERC20 `goal`. Native fees only.
  Gas/fees are decimal strings, nonce a nonnegative integer. Inputs are inline
  JSON, not `@file`. Previews are not approval or a fee reservation.
- SDK/MCP tools: `workflowEvmStartTool`, `workflowEvmRunTool`.
  SDK exports `createEvmPaymentWorkflow` and `createEvmPaymentTransport`.
- **Without explicit operator `--config`, stock CLI cannot broadcast this path.**
  A trusted host must inject
  `evmPaymentSubmission:{signer,transport,authorize}` into the shared tool context
  (or configure the explicit SDK workflow). JSON cannot grant approval or inject
  keys/RPC/signers. The exact-payment authorizer runs inside the existing durable
  barrier before all signer/transport callbacks; signed hash persists before the
  single broadcast. Denial/failure is non-retryable, not an auto-reapproval loop.
- Same v3 journal/recovery; no legacy migration, default-chain registration or
  raw signed bytes in the journal. Recover using original `workflow recovery-plan`.
  Matched observations remain unverified; no live signer/payment or B2B claim.
  E2.13/E2.14 add the native/ERC20 operator config/password-Keystore path above;
  those explicit commands skip dotenv, while other legacy/default contexts retain it.

### Explicit read-only preflight

Before the first attempt, use `workflow evm-check --input <json>`,
`workflowEvmCheckTool` or `createEvmPaymentWorkflow(...).check(input)` with exactly
`requestId`, `nonce`, `gasLimit`, `maxFeePerGas`, `maxPriorityFeePerGas` (no broadcast
field). It reads the original unattempted v3 request and checks pending chain,
undelegated EOA, exact nonce, native affordability and any host token runtime pin,
then rechecks chain and local request state. No journal/lock mutation, approval,
signer access, reservation or broadcast occurs, including on failure.

Host configuration is deliberately separate: direct workflow `readTransport`,
SDK/tool/programmatic CLI context `evmPaymentReadTransport`. Required methods are
`getNetwork`, `getCode`, `getTransactionCount`, `getBalance`. No implicit reuse of
submission dependencies, default RPC or agent JSON configuration is allowed;
without operator `--config`, stock shell fails closed with
`EVM_PAYMENT_READ_TRANSPORT_REQUIRED`. Explicit native/ERC20 `--config` supplies read
access only for the selected endpoint/policy; check never unlocks the Keystore.

Success returns `mode:'check'`, `readiness:'pending-checks-passed'`, observed
nonce/native balance, required native balance and token pin status. These are
non-atomic pending observations: no signer verification, token balance, gas/
execution simulation, recipient compatibility, asset/merchant identity or finality
is established. All verified flags remain false; no resend. Attempted/locked
requests require original-ID recovery. Submission always repeats checks under its
original durable approval boundary; a check cannot reserve fees or authorize it.
See [workflow preflight and diagnostics](https://github.com/AgiWeb3/zk-agent-cli/blob/17f180b4dddad9d89d5454b3ba9c852bec629237/docs/38-public-evm-payment-workflow.md#e211-explicit-read-only-preflight-before-the-first-attempt).

### Optional trusted-host payment policy

`defineWorkflowPaymentPolicy` is exported by the SDK. It requires `id`, original
`requestId`, `chainId:8022833`, nonzero `sender`, a distinct nonzero `recipient`,
exact positive `amount` text, `asset:{kind:'native'}` or
`asset:{kind:'erc20',address,decimals,runtimeCodeHash}`, positive decimal-string
`maxGasFeeWei` and `confirmation:'testnet-inclusion-only'`. Addresses/hashes are
normalized and the configuration is copied/frozen before asynchronous work.
No discovered/default recipient or token is trusted automatically.

Pass `paymentPolicy` to `createEvmPaymentWorkflow` or `planWorkflowRecovery`;
pass `evmPaymentPolicy` to `createZkAgentToolContext` or the programmatic CLI
constructor. Neither is accepted in agent/CLI/MCP JSON. Policy matching never
replaces the exact host authorizer. Start/run enforce request and gas-exposure
pins before reservation/attempt; opted-in ERC20 also compares pending runtime
code before signing. Proxy/storage/transfer semantics and inclusion-time code
are not established by this pin. Post-barrier failure remains non-retryable.

Preview/broadcast add an optional `{id,digest,confirmation}` policy binding;
the first submission's existing approval fingerprint binds that digest.
Recovery adds only a **current-host-policy** assessment, not authentication of
the submission-time policy or approval. Matching full canonical bookend/action/
asset evidence can yield `observed-canonical-inclusion`; local/partial evidence
cannot. Recovery itself adds no RPC and does not recheck token code or gas
exposure. All verified flags stay false, finality not-assessed, resend forbidden.
No L1-finality/confirmation-count, merchant receipt or B2B acceptance is claimed.
See [policy usage and limits](https://github.com/AgiWeb3/zk-agent-cli/blob/17f180b4dddad9d89d5454b3ba9c852bec629237/docs/39-host-payment-policy.md).

## Read-only workflow reconciliation (2.0 beta)

```bash
zk-agent workflow reconcile --request-id <original-id>
```

When trusted execution evidence contains a hash, this explicitly performs RPC reads
on the original network; it never signs, resends, unlocks or writes journal/checkpoint
state. It does not need the current wallet/checkpoint and can inspect a locked or
orphaned submitted/unknown record. No hash/network override is accepted. `show` and
ordinary workflow preflight do not perform this lookup implicitly.

SDK/MCP tool: `workflowReconcileTool`, default input `{ requestId }`. The SDK also exports
`reconcileWorkflowExecution` and source receipt types; installed `.d.ts` distribution
is not newly claimed. Custom providers may implement the optional read-only
`getTransactionReceipt` capability; absence refuses queries with a stored hash rather
than using a different provider or storage. Custom storage still needs an explicit
execution-store adapter; legacy checkpoint hashes are not imported.

Outcomes: `no-evidence`, `untrusted-evidence`, `no-hash`, `not-found`, `included-success`,
`included-reverted`, `inconsistent`. The default reader checks actual RPC chain ID,
receipt/hash/status and same-height block hash/transaction membership. RPC failure or
malformed data is an error, never a missing receipt. Block numbers are decimal strings.

Optional envelope read: add `--include-transaction`, or SDK/MCP
`{ requestId, includeTransaction: true }`. Default/false remains receipt-only.
Custom providers must also implement optional `getTransaction`; missing capability
fails before any RPC instead of falling back. This adds `transactionObservation`
with whitelisted hash/from/to/value/input/type/block fields from the original
network/hash. Quantities are decimal strings; absent transaction, unreported type,
pending inclusion and contract-creation target stay explicit null. Conflicting
receipt/envelope inclusion is `inconsistent`. A missing envelope does not erase a
receipt; the outcome still describes receipt inclusion, not verified execution.
RPC envelope data is not internal AA calls, a trusted reserved tuple, deployed
profile, authorization, token logs or settlement. No extra reads occur without
this option; no signing, waiting loop, trace call, state change or retry is added.

Every observation keeps `resubmissionAllowed: false`, `finality: "not-assessed"`,
`paymentVerified: false`; `ok: true` is not payment success. A success receipt is not
verified ERC20 settlement, an L1 batch/finality guarantee or proof from an untrusted
RPC. A missing/reverted/inconsistent receipt never reopens execution. Observations
are returned, not persisted as state transitions or durable reorg history. Unknown
without a saved hash remains unresolved; do not attach a different transaction or
create another request to retry. Local tests use offline RPC stubs, not real chain
or model success evidence. See the [protocol guide](https://github.com/AgiWeb3/zk-agent-cli/blob/17f180b4dddad9d89d5454b3ba9c852bec629237/docs/26-local-execution-store.md).
The [settlement evidence model](https://github.com/AgiWeb3/zk-agent-cli/blob/17f180b4dddad9d89d5454b3ba9c852bec629237/docs/27-settlement-evidence-contract.md) is a
test-only design, not an installed API or an enabled finality/asset verification path.
