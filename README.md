# zk-agent-cli

`zk-agent-cli` is a local-first, payment-first zkSync-native toolkit for
wallet approval, flagship pay execution, hosted relay recovery, and Agent Pay
request routing.

**Prove one zkSync-native pay path in minutes, keep wallet control local, and
grow into Agent Pay on the same runtime.**

Current public stage: `1.1.0`.

This README is only the project front door.

## Product Shell

- pay first: prove one zkSync-native send path before learning the broader
  surface
- stay on one runtime: keep Agent Pay follow-up, workspace, handoff, and feed
  on the same wallet runtime
- current public hosted-preview proof:
  `zk-agent payment publish` + `zk-agent payment serve` +
  `zk-agent payment verify-preview`
  already expose the current hosted-preview boundary without claiming a
  multi-tenant control plane

## Install in 30 Seconds

Use the entrypoint that matches how you evaluate products:

```bash
npx skills add https://github.com/AgiWeb3/zk-agent-cli
npx zk-agent-cli --help
npx zk-agent-cli mcp
npm install -g zk-agent-cli
```

- `skills add`: install into an agent harness
- `npx zk-agent-cli`: one-shot evaluation without a global install
- `npx zk-agent-cli mcp`: start the AI-facing MCP stdio server instead of the human CLI
- `npm install -g zk-agent-cli`: keep `zk-agent` on your shell path

## AI-native entrypoint

When the caller is an AI client or agent harness and wants tools instead of
CLI prose, use:

```bash
npx zk-agent-cli mcp
```

Current boundary:

- this MCP server is backed by `packages/agent-tools`, not by scraping CLI text
- it exposes the current standard zk-agent tool catalog plus
  `zkAgentRecommendedSequence`
- keep shell integrations on `zk-agent --json ...` or
  `zk-agent --format json ...`; use `mcp` when the client already speaks MCP
- `1.1.0` completes the packaged MCP baseline; it does not yet claim
  framework-specific adapters or a fully expanded MCP ecosystem layer

Generic stdio config blocks for MCP-capable hosts:

```bash
npx zk-agent-cli mcp --print-config npx
zk-agent mcp --print-config global
pnpm zk-agent mcp --print-config workspace
```

Use:

- `npx` for one-shot host evaluation
- `global` after `npm install -g zk-agent-cli`
- `workspace` when the host should run against a local checkout from the repo root

For the host-facing onboarding checklist, use
[`docs/22-mcp-client-onboarding.md`](./docs/22-mcp-client-onboarding.md).

Minimal import surface:

```ts
import {
  createZkAgentToolContext,
  listZkAgentTools,
  runZkAgentTool
} from 'zk-agent-cli';
import { createZkAgentMcpServer } from 'zk-agent-cli/mcp';
```

## Unreleased 2.0.0 compatibility boundary

Native/token workflow broadcast now requires a trusted new request and execution
journal. Start with `pay` (preview), keep its request ID, inspect with
`workflow show --request-id <id>`, then explicitly use
`workflow resume --request-id <id> --broadcast` only when authorized.
Legacy requests without provenance and custom storage without an execution-store
adapter cannot broadcast. Do not retry an uncertain payment under a new ID.
Low-level send, DeFi and funding are outside this protection; a hash is not confirmation.
See [implementation and upgrade boundaries](./docs/26-local-execution-store.md).
For a stored execution hash, `workflow reconcile --request-id <id>` explicitly
queries a read-only RPC receipt snapshot. It also works without the wallet or
checkpoint, but never unlocks or changes execution state; missing or reverted
receipts do not authorize resubmission. SDK/MCP expose `workflowReconcileTool`.
Receipt inclusion is not finality or verified token settlement.
For structured recovery guidance, start with
`workflow recovery-plan --request-id <id>` (SDK/MCP: `workflowRecoveryPlanTool`).
It reads only the local journal by default, including orphaned or locked requests.
`nextActions` supplies original-ID tool arguments or a manual stop; RPC reads require
explicit `--query-receipt`. No recovery plan authorizes unlocking or resubmission.
Opt in with `--include-transaction` (SDK/MCP: `includeTransaction: true`) to also
observe the original RPC envelope. Defaults stay receipt-only; envelope fields are
not internal AA execution, deployed-profile verification or payment settlement.
The next [settlement evidence contract](./docs/27-settlement-evidence-contract.md) is
an executable offline design only, not a new verification API or enabled finality policy.
The [sed-lite execution evidence and binding contract](./docs/28-sed-lite-execution-binding.md)
keeps its AA interpreter offline. Newly allocated requests now use v2 provenance/journals
and bind account kind, declared profile, resolved sender and encoding before submission.
Existing trusted v1 reserved/prepared requests keep their old path without backfill;
new allocations require a v2-capable adapter. This is not deployed-profile or payment verification.
Package versions are unchanged; these are workspace changes, not a published release.

## First Minute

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

That is the current public product story in one minute:

- install once
- prove one zkSync-native pay path
- open the broader packaged surface only after that first success

## Why It Wins

- local-first by default, with hosted approval only as a fallback path when
  the browser is remote
- one zkSync-native operator path from wallet readiness to paymaster-aware
  execution
- one Agent Pay layer that stays attached to the same wallet runtime instead
  of splitting into a separate product
- one public hosted-preview proof on top of that same request/export layer:
  `payment publish -> payment serve -> verify-preview`

## Best Fit

- you want wallet and session control to stay local instead of starting with a
  managed browser product
- you want a zkSync-native AA and paymaster-aware path instead of a generic
  multichain wrapper
- you want the shortest path to be "prove one pay route first" instead of
  reading a broad command catalog first
- you want Agent Pay request capture and workbench follow-up on top of the
  same wallet runtime once direct execution is no longer the whole question

## Current Boundary

- hosted relay is the fallback path, not the default onboarding story
- Agent Pay is a strong local-first workbench today, not yet a hosted
  multi-tenant control plane
- the hosted-preview proof is real, but it is still one operator-controlled
  boundary rather than a hosted platform or control plane

## Choose Your First Command

- `zk-agent setup`: run this once on a clean machine to write local defaults
- `zk-agent start`: use this after setup when you want one obvious public
  first-touch command
- `zk-agent next`: same routing contract, but keep this as the canonical
  live/runtime command in scripts and JSON examples

## Fastest Path

The current flagship path is a `sed-lite` smart-account workflow on zkSync
Sepolia. This is the first proof from a clean machine:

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

If you are evaluating the product for the first time, stop at the first
successful `zk-agent pay`. Ignore `suite`, `payment`, and `relay`
until that baseline path is working once, unless the CLI explicitly points you
there. Use `zk-agent suite` only after that first success or when you want the
broader question-first packaged surface.

If readiness is still unclear, use `zk-agent doctor` first. When `doctor`
shows readiness is clear and you want the broader question-first packaged
surface, move to `zk-agent suite`.

After that first success, the default broader follow-up is:

```bash
zk-agent suite
```

The smallest question-first `suite` entry layer is:

- `send now`
- `track payments`
- `inspect before token action`
- `unstick write`
- `recover remote approval`

The public default story is payment-first: get a ready wallet, send native
value now, stay on the approval-based pay path when fee-token/default state
matters, and recover funding only when the workflow says the write path is
blocked.

## Start Here by Question

- `zk-agent start`: first touch when you want one obvious public entrypoint
- `zk-agent next`: same path, but keep this as the canonical live
  operator/runtime contract
- `zk-agent doctor`: local state is unclear and you need diagnosis before
  choosing a fix
- `zk-agent wallet status --name <wallet>`: the blocker is already clearly
  wallet-scoped
- `zk-agent pay --wallet main --to <address> --amount <amount>`: wallet
  readiness is already clear and you want the flagship proof path now
- `zk-agent workflow ...`: the question is already explicitly workflow-scoped
- `zk-agent payment ...`: execution is no longer the whole story and you need
  the Agent Pay request layer
- `zk-agent workspace`: you already know the question is the current Agent Pay
  workbench
- `zk-agent handoff --request-id <id>`: you already need one stable
  single-request Agent Pay export bundle
- `zk-agent feed`: you already need the integration-ready Agent Pay
  cross-request export
- `zk-agent payment verify-preview --url <https-url>`: the hosted preview is
  already up and you need to confirm that public URL still matches the current
  export contract
- `zk-agent suite`: wallet readiness is clear and the question is broader than
  one immediate send
- `zk-agent relay baseline --relay-url <relay-url>`: the browser is remote and
  approval must move to the hosted fallback path

## Public Proof Paths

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

The fastest Agent Pay proof path is:

```bash
zk-agent submit --wallet main --to <address> --amount <amount>
zk-agent payment next --request-id <id>
zk-agent approval --request-id <id>
zk-agent workspace
zk-agent handoff --request-id <id>
zk-agent feed
```

The shortest way to think about Agent Pay today is:
`submit` for ingress, `workspace` for the current operator workbench,
`handoff` for one stable single-request bundle, and `feed` for the stable
cross-request export.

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

If the question is already the export itself, open the public export surface
directly:

```bash
zk-agent feed
```

If request capture is no longer enough and you need one current cross-request
operator view, open the workbench directly:

```bash
zk-agent workspace
```

That is the current public shortcut to the Agent Pay workbench anchor above
dashboard, queue, report, and feed. The scoped form remains
`zk-agent payment workspace`.

If the question is already one stable single-request export bundle, open:

```bash
zk-agent handoff --request-id <id>
```

That is the current public shortcut to the single-request Agent Pay export.
The scoped form remains `zk-agent payment handoff`.

When the browser is remote, the fastest hosted approval proof path on the
current supported recovery baseline is:

```bash
zk-agent relay baseline --relay-url <relay-url>
zk-agent wallet reapprove --name main --relay-url <relay-url> --wait-relay --prompt-code
zk-agent wallet status --name main
```

That path proves outside-in relay readiness, one hosted reapproval, and the
post-approval wallet-readiness readout without pretending the relay is a
multi-host service.

If the wallet does not exist yet, swap `wallet reapprove` for:

```bash
zk-agent wallet create --relay-url <relay-url> --wait-relay --prompt-code
zk-agent next
```

For the broader packaged surface after that first success, use
`zk-agent suite`.

## Use It From

- packaged CLI:

```bash
npx zk-agent-cli --help
npm install -g zk-agent-cli
zk-agent --help
```

- skill bundle for compatible installs:

```bash
npx skills add https://github.com/AgiWeb3/zk-agent-cli
```

- source checkout for development or validation:

```bash
pnpm install
pnpm zk-agent --help
```

The remote-approval surface is a fallback, not the first thing a new user
needs to learn. Only open the relay path when the browser is on another
machine or cannot return directly to the waiting terminal.

## Read Next

- [Offline workflow evaluation](./docs/25-workflow-evaluation.md): workspace
  `pnpm eval:workflow` uses the versioned L1 offline catalog; historical reports
  remain available. Not model task success or onchain confirmation.
- [Protected local workflow submission](./docs/26-local-execution-store.md): approved
  single-host native/token workflow journal, legacy/custom-adapter breakages and
  upgrade instructions on the approved `2.0.0` development line.
- [Versioned execution roadmap](./docs/24-next-release-roadmap.md): planned
  `2.0.0` execution reliability after the replay patch; no new release is implied.
- current product assessment and proposed quality gates:
  [docs/23-agent-product-audit.md](./docs/23-agent-product-audit.md)
- full CLI manual:
  [packages/zk-agent-cli/README.md](./packages/zk-agent-cli/README.md)
- shortest verified CLI/skill path:
  [skills/QUICKSTART.md](./skills/QUICKSTART.md)
- native Codex/Codex-plugin wiring:
  [docs/15-codex-plugin-onboarding.md](./docs/15-codex-plugin-onboarding.md)
- hosted remote approval contract:
  [docs/16-hosted-approval-operated-baseline.md](./docs/16-hosted-approval-operated-baseline.md)
- Agent Pay product demo narrative:
  [docs/20-agent-pay-demo-narrative.md](./docs/20-agent-pay-demo-narrative.md)
- clean-machine first-run walkthrough:
  [docs/21-clean-machine-first-run-walkthrough.md](./docs/21-clean-machine-first-run-walkthrough.md)
- reference docs:
  [docs/README.md](./docs/README.md)

Focused product slices live under [skills/](./skills/):
`zk-aa`, `zk-agent-pay`, `zk-discovery`, `zk-funding`, `zk-paymaster`,
`zk-relay`, and `zk-defi`.

If you are working on the codebase itself, start with:

- current plan:
  [PLANS.md](./PLANS.md)
- current project snapshot:
  [PROJECT_STATE.md](./PROJECT_STATE.md)
- release cut runbook:
  [docs/17-release-checklist.md](./docs/17-release-checklist.md)
- contributor instructions:
  [AGENTS.md](./AGENTS.md)

Hosted remote approval is documented in:

- [packages/zk-agent-cli/README.md](./packages/zk-agent-cli/README.md)
- [docs/16-hosted-approval-operated-baseline.md](./docs/16-hosted-approval-operated-baseline.md)

## Development

Default project validation:

```bash
pnpm typecheck
pnpm test
pnpm build
pnpm release:checklist
pnpm validate:release
pnpm validate:rc
```

Use the smallest relevant check when the change is narrower than the full
release gate.

## License

MIT.
