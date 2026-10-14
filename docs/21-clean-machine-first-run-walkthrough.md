# Clean-Machine First-Run Walkthrough

This document defines the exact first-run walkthrough still needed before
`zk-agent-cli` should claim that its current stable-line public shell is fully
self-explanatory.

Use it as the final human-facing walkthrough for:

- `setup`
- `start`
- `next`
- local wallet creation
- the first flagship `pay`

It is not the hosted relay walkthrough. It is the clean-machine local-first
walkthrough only.

## Current machine coverage

`pnpm validate:release` now covers the packaged clean-machine shell contract
for:

- `npx zk-agent-cli --help`
- `zk-agent start --json` before setup
- `zk-agent next --json` before setup
- `zk-agent setup --json`
- `zk-agent start --json` after setup
- `zk-agent next --json` after setup

That machine gate proves that `start` and `next` keep the same routing contract
before and after setup on a clean packaged install.

The remaining human walkthrough here is therefore narrower:

- confirm the local wallet approval callback once with
  `zk-agent wallet create --await-local`
- confirm the first flagship `zk-agent pay ...` recommendation after approval

## First command map

- `zk-agent setup`: clean-machine bootstrap that writes local defaults once
- `zk-agent start`: public first touch after setup
- `zk-agent next`: same routing contract, kept as the canonical live/runtime
  command in scripts and JSON examples

If config does not exist yet, both `start` and `next` should still send the
operator back to `setup` first.

## Preconditions

- Node.js `>=24`
- packaged CLI available through either:
  - `npx zk-agent-cli`
  - `npm install -g zk-agent-cli`
- no existing `~/.zk-agent/` state for the walkthrough environment
- connector UI reachable at `http://localhost:4444`

## Walkthrough

### 1. Confirm the public first screen

Run:

```bash
npx zk-agent-cli --help
```

Expected readout:

- the CLI explains `setup` as clean-machine bootstrap
- the CLI explains `start` as public first touch
- the CLI explains `next` as the canonical live/runtime routing contract
- the first proof from a clean machine is still:
  `setup -> start -> wallet create --await-local -> next -> pay`

### 2. Bootstrap local defaults once

Run:

```bash
zk-agent setup
```

Expected readout:

- default chain is `zksync-sepolia`
- connector URL is `http://localhost:4444`
- the next recommended command is `zk-agent next`

### 3. Confirm the public first-touch entry

Run either:

```bash
zk-agent start
```

or:

```bash
zk-agent next
```

Expected readout:

- both commands produce the same routing result
- if no wallet exists yet, the next local-first step is
  `zk-agent wallet create --await-local`

### 4. Create the local wallet session

Run:

```bash
zk-agent wallet create --await-local
```

Expected readout:

- approval stays on the local callback path
- no hosted relay knowledge is needed for the default walkthrough
- the approved session is saved locally
- when chain reads are available, local smart-account metadata is auto-synced
  as part of approval finalization, so the happy path does not require a
  separate manual `zk-agent wallet sync`

### 5. Confirm post-approval follow-up

Run:

```bash
zk-agent next
```

Expected readout:

- the wallet is now treated as ready for the flagship path
- no manual `zk-agent wallet sync` step is required on the default happy path
- the next obvious public proof command is:
  `zk-agent pay --wallet main --to <address> --amount <amount>`

### 6. Prove the first flagship send path

Run:

```bash
zk-agent pay --wallet main --to <address> --amount <amount>
```

Expected readout:

- this is the shortest flagship proof path
- follow-up stays on:
  `zk-agent workflow next --request-id <id>`
  and
  `zk-agent workflow status --request-id <id>`

## What this walkthrough should prove

If the walkthrough is successful, the user should be able to understand without
extra explanation that:

- `setup` is the one-time local bootstrap
- `start` is the public first-touch command on the same routing contract
- `next` is the canonical routing surface that should stay stable in scripts
- local wallet creation is the default baseline
- hosted relay approval is not part of the default first-run story

## What is out of scope

This walkthrough does not prove:

- hosted relay stability
- remote-browser approval recovery
- Agent Pay product proof
- broader DeFi breadth

Those are covered by separate docs and gates.
