# zk-agent-cli

`zk-agent-cli` is being developed as a **ZKsync enterprise Agent CLI**: a
local-first tool for supervised wallet approval, payment execution, recovery
and Agent Pay workflows, with shared CLI, SDK and MCP boundaries.

**Enterprise describes the target audience, not production readiness.** The
current release focus is the existing ZKsync testnet operator path; B2B payment
and reconciliation remain the business mainline. The owner confirmed this scope
on **2026-12-27**. Base/Arbitrum expansion, new wallet-platform integrations and
mandatory ERC-4337/x402 are not requirements for the next beta.
See the [release scope and remaining gates](./docs/45-post-beta-delivery-plan.md).

Current public stage: `2.0.0-beta.1`. Published supervised testnet developer beta;
`beta -> 2.0.0-beta.1`, stable `latest -> 1.1.0`. The B2B target below does not claim
that enterprise payment, constrained delegation or production settlement is already implemented.
This README is only the project front door.

Prepared candidate: `2.0.0-beta.2` (unpublished).

The E2.18 preview checkpoint passed its local gates; E2.19/E2.21 added tested
Keystore/TTY and one-shot abnormal-response handling. E2.22 now completes the
bounded **testnet operator acceptance**: normal native approval/signing/broadcast
and cold recovery at block826377, plus1.25-ZKTEST matching-ACK-loss injection and
original-hash cold recovery at block826439. ERC20 public audit matches20 reads/
1 signature/1 broadcast; recovery added8 reads and zero signing/broadcast.
This is operator-provided single-RPC inclusion evidence, not independent merchant
settlement, B2B delivery or finality. The local unknown journal state is preserved
by read-only recovery, not reset to allow repayment.
([E2.22 closeout](./docs/evidence/evm-capability/2026-12-26-e222-erc20-cold-recovery-closeout.json)).
All64 reads/2 signatures/2 broadcasts in that grant are spent. No further live
calls are authorized. E2.23 passed all four unskipped local release stages in a
disposable public snapshot, including strict installed SDK/MCP consumption;
13 additional real-PTY regressions passed with synthetic credentials/RPC
([local validation](./docs/evidence/evm-capability/2026-12-26-e223-isolated-release-validation.json)).
E2.24 additionally passed fresh workspace typecheck/build,2,023 tests with
serial package scheduling and11 local token tests; a local checkpoint candidate
was frozen and independently installed/checked
([source checkpoint](./docs/evidence/evm-capability/2026-12-26-e224-source-checkpoint-validation.json)).
The initial default-parallel timeout is recorded; no assertions/deadlines were
changed. E2.25 is now **published on npm as `2.0.0-beta.1` under `beta`**, preserving
stable `latest -> 1.1.0`. The current Codex model selected16 installed CLI/MCP
exec-adapter tasks (7 expected refusals), with no network attempts. All four final
release stages passed without skips; the frozen tarball was independently installed,
then matched byte for byte against the registry download. A fresh npm installation,
CLI aliases, pinned read-only MCP config, SDK/MCP imports and104 strict declarations
passed ([publication receipt](./docs/evidence/evm-capability/2026-12-26-e225-npm-publication.json)). This is one host/one round, not third-party
native MCP certification, the stable20x3 model benchmark, merchant/B2B settlement
or mainnet acceptance. No new chain or paid model authority was used.
See the [beta scope and migration notes](./docs/history/releases/2.0.0-beta.1.md).

The current [interface/MCP/Skills review](./docs/41-interface-mcp-skills-review.md)
separates the supervised OS operator path from legacy Era routing. Tool catalog
parity does not mean full CLI/B2B coverage. The beta includes SDK declarations and
an independently checked installed consumer gate; business-request
tool bindings remain a follow-up gap, not completed B2B support.

Keystore/TTY and abnormal-recovery acceptance: [operator runbook](./docs/44-keystore-tty-live-acceptance.md).

For credential-bearing development checkouts, use the
[isolated regression runner](./docs/48-isolated-regression.md), not in-place broad tests.
It copies public source/installed dependencies, strips inherited credentials and reports
blocked connections even when a test catches the error. It is not an OS sandbox. [E2.29 local validation](./docs/evidence/b2b/2026-12-27-e229-isolated-regression.json) passed;
this does not add a public B2B API or authorize another live run.

## Product direction and current boundary

Prepared `2.0.0-beta.2` has passed its bounded **local candidate acceptance**:
all four unskipped release stages (185 script,160 tool and532 CLI cases), workspace
typecheck/build,13 synthetic real-PTY cases, and independent consumption of the
exact retained tarball with104 strict SDK/MCP declarations. Installed read-only
MCP discovery, write refusal, no-evidence recovery and EOF shutdown also passed.
The extra archive check needed a declaration-path heuristic correction; its fresh
same-source consumer run is separate evidence, not an uninterrupted green run.
[Candidate receipt](./docs/evidence/evm-capability/2026-12-27-e232-beta2-local-candidate.json).
E2.32 performed no commit, push, npm publication or registry query. On2026-12-28,
[E2.33 publication preflight](./docs/evidence/evm-capability/2026-12-28-e233-npm-publication-preflight.json)
confirmed beta.1/latest1.1.0/rc0.1.0-rc.9 and no published beta.2; exact-tarball
npm dry-run passed, but identity failed E401. No actual publish was attempted.
[E2.34 source delivery](./docs/evidence/evm-capability/2026-12-28-e234-source-delivery.json)
committed/pushed `0d6a20a` and verified the feature-branch remote SHA before one
npm beta publication attempt. npm identity passed, but publish was rejected E403
for required publication2FA. Direct readback confirms beta.2 absent and tags
unchanged; no retry or registry-install success is claimed. Owner-local2FA is the
remaining blocker. Git/npm delivery is not new host/model or live acceptance.
Only root documentation closeout followed the freeze; the packaged README,
runtime, tests, skills, manifests and retained artifact remain unchanged.
Polygon remains a task-quality reference, not a feature-expansion gate.

Post-beta delivery: [2.0 reliability and 2.1 B2B delivery plan](./docs/45-post-beta-delivery-plan.md).
Internal [B1/B2.A business reservations](./docs/46-business-reservation.md) and
[B2.B original-request/approval execution binding](./docs/47-business-execution.md)
are validated only with isolated synthetic hosts. B2.B reuses the protected v3
runtime and rechecks approval/validity before signing and broadcasting. The internal
[B2.C host approval record](./docs/49-business-host-approval.md) separates explicit
approval/revocation from read-only execution verification; supervised operator
wiring is still pending. This is not a public B2B API, merchant settlement or end-to-end commercial acceptance.
No new release or chain authority is implied.

The owner approved [ADR-0002 option B](./docs/adr/0002-zksync-os-capability-boundary.md)
on 2026-12-25: EVM-first new investment, explicit EraVM compatibility, shared
payment/recovery runtime and separate account/fee/confirmation adapters.
Existing sed-lite/defaults/records remain unchanged; this does not approve any
wallet migration, chain switch, deployment or funds movement.

The [B2B product plan](./docs/32-b2b-agent-payment-product-plan.md) defines the
first target task: one buyer business pays one supplier for a service, with bound
authority, business-level deduplication, merchant settlement evidence, fulfillment
and reconciliation. x402 is a candidate adapter, not the whole B2B product.

The [version plan](./docs/24-next-release-roadmap.md) records the completed E1
capability/read-only/offline baseline, the E2.1 local unsigned-journal adapter
([scope](./docs/34-unsigned-evm-journal-adapter.md)) and E2.2 internal offline
action/asset evidence ([scope](./docs/35-offline-payment-evidence.md)), plus the E2.3
internal read-only complete-log collector ([scope](./docs/36-readonly-payment-evidence.md)).
E2.4 exposes original-ID read-only recovery through the existing CLI/SDK/MCP
([usage and live-test gates](./docs/37-readonly-recovery-and-live-validation.md))
within 2.0 payment-ready core. E2.5 adds an internal, injected protected EOA submission
adapter on the same journal; it is not publicly registered or live-write validated
([scope and remaining gates](./docs/37-readonly-recovery-and-live-validation.md#e25受保护eoa首次提交适配内部未注册)).
E2.6 adds an explicit single-attempt HTTP transport, tested with mock HTTP only.
E2.7 implements the approved opt-in v3 protocol: persist the locally validated
signed hash before broadcast and recover read-only using that original hash.
Default allocations remain v2; no v1/v2 migration or automatic resend.
E2.8 now adds explicit public CLI/SDK/MCP reservation/preview and host-configured
submission on that v3 store. Without an explicit operator config, the stock CLI cannot broadcast without an injected
signer, single-attempt transport and exact-payment authorizer; no wallet/key/RPC
fallback ([public workflow](./docs/38-public-evm-payment-workflow.md)).
Scoped local acceptance passed: 50 new tests, 1,797 workspace tests and the full
unskipped release gate ([receipt](./docs/evidence/evm-capability/2026-12-25-e28-public-workflow-validation.json)).
E2.9 then exercised that public workflow with a separately approved genuine signer
on OS candidate8022833: one0.000001-ETH **self-transfer**, one broadcast,
block823524 included-success, original-ID recovery and replay refusal
([live report](./docs/evidence/evm-capability/2026-12-25-e29-os-self-transfer.json),
[validation](./docs/evidence/evm-capability/2026-12-25-e29-os-self-transfer-validation.json)).
This is a bounded testnet execution baseline, not merchant receipt, finality,
ERC20 or B2B acceptance; all verification flags remain false. No global/default
write registration or general wallet integration is enabled.
E2.10 adds optional [host payment pins and testnet inclusion assessment](./docs/39-host-payment-policy.md):
exact request/recipient/asset/fee matching, ERC20 pending runtime-code pin before
signing, and current-host-policy assessment on original-ID recovery. It does not
authenticate the merchant/asset or submission-time policy, assess L1 finality or
enable stock CLI broadcast. Local acceptance passed: 50 new tests, 464 focused
regressions, 1,847 workspace tests and full unskipped release gate
([receipt](./docs/evidence/evm-capability/2026-12-26-e210-host-payment-policy-validation.json)).
No new real RPC, signature or transfer is part of E2.10.
E2.11 adds [explicit read-only payment preflight](./docs/38-public-evm-payment-workflow.md#e211-explicit-read-only-preflight-before-the-first-attempt)
through CLI/SDK/MCP: detect pending chain/EOA/nonce/native-affordability/code-pin
problems **before** a non-retryable submission attempt, without changing its
journal or accessing a signer. Separate host read access is required; stock CLI
has no RPC fallback. Local acceptance passed: 38 new tests, 1,885 workspace tests
and full unskipped release gate ([receipt](./docs/evidence/evm-capability/2026-12-26-e211-readonly-preflight-validation.json)).
This is not gas simulation,
asset/merchant/finality verification or new live-test acceptance.
E2.12 separately exercised those host pins/checks on one authorized native
transfer to the user-supplied **distinct recipient** on candidate8022833:
0.000001ETH, included-success at block825245, original-ID recovery and replay
refusal, with observed recipient balance increase ([live report](./docs/evidence/evm-capability/2026-12-26-e212-os-native-recipient.json),
[validation](./docs/evidence/evm-capability/2026-12-26-e212-os-native-recipient-validation.json)).
This closes that bounded native test, not recipient ownership, merchant
fulfillment, ERC20, L1 finality or B2B acceptance; the one-run grant is consumed.
E2.13 adds the [supervised native OS operator path](./docs/40-os-payment-operator.md):
independent password-encrypted Keystore, hidden terminal import/unlock, explicit
non-secret `--config`, exact approval and original-ID recovery. It skips dotenv,
never migrates old keys and adds no MCP self-approval or unattended custody.
[Local acceptance](docs/evidence/evm-capability/2026-12-26-e213-os-operator-keystore-validation.json) passed; no new live payment or release is claimed.
E2.14 extends that same operator to exact ERC20 address/decimals/runtime pins,
separates token contract from recipient in approval, and adds packaged synthetic
abnormal-recovery coverage. This is not a verified USDC/USDT deployment, live
ERC20 acceptance or new authority to read/sign/pay on a real network.
[Contract reference assessment](./docs/42-contract-reference-reuse-assessment.md)
prioritizes the existing MIT test token; ATK / ERC-3643 remain optional references
for restricted assets and multi-party exchange, not new runtime dependencies.
E2.15 added opt-in local EVM token tests and a bounded unsigned OS deployment
estimate ([historical preparation](./docs/evidence/contract-preflight/2026-12-26-e215-minimal-token-deployment-preparation.json)).
E2.16 then received exact test-key/deployment/payment authority and passed its offline
checks, but the live run stopped before signing: `.env` mode0664 failed the
credential-source guard.13 read RPC calls, zero signatures/broadcasts/fees; no live
token was deployed in that batch. The separately approved E2.17 corrected permissions
and **completed a bounded live ERC20 baseline**: token `0x8f4a2ee60691F78443a0Efd56253a5bcc1D117D0`,
one1.25-ZKTEST payment to the distinct recipient, original-ID included-success recovery
and replay refusal.55 reads/2 signatures/2 broadcasts; actual combined gas
0.000078857390567 test ETH ([asset, hashes and limits](./docs/43-os-erc20-test-asset-baseline.md)).
This used the authorized existing test key in a one-off local host and the public
protected payment API, not the Keystore/TTY product flow. No stablecoin, live abnormal
recovery, merchant/B2B/finality or release acceptance is implied; the grant is consumed.
The later targets are 2.1 B2B pilot, 2.2 bounded automation and conditional
2.3 enterprise integration. These are development targets, not published support
or a multi-tenant platform.

The retained EraVM testnet compatibility baseline remains independent `zksync-era-testnet`
/ **312**, isolated from legacy300. The [December24 baseline](./docs/29-testnet-baseline.md)
and [312 capability boundary](./docs/30-era-testnet-312.md) record live reads,
one authorized0.05-test-ETH SDK funding operation and read-only EraVM deployment
estimates. They do not prove CLI bridge, AA or B2B payment acceptance.
The proposed Account + Hook deployment remains **on hold and unapproved**;
OS preview RPC reads have a [dated E1 baseline](./docs/33-evm-capability-baseline.md)
and a [fresh six-read observation](./docs/evidence/network-readonly/2026-12-25-e24-os-preview-readonly.json)
(chain8022833, block822079 rechecked). A separately authorized
[five-read account preflight](./docs/evidence/network-readonly/2026-12-25-e28-os-account-preflight.json)
observed empty pending code, nonce0 and `0.048049523753175200` test ETH for the
recorded public test account; no signer/fee/payment acceptance is implied. That
one-run grant is consumed; [validation and source-check timing](./docs/evidence/network-readonly/2026-12-25-e28-os-account-preflight-validation.json).
The later E2.9 self-transfer baseline above is separate from those read-only grants;
its one-transfer authorization is also consumed. General payment acceptance remains
open. `pnpm baseline:testnet -- --era-chain-id 312`
reproduces read-only collection, not payment acceptance.

## Development document map

- Product goal and acceptance: [B2B product plan](./docs/32-b2b-agent-payment-product-plan.md).
- Version order: [version roadmap](./docs/24-next-release-roadmap.md).
- Current batch and checks: [PLANS.md](./PLANS.md).
- Implemented state, evidence and risks: [PROJECT_STATE.md](./PROJECT_STATE.md).
- Superseded phase plans and batch logs: [historical checkpoints](./docs/history/checkpoints/README.md).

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
- the published 1.1.0 line exposes the standard catalog plus
  `zkAgentRecommendedSequence`; the 2.0 development profile change is below
- keep shell integrations on `zk-agent --json ...` or
  `zk-agent --format json ...`; use `mcp` when the client already speaks MCP
- `1.1.0` completes the packaged MCP baseline; it does not yet claim
  framework-specific adapters or a fully expanded MCP ecosystem layer

**2.0 development compatibility change (not yet published):** default MCP is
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
Generated configs explicitly include `--profile read-only` even for the default,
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
For a bounded complete-log snapshot, add `--query-receipt --include-payment-evidence`
(SDK/MCP: `queryReceipt: true, includePaymentEvidence: true`). This returns unverified
action/asset observations, never payment finality or retry permission. See the
[read-only recovery and live-test guide](./docs/37-readonly-recovery-and-live-validation.md),
including the credential-isolated direct call and remaining write-readiness gates.
The next [settlement evidence contract](./docs/27-settlement-evidence-contract.md) is
an executable offline design only, not a new verification API or enabled finality policy.
The [sed-lite execution evidence and binding contract](./docs/28-sed-lite-execution-binding.md)
keeps its AA interpreter offline. Newly allocated requests now use v2 provenance/journals
and bind account kind, declared profile, resolved sender and encoding before submission.
Existing trusted v1 reserved/prepared requests keep their old path without backfill;
new allocations require a v2-capable adapter. This is not deployed-profile or payment verification.
Package versions are unchanged; these are workspace changes, not a published release.

**Testnet boundary (2026-12-24):** `zksync-era-testnet` / **312** is registered
independently; fresh setup and wallet requests without existing config use it.
Existing defaults, chain-300 wallets, workflows and deployment evidence are not
rewritten. Provider/tool/packaged-CLI live reads on 312 pass, while explicit legacy
300 requests to that RPC fail with `RPC_CHAIN_MISMATCH`. Identity probes are
single-attempt and bounded to 15 seconds. A separately authorized SDK deposit
has funded the312 test EOA; product transfer, AA/paymaster, commercial payment
and DeFi execution remain unaccepted.
The default DeFi provider explicitly rejects 312 before signer access; no legacy
bridge command or deployment address is silently reused. Generic Ethereum Sepolia
wallet `call`/balances remain unsupported; the baseline script has a separate L1
read-only path. See [312 migration](./docs/30-era-testnet-312.md).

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
the public URL. The saved hosted-preview reports are historical evidence, not
current endpoint availability or B2B settlement acceptance. Preserve that bounded
export contract while following the current B2B roadmap; it is not an instruction
to build a multi-tenant control plane.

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
pnpm validate:isolated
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
  E1 capability validation, then 2.0 payment-ready core and the B2B pilot;
  no new release is implied.
- dated product assessment and audit quality gates:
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
- local contributor instructions: `AGENTS.md`
  (intentionally Git-ignored and supplied by the local operator, not a checkout link)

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
