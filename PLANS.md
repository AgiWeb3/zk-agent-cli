# zk-agent-cli Plan

## Objective and authoritative documents

Build a **ZKsync enterprise Agent CLI**, with supervised payment, approval and
recovery as the current release focus and B2B Agent Payment as the business
mainline. Enterprise is the target audience, not a production-readiness claim.
CLI, SDK and MCP share one local-first runtime; Polygon remains a task-quality
reference, not a feature-parity expansion gate for the next beta.

The owner confirmed this scope on **2026-12-27**. Base-first/multi-chain expansion,
new wallet-platform integrations, mandatory ERC-4337/x402 and an SDK rewrite are
not current release requirements. See the [release scope freeze](./docs/45-post-beta-delivery-plan.md).

- Product target and business acceptance: [B2B product plan](./docs/32-b2b-agent-payment-product-plan.md).
- Version order and release exit gates: [version roadmap](./docs/24-next-release-roadmap.md).
- VM/account decision: [ADR-0002](./docs/adr/0002-zksync-os-capability-boundary.md),
  option B **Accepted on 2026-12-25**: EVM-first new investment, explicit EraVM compatibility.
- Actual implemented/validated state: [PROJECT_STATE.md](./PROJECT_STATE.md).
- This file owns only the current execution batch. Earlier phase orders and
  version numbers are [historical checkpoints](./docs/history/checkpoints/README.md),
  not instructions to restart DeFi, platform or EraVM deployment work.

## E2.34 source commit/push before npm publication — 2026-12-28

- Owner corrected the delivery order: finish source review, commit and push on
  `feat/workflow-execution-v2` BEFORE the exact-artifact npm beta publication.
  npm authentication is a separate blocker, not a reason to leave source uncommitted.
- Scope: preserve all accepted E2.26–E2.32 implementation, tests, fixtures, isolated
  regression tooling and evidence; add only truthful release/Git status closeout.
  No changes to frozen runtime/package inputs or archive; no new feature expansion.
- Milestones: full diff/new-file review and staged secret/path screening; verify
  source-manifest/artifact seals and doc checks; make a semantic source checkpoint;
  push only the named feature branch and confirm its remote SHA. If authentication
  blocks push, record the exact failure without changing credentials or host trust.
- Files: current accepted change set, PLANS/PROJECT_STATE/README and a separate Git
  delivery receipt. E2.32 candidate and E2.33 preflight remain historical snapshots.
- Expected result: source commit and confirmed feature-branch remote SHA, or a
  precise Git authentication blocker. No npm publish until Git delivery succeeds;
  then refresh npm auth/registry checks. No main/default/force push or hook bypass.
- Status: source checkpoint `0d6a20a` committed/pushed; remote SHA matches.
  All48 staged files had no introduced credential/path flags (three unchanged
  historical path lines retained);32 fresh focused tests passed without skips.
  npm identity subsequently passed as jerrygod, but one exact-tarball beta/public
  publish was rejected E403 for missing publication2FA. Direct registry readback:
  beta.2 absent (404), beta.1/latest1.1.0/rc0.1.0-rc.9 unchanged. No retry/repack.
  [Delivery receipt](./docs/evidence/evm-capability/2026-12-28-e234-source-delivery.json).
  Source delivery is done; owner-local publication2FA remains the blocker.

## E2.33 approved exact-artifact npm beta publication — 2026-12-28

- Goal: publish the E2.32 accepted `2.0.0-beta.2` archive under `beta`, preserving
  the observed `latest` and `rc` tags. Owner approved publication on 2026-12-28.
- Frozen input: SHA256
  `249a4faf5b78fadf24a427b6c6ca72831f3b1965d628c0778575303ddcefad99`;
  691663 bytes/141 files. Before this batch,705/712 source-manifest inputs matched;
  the seven differences were the documented root-document closeout only.
- Milestones: verify registry/auth/ownership and version availability; review and
  commit the accepted source on the existing feature branch; dry-run and publish
  the exact archive from a neutral directory; read back registry integrity/tags,
  compare downloaded bytes and freshly install/consume the registry package.
- Verification: preserve original gate/failed-run receipts; use independent
  registry installation with dependency lifecycle scripts disabled, followed by
  isolated CLI aliases, SDK/types and read-only MCP checks. No rebuild/repack.
- Files: release note, publication receipt, CHANGELOG, README, PROJECT_STATE,
  this plan, release gate/roadmap and skills current-publication guidance.
- No new chain RPC, signing, broadcast, paid model, platform deployment or plugin
  installation. Authentication issues stop publication; uncertain writes permit
  readback only, not a second publish. Do not promote stable or rewrite history.
- Status: local artifact/source comparison and exact-archive npm dry-run passed.
  Registry still shows beta.1/latest1.1.0/rc0.1.0-rc.9; beta.2 lookup returned E404.
  Neutral-directory `npm whoami` returned E401. Real publication was NOT attempted;
  source commit/push and registry installation remain pending local owner login.
  [Preflight receipt](./docs/evidence/evm-capability/2026-12-28-e233-npm-publication-preflight.json).

## Current stage

- release stage: `beta`
- current package line: `2.0.0-beta.2` (unpublished candidate; recorded public beta.1/latest1.1.0 unchanged)
- stable product target: `2.0.0`; its live/operator/agent exit gates are not all complete
- existing EraVM AA profile: `sed-lite`; no wallet/default migration
- asset deployment/payment baseline: E2.17 OS ZKTEST deployment and1.25-token protected payment, original-ID recovery, balances and replay refusal; grant consumed
- payment-runtime implementation baseline: E2.21 source-only one-shot ERC20
  abnormal-response host; E2.19 Keystore/TTY behavior and E2.14 operator/MCP/SDK
  production boundaries retained, no production fault switch or dependency change.
- latest completed live acceptance: E2.22 bounded Keystore/TTY native normal
  payment and ERC20 ACK-loss original-hash cold recovery. Single-RPC operator
  evidence and public ERC20 audit matched; all64 reads/2 sign/2 send spent.
- previous full release execution batch: E2.23 isolated local release validation. All
  four unmodified stages passed without skips, including strict installed SDK/MCP
  consumption;13 additional synthetic real-PTY cases passed. Original sources,
  real stores and historical tarball preserved; no final artifact retained.
  Native/ERC20 testnet acceptance is not merchant settlement or stable/B2B release.
- current source checkpoint: E2.24 final review and authorized feature-branch
  commit/push. Fresh workspace typecheck/build,2,023 tests with serial package
  scheduling and11 local token tests passed; independently installed local
  candidate retained in a separate ignored e224 pack subdirectory.
- latest release batch: E2.25 scoped16-task current-Codex installed acceptance,
  manual/MCP version pinning, final four-stage gate, exact-artifact beta publication
  and fresh registry install/type checks. latest remains1.1.0.
- latest implementation batch: E2.30 internal B2.C exact host approval record/
  permanent revocation and read-only verification;75 new cases and all1,783
  non-CLI cases passed. Its interrupted CLI run remains recorded as interrupted.
- latest local check: E2.31 scope freeze and isolated cli-serial run passed all532
  CLI cases (zero skipped/cancelled),179 script cases, workspace typecheck/build,
  help and116-file links. This closes the missing full CLI check, not the final
  frozen-artifact/installed-consumer/model or live acceptance gates.
- internal business baseline: E2.28 B2.B original-v3/terms binding and protected
  pre-sign/pre-broadcast hooks, now composed with E2.30 persistent current approval.
  Private only; no public B2B, enterprise or merchant acceptance claim.
- next bounded work: owner-local npm publication2FA, then refreshed registry
  preflight and the exact-artifact beta cut. E2.34 source `0d6a20a` is committed,
  pushed and remote-verified; its single npm attempt was rejected E403, not released.
  E2.32 local release/install gates are closed; no new feature expansion.
  Operator business prepare/review/approve/revoke/recovery and unified public
  business entrypoints stay on the 2.1 line, not new requirements for beta.2.
  No unbounded retries; paid model/live chain work requires bounded authorization.
- historical full-workspace gate: E2.21 typecheck/build,2,023 tests,13 additional
  real-PTY cases,149 release-script tests and111 Markdown links. E2.23 is now the
  latest four-stage release/package-install gate; the retained E2.18 old tarball
  is not the final artifact. Those checkpoints did not authorize npm publication;
  E2.25 separately closes the scoped beta host/artifact gate and publishes beta,
  without claiming the stable benchmark. No new chain authority is implied.
- follow-on order: 2.0 reliable payment, 2.1 supervised B2B pilot,
  2.2 enforceable automation, conditional 2.3 enterprise integration
- optional isolated `1.1.1` maintenance does not justify releasing this breaking
  development branch as a patch

## E2.32 unpublished beta.2 candidate and artifact acceptance — 2026-12-27

- Goal: prepare `2.0.0-beta.2` as the scoped ZKsync enterprise CLI developer
  candidate, preserving supervised payments and explicit EraVM compatibility.
- Assumptions: beta.1 remains the last recorded public beta; registry tags are not
  queried or changed. No new feature, dependency, default or wallet migration.
- Files: version manifests, current-version references, changelog candidate block,
  versioned candidate notes, packaged manual/skill release-selection guidance,
  the published-beta/stable release-check fix and its regression cases, and these
  plan/state records. Existing uncommitted
  internal business work is retained; no new public B2B export is authorized.
- Milestones: use the supported unpublished preparation command; review its diff
  and release notes; freeze source inputs; run the complete four-stage release
  gate in a credential-free disposable snapshot; retain the exact candidate
  tarball and verify independent CLI/SDK/MCP consumption and content hashes.
- Validation: focused release/version tests, full unskipped `validate:release`,
  workspace typecheck/build, synthetic real-PTY acceptance, Markdown links and
  diff checks. Record failures and cache/environment limits without test changes.
- Safety: use only existing public source/dependencies/package caches with clean
  HOME/TMP and the cooperative Node network/credential guard, not an OS sandbox.
  No real dotenv/wallet/Keystore/journal access, RPC, paid model, signing,
  broadcast, commit, push or npm publication. Stop if offline dependencies are
  unavailable rather than downloading them implicitly.
- Observable result: an explicitly unpublished candidate, retained artifact with
  integrity and fresh installed-consumer evidence; otherwise an exact blocker.
  No stable/B2B/enterprise-production, new host-model or live acceptance claim.
- Result: local acceptance complete, unpublished. Full four-stage release gate
  passed without skips:185 script cases (six new),160 tools and532 CLI; workspace
  typecheck/build and13 additional synthetic real-PTY cases passed. The retained
  exact gate archive independently installed offline with scripts disabled;
  both CLI aliases, pinned MCP config, SDK recovery,104 strict declarations and
  actual read-only MCP discovery/refusal/recovery/EOF passed. Archive has141 files.
- Deviations: two preparatory runs were stopped before the final freeze. The
  extra consumer initially misclassified dist/types source-layout declarations;
  corrected only that external heuristic and passed separate same-source
  consumer acceptance against the unchanged archive. Original failures retained.
- Both completed snapshots sealed unchanged source and removed copied state;
  outer guard events0. This is not a fresh full non-CLI workspace-test run,
  host/model/live or enterprise/B2B acceptance. E2.22 authority remains spent.
- [Receipt](./docs/evidence/evm-capability/2026-12-27-e232-beta2-local-candidate.json).
  Only root documentation/receipt closeout follows; no runtime, packaged README,
  skill, test, manifest or artifact changes. No commit/push/publication.

## E2.31 enterprise CLI positioning and release-scope freeze — 2026-12-27

- Goal: align the owner's ZKsync enterprise Agent CLI positioning and finish the
  existing supervised beta scope without starting a multi-chain/wallet platform.
- Assumptions: enterprise describes the intended user; the current product is a
  supervised testnet developer beta, not production enterprise payment. Existing
  OS/EraVM paths, defaults, credentials, records and safety barriers stay intact.
- Files: README, packaged CLI README, product plan, version roadmap, post-beta
  delivery plan, PLANS and PROJECT_STATE. Preserve all earlier uncommitted code
  and historical receipts; do not edit AGENTS.md or bump versions/dependencies.
- Milestones: align positioning/non-goals; separate next-beta gates from later
  B2B/enterprise deliverables; run document/release-alignment checks and inspect
  the focused diff. If the environment is healthy, run the missing full serial
  CLI regression in an isolated public snapshot without changing test thresholds.
- Observable result: one consistent scope and explicit release blockers. The
  planned next beta is not marked prepared/published. No new public business API,
  chain/SDK switch, signer/RPC access, model spend, push or publication is implied.
- Validation plan: `git diff --check`, `pnpm docs:check-links`, document/release
  script tests; `node scripts/isolated-regression.mjs --suite cli-serial
  --temp-parent /path/to/neutral-temp-directory` for the outstanding local CLI gate only. Packaging,
  installed-consumer, model and live acceptance retain their separate gates.
- Result: seven documentation files aligned;29 focused document/version checks
  and116-file links passed. The isolated cli-serial run then passed all8 stages:
  179 release-script cases,532 CLI cases (zero failed/cancelled/skipped), core/CLI
  prerequisite builds, workspace typecheck/build, CLI help and links. Outer guard
  events0, source seal unchanged and disposable state removed; this is not an OS
  sandbox or a claim that intentional guard-negative tests made no attempts.
- Closeout: documentation/scope batch complete. Only document results were added
  after the sealed runtime check; no runtime/test/receipt edits. Final beta
  candidate preparation, complete frozen-artifact release/consumer acceptance and
  separately authorized external checks remain. No stable/RC gate was reduced.

## E2.30 trusted local host approval record — 2026-12-27

- Goal: persist one explicit host approval of the complete actual runtime preview,
  separate from execution-time verification; add permanent local revocation and
  enforce the approval lease at the existing pre-sign/pre-broadcast hooks.
- Authority: local synthetic storage, fixed public signature fixtures and mocked
  transports only. No real dotenv/wallet/Keystore/journal, RPC, dependency install,
  model spend, version/default changes, commit/push or publication.
- Assumptions/boundary: trusted operator/host, clock, scope, runtime and local
  application key. This is not enterprise identity, tamper-proof audit, an OS
  permission boundary or chain-revocable authorization. An approval digest alone
  is never approval. Do not expose approval writes to CLI/SDK/MCP/agents yet.
- Files: new internal agent-pay business approval store/tests/fixture; bounded
  provider composition tests; docs/49, state/front-door updates and a new receipt.
  Reuse core encrypted durable publication and the original workflow journal;
  preserve E2.26–E2.29 changes/receipts and all existing action semantics.
- Milestones: (1) exact frozen review and explicit bounded expiry; require the
  original reservation and unused v3 request before recording approval; (2)
  write-once approval and irreversible revocation under owner locks; read-only
  verifier never prompts/issues approval; (3) restart/race/fault and protected
  runtime composition checks; (4) isolated regression and documented closeout.
- Acceptance: missing/mismatched/expired/revoked/corrupt/locked approvals fail
  closed; changing terms, wallet, request, nonce, fees or unsigned hash cannot
  reuse approval. Async revocation/expiry before sign/send prevents that next
  callback; signed hash/unknown/replay refusal preserved. Persistence failure
  retains locks; no overwrite, renewal, automatic retry or replacement identity.
- Validation: focused isolated agent-pay/provider suites first, then workspace
  typecheck/build and relevant broader regression via the E2.29 runner; link/diff
  checks. Record actual failures and unvalidated scope, not commercial acceptance.
- Result: internal implementation/related synthetic suites complete;55 approval
  cases and20 added protected-runtime composition cases passed, as did all1,783
  non-CLI cases,179 script cases and workspace typecheck/build/help/docs. Full CLI
  run stopped under severe disk pressure after3 old failures; those3 rechecked
  green separately. Do not equate selected success with the full532-case CLI gate.
  See [receipt](./docs/evidence/b2b/2026-12-27-e230-business-host-approval.json).
- Next after this slice: supervised operator preparation/review/approve/revoke
  workflow, followed by one business service for CLI/SDK/MCP. No public endpoint
  or commercial supplier evidence is claimed by this record-only increment.

## E2.29 repeatable isolated regression and connection attribution — 2026-12-27

- Goal: make the E2.28 secret-free regression procedure reproducible and attribute
  the blocked CLI connection before expanding public B2B/operator surfaces.
- Authority: local synthetic tests only; no real dotenv, credentials, wallet stores,
  RPC, signing, broadcasting, dependency installation, commit, push or publication.
  Preserve E2.26–E2.28 changes and historical receipts.
- Assumptions: cooperative checked-out code and already-installed dependencies.
  Node instrumentation is a regression guard, not an OS security sandbox. No
  untrusted arbitrary-command runner or general sandbox framework is intended.
- Files: focused scripts/ runner, Node guard and synthetic tests; root package
  scripts; operator/testing documentation, README, this plan and PROJECT_STATE.
- Milestones: copy allowlisted source and public build inputs without secrets;
  reuse installed dependencies without downloads or source hardlinks; sanitized
  environment and temporary HOME/TMP (no shared storage override); inherited
  Node read/network guard with safe phase/host/stack attribution; JSON receipt,
  source seals, failure handling and automatic disposable-workspace cleanup.
- Validation: synthetic fixtures for excluded secrets, source preservation,
  escaping symlinks, environment stripping, child guard inheritance, loopback and
  blocked external connections, caught-denial failure and cleanup. Then reproduce
  the CLI connection with the guard, classify/fix only its bounded fixture cause,
  and run isolated workspace tests/typecheck/build and documentation checks.
- Observable result: a repeatable command and honest machine-readable result;
  blocked attempts cannot be hidden behind successful test exit codes. Original
  E2.28 evidence remains historical, not retroactively rewritten.
- Status: completed as a bounded local engineering gate.27 new runner tests are
  included in179 passing release-script tests. Non-CLI1,708 cases passed in the
  preceding workspace run; all532 CLI cases then passed with cli-serial and their
  original deadlines. Serial typecheck/build/CLI help/115-file Markdown checks
  passed. This is cross-run coverage, not one uninterrupted green workspace run.
  No outer-guard denial events in the final run; intentional negative guard tests
  record/verify their own test-local denials. Copied input inventory/content seals
  and cleanup passed. The first full run's five worker-start failures were fixed
  by guard-relative configuration/phase fallback, not by changing core tests.
  [Receipt](./docs/evidence/b2b/2026-12-27-e229-isolated-regression.json). Trusted host approval records/operator flow and
  unified public B2B entrypoints remain the next product slice after this gate.

## E2.28 B2.B original-request and host-approval binding — 2026-12-27

- Goal: internal agent-pay execution composition binding complete immutable B1
  terms to the one B2.A ID, exact v3 request, host payment policy and current
  host approval. No public business command, settlement or commercial claim.
- Assumptions: authenticated business scope, wallet alias, clock, approval verifier
  and existing protected-runtime adapter are trusted host dependencies, not agent
  JSON. Verification checks an already-approved exact review; it must not prompt,
  mint authority or treat a content hash as approval.
- Scope: preserve all E2.26/E2.27 work; source/docs and isolated synthetic tests
  only. No real secrets/stores/RPC/signatures/broadcasts, dependencies, defaults,
  migration, release, commit or push.
- Files: new agent-pay business-execution module/tests; existing internal provider
  workflow/submission adapter and focused tests; B2 design/status/evidence docs.
- Milestones: exact base-unit-to-decimal request/policy construction before writes;
  reserve/inspect-or-create original v3 only; reject legacy/mismatched/attempted
  identities; bind terms digest via policy identity into existing approval action;
  verify host approval under the durable barrier and revalidate after asynchronous
  work immediately before signing and broadcasting. Failures preserve journals.
- Validation: altered/expired/unapproved inputs, mutation across awaits, races,
  original mismatch and unknown replay; actual protected-runtime composition with
  fixed public signature fixtures and mocked transport. Run agent-pay/core/provider
  regressions, workspace typecheck/build/tests, doc/link checks and private API
  export isolation. Record omissions rather than claiming release acceptance.
- Observable result: one original workflow identity, zero unauthorized mock
  signatures/broadcasts, original unknown hash retained, no automatic retries.
- Isolation correction: the initial in-place broader test run auto-loaded dotenv
  through an existing toolset test; stopped and replaced with a secret-free source
  snapshot and sanitized/guarded execution. No secret values printed.
- Status: bounded internal B2.B completed. Agent-pay215/215 (53 new), provider
  627/627 (28 new); all seven workspace suites total2,240 passed across isolated
  suite runs and a corrected CLI rerun (532/532). Typecheck/build,19 release-doc
  tests,114 Markdown files and private-export/neutral-help checks passed.
  The initial snapshot CLI failure was shared ZK_AGENT_STORAGE_DIR overriding
  per-test HOME; removing that global override fixed all five failures without
  changing tests. One final CLI non-loopback attempt was blocked; origin not
  established, no zero-attempt claim. No real-secret read intercepts.
  [Receipt](./docs/evidence/b2b/2026-12-27-e228-business-execution.json). Public
  CLI/SDK/MCP wiring, authenticated procurement, supplier evidence and separately
  authorized live acceptance follow.

## E2.27 B2.A immutable local business reservation — 2026-12-27

- Goal: persist one original execution identity per namespaced B1 business, with
  fail-closed local-process exclusion and read-only inspection. This is the
  internal reservation slice of B2, not public payment/approval integration.
- Authority/scope: local source/docs and synthetic-storage tests only. Preserve
  E2.26 uncommitted changes and all historical receipts; do not read real dotenv,
  wallet/Keystore/journals, perform RPC/sign/send, add dependencies, change public
  APIs/defaults or publish/push. No old-record migration, overwrite or lock cleanup.
- Design review: reuse agent-core durable encrypted exclusive publication and
  file/directory flush primitives. A write-once business record derives its only
  workflow ID as `b2b-<businessKey>`; no caller-chosen request ID or reverse index,
  avoiding a two-file allocation transaction. Require application-initialized
  encrypted storage; never bootstrap a missing key from business allocation.
  Existing workflow creation/execution is deliberately NOT called by this store. Pin explicit host namespace/buyer/
  supplier references and storage root; these are not authentication or tenancy.
- Lock contract: same-directory durable exclusive owner lock; preserve uncertain
  acquisition/publication/release and SIGKILL leftovers. No TTL, stale-PID unlink,
  retry loop, replacement identity or business-term update. Read-only inspection
  can report the original mapping and lock, but grants no execution authority.
- Files: new internal agent-pay reservation module/tests/worker fixtures;
  `docs/46-business-reservation.md`, this plan, state, roadmap and front-door links.
  Keep B1 hashes/history and public package exports unchanged.
- Milestones: document record/lock/trust boundaries before implementation; strict
  record validation and deterministic mapping; offline replay/conflict/corruption/
  root-pin tests; real process races and SIGKILL boundaries; compose with existing
  v3 journal unknown/submitted guards using a synthetic callback only.
- Validation: focused and full agent-pay tests, relevant core persistence/journal
  regressions, workspace typecheck/build, release-doc/link/diff checks. Inspect
  built public entrypoints for draft leakage. No full model/chain/release claim.
- Expected observable result: unchanged encrypted reservation on repeated same
  terms, conflicts refused, original mapping visible after restart, retained locks
  on uncertain writes, and no second mock submission through the mapped v3 ID.
- Status: bounded B2.A batch completed.50 new cases plus112 existing agent-pay
  cases passed;114 relevant core journal/persistence regressions, workspace
  typecheck/build,19 release-doc tests and113 Markdown-file links passed. Two
  eight-process races, four confirmed SIGKILL boundaries and cold original-v3-ID
  replay refusal are synthetic/local evidence only. Public entrypoints have no
  private B1/B2 references. [Receipt](./docs/evidence/b2b/2026-12-27-e227-business-reservation.json).
- Next B2.B: bind/inspect or create the exact original v3 request, host approval,
  fees and current validity before signing. Public execution integration and
  independent supplier evidence remain separate gates; no new live authority.

## E2.26 Post-beta delivery plan and B1 offline groundwork — 2026-12-27

- Goal: retain Polygon-class payment capability as the floor and B2B procurement
  as the product mainline. Convert the released beta into bounded delivery batches,
  not another general DeFi/AA expansion or a claim of market leadership.
- Assumptions: one buyer, one supplier, fixed-price service, supervised testnet;
  business identifiers are host-assigned references, not authenticated legal
  identities. Standard EVM integration does not grant EraVM native-AA support,
  privacy, usable ERC-4337 infrastructure or merchant settlement.
- Authority: local source/docs/tests and official public documentation reads only.
  No keys/stores, chain RPC, signatures, deployment, paid models, customer data,
  external write, release/version bump or Git push. Existing live grant is spent.
- Files: `docs/45-post-beta-delivery-plan.md`, version/product plans, this plan,
  README/state; new internal `agent-pay/src/business-terms.ts` and isolated tests.
  Do not export the draft through package index, CLI, SDK, MCP or skills yet.
- Milestone 1: document beta.2/RC/stable and 2.1 B1-B3 outcomes and exit gates;
  retain unmeasured Polygon/model tasks and conditional ZK capabilities explicitly.
- Milestone 2: implement only an internal strict, versioned business-terms draft:
  identity namespace + buyer/supplier/business ID, service-content pin, exact
  chain/payer/payee/asset/base-units/fee/confirmation/validity; stable business key
  independent of workflow request ID and terms-conflict detection. Syntax and
  equality are not authorization, expiry assessment, concurrency control or payment.
- Milestone 3: offline tests for normalization, each identity/terms binding,
  malformed/unknown inputs and no caller mutation; existing agent-pay regressions,
  workspace typecheck/build, public-entrypoint isolation and docs/diff checks.
- Observable result: reviewed delivery plan plus reproducible local tests. No B2B
  duplicate-payment guarantee until durable business-level reservation and the
  protected runtime are connected and separately tested, including process races.
- Status: this bounded batch completed.86 new terms cases and26 existing
  agent-pay cases passed; workspace typecheck/build,19 release-doc tests and112
  Markdown-file links passed, and public entrypoints contain no draft references.
  No full workspace/release/model/chain gate was rerun or implied. Concrete schema
  remains an internal draft for B2 execution-integration review, not a frozen
  public B2B protocol. See the [local receipt](./docs/evidence/b2b/2026-12-27-e226-business-terms.json).
- Next bounded task: B2 trust/persistence design, then isolated business-reservation
  and original-execution tests. Public schema/persistence integration is a separate
  review boundary; do not infer payment authority or clear existing unknowns.

## E2.25 Scoped beta acceptance and npm publication — 2026-12-26

- Goal: make the npm manual self-contained, exercise the installed CLI/MCP from
  the current real Codex host, freeze and verify the exact artifact, then publish
  `2.0.0-beta.1` with `beta` only. User explicitly approved this sequence.
- Scope/assumptions: supervised testnet developer preview; no payment logic,
  dependency/version upgrades, new chain RPC/sign/send, real wallet/store access,
  paid model API calls, default-branch push, force push or `latest` promotion.
- Release-critical finding: generated MCP npx configs and CLI help selected
  unversioned latest. Pin the running package version and use non-interactive
  npx config; retain explicit read-only authority and cover both with tests.
- Files: CLI/MCP launcher/help, focused tests, package README/release checks; root README,
  PROJECT_STATE, this plan, beta notes/release gate, release-aware OS/router skill
  labels and portable E2.25 receipts.
- Milestone 1: fix stale acceptance summaries, show exact prerelease installation,
  retain legacy/Era vs explicit OS boundaries and use available version-pinned
  public documentation rather than links escaping the published package.
- Milestone 2: one bounded real-current-host/model round through an independently
  installed package, with isolated HOME/cwd and no chain transport. Cover CLI
  discovery/configuration, MCP discovery/read-only access, permission/schema
  refusal, no-evidence recovery and non-TTY signer refusal. Preserve observed
  outputs. This is current Codex model-directed CLI/MCP-over-exec acceptance, not
  an external API-model benchmark or native third-party MCP-host certification.
  The stable target of20 scenarios x3 rounds and B2B/mainnet acceptance remain open.
- Milestone 3: run relevant doc/release checks and all four unmodified release
  stages in an isolated snapshot; retain the final tarball separately from E2.18
  and E2.24. Independently install/check CLI aliases, SDK/MCP types and the
  packaged README. Record SHA256/SHA512 and inspect exact archive for secrets.
- Publication: confirm npm identity/rights, unused version and preexisting tags;
  publish the exact reviewed tarball once with explicit `--tag beta`; on uncertain
  response perform readback only, never blindly republish. Verify registry
  integrity/version/tags and clean install, keeping `latest` unchanged.
- Expected observable result: public beta exact-artifact readback plus installation
  evidence, or explicit preserved blocker without a false release claim. No
  publication metadata is marked observed until registry readback succeeds.
- Status: manual/launcher fixes and16-task current-Codex host acceptance passed;
  exact gate tarball retained/independently installed; SDK/MCP104 strict declarations
  and npm exact-artifact dry-run passed. The final four-stage gate, including the
  beta/stable-tag documentation guard, passed. Publication/readback now verifies
  beta2.0.0-beta.1 and byte-identical registry tarball; latest1.1.0 preserved.
  Fresh registry install, both aliases, pinned MCP config, SDK/MCP imports and104
  strict declarations passed. See the E2.25 npm publication receipt.
  Stable metadata sync/directory publish wrappers are deliberately not used for
  this exact-artifact beta cut; no beta-to-stable relabel or rebuild during publish.

- Git delivery follow-up: source checkpoint committed, but this session's HTTPS
  push failed authentication; a read-only SSH check retained strict host checking
  and stopped without adding trust records. npm release is unaffected. Commit the
  publication record, then push the feature branch from an authenticated terminal.

## E2.24 Final review, commit and feature-branch push — 2026-12-26

- Goal: review and checkpoint the accumulated EVM-first payment/Keystore/TTY
  implementation and E2.22/E2.23 evidence, then push the feature branch.
- Authority: user explicitly approved final work, commit and push. No new chain
  query/sign/send, credential access, paid model call, npm publication, tag,
  default-branch push, force push or history rewrite is included.
- Scope: existing tracked/untracked project changes; focused final status docs
  and a portable validation receipt. Exclude real dotenv/stores, generated pack
  files, local paths and unrelated reference repositories. No dependency upgrade.
- Milestones: inventory/diff and sensitive-field review; compare source with the
  accepted E2.23 snapshot; run remaining workspace checks in that isolated copy;
  pack and independently install a local checkpoint candidate, verify SDK/MCP
  types/imports and CLI aliases, retain it in a separate ignored e224 pack
  subdirectory without replacing E2.18; verify docs/whitespace and exact index;
  commit without bypassing hooks, push only feat/workflow-execution-v2 and verify
  the remote hash.
- Expected observable result: clean project working tree and matching local/remote
  feature-branch commit; no claim that npm/stable/B2B/model acceptance is complete.
- Status: checkpoint contents and local validation complete. Workspace
  typecheck/build,2,023 tests (serial packages, no changed deadlines/assertions),
  11 local token tests and independent candidate install/104 SDK/MCP declarations/
  CLI aliases passed. The first default-parallel test timeout is retained in
  evidence, not relabeled a pass. Existing E2.23 four-stage gate/13 PTY retained.
  Commit/push delivery is established by Git refs and final execution report,
  rather than a self-referential commit hash in this document.
  [Validation](./docs/evidence/evm-capability/2026-12-26-e224-source-checkpoint-validation.json).

## E2.23 Isolated local release gate — 2026-12-26

- Goal: close E2.22 evidence, rerun current four-stage machine release gate without
  overwriting the retained E2.18 tarball or changing product/dependency versions.
- Assumptions: user-provided native/ERC20 acceptance plus locally checked public
  ERC20 audit match; all live authority spent. No real dotenv/Keystore/journal
  reads, RPC, sign/send, deploy/bridge, model calls, commit/publish/tag/push.
- Scope: current status docs, beta release notes and new evidence; disposable
  snapshot of all nonignored public files and existing dependency trees only.
  No source/config/ref-contract changes. Preserve existing dirty workspace.
- Milestones: persist canonical public closeout; update phase; copy public snapshot
  without credentials/.git/history/old archive; copy dependency trees preserving
  relative workspace links; run unmodified pnpm validate:release --json (no skips)
  with offline package manager settings; retain exact step logs/results. Never
  invoke that deleting pack gate on the original workspace.
- Validate: public source snapshot hashes and original historical receipts/contracts/
  archive remain unchanged; four gate stages and installed SDK/MCP consumer evidence;
  docs links/whitespace; report any environment-limited checks or failed stage.
- Expected observable result: local gate accepted or concrete blocker; no claim of
  live host/model/B2B/stable release or publication. Fresh artifact is not promised
  by a gate that intentionally deletes its temporary pack directory on success.
- Status: complete locally. All four stages passed, no skips;13 additional
  real-PTY cases passed. Snapshot-only omitted public inputs were restored;46
  focused tests and the final full gate then passed without assertion/deadline
  edits. Initial failure reports retained. All471 public script/package inputs
  matched original sources;79 old JSON receipts and original archive preserved.
  No paid host/model call, chain operation, final retained artifact or publication.
  [Validation](./docs/evidence/evm-capability/2026-12-26-e223-isolated-release-validation.json).

## E2.22 Approved live preparation and operator handoff — 2026-12-26

- Goal: freshly verify the approved OS testnet batch, prepare the first exact
  native payment, then hand signature/approval to the human local terminal.
  Do not auto-unlock, auto-approve, sign or broadcast from the agent.
- Authority: user approved the document44 proposal: OS8022833, historical sender
  and user recipient, one0.000001-test-ETH native payment and one1.25-ZKTEST
  abnormal-response payment; <=64 read RPC attempts, <=2 signature attempts and
  <=2 broadcasts total, each transaction <=0.0001-test-ETH gas exposure and
  <=0.000201-test-ETH combined exposure. No retries/polling/replacement IDs,
  bridge/deployment/approve/mainnet/real stablecoin/publication. Old grants spent.
- Read allocation after reported approval cancellation: fresh preflight16 +
  first operator pre-approval check5 (inferred from one visit to the prompt) =21.
  Remaining43: manually reviewed first actual native submission <=10 and one
  cold evidence read <=8; later ERC20 preparation/submission/recovery <=25.
  Total remains64. If any extra operator attempts occurred, stop and reconcile.
  Historical handoff metadata remains an initial snapshot, not current counters.
- Assumptions: owner reports Node24.14.1, real stdin/stderr TTY and existing
  os-tty-test public sender match. This does not verify decryption or live payment.
  No agent reads of real dotenv, Keystore or journal. Do not reimport keys.
- Files: this plan, state/overview/live runbook, new public evidence; reviewed
  temporary diagnostic and public operator configuration outside the repository.
  No product/contract/dependency/version/AGENTS changes; preserve old evidence.
- Milestones: snapshot existing uncommitted work; verify official network;
  offline-test and seal a NEW exclusive bounded read-only diagnostic; run it once;
  derive exact capped native fields and prepare no-secret operator files/commands.
  Human reserves/previews/submits; stop on mismatch or uncertain result and retain
  original ID/hash. Only then prepare the separate ERC20 abnormal phase.
- Validation: network-denied selftests, independent ledger/budget/source checks,
  exact unsigned candidate and configured native dry preview on synthetic stores,
  relevant offline regression/docs checks and incremental snapshot diff review.
  Record actual observations, not live acceptance; no package gate/publication.
- Result: new official source matched; fresh diagnostic10/10 offline cases and
  16/16 real read RPCs completed. Block826339, pending nonce4; sender has
  0.0479628839369582 test ETH and999998.75 ZKTEST, runtime/decimals pin matched.
  Exact native source/built CLI previews match; synthetic normal submit10 reads,
  one signature/broadcast callback; cold recovery8 reads, unchanged journal and
  replay rejected before any new external callback. These are not live payments.
- Operator handoff: original request `e222-native-20261226-130245`; gasLimit32000,
  maxFeePerGas298103400, maxPriorityFeePerGas49683900 wei; actual maximum gas
  0.0000095393088 test ETH, value+gas0.0000105393088. Public files stay outside
  the repo;226-file content binding and command expiry `2026-12-27T13:02:34.457Z`.
  No live reserve/sign/broadcast by agent; no follow-up nonce guessed.
- User update: at2026-12-26T13:15:55.174Z local recovery reports original ID
  awaiting-authorization/reserved/unlocked, no tx hash. Operator entered only
  the hash suffix, consistent with decline before unlock/signing. Error JSON
  was not supplied; state is user-reported, not an independent store read.
- Earlier operator result: mode broadcast/ok, original native hash
  `0xf9bdb462edbd70988778c783d2e2507be5cf8d5825d358003b854bc4e649417b`,
  chain/sender/recipient/value/data and policy digest match the prepared payment.
  This is pasted product output, not independently observed receipt/inclusion.
- Superseding result: operator supplied the one cold recovery at13:23:04.375Z,
  included-success at block826377, matching original hash/envelope/bookends.
  Native path has operator-reported testnet acceptance, not independent settlement.
  Native total39/64 reads inferred; new ERC20 preparation below used5, leaving20.
  No further native query, start, run or resubmission is authorized.
- [Operator native cold recovery](./docs/evidence/evm-capability/2026-12-26-e222-native-cold-recovery-reported.json).
- [Operator broadcast ACK / next read budget](./docs/evidence/evm-capability/2026-12-26-e222-native-broadcast-reported.json).
- [Operator cancellation/state accounting](./docs/evidence/evm-capability/2026-12-26-e222-native-approval-cancelled-state.json).

### E2.22 ERC20 handoff preparation after normal native cold recovery

- User reports original native included-success at block826377, matching hash,
  receipt/envelope/bookends and pins, fresh process recovery from submitted and
  unlocked journal. Preserve false payment/authorization/finality flags; this is
  operator-provided testnet evidence, not independent merchant settlement.
- Authority remains original64 reads/2 signatures/2 broadcasts and fixed amounts,
  no retry/poll/replacement ID. Assuming exactly the reported command executions,
  native phase consumed39 reads,1 signature and1 broadcast.25 reads/1 sign/1 send
  remain; no new authority or publication implied by the successful native path.
- Immediate work: persist native recovery report, run ONE new bounded5-read ERC20
  diagnostic (chainId, pending nonce, gasPrice, token balance, unsigned gas estimate),
  then prepare exact public token config/request and existing E2.21 host plan.
  The remaining20 reads are shared by host submit12 and cold recover8. No slack;
  failures stop rather than raising caps. No native duplicate/query/store read.
- Asset basis: original minimal non-proxy runtime includes immutable6 decimals;
  prior pinned runtime/decimals evidence stays historical. This5-read diagnostic
  does NOT reread code/decimals/native balance. Existing host will check pending
  sender/native affordability and token runtime before approval and signing;
  mismatch stops. Do not claim fresh independent identity or simulation of the
  exact fee/nonce candidate; estimate is unsigned pending transfer only.
- Files: plan/state/README/runbook/evidence and new public operator files outside
  repo. No production/source/dependency/version/AGENTS/reference/archive edits.
- Validate: network-denied bounded diagnostic selftests; one exclusive live claim
  and attempt-before-fetch ledger; strict plan inspection with no wallet/network;
  source/built exact unsigned previews on synthetic journals; existing host focused
  tests and synthetic20-read normal+fault+recovery proof where applicable; docs
  and incremental snapshot/reference/archive review. Never attach test preloads
  or automatic approval to real credentials. Operator alone reserves/approves/
  unlocks/submits; normal expected fault exits1, no command retry or repay.
- Result: exclusive five-read diagnostic completed at13:28 UTC: chain matched,
  pending nonce5, gasPrice179420100 wei, ZKTEST999998.75, transfer estimate34786.
  Exact1.25-token candidate: gas53000, maxFee358840200/priority89710050 wei,
  max gas19018530600000 wei. Source/built previews and222-file host seal match.
  Operator files prepared outside repo; request `e222-erc20-abnormal-20261226-132807`,
  fixed parent expiry2026-12-27T13:02:34.457Z. Not reserved/submitted by agent.
- Superseding operator update: terminal reportedly ended before any approval
  prompt. Payment handoff is paused; do not repeat start/submit or assume reserve
  succeeded. Known public host audit directory is absent; real journal untouched.
  Original shell wrapper can silently stop on TTY/checksum failure and can end
  an inherited-errexit parent; reproduced with stub-only PTY, operator root cause
  not confirmed. Only local original-ID recovery (no query flags) is the next
  operator diagnostic; absolute executable paths and handled failure preserve shell.
- Latest local operator diagnostic13:42:28.384Z: no-evidence/execution:null,
  policy digest matches. Not proof of no broadcast. Next is only first local
  reserve of same prepared original ID/config; submission stays paused until
  returned reserved output is reviewed.8 synthetic absolute-command cases pass,
  including malformed/config errors and duplicate refusal with parent alive.
  [Local-state evidence](./docs/evidence/evm-capability/2026-12-26-e222-local-no-evidence-reported.json).
- Superseding operator result: schema3/reserved/preview; original request,
  token/calldata/nonce/fees/policy digest/unsigned hash match public preparation.
  Absolute Node/tsx source-host inspection from outside repository passed with
  network denied;222-file seal and expiry unchanged. Next is ONE original host
  submit with manual operator TTY approval; do not start/check again. Return its
  public result before handing off cold recovery. No real store/key/RPC touched.
  [Reserved result](./docs/evidence/evm-capability/2026-12-26-e222-erc20-reserved-reported.json).
- Latest submit result: expected injected uncertain output, original ERC20 hash
  `0xa02416dc14d0d5b9b65a5b2daa3c9888a8ba1406421f7f977b299d76628c5dce`.
  Public audit claim/finish/seal and ledger digest independently matched,12 reads/
  1 sign/1 send/1 discarded ACK counted; recover not yet claimed. No chain probe.
- Historical pre-recovery budget: native39 inferred+ERC20 prep5+submit12=56/64 reads,8 remain.
  Batch2/2 signatures and broadcasts spent. Only ONE original-hash cold recover
  remains; same plan/seal/storage/expiry. No start/check/submit/repricing/retries.
  Cold phase queries RPC readonly and writes only its host audit, not payment
  journal. Full success expects cumulative host20 reads/1 sign/1 send/1 ACK;
  signature/broadcast counts are prior submit totals, not new recovery actions.
  Any missing/reverted/inconsistent/error stops, no extension or repayment.
  [Injected submit](./docs/evidence/evm-capability/2026-12-26-e222-erc20-injected-submit-reported.json).
- [ERC20 preparation](./docs/evidence/evm-capability/2026-12-26-e222-erc20-readonly-preparation.json).
- Validation completed:83 focused tests,7 actual-PTY cases,10 diagnostic selftests,
  exact source/built preview, synthetic20-read shared submit/recovery proof,
  111 Markdown links and whitespace checks passed. No source or release gate changes.
  [Validation](./docs/evidence/evm-capability/2026-12-26-e222-erc20-preparation-validation.json).

- [Shell handoff diagnostic](./docs/evidence/evm-capability/2026-12-26-e222-shell-handoff-diagnostic.json):
  7 stub-only shell/PTY cases and6 synthetic local-recovery cases passed;
  zero real credential/journal reads, RPCs, signatures or broadcasts.

- Superseding closeout: ERC20 cold included-success at826439, matched original
  envelope/token event/pins; public audit20 reads/1 sign/1 send/1 ACK, cold phase
  added8 reads and zero sign/send. All64 reads/2 signatures/2 broadcasts spent.
  No further chain command; E2.23 is local validation only.
  [Closeout](./docs/evidence/evm-capability/2026-12-26-e222-erc20-cold-recovery-closeout.json).

## E2.21 One-shot abnormal-response host — 2026-12-26

- Goal: implement/review a development-only ERC20 response-loss acceptance host;
  use the existing protected operator host, hidden TTY approval/Keystore unlock,
  persisted original transaction hash and read-only recovery. No product fault
  switch, SDK/MCP expansion, dependency change or release.
- Authority: **offline implementation/synthetic tests only**. No real dotenv,
  wallet/Keystore/journal access, RPC, signing, broadcast or deployment. E2.20's
  16-read grant is consumed. A digest is content binding, not permission to pay.
- Assumptions: one pre-existing reserved request, explicit storage and separate
  private audit directory, exact public config/fees, expiring content seal;
  ERC20 amount <=1.25 and gas exposure <=0.0001 test ETH. No replacement IDs.
- Files: CLI development script and its unit/real-PTY tests, test-only fixtures
  if needed, this plan, state/overview/live runbook and new evidence. No AGENTS,
  contract-reference or historical receipt edits; preserve E2.18 archive.
- Milestones: strict no-side-effect inspection; durable exclusive submit claim,
  bounded RPC/signature/broadcast attempt ledger; discard only a matching node
  ACK; separate one-shot cold read-only recovery sharing the read allowance.
  Any uncertain/crashed submit without a final marker fails closed; no cleanup
  or retry claims. Test cancellation, bad password, limits and sanitization.
- Validation: synthetic fixtures with real sockets denied; actual POSIX PTY
  submit/unlock and cold original-hash recovery; strict script/test types,
  relevant CLI/workspace checks, release-script/docs checks, incremental diff
  and reference/archive integrity audit. Do not run archive-overwriting pack gate.
- Observable result: reviewed source-only host and reproducible offline evidence;
  actual payment/abnormal-live/release gates remain open pending new approval.
- Result:49 new unit cases included in2,023 workspace tests;13 additional actual
  POSIX PTY cases (7 new host cases +6 existing), strict script/test types,
  workspace typecheck/build,149 release-script tests and111 Markdown files passed.
  Incremental12-path diff,428 reference contracts,67 old JSON receipts and the
  retained archive verified; no real credential/network/payment operation.
- Status: offline implementation/review complete; [evidence](./docs/evidence/evm-capability/2026-12-26-e221-one-shot-host-validation.json).
  Live execution and publication remain unapproved/unperformed.

## E2.20 Bounded read-only OS payment preflight — 2026-12-26

- Goal: use the owner's fresh approval for at most16 read-only RPC calls to the
  recorded OS8022833 endpoint, after checking official network details. Do not
  treat the user's public Keystore show output as an independent unlock test.
- Authority: public sender0x523226698d86a8696D90C1fbfd3DFFfeBA5ccD28,
  recipient0xE2f4a51246EFa6e9eDE0E8Ac55aE036F34B0DDbf and the existing E2.17
  test-token address/runtime pin. This grant authorizes no credential reads,
  unlock, signature, broadcast, deployment, bridge, release, retries or polling.
  Network/endpoint/asset mismatch or failed RPC stops the run, without fallback.
- Scope: temporary one-shot read-only host with a durable request ledger and
  exclusive run claim; reuse the existing OS public probe, then inspect pinned
  block ETH/token balances, token runtime/decimals, pending nonce and fees.
  Public native/ERC20 gas estimates are read-only and not new payment approval.
  No changes to production code, dependencies, locks, AGENTS or old receipts.
- Files: this plan, PROJECT_STATE/README and the live runbook/evidence index;
  append a new public preflight receipt and local validation/audit record.
- Milestones: offline guard/failure/budget tests; seal source/target; claim once;
  live reads within16; save exact requests and safe results; report the actual
  status and preserve unused allowance as non-reusable. No real fault host yet.
- Validation: mock the exact read sequence and chain/code/RPC/budget failures;
  deny actual sockets during mocks. Check all public receipt digests and scope,
  docs links/release-script tests and git diff --check. No broad production
  behavior changed; do not claim a fresh full release/build or payment gate.
- Observable result: timestamped primary-source network/balance/code/fee evidence,
  or an explicit stopped result, separated from human unlock/live-payment gates.
- Status: complete for this read-only grant. Official chain/endpoint listing
  matched; ten mock guard/failure cases passed, then16/16 live reads completed
  without retry/fallback. ETH0.0479628839369582, token999998.75, pending nonce4;
  runtime pin/decimals matched at block826252. Estimates21165/34786 gas units
  are not execution quotes. This grant is consumed; no Keystore/unlock/payment
  or release accepted. See [primary evidence](./docs/evidence/evm-capability/2026-12-26-e220-readonly-payment-preflight.json)
  and [local validation](./docs/evidence/evm-capability/2026-12-26-e220-readonly-preflight-validation.json).
  Final149 release-script tests/111 Markdown links, offline receipt/guard and
  scoped integrity/diff checks passed; no new workspace/package release gate.

## E2.19 Real-PTY Keystore and crash recovery / live acceptance preparation — 2026-12-26

- Goal: close the gap between synthetic terminal events and the actual OS stdin/
  stderr TTY, then exercise original-ID recovery after abrupt process death.
  This is development and offline acceptance, NOT permission to use a real key.
- Assumptions: retain the supervised OS operator architecture, Node24/pnpm,
  explicit config, independent operator-held password and manual exact approval.
  E2.17 grant is consumed. No real wallet/Keystore/.env content, RPC, signing,
  funds, deployments, npm/remote services, commit/push/tag/publication in this batch.
- Files: Keystore error propagation and focused unit tests; test-only RPC preload,
  real-PTY driver/integration acceptance, CLI dev-only test command; plan/state/
  README/operator docs plus one live-acceptance runbook and validation receipt.
  No production dependency, encryption/KDF, policy or automatic-approval changes.
- Milestones: preserve terminal cancellation before submission; real PTY hidden
  input and restored terminal; native/ERC20 success, lost ACK and SIGKILL after
  mocked broadcast; cold-process original hash recovery, RPC failure/missing/
  reverted evidence and replay refusal without unlock or state mutation.
- Validation: focused unit tests; explicit POSIX/Python3 standard-library PTY
  acceptance (not a Node runtime dependency); CLI/public API regressions,
  workspace typecheck/test/build and release-script/doc integrity checks.
  Keep synthetic and real-chain evidence separate, and preserve old receipts.
- Observable result: tested product UX/recovery and exact owner-run commands plus
  proposed bounded real-chain grant. Operator must enter/retain their own password;
  never request it in chat or let the agent answer a real payment approval.
- Release hold: no publication until separately authorized Keystore/TTY real-chain
  flow and abnormal recovery are accepted. E2.18 tarball is a prior checkpoint,
  not automatically the final release artifact after further source changes.
- Status: locally complete; focused27/27, real-PTY6/6, workspace1,974/1,974,
  release-script149/149 and111 Markdown link checks passed, with no test skips.
  Workspace typecheck/build, strict changed-test types, CLI help and diff checks
  passed. No fresh package/install or four-stage release gate in this batch;
  no new live acceptance claimed. See the [validation receipt](./docs/evidence/evm-capability/2026-12-26-e219-keystore-tty-recovery-validation.json).

## E2.18 Unpublished beta preparation / full offline gates — 2026-12-26

- Goal: prepare2.0.0-beta.1 as an explicitly unpublished supervised-test preview,
  not stable2.0/B2B readiness. Keep existing1.1.0 published-history pointers and
  E2.17/E2.16 chain evidence unchanged. No registry lookup or tag-availability claim.
- Found blocker: existing sync tool overwrites public-release/dist-tag observations
  when merely preparing a version. Add opt-in --unpublished to existing sync/prepare
  scripts and candidate-aware document checks; retain legacy explicit behavior.
- Files: release sync/prepare/check scripts and focused regressions; workspace/CLI/
  plugin version metadata; README/manual/state/plan/changelog/release docs and one
  new beta note/validation receipt. No new dependencies/lockfile/AGENTS changes.
- Milestones: tests for candidate separation/idempotence/invalid state; synchronize
  local candidate metadata without touching shipped-history/observed tags; complete
  release notes with real scope and migration boundaries; run workspace typecheck,
  test, build and unskipped validate:release/package/installed-consumer checks;
  inspect final batch/package contents for paths/secrets and save real results.
- Observable result: locally validated beta package and exact remaining publish
  gates. Private-key/Keystore access, RPC/chain/host/model calls, funds, deployments,
  remote tags, commit/push/npm publish and false live/merchant claims excluded.
- Remaining product gates: Keystore/TTY live UX, live abnormal recovery, real
  host/model evaluation and B2B business/fulfillment/reconciliation acceptance.
- Status: locally validated. Workspace typecheck,1,972 tests and build passed;
  all four release stages passed without skips. Retained beta archive passed
  offline installation, both CLI help contracts, SDK/MCP imports and independent
  strict consumer checks (104 declarations). Final results and bounded audit:
  [E2.18 validation](./docs/evidence/evm-capability/2026-12-26-e218-release-preparation-validation.json).
  No commit, remote publication or stable/B2B acceptance is implied.

## E2.17 Approved permission correction / fresh bounded run — 2026-12-26

- Goal: after explicit owner approval, harden `.env` to0600 and complete one fresh
  minimal-token deployment plus1.25-ZKTEST protected payment. Preserve E2.16's
  stopped claim/report and do not rerun or alter its evidence.
- Same exact scope: OS8022833; account0x523226698d86a8696D90C1fbfd3DFFfeBA5ccD28;
  `.env` field ZKSYNC_SEPOLIA_WALLET_PRIVATE_KEY only; recipient
  0xE2f4a51246EFa6e9eDE0E8Ac55aE036F34B0DDbf; ZK Agent Test Token/ZKTEST,
  decimals6, constructor supply1000000 to sender, payment1.25 tokens.
- Fresh limits: deployment/payment caps0.0003/0.0001 test ETH, combined0.0004;
  at most2 signatures/2 broadcasts and64 new read RPC calls. No retry, replacement,
  repeated deployment or polling loop; signed hashes persist before broadcast.
- Files: plan/state/README/doc index/roadmap/operator/baseline guide and two new
  E2.17 public evidence files. One-off host/tests remain outside product runtime.
- Milestones: approved metadata-only chmod; fresh official target verification;
  same-host offline/mock tests, local token/regressions and builds; seal digests;
  one fresh claim/run; verify actual runtime/immutable/metadata/supply, then exact
  ERC20 policy, preflight, protected payment, original-ID recovery and replay
  refusal. Record actual outcome/fees, validate documentation and batch scope.
- Expected observable result: actual contract/transaction hashes and successful
  ERC20 inclusion evidence, or precise stopped stage. No default-chain/registry/
  dependency/version changes, Keystore creation, TTY live acceptance, mainnet,
  stablecoin, merchant/B2B/finality claim, commit, push or release.
- Result: accepted bounded live ERC20 baseline. `.env` hardened0664->0600 without
  modifying contents; selected test key loaded once and matched the approved EOA.
  Actual token0x8f4a2ee60691F78443a0Efd56253a5bcc1D117D0, deployment block825909;
  one1.25-ZKTEST payment included at825914. Source/runtime/immutable/metadata/supply,
  mint/Transfer events, pending code pin, original-ID recovery and replay refusal
  passed;55 reads/2 signatures/2 broadcasts, total actual fee0.000078857390567 test ETH.
- Fresh offline checks:15 host,805 focused regression,11 local token tests, no
  skips; three builds passed. Independent-process journal reopen retains original
  submitted v3/hash, refuses replay before any signer/RPC callback and changes no
  stored record. No extra live RPC or signature for that check.
- [Actual baseline](./docs/43-os-erc20-test-asset-baseline.md),
  [original report](./docs/evidence/evm-capability/2026-12-26-e217-os-erc20-deployment-payment.json) and [validation](./docs/evidence/evm-capability/2026-12-26-e217-os-erc20-deployment-payment-validation.json).
  Preserve E2.16 history and E2.17 storage; grant consumed, unused budget does not
  carry over. No Keystore/TTY live acceptance, abnormal live recovery, stablecoin,
  merchant/fulfillment/B2B/finality acceptance, default-chain/registry or release.
- Final checks passed:135 release-script tests,109 Markdown-link files and diff
  checks; exact9-file batch scope, sealed host/application digests,428 unchanged
  reference files and preserved E2.16 claim/report. No staged change or release.

## E2.16 Authorized minimal-token deployment / payment — 2026-12-26

- User selected the existing `.env` test-account key for the previously proposed
  bounded batch. Exact field: ZKSYNC_SEPOLIA_WALLET_PRIVATE_KEY; derived address
  must equal0x523226698d86a8696D90C1fbfd3DFFfeBA5ccD28. No full dotenv loading,
  other key selection, key/argv/log export or production signer loader.
- Scope: OS chain8022833 only; one StandardTestToken deployment (ZK Agent Test
  Token/ZKTEST, decimals6, constructor supply1000000 to that account), then one
  1.25-token transfer to0xE2f4a51246EFa6e9eDE0E8Ac55aE036F34B0DDbf through the
  existing public v3 protected payment/journal/recovery API.
- Limits: deployment fee<=0.0003 test ETH; payment fee<=0.0001; combined maximum
  0.0004 test ETH; at most2 signatures/2 broadcasts and64 new read RPC calls.
  One fresh durable claim; persist signed hashes before broadcast. Any uncertainty
  stops writes: no receipt polling loop, retry, replacement or second deployment.
- Keystore import is optional but requires an independently held local password.
  This diagnostic batch may read the selected key in process memory, not generate
  and save a password/master key, claim a legacy-key migration or weaken TTY rules.
- Files: public evidence/baseline guide and README/index/roadmap/state/plan only;
  bounded one-off host and offline tests remain outside source/package runtime.
- Milestones: verify official target and source digests; offline host/mocked-runner
  tests plus current local-token/provider/CLI regressions; fresh exact deployment
  preview; sign/broadcast once; verify receipt, expected CREATE address/runtime
  including immutable decimals, metadata/supply/balances; exact ERC20 policy and
  pending check; protected payment once; original-ID complete-log recovery,
  balance observations and no-RPC/no-signature replay refusal; final validation.
- Observable result: record actual addresses/hashes/fees or a precise stopped state.
  Included testnet transfers do not establish USDC/USDT, stable backing, merchant
  identity/delivery, finality, Keystore operator UX or full B2B acceptance.
- Result: offline gates passed (15 host,406 focused regression,11 local token tests;
  three builds). One live run made13 read RPC calls and reached deployment-sign,
  then stopped before any signature/broadcast: `.env` mode0664 fails the credential
  selector's no-group-write guard before content reads. `credentialReads:1` counts
  an attempted load, not a loaded key. No deployment, token transfer, Keystore or fee.
- Original one-run claim/report retained; grant consumed, unused budget does not
  carry over. No automatic chmod, retry, replacement or new live batch performed.
  Permission hardening and another bounded attempt require owner confirmation.
- Post-run:135 release-script tests,109 Markdown-link files and diff checks passed;
  exact9-file batch scope, sealed host/application and428 reference digests verified.
- Acceptance remains blocked, not complete. [Stopped-run evidence and next gate](./docs/43-os-erc20-test-asset-baseline.md);
  historical E2.15 estimate below remains unchanged.

## E2.15 Minimal test-token deployment preparation — 2026-12-26

- Goal: deploy the existing minimal MIT token and accept one supervised ERC20
  payment, subject to an exact signer/fee grant. User approved the deployment
  direction; no old one-run grant, secret source or implicit signer is reused.
- Proposed asset: ZK Agent Test Token / ZKTEST, decimals6, fixed constructor
  supply1,000,000 (1000000000000 base units), no external mint. This is not USDC,
  USDT, a pegged stablecoin or a commercial issuance.
- Target: existing OS candidate chain8022833, not Era312/legacy300. Deployment
  and later payment are separate transactions with independently bounded fees.
- Files: local token EVM tests/private-package test entry; public deployment
  preparation evidence; README, state, operator guide and roadmap/plan only.
- Milestones: recheck official network listing; compile and exercise actual
  bytecode on isolated local Anvil with synthetic unlocked accounts; bounded
  read-only target-chain deployment estimate; confirm exact signer/credential
  method and fee cap before any live signature or broadcast; then deploy and
  verify runtime/metadata/supply, followed by separately scoped payment checks.
- Verification: local deployment, constructor guards, base-unit transfers,
  allowances, revert/no-state-change, events and ABI; package typecheck,
  document/release-script gates, source and batch diffs. Local execution is not
  OS/live payment or merchant settlement acceptance.
- Excluded during preparation: real credential reads, live signing/broadcast,
  mint/payment transactions, dependency installation, old deployment scripts,
  retry/nonce replacement, commits, pushes or publication.
- Result: preparation complete, live deployment NOT performed. Local10 behavior
  cases/11 Node tests passed; the12-read unsigned OS estimate passed. Exact signer,
  credential method and fee/transaction scope await confirmation; no old key read.
- Validation: private asset package typecheck/build,135 release-script tests,
  108 Markdown-link files and batch diff checks passed; no new dependencies.
- Evidence: [unsigned preparation](./docs/evidence/contract-preflight/2026-12-26-e215-minimal-token-deployment-preparation.json).
  Any live deployment/payment is still pending, not an accepted ERC20 asset.

## Contract reference reuse assessment — 2026-12-26

- Goal: inspect the user-supplied ATK `contracts/` and `ERC-3643/` sibling
  checkouts, identify concrete reuse candidates, and keep basic ERC20 payment
  acceptance separate from regulated-asset and settlement-platform scope.
- Assumptions: references are local snapshots, not installed CLI dependencies,
  audited-for-OS deployments or grants to copy every license into MIT code.
- Files: reference assessment and source/compiler evidence; README, docs index,
  roadmap and state. No reference source, runtime, dependencies or Skills edits.
- Milestones: inspect implementations, tests, licenses and compiler boundaries;
  compare against the existing MIT StandardTestToken; compile that existing
  source in memory with the installed compiler without importing dotenv/config;
  document staged recommendations and unresolved adoption/deployment gates.
- Verification: source hashes and read-only reference snapshots; zero-credential,
  zero-network compilation experiment; Markdown links and release-document tests;
  batch diff checks. Compilation is not EVM execution, OS compatibility or live
  token acceptance; upstream suites will not be represented as run.
- Side effects excluded: dependency installation, copying contract sources,
  reading secrets, RPC, key import/signing, deployment, minting, payments,
  committing, publishing or changing the approved product architecture.
- Result: local assessment complete; existing MIT token remains the preferred
  basic-test candidate. ATK / ERC-3643 restricted assets and XvP stay optional,
  subject to explicit need, per-file licensing and independent adoption gates.
- Validation: installed solc0.8.24/London in-memory compilation and ABI checks
  passed (zero errors/warnings); documented compile example passed; 135 release
  script tests and 108 Markdown-link files passed. Reference snapshot hashes
  unchanged. No upstream suite, EVM execution or target-chain acceptance claimed.
- Deliverables: [assessment](./docs/42-contract-reference-reuse-assessment.md) and
  [source/compiler receipt](./docs/evidence/contract-preflight/2026-12-26-erc20-reference-review.json).
- Next: verify/select the asset and obtain a new bounded live grant; no new
  runtime capability, deployment or write authorization is created by this batch.

## E2.14 ERC20 operator and abnormal-recovery preparation — 2026-12-26

- Goal: extend the existing supervised OS operator to exact ERC20 host pins;
  distinguish token contract from recipient in approval; exercise original-ID
  recovery through the packaged CLI. No parallel runtime or new custody model.
- Assumptions: chain8022833 only; existing policy schema supplies token address,
  decimals and runtime code hash. No symbol-based discovery or official USDC/USDT
  identity claim. Runtime pins do not verify proxy/storage behavior, token
  balances, transfer return semantics, merchant delivery or finality.
- Files: `os-payment-host.ts`, workflow config help, host/packaged CLI tests and
  synthetic HTTP fixture; operator runbook, OS skill, READMEs and state/roadmap.
- Milestones: (1) accept strict frozen ERC20 config and display exact recipient,
  contract, decimals, amount/base units, native value and runtime pin;
  (2) reuse preflight, Keystore, exact approval, durable hash and non-retryable
  barrier; (3) offline missing/reverted/contradictory receipt, missing/ambiguous
  token logs and lost-ack recovery, with no writes, unlock or resubmission.
- Validation: focused host/CLI/skill tests and strict test types; workspace
  typecheck, tests and build, complete release gate, docs links and batch hygiene.
  Observable results: precise approval fields, pre-barrier failures leave an
  unattempted journal, post-barrier unknown preserves its original hash/lock,
  and all recovery keeps paymentVerified/resubmissionAllowed false.
- Limits: synthetic assets and temporary unfunded keys only. No real RPC,
  wallet/credential access, deployment, payment, dependency/version change,
  commit/push or release. Real asset verification and live failure acceptance
  need a new bounded user authorization; prior grants are consumed.
- Status: complete locally. Focused41 checks,21 new regression cases, workspace1,972 tests, strict test types, typecheck/build and all four unskipped release-gate stages passed. No live asset/payment or B2B acceptance is claimed. See the [validation receipt](./docs/evidence/evm-capability/2026-12-26-e214-erc20-operator-recovery-validation.json).

## E2.13 MCP host profiles and SDK declarations — 2026-12-26

- Approved scope: default MCP `read-only` is an explicit reviewed allowlist;
  host-only `trusted` restores the full legacy tool surface, including signing,
  state mutation and explicit sensitive exports. Tool JSON cannot select a profile.
  Untyped SDK sensitive backup flags disclose only for literal boolean true.
  CLI `--legacy` remains protocol compatibility, not authorization; printed configs
  explicitly pin read-only too, so old binaries reject instead of downgrading.
- Files: MCP server/command/exports and contract tests; CLI build/package metadata,
  declaration build and independent installed consumer release checks; README,
  Skills, interface review and current-state documentation.
- Milestones: enforce discovery/call/helper parity and fail-closed invalid profiles;
  retain full legacy tests under explicit trusted hosts; emit real transitive
  declarations using installed TypeScript, rewriting private workspace references
  into packaged relative modules; validate both public entrypoints independently.
- Assumptions: SDK remains a trusted host API, not an agent permission boundary.
  The default MCP allowlist is intentionally narrow; read RPCs require host setup.
  No dependencies, credentials, real RPC, signing, funds, deployments or release.
- Acceptance: focused MCP/SDK tests; strict installed TS consumer with negative
  type assertions and no workspace resolution, runtime import smoke; workspace
  typecheck/tests/build, release gate, docs links and batch diff/secret hygiene.
- Status: complete locally. Workspace1,951 tests, full typecheck/build and all four
  unskipped release-gate stages passed, including the independent installed strict
  consumer and default/trusted stdio tests. Five new regression cases; malformed
  SDK backup flags are also covered. E2.14 asset/recovery follows; no old live
  grant is renewed. See the [validation receipt](./docs/evidence/evm-capability/2026-12-26-e213-mcp-profiles-sdk-types-validation.json).

## Current baseline

These identify existing product surfaces, not target-network payment acceptance.

- first proof path:
  `setup -> start -> wallet create --await-local -> next -> pay`
- explicit shell machine contract:
  `zk-agent --json ...` or `zk-agent --format json|text ...`
- post-flagship packaged surface:
  `suite`
- AI-native entrypoint: `npx zk-agent-cli mcp`; imports from
  `zk-agent-cli` and `zk-agent-cli/mcp` use the shared tool runtime
- Agent Pay public shell:
  `submit -> payment next -> approval -> workspace -> handoff -> feed`
- current public hosted-preview proof:
  `payment publish -> payment serve -> verify-preview`
- hosted approval remains a single-host fallback, not default onboarding
- `validate:release` is the stable-line minimum machine gate; it does not
  establish settlement, live chain/model acceptance or permission to publish

## Documentation cleanup before E1 — 2026-12-25

- Goal: remove competing active plans without losing prior evidence or decisions.
- At that cleanup checkpoint, product direction was approved and E1 was not yet implemented.
- Scope: README, PLANS, PROJECT_STATE, docs/history indexes, architecture/roadmap/
  assessment entrypoints, release policy/runbook status, dated audit warnings,
  release-document assertions and their tests.
- Milestones: preserve snapshots and relocate links; shorten active entrypoints;
  decouple release checks from old roadmap wording; test actual current docs.
- Validation: `node --test scripts/release-check.test.mjs`,
  `pnpm test:release-scripts`, `pnpm docs:check-links`, stale-reference search,
  `git diff --check` and new-file whitespace checks.
- Expected outcome: one target, one version order and one immediately executable
  batch; no old proposal can be mistaken for an approved deployment next step.
- Status: complete. Release-script tests 103/103 and links across 97 Markdown
  files pass; current-entry stale-reference/anchor search and whitespace checks
  pass. Actual repository docs are covered by release-document assertions.
  This is not the full runtime/release/chain gate.

## E1 completed scope and acceptance

### Goal and assumptions

Determine the smallest defensible EVM payment capability before wiring a new
write path. Reuse the current packages, journal/recovery model and installed
ethers; do not build a parallel payment runtime or add production dependencies.
First B2B scope remains one supervised buyer/supplier fixed-price service purchase,
not autonomous payments, an enterprise banking platform or multi-tenant SaaS.

### Milestones and likely files

1. **Capability contract and negative tests** — inspect `packages/agent-core`,
   wallet provider and existing tests; represent only the network/VM/account/fee/
   confirmation facts needed for the candidate path. Unknown or mixed capability
   must not imply write support. Preserve Era312/legacy300/mainnet324 identities,
   existing records, immutable execution bindings and safety gates.
2. **Isolated public OS read probe** — extend/reuse `scripts/` patterns with public
   config only. No `.env` loading, secret access, wallet decryption, global-default
   fallback or writes. Verify observed chain identity before further reads;
   record dated evidence or an explicit environment limitation, not generic support.
3. **Offline EVM payment validation** — use existing SDK/provider test patterns
   for native/ERC20 construction and evidence mismatch/refusal cases. Separate
   test-only verification from production reconcile; no new signer or writable
   network registration follows from offline success.
4. **Checkpoint and review** — update the current state and support matrix with
   exact checks, remaining gaps and the smallest E2 proposal. A network outage
   does not block independent offline work or justify resuming old deployments.

### E1 concrete implementation scope — 2026-12-25

- Status: complete. [E1 scope/matrix](./docs/33-evm-capability-baseline.md) and
  [validation receipt](./docs/evidence/evm-capability/2026-12-25-e1-validation.json)
  record 109 new focused checks, 1,167 package tests, 135 release-script tests,
  strict test types, workspace typecheck/build and all four release-gate stages.
  The real public probe matched8022833/block821774 in6 reads. Not a writable adapter.
- `agent-core/src/payment-capabilities.ts` and a pinned public OS-preview target
  JSON define the evaluation tuple: chain, VM, account, encoding and fee model.
  Only unsigned offline construction is allowed; unknown/mixed tuples and every
  broadcast request are rejected. This does not gate/remove legacy providers.
- `provider-zksync-wallet/src/evm-payment-candidate.ts` is an internal pure builder
  using existing ethers and workflow validation, not a provider/SDK/CLI export.
  Tests reuse the existing test-only settlement model; do not create a verifier.
- `scripts/os-readonly.mjs` uses only the pinned public target and an RPC read
  allowlist. No env/config/wallet loading, RPC override, keys or signer. Require
  explicit preview chain ID, recheck block/chain identity and save exclusive output.
- Add core/provider/script regression tests and script commands; document a dated
  support matrix and source/evidence references. Official network details were
  re-fetched on 2026-12-25 before relying on the preview ID and endpoint.
- Validation: focused new tests, affected package tests, strict checks including
  new test files, workspace typecheck/build/tests, release-script/docs checks,
  explicit read-only probe and final diff review. Preserve all prior evidence.

### Validation and observable exit

- Start with relevant package/script tests; run typecheck/build and broader tests
  when shared behavior or public contracts change, following existing scripts.
- Negative tests cover unknown capabilities and incompatible chain/VM/account
  combinations; unsupported writes fail before signing.
- The probe is runnable without keys or wallet storage and emits reproducible
  chain-scoped evidence; failure is not reported as target support.
- Offline payment evidence distinguishes asset/action/confirmation claims;
  mismatches never produce verified payment or permission to resend.
- E1 closes only when results and limitations are saved. It does not close
  the 2.0 settlement, trusted execution or approved live chain/host/model gates.

## E2 in progress — local-only integration first

- Goal: reuse the current journal/immutable binding/recovery path for the explicit
  EVM candidate, not introduce a second payment state machine.
- Inspect `workflow-execution.ts`, `workflow-run.ts`, wallet provider contracts
  and existing CLI/SDK/MCP tests; define the smallest offline adapter boundary
  before wiring a real signer, fee source or new network registry entry.
- Reuse the E1 constructor and existing failure/recovery cases. Validate original
  chain/account/encoding/goal/fees, same-ID concurrency/unknown-result barriers,
  and mismatched native/token evidence without enabling signing or resend.
- Confirm sender/approval trust and the chosen network's asset/confirmation policy
  before promoting any test-only assessment into production verification.
- Start focused tests, then shared-runtime/type/build and the milestone machine
  gate when behavior changes. Save exact observations and remaining gaps.
- Signature access/issuance, real write registration, funds, deployments, private
  endpoints/credentials, major migration choices and releases remain separately
  scoped and authorized. E1 success is not authorization for them.

## E2.1 completed — unsigned local journal adapter

- Scope: local-only preparation, not completion of E2 settlement/write support.
- Assumption: E1's explicit EOA/EIP1559/native-fee candidate remains evaluation-only;
  declared sender and an unsigned hash are not signatures, approval or payment evidence.
- Reuse the existing v2 request reservation, `prepared` record, request lock and
  recovery inspector. Add an optional, validated unsigned-evaluation marker and
  transaction digest to the action; reject it at both submission entrypoints.
  No second store/state machine and no migration/backfill of existing records.
- Files: `agent-core` execution/store contracts and focused tests; an internal
  wallet candidate adapter and isolated tests; CLI/SDK/MCP recovery regression;
  current plan/state/baseline and machine-contract docs.
  Do not export the wallet adapter through provider/CLI/SDK/MCP entrypoints.
- Milestones: (1) shared locked preparation + immutable digest + submit refusal;
  (2) E1 constructor adapter; (3) native/token, fee/nonce/sender/encoding/goal
  mutations, concurrency, restart/corruption/unknown and recovery regressions;
  (4) package tests, strict test typecheck, workspace type/build and release gate.
- Observable acceptance: reserved -> prepared only; identical repeat does not rewrite
  request/action records (it still acquires/releases the lock);
  changed action/unsigned bytes cannot reuse the ID; lock/unknown states remain
  barriers; real submission callbacks, wallet access and RPC calls stay at zero.
- Preserve all existing v1/v2 behavior for actions without the evaluation marker.
  Existing readers that do not understand the additive marker must fail closed.
- Validation: 58 new focused checks; all7 test-bearing packages1,225 tests;
  strict new-test types, workspace typecheck/build and all4 unskipped release-gate
  stages passed (135 release-script checks). Unchanged L1 catalog v2:30/30,
  zero real transactions/network attempts. Markdown links99 files and whitespace pass.
- [Scope](./docs/34-unsigned-evm-journal-adapter.md) and
  [receipt](./docs/evidence/evm-capability/2026-12-25-e2-unsigned-validation.json).
  These checks overlap; they do not close E2 live payment/settlement acceptance.

## E2.2 completed — original action/asset offline evidence

- Continue the existing request/journal/recovery architecture; no parallel payment
  engine or new CLI write path. E2.1 evaluation IDs remain permanently non-submit.
- Define the minimal read-only boundary for matching original chain/account/
  encoding/goal with transaction-envelope and native/ERC20 asset evidence.
  Separate action match, asset observation, inclusion and network confirmation.
- Reuse the retained offline evidence contract and its mismatch/ambiguous-log/
  unknown-result cases. Keep network confirmation unassessed until an explicit
  policy and its evidence source are chosen; do not turn fixture success into
  production `paymentVerified:true` or a resend permission.
- Trusted sender/approval, asset identity, production signer/write adapter and real
  testnet payment acceptance remain open. No account vendor, chain migration,
  signing access, funds or deployment is selected/authorized by this local step.

### E2.2 implementation and acceptance

- Assumptions: evidence is caller-supplied offline data, never an authenticated RPC
  or authorization source. Only the explicit OS candidate EOA/EIP1559/native-fee
  binding is interpreted. Missing/v1/AA/custom bindings stay unsupported.
- Implement an internal `agent-core/src/workflow-payment-evidence.ts` adapter over
  `planWorkflowRecovery` and the existing request/action matcher. Inspect the
  original store once; inject snapshots into existing receipt/envelope readers.
  No new store, state transition, provider method or public CLI/SDK/MCP export.
- Separate inclusion, envelope action, asset observation and confirmation policy.
  Native evidence is call evidence only; ERC20 requires complete, uniquely indexed,
  receipt-bound logs and one exact Transfer. Unknown tokens remain unverified.
- Preserve the historical test-only settlement model. Add differential tests for
  retained semantics and isolated journal tests for immutable identity, corruption,
  locks, unknown outcome, caller mutation, unsigned refusal and zero write callbacks.
- Files: the internal adapter, internal export of the existing matcher (not barrel),
  focused core tests, current docs and a new independently dated evidence receipt.
- Milestones: implement + focused tests; strict test types + shared package tests;
  workspace type/build + full release gate + unchanged offline catalog; docs/cleanup.
- Observable acceptance: successful fixtures can report matched envelope / observed
  native call or token event, never payment/asset-identity/authorization verification;
  confirmation remains not-assessed, resend remains false, local files/locks stay
  byte-identical. Real RPC/signing/transactions and user-wallet access remain zero.

- Completed validation: 159 new core checks +1 deterministic smoke regression;
  all7 test-bearing packages1,385 tests via a fresh `pnpm test`. Strict new-core-test
  types, workspace typecheck/build, source help and all4 unskipped release-gate
  stages passed (135 release-script checks). Unchanged L1 catalog v2:30/30,
  zero real transactions/network attempts within that catalog. Links100 files;
  tracked/untracked whitespace and JSON checks pass. Counts overlap, not chain/model tasks.
- [Scope](./docs/35-offline-payment-evidence.md) and
  [receipt](./docs/evidence/evm-capability/2026-12-25-e2-payment-evidence-validation.json).
  E2 production settlement/write acceptance remains open.

### E2.2 validation blocker — existing hosted-recovery smoke race

- Initial full workspace tests passed (1,384). The subsequent release-gate CLI
  run stalled in the existing hosted-recovery smoke after its CLI child exited.
  The source registered the close listener only after two awaited operations.
- Blocking repair completed: capture child close/error immediately after spawn;
  introduce a deterministic fixture delay after relay expiry publication and
  bound the test subprocess lifetime. No payment, approval or relay API change.
- Revalidated focused smoke/core checks, strict test types, package tests,
  workspace type/build and the complete unskipped release gate. The interrupted
  attempt is preserved in the receipt and is not reported as a pass.

## E2.3 completed — read-only evidence collection

- Reuse the wallet provider's existing original chain/tx receipt and transaction
  readers. Define one minimal complete receipt-log snapshot adapter for E2.2;
  do not introduce a payment engine, write method or alternate request identity.
- First use mocked RPC: validate chain, receipt/envelope/log identity, completeness,
  canonical block membership, read-time changes, malformed/removed/duplicate logs,
  absent/reverted evidence and credential-safe errors. No live query is required
  for the implementation; real network acceptance remains separately scoped.
- Review current official confirmation semantics for the explicit candidate and
  record the evidence-source/trust model before proposing a network policy.
  No arbitrary confirmation count, finalized-label shortcut or unverified default.
- Keep E2.1 evaluation IDs non-submit. Until source/policy and sender/asset trust
  gates are satisfied, E2.2 remains offline-only and production verification false.
- Do not select a production account, sign, register writes, move funds, deploy,
  migrate, change defaults or publish as a side effect of this step.

### E2.3 implementation plan — 2026-12-25

- Assumption: this batch is an internal, explicitly injected read-only RPC adapter,
  not registration of the OS candidate or a new CLI/SDK/MCP command. The caller
  supplies the journal-derived chain/tx query; E2.2 still checks original identity.
- Reuse the receipt reader with a private shared implementation and an internal
  full-log variant; keep the existing public receipt behavior and RPC calls intact.
  Capture and whitelist all receipt logs before awaiting block membership checks.
- Add `transaction-evidence.ts` in the wallet provider: bracket the existing
  transaction reader with two receipt/log reads; reject changed bookends and
  incompatible receipt/envelope block identity. No polling, retries or writes.
- Test mock-only success, empty/missing/removed/duplicate/malformed logs, absent,
  pending, reverted, noncanonical and changing evidence, mutable inputs/RPC objects,
  sanitized errors, plus direct structural handoff into E2.2 against an isolated
  original journal. Preserve unsigned permanent rejection and old reader behavior.
- Milestones: implement adapter + focused tests; run provider/core and broader
  typecheck/tests/build; update state and a new batch validation receipt, without
  overwriting earlier evidence. Verify no new barrel/API/default/dependency.
- Observable result: a full receipt-log payload compatible with E2.2, explicitly
  single-RPC/untrusted, with payment/finality/retry flags unchanged. Record official
  source review separately; no confirmation threshold or finality policy enabled.

### E2.3 acceptance

- 89 new focused provider checks; full workspace `pnpm test` passed 1,474 tests
  across seven test-bearing packages, including the new tests, with no skips.
- Strict new-test types, workspace typecheck/build, source help and the full four-stage
  release gate passed (scripts135, local package proof, tools160, CLI370; no skips).
- Built core/provider/SDK/MCP exports remain unchanged; built-in chain IDs remain
  300/312/324. E2.2 receipt's22 source/toolchain digests remain unchanged, as do the
  retained settlement model, original catalog and lockfile. No new dependencies.
- Original catalog v2 remains30/30, network/real-transaction counters0; not chain
  or model acceptance. [Validation receipt](./docs/evidence/evm-capability/2026-12-25-e23-readonly-evidence-validation.json)
  and [scope/source trust review](./docs/36-readonly-payment-evidence.md).
- Official candidate network-details/FAQ pages were re-read, but do not establish
  an executable finality policy in this review. Single-RPC completeness/consistency
  is not independent proof; production verification and write acceptance remain open.

### E2.4 delivery scope — original-ID read-only recovery closure (completed)

- Reuse the existing explicit read approval/input semantics and capture the original
  journal once. No caller chain/tx/sender replacement and no polling or second state
  engine. Unsigned/missing-hash identities must trigger zero RPC calls.
- Connect the E2.3 bounded snapshot to the existing E2.2/recovery checks through
  injected dependencies, preserving original-ID verification and byte-identical
  journals/locks. Keep all single-RPC, unsupported-source and unselected-policy
  limitations machine-readable; no new verified-payment claim.
- Validate this complete read-only path with mocked RPC before proposing any live
  read. Source and confirmation-policy gaps must not block safe mock-only wiring,
  but remain hard barriers to payment verification and write acceptance.
- Do not activate a candidate/default network, read credentials, sign or broadcast.
  Live account selection, transaction/funds tests and production write adapters
  retain their separate approval and acceptance gates.

## E2.4 completed — usable read-only recovery and live-test preparation

- Goal: finish the original-ID closure on the existing recovery CLI/tool/SDK/MCP,
  not another isolated runtime. Add opt-in `includePaymentEvidence` /
  `--include-payment-evidence`, requiring the existing explicit receipt-read flag.
  Existing inputs/outputs and default local-only behavior remain unchanged.
- Reuse one captured original journal and the E2.3 collector. Extract only the
  existing E2.2 assessment projection for reuse, keeping its offline wrapper intact.
  Whitelist custom-provider evidence, validate complete logs on all paths, preserve
  unsigned zero-RPC/non-submit, unknown/lock and original identity barriers.
- Add one optional wallet read capability and bounded HTTP transport following the
  existing OS probe:15s timeout, no redirects/retries, strict JSON-RPC IDs/errors,
  four read methods only. Built-in chain sources remain independent; explicitly
  expose the existing fixed OS preview config for this read capability only.
  This is NOT a chain-registry/default/write activation or environment migration.
- Expected files: core recovery/evidence/provider contracts; wallet collector/read
  source; existing tool/CLI/SDK/MCP wiring; focused core/provider/tool/CLI tests;
  README/PROJECT_STATE and one live-validation preparation guide/receipt.
- Test: minimal focused checks and strict test types, then full workspace tests,
  typecheck/build, CLI help, complete release gate, unchanged catalog and docs checks.
  Observable outcome: the same bounded machine assessment on all entrypoints;
  no wallet/checkpoint required and no journal/lock writes or retry permission.
- Prepare (do not execute) live test stages and stop conditions. Separate read-only
  collection readiness from signer/write readiness, trusted finality and B2B
  merchant delivery acceptance. Real account/credential/signing/funds/deployment
  use still needs its own bounded approval. No live chain call in this coding batch.

### E2.4 acceptance — 2026-12-25

- Existing CLI/core/SDK/MCP recovery accepts the opt-in flag and shares one captured
  original journal, default-provider collector and original action/asset assessment.
  Unsigned/missing-hash paths perform zero RPC; no journal, lock or checkpoint writes.
- 101 new tests (core70, HTTP27, CLI4); full workspace1,575 tests with no skips.
  Strict new-test types, workspace typecheck/build, help and built export/schema
  checks passed. Full four-stage release gate passed: scripts135, local tarball/
  standalone/install proof, tools160, CLI374. Counts overlap, not chain/model tasks.
- Original catalog v2 remains30/30, with zero network attempts/real transactions.
  Built-in IDs remain300/312/324; candidate8022833 is only an explicit fixed read
  source, not a registry/default/write activation. Historical model/catalog and
  lockfile are unchanged. No production dependencies added.
- [Operator/live-test guide](./docs/37-readonly-recovery-and-live-validation.md),
  [validation receipt](./docs/evidence/evm-capability/2026-12-25-e24-recovery-validation.json)
  and [retained-catalog report](./docs/evidence/evm-capability/2026-12-25-e24-recovery-workflow-v2.json).
  No live RPC, credentials, signing, funds, deployments, version bump or publication.

### Next critical path — protected first submission and staged live validation

- E2.5 now provides the internal injected first-submission adapter on the existing
  v2 store. Do not repeat its construction or add another offline settlement model.
  E2.6 adds the explicit internal HTTP transport. E2.7 implements the specifically
  approved v3 durable signed-hash protocol. E2.8 adds explicit public workflow and
  host-only signer/authorization wiring, without defaults or implicit writes.
  E2.9 below later exercises one separately authorized genuine-signer self-transfer. Keep evaluation IDs permanently
  non-submit and new real requests separately bound.
- Stage A completed on 2026-12-25 under one-run/six-read approval: chain8022833,
  block822079 rechecked; [new report](./docs/evidence/network-readonly/2026-12-25-e24-os-preview-readonly.json).
  Environment inheritance was cleared, with no `.env` or wallet access. The six-read
  authorization is consumed; no automatic rerun. This is not a source-independent
  VM/finality/payment proof. Stage B was not run and requires separately scoped
  access to a genuine original journal/hash; do not fabricate one to test.
- At this checkpoint Stage C was not live-ready. E2.7/8 later complete the v3
  protocol/public wiring; E2.9 below independently authorizes and completes one
  genuine-signer native self-transfer. Its scope is not permission for new tests.
  ERC20 identity/behavior, confirmation policy and independent merchant/B2B
  acceptance remain separate gates; neither matched evidence nor a hash is payment.
- Standard CLI bootstrap still loads `.env`; use the guide's explicit-dependency
  read-only path for credential-isolated live reads. Do not silently change CLI
  startup or wallet/default behavior as part of this batch.

## E2.5 completed — protected EOA first submission (internal injected scope)

- Goal: implement the next actual submission boundary, not another evidence model.
  Reuse E1 exact EIP1559 construction and the existing v2 store's irreversible
  write-before-callback barrier. No second journal, new schema or storage migration.
- Scope: one internal wallet-provider adapter accepting explicit original request,
  bound public action, exact nonce/gas/fee payment input, a compatible execution
  store, and injected standard-shaped signer/transport methods. No wallet/env
  loading, RPC URL selection, public exports, default-provider registration or
  network/default activation. Test doubles return synthetic signed-byte fixtures;
  no private key or actual signing/network operation is used by this batch.
- Capture inputs and dependency methods before awaits. Reject unsupported/mixed
  capability, non-EOA or mismatched request/action/sender before callbacks. Under
  the existing durable barrier, check chain, empty sender code, pending nonce,
  worst-case native balance, signer identity and exact signed EIP1559 bytes/sender.
  Recheck chain before a single raw broadcast; require the acknowledged hash to
  match the locally decoded hash. Never populate, poll, retry or substitute fees.
- Reuse store failure semantics: callback failure leaves unknown/non-resubmittable,
  even for signing/preflight failure. No new signed-hash persistence protocol is
  silently added: if broadcast throws or returns an inconsistent hash, the current
  store can remain unknown without a hash. Document this manual-stop limitation;
  do not call it complete uncertain-broadcast recovery or production write readiness.
- Expected files: new internal provider adapter and focused tests; existing plan,
  state, README/live-test guide and a separate E2.5 validation receipt/catalog report.
  Existing unsigned/read-only implementations and archived evidence stay unchanged.
- Validation: focused adapter and retained unsigned/recovery tests, strict test
  types, then workspace tests/typecheck/build, relevant help and complete release
  gate, unchanged catalog, docs/whitespace and export/registry checks. Observable:
  one mock broadcast on success, zero callbacks for blocked original IDs, exact
  bytes/sender/hash matching and durable no-retry behavior across failure/reopen.
- Live test authorization from Stage A is consumed. No additional real RPC,
  credentials, signatures, funds, deployments, publish, commit or push in this batch.

### E2.5 acceptance — 2026-12-25

- 58 new adapter tests; focused227 including retained construction/unsigned/recovery
  tests. Native/ERC20 mock submission→same-ID complete evidence recovery passes.
  All7 test-bearing packages1,633 tests, no skips. Strict new-test types, workspace
  typecheck/build, source help and built export/schema/registry checks passed.
- Full four-stage release gate passed: scripts135, local tarball/standalone/install
  proof, tools160, CLI374. Original catalog v2 remains30/30, zero network/transactions.
  Counts overlap; none is a real-model or chain-payment acceptance rate.
- All18 E2.4 implementation/toolchain digests unchanged; historical settlement model,
  original catalog/driver, lockfile and Stage A live report unchanged. No schema,
  dependency, public export, registry/default or package-version change.
- [Adapter scope and trust limits](./docs/37-readonly-recovery-and-live-validation.md#e25受保护eoa首次提交适配内部未注册),
  [validation receipt](./docs/evidence/evm-capability/2026-12-25-e25-submission-validation.json)
  and [retained-catalog report](./docs/evidence/evm-capability/2026-12-25-e25-submission-workflow-v2.json).
  No real RPC, private key or actual signing, funds, deployments, commit/push/release.
- Next: connect the internal adapter to an explicit public workflow and trusted
  signer/transport without default-chain changes; review the minimum durable-hash
  recovery requirement before any new storage protocol/major architecture decision.
  Do not silently add a schema or claim unknown-without-hash can auto-recover.

## E2.6 — explicit transport and durable-hash decision (2026-12-25)

- Goal: replace the opaque transport trust assumption with an internal HTTP adapter
  for the existing protected EOA submission path. Do not expose a public write
  entrypoint while ambiguous broadcasts can lose their original signed hash.
- Assumptions: explicit trusted HTTPS endpoint and explicit fetch injection; no
  defaults, credentials, actual signing or network in this batch. The caller still
  independently enforces operator/account/asset/fee authority.
- Implementation: new `evm-payment-transport.ts` implementing the existing
  `EvmPaymentTransport`, not another workflow runtime. Fresh `eth_chainId` on every
  network check, pending code/nonce/balance reads, one `eth_sendRawTransaction` per
  explicit broadcast call. Exact request/response ID, strict result validation,
  deadline, redirects refused, no SDK discovery/population/wait/poll/retry.
- Files: the internal transport plus focused transport/submission integration
  tests; this plan, README/state, live-validation guide and a separate E2.6
  validation receipt. Existing journal/schema/defaults/exports stay unchanged.
- Milestones: mock wire tests and durable-store integration; explicit minimal
  durable-before-broadcast hash proposal with compatibility/crash semantics;
  focused tests and strict test types, workspace tests/typecheck/build, release
  gate, docs links/whitespace and registry/export checks.
- Observable result: every external call follows the existing flushed barrier;
  native/token fixtures send the exact signed bytes once, and HTTP/JSON/RPC errors
  neither retry nor leak endpoint/body/signature. Unknown still forbids resubmit.
- Decision gate: current v2 loader forbids a hash in `submitting`. Changing this
  invariant or adding an adapter protocol requires specific owner approval before
  implementation; do not encode a pre-broadcast record as submitted/unknown to
  evade negotiation. No automatic migration or signed-byte persistence proposed.
- Not in scope: public write registration, wallet loading, real signer tests,
  RPC probes, deployments, funds, commits, pushes or releases.
- Status at E2.6 checkpoint: complete for transport and proposal only; protocol
  approval and implementation were then pending. E2.7 below supersedes that
  decision state; public write integration and live acceptance remain incomplete.

### E2.6 acceptance — 2026-12-25

- 46 new transport/wire/integration tests; focused201 includes retained submission,
  read-only HTTP and recovery tests. Workspace1,679 tests across7 packages, no skips.
  Strict new-test types, typecheck/build/help, built exports/registry and full
  unskipped release gate passed (scripts135, local package proof, tools160, CLI374).
- Original catalog v2 remains30/30, zero network attempts/real transactions.
  All26 retained source/toolchain/historical digests match, including E2.5, store
  contracts, catalog/model, lockfile and Stage A live report. No dependencies,
  schema, default/registry, public export or version changed. Counts overlap and
  are not live-payment or real-model acceptance rates.
- [Transport scope and pending protocol](./docs/37-readonly-recovery-and-live-validation.md#e26-http-transport-and-hash-proposal),
  [validation receipt](./docs/evidence/evm-capability/2026-12-25-e26-transport-validation.json)
  and [retained catalog](./docs/evidence/evm-capability/2026-12-25-e26-transport-workflow-v2.json).
- The E2.6 next-step proposal, subsequently approved and implemented in E2.7:
  v3 only for explicit new payment requests,
  same store/locks, signed hash flushed before broadcast, no v1/v2 migration or
  signed-byte persistence, and original-hash read-only recovery with no resubmit.
  Actual signer/funds validation remains separately authorized.

## E2.7 — approved v3 durable signed-hash protocol (2026-12-25)

- Authorization: owner explicitly approved the E2.6 proposal. This permits the
  opt-in storage/submission protocol only, not wallet access, real signing, RPC,
  funds, deployments, default changes, commit/push or release.
- Goal: on an explicitly new v3 payment, flush the validated signed hash before
  broadcasting and preserve it on timeout, inconsistent acknowledgment or crash.
  Reuse the same journal, locks, action binding and read-only recovery runtime.
- API choice: keep `createRequest` allocation at v2. Add explicitly negotiated
  `createSignedHashRequest` and `executeWithSignedHash` with a scoped one-shot hash
  persistence callback. Existing adapters and v1/v2 records are not upgraded.
  Generic/low-level submission must refuse v3 before external callbacks.
- Files: core store/contracts, v3 negotiation in read-only recovery/reconcile,
  v3 evidence projection; existing internal payment adapter via an explicit
  `signedHashBeforeBroadcast:true` opt-in; SDK/tool type exports; focused core,
  provider and CLI/SDK/MCP tests, current docs and separate E2.7 evidence.
- Milestones: reserve/load v3 and preserve v1/v2 invariants; shared durable barrier
  and immutable hash commit with callback lifetime/race/failure handling; wire
  exact-byte EOA adapter; original-hash read-only recovery across interfaces.
- Validation: focused and strict test types; real isolated store/process-crash,
  same-ID concurrency, flush/rename/final-write failures, missing or conflicting
  hash, mutation, legacy/custom-adapter refusal and retained unsigned tests; full
  workspace tests/typecheck/build/help, unchanged catalog and unskipped release
  gate, docs links/whitespace and registry/default/export checks.
- Observable: at broadcast time a reopened store sees v3 `submitting + txHash`;
  errors/crash preserve that hash; recovery queries only that original chain/hash;
  no signature bytes are persisted and no error, not-found, lock or old identity
  authorizes resubmission. Pre-hash failure may still require manual stop.
- Non-goals: public OS write registration, private-key/signer creation, merchant
  verification/finality/B2B authority, automatic retry/migration or a second store.
- Status: complete for the approved internal protocol and scoped local acceptance.

### E2.7 acceptance — 2026-12-25

- 68 new tests (core37/provider27/CLI4), focused295, strict new-test types and
  workspace1,747 across7 packages (no skips) passed, plus typecheck/build/help and
  built exports/schema/default/registry checks. Counts overlap, not chain/model tasks.
- Full unskipped four-stage release gate passed: scripts135, local tarball/
  standalone/clean-install/SDK+MCP proof, tools160, CLI378. The first run failed
  two unchanged timing/cleanup cases; isolated13/13 and the unchanged full rerun
  passed. No timeout/assertion loosening or skip; root cause remains unproven.
- Retained catalog v2 remains30/30 with zero network/real transactions. All24
  retained digests match; eight approved runtime/type files changed, five new
  tests/fixtures were added. Historical reports/catalog/lockfile stay unchanged.
- [Protocol](./docs/37-readonly-recovery-and-live-validation.md#e27-durable-signed-hash-protocol),
  [validation receipt](./docs/evidence/evm-capability/2026-12-25-e27-signed-hash-validation.json)
  and [retained catalog](./docs/evidence/evm-capability/2026-12-25-e27-signed-hash-workflow-v2.json).
- At this checkpoint, public target-OS workflow/trusted-signer wiring was next;
  E2.8 below completes the explicit host-injection boundary using this store.
  No repeat v3 protocol approval is needed; genuine journal/RPC, wallet/signing
  integration and test payment authorization must still be scoped separately.

## E2.8 — explicit public EVM workflow and host authorization (2026-12-25)

- Goal: expose new-request reservation/unsigned preview and original-ID submission
  through CLI/SDK/MCP on the existing v3 store, without opening implicit writes.
- Assumptions: only the explicit OS candidate tuple, direct EOA/native fees and
  native/ERC20 goals. Existing wallets, registry/defaults and v1/v2 stay unchanged.
  Public preview is not a fee reservation or payment authorization. Only the first
  submission binds its exact unsigned bytes through the action fingerprint.
- Public boundary: `createEvmPaymentWorkflow` uses an explicitly supplied store.
  Broadcast additionally requires host-injected signer, single-attempt transport
  and an authorizer that explicitly approves the exact original request/unsigned
  transaction. Tool/CLI JSON cannot inject those dependencies or an approval flag.
  No private-key flags, wallet loading, `.env` loading, secret persistence or RPC
  fallback is added. Existing default-context dotenv behavior is not relabeled.
- Files: one wallet-provider orchestration module and existing submission adapter;
  provider exports; shared tool context/catalog/strict input schemas, thin CLI
  commands and SDK exports; focused provider and CLI/SDK/MCP tests; current docs
  and an independent E2.8 receipt. No new journal schema or payment runtime.
- Milestones: validate explicit inputs before reservation; preview with zero
  signer/RPC; authorizer inside the existing irreversible lock/barrier before any
  signer/transport callback; await signed-hash persistence before one broadcast;
  original-ID recovery with replay refusal; default broadcast fails closed.
- Validation: native/ERC20 success and fault paths, denied/missing/throwing/mutating
  authorizer, context/store/method mutation, unknown/locked/legacy/unsigned IDs,
  concurrent submissions and input/schema rejection. Strict test types, focused
  regressions, full workspace typecheck/test/build/help, unchanged catalog and
  full unskipped local release gate, docs links and scoped whitespace/hash checks.
- Observable: all interfaces return the same JSON-safe preview/submission data;
  default setup cannot sign/broadcast. An explicitly configured mock host observes
  durable submitting before authorization and durable original hash at broadcast.
  No result verifies operator/B2B authority, assets, finality or merchant payment.
- Authorization: implementation and isolated tests only. No genuine journal/key/
  wallet access, live RPC/signing/funds, deployment/default migration, commit,
  push or release. New real-chain operations require separately bounded approval.
- Status: complete for scoped local acceptance. New tests50/focused222, strict
  new-test types, workspace1,797 (no skips), typecheck/build/help, source/built CLI
  probes and full unskipped release gate passed (scripts135, links103, local package
  proof, tools160, CLI389). Catalog v2 remains30/30; all34 retained digests match.
  [Validation receipt](./docs/evidence/evm-capability/2026-12-25-e28-public-workflow-validation.json).
  No live signer/RPC/payment or B2B acceptance is implied.

## Authorized OS account read-only preflight — 2026-12-25

- Goal: inspect the previously recorded public test account on the explicit OS
  candidate before proposing any signer/funding/payment operation. This is not a
  new payment implementation or permission to enter Stage C.
- Authorization: owner approved one run, at most five RPC requests, after checking
  official network information. Fixed chain8022833 and account
  `0x523226698d86a8696D90C1fbfd3DFFfeBA5ccD28`; chain ID twice, code, pending nonce
  and balance once each. No retries, fallback, alternate account or endpoint.
- Implementation: temporary guarded harness reuses the existing explicit HTTP
  transport; exact ordered method/parameter allowlist and one-run claim. Empty
  environment/isolated HOME, no CLI bootstrap, dotenv, wallet or original journal.
- Files: new independent account report/validation receipt under
  `docs/evidence/network-readonly/`; README, PROJECT_STATE, this plan, evidence index
  and the live-test guide. Runtime, registry/defaults and historical evidence stay unchanged.
- Milestones: verify documented chain/RPC; test the harness using mocked responses;
  execute the authorized reads once, stopping on any mismatch/error; save observed
  results and remaining gates. Pending state is not a block-pinned consistent snapshot.
- Validation: mock success/wrong-chain/non-EOA/malformed/error/budget controls,
  exact real request count/parameters, retained source/evidence digests, doc links,
  release-document assertions and whitespace. No signing/funding/payment test.
- Status: complete. Exactly five approved reads succeeded; chain8022833 matched
  before/after, pending code empty, nonce0, balance `48049523753175200` wei
  (`0.048049523753175200` test ETH). Balance is not a fee estimate or signer proof.
  [Live account report](./docs/evidence/network-readonly/2026-12-25-e28-os-account-preflight.json)
  and [validation](./docs/evidence/network-readonly/2026-12-25-e28-os-account-preflight-validation.json).
  All five reads are consumed; no repeat/funding/signing/payment is authorized.
- Execution-order caveat: official-page lookup attempts began before RPC, but
  durable successful page verification was captured afterward. The page matches
  the pinned target; report metadata was corrected to the actual timing, with all
  RPC observations/timestamps unchanged. This is recorded, not claimed as a
  successfully completed pre-RPC documentation gate.

## E2.9 — authorized OS single self-transfer (2026-12-25)

- Goal: exercise the existing public v3 workflow with a genuine test signer and
  recover its original hash; this is not merchant, ERC20 or B2B acceptance.
- Owner-approved scope: chain8022833 at the pinned OS RPC, sender and recipient
  `0x523226698d86a8696D90C1fbfd3DFFfeBA5ccD28`, native value
  `1000000000000` wei (0.000001 ETH), gas exposure at most `100000000000000`
  wei (0.0001 ETH). One signed transaction, at most one broadcast; no retry,
  fallback, repricing, replacement identity, bridging or deployment.
- Assumptions: the existing Sepolia test-key field, selected alone without dotenv
  or full-file loading, matches the approved account. No other secret is selected,
  logged or persisted. Missing/mismatching credentials stop before chain writes.
- Milestones: (1) save successful official chain/RPC verification before any RPC;
  (2) offline host-boundary tests; (3) exact account and fresh pending/fee/gas
  preflight; (4) reserve a new v3 ID in durable isolated local validation storage,
  exact frozen-preview authorization and protected submission; (5) original-ID
  read-only evidence/replay refusal, then independent report and doc checks.
- Bounded RPC budget: at most21 requests total (20 reads + one broadcast), with
  seven preparation reads, existing workflow checks (five reads + one broadcast)
  and one bounded eight-read receipt/envelope bookend snapshot. No receipt polling.
  Stop on mismatch/error; unknown submission permits only original-hash reads.
- Host constraints: fee selection from observed latest base fee/gas price, explicit
  type2/no calldata/no paymaster, estimate plus20% gas headroom; refuse any budget
  excess, stale nonce, nonempty sender code, wrong network/signer or low balance.
  Keep permanent one-run claim, durable journal and original signed hash; never
  clear locks or retain raw signed bytes. Normal dotenv guard remains active.
- Files: temporary narrowly scoped host/tests and successful official-page capture;
  independent live report/validation under docs/evidence/evm-capability; this plan,
  README, PROJECT_STATE, docs/evidence indexes, roadmap and public-workflow/live-validation guides.
  No application/runtime/dependency/default/registry changes are planned.
- Validation: mocked host policy, wrong-chain/account/fees/replay/unknown controls,
  current workflow/recovery regressions, report/source-digest/secret hygiene,
  release-document assertions and link/whitespace checks. If runtime changes become
  necessary, stop live work and widen the implementation/test plan first.
- Observable success: exactly one matching local/RPC hash and a consistent bounded
  inclusion observation, with payment/authority/asset verification false, finality
  not-assessed and resubmission forbidden. Failure remains accurately reported.
- Status: scoped live run completed at 2026-12-25T15:31:21Z. Exactly21 RPC
  requests (20 reads + one broadcast), one exact-preview authorization and one
  signature. Original hash matched acknowledgment and receipt/envelope bookends;
  block823524 included-success. Self-transfer was explicitly identified, not
  merchant settlement. Actual gas21000, fee `3419293500000` wei
  (0.0000034192935 ETH), below the approved ceiling.
- Same-ID replay was refused with no further signature/RPC. A fresh process read
  the same durable journal/hash without account-key access or RPC and changed no
  journal file. The one-run claim and isolated journal are retained; do not rerun
  the temporary host or change storage roots to bypass it.
- [Live report](./docs/evidence/evm-capability/2026-12-25-e29-os-self-transfer.json)
  and [validation](./docs/evidence/evm-capability/2026-12-25-e29-os-self-transfer-validation.json).
  This one-transfer grant is consumed. No ERC20, deployment, merchant/B2B,
  finality, real-model benchmark, commit/push or release acceptance is implied.
- Local acceptance: host39 + current workflow/recovery197, release scripts135
  and links103 passed, no skips. All695 retained source/historical files match
  (the696th is the intentionally updated current evidence index). No runtime
  code changed; the full workspace/release gates remain the earlier E2.8 baseline.
- Remaining E2: trustworthy recipient/token identity and a selected, evidenced
  network confirmation policy; then separately authorized non-self native/ERC20
  validation. Live unknown/revert/crash fault injection is not covered by this
  happy-path run. Preserve false verification flags until their own gates pass.

## E2.10 — host-pinned payment policy and testnet inclusion policy (2026-12-26)

- Goal: make the existing host-authorized v3 path enforce a reusable exact policy,
  and assess the same policy through original-ID recovery. No new journal/runtime,
  chain default, environment loader, token registry or payment-verified terminal.
- Trust: only host dependencies select policy; agent/CLI/MCP JSON cannot inject it.
  Pin policy ID, original request ID, chain8022833, sender, distinct recipient,
  exact amount, native or ERC20 address/decimals/runtime-code hash, and gas ceiling.
  Capture/freeze configuration before awaits. Policy matching is not enterprise
  authority, token semantics, merchant identity or original-policy authentication.
- Submission: check policy before reservation/attempt; retain exact host approval
  inside the durable barrier. Bind policy digest into preview/approval fingerprint.
  For opted-in ERC20, read pending token code once after ordinary account preflight
  and compare its standard EVM code hash before signing. Code change/missing code
  stops conservatively; never upgrades unknown or permits retry. No proxy/storage/
  balance semantics are inferred from a runtime pin.
- Recovery: opt-in policy assessment on the existing recovery result, no extra RPC.
  Only explicit testnet-inclusion-only mode is supported. Require matched original
  request and complete receipt/envelope bookends with canonical inclusion and
  matched native/token evidence. Default outputs stay unchanged; finality and all
  verified flags remain false. Unsupported finality/confirmation settings reject.
  The assessment names the current host policy, not proof of policy at submission.
- Files: one core policy module plus recovery/types/exports; existing EVM workflow/
  submission and exports; existing tool context/factories/recovery wiring and SDK
  exports; focused core/provider/CLI-SDK-MCP tests; docs39, packaged README, current entrypoint docs,
  an independent validation receipt. No new input flags, dependency or schema.
- Milestones: strict validated/frozen policy; start/run/preview/fee/code-pin gates;
  same-ID recovery assessment; interface parity; broad regression/build/release
  acceptance; source/history/secret hygiene and documentation.
- Validation: malformed and injected policies, wrong chain/sender/recipient/amount/
  token/decimals/fees, zero/self transfers, configuration mutation and race checks,
  code-pin mismatch before sign, denied/lost-ack/replay paths, local-only vs complete
  recovery, no finality promotion, CLI/SDK/MCP parity and default compatibility.
  Run focused checks, workspace typecheck/test/build/help and full unskipped local
  release gate because this changes public interfaces/shared execution behavior.
- Authorization: implementation and isolated mock tests, plus public documentation
  research only. No account-key/wallet/journal access, live RPC/signing/funds,
  deployment, paid models, package upgrade, commit/push/release. All E2.9 grants
  remain consumed; retain its report/journal/claim unchanged.
- Observable: an opted-in host policy blocks mismatches before signer/broadcast,
  and recovery reports only current-host-pin match and canonical testnet inclusion,
  never verified payment/asset/authority/finality or permission to resubmit.
- Status: local acceptance passed. New tests50 (core27/provider18/interface5),
  focused464, strict new-test types, workspace1,847 (7 packages, no skips),
  typecheck/build/help passed. Full unskipped release gate passed: scripts135,
  links104, tarball/standalone/offline clean-install/SDK/MCP proof, tools160,
  CLI394. Built SDK native/ERC20 policy probes passed with network denied;
  retained catalog v2 stays30/30, network/real transactions0. Counts overlap.
  [Policy scope](./docs/39-host-payment-policy.md) and
  [receipt](./docs/evidence/evm-capability/2026-12-26-e210-host-payment-policy-validation.json).
  Live recipient/ERC20 and finality/merchant/B2B acceptance remain open.

## E2.11 — explicit read-only EVM payment preflight (2026-12-26)

- Goal: make the existing payment path easier to operate before a non-retryable
  submission attempt. Add original-ID `check` to the same workflow and expose it
  as `workflow evm-check` / `workflowEvmCheckTool` through CLI/SDK/MCP.
- Assumptions: only new-request v3 reserved/prepared identities; explicit nonce,
  gas and fees remain required. Trusted host supplies a separate read-only
  transport; never infer read approval from submission dependencies or agent JSON.
- Scope: pending chain/EOA/nonce/native-balance checks, plus configured ERC20
  runtime-code pin, and closing chain check. No signer/authorizer/broadcast,
  journal mutations, reservation, fee estimation, token balance/semantics,
  merchant/identity/finality verification or default network/credential loading.
- Reuse the same pending preflight checks in the existing submission adapter;
  preserve its exact authorizer/barrier/callback order. Successful checks are
  advisory snapshots, not locks, fee reservations or permission to broadcast;
  actual submission repeats checks. Post-attempt IDs go to read-only recovery.
- Files: provider EVM workflow/submission and a small shared read-check helper;
  tool context/factories/registration, MCP strict input schema, CLI wiring/SDK
  exports; provider and interface tests; existing usage guides/current entrypoints
  and one independent local validation receipt. No new dependency/schema/version.
- Milestones: shared checks preserving old submission behavior; explicit workflow
  check and strict tool/CLI surfaces; rejection/mutation/read-order/no-write
  regression; focused tests then one final full workspace/release gate.
- Validation: native/token success, wrong chain/bookend/code/nonce/balance,
  malformed/throwing transport, policy/fee mismatch before RPC, attempted or locked
  identities, no implicit read fallback, strict input injection, signer/authorizer
  never called, journal byte preservation, fresh submission after check, source
  and built interface parity. Typecheck/test/build/help and unskipped release gate.
- Authorization: development and isolated mock tests only. No live RPC, account
  key/wallet/E2.9 journal access, genuine signing, funds, deployments, paid models,
  package upgrades, commit/push/release. Further live parameters need owner input.
- Observable: a host can explicitly read-check the original payment without
  consuming its durable attempt; a failed check leaves its journal unchanged.
- Status: local acceptance passed. New tests38 (provider29/interface9), focused240
  plus two supplemental HTTP wire cases, strict new-test types, workspace1,885
  (7 packages, no skips), typecheck/build/help passed. Full unskipped gate:
  scripts135, links104, tarball/standalone/offline install/SDK/MCP/relay proof,
  tools160, CLI403. Built SDK checks pass with network denied; catalog v2 stays
  30/30, network/real transactions0. Counts overlap, not live/model acceptance.
  First workspace run exposed one stale62-tool count; corrected to63 with the
  explicit new tool still asserted. No assertions/timeouts weakened.
  [Usage](./docs/38-public-evm-payment-workflow.md#e211-explicit-read-only-preflight-before-the-first-attempt)
  and [receipt](./docs/evidence/evm-capability/2026-12-26-e211-readonly-preflight-validation.json).
  This unblocks preparation, not real-chain acceptance/release. Recipient/ERC20,
  merchant/B2B and paid real-host/model gates remain open; no new live authority.

## Authorization and preserved boundaries

- Direction approval is not permission for new credentials, signing/authorization
  issuance, funds, deployments, paid models, customer data, dependency changes,
  migration, default-chain switches, publishing or pushes.
- Use testnets explicitly. Existing local config has a mainnet default; a wallet
  named `main` is not proof of testnet selection. Reuse existing public test inputs,
  but never print/load the full ignored `.env` or decrypt wallets for a read probe.
- The E2.9 self-transfer and its21-request budget are consumed; no further
  reads, signature or transaction is authorized by that run. Preserve its journal.
- The one-off Sepolia→312 funding is completed; its authorization is consumed.
  The 312 Account + Hook deployment proposal remains paused and unapproved.
- Preserve `ERA_TESTNET_DEFI_NOT_VALIDATED` and `SESSION_KEY_NOT_SUPPORTED`.
- Protected native/token workflow guarantees do not cover low-level send,
  funding, DeFi or future offchain payment authorizations.
- Production reconcile still reports `paymentVerified:false`,
  `finality:'not-assessed'`, `resubmissionAllowed:false`.
- Owner-side revocation/rotation of the previously identified remote credential
  remains to be confirmed; do not reproduce it in documentation or commits.
- x402 is a candidate adapter, not the entire B2B model or a blocker for
  independent core work. Prividium integration is driven by an actual environment.

## Default restart checks

- doc-only changes: `pnpm docs:check-links` and `git diff --check`
- release-document assertions: `pnpm test:release-scripts`
- machine-contract, public-shell, or packaged-surface changes:
  `pnpm validate:release`
- hosted-approval behavior changes:
  `pnpm validate:rc`

Run focused checks during implementation, then the required milestone gate once.
Keep historical evidence immutable; do not alter old catalogs or lower expected
results to make a new batch pass.

## E2.12 — one-shot native recipient test (2026-12-26)

- Goal: exercise E2.10 exact host pins and E2.11 read-only check on the existing
  public workflow, then one non-self native testnet payment and original-ID recovery.
- Authorization: user supplied recipient
  `0xE2f4a51246EFa6e9eDE0E8Ac55aE036F34B0DDbf` and requested the test after the
  stated budget. Sender `0x523226698d86a8696D90C1fbfd3DFFfeBA5ccD28`,
  candidate8022833 only; exact0.000001ETH, maximum gas exposure0.0001ETH.
  At most32 read RPC,1 signature,1 broadcast; no polling/retry/deployment.
  Select only the existing exact test-key field; no full dotenv/environment
  loading, no secret export, no E2.9 journal access. No commit/push/release.
- Assumptions: user-provided recipient is a test address, not authenticated
  merchant ownership. Verify checksum and pending empty code before payment.
  Fresh official target check and chain/account/fee/gas checks must pass.
- Files: temporary bounded host/tests; this plan, PROJECT_STATE/README and
  current workflow/evidence indexes; new sanitized evidence JSON only.
  No application/schema/dependency/default-chain change is planned.
- Milestones: snapshot existing files; verify official target and test bounded
  host with isolated mocks; claim a fresh immutable one-run ID; preflight;
  sign/broadcast at most once; one original-hash evidence collection; retain
  encrypted journal and claim; document the actual result even if uncertain.
- Validation: focused current workflow/policy/check tests, bounded host tests,
  post-run docs/link/diff checks, digest preservation and sanitized evidence.
- Expected observable result: exact recipient/value/policy, durable hash before
  broadcast, read-only canonical inclusion observation if available, safe replay
  refusal. No merchant fulfillment, L1 finality, ERC20 or B2B acceptance claim.
- Status: one live run completed, included-success at block825245. Exact recipient
  received0.000001ETH; actual fee0.00000336313215ETH. Thirty read RPC, one
  signature/broadcast; no retries. Host policy/current-inclusion assessment,
  E2.11 original-ID check, durable hash, same-ID recovery/replay refusal passed.
  Separate-process local recovery read no account credential/RPC and preserved
  journal files. Live grant is consumed, including its unused read allowance.
  [Live report](./docs/evidence/evm-capability/2026-12-26-e212-os-native-recipient.json)
  and [validation](./docs/evidence/evm-capability/2026-12-26-e212-os-native-recipient-validation.json).
  Post-run scripts135/links104 passed, no skips; application source unchanged.

## E2.13 — productize the OS payment user path (locally accepted, 2026-12-26)

- Approved scope: supervised native OS testnet payments first; ERC20 and abnormal
  live acceptance next. No AA/bridge expansion, token deployment or new runtime.
- Owner approved dedicated test EOA + independently password-encrypted ethers JSON
  Keystore + exact per-payment terminal approval. Reuse storage root/metadata and
  v3 execution/recovery; do not reuse the colocated master key for new OS secrets.
- Assumptions: trusted local operator host, small test funds, no same-user/root
  malware protection or chain-restricted EOA claims. No credential migration,
  dependency/version change, real key access, chain RPC, signing with real funds,
  commit/push/release or access to retained E2.9/E2.12 journals is authorized.
- Milestone 1: hidden TTY-only import/password confirmation, exclusive durable
  Keystore creation, checked owner/permissions/paths, no password persistence or
  private-key argv/env/JSON. Existing wallet commands remain unchanged.
- Milestone 2: explicit operator-selected non-secret config/policy through the
  existing evm-start/check/run commands. New path skips dotenv entirely. Native
  only; no default signer/RPC, MCP self-approval, --yes or fallback discovery.
- Milestone 3: preview + pending checks, exact review, operator approval and short
  password unlock BEFORE the submission barrier; wrong password/refusal/mismatch
  leaves the request unattempted. Recheck exact approval inside the existing
  durable barrier; persist signed hash before the only send. No automatic retry.
- Milestone 4: same-config local/or explicitly read-only original-ID recovery,
  no unlock/sign/send. No journal/schema migration or automatic inclusion wait.
- Likely files: CLI workflow wiring, CLI dotenv timing, focused operator/config/
  Keystore/terminal helpers and tests; named exports of existing persistence and
  read-only evidence helpers; README, state, roadmap and operator runbook.
- Validation: synthetic keys only in isolated temporary storage; test secret
  redaction, TTY/argv refusal, incorrect password, permissions/symlinks, approval
  tampering/cancellation, lost acknowledgment, original-ID recovery and replay
  refusal. Run focused tests/types first, then workspace typecheck/tests/build,
  help, docs checks and full unskipped local release gate.
- Expected observable result: a packaged native OS operator path without a custom
  temporary host. All verified flags/finality limitations remain unchanged. This
  is local product validation, not new live-chain, ERC20 or B2B acceptance.
- Validation checkpoint: focused50 plus two packaged synthetic paths and real-PTY
  no-echo check passed; workspace1,936 passed. Initial release CLI run had five
  startup/service timeouts with 16 available CPUs; all40 tests in the five
  affected files pass at file-concurrency4. Cap CLI test-file concurrency at4,
  retaining all assertions, per-case concurrent-worker tests, KDF parameters and
  original deadlines. Add structured/redacted signer argv-refusal coverage.
- Status: local acceptance passed:52 new tests (focused50 + packaged2), strict
  test types, workspace typecheck/build, initial workspace1,936 and final full
  unskipped release gate (CLI446/tools160/scripts135) passed. Real-PTY synthetic
  import confirms no echo/mode restoration. Counts overlap; the final CLI gate
  includes the supplementary owner check absent from the earlier workspace run.
- [Operator runbook](./docs/40-os-payment-operator.md) and
  [receipt](./docs/evidence/evm-capability/2026-12-26-e213-os-operator-keystore-validation.json). No real key/RPC/funds, deployment, migration or release.

## E2.14 — ERC20 / abnormal-recovery acceptance (next, local preparation only)

- Goal: extend the now-reproducible supervised path only after explicitly checking
  token identity, decimals/runtime/proxy behavior and payment/recovery semantics.
  Do not assume USDC/USDT deployment on OS, deploy a substitute or enable token
  signing in the native-only operator config without that acceptance.
- Likely files: existing provider EVM payment/asset-policy/evidence fixtures,
  CLI operator config/review tests, docs/40 and a bounded asset-validation receipt.
- First: inventory candidate public asset evidence without credentials; distinguish
  issuer identity, proxy implementation and mock assets. No invented addresses.
- Then: deterministic offline cases for token runtime mismatch, failed/nonstandard
  transfer evidence, changed pending state, interrupted/lost acknowledgment,
  original-ID recovery and replay refusal; keep unsupported assets fail-closed.
- Only after that, define exact account/recipient/asset/amount/fee/read budget for
  separate approval before any genuine RPC/signature/payment. No default token
  deployment or reuse of the consumed E2.9/E2.12 grants.
- Exit observation: approved token payment evidence and original-ID recovery,
  with unresolved merchant/economic/finality/B2B claims still explicit. No claim
  that passing local tests authorizes or replaces the separate live acceptance.

## E2.13 follow-up — interface, MCP and Skills review (2026-12-26)

- **Goal:** review the current CLI, public SDK, standard-tool catalog, MCP and
  repository Skills against the supervised OS native-payment contract. Fix
  evidenced narrow inconsistencies; do not broaden signing or approval authority.
- **Assumptions:** existing working-tree changes are the baseline; package version
  stays 1.1.0; installed plugin caches are not the repository source of truth.
  No real credentials, RPC, transaction, deployment or installation changes.
- **Affected surfaces:** CLI command wiring/help; SDK exports; agent-tools catalog,
  execution/context forwarding; MCP schemas/descriptions/annotations/errors;
  skills and plugin packaging; related tests and current-state documentation.
- **Milestones:** (1) inventory and contract review, (2) targeted fixes with
  executable regression coverage, (3) broader type/test/build/release checks,
  (4) review evidence and explicit remaining capability boundaries.
- **Validation:** start with affected tests, then typecheck, workspace tests,
  build and full release gate sequentially. Use isolated storage, mock transports
  and synthetic fixtures only. Retain the local dotenv guard and test concurrency
  limit. Check skill frontmatter/links and actual packaged SDK/MCP discovery.
- **Observable outcome:** tool/schema/catalog parity is checked; host-only policy,
  signer and recovery dependencies remain out of Agent JSON; Skills distinguish
  unreleased OS operator capability from legacy Era behavior and incomplete B2B
  acceptance. Findings and unresolved limits are recorded rather than hidden.
- **Review update:** default lifecycle-tool redaction omitted the newer local
  execution private-key field. A response-only fix now matches the CLI pattern;
  synthetic SDK/MCP tests also check non-mutation and redacted restore responses.
  Legacy explicit sensitive export/raw session-request secrets require a
  separately approved host-controlled MCP least-privilege compatibility policy.
  Published SDK declarations and Agent Pay business tool coverage remain open.
- **Status:** complete for this bounded review. Nine new regression cases,
  workspace typecheck/strict new-test types,1,946 workspace tests, build and the
  full unskipped release gate passed. Initial full-test failure was a stale CLI
  metadata expectation and was corrected to the explicit operator-config path;
  no timeout/assertion weakening. Default secret redaction is fixed, not a claim
  that the legacy MCP catalog is safe for untrusted agents. Remaining profile,
  type publishing and business-tool decisions are recorded in
  [the review](./docs/41-interface-mcp-skills-review.md).
