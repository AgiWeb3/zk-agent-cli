# Codex Plugin Onboarding

Use this path only when you want Codex to load the local checkout as a plugin
through `.codex-plugin/plugin.json`.

Do not use this note for the normal CLI path. For the terminal CLI, use the
root [README.md](../README.md), the package
[README.md](../packages/zk-agent-cli/README.md), or
[skills/QUICKSTART.md](../skills/QUICKSTART.md).

The plugin path only changes how Codex loads the local checkout. It does not
change the product story after install:

- pay first on the default zkSync-native local-first path
- grow into Agent Pay follow-up on the same runtime
- treat `payment publish -> payment serve -> verify-preview` as the current
  hosted-preview proof, not as a multi-tenant hosting claim

## What this path assumes

This checkout already includes:

- `.codex-plugin/plugin.json`
- `skills/`
- `pnpm codex:plugin:doctor`
- `pnpm codex:plugin:install-local`

The helper wiring targets the default personal marketplace file:

```text
~/.agents/plugins/marketplace.json
```

and the default personal source path:

```text
~/plugins/zk-agent-cli
```

## Short local flow

1. Inspect the current local state:

```bash
pnpm codex:plugin:doctor
```

2. Wire the local checkout into the default personal marketplace:

```bash
pnpm codex:plugin:install-local
```

3. Install the plugin from Codex:

If your Codex build exposes the plugin command:

```bash
codex plugin add zk-agent-cli@personal
```

If your Codex build does not expose that top-level command, open Codex or the
desktop app, enter:

```text
/plugins
```

Then install `zk-agent-cli` from the Personal marketplace.

4. Start a new Codex session before testing the installed plugin.

## First proof after plugin install

Once the plugin is installed, use the same first proof as the normal CLI path:

```bash
zk-agent setup
zk-agent start
zk-agent wallet create --await-local
zk-agent next
zk-agent pay --wallet main --to <address> --amount <amount>
```

After that first successful pay:

- use `zk-agent suite` when the question is broader than one send
- use
  `zk-agent submit -> zk-agent payment next --request-id <id> -> zk-agent approval --request-id <id> -> zk-agent workspace -> zk-agent handoff --request-id <id> -> zk-agent feed`
  when the question is specifically Agent Pay
- use
  `zk-agent payment publish -> zk-agent payment serve -> zk-agent payment verify-preview`
  when you want the current public hosted-preview proof

## What the helper changes

`pnpm codex:plugin:install-local` creates or updates:

- a Personal marketplace entry for `zk-agent-cli`
- a symlink from `~/plugins/zk-agent-cli` to this local checkout

After install, Codex usually caches the installed plugin under a personal cache
path such as:

```text
~/.codex/plugins/cache/personal/zk-agent-cli/<installed-version>
```

and reports the installed source as:

```text
~/plugins/zk-agent-cli
```

## What `codex:plugin:doctor` checks

- Codex availability on `PATH`
- `codex --version`
- whether `codex plugin --help` succeeds
- whether `.codex-plugin/plugin.json` exists and matches `zk-agent-cli`
- whether `~/.agents/plugins/marketplace.json` already contains the expected
  local entry
- whether `~/plugins/zk-agent-cli` already points at this local checkout

## Compatibility note

Do not assume every Codex build exposes the same install surface. Older builds
may not expose the `codex plugin` top-level subcommand even when newer builds
do. When that command is missing, use `/plugins` after the marketplace wiring
step instead of guessing hidden flags.

It intentionally fails when `~/plugins/zk-agent-cli` already exists but points
at a different directory. Fix that mismatch deliberately instead of letting the
helper silently overwrite another local plugin source.
