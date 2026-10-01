# zk-agent-cli

`zk-agent-cli` is a local-first zkSync-native toolkit for wallet
approval, flagship pay execution, hosted relay recovery, and Agent Pay request
routing.

Current public stage: `1.0.0`.

This README is only the project front door.

## Why zk-agent-cli

- local-first wallet and session control instead of managed-browser assumptions
- zkSync-native smart-account and paymaster path centered on `sed-lite`
- Agent Pay request capture and follow-up surface around the same wallet
  runtime

## What Makes It Different

- local-first by default, with hosted approval only as a fallback path when
  the browser is remote
- one zkSync-native operator path from wallet readiness to paymaster-aware
  execution
- one Agent Pay layer that stays attached to the same wallet runtime instead
  of splitting into a separate product

## Use It When

- you want wallet and session control to stay local instead of starting with a
  managed browser product
- you want a zkSync-native AA and paymaster-aware path instead of a generic
  multichain wrapper
- you want Agent Pay request capture and workbench follow-up on top of the
  same wallet runtime

## Current Boundary

- hosted relay is the fallback path, not the default onboarding story
- Agent Pay is a strong local-first workbench today, not yet a hosted
  multi-tenant control plane

## What Gets Better Next

- make the first-screen story more market-facing for brand-new npm users
- give Agent Pay a clearer integration and hosted-direction proof without
  pretending the current local store is already a control plane
- make the zkSync-native and local-first value proposition more visible beside
  generic multichain CLIs and `polygon-agent-cli`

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
zk-agent next
zk-agent wallet create --await-local
zk-agent next
zk-agent pay --wallet main --to <address> --amount <amount>
```

On the default local-first path, the approved wallet now auto-syncs its local
smart-account metadata when chain reads are available, so the happy path does
not depend on a separate manual `zk-agent wallet sync`.

`zk-agent start` is the public onboarding command that keeps the same output
contract as `zk-agent next`. Use `start` when you want the shortest obvious
first-touch command. Keep `next` as the canonical operator/runtime contract in
scripts and JSON examples. If local defaults do not exist yet, both `start`
and `next` still send you through `zk-agent setup` first.

`zk-agent pay` is the public shortcut for the flagship send path. The scoped
form remains `zk-agent workflow pay`.
`zk-agent submit` is the public shortcut for the compact Agent Pay ingress
path. The scoped form remains `zk-agent payment submit`.
`zk-agent handoff --request-id <id>` is the public shortcut for the
single-request integration-ready Agent Pay export. The scoped form remains
`zk-agent payment handoff`.
`zk-agent feed` is the public shortcut for the integration-ready Agent Pay
cross-request export. The scoped form remains `zk-agent payment feed`.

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
- `zk-agent suite`: wallet readiness is clear and the question is broader than
  one immediate send
- `zk-agent relay baseline --relay-url <relay-url>`: the browser is remote and
  approval must move to the hosted fallback path

## Public Proof Paths

The three public proof paths today are:

- flagship pay: prove the default ready-wallet zkSync-native send path
- Agent Pay: prove local request capture plus follow-up surfaces around the
  same wallet runtime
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
