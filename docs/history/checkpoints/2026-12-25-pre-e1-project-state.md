> Historical snapshot of `PROJECT_STATE.md`, archived on 2026-12-25.
> Not an active plan, implementation claim, or authorization. Earlier proposals
> and status wording are preserved as history; ADR-0002 option B is Accepted.
> Use the [current version plan](../../24-next-release-roadmap.md),
> [current execution plan](../../../PLANS.md), and
> [latest state](../../../PROJECT_STATE.md). Relative Markdown links were relocated.

# zk-agent-cli Project State

## Snapshot

- updated: `2026-12-25`
- branch: `feat/workflow-execution-v2`
- current stable release: `1.1.0`
- next planned product line: `2.0.0` development target; package versions unchanged
- owner-confirmed chain-use stage: testnet-only; reuse the existing Sepolia test
  environment. Mainnet testing and production funds are outside the current scope.
- current focus: accepted ADR-0002/EVM-first bounded capability batch, followed
  by reliable payment and a B2B pilot. Protected workflow execution and explicit
  legacy/custom-adapter boundaries remain required.
- owner-confirmed final target (2026-12-25): Polygon-class payment-related basic
  agent capability is the foundation; ZKsync-native B2B Agent Payment execution
  and reconciliation is the product/commercialization mainline.
- latest live-testnet checkpoint: owner-approved Sepolia→Era312 funding confirmed
  December24 at11:20 UTC. Exactly0.05 test ETH principal, one signature/broadcast,
  combined actual fee0.000070686945390302 ETH (approved ceiling0.005). At receipt
  blocks, L1 balance0.315914222850728946 ETH;312 balance0.050114014730650436 ETH
  including unused-gas refund. New-chain token/app config remains unconfigured.
  This is a one-off SDK funding proof, not public CLI bridge or payment acceptance.
- latest development increment: independent `zksync-era-testnet` / 312 registry,
  fresh setup/session defaults, isolated RPC/public baseline namespace, funding
  guidance and explicit default DeFi gate. SDK/provider/tool/packaged CLI live
  read-only compatibility passes; transfer/AA/paymaster/payment remain unaccepted.
  Existing global config (including mainnet) and legacy300 records remain intact.
  See [312 migration](../../30-era-testnet-312.md).
- current execution note: Phase 0 machine-contract hardening is landed and
  Phase 1 now has a first MCP stdio entrypoint plus the first SDK/tool-export
  layer, both backed by `packages/agent-tools`
- current MCP judgment: baseline complete in `1.1.0`; remaining work is MCP
  productization such as stronger schemas, client onboarding, and thin
  framework adapters
- current MCP implementation note: the full standard MCP tool catalog now uses
  explicit input schemas; example-driven inference remains only as a
  forward-compatibility fallback outside the current standard catalog
- latest RC review artifact:
  `docs/evidence/release-stage-reviews/2026-09-29-main-rc.md`
- latest final release rehearsal artifact:
  `docs/evidence/release-final-reviews/2026-09-29T04-13-01-release.md`
- latest hosted Agent Pay preview evidence report:
  `~/.zk-agent/reports/payment-hosted-preview/2026-10-02T10-48-12.949Z-zk.frp.meroar.fun.json`

## Accepted direction and B2B product/version plan (2026-12-25)

- Owner explicitly approved ADR-0002 option B. Marked it Accepted, not Proposed;
  the bounded capability/read-only/offline direction needs no repeat approval.
- Added [B2B product plan](../../32-b2b-agent-payment-product-plan.md): a supervised
  buyer/supplier service purchase; trusted parties/payment details, business-level
  deduplication, bound approval, protected execution, independent merchant
  settlement evidence, delivery and reconciliation. These are requirements,
  not claims about the existing payment schema or enterprise security.
- [Revised versions](../../24-next-release-roadmap.md): E1 capability batch;
  2.0 payment-ready core;2.1 B2B pilot;2.2 bounded automation; conditional2.3
  enterprise integration. x402 is optional first-pilot transport; Prividium
  integration is customer/environment-driven. Neither blocks independent core work.
- Next coding batch: E1, without spending or reading keys. Do not silently select
  a write network/account, migrate wallets/records, change defaults or remove gates.
  The existing312 Account + Hook proposal remains on hold and unapproved.
- This turn is docs-only: no new dependencies, runtime edits, key access,
  signatures/broadcasts, funds, deployments, customer data, paid models or release.
  AGENTS.md is unchanged. Earlier large working-tree changes are preserved.
- Validation passed: `pnpm docs:check-links` (91 files), `git diff --check`,
  and explicit new-file whitespace checks. No functional/chain gate rerun.

## ZKsync roadmap reassessment (2026-12-24)

Historical checkpoint: direction was approved on2026-12-25; use the B2B plan
and accepted ADR above instead of treating this prior proposed status as current.

- Owner requested a comprehensive route/priority review. Added the
  [dated assessment](../../31-zksync-roadmap-assessment.md) and
  [proposed ADR-0002](../../adr/0002-zksync-os-capability-boundary.md).
- Official materials distinguish EraVM maintenance, OS production delivery in
  the Q3 report, public Developer Preview8022833, Era312 and institutional chains.
  Public/private interoperability and documentation inconsistencies are recorded
  rather than treated as uniformly launched capabilities.
- Recommendation, **not an accepted migration**: EVM-first new investment,
  explicit EraVM compatibility, shared payment/recovery runtime and separate
  account/fee/settlement adapters. sed-lite remains the current EraVM main profile.
- Earlier Account + NativePerTxLimitHook deployment proposal is on hold and
  unapproved. No more funding, key loading, signatures, broadcasts, deployments,
  default-chain changes, wallet migrations, dependencies, commits or releases.
- Updated version recommendation: capability decision batch first; optional
  isolated1.1.1 maintenance patch;2.0 supervised payment reliability;2.1 one
  Agent Payment/x402 pilot;2.2 enforceable bounded automation. Proposed scopes,
  criteria and unresolved facts are in the version roadmap, not current support.
- Next proposed implementation, after approval: smallest capability contract,
  isolated no-key OS reads and offline EVM payment evidence; no automatic write
  support. Any live write, deployment, paid model or provider credential requires
  separate explicit scope/budget approval.
- This batch changes documentation only; source/code and existing evidence were
  reviewed, not re-executed. Validation passed: `pnpm docs:check-links` (90 files),
  `git diff --check`, and explicit whitespace checks for both new Markdown files.
  No functional/typecheck/build/release or live-network gate rerun in this doc batch.

## Era312 contract preflight batch 1 (2026-12-24)

- Owner direction: start funded312 development/testing and contract evolution.
  No further spending, deployments, key loading or proxy-upgrade authorization
  was inferred from that direction.
- Added `pnpm preflight:era312-contracts -- --chain-id 312`: no-key SDK request
  generation and read-only estimates for the existing `sed-lite` account plus
  three policy hooks. Explicit312 only; public-config selection, HTTPS/redirect
  guard, method allowlist,40-request ceiling,15-second request timeout, sanitized
  errors, chain/L1 and block rechecks, and exclusive report creation.
- Native account recipe stays `create2Account` with its exact EOAValidator
  dependency; hooks stay `create`. Does not import dotenv-loading deployment
  modules or legacy addresses. Missing generated artifacts fail before RPC;
  compile first. Fixed the account-profile README's incorrect tracked-artifact
  claim: local artifacts are Git-ignored/generated, packaged artifacts separate.
- Recompiled55 Solidity files successfully with installed zksolc1.5.15 and
  zkvm-solc0.8.30-1.0.2. No Solidity source or compiler/dependency upgrades.
- [Live312 report](../../evidence/contract-preflight/2026-12-24-era312-contracts.json):
  15 read RPCs, identities312/11155111 and pinned block hash rechecked; required
  factory/system deployer code found and all four estimates passed. Fee proposal
  sum0.000871063505 test ETH applies130% gas and130% price independently, not a
  batch simulation or a guaranteed/approved spending cap. Balance remains
  0.050114014730650436 ETH. No key parsed, signing, broadcast, deployment,
  paymaster funding or global/session/config changes in this batch.
- 42 focused offline tests and all100 release-script tests pass; the new checks
  are in the gate. Account-profile typecheck, syntax and88-file Markdown link
  checks pass. Functional contract/AA/payment execution is still unaccepted;
  estimates are not behavior
  or authorization proof. Legacy300 deployment utilities remain unsupported
  on312; the default DeFi gate is unchanged.
- Historical spending proposal — remains on hold/unapproved after ADR-0002 adoption:
  Account + NativePerTxLimitHook only, buffered
  independent quotes0.0006190594475 ETH; obtain a separate hard gas-fee ceiling
  before signing. Account funding, enabling Hook, native-send/policy-denial and
  payment settlement/recovery remain subsequent explicitly bounded acceptance.

## Authorized Era312 funding completed (2026-12-24)

- Source/recipient: `0x523226698d86a8696D90C1fbfd3DFFfeBA5ccD28`;
  Ethereum Sepolia11155111→Era Testnet312. Owner authorized existing test-key use,
  principal0.05 test ETH and combined L1/L2 fee cap0.005; maximum debit0.055.
- Installed SDK6.21.2 built the native-ETH Bridgehub `requestL2TransactionDirect`
  transaction, not the zero-address legacy ERC20/WETH bridges. Both chain IDs,
  hub→chain mapping, code, base token, signer, nonce, recipient/refund address,
  empty calldata/dependencies, balance and maximum cost checked before signing.
  Fresh estimate and simulation passed. The312 default DeFi gate stays closed.
- L1 hash `0x558970b38d9fd115a3e22a1c0a27f3cb1ac5d8fe9676dcb7ab450dcec205f752`;
  successful receipt at block12402608. SDK parsed its priority event to L2 hash
  `0x23331e9804e49fbb08de16b4cf03c4aaa0a655ace443d55b3800707394715675`;
  successful receipt at312 block52598. Sender/recipient/value/calldata and
  canonical receipt block hashes verified; L1 had11 confirmations at observation.
- L1 fee0.000001511097811886 ETH + L2 execution fee0.000069175847578416 ETH
  =0.000070686945390302 ETH. Unused prepaid L2 gas refund0.000114014730650436 ETH
  explains312 balance0.050114014730650436 ETH; cross-layer accounting matches.
- [Public transaction evidence](../../evidence/network-funding/2026-12-24-era312-deposit.json)
  records checks, unsigned payload, caps and both receipts. Original read-only
  reports remain historical. Durable exclusive local intent and signed hash were
  fsync-persisted before one broadcast; no raw signed bytes or keys in evidence.
- Operational probe syntax and14 offline guard checks pass. No code/dependency,
  wallet/session/global-config, package-version, commit, push or release changes
  in this funding operation. Only documentation and public evidence added.
- Gas funding is no longer blocked at this EOA; this does not establish protocol
  finality, product CLI bridge support, AA/paymaster/session or merchant-payment
  acceptance. No further spending was authorized. Next: scoped preview/policy/
  execution/reconciliation acceptance using an explicitly312-bound wallet/session.

## Independent Era Testnet 312 target (2026-12-24)

This section records the pre-funding integration checkpoint; the later authorized
SDK funding result is recorded above. Earlier no-spending statements describe that
prior increment, not the complete history of December24.

- Owner-approved new dev/test direction is chain312, not a relabel of legacy300.
  `DEFAULT_TESTNET_CHAIN = zksync-era-testnet`; numeric/key resolution uses the
  separate `ZKSYNC_ERA_TESTNET_RPC_URL`. Mainnet324 and old300 entries are retained.
- Fresh setup/request generation uses312; existing config wins, and an existing
  300 wallet's recommendations carry `--chain zksync-sepolia`. No automatic
  config rewrite, wallet/session decryption, migration or deployment copying.
- [New baseline](../../evidence/network-readonly/2026-12-24-era312-baseline.json)
  uses a separate public namespace and built-in official RPC when no new override
  is supplied. Old RPC/tokens/contracts are never inherited. The public address
  may be reused strictly for reads and its source is recorded.
- SDK6.21.2 read-only network/L1/bridge/account/system-code compatibility and live
  provider/tool/packaged-CLI312 reads pass. Explicit300 against312 still rejects.
  [Integration receipt](../../evidence/network-readonly/2026-12-24-era312-integration.json).
- 312 funding route stays Ethereum Sepolia→Era Testnet, never mainnet fallback;
  no CLI bridge command is recommended. SDK discovers zero-valued legacy bridge
  fields. Default DeFi factory rejects312 before signer access; custom factories
  need their own capability controls. Generic wallet writes are not blanket-disabled
  and remain unaccepted, not a tested default execution promise.
- Local typecheck/build, focused CLI62, core307, Agent Pay26, wallet185 and DeFi38
  tests pass. Strict changed-test checks (11 TS files), protocol8 and all four
  final release-gate steps pass. The first gate exposed stale tool-example
  expectations; fixed and full gate rerun. Earlier evidence remains historical.
- Next: estimate the minimum312 transaction and propose budget/funding source,
  then seek spending approval before any transfer/deployment; use a distinct
  wallet/session identity. Complete protected payment execution→merchant settlement
  binding before commercialization claims. Do not run legacy300 deployment tools
  on312 unchanged. No commit/push/version bump/release in this increment.

## Product-aligned testnet baseline (2026-12-24, earlier checkpoint)

This subsection and its linked reports describe the earlier 05:27 UTC checkpoint,
not the later312 registry/default changes above.


- Goal confirmed: prioritize full agent task usability against Polygon Agent CLI,
  then commercial Agent Payment. Historical transaction auditing is not a gate.
- `pnpm baseline:testnet -- --era-chain-id 312` parses public config only, verifies
  identities, pins balance/code/token reads, rechecks chain/block hash, sanitizes
  RPC errors and uses a bounded read-method allowlist. It does not load wallet
  keys/sessions, global defaults or paid models. `--output` refuses overwrites.
- [Fresh live report](../../evidence/network-readonly/2026-12-24-product-baseline.json):
  16 Ethereum + 18 Era read requests, both snapshots rechecked; collection succeeds
  while product/payment acceptance explicitly remains not established. Only the
  configured public address was checked, not all encrypted local wallets.
- Current blockers: product network still 300 vs RPC 312, no Era gas at this address,
  no code at configured Era assets/apps, no fresh signed agent task/payment proof.
  L1 ETH is present; do not request funding before compatibility and budget checks.
- Agent Pay `settlement` / `reconcile` expose/persist local state; they are not by
  themselves chain-verified settlement. Do not equate paid/confirmed labels or
  offline settlement-contract tests with merchant payment acceptance.
- Existing payment suite exposed equal-millisecond recentActivity ordering (23/24).
  Two deterministic tests fail before the minimal report fix; afterwards 26/26 pass,
  preserving timestamps/history and operator-set settlement semantics.
- Baseline script 28/28; focused core 205/205; payment CLI/MCP/chain integrations
  32/32; workspace typecheck, CLI build and Agent Pay build pass. Further checks:
  [validation receipt](../../evidence/network-readonly/2026-12-24-product-validation.json).
  Full workspace test/release gate not repeated this increment.
- Next: explicit current-Era compatibility plan, then separately approved minimal
  transfer with bounded cost; bridge/AA/paymaster deployment and full commercial
  payment binding/verification each need scoped acceptance. No automatic 300→312
  relabeling, wallet decryption, signing, funding, deployment, commit or release.

## December 2026 audit checkpoint

- Assessment and proposed acceptance gates:
  [docs/23-agent-product-audit.md](../../23-agent-product-audit.md).
- Anonymous npm registry verification: 24 published versions; `latest` is
  `1.1.0`, published `2026-10-20`, with `gitHead` `47ec09d`. Local commits
  `3174b68` and `dcb3d92` contain additional MCP changes not in that tarball.
- Local runtime checks on Node `24.14.1` / pnpm `10.30.3`: workspace typecheck,
  original 435 tests, and build pass. New packaged legacy MCP stdio coverage
  verifies discovery, safe calls, input rejection, and clean EOF shutdown.
- The full `pnpm validate:release -- --json` gate also passes, including the
  new stdio regression. The initial offline mock probe reproduced re-execution
  of a checkpoint with an existing broadcast hash (2 mock sends, not a
  real-chain double-payment test). The approved follow-up now rejects both
  calls with zero mock sends; see the implementation checkpoint below.
- Runtime discovery exposes 59 MCP tools, but Agent Pay request/settlement
  surfaces are not yet in the standard tool catalog.
- Recheck Legacy Era / ZKsync OS capability assumptions before expanding the
  account/provider architecture. No migration decision or implementation was
  made in this audit; `sed-lite` remains the current shipped path.
- No real-model task-success baseline or new live-chain validation was produced.
- The approved follow-up removed the embedded credential from local origin
  fetch/push configuration without using it. Owner-side token revocation /
  rotation remains pending confirmation; no credential value is recorded here.

## Safety-patch checkpoint (historical version plan)

- Versioned plan: [docs/24-next-release-roadmap.md](../../24-next-release-roadmap.md).
  The initial sequence was `1.1.1` safety patch, `1.2.0` execution reliability,
  `1.3.0` compatibility and conditional `1.4.0` Agent Pay / guardrailed DeFi.
  The approved breaking execution boundary now targets `2.0.0`; later version
  numbers need rescheduling. Package manifests remain `1.1.0`.
- Shared checkpoint guard is wired into the tools runner/orchestrators and CLI
  run/resume/auto/pay paths. `WORKFLOW_GOAL_ALREADY_SUBMITTED` refuses execution
  when a previous goal records broadcast mode or a tx hash, even if the request
  is subsequently changed to preview. Read-only follow-up remains available.
- New tests first reproduced the deficiency, then passed with the guard:
  tools 10, CLI 5, plus core 5 boundary cases. Preview-to-broadcast and
  funding-to-goal remain available in mock validation.
- Follow-up verification: workspace typecheck, all 456 tests (0 failures/skips),
  build, CLI help, and the post-fix offline probe pass on Node `24.14.1` /
  pnpm `10.30.3`. The full `pnpm validate:release -- --json` gate passes all
  four steps without skips. Markdown links (81 files) and whitespace checks pass.
  An isolated packaged CLI check also returns exit 1 /
  `WORKFLOW_GOAL_ALREADY_SUBMITTED` in JSON with unavailable local RPC URLs.
- This patch does not close concurrent-read races, submission-before-save
  crashes, ambiguous RPC outcomes without a local record, or direct calls
  without a checkpoint. Do not claim exactly-once execution or confirmed payment.
- No account architecture migration, live transaction, paid model call, version
  bump, publish, push, dependency change, or AGENTS change was performed.

## 1.2.0 batch 1: recovery design and offline evaluation (historical checkpoint)

- [ADR-0001](../../adr/0001-workflow-execution-recovery.md) is Proposed: a
  single-host independent execution record with request-level exclusion,
  explicit submitting/unknown handling, and safe persistence. Owner approval
  is still needed before integrating this storage architecture into broadcast.
- `pnpm eval:workflow` is now a workspace-only executable L1 evaluation. The
  [guide](../../25-workflow-evaluation.md) and
  [tracked baseline](../../evidence/workflow-evaluation/2026-12-22-baseline.json)
  show 30 scenarios: 24 pass, 6 unmet, 0 driver errors; strict exit 1.
  Three consecutive full runs produced identical observations, with zero
  network attempts and zero real transactions. Do not call this model task
  success, actual provider-policy enforcement, or onchain confirmation.
- A04/A05/A06 reach the mock write provider with mismatched intent / missing
  recipient / missing amount. R03/R04/R05 reach mock acceptance twice under
  concurrent contexts / acceptance-then-timeout / post-acceptance-save failure.
- Final verification on Node `24.14.1` / pnpm `10.30.3`: workspace typecheck,
  all 463 tests (0 failures/skips), build, and CLI help pass. This includes
  seven evaluator tests and the full agent-tools suite (80 tests); passing
  tests verify reporting correctness, not satisfaction of the six product gaps.
- `pnpm validate:release -- --json` passes all four steps: release-script tests,
  packaged release gate, agent-tools tests, and CLI tests. Markdown links
  (83 files), evaluator syntax checks, and whitespace checks pass. The final
  strict evaluation still exits 1 with unchanged 24/30 observations.
- No production provider, submission, storage, account, dependency, package
  version, or AGENTS change was made in this batch; no commit/push/publish.
- Next: shared runtime input checks, followed by approved journal/exclusion
  integration and actual multi-process / kill-at-boundary offline tests.

## 1.2.0 batch 2: shared input checks and local journal foundations

- Owner approved ADR-0001 option B on `2026-12-22`. Direction is accepted;
  legacy/custom-adapter compatibility and production submission wiring remain
  separate work. See [implementation boundaries](../../26-local-execution-store.md).
- Shared core execution checks now reject mismatched intent, missing/malformed
  native/token recipients and amounts, invalid token metadata, and non-boolean
  execution switches before provider writes. CLI run/resume/auto/pay, tools,
  SDK dispatch and registered MCP handlers have regression coverage.
- The [current L1 report](../../evidence/workflow-evaluation/2026-12-22-input-validation.json)
  is 27 pass / 3 unmet / 0 driver errors, strict exit 1. Three consecutive full
  runs agree; only A04/A05/A06 observations differ from the preserved historical
  24/30 baseline. Network attempts and real transactions are zero.
- Internal journal implementation has explicit preparation, immutable payment /
  approval-reference binding, cross-process exclusion, write-before-submit, and
  conservative submitting/unknown replay barriers. No TTL/PID lock clearing.
  It is NOT wired to existing payment entrypoints: R03/R04/R05 remain unmet.
- Encryption-key initialization now publishes a complete key exclusively rather
  than overwriting competing creators; existing keys and encryption format stay
  unchanged. Durable journal writes are separate from legacy in-place storage.
- Storage tests include eight-process missing-key startup, two-process submission
  competition, IO fault injection, and verified SIGKILL/new-process recovery at
  four boundaries. These are mocks on local macOS, not hardware power-loss,
  shared-filesystem, real permission, RPC or chain-confirmation evidence.
- Verification on Node `24.14.1` / pnpm `10.30.3`: workspace typecheck,
  all 537 tests (0 failures/skips), build and CLI help pass. This adds 74 tests
  over batch 1: core 50, tools 6, CLI 18. Markdown links (84 files), fixture
  syntax checks and whitespace/credential-pattern review pass.
- The first broad run hung in an existing local hosted-recovery smoke test
  after its child CLI exited; it was stopped, not counted as a pass. Focused
  recheck and serialized broad rerun pass. No unrelated relay code was changed;
  the harness's late child-close listener remains a follow-up reliability risk.
- `pnpm validate:release -- --json` also passes all four steps without skips:
  release-script tests, packaged release gate, agent-tools tests and CLI tests.
  The strict 30-scenario evaluation remains a separate exit-1 result, not a
  waived failure or a completed `1.2.0` acceptance gate.
- No real wallet storage, live transaction, paid model call, account migration,
  dependency/version/AGENTS change, commit, push or publish was performed.
- Next: finalize explicit new-request provenance / legacy v1 / custom-adapter
  compatibility before wiring the shared payment boundary. Incompatible public
  behavior requires a separately approved major-version decision, not a silent
  fallback or automatic journal seeding from an empty checkpoint history.

## 2.0.0 batch 3: approved compatibility boundary and actual payment wiring

- Owner explicitly approved the three breaking changes and the `2.0.0` development
  target on `2026-12-22`. This does not authorize publishing, live transactions,
  automatic legacy migration, account/VM changes, or a package-version bump.
- Native/token workflow broadcast now goes through a shared execution-store
  contract in core, CLI run/resume/auto/pay and tool/SDK/MCP wrappers. New request
  provenance is exclusively reserved before checkpoint save. Broadcast preflight
  refuses legacy/locked/uncertain requests before wallet readiness or automatic
  approval; execution still rechecks under exclusion. Public approval material
  and effective fee selection are bound after sync and before submitting.
- Legacy v1 without provenance cannot broadcast; anonymous workflow payment
  broadcast and custom persistence without an execution store explicitly refuse.
  Preview/read-only paths remain available, subject to the existing saved-goal
  replay guard. No silent default-disk fallback or auto-seeding from empty history.
- Checkpoint saves/deletion do not erase the journal. Submission precedes optional
  checkpoint result saving only after a durable submitting barrier. Any callback
  exception/result-persistence uncertainty is non-retryable under the same identity.
- `workflow show` / get-checkpoint tool include independent execution evidence;
  SDK context executionStore.inspect can also inspect reserved orphan identities.
  Ordinary workflow readiness is still not a transaction confirmation status.
- Implicit native/token funding broadcast refuses rather than claiming goal
  protection. Explicit funding, raw send, DeFi, other request IDs/storage roots,
  old-version writers and hardware power-loss are outside this batch's guarantee.
- Original catalog v1 is preserved. Its R03–R05 expectations now pass; P05's old
  passthrough error code intentionally differs from conservative unknown handling.
  Default catalog v2 changes only P05 and adds a same-request retry with unchanged
  provider-call/acceptance counts. Never report v1 and v2 as identical catalogs.
- Wrapper tests include real independent processes contending for the same request
  and verified SIGKILL/new-process checks at prepared/submitting/accepted/submitted
  boundaries. No stale-lock deletion, real RPC, signature, model or asset transfer.
- Final validation on Node `24.14.1` / pnpm `10.30.3`: focused 56 tests,
  workspace typecheck, all 587 tests (core 70 / pay 24 / wallet 11 / DeFi 37 /
  tools 121 / CLI 324; zero failures/cancellations/skips), build, CLI help and
  all four `pnpm validate:release -- --json` steps pass without skips.
- Refreshed full-catalog evidence: v2 30 pass / 0 unmet / 0 errors in two
  consecutive runs with identical observations; v1 29 pass / 1 unmet / 0 errors,
  strict exit 1, P05 only. R03-R05 each observe one mock acceptance. Original
  v1 criteria match both historical reports; no external network/transactions.
  The batch-2 537-test / 27-of-30 checkpoint above remains historical.
- Batch 3 is locally complete, not the full 2.0.0 target. Its next bounded work
  was read-only receipt lookup/reconciliation; batch 4 below now implements that
  extension without reopening the irreversible submission barrier. Live/testnet
  and paid evaluation still need separate approval.
- No new production dependencies, AGENTS edits, version bump, automatic migration,
  commit/push/publish or access to real wallet storage. Owner-side rotation of the
  previously removed Git credential remains unconfirmed.

## 2.0.0 batch 4: read-only receipt lookup / reconciliation

- Owner approved continuing with original-request read-only receipt lookup, not
  clearing locks, resending, or writing journal/checkpoint state. Real RPC/assets,
  paid models, package changes and publishing remain unauthorized.
- Shared core `reconcileWorkflowExecution`, CLI `workflow reconcile --request-id`
  and SDK/MCP `workflowReconcileTool` use only independent provenance/action/hash.
  They do not load a current wallet/checkpoint or import legacy lastRun hashes.
  Strict input permits only requestId, no replacement hash/network/broadcast/unlock.
- Optional wallet-provider `getTransactionReceipt` reads actual RPC chain ID,
  receipt and same-height block hash/transaction membership. Existing custom
  provider implementations remain valid; missing read capability is an explicit
  error when a hash exists. Custom storage never falls back to default disk.
- Observations: no-evidence / untrusted-evidence / no-hash / not-found /
  included-success / included-reverted / inconsistent. Transport or malformed
  data stays an error, not not-found. Output always has resubmissionAllowed=false,
  finality=not-assessed and paymentVerified=false; ok=true is not payment success.
- Locked/orphaned unknown records with stored hashes are inspectable. Unknown
  without a hash remains unresolved. No finality/confirmed/failed journal state,
  token settlement verification, durable observation/reorg history or automatic
  recovery has been added. Underlying RPC/adapter trust is not replaced by a proof.
- Expanded focused core/storage/provider/tools/CLI/schema/export/registry checks
  pass (116 tests). Two new regressions first reproduced read-side initialization:
  decrypt now requires the existing key, and inspection does not create missing
  standard directories. Encryption format and write-time initialization unchanged.
  File-byte/inode/mtime/mode and directory-entry checks cover these offline cases.
  Follow-up sends remain refused after success, revert, missing receipt, inconsistent
  block and RPC failure.
- Final serial verification on Node `24.14.1` / pnpm `10.30.3`: workspace typecheck,
  all 630 tests (core 86 / pay 24 / wallet 21 / DeFi 37 / tools 132 / CLI 330;
  zero failures/cancellations/skips), build, top-level/reconcile help and all four
  `validate:release` steps pass without skips. Installed-package SDK/core export,
  standard/MCP tool registration and no-evidence CLI lookup are checked.
- New batch-4 reports: [v2](../../evidence/workflow-evaluation/2026-12-22-reconciliation-v2.json)
  30/30 in two runs with identical observations; [v1](../../evidence/workflow-evaluation/2026-12-22-reconciliation-v1.json)
  29/30, P05 only, strict exit 1. Both match batch-3 submission observations;
  the 30 scenarios are not new receipt tests. Historical files/catalogs preserved.
- Batch 4 is locally complete, not full 2.0.0 readiness. Next is finality and
  asset-settlement semantics/test design, not auto-retry or recovery writes.
  Live/testnet and paid host/model evaluation remain separately gated.
- Historical batch-3 reports and both scenario catalogs remain unchanged. No
  live RPC/chain, real signature/asset movement, paid host/model call, production
  dependency, version bump, migration, commit/push/publish or AGENTS edits.

## 2.0.0 batch 5: executable offline settlement contract

- Owner approved finality / asset-settlement design and offline tests, not
  production confirmation, journal writes, lock recovery, retry, live RPC/assets,
  paid host/model evaluation, migration, version changes or publishing.
- New [evidence contract](../../27-settlement-evidence-contract.md) separates
  inclusion, original-action/envelope matching, asset evidence and finality.
  The pure reference implementation is under core `tests/fixtures`, not `src`,
  build output or CLI/SDK/MCP exports. Production reconciliation is unchanged.
- Fixtures explicitly declare direct EOA envelopes; current journal cannot
  establish accountKind/profile/execution encoding. EraVM native-AA, unknown or
  missing account path stays unsupported even for matching-looking transactions.
  Default sed-lite has NOT acquired EOA-derived settlement support.
- Native success is only call evidence; exact ERC20-shaped Transfer is only event
  evidence. Zero/self transfers, missing/partial/removed/mixed/duplicate logs,
  fees/refunds-shaped events, unknown token behavior and exact integer amounts
  have counterexamples. These are fixtures, not execution of token contracts.
- No chain finality policy or confirmation/time threshold is selected. RPC marker
  relations are unsupported/inconsistent, never verified, including chain 300/324.
  All model outputs fix paymentVerified=false / resubmissionAllowed=false.
- Online research returned no usable web content; direct official-page fetches
  failed. Research uses versioned local official-docs source and installed
  zksync-ethers 6.21.2, not verified current network configuration or chain behavior.
  Existing Agent Pay settlement is a state projection/manual reconciliation, not
  a chain-verification primitive; it was reviewed but not changed or reused as proof.
- Focused contract checks pass 123/123; explicit experiment/test typecheck passes
  (tests are outside the src tsconfig); core regression passes 209/209.
  Serial workspace typecheck, all 753 tests (core 209 / pay 24 / wallet 21 /
  DeFi 37 / tools 132 / CLI 330; zero failures/cancellations/skips), build,
  top-level/reconcile help, all four validate:release steps without skips, and
  docs links (85 files) pass. Evidence source digests and scoped diff/credential checks pass.
  Source/test evidence digests match; model is absent from src imports/core dist.
  Historical catalogs/reports unchanged; their batch-4 results above are not rerun claims.
- Batch 5 is locally complete as design/offline evidence, not production settlement
  or full 2.0.0 readiness.
- Next bounded work: offline evidence adapter / binding design for the main
  EraVM native-AA path, including actual execution address and failure propagation,
  before proposing production settlement or storage/public contract changes.
  No live acceptance, release, commit/push, dependency, lockfile or AGENTS change.

## 2.0.0 batch 6: offline sed-lite execution adapter / binding proposal

- Owner approved continuing main-path AA evidence work, not production settlement,
  storage/journal/public API changes, live RPC/assets/signing, paid models or release.
- [Candidate adapter/binding contract](../../28-sed-lite-execution-binding.md):
  implementation is only in wallet-provider tests/fixtures, not src/runtime exports.
  It reuses the unchanged batch-5 identity/inclusion checks with AA forced (never
  EOA relabeling), then binds request/chain/approval, resolved sender, encoding,
  envelope and a normalized synthetic bootloader struct.
- Existing SDK 6.21.2 population runs with secret=undefined, signTransaction denied,
  all chain/nonce/gas/fees prefilled and a deny-all provider stub. Both native/token
  yield type 113 and resolved account sender, with zero RPC/provider/signing calls.
  Hash/block anchors and the required struct are fixtures, not SDK-produced evidence.
- Value/reserved[1]/uint128 source semantics are modeled; every unexplained nonzero
  reserved field stays unsupported. Self/batch/outside/system calls, mixed identity,
  bad encoding/amount and missing bindings cannot become payment confirmation.
  Real ABI batch encoding tests are not contract/EraVM execution.
- Every candidate output fixes profileVerified=false, paymentVerified=false,
  asset=not-assessed and resubmissionAllowed=false. Source-digest pin is a review
  gate, not deployed-code identity or authorization verification.
- 94 focused tests and explicit test/model typecheck pass; wallet regression
  passes 115/115. Serial workspace typecheck, all 855 tests (protocol Vitest 8 /
  core 209 / pay 24 / wallet 115 / DeFi 37 / tools 132 / CLI 330; zero
  failures/cancellations/skips), build and top-level/reconcile help pass.
  Initial release gate CLI: 327/330 pass, with 3 timeouts (hosted recovery, wallet
  status, workflow await-local); its other three stages passed. The three affected
  files then passed serial retesting (15/15), and the unchanged full
  `pnpm validate:release -- --json` rerun passed all four stages without skip flags
  or timeout/assertion changes. Original failure retained; root cause remains
  unestablished and timing reliability is not claimed fixed. Docs links (86 files),
  evidence/history digests and scoped diff/credential checks pass.
  New [evidence](../../evidence/sed-lite-execution/2026-12-22-offline.json)
  retains source digests and individual results; prior batch-5 source/report and
  all historical workflow catalogs/reports remain unchanged.
- Official AA design page was readable this batch for architecture background;
  it is not chain deployment/migration/finality acceptance. Batch-5 failed-online
  research history remains unchanged.
- Pending decision: only NEW requests get a new schema revision with immutable
  action.execution (accountKind, profile, executionAddress, encoding). This is a
  proposal, NOT implemented. Old v1 inspect/reconcile and replay barriers must
  remain; v1 prepared/reserved broadcast compatibility must be decided explicitly.
  No silent backfill/migration, retry identity, schema bump, dependency, lockfile,
  version, AGENTS edit, commit/push or publish occurred.

## 2.0.0 batch 7: new-request execution binding (locally complete)

- Owner approved v2 only for new identities; no v1 backfill/migration. Existing
  trusted v1 reserved/prepared requests keep their old broadcast path and sender
  guard; missing-provenance/uncertain/locked requests remain blocked.
- Implemented request/journal revision checks, immutable four-field execution
  snapshot, explicit new-allocation adapter negotiation and a pure default-provider
  encoding descriptor. Unknown custom encoding/profile stays unspecified/null.
- Binding is captured after sync and durable under the existing lock before
  provider access; wallet/goal snapshots prevent caller mutation during awaits.
- Final focused core/provider/tool/process/CLI/SDK/MCP/receipt checks: 112/112
  pass (83 newly added tests; remaining checks are existing regressions). Explicit
  new-test + affected CLI-test typecheck passes with .ts-import support and public
  wallet/goal JSDoc annotations on the shared .mjs fixture (no runtime change).
  Workspace typecheck, all 938 tests (protocol Vitest 8 / core 252 / pay 24 /
  wallet 121 / DeFi 37 / tools 160 / CLI 336; zero failures/cancellations/skips),
  build and top-level/reconcile help pass. Catalog v2 passes 30/30 twice; original
  v1 stays 29/30 (P05 only, strict exit 1). Observations match prior batch reports.
  New [binding evidence](../../evidence/execution-binding/2026-12-22-local.json)
  pins 19 source/test/release-check digests. New catalog
  [v2](../../evidence/workflow-evaluation/2026-12-22-binding-v2.json) /
  [v1](../../evidence/workflow-evaluation/2026-12-22-binding-v1.json) reports
  preserve historical artifacts. Full `pnpm validate:release -- --json` passes all
  four stages on its first run this batch, without skips or timeout/assertion
  relaxation. The strengthened installed SDK smoke uses the actual packed artifact
  to validate v2 binding, locked submitting state and mock callback ordering; no
  provider/signing/RPC is involved. Docs links (86 files), diff/credential checks,
  all 15 historical digest pins and 19 current source pins pass.
- No real RPC/signing/assets/models, receipt-confirmation/state-recovery changes,
  dependency/lockfile/version changes, migration, commit/push or release.

## 2.0.0 batch 8: opt-in transaction envelope observations

- Stage baseline `e86a6b8` committed the prior seven batches on
  `feat/workflow-execution-v2` after the 2026-12-23 recheck: 938/938 tests,
  typecheck/build/help, four-stage unskipped local release gate and docs pass.
  No push/version bump/publish. Owner-side historical token rotation is still
  pending confirmation; do not treat credential removal as revocation.
- Continued development is scoped to an optional original-chain/hash RPC
  envelope on existing reconcile: `--include-transaction` / includeTransaction.
  Defaults, storage/lock behavior and no-resubmission semantics stay unchanged.
- Envelope collection is implemented across shared core/provider/CLI/SDK/MCP.
  Focused checks pass 100/100, including existing regressions; workspace tests
  pass 996/996 (58 new). Explicit strict typecheck covers all seven focused test
  files, including corrected related-test union narrowing/JSDoc types without
  weakening runtime assertions. Workspace typecheck/build/help, all four local
  release-gate stages and docs links (86 files) pass without skipped stages or
  timeout/assertion changes. Actual packed SDK smoke validates the opt-in original
  query and envelope using normalized fake callbacks, not provider/RPC access.
- New [local evidence](../../evidence/transaction-observation/2026-12-23-local.json)
  pins 20 current source/test files and 34 preserved historical artifacts/catalogs/
  offline models. Catalog [v2](../../evidence/workflow-evaluation/2026-12-23-envelope-v2.json)
  passes 30/30 twice; [v1](../../evidence/workflow-evaluation/2026-12-23-envelope-v1.json)
  remains 29/30, P05 only, strict exit 1. Observations match prior batches.
- No external RPC, signing/funds/models, state/lock/schema changes, dependencies,
  package version bump, push or publish. This is not a deployed profile, internal
  AA execution, settlement/finality, real host/model or completed 2.0.0 claim.

## Current public baseline

- first proof path:
  `setup -> start -> wallet create --await-local -> next -> pay`
- explicit machine output path:
  `zk-agent --json ...` or `zk-agent --format json|text ...`
- `start` is the public first-touch command; `next` remains the canonical
  runtime contract
- `pay` is the public flagship send shortcut; `workflow pay` remains the
  scoped execution form
- `mcp` is the AI-native stdio entrypoint and is backed by
  `packages/agent-tools`
- package imports now expose a small AI-native library surface through
  `zk-agent-cli` and `zk-agent-cli/mcp`
- `suite` is the default post-flagship packaged surface
- Agent Pay public shell:
  `submit -> payment next -> approval -> workspace -> handoff -> feed`
- current public hosted-preview proof:
  `payment publish -> payment serve -> verify-preview`
- hosted approval remains the single-host fallback path, not the default
  onboarding story
- current public boundary:
  local-first workbench and operator-controlled hosted preview, not a
  multi-tenant control plane

## Current stable-line focus

- keep the shipped baseline stable:
  `setup -> start -> wallet create --await-local -> next -> pay`
- keep the shell machine contract explicit through:
  `--json` and `--format json|text`
- keep the MCP entrypoint thin and tool-backed:
  `npx zk-agent-cli mcp`
- treat `1.1.0` as the first packaged MCP baseline, not as the final
  ecosystem-integration endpoint
- keep Agent Pay attached to the same runtime through:
  `submit -> payment next -> approval -> workspace -> handoff -> feed`
- keep hosted-preview proof bounded as:
  `payment publish -> payment serve -> verify-preview`
- make machine-readable output explicit before adding new distribution surfaces
- keep `sed-lite` as the primary AA/session path
- keep `validate:release` as the minimum release gate while broader product
  work continues

## Active roadmap order

1. accepted ADR-0002: capability contract, isolated OS reads and offline EVM evidence
2. `2.0.0` payment-ready core: supervised reliable execution, settlement and Agent tasks
3. `2.1.0` B2B pilot: business identity/approval, one buyer/supplier, delivery and reconciliation
4. `2.2.0` bounded automation: enforceable scope, budget, expiry and revocation
5. conditional `2.3.0` enterprise integration, e.g. one approved Prividium/business-system target
6. necessary funds/swap/bridge routes by demand; broad DeFi/identity/TEE/platform deferred

Optional isolated1.1.1 maintenance work is separate. This is a plan, not completed
B2B support, a default-chain migration or a spending/release authorization.

## Main execution constraints

- do not build MCP or framework adapters on top of evolving human-readable CLI
  text
- prefer `packages/agent-tools` as the reusable tool contract
- do not broaden DeFi into many protocols before one swap path and one bridge
  path are validated
- do not move the default AA path to third-party vendor stacks in this cycle
- do not present Agent Pay as a hosted control plane before API, evidence, and
  tenant-boundary primitives exist

## Deferred beyond `1.1.0`

- broad multichain or protocol breadth without validated guardrails
- vendor-first AA migration beyond the current `sed-lite` default path
- hosted multi-tenant claims before platform primitives exist
- public identity or reputation surfaces as a near-term release goal
- Polygon-style `x402` parity

## Restart points

Read first:

- `README.md`
- `packages/zk-agent-cli/README.md`
- `skills/QUICKSTART.md`
- `PLANS.md`
- `docs/10-operator-json-contract.md`
- `docs/11-npm-release-gate.md`
- `docs/17-release-checklist.md`
- `docs/18-agent-pay-architecture.md`
- `docs/20-agent-pay-demo-narrative.md`

Primary implementation entrypoints:

- `packages/zk-agent-cli/src/cli.ts`
- `packages/zk-agent-cli/src/lib/io.ts`
- `packages/zk-agent-cli/src/commands/setup.ts`
- `packages/zk-agent-cli/src/commands/payment.ts`
- `packages/zk-agent-cli/src/commands/suite.ts`
- `packages/zk-agent-cli/src/commands/next.ts`
- `packages/zk-agent-cli/src/commands/relay.ts`
- `packages/zk-agent-cli/src/lib/operator-suite.ts`
- `packages/agent-tools/src/create-toolset.ts`
- `packages/agent-tools/src/create-zksync-toolset.ts`
- `packages/agent-tools/src/run-tool.ts`
- `packages/zk-agent-cli/scripts/release-check.mjs`

Validation shortcuts:

- doc-only changes:
  `git diff --check`
- machine-contract or public-shell changes:
  `pnpm validate:release`
- hosted-approval behavior changes:
  `pnpm validate:rc`

## Consolidated delivery milestone: payment recovery plan (2026-12-23)

- Shared `planWorkflowRecovery`, CLI `workflow recovery-plan`, SDK/MCP
  `workflowRecoveryPlanTool`: local-only by default; explicit receipt/envelope reads
  reuse original-ID reconciliation. No wallet/checkpoint required.
- Typed next actions distinguish an approval-gated read-only tool call from manual
  stops. No automatic polling, first-broadcast authorization, resubmission, lock
  clearing, journal migration, finality or settlement verification.
- All 27 new tests and explicit strict typechecks for both test files pass;
  workspace typecheck/build, CLI help and 86-file docs link check pass. All four
  unskipped release-gate stages pass (release scripts 1.836s; installed package
  85.510s; complete tools 17.954s; complete CLI 93.167s). Real legacy MCP stdio
  transport and packed SDK next-action follow-up are covered with synthetic data.
- The first workspace run passed protocol/core/pay/wallet/DeFi, then caught the
  tool registry's old exact count. After updating 59 -> 60 (keeping exact names /
  counts), tools and the not-yet-run CLI suite passed in the final full gate.
  No redundant second whole-workspace run or new catalog evidence copies.
- No new dependencies, version bump, live RPC, signing/funds/models or publishing.
- Delivery cadence: focused checks while coding, one full gate at milestone end;
  reuse prior fixed catalogs/evidence rather than copying the same reports.
- Remaining release blockers are still trusted AA execution/deployment and asset /
  finality verification, plus approved real-chain and host/model acceptance.
  This milestone must not be presented as completion of 2.0.0.

## Existing local test inputs: inventory confirmed (2026-12-23)

The existing test environment is present; do not describe the Sepolia inputs as
missing or request the entire setup again. This inventory used local metadata and
public deployment fields only, with no RPC, wallet decryption, signing or model call.

- Project `.env` contains ZKsync/Ethereum Sepolia RPC settings, the test wallet
  address, test/fee-token and paymaster addresses, three sed-lite hook addresses,
  token-directory settings and swap/router addresses. Secret values were not
  printed or copied. `.env` is Git-ignored and untracked.
- Seven saved deployment records exist under
  `packages/paymaster-test-assets/deployments/` and
  `packages/account-profiles/deployments/`, dated June 14-23, 2026. Both configured
  test/fee-token addresses match the EraVM token and paymaster's allowed token;
  the configured paymaster and all three hook addresses match their saved records.
  The older non-EraVM token record is not the selected test token, not a new bug.
- Default local storage contains 13 wallet records, including `main`,
  `sed-lite-sa-v1` and `sed-lite-sa-v2`; only filenames were inventoried. Their
  encrypted contents, networks and current permissions were not loaded or verified.
- Existing reports under the default storage's `reports/` include 3 hosted-operated
  baselines, 15 hosted-recovery reports and 4 payment-hosted-preview reports.
  Latest filenames in those groups are dated August 27, September 29 and October 2,
  2026 respectively. These are historical hosted/approval/preview evidence, not
  real-model payment benchmarks or acceptance of the December execution protocol.
- Historical sed-lite live-test results are documented in
  `docs/09-sed-lite-profile.md`; saved deployment JSON and that narrative do not
  establish current deployed-code identity, balances, receipts or finality.
- Safety-relevant mismatch: the existing local runtime config's `defaultChain` is
  `zksync-era`, while the test environment above is Sepolia. Any later live test
  must explicitly select and verify its network/account; do not silently change
  global config or assume that a wallet named `main` is a testnet wallet.
- No model/provider-budget or maximum-spend/gas budget fields were found in the
  project `.env`. That limited check does not establish that no prior authorization
  exists elsewhere. Contract-cap examples are not a fresh spending authorization.

Next work should reuse these existing inputs and only identify genuinely missing
verification or incremental authorization, rather than asking for all parameters.

## Two-testnet live read-only checkpoint (2026-12-23)

Executed against the existing project configuration at **12:57–13:03 UTC**
(20:57–21:03 Asia/Shanghai), with only public wallet data. Evidence:
[`docs/evidence/network-readonly/2026-12-23-testnets.json`](../../evidence/network-readonly/2026-12-23-testnets.json).

| Observation | Era configured testnet RPC | Ethereum Sepolia RPC |
| --- | --- | --- |
| RPC chain ID | **312**, not product registry's 300 | **11155111**, expected |
| Head progress | 51366 → 51369 across separate observations | 12396361 → 12396362 |
| Test address ETH | **0** at block 51366 | **0.366098924526769684** at block 12396361 |
| Configured tokens | Test fee token / USDC / USDT addresses have no code | USDC **59**, USDT **0**; code/decimals/symbol/balance reads succeed |
| Configured contracts | Paymaster, three hooks, two routers and factory all have no code | No L1 app contracts tested |

The initial Era probe expected 300 and stopped after `eth_chainId`. Official
network details now list 312, and the 2026-11-20 migration announcement describes
a **fresh deployment** replacing 300. The configured endpoint matches the official
public RPC. Follow-up queries explicitly expected 312 and did not register it in
the product, rewrite old chain-300 records, or silently change the global mainnet
default. The old inventory above remains valid as local historical input, **not**
as proof that those contracts or balances exist on 312. Empty code is an observation
on 312, not a claim that contracts were deleted from the historical 300 chain.

Actual product read paths were tested through a temporary method-allowlisted proxy
and isolated CLI storage, without loading a wallet session:

- `ZkSyncWalletProvider.getBalances`, `callContractTool` and actual
  `zk-agent --json call --mode read --chain zksync-sepolia` all returned success
  labeled **300** while the upstream RPC returned **312**. This is a reproduced
  chain-identity validation gap, not successful Era compatibility acceptance.
  The empty-data call targeted the configured no-code public wallet, not a token.
- Actual CLI `call --chain ethereum-sepolia` and wallet-provider `getBalances` reject
  the chain as unsupported. Raw L1 RPC reads working does not imply generic wallet
  CLI support; existing DeFi L1 bridge/deposit paths were **not** tested here.
- The existing original-chain-300 receipt and transaction readers correctly reject
  this endpoint with `WORKFLOW_RECEIPT_CHAIN_MISMATCH` and
  `WORKFLOW_TRANSACTION_CHAIN_MISMATCH`. No historical hash was reclassified as new
  payment evidence, and no existing workflow journal was changed.

Next blocking work: explicit current-Era versus legacy-chain handling and fail-closed
chain validation, before approving any funding, compatible asset/profile deployment,
or live payment/bridge acceptance. A constants-only 300 → 312 replacement is not
validated and must not silently migrate session approvals or workflow identities.
No signing, broadcast, deployment, wallet decryption, paid models, mainnet requests,
production code/dependency/version changes, push or release occurred.

## Fail-closed wallet RPC chain identity (2026-12-24)

Implemented the fix for the December 23 generic-read mislabeling, without changing
chain mappings, wallet approvals, workflow identities or deployment history.
Evidence: [chain guard fix](../../evidence/network-readonly/2026-12-24-chain-guard.json).

- `getBalances`, `call`, `getFundingInfo`, wallet inspection (the shared native/token/
  contract write preflight), nonce-based smart-account prediction and every actual
  deployment now verify a fresh `eth_chainId` before business reads, key access or signing preparation. Wallet
  metadata inconsistent with the registry fails before RPC (`WALLET_CHAIN_MISMATCH`).
- Stable errors: `RPC_CHAIN_MISMATCH` with configured `expectedChainId` and decimal
  string `actualChainId`; `RPC_CHAIN_INVALID` for malformed IDs/envelopes;
  `RPC_CHAIN_QUERY_FAILED` for transport/server errors without raw endpoint/error
  text. Successful output shapes and original `WORKFLOW_*` receipt/envelope guards
  remain unchanged. No fallback or automatic network migration.
- Real CLI regression exposed SDK startup/discovery retry loops after failed chain
  queries. The guard now uses a clone of the same SDK connection for one bounded
  request (15 seconds / one attempt), without starting discovery or disabling the
  SDK's later normal network checks. HTTP 429/503 and RPC errors exit cleanly.
- Final regressions: **51 passed** (35 provider, 8 tool/SDK/MCP, 8 real child-process
  CLI); full wallet **179/179**, DeFi **37/37**, workspace typecheck/build and strict
  checks of all three touched TS test files pass. The first wallet run exposed
  five old preview fixtures missing the new probe stub; those read-only testnet
  probes were rejected before key access, and the fixtures are now explicitly offline.
- Live recheck at **2026-12-24 02:44:46 UTC** (10:44:46 Asia/Shanghai): existing RPC
  reports **312**. Provider balance / tool call / actual CLI call all return
  `RPC_CHAIN_MISMATCH`, and CLI exits 1. Only **three `eth_chainId` requests** were
  forwarded by the method-allowlisted proxy; no business read, wallet session,
  private key, global-config change or local-storage entry. A second actual CLI
  check at **02:53:44 UTC** used the configured endpoint directly (no proxy) and
  returned the same mismatch with clean JSON/stderr and exit 1.
- Packed release smoke caught an accidental RPC dependency in create2 prediction.
  Pure create2 address prediction now uses an unconnected signer and remains local;
  it is not deployed-code or network-readiness evidence. Actual create2 deployments
  still verify first. The gate assertions were not changed. Final focused coverage
  is **51/51** (35 provider + 8 tool/SDK/MCP + 8 real CLI), including actual create2
  deployment rejection and retained unsupported-network validation for local prediction.

- Final-source full `pnpm validate:release -- --json` passes all four unskipped
  stages: release scripts **1.822s**, packed/installed release check **85.275s**,
  complete tools suite **18.348s**, complete CLI suite **98.488s**. Includes packed
  offline create2 prediction and the new real CLI / SDK / MCP chain-error regressions.
  Workspace typecheck/build and explicit strict checks of all three touched TS
  test files also pass; no redundant catalog copies or `pnpm test` claim.

Scope is the wallet provider, not universal multichain protection. Independent
DeFi provider reads and direct L1 signer/deposit/finalize paths were inspected but
not changed here; they must be covered before chain compatibility/write acceptance.
Ethereum Sepolia generic wallet support and live bridge/payment acceptance remain
open. Identity checks do not prove endpoint honesty or atomically pin a network
against changing after preflight. No real signing/broadcast, funding, deployment,
mainnet, paid models, version bump, push or release.
