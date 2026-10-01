# Hosted Relay Prototype Guide

Status: secondary prototype reference. Keep this file for lower-level hosted
relay detail, but treat
[16-hosted-approval-operated-baseline.md](../16-hosted-approval-operated-baseline.md)
as the supported product contract.

This guide covers the current hosted remote-approval prototype that ships in
`zk-agent-cli`.

It is intentionally narrow:

- it is a file-backed relay prototype
- it is suitable for operator testing and controlled deployments
- it is not a production multi-tenant relay service

If you need the currently supported hosted operating contract rather than the
prototype-validation path, see
[16-hosted-approval-operated-baseline.md](../16-hosted-approval-operated-baseline.md).

## What This Prototype Can Prove

Use this path when you need to prove:

- a remote operator can receive a shareable approval URL
- the relay advertises a public origin instead of localhost
- the hosted share link is actually usable
- wallet create/reapprove can complete through relay-backed approval

Do not treat this as proof of:

- multi-tenant isolation
- horizontal scaling
- durable queue semantics
- production auth/rate-limit policy

## Important Boundary

Hosted share-link approval depends on the connector UI being available at the
same relay origin.

Today that means:

- the published `zk-agent-cli` package now bundles the connector UI build used
  by `relay serve`
- a source checkout can still rebuild that UI explicitly through
  `packages/zk-connector-ui`
- if the UI is missing, `relay inspect` will still show compatibility, but
  `hostedShareRedirectReady` will stay `false`

## Recommended Prototype Path

### 1. Use the packaged relay directly, or rebuild the connector UI when you
need a source checkout override

Packaged path:

```bash
zk-agent relay serve --host 127.0.0.1 --port 4445 --public-origin https://relay.example.com
```

Source-checkout rebuild path when you intentionally want to refresh the hosted
UI locally:

```bash
pnpm --filter @zk-agent/connector-ui build
```

Then restart the relay from that same checkout.

Use the externally reachable URL, not the local bind origin, in both paths.

### 2. Inspect the hosted path from the outside-in

```bash
zk-agent relay inspect --relay-url https://relay.example.com
```

Current success signals:

- `compatible` is `true`
- `origin` is the relay's local bind origin
- `publicOriginLooksLocal` is `false`
- `publicOrigin` is the externally reachable URL you intend to share
- `stateBackend` is `local-filesystem`
- `deploymentScope` is `single-host`
- `sameHostRestartPersists` is `true`
- `shareLinkBaseUrl` is the `/r` base that generated approval/share links will use
- `statusApiBaseUrl` is the `/api/requests` base that generated status URLs will use
- `hostedShareRedirectReady` is `true`
- `connectorUiAvailable` is `true`
- `hostedReadinessSummary.status` is `ready`

If `hostedShareRedirectReady` is `false`, read the returned notes before moving
on.

If you are running from a source checkout and want one bounded outside-in
validation after `relay inspect`, use:

```bash
pnpm smoke:hosted-relay -- --relay-url https://relay.example.com
```

That smoke reuses the real CLI `relay inspect` path, publishes a synthetic
relay request, verifies that `/r/<id>` redirects to the connector UI entrypoint
with the advertised public origin embedded in `relayRequestUrl`, and confirms
that the bundled hashed frontend asset still serves from the relay.

The current runtime relay coverage also exercises one operated-baseline
property directly, and the packaged `release:check` now proves the same thing
through a clean-machine installed tarball: when the relay restarts on the same
host with the same filesystem-backed storage, an already-published pending
request remains readable after restart.

## Deployment Contract Exposed by `/health` and `relay inspect`

The current prototype now makes its storage and restart contract explicit:

- `relayMode = local-file`
- `stateBackend = local-filesystem`
- `deploymentScope = single-host`
- `sameHostRestartPersists = true`
- `deploymentSummary.singleHostFileState = true`
- `hostedReadinessSummary.singleHostFileState = true`

Interpretation:

- request state is written to the relay host local filesystem
- restarting the relay process on that same host keeps pending approval state
- tunnels and reverse proxies are fine when they keep routing to that same host
- load-balanced or stateless multi-instance deployments are not supported by
  this prototype because relay state is not shared across instances
- `relay serve` and `relay inspect` now also expose the same compressed
  `deploymentSummary` payload so operators and harnesses can consume the
  hosted-deployment contract without reverse-parsing the full raw response
- the same surfaces now also expose `hostedReadinessSummary`, so harnesses can
  branch on `ready`, `needs-public-origin`, `needs-connector-ui`,
  `needs-public-origin-and-ui`, or `incompatible` without recomputing hosted
  readiness from multiple booleans

### 3. Create or refresh the approval request

Fresh wallet:

```bash
zk-agent wallet create --relay-url https://relay.example.com --wait-relay --prompt-code
```

Existing wallet:

```bash
zk-agent wallet reapprove --name main --relay-url https://relay.example.com --wait-relay --prompt-code
```

### 4. Validate the approval loop

The relay should now provide:

- a share URL for the browser operator
- a status URL for polling
- an approval code flow for finalization
- the direct remote publish outputs from `wallet create --relay-url` and
  `wallet reapprove --relay-url` now also expose the same compressed
  `relayRecoverySummary` payload, so the main operator entrypoints and the
  lower-level manual fallback share one recovery summary contract
- the lower-level `wallet request relay-status` response now keeps
  `share_url`, `status_url`, and `approval_url` together so operators and
  harnesses do not have to reconstruct link bases from one field
- `wallet request relay-publish`, `wallet request relay-status`, and the
  timeout/expiry relay-approval errors now also expose the same compressed
  `relayRecoverySummary` payload so recovery tooling can reuse one summary
  contract across publish, poll, approve, and reissue decisions

If you need the lower-level manual fallback:

```bash
zk-agent wallet request relay-status --request-id <id> --relay-url https://relay.example.com
zk-agent wallet request approve --request-id <id> --relay-url https://relay.example.com --code <code> --wait
```

When `relay-status` reports `status = expired`, treat that as a request-reissue
state, not a polling state:

- inspect the relay again with `zk-agent relay inspect --relay-url ...` when
  the hosted deployment itself is in doubt
- reissue `wallet create --relay-url ...` or `wallet reapprove --relay-url ...`
  instead of continuing to poll the expired request id
- if the original request used scoped session flags, add those same flags again
  on the reissued command

## Failure Patterns

### `publicOriginLooksLocal = true`

Meaning:

- the relay still advertises `localhost` or another local-only origin

Fix:

- restart `relay serve` with the real external URL in `--public-origin`
- `recommendedCommands.restartWithPublicOrigin` now returns the placeholder
  restart command directly on `relay serve` and `relay inspect`

### `connectorUiAvailable = false`

Meaning:

- the relay can store approval payloads
- the relay's own share URL is not enough for hosted browser approval

Fix:

- if you are using the published package, reinstall or repack the current CLI
- if you are using a source checkout, rebuild `packages/zk-connector-ui`
- restart `relay serve`
- re-run `relay inspect`

### `compatible = true` but `hostedShareRedirectReady = false`

Meaning:

- the relay API contract is present
- the hosted operator path still is not ready

Most common causes:

- `publicOrigin` is still local-only
- connector UI build output is missing

### `compatible = false`

Meaning:

- the target URL responded to `/health`
- but it did not advertise the expected zk-agent relay contract

Fix:

- verify you are hitting the actual zk-agent relay
- compare the reported health payload with `packages/zk-agent-cli/src/lib/relay.ts`

## Current Recommended Check Order

For the current prototype, keep this sequence:

1. use the packaged relay directly, or rebuild the connector UI only when you
   intentionally want a source-checkout override
2. start `relay serve --public-origin ...`
3. run `relay inspect --relay-url ...`
4. if you still have a source checkout, run
   `pnpm smoke:hosted-relay -- --relay-url ...`
5. only then run `wallet create|reapprove --relay-url ...`
