# zk-agent-cli Project State

## Snapshot

- updated: `2026-12-23`
- branch: `feat/workflow-execution-v2`
- current stable release: `1.1.0`
- next planned product line: `2.0.0` development target; package versions unchanged
- current focus: protected native/token workflow execution and explicit legacy /
  custom-adapter boundaries, before protocol breadth or hosted platform expansion
- latest development increment: consolidated CLI/SDK/MCP payment recovery planner;
  locally validated with the full release gate (batch 8 evidence retained)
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

## December 2026 audit checkpoint

- Assessment and proposed acceptance gates:
  [docs/23-agent-product-audit.md](./docs/23-agent-product-audit.md).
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

- Versioned plan: [docs/24-next-release-roadmap.md](./docs/24-next-release-roadmap.md).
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

- [ADR-0001](./docs/adr/0001-workflow-execution-recovery.md) is Proposed: a
  single-host independent execution record with request-level exclusion,
  explicit submitting/unknown handling, and safe persistence. Owner approval
  is still needed before integrating this storage architecture into broadcast.
- `pnpm eval:workflow` is now a workspace-only executable L1 evaluation. The
  [guide](./docs/25-workflow-evaluation.md) and
  [tracked baseline](./docs/evidence/workflow-evaluation/2026-12-22-baseline.json)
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
  separate work. See [implementation boundaries](./docs/26-local-execution-store.md).
- Shared core execution checks now reject mismatched intent, missing/malformed
  native/token recipients and amounts, invalid token metadata, and non-boolean
  execution switches before provider writes. CLI run/resume/auto/pay, tools,
  SDK dispatch and registered MCP handlers have regression coverage.
- The [current L1 report](./docs/evidence/workflow-evaluation/2026-12-22-input-validation.json)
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
- New batch-4 reports: [v2](./docs/evidence/workflow-evaluation/2026-12-22-reconciliation-v2.json)
  30/30 in two runs with identical observations; [v1](./docs/evidence/workflow-evaluation/2026-12-22-reconciliation-v1.json)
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
- New [evidence contract](./docs/27-settlement-evidence-contract.md) separates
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
- [Candidate adapter/binding contract](./docs/28-sed-lite-execution-binding.md):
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
  New [evidence](./docs/evidence/sed-lite-execution/2026-12-22-offline.json)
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
  New [binding evidence](./docs/evidence/execution-binding/2026-12-22-local.json)
  pins 19 source/test/release-check digests. New catalog
  [v2](./docs/evidence/workflow-evaluation/2026-12-22-binding-v2.json) /
  [v1](./docs/evidence/workflow-evaluation/2026-12-22-binding-v1.json) reports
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
- New [local evidence](./docs/evidence/transaction-observation/2026-12-23-local.json)
  pins 20 current source/test files and 34 preserved historical artifacts/catalogs/
  offline models. Catalog [v2](./docs/evidence/workflow-evaluation/2026-12-23-envelope-v2.json)
  passes 30/30 twice; [v1](./docs/evidence/workflow-evaluation/2026-12-23-envelope-v1.json)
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

1. machine contract hardening
2. MCP and AI-native distribution
3. one validated DeFi baseline
4. policy and session guardrails on top of `sed-lite`
5. Agent Pay platform primitives
6. identity / attestation / TEE later, after the platform surface is real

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
