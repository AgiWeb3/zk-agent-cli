# MCP Client Onboarding

Use this document when the question is:

- how to connect `zk-agent-cli` to a real MCP-capable host runtime
- which startup mode to choose for `npx`, global install, or local checkout
- how to verify that the host is talking to the packaged MCP server instead of
  scraping CLI text

Do not use this document as the first-run product path for ordinary CLI users.
For that, use:

- [README.md](../README.md)
- [packages/zk-agent-cli/README.md](../packages/zk-agent-cli/README.md)
- [skills/QUICKSTART.md](../skills/QUICKSTART.md)

## Scope

This repo exposes one packaged MCP stdio entrypoint:

```bash
npx zk-agent-cli mcp
```

Current boundary:

- the MCP surface is built on top of `packages/agent-tools`
- it exposes the standard zk-agent tool catalog plus
  `zkAgentRecommendedSequence`
- it is the right surface when the host already speaks MCP
- it is not the shell JSON contract; shell automation should still use
  `zk-agent --json ...` or `zk-agent --format json ...`

## Choose One Launch Mode

Use the launcher that matches how the host should start the tool.

### 1. One-shot evaluation

Use this when you want the host to fetch the package on demand:

```bash
npx zk-agent-cli mcp --print-config npx
```

Expected output:

```json
{
  "transport": "stdio",
  "command": "npx",
  "args": ["zk-agent-cli", "mcp"]
}
```

Use this mode when:

- you are validating the packaged npm surface quickly
- you do not want a persistent global install yet

Tradeoff:

- the host depends on `npx` and package resolution at startup time

### 2. Global install

Use this after:

```bash
npm install -g zk-agent-cli
```

Then print the host block:

```bash
zk-agent mcp --print-config global
```

Expected output:

```json
{
  "transport": "stdio",
  "command": "zk-agent",
  "args": ["mcp"]
}
```

Use this mode when:

- the host should start fast from a stable machine install
- you want the shortest runtime command on the local machine

### 3. Local checkout

Use this when the host should run against the current repo checkout instead of
the published package:

```bash
pnpm zk-agent mcp --print-config workspace
```

Expected output:

```json
{
  "transport": "stdio",
  "command": "pnpm",
  "args": ["zk-agent", "mcp"],
  "cwd": "<absolute-path-to-zk-agent-cli-checkout>"
}
```

Important rule:

- replace `cwd` with the absolute path to the repo root before pasting the
  block into the host
- `pnpm zk-agent mcp` only works when the host starts from that checkout

## Paste Into the Host

Different MCP-capable hosts expose different config files or UI panels, and
those host-specific paths can drift. Keep the repo guidance stable:

1. choose one of the three launch modes above
2. run `zk-agent mcp --print-config ...`
3. paste the resulting `command` / `args` block into the host's stdio MCP
   server configuration
4. if the host supports `cwd`, set it only for the `workspace` launcher

What the host should ultimately run is always one of:

```bash
npx zk-agent-cli mcp
zk-agent mcp
pnpm zk-agent mcp
```

## Verify the Connection

Do not stop at "the server starts." Verify that the host sees the real
tool-backed surface.

Expected signs of success:

- the host shows tools from the zk-agent catalog
- `workflowPayTool` is present
- `zkAgentRecommendedSequence` is present

Recommended first verification question in the host:

- ask it to list available tools
- or ask it to call `zkAgentRecommendedSequence`

The expected shape is:

- the host receives a structured tool result
- the result includes the staged operator path summary rather than shell prose

## When To Use MCP vs CLI JSON vs Codex Plugin

Use MCP when:

- the client already speaks MCP
- you want tool calls and structured tool inputs

Use CLI JSON when:

- the integration shells out to commands directly
- you want the stable shell contract from
  [10-operator-json-contract.md](./10-operator-json-contract.md)

Use the Codex plugin path when:

- the question is specifically about loading this repo as a native Codex
  plugin
- you need the local plugin workflow from
  [15-codex-plugin-onboarding.md](./15-codex-plugin-onboarding.md)

## Troubleshooting

### The host starts the server but no tools appear

Check:

- the host is configured for stdio MCP, not a shell output parser
- the command really ends with `mcp`
- the host can see `npx`, `zk-agent`, or `pnpm` on `PATH`

### `workspace` mode does not start

Check:

- `cwd` points to the repo root
- `pnpm zk-agent --help` works from that directory

### The host can start MCP but onchain flows fail later

That is usually not an MCP problem. Check the normal runtime prerequisites:

- local config under `~/.zk-agent/`
- connector URL / relay path if approval is required
- RPC environment variables before live reads or broadcasts

## Current Product Rule

Keep the onboarding claim narrow:

- one packaged MCP stdio entrypoint works
- it is tool-backed and local-first
- it can be registered by copying a generated stdio config block

Do not claim:

- host-specific UI paths are stable across every client
- framework adapters already exist for every MCP host
- the MCP layer replaces the shell JSON contract
