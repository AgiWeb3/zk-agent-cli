# zk-agent-cli Plan

## Objective

Move `zk-agent-cli` from a shipped `1.0.1` local-first CLI into a stronger
AI-native zkSync product without losing the current proof path:

- keep one obvious local-first zkSync-native pay path as the base claim
- keep Agent Pay on the same runtime instead of splitting into a separate
  product too early
- make machine-readable contracts explicit before expanding distribution
- expand into DeFi only behind policy and session guardrails
- grow hosted Agent Pay toward platform primitives without over-claiming a
  control plane

## Current stage

- release stage: `stable`
- current package line: `1.1.0`
- next product line: `2.0.0` development target (approved compatibility changes)
- default AA path: `sed-lite`
- immediate strategy: Phase 0 machine-contract hardening is in place; Phase 1
  AI-native distribution is now active through the first MCP stdio entrypoint
  and the first SDK/tool-export layer; safe DeFi stays next, platform
  primitives after that

## Current baseline

- first proof path:
  `setup -> start -> wallet create --await-local -> next -> pay`
- explicit shell machine contract:
  `zk-agent --json ...` or `zk-agent --format json|text ...`
- post-flagship packaged surface:
  `suite`
- AI-native entrypoint:
  `npx zk-agent-cli mcp`
- AI-native import surface:
  `import { ... } from 'zk-agent-cli'` and `import { ... } from 'zk-agent-cli/mcp'`
- Agent Pay public shell:
  `submit -> payment next -> approval -> workspace -> handoff -> feed`
- current public hosted-preview proof:
  `payment publish -> payment serve -> verify-preview`
- hosted approval remains the single-host fallback path, not the default
  onboarding story
- `validate:release` is the current stable-line minimum machine gate

## Product rules for the next cycle

- do not turn the next cycle into a bag of unrelated chain commands
- do not build AI integrations on top of unstable CLI text output
- do not broaden AA around third-party vendors before the native `sed-lite`
  path is stronger
- do not expand DeFi breadth before policy and session guardrails exist
- do not claim a hosted multi-tenant Agent Pay platform before the hosted API,
  audit, and tenant boundary primitives exist

## December 2026 audit prerequisites

The [2026-12-22 product audit](./docs/23-agent-product-audit.md) adds evidence
and decision gates before expanding the phases below:

1. Local remote credential removal is approved and complete; owner-side token
   revocation / rotation still needs confirmation.
2. Record a Legacy Era / ZKsync OS capability ADR before choosing a VM/account
   migration. Keep the current `sed-lite` implementation unchanged meanwhile.
3. Establish replayable agent-task and failure-recovery baselines before adding
   protocol breadth, framework adapters, or hosted platform scope.
4. Distinguish preview, broadcast, receipt confirmation, and cross-layer
   completion in acceptance evidence.

The audit adds a packaged legacy MCP stdio regression test. It does not
approve a migration, authorize transactions, change the stable release, or
claim that real-model task reliability has already been measured. The phases
below remain the existing feature backlog, subject to these decision gates.

## Next release execution plan

The [versioned roadmap](./docs/24-next-release-roadmap.md) defines the next
implementation order: `1.1.1` recorded-checkpoint replay protection, then the
approved `2.0.0` execution-reliability development target. The original `1.3.0` /
`1.4.0` compatibility and expansion backlogs need renumbering after this major line. These are planned releases, not published
versions. The phases below remain backlog, subject to the roadmap exit gates.

## 1.2.0 batch 1: recovery design and executable baseline

Goal: make the remaining recovery and input-contract gaps reproducible before
changing broadcast persistence or selecting a new storage architecture.

Assumptions and boundaries:

- offline, injected providers, temporary encrypted storage; no real wallet keys, RPCs,
  live transactions, paid models, publishing, or account migration
- the previous checkpoint guard and v1 success/error contracts remain intact
- a proposed ADR is not authorization to migrate storage or change submission
  semantics; implementation of those architectural changes requires approval

Files and milestones:

1. `docs/adr/0001-workflow-execution-recovery.md`: current dataflow, candidate
   journal/lock design, states, write ordering, legacy/custom-adapter limits,
   failure matrix, and the decision requiring owner approval.
2. `packages/agent-tools/evals/`: 30 versioned scenarios, file-backed mock
   fixture, actual tool execution, fault injection, fresh-process recovery,
   strict text/JSON report. Five groups of six; unmet criteria are not passes.
3. `packages/agent-tools/tests/workflow-evaluation.test.ts`: catalog validation,
   checker/exit-code tests, full baseline execution and subprocess CLI coverage.
   Add workspace/package `eval:workflow` scripts without production dependencies.
4. `docs/25-workflow-evaluation.md` and redacted tracked evidence: exact commands,
   observed results, L1 limitations, and next implementation priorities. Keep
   README, docs index, roadmap and PROJECT_STATE aligned.

Validation: smallest evaluator tests first, then agent-tools tests/typecheck,
workspace typecheck/tests/build, release gate, CLI help, docs links and diff check.
Run the strict evaluation separately: its exit 1 denotes real unmet product
criteria, not a harness crash. No automatic baseline updates, expected-failure
waivers, or claim that 1.2.0 is ready while safety criteria remain unmet.

Observable result: one reproducible report separating pass/unmet/error, with
mock submission counts and explicit evidence limits; a concrete approval-ready
recovery ADR, without silently changing financial-path behavior.

Checkpoint (`2026-12-22`): all four batch milestones are implemented. The full
catalog reports 24 pass / 6 unmet / 0 driver errors (strict exit 1), with identical
observations across three consecutive runs. Workspace typecheck, 463 tests,
build, CLI help, all four release-validation steps, and Markdown links (83 files)
pass. This completes the evaluation/design batch, not the `1.2.0` acceptance gate.
Next implementation: shared input checks for A04–A06; journal/exclusion integration
for R03–R05 was at that checkpoint subject to approval of ADR-0001 option B
(direction subsequently approved; see batch 2).

## 1.2.0 batch 2: input validation and approved local-store foundations

Owner approved ADR-0001 option B on `2026-12-22`: single-host independent
execution records, request-level cross-process exclusion, safe persistence;
no database, distributed/shared-filesystem promise, live transaction or release.

Goal: close A04–A06 and implement/test the local persistence protocol before
routing existing payment entrypoints through it.

Boundaries and compatibility assumptions:

- preserve existing dirty work, package versions, installed dependencies and AGENTS
- validate the common runtime before provider calls; reject malformed payment
  inputs and non-boolean execution switches without inventing transaction success
- keep the new execution-store module internal/experimental; do not silently
  reject legacy/custom-adapter broadcasts or infer never-submitted from v1 absence
- foundation tests can prove exclusion/persistence when the new protocol is used;
  R03–R05 must stay unmet until actual CLI/SDK/MCP submission paths are connected
- no wallet-key samples or real user storage; temporary storage/network-free mocks

Milestones and affected files:

1. `agent-core` shared workflow validation; core runner, tools/orchestrators and
   CLI execution paths use the same checks. Add SDK/checkpoint/CLI/MCP regression
   coverage for mismatched intent, missing/malformed recipient/amount and flags.
2. Internal local file persistence: exclusive publication and durable replacement;
   fix encryption-key initialization competition without altering existing keys,
   encryption format or algorithms. Test IO failure and multi-process startup.
3. Internal payment execution journal: explicit preparation, immutable action and
   approval reference, fail-closed lock, prepared/submitting/submitted/unknown,
   durable write-before-submit, no automatic stale-lock cleanup or resend.
   Add corrupt-record, action-change, timeout and save-failure tests plus real
   child-process competition and kill/restart tests. No production wiring yet.
4. Record a new dated evaluation report without changing the historical baseline
   or weakening catalog expectations. Update ADR status, README/docs, and state.

Validation: smallest new tests, strict full-catalog evaluation (expected 27 pass /
3 unmet / 0 driver errors), package tests, workspace typecheck/tests/build,
packaged release gate, CLI help, Markdown links and diff/secret-pattern checks.
Observe zero provider calls for invalid payment inputs and no duplicate mock
acceptance in new protocol tests. Report separately what is not integrated.

Batch 2 checkpoint (`2026-12-22`): the four scoped milestones are implemented.
Full L1 evaluation is 27 pass / 3 unmet / 0 driver errors, with unchanged catalog
expectations and three identical runs. Workspace typecheck, all 537 tests (74 new),
build, CLI help and all four release-validation steps pass. Docs links (84 files),
fixture syntax and whitespace/credential-pattern review pass. An initial broad
run was stopped after an existing hosted-recovery smoke harness hung; its focused
recheck and the serialized broad rerun pass, with no unrelated relay-code edit.
R03–R05 remain open in production wrappers. Next batch must settle execution
provenance/legacy/custom-adapter compatibility before journal integration; an
incompatible API/default-behavior change needs explicit approval and a major
version decision. This checkpoint does not approve any migration or release.

## 2.0.0 batch 3: protected native/token workflow submission

Owner approved the three compatibility changes on `2026-12-22`: legacy requests
without trusted execution provenance cannot broadcast; custom storage without an
execution-store contract cannot broadcast; new native/token workflows share the
protected boundary across CLI/SDK/MCP. This is a development target, not a version
bump, release, legacy migration or authorization for real transactions.

Goal: wire the existing journal into actual native/token workflow submissions,
not only the evaluation fixture. Preview/status remain available. No database,
network filesystem support, automatic retry/unlock, or production dependency.

Implementation milestones / affected files:

1. Core execution store and checkpoint lifecycle: explicitly reserve new request
   provenance under exclusion before creating mutable checkpoints; bind the actual
   approved authority and effective fee selection before the first submission.
   Never infer provenance from an empty v1 history. Retain the journal independently
   of checkpoint updates/deletion. Add the bounded execution-store capability.
2. Core `runWorkflow`, tools context/start/run/orchestrator and CLI workflow:
   require the capability and request identity for native/token broadcast; resolve
   approved authority after sync; durably record submitting before the provider
   call and submitted/unknown before optional checkpoint writes. Reject unsupported
   adapter/legacy broadcast explicitly, without falling back to default disk.
   Funding is not covered by the goal journal and must not silently use its claim.
3. Tests at production wrapper boundaries: legacy/custom refusal, unchanged
   preview/read-only behavior, action/approval/fee changes, independent contexts
   and processes, SIGKILL/restart, accepted-then-timeout and checkpoint-save error.
   Move valid evaluation setup to the real new-request lifecycle; retain the
   historical 24/30 and 27/30 reports and unchanged safety expectations.
4. Align ADR, roadmap, README, packaged manual and PROJECT_STATE with actual
   integration scope, breakages and upgrade instructions. No automatic migration,
   account changes, version bump, publish, push, paid model call or real signature.

Validation / observable acceptance:

- focused core/tools/CLI checks first; original R03-R05 permit at most one mock
  acceptance while happy-path broadcasts still accept once (refusing everything
  is not a pass); strict 30-scenario run must retain its reporting honesty
- actual process competition and verified SIGKILL at the wrapper submission
  boundary; IO fault injection; zero real network/transactions
- workspace typecheck/tests/build, CLI help, packaged release validation, docs
  links, whitespace and credential-pattern review; broad suites run serially
- report uncovered low-level send/DeFi/funding and old-version/mixed-writer limits;
  never claim wallet-wide exactly-once or chain confirmation from a hash

Status: batch-3 implementation and local validation are complete on Node
`24.14.1` / pnpm `10.30.3`. Broadcast provenance/state is checked before wallet
readiness or automatic approval, including CLI resume; submission rechecks under
exclusion. The 56-test focused suite, workspace typecheck, all 587 tests (zero
failures/cancellations/skips), build, CLI help and all four `validate:release`
steps pass without skips. Default catalog v2 passed 30/30 in two consecutive runs
with identical observations. Unchanged catalog v1 reports 29/30 and strict exit 1
(P05 only); its original criteria also match both historical reports. These are
L1 mock results, not chain/model success or completion of the full 2.0.0 target.
The first two batch sections above remain historical checkpoints.

Next bounded milestone: read-only receipt lookup and reconciliation tied to the
original request/hash, without reopening submission eligibility or clearing locks.
Live/testnet RPC, real assets and paid host/model evaluation require separate
approval; no new API fields or provider capabilities are assumed here.

## 2.0.0 batch 4: read-only receipt lookup and reconciliation

Approved continuation: inspect the original protected request/hash without
clearing locks, updating journal/checkpoint state, signing, or reopening broadcast.
This batch authorizes local implementation/offline validation only, not live RPC,
assets, paid models, publishing, dependencies, version bumps, or legacy migration.

Goal and assumptions:

- Use independent execution evidence, not current wallet readiness or mutable
  checkpoint hashes. A missing hash/receipt never proves no submission occurred.
- Return a one-shot observation: no-evidence / untrusted-evidence / no-hash /
  not-found / included-success / included-reverted / inconsistent. Transport or
  malformed responses are errors, never not-found or successful reconciliation.
- All observations retain resubmissionAllowed=false, finality=not-assessed and
  paymentVerified=false. Receipt success is not token settlement verification.
- Support locked/orphan records without wallet/checkpoint loading or writes.
  The existing irreversible submitting/submitted/unknown barrier stays unchanged.

Milestones / expected files:

1. `agent-core/src/workflow-reconcile.ts`, `providers.ts`, barrel: define normalized
   receipt query/snapshot and the shared read-only reconciler. Add an OPTIONAL
   wallet-provider read capability; preserve existing custom implementations.
2. `provider-zksync-wallet/src/transaction-receipt.ts` and provider wiring: reuse
   installed ethers/zksync-ethers JSON-RPC send; verify actual eth_chainId,
   receipt hash/status/block and current block identity/transaction membership.
   No receipt waiting loop, signing API, finality claim, new dependency or RPC call
   during implementation/testing. Validate using stubbed responses.
3. Tools/SDK/MCP and CLI `workflow reconcile --request-id`: one shared core path,
   strict request-only schema, no hash/network override, no default-store fallback
   for custom persistence. Explicitly document that invoking a query with a stored
   hash performs an RPC read; execution/readiness commands never query implicitly.
4. Focused offline core/provider/wrapper tests: null and absent hash, receipt success
   and revert, chain/hash/block mismatch, malformed/transport failures, snapshots
   changing across calls, locked/orphan/unknown records, no writes and continued
   replay refusal. Cover actual CLI and registered MCP handlers, schemas/catalogs
   and installed-package runtime exports. Preserve historical evaluation reports.
5. Update README, packaged manual, protocol/ADR/roadmap, skills and PROJECT_STATE
   with actual support and limitations. Finish with serial typecheck/full tests/
   build/help/release gate, the unchanged v2/v1 catalogs, docs/diff/secret checks.

Observable acceptance: offline native/token receipt snapshots are shared across
entrypoints; original journal/provenance/checkpoint/lock bytes never change;
no reconciliation outcome allows another provider submission, including reverted,
not-found, RPC error or a later inconsistent block observation. No live-chain or
model success rate is inferred from mock receipts.

Status: core/provider/CLI/SDK/MCP read-only wiring is implemented. Initial focused
checks passed; the first broad run caught stale registry count/sequence assertions.
Read-path review also found that missing-key decryption and journal inspection
could initialize a key/standard directories. Two added tests reproduced those
side effects before a scoped fix: decrypt now requires the existing key, and
inspection resolves storage paths without initialization. Encryption format and
write-time initialization remain unchanged. Expanded focused verification passes
116 tests, including both reproduced read-side-effect regressions and registry
checks. Final Node `24.14.1` / pnpm `10.30.3` verification: workspace typecheck,
all 630 tests (zero failures/cancellations/skips), build, top-level/reconcile help
and all four `validate:release` steps pass without skips. New batch-4 reports
preserve both catalogs and all historical files: v2 30/30 twice with identical
observations matching batch 3; v1 29/30, P05 only, strict exit 1. The original 30
scenarios are submission regression, not receipt coverage or model/chain success.
Batch 4 is locally complete; no live RPC, finality/settlement claim or release.
Next bounded work is finality/asset-settlement semantics and test design, followed
only with separate approval by live/testnet and paid host/model evaluation.

## 2.0.0 batch 5: executable offline settlement contract

Approved continuation: design finality and asset-settlement semantics with offline
counterexamples. This is not authorization to enable confirmation/settlement,
change journal states, clear locks, retry, run live RPCs or paid models, or release.

Goal / assumptions:

- Separate receipt inclusion, original-action/envelope matching, asset evidence,
  and chain-specific finality. None alone means a verified payment.
- Current request/action records do not bind account kind / execution encoding;
  the main EraVM native-AA path must not be inferred to be an EOA from tx.to.
- Use a test-only reference model, not an exported provider capability or a new
  production decision path. Current reconcile output remains unchanged.
- Model direct EOA envelopes and standard ERC20-shaped event evidence only;
  even exact event/value matches do not establish recipient net balance or finality.
- RPC finalized markers, head height, elapsed time and L1 execution hash strings
  alone must not certify finality. Do not select a chain policy or block threshold.
- Official web lookup currently returns no usable result and direct fetch fails;
  use the local documentation checkout and installed SDK source as versioned
  research inputs, not evidence of current network behavior.

Files / milestones:

1. `docs/27-settlement-evidence-contract.md`: evidence ladder, source inventory,
   account-path limits, candidate finality requirements and integration gates.
2. `agent-core/tests/fixtures/workflow-settlement-model.ts`: pure, test-only
   executable spec; exact integers, strict evidence identity, original goal
   binding, no journal/provider imports at runtime or wallet/file/network access.
3. `agent-core/tests/workflow-settlement-contract.test.ts`: native/token envelope
   and event matches, wrong chain/hash/block/sender/recipient/token/amount,
   calldata/ABI strictness, missing/partial/removed/duplicate logs, zero/self
   transfers, fee-on-transfer-shaped cases, unsupported AA/unknown routes,
   marker conflicts/height-only evidence, snapshots disappearing/changing, and
   frozen-input/deterministic/no-retry checks. Recheck production reconciliation.
4. Update README, protocol index, roadmap and PROJECT_STATE. Run focused tests,
   core/workspace checks serially, docs links, diff and scoped secret checks.
   Preserve existing catalogs and all historical evaluation artifacts.

Observable acceptance: offline fixtures distinguish evidence classes without ever
returning paymentVerified=true, granting resubmission, or labeling finality as
verified. The model is not exported, built into runtime, or wired to CLI/SDK/MCP.
No version/dependency/storage-format changes. Next implementation proposals must
name missing evidence and decisions instead of silently enabling EOA-only claims
for the main AA path.

Status: locally complete as an executable DESIGN contract, not production settlement.
123 focused tests, explicit model/test typecheck and all 209 core tests pass.
Final serial verification on Node `24.14.1` / pnpm `10.30.3`: workspace typecheck,
all 753 tests (zero failures/cancellations/skips), build, top-level/reconcile help,
all four `validate:release` steps without skips, docs links (85 files), evidence
source digests and diff/scoped credential/local-path checks pass. The model has no
src import or core build artifact. Existing catalogs/reports remain unchanged;
no live RPC, real assets/signing, paid model, runtime/storage/API change or release.
Next: offline native-AA / sed-lite execution evidence and minimal binding design;
any production integration, format migration or public contract change needs its
own reviewed decision. Do not equate this model with a completed 2.0.0 payment loop.

## 2.0.0 batch 6: offline sed-lite execution adapter and binding proposal

Approved continuation: validate main-path EraVM native-AA execution evidence
without enabling settlement or changing the journal/storage/public API. No real
RPC, signing, assets, paid models, migration, dependency/version changes or release.

Goal and assumptions:

- Interpret known repository sed-lite direct execution, never relabel AA as EOA.
  Reuse batch-5 identity/inclusion validation without changing its historical model.
- Require an explicit candidate binding for original request/chain/approval,
  account kind/profile, resolved execution address and encoding. Old records have
  no such binding; do not infer/backfill one from a current wallet or receipt.
- An SDK/RPC envelope is NOT the bootloader Transaction struct. Missing reserved
  fields must not become zero. Model value/reserved[1]/uint128 semantics but do
  not enable unexplained nonzero-reserved or indirect/self/batch execution paths.
- Profile identity is a fixture declaration, not deployed-code verification.
  All outputs retain profileVerified=false, paymentVerified=false and no retry.

Files / milestones:

1. `provider-zksync-wallet/tests/fixtures/sed-lite-execution-model.ts`: pure
   candidate adapter; original identity, candidate binding, envelope/struct
   consistency, exact native/token goal, effective value and unsupported paths.
2. `provider-zksync-wallet/tests/sed-lite-execution.test.ts`: frozen-input
   counterexamples; receipt/reorg/unknown/locks; actual installed SDK population
   with a no-key SmartAccount and deny-all provider stub. No signer call or RPC.
   Source-digest gate pins the repository Account.sol semantics under review;
   these tests are not execution in an EraVM or deployed-profile verification.
3. `docs/28-sed-lite-execution-binding.md`: distinguish fixture fields from real
   RPC/SDK APIs, propose only the minimal immutable child binding, specify old
   records/custom adapter limits and the decision required for production work.
4. Save new evidence without rewriting batch-5 hashes/reports; sync README,
   protocol/roadmap/index/PROJECT_STATE. Focused tests and explicit test typecheck,
   then serial workspace checks/build/help/release gate, docs/diff/secret checks.

Observable acceptance: actual SDK-populated native/token envelopes carry the
resolved account sender/type but cannot alone pass the candidate adapter. Missing
or contradictory struct/binding, reserved overrides, uint128 overflow and any
self/batch/outside path do not become confirmed payment or allow another send.
Production reconcile/journal behavior and the previous 123-test evidence stay intact.

Status: complete within the offline scope. The candidate adapter/proposal, 94
focused checks and explicit model/test typecheck pass. Wallet tests: 115/115;
workspace tests: 855/855 (847 Node tests plus 8 protocol Vitest tests), with zero
failures/cancellations/skips. Workspace typecheck/build/help, docs links (86 files),
evidence/history digests and scoped diff/credential checks pass.

Release-gate history: the first run passed release-script-tests, release-check
and agent-tools-tests, but its CLI suite had 3 timeouts (327/330 passed). The three
affected files then passed serial retesting (15/15), and the unchanged full
`pnpm validate:release -- --json` rerun passed all four stages, without skip flags
or timeout/assertion changes. Preserve the initial failure; its root cause is not
established, so test timing remains a follow-up risk rather than a claimed fix.
No production/API/storage change has been made. The next production binding/schema
work requires the explicit compatibility decision in the binding proposal.

## 2.0.0 batch 7: immutable execution binding for new requests

Approved: write a new request/journal schema only for new identities. Keep v1
inspection/reconciliation and existing prepared/reserved broadcast behavior. No
migration/backfill, confirmation/finality, unlocking/recovery/resubmission, RPC,
signing, assets, paid models, dependencies, version bump, publish or Git writes.

Assumptions / compatibility:

- New local request envelopes use v2; action preparation under the existing lock
  durably binds exactly accountKind/profile/executionAddress/encoding, before any
  submission. Read v1 without manufacturing execution fields or rewriting it.
- Expose the stored schema version to orchestration; request and journal revisions
  must agree. Missing/malformed v2 binding is an error, never a v1 fallback.
- Explicit adapter capability is required when allocating new v2 requests. Old
  adapters may continue existing v1 requests; they cannot silently allocate new
  requests through updated CLI/tools, claim v2 and strip bindings, or fall back
  to default storage. Old local writers already reject unknown v2 envelopes.
- The default wallet provider declares its native/token call encoding via a pure
  descriptor; custom providers without it get encoding=unspecified, not a guessed
  sed-lite/native-direct claim. Missing profile is null, not default sed-lite.
  The four fields bind declarations, not deployed code/authorization/payment.
- For v2 compare inspected sender with the explicit binding and snapshot the
  submission wallet. Preserve the old wallet-address guard on v1 requests.

Milestones / likely files:

1. core workflow-execution(-store).ts: version checks, strict public-field binding
   snapshots, adapter negotiation and irreversible persistence; core tests cover
   v1/v2 mixed records, malformed fields, immutable binding, write faults/replay.
2. core workflow-run/providers.ts + default wallet provider: pure binding
   descriptor, post-sync selection, captured submission inputs; tools/CLI new-request
   allocation uses the v2 capability check. No new CLI flag or receipt semantics.
3. integration tests: native/token v2 through shared wrappers, differing sender,
   v1 reserved/prepared continuation, custom adapters, independent processes and
   fault barriers. Keep historical evaluation catalogs/reports and offline models
   byte-identical; rerun fixed evaluation criteria into a new evidence artifact.
4. docs/26 + docs/28 + README/roadmap/state: implemented schema/adapter contract,
   old/new writer behavior and remaining verification limits.

Validation: smallest core/provider/integration tests and explicit test typecheck,
then serial workspace typecheck/tests/build, CLI help, unchanged full release gate,
docs links/diff/credential checks and historical digest verification. No weakened
assertions/timeouts or skipped release stages. Observable result: a newly
submitted journal has v2 + immutable execution binding before provider access;
v1 stays v1 and can execute only when it already could; uncertain/locked requests
still cannot submit, regardless of record version.

Implementation and docs are in place. Focused checks pass 112/112 (83 new
checks across core/provider/tools/CLI); explicit test typecheck, workspace source
typecheck, all 938 workspace tests (930 Node + 8 protocol Vitest), build and help
pass. Catalog v2 passes 30/30 twice; unchanged v1 remains 29/30 (P05 only, strict
exit 1), with identical observations to prior reports. The full
`pnpm validate:release -- --json` command passes all four stages, without skipped
stages, relaxed timeouts/assertions or a gate rerun this batch. The strengthened
installed-SDK smoke confirms v2 binding/submitting persistence in the real packed
artifact using a synthetic callback (no provider/signing/RPC). Docs links (86
files), diff/credential checks and historical/current source digests pass.

Status: complete within the approved binding/compatibility scope; not production
settlement, real-chain/model validation or a published release. Existing workspace
changes, historical catalogs/reports and prior offline models are retained.

## 2.0.0 batch 8: opt-in read-only transaction envelope observations

Goal: extend the existing reconcile path, not add another execution command or
payment-success model. The owner approved a local stage commit and continued
version development on 2026-12-23. Baseline is `e86a6b8` on
`feat/workflow-execution-v2`; no push/version bump/publish is authorized.

Scope / assumptions:

- Add optional `includeTransaction: true` to the shared reconciler/tool/MCP and
  `--include-transaction` to CLI reconcile. Omitted/false keeps receipt-only
  behavior, output and RPC calls unchanged.
- Read only the original trusted journal's chain/hash. No caller-supplied
  transaction/network, wallet/checkpoint lookup, default-store fallback, state
  changes, lock changes, signing, waiting loop or resubmission.
- The default provider observes `eth_chainId` + `eth_getTransactionByHash`, using
  the existing RPC transport. Tests inject a deny-by-default synthetic RPC; this
  batch makes no real RPC requests, uses no funds and calls no paid models.
- Whitelist envelope identity, from/to, value/input/type and optional inclusion
  coordinates. Preserve unavailable transaction/type explicitly; do not infer
  executed AA calls, reserved tuples, deployed profile, authorization, logs,
  asset settlement or finality. Contradictory inclusion snapshots are not success.
- A custom provider must explicitly support envelope reads when requested;
  errors are sanitized, not converted into absence or a permission to retry.

Likely files: core transaction-observation/workflow-reconcile/providers/index;
wallet provider + transaction-observation adapter; existing tool/MCP/CLI/SDK
wiring; focused core/provider/wrapper tests; README, docs/26, docs/28, state and
new append-only evidence. Keep historical artifacts and offline models unchanged.

Milestones:

1. Add normalized observation types/whitelisting and strict raw RPC adapter.
2. Wire opt-in envelope queries through existing reconciliation surfaces with
   unchanged defaults and immutable original request/query capture.
3. Test pending/missing/mined/reverted/inconsistent and malformed observations,
   custom capability/errors, input mutation/overrides, CLI/SDK/MCP parity and
   byte/inode/mtime/mode preservation on locked/orphaned requests.
4. Update public boundaries and record fresh deterministic test/evaluation
   evidence without rewriting historical reports or implying live validation.

Validation: focused tests first, explicit strict new-test typecheck, then serial
workspace typecheck/test/build and full unskipped `validate:release`; help, docs
links, whitespace, staged credential review and historical artifact digests.
Re-run the unchanged v2/v1 catalogs and retain the known v1 P05 unmet result.
Observable result: opt-in callers can inspect a normalized original transaction
RPC envelope; default callers remain receipt-only and every result still says
paymentVerified=false, finality=not-assessed, resubmissionAllowed=false.

Status: locally complete within this envelope-observation scope. Focused 100/100
pass (58 new); strict typecheck of all seven focused test files passes, with
related-test union narrowing/JSDoc corrections and no weakened assertions.
Workspace typecheck, 996/996 tests (zero failures/cancellations/skips), build,
help and full four-stage unskipped local release gate pass. Packed SDK smoke
validates original-query envelope collection using normalized fake callbacks.
Unchanged v2 catalog passes 30/30 twice; unchanged v1 stays 29/30 (P05, strict
exit 1), with identical historical observations. All 34 historical artifact /
catalog / offline-model digests and 20 current source/test digests match.
See [batch-8 evidence](./docs/evidence/transaction-observation/2026-12-23-local.json).
No live RPC, signing/funds/models, schema/lock/dependency/version changes,
push/publish or production payment verification was performed.

## Consolidated milestone: actionable payment recovery (2026-12-23)

Goal: complete the roadmap's machine-readable next-action contract for protected
payments in one vertical slice, rather than adding more offline settlement models.

Assumptions / boundaries:

- additive `workflow recovery-plan` / `workflowRecoveryPlanTool`, shared core and
  SDK export; existing reconcile output, defaults and execution guards stay intact
- local journal inspection by default, without wallet/checkpoint or RPC; explicit
  `queryReceipt: true` / `--query-receipt` reuses the existing read-only reconciler
- typed next actions identify tool + arguments, local/RPC effects, approval and
  automatic-retry policy; none may sign, unlock, resend or replace request identity
- pending/reverted/inconsistent/included receipts remain observations, never proof
  of settlement/finality; ambiguous or missing evidence requires manual review
- no live RPC, credentials, signing, funds, paid models, publishing or migration

Files / milestones:

1. Core recovery planner and state/invalid-input tests; report a safe local next
   step for every journal state, including orphaned/locked/unknown executions.
2. Tools, CLI, SDK and strict MCP schema wired to the same planner; exercise the
   full read-only task loop and assert no local writes or additional submissions.
3. Packaged SDK/MCP gate, public usage and state docs updated together. Preserve
   existing standard tools/default sequence and fixed evaluation expectations.

Validation: focused new tests during implementation; at milestone end run
workspace typecheck/test/build and the existing full release gate once, plus docs
links/help/diff checks. Reuse earlier evidence; do not copy the full fixed catalog
reports or rerun unrelated gates for each small edit. Observable result: a stored
request returns executable read-only follow-up arguments or an explicit manual
stop consistently across CLI/SDK/MCP. This does not close live settlement or
host/model acceptance and does not by itself make 2.0.0 releasable.

Milestone checkpoint: implemented and locally validated. All 27 new tests pass
(24 core state/input/capability checks + 3 CLI/SDK/MCP integration tests), as do
strict checks for both new test files and workspace typecheck/build/help/docs.
The unskipped four-stage release gate passes, including packed SDK and legacy MCP
stdio checks. During the first workspace test run, protocol/core/pay/wallet/DeFi
suites passed; tools caught the stale exact catalog count (59 -> 60). The count and
exact name list were updated without weakening assertions; tools and the remaining
CLI suite then passed in the full release gate. Earlier unchanged suites were not
rerun just to obtain a second `pnpm test` log. Fixed evaluation reports were retained,
not rerun or copied; no live RPC, signing, models, push or release occurred.

## Execution order

### Phase 0: Machine contract hardening

Goal:

- make CLI, tool, and hosted-preview outputs stable for agents and automation

Scope:

- add an explicit global machine-readable output contract such as
  `--json` or `--format json`
- keep structured errors minimal, deterministic, and versionable
- normalize exit codes, error codes, and top-level payload shape
- keep hosted-preview validation output and release evidence machine-readable

Why first:

- MCP, SDK adapters, and framework integrations should consume stable payloads,
  not parse evolving terminal prose

Exit gate:

- core public commands expose explicit JSON mode
- top-level error contract is documented and covered by tests
- `validate:release` still passes on packaged install

### Phase 1: AI-native distribution

Goal:

- let external AI runtimes use `zk-agent-cli` as tools, not only as a shell

Scope:

- add an `mcp` entrypoint for a standard MCP server
- build the MCP surface on top of `packages/agent-tools`, not by scraping CLI
  stdout
- keep one official fast path:
  `npx zk-agent-cli mcp`
- expose a small stable SDK/tool-export layer after the MCP contract is clear

Why this order:

- the repo already has reusable tool primitives; MCP should wrap those first
- framework adapters should be thin surfaces above one shared tool contract

Exit gate:

- one documented MCP startup path works locally
- tool listing and tool execution reuse the existing structured tool contract
- README/onboarding docs explain MCP without drifting from the CLI baseline

Current status:

- `1.1.0` closes the MCP baseline for this phase
- the packaged claim now includes:
  `zk-agent mcp`, `zk-agent-cli`, and `zk-agent-cli/mcp`
- the remaining Phase 1 work is productization, not first-availability

Remaining productization after `1.1.0`:

- tighten and maintain the explicit MCP tool schemas as the catalog evolves
  - current progress: the full standard MCP tool catalog now uses explicit
    input schemas end-to-end; example-driven inference remains only as a
    forward-compatibility fallback outside the current standard catalog
- add thin framework adapters only on top of the current stable export layer
- add more explicit MCP client onboarding for real host runtimes

### Phase 2: Safe DeFi baseline

Goal:

- move from transfer-only proof to one credible DeFi execution baseline

Scope:

- add one validated swap route
- add one validated bridge/interoperability route
- keep token resolution, paymaster path, preview, and execution follow-up
  explicit
- keep command forms flag-based and deterministic for AI/tooling use

Deliberate limit:

- do not start with broad DEX or bridge coverage
- do not add many protocols before one route is repeatable and testable

Exit gate:

- one swap path and one bridge path are documented, tested, and smoke-covered
- workflow preview -> policy check -> execute remains legible

### Phase 3: Policy and session hardening

Goal:

- turn local-first execution into a safer agent runtime, not just a wallet
  wrapper

Scope:

- add a local `policy.json` or equivalent policy surface
- support per-tx spend caps, rolling/day limits, contract allowlists, transfer
  allowlists, and expiry controls
- map those policy concepts onto the native `sed-lite` session path
- strengthen wallet create/reapprove around constrained session presets

Explicit decision:

- keep `sed-lite` as the primary AA/session path
- do not pivot the mainline to ZeroDev, Biconomy, or other vendor AA flows in
  this cycle

Exit gate:

- policy checks block unsafe writes locally before signing
- constrained session flows are documented and reproducible
- DeFi write paths consume the same guardrail model

### Phase 4: Agent Pay platform primitives

Goal:

- grow Agent Pay from a local-first workbench into the first real hosted
  platform primitives

Scope:

- hosted request/operator APIs
- event feed and webhook-friendly exports
- approval broker and hosted approval coordination surfaces
- audit/evidence export
- workspace or tenant boundary primitives

Why this phase exists:

- identity, attestation, and TEE deployment become more credible after the
  platform surface is real

Exit gate:

- hosted Agent Pay is more than one preview URL
- runtime docs can explain operator API, evidence, and tenancy boundaries
  without hand-waving

### Phase 5: Identity, attestation, and TEE

Goal:

- extend the product from local or hosted operator tooling into institution-
  grade agent identity and runtime hosting

Scope:

- agent registration and attestation surfaces
- report binding or security evidence attachment
- TEE-oriented deployment flows

Constraint:

- keep this as a later platform phase, not the next implementation sprint

## Current non-goals

- Polygon-specific browser-login or `x402` parity
- Polymarket parity
- broad multichain surface area for its own sake
- vendor-first AA migration away from `sed-lite`
- hosted multi-tenant claims before platform primitives are implemented

## Working files for the next cycle

- `PLANS.md`
- `PROJECT_STATE.md`
- `README.md`
- `packages/zk-agent-cli/README.md`
- `skills/QUICKSTART.md`
- `docs/10-operator-json-contract.md`
- `docs/18-agent-pay-architecture.md`
- `packages/zk-agent-cli/src/cli.ts`
- `packages/zk-agent-cli/src/lib/io.ts`
- `packages/zk-agent-cli/src/commands/payment.ts`
- `packages/zk-agent-cli/src/commands/suite.ts`
- `packages/agent-tools/src/create-toolset.ts`
- `packages/agent-tools/src/create-zksync-toolset.ts`
- `packages/agent-tools/src/run-tool.ts`

## Default restart checks

- doc-only changes:
  `git diff --check`
- machine-contract, public-shell, or packaged-surface changes:
  `pnpm validate:release`
- hosted-approval behavior changes:
  `pnpm validate:rc`
