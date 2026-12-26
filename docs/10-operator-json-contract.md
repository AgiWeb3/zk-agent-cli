# Operator JSON Contract

This document only describes the machine-readable outputs that are already
implemented, already covered by tests, and intended for operators or agent
harnesses.

Do not use this document as the public product story or first-run guide. For
that, use:

- [README.md](../README.md)
- [packages/zk-agent-cli/README.md](../packages/zk-agent-cli/README.md)
- [skills/QUICKSTART.md](../skills/QUICKSTART.md)
- [20-agent-pay-demo-narrative.md](./20-agent-pay-demo-narrative.md)

Use this document only when the question is:

- which JSON fields are intentionally stable
- which follow-up command surfaces are part of the machine contract
- whether a change would break an operator or agent-harness integration

The goal is not to restate every JSON payload field by field. The goal is to
stabilize the most important contracts on the default product path.

## Shell vs MCP

There are now two machine-facing integration surfaces, and they should not be
confused:

- shell integrations:
  `zk-agent --json ...` or `zk-agent --format json ...`
- MCP integrations:
  `npx zk-agent-cli mcp`

Current rule:

- this document defines the stable shell JSON contract
- the MCP surface is intentionally separate and is backed by
  `packages/agent-tools`, not by scraping CLI stdout
- if a caller already speaks MCP, prefer `mcp`
- if a caller shells out to the CLI, prefer `--json` or `--format json`

## Compatibility Boundary

This document is now the source of truth for the frozen machine-readable
operator contract on the default product path.

On the current stable line, the intentionally frozen compatibility boundary is:

- `onboardingSummary`
- `workflowEntrySummary`
- `walletApprovalSummary`
- `suiteHandoffSummary`
- documented next-step command surfaces carried through:
  `recommendedCommands`, `nextAction`, `afterApproval`, and
  `afterApprovalStatus`

This boundary is intentionally narrower than "every JSON field emitted by the
CLI". Fields and command surfaces that are not documented here as current
stable contract are not frozen by default.

Current practical rule on the stable line:

- treat this file as the source of truth for machine consumers
- do not pull public marketing or onboarding wording from this file
- keep stable-line machine-contract changes low-drift unless the current
  release notes explicitly widen the machine-facing contract

### Change policy

For the frozen contract set above:

1. Removing, renaming, or repurposing a documented stable field is a breaking
   change.
2. Changing the meaning or command shape of a documented stable follow-up
   command is a breaking change.
3. New fields may be added only when they are optional for existing callers,
   documented in this file, and covered by the same change's validation/tests.
4. If a breaking change is still required during the current stable line, it must be called out
   explicitly in release notes and updated across docs/tests in the same
   changeset.

## Scope

The following outputs should currently be treated as the default operator
contract:

- `zk-agent setup`
- `zk-agent defaults`
- `zk-agent assets`
- `zk-agent balances --owned-tokens`
- `zk-agent tokens`
- `zk-agent resolve-token`
- `zk-agent doctor`
- `zk-agent next`
- `zk-agent relay serve`
- `zk-agent relay inspect`
- `zk-agent wallet next`
- `zk-agent wallet create --relay-url <url>`
- `zk-agent wallet reapprove --name <name> --relay-url <url>`
- `zk-agent wallet request relay-publish`
- `zk-agent wallet request relay-status`
- `zk-agent workflow plan`
- `zk-agent workflow start`
- `zk-agent workflow auto`
- `zk-agent workflow status`
- `zk-agent workflow next`
- `zk-agent workflow run`
- `zk-agent workflow resume`
- `zk-agent workflow list|show|update|delete`
- `zk-agent agent status|show`
- `pnpm smoke:operator-path`
- `pnpm smoke:product-path`
- `pnpm smoke:paymaster-success`
- `pnpm tool:run -- --list`

## Shared fields

### `ok`

All of these surfaces return top-level `ok: true|false`.

### `agentProfile`

Surfaces on the default operator path now return a summary of the local agent
identity state.

Field shape:

```json
{
  "profileExists": true,
  "status": "present",
  "agentId": "sed-operator",
  "name": "SED Operator",
  "activeWalletName": "main",
  "linkedWalletName": "main",
  "walletRelation": "linked-active-wallet",
  "tagCount": 1,
  "capabilityCount": 1,
  "metadataKeyCount": 1
}
```

Current stable semantics:

- `profileExists`
  Whether local `~/.zk-agent/agent/profile.json` exists.
- `status`
  Currently only `missing` or `present`.
- `walletRelation`
  Current stable values:
  - `missing`
  - `unlinked`
  - `linked-active-wallet`
  - `linked-other-wallet`

### `agentFollowup`

This is the local agent-identity follow-up companion to `agentProfile`. It is
not mixed into workflow or wallet execution follow-ups.

Field shape:

```json
{
  "status": "zk-agent agent status --wallet main",
  "show": "zk-agent agent show",
  "set": "zk-agent agent set --name <name> --wallet main",
  "linkWallet": "zk-agent agent set --wallet main",
  "nextAction": "zk-agent agent show"
}
```

Notes:

- `show`, `set`, and `linkWallet` appear selectively depending on context.
- `nextAction` is the default recommendation within this follow-up set.
- `agentFollowup` does not replace `recommendedCommands`; it only describes the
  local agent-identity dimension.

### `onboardingSummary`

`setup`, `doctor`, and top-level `next` now return the same compressed
onboarding contract so callers do not need to reverse-parse help text or
stage-specific prose.

Current stable fields:

- `stage`
- `baseline`
- `localOnly`
- `configExists`
- `walletExists`
- `approvalReady`
- `localExecutionKeyStored`
- `defaultChain`
- `connectorUrl`
- `relayUrl`
- `nextAction`
- `notes`

Current stable `stage` values:

- `setup`
- `wallet-bootstrap`
- `wallet-recovery`
- `wallet-ready`
- `workflow`

Current stable `baseline` values:

- `local-first`

Current semantics:

- `localOnly = true`
  The current recommendation is purely local-state driven and does not require
  live RPC inspection.
- `localOnly = false`
  The current recommendation depends on the live wallet/workflow path rather
  than just stored setup state.

### `recommendedPaths`

`setup`, `doctor`, and top-level `next` can now optionally return
`recommendedPaths` when the current guidance is still on an onboarding or
recovery path.

Current stable fields:

- `local`
- `remoteBrowser`

Current semantics:

- `local`
  Ordered commands for the canonical local-first path from the current scope.
- `remoteBrowser`
  Ordered commands for the remote-browser variant of that same path. This is
  omitted when no distinct remote-browser variant is relevant from the current
  scope.

### `relayApprovalPaths`

`relay serve` and `relay inspect` can now optionally return
`relayApprovalPaths` when the relay advertised enough compatibility to build
the relay-backed wallet approval path.

Current stable fields:

- `createWallet`
- `reapproveWallet`

Current semantics:

- `createWallet`
  Ordered commands for the relay-backed fresh-wallet path from the current
  relay surface.
- `reapproveWallet`
  Ordered commands for the relay-backed wallet-reapproval path from the
  current relay surface.

## `zk-agent setup`

`zk-agent setup` writes the first-run local defaults and returns the
same onboarding contract used by the rest of the canonical path.

Current stable top-level fields:

- `ok`
- `config`
- `onboardingSummary`
- `recommendedPaths`
- `recommendedCommands`
- `message`
  Present when config already exists and setup did not overwrite it.

Current stable `config` fields:

- `defaultChain`
- `connectorUrl`
- `provider`
- `createdAt`
- `updatedAt`

Current workspace defaults for a fresh local setup:

- `defaultChain = "zksync-era-testnet"`
- `connectorUrl = "http://localhost:4444"`

Key fields:

```json
{
  "ok": true,
  "config": {
    "defaultChain": "zksync-era-testnet",
    "connectorUrl": "http://localhost:4444",
    "provider": "zksync-sso"
  },
  "onboardingSummary": {
    "stage": "wallet-bootstrap",
    "baseline": "local-first",
    "localOnly": true,
    "configExists": true,
    "walletExists": null,
    "approvalReady": null,
    "localExecutionKeyStored": null,
    "defaultChain": "zksync-era-testnet",
    "connectorUrl": "http://localhost:4444",
    "relayUrl": null,
    "nextAction": "zk-agent next"
  },
  "recommendedPaths": {
    "local": [
      "zk-agent setup",
      "zk-agent next",
      "zk-agent wallet create --await-local",
      "zk-agent next"
    ],
    "remoteBrowser": [
      "zk-agent setup",
      "zk-agent next",
      "zk-agent relay inspect --relay-url <url>",
      "zk-agent wallet create --relay-url <url> --wait-relay --prompt-code",
      "zk-agent next"
    ]
  },
  "recommendedCommands": {
    "next": "zk-agent next",
    "inspectDefaults": "zk-agent defaults",
    "createWallet": "zk-agent wallet create --await-local",
    "relayInspect": "zk-agent relay inspect --relay-url <url>",
    "createWalletRemote": "zk-agent wallet create --relay-url <url> --wait-relay --prompt-code",
    "afterWalletApproval": "zk-agent next"
  }
}
```

## `zk-agent doctor`

Network note (2026-12-24 workspace): fresh setup defaults to 312. The following
stored-config/wallet examples deliberately retain legacy `zksync-sepolia` / 300
and its token fixtures. Existing config is not rewritten. Their suite handoff now
carries `--chain zksync-sepolia` explicitly; new default-312 handoffs may omit it.
These are local JSON shapes, not current-chain execution acceptance.
See [312 migration](./30-era-testnet-312.md).

`zk-agent doctor` is the local-only onboarding and wallet-recovery diagnostic.
It inspects saved config, wallet approval metadata, local signer readiness,
and the shortest next command without requiring live RPC reads. Passing
`--relay-url` only makes remote approval fallback commands concrete; it does
not turn `doctor` into a live relay probe.

Current stable top-level fields:

- `ok`
- `scope`
- `walletName`
- `config`
- `wallet`
- `productEntrySummary`
- `onboardingSummary`
- `summary`
- `suiteHandoffSummary`
  appears when local readiness is clear enough that `doctor` can expose the
  broader post-flagship `suite` surface without changing its own local-only
  nextAction
- `agentProfile`
- `agentFollowup`
- `nextAction`
- `recommendedPaths`
- `recommendedCommands`

Current stable `scope` values:

- `setup`
- `wallet-bootstrap`
- `wallet-recovery`
- `wallet-ready`

Current stable `config` fields:

- `exists`
- when present:
  - `defaultChain`
  - `connectorUrl`
  - `provider`

Current stable `wallet` fields when present:

- `exists`
- `walletName`
- `walletAddress`
- `chain`
- `chainId`
- `accountKind`
- `smartAccountProfileId`
- `syncedAt`
- `approvalReady`
- `localExecutionKeyStored`
- `legacySessionKeyStored`
- `signerType`
- `signerAddress`
- `signerSource`

Current stable `summary` fields:

- `stage`
- `configExists`
- `walletExists`
- `approvalReady`
- `localExecutionKeyStored`
- `relayUrl`
- `nextAction`
- `localOnly`
- `notes`

`onboardingSummary` uses the shared onboarding field set documented above.
On `doctor`, its values are always local-state driven.

`productEntrySummary` uses the same stable field set documented on
`zk-agent next`, but on `doctor` it remains local-only and never skips ahead to
live workflow routing by itself.

### `scope = "setup"`

This means local config is missing.

Key fields:

```json
{
  "scope": "setup",
  "walletName": "main",
  "config": {
    "exists": false
  },
  "wallet": null,
  "productEntrySummary": {
    "view": "product-entry",
    "currentSurface": "doctor",
    "stage": "setup",
    "category": "bootstrap",
    "recommendedMode": "local-first",
    "nextSurface": "setup",
    "nextAction": "zk-agent setup",
    "suiteAvailable": false
  },
  "onboardingSummary": {
    "stage": "setup",
    "baseline": "local-first",
    "localOnly": true,
    "configExists": false,
    "walletExists": false,
    "approvalReady": null,
    "localExecutionKeyStored": null,
    "defaultChain": null,
    "connectorUrl": null,
    "relayUrl": null,
    "nextAction": "zk-agent setup"
  },
  "summary": {
    "stage": "setup",
    "configExists": false,
    "walletExists": false,
    "approvalReady": null,
    "localExecutionKeyStored": null,
    "relayUrl": null,
    "nextAction": "zk-agent setup",
    "localOnly": true
  },
  "nextAction": "zk-agent setup",
  "recommendedPaths": {
    "local": [
      "zk-agent setup",
      "zk-agent next",
      "zk-agent wallet create --await-local",
      "zk-agent next"
    ],
    "remoteBrowser": [
      "zk-agent setup",
      "zk-agent next",
      "zk-agent relay inspect --relay-url <url>",
      "zk-agent wallet create --relay-url <url> --wait-relay --prompt-code",
      "zk-agent next"
    ]
  },
  "recommendedCommands": {
    "setup": "zk-agent setup",
    "next": "zk-agent next",
    "inspectDefaults": "zk-agent defaults"
  }
}
```

### `scope = "wallet-bootstrap"`

This means local config exists, but the target wallet does not.

Key fields:

```json
{
  "scope": "wallet-bootstrap",
  "walletName": "main",
  "config": {
    "exists": true,
    "defaultChain": "zksync-sepolia",
    "connectorUrl": "http://localhost:4444",
    "provider": "zksync-sso"
  },
  "wallet": null,
  "onboardingSummary": {
    "stage": "wallet-bootstrap",
    "baseline": "local-first",
    "localOnly": true,
    "configExists": true,
    "walletExists": false,
    "approvalReady": null,
    "localExecutionKeyStored": null,
    "defaultChain": "zksync-sepolia",
    "connectorUrl": "http://localhost:4444",
    "relayUrl": "https://relay.example.com",
    "nextAction": "zk-agent wallet create --await-local"
  },
  "summary": {
    "stage": "wallet-bootstrap",
    "configExists": true,
    "walletExists": false,
    "approvalReady": null,
    "localExecutionKeyStored": null,
    "relayUrl": "https://relay.example.com",
    "nextAction": "zk-agent wallet create --await-local",
    "localOnly": true
  },
  "nextAction": "zk-agent wallet create --await-local",
  "recommendedPaths": {
    "local": [
      "zk-agent wallet create --await-local",
      "zk-agent next"
    ],
    "remoteBrowser": [
      "zk-agent relay inspect --relay-url https://relay.example.com",
      "zk-agent wallet create --relay-url https://relay.example.com --wait-relay --prompt-code",
      "zk-agent next"
    ]
  },
  "recommendedCommands": {
    "next": "zk-agent next",
    "inspectDefaults": "zk-agent defaults",
    "createWallet": "zk-agent wallet create --await-local",
    "relayInspect": "zk-agent relay inspect --relay-url https://relay.example.com",
    "createWalletRemote": "zk-agent wallet create --relay-url https://relay.example.com --wait-relay --prompt-code"
  }
}
```

### `scope = "wallet-recovery"`

This means a saved wallet exists, but approval metadata or local signer
readiness is incomplete.

Key fields when approval metadata is missing:

```json
{
  "scope": "wallet-recovery",
  "walletName": "main",
  "wallet": {
    "exists": true,
    "walletName": "main",
    "approvalReady": false,
    "localExecutionKeyStored": false
  },
  "summary": {
    "stage": "wallet-recovery",
    "configExists": true,
    "walletExists": true,
    "approvalReady": false,
    "localExecutionKeyStored": false,
    "relayUrl": "https://relay.example.com",
    "nextAction": "zk-agent wallet reapprove --name main --await-local",
    "localOnly": true
  },
  "nextAction": "zk-agent wallet reapprove --name main --await-local",
  "recommendedCommands": {
    "next": "zk-agent next",
    "walletStatus": "zk-agent wallet status --name main",
    "walletNext": "zk-agent wallet next --name main",
    "signerShow": "zk-agent wallet signer show --name main",
    "relayInspect": "zk-agent relay inspect --relay-url https://relay.example.com",
    "reapproveRemote": "zk-agent wallet reapprove --name main --relay-url https://relay.example.com --wait-relay --prompt-code",
    "reapprove": "zk-agent wallet reapprove --name main --await-local"
  }
}
```

When approval metadata is present but the local execution signer is missing,
`nextAction` changes to
`zk-agent wallet signer attach --name main --private-key <hex>`, and
`recommendedCommands` also includes:

- `attachSigner`
- `reapprove`

### `scope = "wallet-ready"`

This means config, approval metadata, and local execution signer state are all
present locally.

Key fields:

```json
{
  "scope": "wallet-ready",
  "walletName": "main",
  "productEntrySummary": {
    "view": "product-entry",
    "currentSurface": "doctor",
    "stage": "wallet-ready",
    "category": "operate",
    "recommendedMode": "local-first",
    "nextSurface": "next",
    "nextAction": "zk-agent next",
    "suiteAvailable": true
  },
  "summary": {
    "stage": "wallet-ready",
    "configExists": true,
    "walletExists": true,
    "approvalReady": true,
    "localExecutionKeyStored": true,
    "relayUrl": null,
    "nextAction": "zk-agent next",
    "localOnly": true
  },
  "suiteHandoffSummary": {
    "currentSurface": "doctor",
    "recommendedNow": true,
    "command": "zk-agent suite --chain zksync-sepolia",
    "paymentCommand": "zk-agent payment submit --wallet main --to <address> --amount <amount>",
    "paymentUseWhen": "Use payment when the write path is not the whole question and you need a durable local request plus follow-up, sharing, reporting, export, or approval repair around the same wallet.",
    "recommendedQuestion": {
      "id": "send-now",
      "title": "Send Now",
      "question": "I want to send native value now.",
      "journeyId": "send-value-now",
      "command": "zk-agent workflow pay --wallet main --to <address> --amount <amount>"
    },
    "recommendedJourney": {
      "id": "send-value-now",
      "title": "Send Value Now",
      "command": "zk-agent workflow pay --wallet main --to <address> --amount <amount>",
      "proofPath": [
        "zk-agent workflow pay --wallet main --to <address> --amount <amount>",
        "zk-agent workflow next --request-id <request-id>",
        "zk-agent workflow status --request-id <request-id>"
      ]
    }
  },
  "nextAction": "zk-agent next",
  "recommendedCommands": {
    "next": "zk-agent next",
    "suite": "zk-agent suite --chain zksync-sepolia",
    "walletStatus": "zk-agent wallet status --name main",
    "walletNext": "zk-agent wallet next --name main",
    "workflowPay": "zk-agent workflow pay --wallet main --to <address> --amount <amount>",
    "inspectDefaults": "zk-agent defaults"
  }
}
```

Current stable `suiteHandoffSummary` fields on this surface use the same field
set described later for top-level `zk-agent next` wallet scope.

## `zk-agent next`

`zk-agent next` is the default top-level routing contract.

### Shared fields

- `scope`
- `nextCommand`
- `productEntrySummary`
- `onboardingSummary`
- `recommendedPaths`
- `agentProfile`
- `agentFollowup`
- `recommendedCommands`

`onboardingSummary` uses the shared onboarding field set documented above.
On top-level `next`, `stage` usually stays on `setup` or `wallet-bootstrap`
when the routing decision is still purely local, and flips to
`wallet-recovery` or `wallet-ready` once the live wallet/workflow path is the
active decision boundary.

`productEntrySummary` is the compressed product-language companion to
`onboardingSummary`. It explains which product question `next` is answering
right now without forcing callers to infer that from prose or command shape.

Current stable `productEntrySummary` fields:

- `view`
- `currentSurface`
- `stage`
- `category`
- `recommendedMode`
- `nextSurface`
- `nextAction`
- `suiteAvailable`
- `note`

### `scope = "setup"`

This means local config is missing.

Key fields:

```json
{
  "scope": "setup",
  "status": "action-required",
  "nextCommand": "zk-agent setup",
  "productEntrySummary": {
    "view": "product-entry",
    "currentSurface": "next",
    "stage": "setup",
    "category": "bootstrap",
    "recommendedMode": "local-first",
    "nextSurface": "setup",
    "nextAction": "zk-agent setup",
    "suiteAvailable": false
  },
  "onboardingSummary": {
    "stage": "setup",
    "baseline": "local-first",
    "localOnly": true,
    "configExists": false,
    "walletExists": false,
    "approvalReady": null,
    "localExecutionKeyStored": null,
    "defaultChain": null,
    "connectorUrl": null,
    "relayUrl": null,
    "nextAction": "zk-agent setup"
  },
  "recommendedPaths": {
    "local": [
      "zk-agent setup",
      "zk-agent next",
      "zk-agent wallet create --await-local",
      "zk-agent next"
    ],
    "remoteBrowser": [
      "zk-agent setup",
      "zk-agent next",
      "zk-agent relay inspect --relay-url <url>",
      "zk-agent wallet create --relay-url <url> --wait-relay --prompt-code",
      "zk-agent next"
    ]
  },
  "recommendedCommands": {
    "setup": "zk-agent setup",
    "afterSetup": "zk-agent next",
    "inspectDefaults": "zk-agent defaults"
  }
}
```

### `scope = "wallet-bootstrap"`

This means config exists, but the target wallet does not.

Key fields:

```json
{
  "scope": "wallet-bootstrap",
  "walletName": "main",
  "nextCommand": "zk-agent wallet create --await-local",
  "productEntrySummary": {
    "view": "product-entry",
    "currentSurface": "next",
    "stage": "wallet-bootstrap",
    "category": "bootstrap",
    "recommendedMode": "local-first",
    "nextSurface": "wallet",
    "nextAction": "zk-agent wallet create --await-local",
    "suiteAvailable": false
  },
  "onboardingSummary": {
    "stage": "wallet-bootstrap",
    "baseline": "local-first",
    "localOnly": true,
    "configExists": true,
    "walletExists": false,
    "approvalReady": null,
    "localExecutionKeyStored": null,
    "defaultChain": "zksync-sepolia",
    "connectorUrl": "http://localhost:4444",
    "relayUrl": null,
    "nextAction": "zk-agent wallet create --await-local"
  },
  "recommendedPaths": {
    "local": [
      "zk-agent wallet create --await-local",
      "zk-agent next"
    ],
    "remoteBrowser": [
      "zk-agent relay inspect --relay-url <url>",
      "zk-agent wallet create --relay-url <url> --wait-relay --prompt-code",
      "zk-agent next"
    ]
  },
  "recommendedCommands": {
    "createWallet": "zk-agent wallet create --await-local",
    "relayInspect": "zk-agent relay inspect --relay-url <url>",
    "createWalletRemote": "zk-agent wallet create --relay-url <url> --wait-relay --prompt-code",
    "afterApproval": "zk-agent next",
    "inspectDefaults": "zk-agent defaults"
  }
}
```

### `scope = "wallet"`

This means a local wallet record already exists and the recommended next step
is now at the wallet or workflow layer.

When the wallet is writable and there is no narrower blocker, the default
flagship next step now points to `workflow pay`, while `workflowAuto` remains
available for broader multi-intent guided execution.

When that flagship path stays on the default approval-based paymaster mode, the
same wallet-scope follow-up contract also surfaces the paymaster fee-token
recovery commands directly instead of forcing the operator back into generic
token discovery.

Key fields:

```json
{
  "scope": "wallet",
  "walletName": "main",
  "productEntrySummary": {
    "view": "product-entry",
    "currentSurface": "next",
    "stage": "wallet-ready",
    "category": "operate",
    "recommendedMode": "local-first",
    "nextSurface": "workflow",
    "nextAction": "zk-agent workflow pay --wallet main --to <address> --amount <amount>",
    "suiteAvailable": true
  },
  "inspection": { "...": "wallet inspection payload" },
  "summary": { "...": "wallet next summary payload" },
  "tokenDiscoverySummary": { "...": "wallet-scope token recovery summary" },
  "suiteHandoffSummary": {
    "currentSurface": "next",
    "recommendedNow": true,
    "command": "zk-agent suite --chain zksync-sepolia",
    "paymentCommand": "zk-agent payment submit --wallet main --to <address> --amount <amount>",
    "paymentUseWhen": "Use payment when the write path is not the whole question and you need a durable local request plus follow-up, sharing, reporting, export, or approval repair around the same wallet.",
    "recommendedQuestion": {
      "id": "send-now",
      "title": "Send Now",
      "question": "I want to send native value now.",
      "journeyId": "send-value-now",
      "command": "zk-agent workflow pay --wallet main --to <address> --amount <amount>"
    },
    "recommendedJourney": {
      "id": "send-value-now",
      "title": "Send Value Now",
      "command": "zk-agent workflow pay --wallet main --to <address> --amount <amount>",
      "proofPath": [
        "zk-agent workflow pay --wallet main --to <address> --amount <amount>",
        "zk-agent workflow next --request-id <request-id>",
        "zk-agent workflow status --request-id <request-id>"
      ]
    }
  },
  "nextCommand": "zk-agent workflow pay --wallet main --to <address> --amount <amount>",
  "onboardingSummary": {
    "stage": "wallet-ready",
    "baseline": "local-first",
    "localOnly": false,
    "configExists": true,
    "walletExists": true,
    "approvalReady": true,
    "localExecutionKeyStored": true,
    "defaultChain": "zksync-sepolia",
    "connectorUrl": "http://localhost:4444",
    "relayUrl": null,
    "nextAction": "zk-agent workflow pay --wallet main --to <address> --amount <amount>"
  },
  "recommendedCommands": {
    "walletNext": "zk-agent wallet next --name main",
    "walletStatus": "zk-agent wallet status --name main",
    "suite": "zk-agent suite --chain zksync-sepolia",
    "discoverAssets": "zk-agent assets --wallet main",
    "discoverOwnedTokens": "zk-agent tokens --wallet main --owned",
    "discoverTokens": "zk-agent tokens --chain zksync-sepolia",
    "inspectToken": "zk-agent resolve-token --chain zksync-sepolia --symbol <symbol>",
    "discoverPaymasterTokens": "zk-agent tokens --chain zksync-sepolia --role paymaster-fee-token",
    "inspectPaymasterToken": "zk-agent resolve-token --chain zksync-sepolia --symbol <symbol> --role paymaster-fee-token",
    "workflowPay": "zk-agent workflow pay --wallet main --to <address> --amount <amount>",
    "workflowAuto": "zk-agent workflow auto --wallet main --intent <intent> [goal flags] --create-checkpoint --execute-when-ready",
    "nextAction": "zk-agent workflow pay --wallet main --to <address> --amount <amount>"
  }
}
```

`recommendedCommands.suite` is the stable post-flagship entrypoint from the
same wallet-ready state when the operator wants Agent Pay request work,
discovery/defaults, funding, and paymaster guidance in one packaged,
question-first surface.

`suiteHandoffSummary` is the stable boundary marker for when `next` should
hand the operator from the product-entry surface to `suite`.

Current stable `suiteHandoffSummary` fields on this surface:

- `currentSurface`
- `recommendedNow`
- `command`
- `paymentCommand`
- `paymentUseWhen`
- `recommendedQuestion`
- `recommendedJourney`
- `useWhen`
- `stayOnCurrentSurfaceWhen`
- `note`

`recommendedQuestion` is either `null` or the smallest question-first suite
entry hint with:

- `id`
- `title`
- `question`
- `journeyId`
- `command`

`recommendedJourney` is either `null` or a compressed suite-journey hint with:

- `id`
- `title`
- `command`
- `proofPath`
  appears selectively when that one recommended journey exposes a bounded
  public proof route

`paymentCommand` is the compact local-first Agent Pay ingress command for the
same wallet context.

Optional additive public-read fields may also appear on this handoff layer
without changing the stable scoped command contract:

- `publicPaymentCommand`
- `recommendedQuestion.publicCommand`
- `recommendedJourney.publicCommand`
- `recommendedJourney.publicProofPath`

When present, these mirror the same routing intent through the shorter public
shell such as top-level `pay`, `submit`, or `workspace`. Existing callers must
continue to treat them as optional.

`paymentUseWhen` explains when the caller should choose `payment` instead of
staying on the current direct execution or suite-routing surface.

When the wallet scope exposes token/discovery follow-ups, `tokenDiscoverySummary`
compresses that routing contract into:

- `walletName`
- `chain`
- `submit`
- `intent`
- `nextAction`
- `paymasterMode`
- `tokenizedIntent`
- `includesAssetDiscovery`
- `includesOwnedTokenDiscovery`
- `includesChainTokenDiscovery`
- `includesDirectTokenInspection`
- `includesPaymasterTokenDiscovery`
- `includesPaymasterTokenInspection`

### `scope = "workflow"`

This means the result is a workflow follow-up restored from `--request-id`.

Key fields:

```json
{
  "scope": "workflow",
  "requestId": "wf123456",
  "workflowRequestId": "wf123456",
  "walletName": "main",
  "nextCommand": "zk-agent workflow resume --request-id wf123456",
  "productEntrySummary": {
    "view": "product-entry",
    "currentSurface": "next",
    "stage": "workflow",
    "category": "workflow",
    "recommendedMode": "workflow-followup",
    "nextSurface": "workflow",
    "nextAction": "zk-agent workflow resume --request-id wf123456",
    "suiteAvailable": false
  },
  "summary": {
    "status": "blocked",
    "readyForGoal": false,
    "nextCommand": "zk-agent workflow resume --request-id wf123456",
    "blockingActionIds": ["reapprove"]
  },
  "tokenDiscoverySummary": { "...": "workflow-scope token recovery summary" },
  "suiteHandoffSummary": {
    "currentSurface": "workflow",
    "recommendedNow": false,
    "command": "zk-agent suite --chain zksync-sepolia",
    "paymentCommand": "zk-agent payment submit --wallet main --to <address> --amount <amount>",
    "paymentUseWhen": "Use payment when the write path is not the whole question and you need a durable local request plus follow-up, sharing, reporting, export, or approval repair around the same wallet.",
    "recommendedQuestion": null,
    "recommendedJourney": null
  },
  "result": { "...": "workflow status payload" },
  "checkpoint": { "...": "stored checkpoint payload" },
  "recommendedCommands": {
    "inspectDefaults": "zk-agent defaults",
    "list": "zk-agent workflow list",
    "show": "zk-agent workflow show --request-id wf123456",
    "status": "zk-agent workflow status --request-id wf123456",
    "next": "zk-agent workflow next --request-id wf123456",
    "resume": "zk-agent workflow resume --request-id wf123456",
    "delete": "zk-agent workflow delete --request-id wf123456",
    "walletStatus": "zk-agent wallet status --name main",
    "suite": "zk-agent suite --chain zksync-sepolia",
    "nextAction": "zk-agent workflow resume --request-id wf123456"
  }
}
```

Current stable `summary` fields on this surface:

- `status`
- `readyForGoal`
- `nextCommand`
- `blockingActionIds`
- `fundingProgress`

Current stable `recommendedCommands` fields on this surface include the stored
workflow follow-ups plus wallet and packaged post-flagship routing:

- `inspectDefaults`
- `list`
- `show`
- `status`
- `next`
- `resume`
- `delete`
- `walletStatus`
- `suite`
- `nextAction`

Current stable `suiteHandoffSummary` fields on this surface use the same field
set described above for wallet scope.

When the restored workflow intent is tokenized, `tokenDiscoverySummary` uses
the same field set described for wallet scope.

## `zk-agent wallet status|next`

`zk-agent wallet status` and `zk-agent wallet next` now share the same
machine-readable wallet-layer remediation and routing contract after local
setup and wallet bootstrap are already complete.

Current stable top-level fields:

- `ok`
- `inspection`
- `summary`
- `tokenDiscoverySummary`
- `suiteHandoffSummary`
- `recommendedCommands`

Within that set:

- `inspection`
  The detailed wallet inspection payload for approval, signer, deployment, and
  local execution readiness.
- `summary`
  The compressed wallet-remediation summary with current actions, notes, and
  the preferred wallet-layer next step.
- `recommendedCommands`
  The wallet-scoped remediation and discovery follow-up contract that can also
  point onward into the flagship workflow path.
- `suiteHandoffSummary`
  The stable wallet-layer handoff summary for when the current question should
  stay on `wallet status|next` versus move to `suite`.

The stable wallet-scoped follow-up contract now also includes `suite` as the
packaged post-flagship entrypoint when the operator wants Agent Pay request
work, discovery/defaults, funding, and paymaster guidance from the same
wallet state.

Current stable `suiteHandoffSummary` fields on this surface:

- `currentSurface`
- `recommendedNow`
- `command`
- `paymentCommand`
- `paymentUseWhen`
- `recommendedQuestion`
- `recommendedJourney`
- `useWhen`
- `stayOnCurrentSurfaceWhen`
- `note`

When the effective wallet paymaster mode is `approval-based`,
`recommendedCommands` can also include:

- `discoverPaymasterTokens`
- `inspectPaymasterToken`

When wallet-scoped discovery follow-ups are present, `tokenDiscoverySummary`
uses the same field set described for top-level `zk-agent next` wallet scope:

- `walletName`
- `chain`
- `intent`
- `nextAction`
- `paymasterMode`
- `tokenizedIntent`
- `includesAssetDiscovery`
- `includesOwnedTokenDiscovery`
- `includesChainTokenDiscovery`
- `includesDirectTokenInspection`
- `includesPaymasterTokenDiscovery`
- `includesPaymasterTokenInspection`

## `zk-agent workflow *`

### `workflow plan`

The most important fields in the current contract are:

- `agentProfile`
- `agentFollowup`
- `inspection`
- `plan`
- `workflowEntrySummary`
- `tokenDiscoverySummary`
- `recommendedCommands`

On the plan surface, `recommendedCommands` is the default container for
bridge/swap/token follow-ups. It is not the agent-identity follow-up container.

When the current intent is tokenized, `tokenDiscoverySummary` compresses the
workflow-scoped token recovery path into:

- `walletName`
- `chain`
- `intent`
- `nextAction`
- `paymasterMode`
- `tokenizedIntent`
- `includesAssetDiscovery`
- `includesOwnedTokenDiscovery`
- `includesChainTokenDiscovery`
- `includesDirectTokenInspection`
- `includesPaymasterTokenDiscovery`
- `includesPaymasterTokenInspection`

### `workflow start`

Key fields:

- `workflowRequestId`
- `checkpoint`
- `status`
- `workflowEntrySummary`
- `agentProfile`
- `agentFollowup`
- `recommendedCommands`

### `workflow auto`

This is the current default guided-execution contract.

Key fields:

- `source`
- `action`
- `summary`
- `checkpointPersisted`
- `workflowRequestId`
- `status`
- `result`
- `checkpoint`
- `walletApproval`
- `walletApprovalSummary`
- `workflowEntrySummary`
- `tokenDiscoverySummary`
- `recommendedCommands`
- `agentProfile`
- `agentFollowup`

Two follow-up groups must be distinguished here:

- `recommendedCommands`
  The next step at the current workflow/action layer.
- `agentFollowup`
  The next step at the current local agent-identity layer.

Current stable `summary` fields on workflow runtime surfaces:

- `status`
- `readyForGoal`
- `nextCommand`
- `blockingActionIds`
- `fundingProgress`

On `workflow auto|run|resume`, `summary.status` mirrors `result.stage` after a funding dispatch or goal execution, and otherwise mirrors the workflow readiness status.

`workflowEntrySummary` now provides the entrypoint-level compatibility contract
across `plan|start|auto|pay|run|status|next|resume` and the fixed-intent
workflow shortcuts.

`pay` is also exposed as a top-level public shortcut to `workflow pay`. Both
entry forms currently share the same flagship pay payload shape and
checkpoint-follow-up contract.

Current stable `workflowEntrySummary` fields:

- `entrypoint`
- `command`
- `source`
- `workflowRequestId`
- `walletName`
- `intent`
- `runtimeStatus`
- `readyForGoal`
- `walletApprovalStatus`
- `checkpointPersisted`
- `nextAction`

Current stable `entrypoint` values:

- `workflow`

Current stable `source` values:

- `input`
- `checkpoint`
- `null`

### `workflow status|next|run|resume`

These surfaces currently all include:

- `summary`
- `agentProfile`
- `agentFollowup`
- `workflowEntrySummary`
- `walletApprovalSummary`
- `tokenDiscoverySummary`
- `suiteHandoffSummary`
- `recommendedCommands`

Within that set:

- `workflow run`
  includes `result` on successful execution
- `workflow resume`
  first verifies whether the checkpoint can actually be resumed

Current stable `summary` fields on workflow runtime surfaces:

- `status`
- `readyForGoal`
- `nextCommand`
- `blockingActionIds`
- `fundingProgress`

On `workflow auto|run|resume`, `summary.status` mirrors `result.stage` after a funding dispatch or goal execution, and otherwise mirrors the workflow readiness status.

Tokenized workflow outputs should keep the same local-first recovery contract
visible:

- `discoverAssets`
- `discoverOwnedTokens`
- `discoverTokens`
- `inspectToken`
- `discoverPaymasterTokens`
- `inspectPaymasterToken`

Current stable `tokenDiscoverySummary` fields on tokenized workflow surfaces:

- `walletName`
- `chain`
- `intent`
- `nextAction`
- `paymasterMode`
- `tokenizedIntent`
- `includesAssetDiscovery`
- `includesOwnedTokenDiscovery`
- `includesChainTokenDiscovery`
- `includesDirectTokenInspection`
- `includesPaymasterTokenDiscovery`
- `includesPaymasterTokenInspection`

When the current workflow intent is not tokenized, `tokenDiscoverySummary` may
be absent.

Current stable `walletApprovalSummary` fields on workflow runtime surfaces when
wallet approval context is present:

- `status`
- `walletRequestId`
- `reusedRequest`
- `relayPublished`
- `nextAction`
- `afterApproval`
- `afterApprovalStatus`

Current stable `suiteHandoffSummary` fields on workflow runtime surfaces:

- `currentSurface`
- `recommendedNow`
- `command`
- `paymentCommand`
- `paymentUseWhen`
- `recommendedJourney`
- `useWhen`
- `stayOnCurrentSurfaceWhen`
- `note`

### `workflowEntrySummary` examples

Plan-time example:

```json
{
  "workflowEntrySummary": {
    "entrypoint": "workflow",
    "command": "plan",
    "source": "input",
    "workflowRequestId": null,
    "walletName": "main",
    "intent": "swap",
    "runtimeStatus": "blocked",
    "readyForGoal": false,
    "walletApprovalStatus": null,
    "checkpointPersisted": false,
    "nextAction": "zk-agent resolve-token --chain zksync-sepolia --symbol <symbol>"
  }
}
```

Runtime example with checkpoint follow-up:

```json
{
  "workflowEntrySummary": {
    "entrypoint": "workflow",
    "command": "next",
    "source": "checkpoint",
    "workflowRequestId": "wf-await-001",
    "walletName": "main",
    "intent": "send-native",
    "runtimeStatus": "blocked",
    "readyForGoal": false,
    "walletApprovalStatus": "relay-pending",
    "checkpointPersisted": true,
    "nextAction": "zk-agent wallet request relay-status --request-id wr-reuse-001 --relay-url http://127.0.0.1:4445"
  }
}
```

### Token-input workflow errors

When `workflow status|next|run|resume|auto` fails during token input
resolution, the error payload now also includes:

- `recommendedCommands`
- `tokenDiscoverySummary`

Current stable `tokenDiscoverySummary` fields on that error path:

- `chain`
- `queryType`
- `query`
- `roleFilter`
- `includesChainTokenDiscovery`
- `includesDirectTokenInspection`
- `workflowHelp`

### `workflow list|show|update|delete`

These checkpoint-management surfaces now also include:

- `agentProfile`
- `agentFollowup`

That keeps the agent-identity context available even when the harness moves
into checkpoint-management commands.

### Development line: unsigned-evaluation recovery (E2.1)

This additive behavior belongs to the unreleased 2.0 development line, not a
claim about the published 1.1.0 package. See the [local adapter boundary](./34-unsigned-evm-journal-adapter.md).

For an explicitly marked unsigned evaluation, `workflow recovery-plan`,
`workflowRecoveryPlanTool` (SDK/MCP), and the shared recovery function return:

- `status: "manual-review"`
- `nextActions: [{ kind: "manual", reason: "unsigned-evaluation-only", requiresApproval: true, automaticRetry: false }]`
- `execution.action.unsignedEvaluation: { kind: "evm-eip1559-unsigned-v1", unsignedTransactionHash: "0x…" }`
- no submitted `execution.txHash`; the unsigned digest is never used as one
- `paymentVerified: false`, `finality: "not-assessed"`, `resubmissionAllowed: false`

Even explicit receipt/transaction read flags do not query RPC without an original
submitted hash. A custom inspection supplying a hash for this marker is rejected.
Submission attempts return `WORKFLOW_UNSIGNED_EVALUATION_ONLY`; removing the marker
cannot repurpose the same immutable identity. No new shell or MCP write entrypoint
is introduced. Existing records without the marker retain their prior behavior.

## `zk-agent relay serve`

This is the local hosted-relay startup surface.

Current stable top-level fields:

- `ok`
- `status`
- `origin`
- `publicOrigin`
- `publicOriginSource`
- `stateBackend`
- `deploymentScope`
- `sameHostRestartPersists`
- `shareLinkBaseUrl`
- `statusApiBaseUrl`
- `publicOriginLooksLocal`
- `approvalEndpointSummary`
- `hostedReadinessSummary`
- `deploymentSummary`
- `healthUrl`
- `publicHealthUrl`
- `relayMode`
- `connectorUiAvailable`
- `hostedShareRedirectReady`
- `capabilities`
- `relayApprovalPaths`
- `recommendedCommands`
- `notes`

Current stable `hostedReadinessSummary` fields on this surface:

- `status`
- `compatible`
- `hostedApprovalReady`
- `publicOriginConfigured`
- `publicOriginLooksLocal`
- `connectorUiAvailable`
- `singleHostFileState`

Current stable `approvalEndpointSummary` fields on this surface:

- `status`
- `publicOriginConfigured`
- `publicOriginLooksLocal`
- `relayUrlMatchesPublicOrigin`
- `shareLinkBaseUrl`
- `statusApiBaseUrl`

Current stable approval-endpoint `status` values on this surface:

- `local-public-origin`
- `hosted-public-origin`

Current stable hosted-readiness `status` values on this surface:

- `ready`
- `needs-public-origin`
- `needs-connector-ui`
- `needs-public-origin-and-ui`
- `incompatible`

When present, `deploymentSummary` compresses the hosted deployment contract
into:

- `origin`
- `publicOrigin`
- `publicOriginSource`
- `shareLinkBaseUrl`
- `statusApiBaseUrl`
- `publicOriginConfigured`
- `publicOriginLooksLocal`
- `connectorUiAvailable`
- `hostedShareRedirectReady`
- `singleHostFileState`

Current stable `recommendedCommands` shape on this surface:

- `baseline`
- `inspectRelay`
- `createWallet`
- `reapproveWallet`
- `restartWithPublicOrigin`
  appears selectively when the relay is still advertising a local-only public
  origin

Current stable `relayApprovalPaths` shape on this surface:

- `createWallet`
- `reapproveWallet`

## `zk-agent relay inspect`

This is the hosted-relay compatibility and deployment-inspection surface.

Current stable top-level fields:

- `ok`
- `status`
- `relayUrl`
- `compatible`
- `origin`
- `publicOrigin`
- `publicOriginSource`
- `stateBackend`
- `deploymentScope`
- `sameHostRestartPersists`
- `shareLinkBaseUrl`
- `statusApiBaseUrl`
- `relayUrlMatchesOrigin`
- `relayUrlMatchesPublicOrigin`
- `publicOriginLooksLocal`
- `approvalEndpointSummary`
- `hostedReadinessSummary`
- `deploymentSummary`
- `connectorUiAvailable`
- `hostedShareRedirectReady`
- `capabilities`
- `relayApprovalPaths`
- `recommendedCommands`
- `notes`

Current stable `hostedReadinessSummary` fields on this surface:

- `status`
- `compatible`
- `hostedApprovalReady`
- `publicOriginConfigured`
- `publicOriginLooksLocal`
- `connectorUiAvailable`
- `singleHostFileState`

Current stable `approvalEndpointSummary` fields on this surface:

- `status`
- `publicOriginConfigured`
- `publicOriginLooksLocal`
- `relayUrlMatchesPublicOrigin`
- `shareLinkBaseUrl`
- `statusApiBaseUrl`

Current stable approval-endpoint `status` values on this surface:

- `local-public-origin`
- `hosted-public-origin`
- `hosted-public-origin-via-proxy`

Current stable hosted-readiness `status` values on this surface:

- `ready`
- `needs-public-origin`
- `needs-connector-ui`
- `needs-public-origin-and-ui`
- `incompatible`

Current stable `deploymentSummary` fields on this surface:

- `origin`
- `publicOrigin`
- `publicOriginSource`
- `shareLinkBaseUrl`
- `statusApiBaseUrl`
- `publicOriginConfigured`
- `publicOriginLooksLocal`
- `connectorUiAvailable`
- `hostedShareRedirectReady`
- `singleHostFileState`

Current stable `recommendedCommands` shape on this surface:

- `baseline`
- `createWallet`
- `reapproveWallet`
- `restartWithPublicOrigin`
  appears selectively when the relay is still advertising a local-only public
  origin

Current stable `relayApprovalPaths` shape on this surface:

- `createWallet`
- `reapproveWallet`

## `zk-agent relay baseline`

This is the packaged hosted-approval baseline surface for one relay URL.

Current stable top-level fields:

- `ok`
- `status`
- `relayUrl`
- `walletName`
- `baseline`
- `recommendedCommands`

Current stable `baseline` fields on this surface:

- `format`
- `version`
- `generatedAt`
- `relayUrl`
- `walletName`
- `mode`
- `supportLevel`
- `claim`
- `createWalletPath`
- `reapproveWalletPath`
- `createWalletProofPath`
- `reapproveWalletProofPath`
- `rehearsal`
- `inspection`
- `notes`

Current stable `claim` fields on this surface:

- `externallyReachablePublicOrigin`
- `sameOriginApprovalUi`
- `sameHostFileState`
- `hostedApprovalReady`
- `approvalEndpointStatus`
- `hostedReadinessStatus`

Current stable `supportLevel` values on this surface:

- `supported`
- `needs-fix`
- `incompatible`

Current stable `recommendedCommands` shape on this surface:

- `baseline`
- `inspect`
- `createWallet`
- `reapproveWallet`
- `walletStatus`
- `rehearsalPlan`
- `rehearsalSingleRun`
- `rehearsalRepeatedRun`

## `zk-agent wallet create --relay-url <url>`

This is the higher-level remote wallet-bootstrap publish surface.

Current stable top-level fields:

- `ok`
- `walletName`
- `requestId`
- `walletRequestId`
- `approvalUrl`
- `relay`
- `relayRecoverySummary`
- `expiresAt`
- `chain`
- `chainId`
- `accountKind`
- `paymasterMode`
- `capabilities`
- `sessionScope`
- `nextAction`
- `recommendedCommands`

Current stable `recommendedCommands` shape on this surface:

- `awaitLocal`
- `relayStatus`
- `relayApprove`
- `approve`
- `afterApproval`
- `afterApprovalStatus`

Current stable `relayRecoverySummary` fields on this surface:

- `requestId`
- `walletName`
- `relayUrl`
- `relayStatus`
- `approvalReady`
- `nextAction`
- `shareLinkBaseUrl`
- `statusApiBaseUrl`
- `recoveryMode`
- `includesStatusPoll`
- `includesApprove`
- `includesRelayInspect`
- `includesRemoteReissue`

Current stable semantics:

- `nextAction`
  Defaults to `zk-agent wallet request relay-status --request-id <id> --relay-url <url>`
  immediately after publish.
- `recommendedCommands.relayApprove`
  Preserves the lower-level manual finalize path even when the operator starts
  from the higher-level wallet-create entrypoint.

## `zk-agent wallet reapprove --name <name> --relay-url <url>`

This is the higher-level remote existing-wallet reapproval publish surface.

Current stable top-level fields:

- `ok`
- `walletRequestId`
- `wallet`
- `request`
- `relay`
- `relayRecoverySummary`
- `nextAction`
- `recommendedCommands`

Current stable `recommendedCommands` shape on this surface:

- `awaitLocal`
- `relayStatus`
- `relayApprove`
- `approve`
- `afterApproval`
- `afterApprovalStatus`

Current stable `relayRecoverySummary` fields on this surface:

- `requestId`
- `walletName`
- `relayUrl`
- `relayStatus`
- `approvalReady`
- `nextAction`
- `shareLinkBaseUrl`
- `statusApiBaseUrl`
- `recoveryMode`
- `includesStatusPoll`
- `includesApprove`
- `includesRelayInspect`
- `includesRemoteReissue`

Current stable semantics:

- `request`
  Preserves the pending reapproval request metadata that the higher-level
  entrypoint generated before relay publication.
- `nextAction`
  Defaults to `zk-agent wallet request relay-status --request-id <id> --relay-url <url>`
  immediately after publish.

## `zk-agent wallet request relay-publish`

This is the lower-level hosted relay/manual-approval publish surface.

Current stable top-level fields:

- `ok`
- `walletRequestId`
- `relay`
- `relayRecoverySummary`
- `request`
- `recommendedCommands`
- `nextAction`

Current stable `relayRecoverySummary` fields on this surface:

- `requestId`
- `walletName`
- `relayUrl`
- `relayStatus`
- `approvalReady`
- `nextAction`
- `shareLinkBaseUrl`
- `statusApiBaseUrl`
- `recoveryMode`
- `includesStatusPoll`
- `includesApprove`
- `includesRelayInspect`
- `includesRemoteReissue`

## `zk-agent wallet request relay-status`

This is the lower-level hosted relay/manual-approval status surface.

Current stable top-level fields:

- `ok`
- `walletRequestId`
- `relay`
- `relayRecoverySummary`
- `recommendedCommands`
- `nextAction`
- `note`

Current stable `relay` fields:

- `request_id`
- `status`
- `approval_ready`
- `share_url`
- `status_url`
- `approval_url`
- `expires_at`

Current stable `relayRecoverySummary` fields on this surface:

- `requestId`
- `walletName`
- `relayUrl`
- `relayStatus`
- `approvalReady`
- `nextAction`
- `shareLinkBaseUrl`
- `statusApiBaseUrl`
- `recoveryMode`
- `includesStatusPoll`
- `includesApprove`
- `includesRelayInspect`
- `includesRemoteReissue`

When `status = ready`, `nextAction` points at:

- `zk-agent wallet request approve --request-id <id> --relay-url <url> --code <code> --wait`

When `status = expired`, `nextAction` stops self-polling and instead points at
remote request reissue.

Key expired-shape example:

```json
{
  "ok": true,
  "walletRequestId": "req12345",
  "relay": {
    "request_id": "req12345",
    "status": "expired",
    "approval_ready": false,
    "share_url": "https://relay.example.com/r/req12345",
    "status_url": "https://relay.example.com/api/requests/req12345",
    "approval_url": "https://relay.example.com/r/req12345",
    "expires_at": "2026-08-10T00:05:00.000Z"
  },
  "recommendedCommands": {
    "relayInspect": "zk-agent relay inspect --relay-url https://relay.example.com",
    "reissueRemoteApproval": "zk-agent wallet reapprove --name main --relay-url https://relay.example.com --wait-relay --prompt-code"
  },
  "nextAction": "zk-agent wallet reapprove --name main --relay-url https://relay.example.com --wait-relay --prompt-code",
  "note": "Relay approval expired. Reissue the remote request. The recovery command preserves any CLI-expressible session-policy flags from the expired request."
}
```

Current stable semantics:

- `recommendedCommands.relayInspect`
  Inspect the hosted relay contract again before retrying when deployment state
  is in doubt.
- `recommendedCommands.reissueRemoteApproval`
  The default remote retry path after expiry.
- `nextAction`
  The single best executable next step for the current relay state.

The same `relayRecoverySummary` field set now also appears in:

- `wallet create --relay-url <url>`
- `wallet reapprove --name <name> --relay-url <url>`
- `wallet request relay-publish`
- `RELAY_APPROVAL_TIMEOUT` error details
- `RELAY_APPROVAL_EXPIRED` error details

## The role of `recommendedCommands`

In the current contract, `recommendedCommands` remains the main container for
action/path follow-ups.

Its contents vary by surface, but the semantics are now stable:

- executable next steps such as wallet/workflow/defaults/token-discovery
- not agent-identity-specific meaning

So the current contract layering is:

- `recommendedCommands`
  execution-path follow-ups
- `suiteHandoffSummary`
  explicit boundary guidance for when the current surface should hand off to
  `suite`
- `agentFollowup`
  local agent-identity follow-ups

## `zk-agent suite`

This is the current top-level product-surface catalog for the flagship path
plus the explicit post-flagship operator slices, including Agent Pay request
work and the current hosted approval recovery surface.

Current stable top-level fields:

- `ok`
- `summary`
- `platformLayer`
- `preflight`
  appears only when `zk-agent suite --include-onboarding` is used
- `recommendedJourney`
- `proofPaths`
- `questions`
- `journeys`
- `surfaces`
- `flagship`
- `slices`
- `recommendedCommands`

Current stable `summary` fields:

- `suiteId`
- `catalogView`
- `walletName`
- `chain`
- `stage`
- `useWhen`
- `entryModes`
- `startHereJourneyId`
- `journeyOrder`
- `surfaceOrder`
- `categoryOrder`
- `flagshipId`
- `postFlagshipSliceIds`
- `recommendedOrder`
- `nextAction`

Current stable `flagship` / `slices[]` fields:

- `category`
- `surface`
- `id`
- `title`
- `goal`
- `useWhen`
- `primaryCommand`
- `surfaceCommand`
- `supportingCommands`
- `proofPath`
  appears selectively when that entry exposes one bounded public demo route
- `skillPath`
- `smokeCommand`
  appears selectively when the slice has a bounded smoke entrypoint

Current stable `surfaceOrder` values on this surface are:

- `workflow`
- `payment`
- `discovery`
- `relay`

Current stable `surface` semantics on `flagship` / `slices[]`:

- `workflow`
  The suite is handing the operator to the workflow surface next.
- `payment`
  The suite is handing the operator to the Agent Pay request surface next.
- `discovery`
  The suite is handing the operator to the discovery/defaults surface next.
- `relay`
  The suite is handing the operator to the hosted relay recovery surface next.

`surfaceCommand` is the stable deeper-surface entrypoint that owns that suite
slice after the initial suite classification. Current examples include
`zk-agent workflow --help`, `zk-agent payment --help`,
`zk-agent defaults`, and `zk-agent relay --help`.

When present, `proofPath` is the compact public proof route for that one entry.
It is narrower than the broader `supportingCommands` list and is meant for
repeatable demos, onboarding screenshots, or wrapper-side "show me the exact
happy path" surfaces.

Current stable `surfaces[]` fields:

- `surface`
- `title`
- `useWhen`
- `command`
- `categoryIds`
- `entryIds`

Current stable top-level `platformLayer` fields:

- `stage`
- `productClaim`
- `flagshipSurface`
- `agentPaySurface`
- `agentPayExportSurface`
- `hostedRecoverySurface`
- `proofSurfaceIds`
- `hostedDirection`
- `nextMaturityTarget`
- `boundary`

`platformLayer` is the compact product-shell summary for `suite`.
Use it when the caller wants one direct answer to:

- what product stage this packaged surface represents
- which public flagship / Agent Pay / hosted-recovery routes define it today
- what the next maturity target is
- which hosted/platform boundary still remains explicit

Current stable `questions[]` fields:

- `id`
- `title`
- `question`
- `journeyId`
- `surface`
- `startCommand`
- `useWhen`

Current stable `journeys[]` fields:

- `id`
- `title`
- `operatorQuestion`
- `useWhen`
- `startCommand`
- `surface`
- `categoryIds`
- `entryIds`

Current stable `recommendedJourney` fields:

- `id`
- `title`
- `startCommand`
- `surface`
- `useWhen`
- `proofPath`
  appears selectively when the default start-here journey exposes a bounded
  public proof route

Optional additive public-read fields may also appear on this surface without
changing the stable scoped command contract:

- `questions[].publicStartCommand`
- `journeys[].publicStartCommand`
- `recommendedJourney.publicStartCommand`
- `recommendedJourney.publicProofPath`
- `proofPaths[].publicStartCommand`
- `proofPaths[].publicProofPath`
- `recommendedCommands.publicFlagship`
- `recommendedCommands.publicPayment`
- `recommendedCommands.publicApproval`
- `recommendedCommands.publicWorkspace`
- `recommendedCommands.publicHandoff`
- `recommendedCommands.publicFeed`

These optional fields expose the same routing intent through the shorter
product-facing command layer while preserving the scoped machine-readable
fields above as the stable contract.

`questions[]` is the smallest question-first routing layer on this surface.
Use it when the caller wants the shortest compact decision list before it cares
about richer journey metadata or slice ids.

`journeys[]` is the richer operator-routing layer above the raw slice catalog.
It compresses the current packaged surface into the most common questions a
public operator is actually asking while still preserving `categoryIds` and
`entryIds` for deeper routing.

`recommendedJourney` is the compressed "start here" answer on this surface.
It tells callers which journey to choose when they want one default
post-flagship entrypoint instead of reading the whole catalog first.

Current stable `proofPaths[]` fields:

- `id`
- `title`
- `journeyId`
- `surface`
- `useWhen`
- `startCommand`
- `proofPath`

`proofPaths[]` is the compact compare surface for the current three public
proof routes:

- flagship pay
- Agent Pay request follow-up
- hosted approval recovery

Current stable `journeyOrder` values on this surface are:

- `send-value-now`
- `capture-and-track-payments`
- `inspect-before-acting`
- `unstick-a-write`
- `recover-remote-approval`

Current stable `startHereJourneyId` value on this surface is:

- `send-value-now`

`surfaces[]` is the top-level deeper-surface catalog that `suite` hands off
to after its first classification pass. It compresses the current post-
flagship product surface into the stable handoff layers:

- `workflow`
- `payment`
- `discovery`
- `relay`

Current stable `recommendedCommands` shape on this surface:

- `suite`
- `flagship`
- `workflowSurface`
- `paymentSurface`
- `discoverySurface`
- `relaySurface`
- `payment`
- `discovery`
- `paymaster`
- `funding`
- `hostedApproval`
- `inspectDefaults`

Current stable suite-level category values on this surface now include:

- `operate`
- `request`
- `discover`
- `pay`
- `fund`
- `recover`

When `preflight` is present, its current stable fields are:

- `id`
- `title`
- `goal`
- `useWhen`
- `diagnosticCommand`
- `localPath`
- `remoteBrowserPath`
- `afterWalletReady`

When `zk-agent suite` is invoked with non-default `--wallet` or `--chain`
options, the stable contract preserves that context across `summary`,
`flagship`, `slices`, and `recommendedCommands`. In particular,
`recommendedCommands.suite` becomes the context-preserving rerun command for
the same packaged surface. When `--include-onboarding` is also used, that rerun
command preserves the onboarding-inclusive suite shape as well.

## `zk-agent defaults`

`zk-agent defaults` is the machine-readable defaults and discovery catalog for
the current validated product path.

Current stable top-level fields:

- `ok`
- `summary`
- `recommendedCommands`
- `defaults`
- `localTokenRegistry`
- `tokenRegistrySources`
- `tokenDirectoryChains`

### `recommendedCommands`

The current stable discovery follow-up contract is:

```json
{
  "recommendedCommands": {
    "inspectDefaults": "zk-agent defaults",
    "discoverTokens": "zk-agent tokens --chain zksync-sepolia",
    "inspectToken": "zk-agent resolve-token --chain zksync-sepolia --symbol ZKAT",
    "discoverPaymasterTokens": "zk-agent tokens --chain zksync-sepolia --role paymaster-fee-token",
    "inspectPaymasterToken": "zk-agent resolve-token --chain zksync-sepolia --symbol ZKAT --role paymaster-fee-token"
  }
}
```

Current stable semantics:

- `inspectDefaults`
  Reopen the registry/defaults catalog directly.
- `discoverTokens`
  Start the symbol-first chain token discovery path from the current primary
  chain.
- `inspectToken`
  Inspect one concrete token symbol on that same primary discovery chain.
- `discoverPaymasterTokens`
  Narrow discovery to tokens that are valid for approval-based paymaster fees.
- `inspectPaymasterToken`
  Inspect one concrete paymaster-fee-token candidate on the primary discovery
  chain.

### `summary`

The current stable `summary` fields are:

- `primaryDiscoveryChain`
- `exampleTokenSymbol`
- `paymasterFeeTokenSymbol`
- `localTokenCount`
- `tokenDirectoryChainCount`
- `tokenRegistrySources`
- `resolvedDefaults`

Example shape on the current validated Sepolia path:

```json
{
  "summary": {
    "primaryDiscoveryChain": "zksync-sepolia",
    "exampleTokenSymbol": "ZKAT",
    "paymasterFeeTokenSymbol": "ZKAT",
    "localTokenCount": 3,
    "tokenDirectoryChainCount": 0,
    "tokenRegistrySources": [
      {
        "id": "local-deployments",
        "enabled": true,
        "exists": true
      }
    ],
    "resolvedDefaults": {
      "swap": {
        "entryId": "syncswap-classic",
        "chain": "zksync-sepolia",
        "protocol": "syncswap-classic",
        "status": "validated"
      },
      "bridgeDeposit": {
        "entryId": "ethereum-sepolia-to-zksync-sepolia",
        "fromChain": "ethereum-sepolia",
        "toChain": "zksync-sepolia",
        "status": "validated"
      },
      "bridgeWithdraw": {
        "entryId": "zksync-sepolia-to-ethereum-sepolia",
        "fromChain": "zksync-sepolia",
        "toChain": "ethereum-sepolia",
        "status": "validated",
        "requiresFinalize": true
      },
      "paymasterDefault": {
        "entryId": "zksync-sepolia-approval-based-eravm",
        "chain": "zksync-sepolia",
        "mode": "approval-based",
        "status": "validated"
      },
      "paymasterByMode": {
        "none": "zksync-sepolia-no-paymaster",
        "sponsored": "zksync-sepolia-sponsored",
        "approvalBased": "zksync-sepolia-approval-based-eravm"
      }
    }
  }
}
```

Current stable semantics:

- `primaryDiscoveryChain`
  The one chain that downstream discovery flows should prefer by default.
- `exampleTokenSymbol`
  The current concrete symbol used for symbol-first discovery follow-ups.
- `paymasterFeeTokenSymbol`
  The current concrete symbol used for approval-based paymaster fee-token
  follow-ups, or `null` when no validated candidate exists.
- `localTokenCount`
  Count of locally indexed token entries shipped with the repo/runtime.
- `tokenDirectoryChainCount`
  Count of indexed token-directory chains available locally to the CLI.
- `tokenRegistrySources`
  The enabled/existing source-state summary for the merged token registry.
- `resolvedDefaults`
  The compressed swap/bridge/paymaster defaults that the flagship product path
  currently resolves to.

## `zk-agent assets`

`zk-agent assets` is the preferred single-chain asset entrypoint on the
current product path.

Current stable top-level fields:

- `ok`
- `discoverySummary`
- `recommendedCommands`
- `walletName`
- `walletAddress`
- `chain`
- `chainId`
- `balances`
- `ownedTokenRegistry`

### `recommendedCommands`

Current stable discovery follow-up shape:

```json
{
  "recommendedCommands": {
    "inspectDefaults": "zk-agent defaults",
    "discoverOwnedTokens": "zk-agent tokens --wallet main --owned",
    "discoverTokens": "zk-agent tokens --chain zksync-sepolia",
    "inspectToken": "zk-agent resolve-token --chain zksync-sepolia --symbol <symbol>"
  }
}
```

### `discoverySummary`

Current stable fields:

- `walletName`
- `chain`
- `chainId`
- `assetCount`
- `nativeAssetSymbol`
- `nativeAssetBalance`
- `ownedTokenCount`
- `primaryOwnedTokenSymbol`
- `ownedTokenSymbols`
- `ownedTokenSourceCounts`
- `ownedBridgeMappingCounts`
- `ownedRegistryRoleCounts`

Current stable semantics:

- `assetCount`
  Count of entries in the merged single-chain asset view, including native
  balance plus registry-backed owned ERC-20 balances.
- `ownedTokenCount`
  Count of owned registry-backed ERC-20 entries in the same asset view.
- `primaryOwnedTokenSymbol`
  The first concrete owned token symbol exposed by this asset view, or `null`
  when none are currently held.
- `ownedTokenSourceCounts`
  Compressed source counts for the owned ERC-20 subset.
- `ownedBridgeMappingCounts`
  Compressed shared-bridge mapping status counts for the owned ERC-20 subset.
- `ownedRegistryRoleCounts`
  Compressed defaults-registry role counts for the owned ERC-20 subset.

## `zk-agent balances --owned-tokens`

When `zk-agent balances` stays on the single-chain path and `--owned-tokens`
is enabled, it now exposes the same discovery follow-up contract as
`zk-agent assets`.

Current stable top-level fields on that path:

- `ok`
- `discoverySummary`
- `recommendedCommands`
- `walletName`
- `walletAddress`
- `chain`
- `chainId`
- `balances`
- `ownedTokenRegistry`

Current stable semantics:

- `discoverySummary`
  Same compressed single-chain owned-token summary contract as `zk-agent assets`.
- `recommendedCommands`
  Same local-first discovery follow-up contract as `zk-agent assets`.

## `zk-agent tokens`

`zk-agent tokens` is the symbol-first discovery surface for either:

- chain-scoped discoverable tokens
- wallet-scoped owned registry-backed ERC-20 tokens via `--owned`

Current stable top-level fields:

- `ok`
- `discoverySummary`
- `recommendedCommands`
- `tokenRegistrySources`
- `entries`
- `entryCount`

Additional current stable top-level fields depend on mode:

- chain discovery:
  - `chainFilter`
  - `symbol`
  - `role`
  - `source`
- owned discovery:
  - `walletName`
  - `walletAddress`
  - `ownedOnly`
  - `chainFilter`
  - `symbol`
  - `role`
  - `source`
  - `summary`
  - `probeFailureCount`
  - `probeFailures`

Important current distinction:

- `discoverySummary`
  The compressed operator-facing summary contract added by the CLI surface.
- `summary`
  On `tokens --owned`, the existing detailed owned-token probe summary from the
  underlying registry path. This is preserved and not replaced.

### `recommendedCommands`

Current stable chain-discovery shape:

```json
{
  "recommendedCommands": {
    "inspectDefaults": "zk-agent defaults",
    "discoverTokens": "zk-agent tokens --chain zksync-sepolia",
    "inspectToken": "zk-agent resolve-token --chain zksync-sepolia --symbol <symbol>"
  }
}
```

Current stable owned-token shape:

```json
{
  "recommendedCommands": {
    "inspectDefaults": "zk-agent defaults",
    "discoverAssets": "zk-agent assets --wallet main",
    "discoverTokens": "zk-agent tokens --chain zksync-sepolia",
    "inspectToken": "zk-agent resolve-token --chain zksync-sepolia --symbol <symbol>"
  }
}
```

### `discoverySummary`

Current stable fields:

- `mode`
- `walletName`
- `chainScope`
- `chainCount`
- `entryCount`
- `symbolFilter`
- `roleFilter`
- `sourceFilter`
- `primarySymbol`
- `primarySource`
- `sourceCounts`
- `roleMatchCounts`
- `currentDefaultEntryCount`
- `probeFailureCount`
- `bridgeMappingCounts`
- `tokenRegistrySources`

Current stable semantics:

- `mode`
  Currently `discoverable` or `owned-registry-erc20`.
- `chainScope`
  The active chain key when discovery is narrowed to one chain, otherwise
  `all-built-in-chains`.
- `primarySymbol`
  The first concrete symbol surfaced by the current token query, or `null`
  when the query is empty.
- `sourceCounts`
  Compressed token-source counts across the returned entries.
- `roleMatchCounts`
  Compressed defaults-registry role-match counts across the returned entries.
- `currentDefaultEntryCount`
  Count of returned entries that match at least one current validated default.
- `probeFailureCount`
  On `tokens --owned`, the count of ERC-20 probe failures; otherwise `null`.
- `bridgeMappingCounts`
  On `tokens --owned`, the compressed shared-bridge mapping status counts;
  otherwise `null`.

## `zk-agent resolve-token`

`zk-agent resolve-token` is the direct token inspection surface after the
candidate set is already known.

Current stable top-level fields:

- `ok`
- `discoverySummary`
- `recommendedCommands`
- `chainId`
- `chainKey`
- `queryType`
- `symbol`
- `address`
- `role`
- `source`
- `matchCount`
- `ambiguous`
- `primaryMatch`
- `matches`
- `tokenRegistrySources`

### `recommendedCommands`

Current stable follow-up shape:

```json
{
  "recommendedCommands": {
    "inspectDefaults": "zk-agent defaults",
    "discoverTokens": "zk-agent tokens --chain zksync-sepolia --symbol USDC"
  }
}
```

### `discoverySummary`

Current stable fields:

- `chain`
- `chainId`
- `queryType`
- `query`
- `roleFilter`
- `sourceFilter`
- `matchCount`
- `ambiguous`
- `primarySymbol`
- `primaryAddress`
- `primaryDecimals`
- `primarySource`
- `sourceCounts`
- `roleMatchCounts`
- `currentDefaultEntryCount`
- `tokenRegistrySources`

Current stable semantics:

- `query`
  The concrete symbol or address that the command inspected on the active
  chain.
- `primary*`
  The compressed identity of the preferred match when at least one match
  exists.
- `sourceCounts`
  Compressed source counts across the returned matches.
- `roleMatchCounts`
  Compressed defaults-registry role-match counts across the returned matches.
- `currentDefaultEntryCount`
  Count of returned matches that align with at least one current validated
  default.

## `zk-agent agent *`

The local operator-identity commands are also part of the machine-readable
contract.

### `agent status|show`

These surfaces currently include:

- `ok`
- `plugin`
- `profileExists`
- `profile`
- `recommendedCommands`

For `agent status`, an optional `inspectedWallet` may also be present.

Key fields:

```json
{
  "ok": true,
  "profileExists": false,
  "profile": null,
  "recommendedCommands": {
    "status": "zk-agent agent status",
    "show": "zk-agent agent show",
    "export": "zk-agent agent export",
    "import": "zk-agent agent import --payload @agent-profile.json",
    "set": "zk-agent agent set --name <name> --wallet main"
  }
}
```

Current stable semantics:

- `profileExists`
  Whether a local profile is already saved.
- `profile`
  `null` when no local profile exists; otherwise the saved local profile.
- `recommendedCommands`
  The local agent-identity follow-up set for create, inspect, export, and
  import paths.

### `agent export|set|import|clear`

These surfaces also keep `recommendedCommands` as the main follow-up
container, with command-specific payloads such as:

- `export`
  portable local profile bundle
- `profile`
  saved profile after `set` or `import`
- `removed`
  whether `clear` actually removed a saved profile

## `pnpm tool:run -- --list`

This is the current agent-tools discoverability contract.

### Top-level fields

- `ok`
- `tools`
- `recommendedSequence`

### `tools[]`

Current stable fields:

- `name`
- `description`
- `group`
- `cliCommand`
- `exampleInput`
- `operatorPathStage`
- `recommended`
- `aliasOf`

Where:

- `cliCommand`
  Gives the closest CLI-equivalent entrypoint so the tool surface stays aligned
  with the human command surface.
- `exampleInput`
  Currently covers the default operator path and most commonly used non-zero
  input tools so the harness does not have to guess input shapes. Zero-input
  or reserialization-heavy tools may omit it.
- `operatorPathStage`
  Current stable values:
  - `decide-next`
  - `acquire-session`
  - `guided-execution`
  - `funding-fallback`
  - `checkpoint-follow-up`
- `recommended`
  Currently used mainly to mark `workflowAutoTool` as the default guided
  workflow entry.
- `aliasOf`
  Currently used to express compatibility aliases explicitly, such as
  `workflowOrchestratorTool -> workflowAutoTool`.

### `recommendedSequence`

This compresses the default operator path into a machine-readable stage
sequence.

Current stable fields on each item:

- `stage`
- `summary`
- `primaryToolName`
- `toolNames`

Current stable stage order:

1. `decide-next`
2. `acquire-session`
3. `guided-execution`
4. `funding-fallback`
5. `checkpoint-follow-up`

### Current session-guardrail discoverability convention

Session-recovery tools on the default operator path now expose preset usage
through `exampleInput` instead of forcing external harnesses to infer it:

- `walletReapproveTool.exampleInput.policyPreset`
- `workflowAutoTool.exampleInput.approvalPolicyPreset`
- `workflowOrchestratorTool.exampleInput.approvalPolicyPreset`

The semantics of `approvalPolicyPreset = "intent"` are also now fixed:
derive the narrowest default session from the workflow goal.

## Smoke contract

### `smoke:operator-path`

The current `summary` is fixed to include:

- `topLevelScope`
- `topLevelNextCommand`
- `topLevelAgentProfile`
- `topLevelAgentFollowup`
- `topLevelRecommendedCommands`
- `walletNextCommand`
- `workflowAction`
- `workflowStage`
- `workflowRegistry`
- `workflowNextCommand`
- `workflowAgentProfile`
- `workflowAgentFollowup`
- `walletApprovalRecommendedCommands`
- `workflowRecommendedCommands`

The purpose of this summary is to compress "top-level routing + guided workflow
execution" into one machine-readable product-path snapshot.

### `smoke:paymaster-success`

The current `result` is fixed to include:

- `stage`
- `goalMode`
- `txHash`
- `agentProfile`
- `agentFollowup`
- `registry`
- `paymaster`
- `nextCommand`
- `recommendedCommands`
- `notes`

### `smoke:product-path`

The most important fields in the current `summary` are:

- `nextCommands`
- `followups`

`followups.<stepId>` can now include:

- `nextCommand`
- `recommendedCommands`
- `registry`
- `agentProfile`
- `agentFollowup`
- `workflowAgentProfile`
- `workflowAgentFollowup`

In other words, the aggregate smoke now preserves not only the execution path
but also the agent-identity layer.

## `zk-agent payment`

Current stable subcommands on this surface are:

- `submit`
- `dashboard`
- `feed`
- `publish`
- `queue`
- `report`
- `create`
- `list`
- `show`
- `inspect`
- `intent`
- `handoff`
- `parties`
- `describe`
- `share`
- `execution`
- `quote`
- `refresh-quote`
- `settlement`
- `reconcile`
- `history`
- `set-status`
- `remove`

### `payment submit`

Current stable top-level fields:

- `ok`
- `requestId`
- `ingress`
- `next`
- `nextCommand`
- `recommendedCommands`

`payment submit` is the compact local-first payment ingress write surface. It
accepts the same payment-intent input shape as `payment create`, persists the
request locally, and returns a smaller integration-ready contract than the raw
stored record. The returned `next` surface is already wallet-aware, so wallet
repair can win over raw execution when approval or signer readiness is still
missing.

`submit` is also exposed as a top-level public shortcut to `payment submit`.
Both entry forms currently share the same compact ingress payload shape and
follow-up contract.

Current stable `ingress` fields:

- `format`
- `version`
- `requestId`
- `walletId`
- `walletName`
- `chain`
- `chainId`
- `assetKind`
- `settlementStatus`
- `lifecycleState`
- `action`
- `surface`
- `paymasterMode`
- `submissionState`
- `ingressMode`
- `acceptedAt`
- `historyCount`
- `route`

Current stable `submissionState` values are:

- `accepted`

Current stable `ingressMode` values are:

- `local-first`

`ingress.route` reuses the same stable route shape described under
`payment next`.

### `payment create`

Current stable top-level fields:

- `ok`
- `paymentRequest`
- `executionPlan`
- `next`
- `nextCommand`
- `recommendedCommands`

`payment create` is the lower-level local record write surface. It now also
returns the wallet-aware `payment next` decision immediately so callers do not
need an extra round-trip to discover approval or signer blockers.

### `payment show` / `payment set-status`

Current stable top-level fields:

- `ok`
- `paymentRequest`
- `executionPlan`
- `next`
- `nextCommand`
- `recommendedCommands`

`payment show` and `payment set-status` both return the same wallet-aware
compact `next` route used by `payment next`, so callers can keep one read/write
loop without separately re-deriving wallet approval or signer blockers.

Current stable `paymentRequest` fields:

- `format`
- `version`
- `requestId`
- `walletId`
- `walletName`
- `walletAddress`
- `chain`
- `chainId`
- `payer`
- `payee`
- `asset`
- `description`
- `memo`
- `metadata`
- `executionPreference`
- `settlement`
- `history`
- `createdAt`
- `updatedAt`

`walletId` is the stable payer-wallet identifier for new records. Legacy local
records created before the wallet-id migration may omit it until they are
rewritten.

Current stable `paymentRequest.asset` fields:

- `kind`
- `amount`
- `symbol`
- `tokenAddress`
- `decimals`

Current stable `paymentRequest.executionPreference` fields:

- `surface`
- `paymasterMode`

Current stable `paymentRequest.settlement` fields:

- `status`
- `approvalPendingAt`
- `broadcastedAt`
- `paidAt`
- `failedAt`
- `expiredAt`
- `cancelledAt`
- `txHash`
- `note`

Current stable `paymentRequest.history[]` fields:

- `eventId`
- `type`
- `at`
- `status`
- `previousStatus`
- `txHash`
- `note`

Current stable settlement statuses on this surface are:

- `draft`
- `approval_pending`
- `ready`
- `paid`
- `failed`
- `expired`
- `cancelled`

Current stable `paymentRequest.history[].type` values on this surface are:

- `created`
- `status-updated`
- `approval-pending`
- `approval-satisfied`
- `quote-refreshed`
- `broadcasted`
- `confirmed`
- `failed`
- `expired`
- `reconciled`

Legacy local records created before history support may be auto-migrated to a
single condensed `created` event on read. New records and new status changes
append explicit history entries.

Current stable `executionPlan` fields:

- `action`
- `surface`
- `walletId`
- `walletName`
- `chain`
- `chainId`
- `paymasterMode`
- `payeeAddress`
- `asset`
- `command`

### `payment list`

Current stable top-level fields:

- `ok`
- `count`
- `filters`
- `requests`
- `recommendedCommands`

`requests[]` reuses the same stable `paymentRequest` record shape described
above.

### `payment queue`

Current stable top-level fields:

- `ok`
- `queue`
- `recommendedCommands`

`payment queue` is the first cross-request actionable Agent Pay queue surface.
It bundles a stable request parties descriptor, the current execution plan,
and the wallet-aware `next` route for each matching stored request so later
API or platform consumers can reuse one queue contract instead of re-reading
each request individually.

Current stable `queue` fields:

- `format`
- `version`
- `generatedAt`
- `filters`
- `count`
- `items`

Current stable `queue.filters` fields:

- `walletName`
- `status`
- `limit`

Current stable `queue.items[]` fields:

- `descriptor`
- `executionPlan`
- `next`

`queue.items[].descriptor` reuses the same stable descriptor shape documented
under `payment describe`.

`queue.items[].executionPlan` reuses the same stable execution-plan field set
documented under `payment create` / `payment show`.

`queue.items[].next` reuses the same wallet-aware compact route shape
documented under `payment next`.

### `payment report`

Current stable top-level fields:

- `ok`
- `report`
- `recommendedCommands`

`payment report` is the first stable local cross-request reporting surface for
Agent Pay. It aggregates filtered stored payment requests, summarizes their
current status distribution, and exposes recent activity across requests.

Current stable `report` fields:

- `format`
- `version`
- `generatedAt`
- `filters`
- `summary`
- `countsByStatus`
- `countsByLifecycle`
- `countsBySurface`
- `countsByPaymasterMode`
- `countsByNextAction`
- `countsByRouteKind`
- `wallets`
- `requests`
- `recentActivity`

Current stable `report.filters` fields:

- `walletName`
- `status`
- `recentActivityLimit`

Current stable `report.summary` fields:

- `totalRequests`
- `distinctWalletCount`
- `openRequests`
- `blockedRequests`
- `completedRequests`
- `failedRequests`
- `expiredRequests`
- `cancelledRequests`
- `historyEventCount`
- `latestActivityAt`

Current stable `report.requests[]` fields:

- `requestId`
- `walletId`
- `walletName`
- `chain`
- `chainId`
- `assetKind`
- `amount`
- `symbol`
- `payeeAddress`
- `settlementStatus`
- `lifecycleState`
- `action`
- `surface`
- `paymasterMode`
- `nextAction`
- `routeKind`
- `updatedAt`
- `historyCount`

Current stable `report.recentActivity[]` fields:

- `requestId`
- `walletId`
- `walletName`
- `chain`
- `chainId`
- `action`
- `surface`
- `eventId`
- `type`
- `at`
- `status`
- `previousStatus`
- `txHash`
- `note`

Current stable `report.countsByNextAction[]` fields:

- `recommendedAction`
- `count`

Current stable `report.countsByRouteKind[]` fields:

- `routeKind`
- `count`

Current stable `report.wallets[]` fields:

- `walletId`
- `walletName`
- `chain`
- `chainId`
- `requestCount`
- `openRequests`
- `blockedRequests`
- `completedRequests`
- `failedRequests`
- `expiredRequests`
- `cancelledRequests`
- `latestUpdatedAt`
- `latestActivityAt`
- `countsByNextAction`
- `countsByRouteKind`

`payment report` now reuses the wallet-aware next-route overlay from the stored
payment service layer, so `report.requests[].nextAction`,
`report.requests[].routeKind`, and the corresponding count arrays describe the
real next-step distribution after wallet approval and signer blockers are
applied, not only the raw settlement lifecycle.

### `payment workspace`

Current stable top-level fields:

- `ok`
- `productLayer`
- `integrationLayer`
- `workspace`
- `recommendedCommands`

`payment workspace` is the product-style cross-request Agent Pay surface. It
packages the current local report, dashboard summary, wallet-aware queue, and
integration-ready feed into one stable runtime contract so callers do not need
to stitch those slices together manually.

`workspace` is the top-level public shortcut to that same surface. The scoped
and top-level forms share the same JSON payload shape.

It is also the current packaged Agent Pay workbench surface. The stable
recommended route into that workbench remains:

- `submit -> payment next -> approval -> workspace -> handoff -> feed`

Current stable `workspace` fields:

- `format`
- `version`
- `generatedAt`
- `source`
- `filters`
- `summary`
- `report`
- `dashboard`
- `feed`
- `queue`

Current stable `productLayer` fields on this surface:

- `stage`
- `publicShell`
- `productClaim`
- `surfaceRole`
- `platformDirection`
- `boundary`

Current stable `integrationLayer` fields on this surface:

- `stage`
- `currentMode`
- `currentProof`
- `workbenchSurface`
- `singleRequestSurface`
- `batchSurface`
- `publishSurface`
- `serveSurface`
- `nextHostedStep`
- `boundary`

Current stable `workspace.filters` fields:

- `walletName`
- `status`
- `recentActivityLimit`
- `queueLimit`
- `walletLimit`
- `feedLimit`

Current stable `workspace.summary` fields:

- `totalRequests`
- `distinctWalletCount`
- `actionableRequests`
- `readyToExecuteRequests`
- `approvalBlockedRequests`
- `signerBlockedRequests`
- `walletLinkBlockedRequests`
- `awaitingConfirmationRequests`
- `retryableRequests`
- `queuedRequests`
- `feedItems`
- `recentActivityCount`
- `latestActivityAt`

Current stable `recommendedCommands` fields on this surface:

- `submit`
- `next`
- `approval`
- `workspace`
- `dashboard`
- `feed`
- `queue`
- `report`
- `handoff`

### `payment dashboard`

Current stable top-level fields:

- `ok`
- `dashboard`
- `recommendedCommands`

`payment dashboard` is the dashboard slice inside the broader `payment
workspace` surface. It keeps the compact runtime summary stable for callers
that only want the dashboard view without the full workspace bundle.

Current stable `dashboard` fields:

- `format`
- `version`
- `generatedAt`
- `filters`
- `summary`
- `wallets`
- `queue`
- `recentActivity`

Current stable `dashboard.filters` fields:

- `walletName`
- `status`
- `recentActivityLimit`
- `queueLimit`
- `walletLimit`

Current stable `dashboard.summary` fields:

- `totalRequests`
- `distinctWalletCount`
- `actionableRequests`
- `readyToExecuteRequests`
- `approvalBlockedRequests`
- `signerBlockedRequests`
- `walletLinkBlockedRequests`
- `awaitingConfirmationRequests`
- `retryableRequests`
- `completedRequests`
- `failedRequests`
- `expiredRequests`
- `cancelledRequests`
- `latestActivityAt`

Current stable `dashboard.wallets[]` fields:

- `walletId`
- `walletName`
- `chain`
- `chainId`
- `requestCount`
- `actionableRequests`
- `readyToExecuteRequests`
- `approvalBlockedRequests`
- `signerBlockedRequests`
- `walletLinkBlockedRequests`
- `awaitingConfirmationRequests`
- `retryableRequests`
- `completedRequests`
- `failedRequests`
- `primaryNextAction`
- `primaryRouteKind`
- `latestUpdatedAt`
- `latestActivityAt`

Current stable `dashboard.queue[]` fields:

- `requestId`
- `walletId`
- `walletName`
- `chain`
- `chainId`
- `assetKind`
- `amount`
- `symbol`
- `payeeAddress`
- `lifecycleState`
- `settlementStatus`
- `action`
- `surface`
- `paymasterMode`
- `nextAction`
- `routeKind`
- `updatedAt`
- `historyCount`

### `payment feed`

Current stable top-level fields:

- `ok`
- `productLayer`
- `integrationLayer`
- `feed`
- `recommendedCommands`

`payment feed` is the first integration-ready cross-request Agent Pay batch
surface. It exposes one stable summary plus one stable per-request handoff
envelope per item, so external dashboards, agents, or backend services can ingest many
stored requests without rebuilding that batch contract from `report`, `queue`,
and repeated per-request `handoff` reads.

`feed` is also exposed as a top-level public shortcut to `payment feed`. The
scoped machine-readable contract stays anchored on `payment feed`, while the
public shell can surface the shorter `zk-agent feed` entrypoint.

Current stable `feed` fields:

- `format`
- `version`
- `generatedAt`
- `source`
- `filters`
- `summary`
- `items`

Current stable `feed.source` values are:

- `local-first`

Current stable `feed.filters` fields:

- `walletName`
- `status`
- `limit`

Current stable `feed.summary` fields:

- `totalRequests`
- `distinctWalletCount`
- `actionableRequests`
- `readyToExecuteRequests`
- `approvalBlockedRequests`
- `signerBlockedRequests`
- `walletLinkBlockedRequests`
- `awaitingConfirmationRequests`
- `retryableRequests`
- `completedRequests`
- `failedRequests`
- `expiredRequests`
- `cancelledRequests`
- `latestActivityAt`

Current stable `productLayer` fields on this surface:

- `stage`
- `publicShell`
- `productClaim`
- `surfaceRole`
- `platformDirection`
- `boundary`

Current stable `integrationLayer` fields on this surface:

- `stage`
- `currentMode`
- `currentProof`
- `workbenchSurface`
- `singleRequestSurface`
- `batchSurface`
- `publishSurface`
- `serveSurface`
- `nextHostedStep`
- `boundary`

Current stable `feed.items[]` fields:

- `requestId`
- `walletId`
- `walletName`
- `chain`
- `chainId`
- `settlementStatus`
- `lifecycleState`
- `nextAction`
- `routeKind`
- `actionable`
- `updatedAt`
- `handoff`

`feed.items[].handoff` reuses the same stable `payment handoff` contract
documented below.

### `payment publish`

Current stable top-level fields:

- `ok`
- `productLayer`
- `integrationLayer`
- `publish`
- `manifest`
- `recommendedCommands`

`payment publish` is the first stable Agent Pay static-export surface. It
materializes the current `workspace`, `feed`, and per-request `handoff`
contracts into one operator-controlled bundle on disk, with optional absolute
public URLs when `--public-base-url` is supplied.

Current stable `publish` fields:

- `format`
- `version`
- `generatedAt`
- `source`
- `mode`
- `outputDir`
- `publicBaseUrl`
- `filters`
- `summary`
- `entrypoints`

Current stable `publish.filters` fields:

- `walletName`
- `status`
- `recentActivityLimit`
- `queueLimit`
- `walletLimit`
- `feedLimit`

Current stable `publish.summary` fields:

- `totalRequests`
- `workspaceRequests`
- `feedItems`
- `queueItems`
- `recentActivityCount`
- `handoffCount`

Current stable `publish.entrypoints` fields:

- `index`
- `manifest`
- `workspace`
- `feed`
- `handoffs`

Each `publish.entrypoints.*` object currently includes:

- `path`
- `publicUrl`

Current stable `manifest` fields:

- `format`
- `version`
- `generatedAt`
- `source`
- `mode`
- `productLayer`
- `integrationLayer`
- `filters`
- `summary`
- `output`
- `entrypoints`
- `handoffs`

Current stable `manifest.output` fields:

- `directory`
- `publicBaseUrl`

Current stable `manifest.handoffs[]` fields:

- `requestId`
- `status`
- `path`
- `publicUrl`

The generated `workspace.json`, `feed.json`, and `handoffs/<request-id>.json`
files reuse the same stable `payment workspace`, `payment feed`, and
`payment handoff` payload shapes documented in this file.

### `payment serve`

Current stable top-level fields:

- `ok`
- `status`
- `origin`
- `publicOrigin`
- `publicOriginSource`
- `publicOriginLooksLocal`
- `port`
- `outputDir`
- `healthUrl`
- `publicHealthUrl`
- `productLayer`
- `integrationLayer`
- `publish`
- `manifest`
- `recommendedCommands`
- `notes`

`payment serve` is the first stable Agent Pay hosted-preview surface. It
regenerates the same operator-controlled static bundle as `payment publish`
and then serves it from one local static endpoint, with optional advertised
public origin support when `--public-origin` is supplied.

Current stable `recommendedCommands` fields on this surface:

- `serve`
- `publish`
- `workspace`
- `handoff`
- `feed`
- optional `restartWithPublicOrigin`

### `payment approval`

Current stable top-level fields:

- `ok`
- `requestId`
- `approval`
- `nextCommand`
- `recommendedCommands`

`payment approval` is the stable per-request approval-readiness inspection
surface. It evaluates the stored payment request against its linked wallet
session and returns the shortest local remediation or continuation route.

Current stable `approval` fields:

- `format`
- `version`
- `requestId`
- `walletId`
- `walletName`
- `chain`
- `chainId`
- `settlementStatus`
- `lifecycleState`
- `executionState`
- `historyCount`
- `walletState`
- `approvalState`
- `approvalReady`
- `approvalExpired`
- `walletFound`
- `walletIdMatched`
- `walletChainMatched`
- `sessionExpiresAt`
- `localExecutionReady`
- `localExecutionSignerType`
- `orchestrationStatus`
- `recommendedAction`
- `inspectionRecommendedAction`
- `route`
- `notes`

Current stable `approval.route` fields:

- `kind`
- `status`

Current stable `approval.route.kind` values are:

- `wallet-list`
- `wallet-reapprove`
- `wallet-attach-signer`
- `payment-set-status`
- `payment-next`
- `none`

### `payment sync-approval`

Current stable top-level fields:

- `ok`
- `requestId`
- `sync`
- `approval`
- `paymentRequest`
- `executionPlan`
- `nextCommand`
- `recommendedCommands`

`payment sync-approval` is the stable local approval-orchestration write
surface. It synchronizes `approval_pending <-> ready` based on the currently
linked wallet session without executing the payment itself.

Current stable `sync` fields:

- `attemptedAt`
- `applied`
- `action`
- `previousStatus`
- `nextStatus`
- `reason`

### `payment next`

Current stable top-level fields:

- `ok`
- `requestId`
- `nextCommand`
- `next`
- `recommendedCommands`

`payment next` is the compact follow-up route surface for one stored payment
request. It is the smallest stable payment read surface when the caller only
needs the current follow-up decision instead of the full aggregate inspect
payload.

Current stable `next` fields:

- `format`
- `version`
- `requestId`
- `walletId`
- `walletName`
- `chain`
- `chainId`
- `lifecycleState`
- `settlementStatus`
- `executionState`
- `recommendedAction`
- `action`
- `surface`
- `paymasterMode`
- `historyCount`
- `route`

Current stable `next.route.kind` values are:

- `set-status`
- `wallet-list`
- `wallet-reapprove`
- `wallet-attach-signer`
- `execute`
- `none`

`payment next` may override the raw payment-record route when linked wallet
recovery is more urgent than execution itself. In practice this means a
`ready-to-execute` payment can still route to wallet repair when approval is
missing, expired, or the local signer is absent.

When `next.route.kind` is `set-status`, the route object currently also carries
these stable fields:

- `status`
- `txHash`
- `txHashPolicy`

Current stable `txHashPolicy` values are:

- `not-applicable`
- `required`
- `stored`

### `payment inspect`

Current stable top-level fields:

- `ok`
- `requestId`
- `nextCommand`
- `next`
- `summary`
- `intent`
- `handoff`
- `parties`
- `descriptor`
- `execution`
- `quote`
- `settlement`
- `history`
- `recommendedCommands`

`inspect` is the aggregate read surface for one stored payment request. It
reuses the stable object shapes documented under `payment intent`,
`payment parties`, `payment describe`, `payment execution`, `payment quote`,
`payment settlement`, `paymentRequest.history[]`, and `payment next`.

`nextCommand` is the exact CLI follow-up for `summary.recommendedAction` when
one exists on the current request. `inspect.next` is the same compact route
contract returned by `payment next`, while `nextCommand` is the exact CLI
follow-up rendered from that route object. It is currently either the concrete
`payment set-status --status ready` command for drafts, the concrete execution
command for ready-to-execute requests, the concrete wallet reapproval command
for `approval_pending` requests, the concrete `payment set-status --status paid
--tx-hash ...` command for broadcasted requests, the concrete
`payment set-status --status ready` command for failed requests, the concrete
`payment set-status --status draft` command for expired requests, or `null`
when no next command is implied.

Current stable `summary` fields:

- `requestId`
- `walletId`
- `walletName`
- `chain`
- `chainId`
- `assetKind`
- `lifecycleState`
- `settlementStatus`
- `executionState`
- `action`
- `surface`
- `paymasterMode`
- `historyCount`
- `statusClass`
- `readinessClass`
- `recommendedAction`

Current stable `lifecycleState` values on these payment read surfaces are:

- `draft`
- `approval-pending`
- `ready-to-execute`
- `broadcasted`
- `confirmed`
- `failed`
- `expired`
- `cancelled`

Current stable `executionState` values on `summary` and `execution` are:

- `pending-approval`
- `planned`
- `broadcasted`
- `completed`
- `failed`
- `expired`
- `cancelled`

### `payment intent`

Current stable top-level fields:

- `ok`
- `requestId`
- `intent`
- `recommendedCommands`

Current stable `intent` fields:

- `format`
- `version`
- `requestId`
- `payer`
- `payee`
- `asset`
- `description`
- `memo`
- `metadata`
- `createdAt`
- `updatedAt`

### `payment handoff`

Current stable top-level fields:

- `ok`
- `requestId`
- `productLayer`
- `integrationLayer`
- `handoff`
- `recommendedCommands`

`payment handoff` is the first integration-ready Agent Pay entry bundle. It
packages the local request into one stable object for external dashboards,
agents, backends, or future APIs that do not want to reassemble intent,
counterparty, share-safe, settlement, and next-step reads separately.

Current stable `handoff` fields:

- `format`
- `version`
- `exportedAt`
- `source`
- `requestId`
- `chain`
- `chainId`
- `summary`
- `intent`
- `parties`
- `share`
- `settlement`
- `next`

Current stable `handoff.source` values are:

- `local-first`

Current stable `productLayer` fields on this surface:

- `stage`
- `publicShell`
- `productClaim`
- `surfaceRole`
- `platformDirection`
- `boundary`

Current stable `integrationLayer` fields on this surface:

- `stage`
- `currentMode`
- `currentProof`
- `workbenchSurface`
- `singleRequestSurface`
- `batchSurface`
- `publishSurface`
- `serveSurface`
- `nextHostedStep`
- `boundary`

### `payment parties`

Current stable top-level fields:

- `ok`
- `requestId`
- `parties`
- `recommendedCommands`

Current stable `parties` fields:

- `format`
- `version`
- `requestId`
- `chain`
- `chainId`
- `linkage`
- `payer`
- `payee`
- `createdAt`
- `updatedAt`

Current stable `parties.linkage` fields:

- `type`
- `walletIdPresent`

Current stable `parties.linkage.type` values are:

- `wallet-id`
- `wallet-name-compat`

Current stable `parties.payer` fields:

- `role`
- `local`
- `shareSafe`

Current stable `parties.payer.local` fields:

- `walletId`
- `walletNameSnapshot`
- `walletAddressSnapshot`
- `displayName`

Current stable `parties.payer.shareSafe` fields:

- `label`
- `displayName`

Current stable `parties.payee` fields:

- `role`
- `profile`

Current stable `parties.payee.profile` fields:

- `address`
- `displayName`

### `payment describe`

Current stable top-level fields:

- `ok`
- `requestId`
- `descriptor`
- `recommendedCommands`

Current stable `descriptor` fields:

- `format`
- `version`
- `requestId`
- `chain`
- `chainId`
- `payer`
- `payee`
- `asset`
- `description`
- `memo`
- `metadata`
- `executionPreference`
- `settlement`
- `createdAt`
- `updatedAt`

`descriptor.payer`, `descriptor.payee`, `descriptor.asset`,
`descriptor.executionPreference`, and `descriptor.settlement` reuse the same
stable field shapes described under `paymentRequest`.

### `payment share`

Current stable top-level fields:

- `ok`
- `requestId`
- `share`
- `recommendedCommands`

Current stable `share` fields:

- `format`
- `version`
- `requestId`
- `chain`
- `chainId`
- `payer`
- `payee`
- `asset`
- `status`
- `lifecycleState`
- `description`
- `memo`
- `createdAt`
- `updatedAt`
- `historyCount`
- `approvalPendingAt`
- `broadcastedAt`
- `paidAt`
- `failedAt`
- `expiredAt`
- `cancelledAt`
- `txHash`
- `latestEventAt`
- `latestEventType`

Current stable `share.payer` fields:

- `label`
- `displayName`

### `payment execution`

Current stable top-level fields:

- `ok`
- `requestId`
- `execution`
- `recommendedCommands`

Current stable `execution` fields:

- `format`
- `version`
- `requestId`
- `executionState`
- `lifecycleState`
- `settlementStatus`
- `action`
- `surface`
- `walletId`
- `walletName`
- `chain`
- `chainId`
- `paymasterMode`
- `payeeAddress`
- `asset`
- `approvalPendingAt`
- `broadcastedAt`
- `paidAt`
- `failedAt`
- `expiredAt`
- `txHash`
- `note`
- `updatedAt`

### `payment quote`

Current stable top-level fields:

- `ok`
- `requestId`
- `quote`
- `recommendedCommands`

Current stable `quote` fields:

- `format`
- `version`
- `requestId`
- `quoteKind`
- `lifecycleState`
- `settlementStatus`
- `broadcastedAt`
- `quotedAt`
- `execution`

Current stable `quote.execution` fields:

- `action`
- `surface`
- `walletId`
- `walletName`
- `chain`
- `chainId`
- `paymasterMode`
- `payeeAddress`
- `asset`

`quote.quotedAt` is currently the last explicit local quote-refresh timestamp
when one exists, or the payment-request creation time when no explicit quote
refresh has been recorded yet.

The current `quote` surface is a stable local execution quote, not a market
price or DEX routing quote.

### `payment refresh-quote`

Current stable top-level fields:

- `ok`
- `requestId`
- `quote`
- `recommendedCommands`

`payment refresh-quote` persists a local quote-refresh history event and then
returns the same stable `quote` object shape documented above.

### `payment settlement`

Current stable top-level fields:

- `ok`
- `requestId`
- `settlement`
- `next`
- `nextCommand`
- `recommendedCommands`

`payment settlement` returns the same wallet-aware `next` route documented
under `payment next`, so settlement readers can still receive the shortest
follow-up command without an extra `payment next` call.

Current stable `settlement` fields:

- `format`
- `version`
- `requestId`
- `walletId`
- `walletName`
- `chain`
- `chainId`
- `lifecycleState`
- `status`
- `approvalPendingAt`
- `broadcastedAt`
- `paidAt`
- `failedAt`
- `expiredAt`
- `cancelledAt`
- `reconciledAt`
- `txHash`
- `note`
- `updatedAt`
- `historyCount`
- `latestEventAt`
- `latestEventType`

### `payment reconcile`

Current stable top-level fields:

- `ok`
- `requestId`
- `settlement`
- `next`
- `nextCommand`
- `recommendedCommands`

`payment reconcile` applies an explicit local settlement correction and then
returns the same stable `settlement` object shape documented above plus the
same compact `next` route shape documented under `payment next`.

### `payment history`

Current stable top-level fields:

- `ok`
- `requestId`
- `count`
- `filters`
- `history`
- `recommendedCommands`

Current stable `filters` fields:

- `type`
- `status`

`history[]` reuses the same stable `paymentRequest.history[]` event shape
described above.

### `payment remove`

Current stable top-level fields:

- `ok`
- `requestId`
- `removed`
- `recommendedCommands`

## Current stability boundary

The following field semantics can currently be treated as relatively stable:

- `ok`
- `scope`
- `workflowRequestId`
- `agentProfile`
- `agentFollowup`
- `recommendedCommands`
- `tools[].group`
- `tools[].cliCommand`
- `tools[].exampleInput`
- `tools[].operatorPathStage`
- `recommendedSequence`
- smoke-summary `topLevel*`, `workflow*`, and `followups`

The following payloads should not yet be treated as a permanently stable strong
schema:

- full `inspection` detail
- all nested fields inside `status`, `result`, or `checkpoint`
- the full deep provider/path structure inside `registry`

The more accurate consumption pattern is:

1. first use the top-level routing/follow-up fields to determine the next step
2. then consume `status`, `result`, `checkpoint`, or `registry` details only as
   needed

## Guidance for external harnesses

If you consume these outputs outside the repository, the current recommended
order is:

1. check `ok` first
2. then inspect `scope` or `action`
3. prefer the most relevant command from `agentFollowup.nextAction` or
   `recommendedCommands`
4. only parse `status`, `result`, or `registry` deeply when explanation is
   actually needed

That minimizes coupling to internal provider detail.

## Opt-in complete payment evidence in recovery (unreleased E2.4)

`workflow recovery-plan --request-id <original-id> --query-receipt --include-payment-evidence`
and `workflowRecoveryPlanTool` input
`{ requestId, queryReceipt: true, includePaymentEvidence: true }` share one runtime.
Without the new flag, output remains unchanged. With it, optional `paymentEvidence`
contains collection/source/consistency, inclusion/action/asset and unassessed
confirmation; `logCount` is present only for an included receipt. All verification,
write and resend flags remain false. Missing/unsigned hashes yield
`collection:not-applicable` with zero RPC calls, not a guessed transaction identity.
Unknown keys/overrides, implicit read flags and contradictory envelope flags fail
before journal/RPC reads. Unsupported complete sources report
`WORKFLOW_EVIDENCE_CHAIN_UNSUPPORTED`; missing custom-provider support reports
`WORKFLOW_EVIDENCE_PROVIDER_REQUIRED`, with no partial-source fallback.
Malformed complete evidence reports `WORKFLOW_EVIDENCE_INVALID` or the retained
receipt/envelope validation code; changing RPC snapshots report
`WORKFLOW_EVIDENCE_INCONSISTENT`. Arbitrary transport error text is sanitized.

See [the recovery/live-test guide](./37-readonly-recovery-and-live-validation.md).
This addition is not production settlement, new signing permission or a release.
