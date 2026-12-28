# zk-agent-cli Project State

## Snapshot

- updated: `2026-12-28`
- branch: `feat/workflow-execution-v2`
- current stable release: `1.1.0`

- package stage: `2.0.0-beta.2`
- candidate publication: `unpublished`
- next planned product line: `2.0.0` stable target; 2.0.0-beta.1 is published as the supervised developer beta
- npm readback: on2026-12-28 E2.34 observed beta2.0.0-beta.1, latest1.1.0, rc0.1.0-rc.9 after a publication2FA rejection; beta.2 exact-version HTTP404. Historical beta.1 byte identity remains E2.25 evidence.
- current focus: E2.32 beta.2 local acceptance is complete and E2.34 source
  `0d6a20a` is committed, pushed and remote-SHA verified; beta.2 remains unpublished
  after one npm publish rejected E403 (publication2FA required). All four prior
  release stages passed without skips:
  185 script,160 tool and532 CLI tests, workspace typecheck/build,13 synthetic
  real-PTY cases. The exact retained tarball passed independent offline CLI/SDK/
  MCP use and104 strict declarations. Extra consumer acceptance passed separately
  after correcting a declaration-path heuristic; failed attempts remain recorded.
  E2.30 business modules remain private; operator/supplier work stays on2.1.
  No new host/model, live, mainnet, merchant or enterprise acceptance. E2.25 is
  still the public beta. E2.34 registry readback is current; no new chain/model
  acceptance. E2.22 authority is spent.
- target: ZKsync enterprise Agent CLI, confirmed by the owner on2026-12-27;
  supervised ZKsync approval/payment/recovery first, B2B Agent Payment as the
  business mainline. Enterprise is an audience/goal, not current production status.
  Polygon is a task-quality reference; no next-beta feature-parity expansion.
- latest bounded live acceptance: E2.22 native/ERC20 Keystore/TTY normal and injected-ACK recovery;
  E2.17 test-token deployment/payment remains the original asset baseline;
  E2.19 adds terminal-error preservation and real-PTY acceptance to E2.14.
  E2.16 stopped-run history and
  E2.12 native-payment baseline are retained, not overwritten
- chain use: testnet-only; no mainnet write or production-funds acceptance
- direction: ADR-0002 option B Accepted on 2026-12-25; no repeat direction vote needed

## E2.34 source delivered; npm rejected publication2FA — 2026-12-28

- Source checkpoint `0d6a20a0a69f7a6be8ca3e8e221d5e09398e10cf` on
  `feat/workflow-execution-v2` was committed and pushed; independent remote-SHA
  readback matched BEFORE the actual npm attempt. No main/default/force push,
  history rewrite, hook bypass or credential/trust configuration change.
- Reviewed48 staged files: no introduced credential/machine-path flags; three
  unchanged historical path lines retained. Fresh32 focused release/Git/doc cases
  passed with no skips. Source705-input seal and exact archive remain unchanged.
- Refreshed npm identity succeeded as jerrygod. One exact-tarball beta/public
  publish with lifecycle scripts disabled was rejected E403: publication2FA is
  required. Identity success is not publish authority. No automatic retry.
- Direct registry readback after rejection: beta.2 HTTP404;
  beta2.0.0-beta.1/latest1.1.0/rc0.1.0-rc.9 unchanged. No registry install was run
  for the absent version. Owner-local interactive2FA is the remaining release
  blocker; do not send OTP/secrets in chat or disable account security.
- Initial Python readback hit local CA-chain verification; system curl succeeded
  with normal certificate verification. No TLS bypass, RPC, signing, model call,
  repack or plugin-cache change. E2.33 remains the earlier historical preflight.
- [Delivery receipt](./docs/evidence/evm-capability/2026-12-28-e234-source-delivery.json).

## E2.33 npm publication preflight blocked on authentication — 2026-12-28

- Owner approved the exact-artifact beta.2 release. Rechecked691663-byte/141-file
  archive SHA256/integrity,705 unchanged source inputs and seven permitted root
  documentation differences. Historical beta.1 archive remains unchanged.
- Fresh registry reads: beta2.0.0-beta.1, latest1.1.0, rc0.1.0-rc.9;
  beta.2 does not exist (E404). Neutral-directory npm identity check failed E401.
  Workspace identity side-check was rejected by the pnpm-only devEngines rule,
  not an additional authentication result. No project .npmrc was found/read.
- Exact-tarball npm dry-run passed with explicit beta/public and ignored scripts;
  saved npm11 metadata matched archive integrity/size/count. The external parser
  was corrected for npm's package-keyed JSON shape; no second dry-run or publish.
- No real publish/tag write, registry install, source commit/push, repack, RPC,
  signing, paid model call or credential-value inspection. Owner must log in locally outside
  the pnpm workspace; resume with fresh identity/tag/version checks, not blind retry.
- [Preflight receipt](./docs/evidence/evm-capability/2026-12-28-e233-npm-publication-preflight.json).

## E2.32 unpublished beta.2 exact-artifact local acceptance — 2026-12-27

- Prepared beta.2 using the supported unpublished command; public beta.1, stable
  latest1.1.0, historical receipts and original published tarball remain intact.
  No default/record migration, new rail, dependency or public B2B export.
- Fixed candidate release validation incorrectly treating the public beta as
  stable latest; six new positive/negative cases retain stable-promotion refusal.
  Current npm manual pins and skills now distinguish published and local builds;
  stale source-only/unreleased descriptions of existing beta features corrected.
- All four unmodified release commands passed without skips in a credential-free
  snapshot:185 script/160 tool/532 CLI cases. Workspace build/typecheck and13 actual
  POSIX PTY tests with synthetic credentials/RPC passed at original thresholds.
- Exact gate tarball:691663 bytes,141 files; SHA256
  `249a4faf5b78fadf24a427b6c6ca72831f3b1965d628c0778575303ddcefad99`.
  Supplementary independent offline install, aliases, SDK/MCP imports,104 strict
  declarations and actual read-only MCP calls/refusal/EOF passed. Entry hashes
  match a fresh identical-source build; no repack. Artifact/logs remain outside Git.
- The extra archive heuristic initially rejected packaged dist/types declarations.
  Corrected the external check, with two valid/seven rejection probes, and reran
  only supplemental acceptance in a fresh identical-source snapshot. This is
  separate-run evidence; the first outer runner is not falsely marked green.
  Two earlier preparatory runs were stopped before final source freeze.
- Both snapshots had unchanged-source seals, zero outer guard events and copied
  source/dependency/HOME cleanup. Public caches only, offline installs and disabled
  dependency lifecycle scripts; cooperative guard is not an OS sandbox or audit.
- [Receipt](./docs/evidence/evm-capability/2026-12-27-e232-beta2-local-candidate.json).
  Only root-doc/receipt closeout followed; package inputs and artifact unchanged.
  No new full non-CLI workspace run, real credentials, RPC/signing/broadcast,
  host/model benchmark, commit, push, npm release or cached-plugin installation.

## E2.31 enterprise CLI positioning and release scope — 2026-12-27

- Owner decision: ZKsync enterprise Agent CLI; not a Base-first generic multi-chain
  wallet platform. [Current scope and release blockers](./docs/45-post-beta-delivery-plan.md).
- Next planned candidate remains2.0.0-beta.2, not prepared or published. Preserve
  current OS testnet payments, Keystore/TTY, original-ID recovery and EraVM support.
  No default/record migration, SDK rewrite, new wallet-platform integration or
  mandatory ERC-4337/x402. Internal business modules/receipts are preserved.
- Enterprise positioning does not complete identity, organization controls,
  enforceable delegation, production settlement, merchant delivery or SLA gates.
  Operator business workflows and supplier reconciliation remain2.1 work.
- Validation:29 focused document/version tests; isolated cli-serial all8 stages
  passed, including179 script cases,532 CLI cases (zero skipped/cancelled),
  workspace typecheck/build/help and116-file links. Source remained unchanged
  during the run, outer guard events0, temporary source/dependencies/HOME removed.
  Reports remain outside Git. Only documentation closeout followed the run.
- This closes the previous full CLI gap without rewriting E2.30 evidence or
  changing assertions/timeouts. It is not a full workspace-test rerun or final
  frozen-tarball/installed-consumer/host-model/live acceptance. No runtime/test
  edits, dependency/version, real credentials, RPC/signing, push or publication.

## E2.30 internal trusted host approval record — 2026-12-27

- Internal [B2.C approval store](./docs/49-business-host-approval.md) separates
  explicit trusted-operator approve/revoke from read-only verifyApproval.
  One exact actual runtime review and bounded expiry per original business;
  immutable encrypted records, permanent deny marker and owner locks reuse core
  durable persistence. No second payment journal, new dependency or public export.
- Approval issuance requires original reservation and unused matching v3 request;
  submitting/unknown/locked cannot mint approval. Executor verification never
  prompts or issues approval. Existing pre-sign/pre-broadcast hooks enforce the
  current record; signed-hash/unknown and resubmission refusal remain intact.
- Validation:55 new approval cases and20 new composition cases; complete
  agent-pay270/provider-wallet647 suites passed. All1,783 non-CLI workspace cases,
  179 release-script tests, serial workspace typecheck/build, CLI help and116
  Markdown-file links passed. Exact assertions/deadlines and in-test races remain.
- Deviations: first focused run44/45 failed due to a guessed request-file path;
  its source seal also failed because test edits ran concurrently. Fixed before
  the next50+48 focused run passed with unchanged sources. Initial broad custom
  pnpm filtering accidentally included the root test script; core had two worker
  startup failures and one cancelled30-second case. All660 subsequently passed
  serially without test changes; sole root cause is not established.
- The later serial CLI run reported two existing relay timeout/expiry failures
  and one trusted MCP stdio failure. It was intentionally stopped during severe
  system-disk pressure (observed down to150MiB), not counted as full CLI coverage.
  No unrelated files/caches were deleted. A separate clean-snapshot recheck passed
  those3 selected cases at original thresholds, plus typecheck/build/help/links;
  **the full532-case CLI/release gate remains incomplete**, not green by selection.
- Final runtime-check snapshot source seal/cleanup passed; outer guards had zero
  rejects. Intentional guard negative probes use test-local logs; this is not a
  zero-attempt/OS-sandbox claim. Code hashes match the final validated snapshot;
  historical receipts/production sources are preserved. Only the prior provider
  composition test was extended. Documentation/receipt were finalized afterward.
  Post-closeout25 documentation tests,116-file links, diff/new-file whitespace
  and source/receipt hash checks passed.
  [Validation receipt](./docs/evidence/b2b/2026-12-27-e230-business-host-approval.json).
- No real dotenv/wallet/Keystore/journal, RPC, real signing/broadcast, paid model,
  commit/push or publication. Operator TTY/business entrypoints, independent
  supplier evidence/fulfillment/reconciliation and stable benchmarks remain open.

## E2.29 isolated regression and blocked-connection attribution — 2026-12-27

- [Repeatable local runner](./docs/48-isolated-regression.md): source-only snapshot,
  independent dependency copies, clean HOME/TMP/environment, cached exact pnpm,
  Node credential/TCP/TLS guard, safe process ancestry and fail-on-denial report.
  Source inventory/content seals and cleanup are checked; no shared storage override.
  This is cooperative POSIX regression tooling, not an OS sandbox.
- Reproduced default-RPC attempt: remote-approval runtime test → smoke → CLI wallet
  status. Its best-effort read failure and conditional assertion hid the connection.
  The test now supplies loopback chain/code responses and requires successful status,
  exact synthetic address/block parameters and an allowed read-only method set.
  This attributes a fresh reproduction, not the old E2.28 pid-only event itself.
- Validation:27 new runner tests (included in179 release-script tests), non-CLI1,708 cases in the preceding workspace run, then all532 CLI cases
  with cli-serial/original deadlines, plus serial typecheck/build, source CLI help
  and115 Markdown files passed. Not one uninterrupted green workspace run. Outer guard recorded no denials; intentional guard
  negatives are asserted in test-local logs. Source inventory/content and cleanup
  passed; all11 source digests in E2.26–E2.28 still match.
- Deviations: initial runner tests corrected macOS path aliases/example selection;
  first setup rejected an existing internal dangling optional-package link (now
  retained without installing). Two blocked-RPC diagnostic runs were deliberately
  stopped after reproduction/attribution, not counted as green runs. First full
  attempt failed five core worker-start cases because they inherited NODE_OPTIONS
  but not the config variable; guard-relative config/phase fallback fixes this,
  with a new minimal-env test and unchanged core cases/timeouts. The next workspace
  run passed all1,708 non-CLI cases but CLI had a missing eth_getBalance fixture
  response (fixed) and one inherited20s timeout (root cause not established).
  cli-serial keeps the same files/assertions/deadlines, reduces file/package
  concurrency, and passed all532 cases. The system volume was observed as low as
  242MiB; no unrelated user files or caches were deleted.
- [Receipt](./docs/evidence/b2b/2026-12-27-e229-isolated-regression.json). No new real wallet/RPC/paid-model authority,
  publication, commit or push. E2.28 history is preserved; that old pid-only event
  cannot be retroactively attributed. No new public B2B/settlement acceptance or
  complete release/package-install gate is claimed.

## E2.28 B2.B internal business execution — 2026-12-27

- [Design/boundary](./docs/47-business-execution.md): new private agent-pay executor
  fixes host scope/wallet alias/dependencies, normalizes exact units/fees, reserves
  the one business ID and creates or strictly checks its original v3 request.
  Legacy/mismatch/attempted/locked states cannot be adopted or replaced.
- Host policy ID includes the complete B1 terms digest; the existing exact-byte
  approval action thus binds service/validity/asset/code/fee pins as well as the
  request and unsigned hash. A digest/reference is still not authority.
- Existing provider host dependencies gain an optional non-interactive revalidate
  hook, captured and invoked immediately before signer and broadcast callbacks.
  Business validity and current exact-review approval are checked after awaits;
  failures retain the original unknown barrier/hash. Unconfigured hosts keep their
  existing one-shot authorizer behavior. No public business command or root export.
- Validation: agent-pay215/215 (53 new), provider627/627 (28 new actual protected
  native/ERC20 composition cases; fixed public signature fixtures). All seven
  workspace suites total2,240 passed across isolated suite runs and the corrected
  CLI rerun532/532; this is not a single uninterrupted green full-suite command.
  Workspace typecheck/build,19 release-doc tests,114 Markdown files and public
  entrypoint/neutral-help isolation passed.
  [Receipt](./docs/evidence/b2b/2026-12-27-e228-business-execution.json).
- Initial simultaneous pay/provider validation exposed a new assertion's JSON
  field-order assumption (fixed to use the actual approved runtime request) and
  an existing provider child-process30s timeout. No deadline/assertion weakening;
  full serial package scheduling is used for the final broader check.
- Host scope/clock/adapter/approval verifier and stable storage configuration are
  trusted. This is not a plugin sandbox, distributed transaction, authenticated
  procurement, historical approval proof or merchant settlement. Runtime key/
  signer discovery and CLI/SDK/MCP business wiring remain unimplemented.
- Validation isolation deviation: the initial in-place workspace run reached the
  existing toolset test that automatically loads the repository dotenv. Its content
  was not printed or manually inspected. That run was stopped; final verification
  uses a source-only snapshot without real dotenv or local stores, sanitized child
  environment and guards against real-secret reads/non-loopback connections.
  The first snapshot CLI run had five cross-test failures from one global storage
  override superseding per-test HOME. Removed that override only; all532 CLI
  cases then passed without changing tests or deadlines. One final CLI non-loopback
  connection attempt was blocked; its source is not established by the saved log.
  No final real-secret read intercepts. Do not claim zero network attempts or zero
  dotenv reads across the whole batch. This is not permission to load real keys.
- No real wallet signing/broadcast, dependency/version/default changes, Git
  commit/push or npm publication. No completed release/package-install gate.

## E2.27 B2.A immutable local business reservation — 2026-12-27

- [Design and boundary](./docs/46-business-reservation.md): one encrypted write-once
  reservation per host-scoped B1 business; original workflow ID deterministically
  derives from businessKey, with no arbitrary override or reverse-index transaction.
  Terms conflicts cannot overwrite the original record. Scope and storage root are
  pinned; missing/truncated application key cannot be bootstrapped by allocation.
- Added internal `business-reservation.ts` with reserve/inspect, durable owner locks,
  exclusive record publication and strict readback validation. Uncertain writes,
  corrupted data and retained locks fail closed. No update/delete/unlock API,
  automatic retries, v3 request creation or actual submission callback.
- 50 new B2 tests and112 existing agent-pay tests passed (162/162). Two8-process
  allocation/conflict races and4 confirmed SIGKILL boundaries passed. Fresh-process
  mapped v3 unknown/submitted/locked tests show one mock submission total and no
  replacement identity; no real signatures/broadcasts, and no production entrypoint
  is wired by these composition fixtures.
- 114 relevant core persistence/execution/binding/signed-hash regressions passed;
  workspace typecheck/build,19 release-doc tests,113 Markdown-file links and diff
  checks passed. Built CLI/SDK/MCP entrypoints do not contain the private B1/B2 API.
  [Validation receipt](./docs/evidence/b2b/2026-12-27-e227-business-reservation.json).
- Existing B1 source digests and historical receipt are unchanged. No core/payment
  runtime, public exports, package/dependency versions, AGENTS, defaults or real
  stores changed. No complete release gate, full-workspace tests, real host/model,
  chain/merchant acceptance, commit/push or publication was performed.
- Next B2.B: trusted stable business mapping, exact original v3 request/asset/fee/
  approval binding and current-validity enforcement before signing, then one
  guarded business execution service shared by future CLI/SDK/MCP. Do not equate
  created/existing or business locked:false with workflow permission or settlement.

## E2.26 Post-beta delivery and internal B1 business terms — 2026-12-27

- [Delivery plan](./docs/45-post-beta-delivery-plan.md) defines beta.2/RC/stable
  and2.1 B1-B3 outcomes, Polygon task scorecard and capability-gated ZK priorities.
  Corrected the active roadmap's stale unpublished-beta wording; no historical
  receipt was rewritten and no npm/package version or public API was changed.
- Added internal `packages/agent-pay/src/business-terms.ts`: strict v1 terms,
  normalized/frozen snapshot, namespaced buyer/supplier/business identity,
  service-content pin, exact chain/payer/recipient/asset/base-units/fee/
  confirmation/validity binding and deterministic same-business conflict checks.
  Workflow request ID/legacy metadata are not business identity or authority.
- Intentionally not re-exported by agent-pay or shipped CLI/SDK/MCP entrypoints.
  Equality does not assess current validity, authenticate parties, approve a
  payment, reserve business execution or authorize retry. All authority/payment/
  resubmission flags stay false; no persistent or concurrent B2B dedup claim.
- Validation:86 new offline terms cases plus26 existing agent-pay regressions,
  112/112 passed. Agent-pay and workspace typecheck, workspace build,19 release-doc
  guard tests and112 Markdown-file link check passed. Public entrypoints have no
  B1 draft references; no dependency/AGENTS/default-chain/record changes.
  [Local receipt](./docs/evidence/b2b/2026-12-27-e226-business-terms.json).
- Official Polygon/OS/Prividium documentation was read without disabling TLS.
  The old x402 network-support URL returned404: not evidence for or against any
  target network/facilitator. No competitor runtime, full workspace test suite,
  complete release gate, paid model, chain RPC, real credentials/stores, supplier
  acceptance, publication or Git push was performed in this batch.
- Next: B2 design/review for trusted namespace mapping, durable business
  reservation/original execution linkage, validity/approval enforcement and
  multi-process crash/unknown tests before public interface or payment wiring.

## E2.25 Published and verified supervised developer beta

- User approved npm manual fixes, bounded real-current-Codex installed CLI/MCP
  acceptance, exact artifact freeze/review and `beta` publication. Keep `latest`
  unchanged. No chain request/sign/send, real Keystore/store read or paid model
  API call is authorized by this release task.
- Authenticated npm ownerjerrygod and unused2.0.0-beta.1 verified in preflight;
  latest1.1.0/beta0.1.0-beta.11/rc0.1.0-rc.9 observed before publication.
  Publication/readback now confirms beta2.0.0-beta.1, latest1.1.0 unchanged.
  Fresh registry installation and post-install104-declaration checks passed.
  [Publication](./docs/evidence/evm-capability/2026-12-26-e225-npm-publication.json).
- Fixed npm README's stale acceptance/install/docs and a release-blocking launcher
  defect: generated npx MCP configs and CLI help now pin the running version;
  generated npx configs use--yes and retain explicit read-only authority.
- Current Codex model selected16 independently installed CLI/MCP-over-exec tasks;
  all expected outcomes passed, including7 refusal cases, zero network attempts,
  no signer/credential fallback and clean MCP EOF shutdown. One host/one round,
  not native third-party MCP certification or the stable20x3 model benchmark.
  [Host trace](./docs/evidence/evm-capability/2026-12-26-e225-host-acceptance.json).
- Workspace build/typecheck and26 focused CLI tests passed; all four release
  stages passed without skips after resolving isolated public-cache locations.
  Release-document guard now permits published beta while requiring stable latest
  to remain recorded;19 focused release-doc tests and the final all-four-stage
  gate passed with that guard. No source dependency/version changes or payment-logic changes.
- Frozen artifact SHA256
  `8e73b7815806a7b424b904b8638497f46ffcbf4802d9c1fd91e0ec5124ae9971`;
  independently installed offline with dependency scripts disabled, CLI aliases,
  SDK/MCP imports and104 strict declarations passed. Archive-sensitive heuristics
  found no matches, not an external audit. npm exact-tarball dry-run succeeded.
  [Validation](./docs/evidence/evm-capability/2026-12-26-e225-beta-release-validation.json).

## E2.24 Validated source checkpoint and local candidate freeze

- Fresh isolated workspace typecheck/build passed; all2,023 tests passed using
  serial package scheduling and unchanged test assertions/deadlines;11 additional
  local Anvil token tests passed. The initial default package-parallel run hit a
  30000ms cross-process deadline; its failure is retained, not counted as passed.
- Local candidate retained separately at
  `packages/zk-agent-cli/.release-pack/e224/zk-agent-cli-2.0.0-beta.1.tgz`,
  SHA256 `2ff217641b616e7e1fe04c56a3fa674c2affe8422934530f9f4da0568511f5a3`.
  Offline install with dependency scripts disabled, CLI/alias help, SDK/MCP imports
  and strict104-declaration installed consumer passed. No source-workspace links.
  This is a local checkpoint artifact, not npm publication or stable acceptance.
- Existing source matches the accepted E2.23 gate snapshot; no finalization-time
  product/dependency/version edits. Sensitive-field/history review found only
  synthetic pending fixtures and no high-confidence outgoing-history credential
  matches; this is a bounded review, not a comprehensive security audit.
- User authorized commit and push of the reviewed feature-branch checkpoint only.
  Git refs and the final execution report establish delivery. No tag/default-branch
  push, force push, paid model call or new chain grant. Real host/model evaluation
  and explicit package publication remain separately gated.
  [Validation](./docs/evidence/evm-capability/2026-12-26-e224-source-checkpoint-validation.json).

## E2.23 Closed isolated local release gate

- Unmodified validate:release --json passed all four stages, no skip flags:
  release-script tests, package/clean-machine install gate, agent-tools tests,
  CLI tests. Strict installed SDK/MCP consumer checks are included; successful
  step stdout was not retained, so no fresh per-suite/declaration count is claimed.
- Additional actual POSIX PTY:13 passed/0 failed/0 skipped with synthetic unfunded
  credentials and loopback RPC; no real store, wallet unlock, model or chain call.
- Earlier isolated setup failures are retained: missing ignored public AGENTS,
  six prebuilt artifacts and four legacy deployment records were copied only into
  the snapshot. Two5000ms startup failures did not recur in46 focused tests or the
  final full run; no source/assertion/deadline edits or dependency upgrades.
- Original public script/package inputs match the gate snapshot;79 prior JSON
  receipts, versions/lock/plugin/ignore and historical E2.18 archive are unchanged.
  The gate intentionally deleted its own temporary tarball, not the original.
  There is no retained/frozen final E2.23 artifact or publication.
- Next: prepare fixed real host/model acceptance using the roadmap thresholds;
  environment, credentials and model-call budget require separate approval.
  Do not repeat E2.22 payments. Final artifact/review/release remain separate.
  [Validation receipt](./docs/evidence/evm-capability/2026-12-26-e223-isolated-release-validation.json).

## E2.22 Closed testnet acceptance — no live budget remains

- ERC20 cold recovery observedAt2026-12-26T13:50:54.161Z: included-success,
  original hash `0xa02416dc14d0d5b9b65a5b2daa3c9888a8ba1406421f7f977b299d76628c5dce`,
  block826439, canonical receipt, matched envelope/bookends,1 token event,
  amount1250000 base units. Public recover claim/finished/23-event ledger match
  the pasted result; submission ledger prefix unchanged; cold8 reads/0 sign/send.
- Native normal path also operator-reported included-success at block826377.
  These are single-RPC testnet observations and public local audit, not independent
  asset/merchant/authorization/settlement/finality verification. Execution remains
  unknown because recovery is non-mutating; never clear locks or resubmit.
- Grant fully spent:39 native reads inferred+5 ERC20 preparation+20 audited host
  reads=64/64; signature/broadcast2/2 each. No polling, retry, extra query or payment.
- Follow-up E2.23 local gate passed in a disposable public snapshot; the original
  .release-pack tarball was never overwritten. No publish, commit/push/tag,
  credential reads or real-key test automation.
- [Acceptance closeout](./docs/evidence/evm-capability/2026-12-26-e222-erc20-cold-recovery-closeout.json).

## E2.22 Earlier state — injected submission, before cold recovery

- Original ERC20 hash `0xa02416dc14d0d5b9b65a5b2daa3c9888a8ba1406421f7f977b299d76628c5dce`.
- Operator output exactly matches expected uncertain/injected submit. Agent read
  only public audit: submit claim/seal, finish marker,15 ledger events and SHA256
  match;12 read attempts,1 signature,1 broadcast,1 discarded ACK independently
  counted. recover claim/finish absent; all222 bound sources unchanged.
- Native39 inferred +ERC20 prep5+submit12=56/64 reads;8 remain, signatures/sends
  both2/2 spent. Next is ONE separate-process recover, same plan/seal/storage/ID,
  no unlock/sign/send, no payment-journal writes. Host writes its recovery audit.
- If full included-success evidence is obtained, host cumulative counts are
 20 reads/1 signature/1 broadcast/1 ACK; this does not mean recovery signs again.
  Missing/reverted/inconsistent/errors stop; no polling/retry/repayment/new grant.
- [Injected-submit evidence](./docs/evidence/evm-capability/2026-12-26-e222-erc20-injected-submit-reported.json).

## E2.22 Earlier operator state — reserved, before one-shot submit

- Operator pasted schema3/reserved/preview for the original ERC20 request.
  Request,1.25 ZKTEST,nonce5,gas53000,fee pins,policy digest and unsigned hash
  all match prepared public files. This is local evidence, not a live payment.
- Fresh network-denied inspection with absolute Node/tsx/host paths outside repo
  passed;222-file source seal and original expiry unchanged. No real store/key
  access, RPC, signature or broadcast by agent.
- Next: operator manually reviews/approves/unlocks ONE original source-host submit;
  expected injected uncertainty is not retry authority. No start/check/repricing,
  then return public submit JSON before separate cold recovery.20 shared reads,
  1 signature/broadcast remain under reported-command accounting.
- [Reserved evidence](./docs/evidence/evm-capability/2026-12-26-e222-erc20-reserved-reported.json).

## E2.22 Operator shell incident — historical stop line

- User reports no approval/password prompt and terminal ended. No error output
  retained; do not infer payment failure, successful reservation or safe replay.
- Agent inspected only the known public source-host audit location: absent.
  No real Keystore/journal access or new RPC/signature/broadcast. Source seal and
  public input files remain unchanged; do not delete/reset/create replacement IDs.
- Original pasted wrapper has silent TTY/checksum failure paths; stub-only POSIX
  PTY tests reproduce parent exit with inherited errexit. Terminal.app crash and
  the exact operator failure are NOT reproduced or diagnosed.
- Replacement diagnostic is only built CLI local recovery-plan, original ID and
  explicit config, no query flags; absolute paths, no set-e/exit, || printf handles
  failure.6 synthetic cases pass with parent alive and original journal unchanged.
- Superseding operator result13:42:28.384Z: local no-evidence/execution:null,
  original policy digest matches public config. This is not proof of no broadcast.
  Next is only same prepared original ID first local evm-start; no RPC/unlock/
  signing/broadcast, no compound submit.8 synthetic shell-wrapper cases passed,
  including duplicate refusal and inherited-errexit parent survival.
  [Reported local state](./docs/evidence/evm-capability/2026-12-26-e222-local-no-evidence-reported.json).
- [Shell diagnostic evidence](./docs/evidence/evm-capability/2026-12-26-e222-shell-handoff-diagnostic.json).

## E2.22 New approved batch / native operator handoff — 2026-12-26

- Fresh approval: OS8022833, one0.000001-test-ETH normal payment and one1.25-ZKTEST
  abnormal-response payment,64 reads/2 signature attempts/2 broadcasts maximum,
  <=0.0001-test-ETH gas per transaction and0.000201 combined native exposure.
  No retries/polling/replacement IDs, deploy/bridge/approve/mainnet/publication.
- User reports Node24.14.1, TTY_READY, existing os-tty-test public sender match.
  This is not a passphrase/decryption test; agent did not open the real store.
- Official chain/endpoint freshly checked with normal TLS. Python's local CA
  trust failed; curl verified the official page without disabling TLS. No RPC
  was made by that failed documentation fetch. Ten network-denied diagnostic
  cases passed, then one new exclusive diagnostic used16/64 read attempts.
- Block826339, sender ETH0.0479628839369582, ZKTEST999998.75/recipient1.25;
  1920-byte runtime pin and6 decimals matched. Pending nonce4, native/ERC20
  estimates21165/34786, gasPrice149051700 wei. Observations do not reserve fees,
  nonce or balances, and estimates are not exact candidate simulation.
- Original native request `e222-native-20261226-130245` prepared outside repo, not reserved
  in the real store by agent. Exact source/built unsigned hash matched;226-file
  public content check prepared. Expiry `2026-12-27T13:02:34.457Z` is an operator-command
  guard, not a production policy-expiry feature or dependency attestation.
- Synthetic normal submission10 reads/one signature+send callback; cold evidence
  8 reads, original journal bytes/inode/mtime/mode unchanged, replay refused before
  any new callback. Live preflight16, live signatures/broadcasts0; no new native or
  ERC20 payment accepted. Remaining48 reads split18 native/30 later ERC20.
- Operator update2026-12-26T13:15:55.174Z: user pasted original request as
  awaiting-authorization/reserved/unlocked, no hash, after typing only the8-digit
  approval suffix. Host declines before unlock/sign; no error JSON supplied.
  This is user-reported local evidence, not an agent store/Keystore read.
- Assuming one earlier visit to the approval prompt, add5 completed read checks:
  used21/64, remaining43, now18 native /25 later ERC20 (initial48 split is history).
  Extra attempts require reconciliation. Public candidate/content binding unchanged.
- Do not reserve again. Only operator manual exact review/approval of the same
  candidate may reach first actual submission; no automated replay/lock cleanup.
  Do not precompute ERC20 nonce+1. Stable2.0/B2B/release gates stay open.
  [Cancellation and read accounting](./docs/evidence/evm-capability/2026-12-26-e222-native-approval-cancelled-state.json).
- Native cold recovery reported2026-12-26T13:23:04.375Z: included-success,
  original native hash at block826377, canonical receipt, matching envelope and
  evidence bookends. Source is operator-pasted output, not agent store/chain read.
  Testnet normal path accepted on this basis; paymentVerified/approvalBinding/
  authorization/asset identity stay false, finality not-assessed, no resubmission.
  [Reported native recovery](./docs/evidence/evm-capability/2026-12-26-e222-native-cold-recovery-reported.json).
- Native read accounting16+5+10+8=39 assumes exactly the reported commands.
  New exclusive5-read ERC20 preparation completed: nonce5 (fresh, not inferred),
  gasPrice179420100 wei, token balance999998.75, transfer gas estimate34786.
  No fresh code/decimals/native-balance read in this diagnostic; pending code and
  affordability are checked by the existing host before approval/signing.
- ERC20 original request `e222-erc20-abnormal-20261226-132807` prepared, not reserved
  or submitted by agent:1.25 ZKTEST, gas53000, maxFee358840200, priority89710050,
  gas exposure19018530600000 wei. Same parent expiry2026-12-27T13:02:34.457Z.
  Source and built previews agree; source-only host seal binds222 public files.
- Current counters:44/64 reads (operator portion inferred),1/2 signature and
  broadcast reported. Remaining20 reads are shared submit12/cold recovery8,
  with1 signature/broadcast. Any extra attempts require reconciliation first.
  No standalone check, native query, retry, replacement ID or publication.
  [ERC20 preparation](./docs/evidence/evm-capability/2026-12-26-e222-erc20-readonly-preparation.json).
- Validation:83 focused operator/acceptance tests,10 isolated diagnostic cases,
  exact built/source preview and native10/8-read proof,111 Markdown files passed.
  No product changes, full build/workspace/pack gate not rerun this batch.
- ERC20 preparation validation:83 focused tests,7 actual-PTY cases,10 diagnostic
  selftests, exact source/built previews, synthetic shared20-read fault/recovery
  proof and111 Markdown files passed. No source changes or fresh package gate.
  [Validation](./docs/evidence/evm-capability/2026-12-26-e222-erc20-preparation-validation.json).
- [Primary preflight](./docs/evidence/evm-capability/2026-12-26-e222-readonly-native-preparation.json)
  and [validation/handoff](./docs/evidence/evm-capability/2026-12-26-e222-readonly-native-preparation-validation.json).

## E2.21 One-shot abnormal-response host — 2026-12-26

- Development-only `packages/zk-agent-cli/scripts/os-payment-acceptance.ts`; no
  CLI dist/SDK/MCP/Skills entry, production fault switch, new dependency or version.
- Strict public expiring plan pins source/Node/lockfile digest, original reserved
  request, storage/audit roots, endpoint, policy and fees. ERC20 amount <=1.25,
  gas exposure <=0.0001 test ETH; seal is NOT payment authorization or a sandbox.
- RPC/signature/broadcast attempts persist before actions; exclusive submit and
  cold recover claims are never automatically cleared, including cancel/unlock
  failure. Submit+recover share <=32 reads, <=1 signature/broadcast each. No
  retry, replacement ID, start/reserve, nonce/fee population or raw-byte logging.
- Only matching node ACK is discarded. Natural RPC/wrong-hash failures are not
  called successful fault injection. Missing finish marker/expiry/source change
  fails closed; preserve original ID/hash and seek a new read-only grant.
- Synthetic proof:12 submission reads,1 signature,1 broadcast,1 discarded ACK;
  cold recovery brings cumulative reads to20, no extra signature/broadcast,
  original hash durable before send and journal bytes/inode/mtime/mode unchanged.
  Receipt inclusion is not merchant settlement, authorization/asset identity or
  finality; all conservative false flags remain. See [validation receipt](./docs/evidence/evm-capability/2026-12-26-e221-one-shot-host-validation.json).
- Passed:49 new unit cases (included in2,023 workspace tests),13 additional real
  POSIX PTY cases (7 new +6 existing), strict script/test types, workspace
  typecheck/build/help,149 release-script tests and111 Markdown files. Final
  frozen-source PTY rerun passed; a prior in-progress edit was rejected by the seal.
- Incremental12-file scope reviewed;428 reference contracts,67 old JSON receipts,
  root version/lock/plugin and retained E2.18 archive unchanged. Fresh four-stage
  package/install gate not run; the old archive was not replaced.
- Current batch does not read real `.env`/Keystore/journal, unlock, query a chain,
  sign, broadcast, deploy, publish or commit. E2.20 read grant remains consumed.
  Next requires separate exact payment/read approval and operator manual TTY.

## E2.20 Approved read-only OS payment preflight — 2026-12-26

- Owner reported signer `os-tty-test` at the historical public sender address.
  This is operator-provided show output, NOT an independent Keystore read/unlock.
- Fresh approval was only for official-source checks and at most16 read RPCs.
  Official OS8022833/recorded endpoint matched; one sealed, exclusive-claim
  diagnostic completed16/16 calls, no retries, polling or endpoint fallback.
- At fixed block826252 (`0xc9b8c`), sender ETH was0.0479628839369582; ZKTEST
  sender/recipient balances999998.75/1.25, decimals6,1920-byte runtime matched
  E2.17 hash. Fixed-block bookend matched; no finality or asset-identity claim.
- Pending nonce4, node gas price161351250 wei, hypothetical native/ERC20 gas
  estimates21165/34786. Nonce/fees/estimates are separate transient observations,
  not reserved or safe to paste as a future execution quote. Both estimates
  used unsigned public transfer fields; there was no transaction submission.
- Balance covers the earlier proposed0.000201-test-ETH combined exposure and
  1.25-token amount. This does not authorize or prove a new payment; the observed
  recipient1.25 balance is not an E2.20 transfer or ownership proof.
- Zero `.env`/Keystore reads, unlocks, signatures, broadcasts, deployments or
  release. Ten mock cases, offline receipt/guard checks and149 release-script
  tests/111 Markdown links passed; scoped integrity/diff checks passed. No
  production changes or broad workspace/package gate rerun. Grant consumed; no
  extra queries/unused allowance carry over. Real fault host remains undelivered.
- [Primary requests/results](./docs/evidence/evm-capability/2026-12-26-e220-readonly-payment-preflight.json)
  and [validation/audit](./docs/evidence/evm-capability/2026-12-26-e220-readonly-preflight-validation.json).

## E2.19 Keystore / real-PTY / abrupt-process recovery — 2026-12-26

- Real POSIX PTY integration against built CLI, not isTTY/key-event emulation:
  hidden import/unlock and Unicode passphrase; native/ERC20 success, lost ACK
  and SIGKILL after synthetic broadcast; terminal restoration and JSON separation.
- Fix: preserve INPUT_CANCELLED/TERMINAL_FAILED at unlock instead of masking all
  terminal failures as incorrect password. Two unit regressions added; full
  focused Keystore/terminal suite27 passed, six explicit PTY acceptance cases passed.
- Cold-process recovery retains submitting+durable hash after SIGKILL, denies
  replay before unlock/RPC and reads original receipt/envelope. Missing/reverted/
  RPC failure queries leave all storage bytes/inodes/mtime/permissions unchanged.
- All credentials are random/unfunded and RPC synthetic with real network denied.
  No real operator Keystore/.env access, signing, RPC, funds, deployments or release.
- [Human-operated live acceptance](./docs/44-keystore-tty-live-acceptance.md) proposes
  a fresh bounded grant; operator retains their password and manually approves.
  A separately reviewed live fault-injection host is NOT delivered or authorized
  by the mock preload. Actual live happy/abnormal gates remain open.
- Workspace typecheck/build and1,974 tests passed; the six PTY cases are additional,
  not included in that count. Release-script149/149 and111 Markdown links, strict
  changed-test types, CLI help and scoped integrity checks passed; no test skips.
  No fresh four-stage release gate/package install was run. The E2.18 archive
  remains unchanged and differs from current built CLI; do not publish it as this
  source revision. [Validation](./docs/evidence/evm-capability/2026-12-26-e219-keystore-tty-recovery-validation.json).

## E2.18 Unpublished beta preparation — 2026-12-26

- Local workspace/CLI/plugin metadata:2.0.0-beta.1, intended publish tag beta.
  Not published; registry identity, availability or dist-tags were not queried.
  Current public1.1.0/history and dated npm observations remain unchanged.
- Added opt-in `--unpublished` to existing sync/prepare tools: separate candidate
  README/state/changelog/notes, TBD release date, no invented assigned tags or
  plugin-cache installation. Conflicting registry/cache overrides reject before
  writes. Published-reference mode remains explicit and backward-compatible.
- Candidate-aware package/document checks reject fake publication/date/tags,
  wrong stage/version and insertion into shipped history. Script integration
  tests exercise actual sync, idempotence and wrapper forwarding on temp fixtures.
- Scoped release notes describe MCP read-only default/trusted compatibility,
  Keystore/TTY and exact OS config, v3 original-ID recovery, Era compatibility,
  installed SDK declarations and the bounded native/ERC20 chain baselines.
- Workspace typecheck/build and1,972 tests passed; all four release stages passed
  with no skips. Retained archive independently installed offline with lifecycle
  scripts disabled; CLI/alias help, SDK/MCP imports and strict installed consumer
  (104 declarations; skipLibCheck:false; no workspace resolution) passed. See the
  [E2.18 validation/audit](./docs/evidence/evm-capability/2026-12-26-e218-release-preparation-validation.json)
  for exact artifact/log hashes, checks and corrected temporary-harness attempts.
- No new credentials/RPC/funds, dependency/lockfile change, commit/push/tag/npm
  publication, cached-plugin installation, stable2.0 or B2B acceptance.

## E2.17 Minimal-token live deployment/payment — 2026-12-26

- Owner approved `.env` hardening and a fresh run under the same exact asset,
  sender/recipient/amount/fee limits. Metadata-only no-follow chmod0664->0600;
  source contents unchanged. Selected approved test-key field loaded once; derived
  address matched. No Keystore/password generated, persisted or migration claimed.
- Actual OS8022833 token `0x8f4a2ee60691F78443a0Efd56253a5bcc1D117D0`:
  ZK Agent Test Token/ZKTEST, decimals6, constructor supply1000000 to sender.
  Runtime (including immutable decimals), metadata/supply/balances, constructor
  mint and canonical deployment block825909 matched the compiled source.
- Deployment hash `0x2a84b15a27ab5aff66e1dda6123da6086d55b5eb981f9314eae7017d34f5c455`;
  actual fee0.0000723349328679 test ETH. Payment hash
  `0xdaffd405336af95bc44819d95d5cca922366399081452a20625f8b91418c818e`;
  1.25 tokens/1250000 base units to the user-supplied distinct recipient, block825914,
  actual fee0.0000065224576991 test ETH. Combined0.000078857390567,
  below the0.0004 total cap;55 reads/2 signatures/2 broadcasts, no retry/replacement.
- Existing public v3 protected payment path: exact runtime policy, pending
  simulation/estimate in the one-off host, journal-unchanged preflight, exact
  preview approval, signed hash persisted before broadcast, original-ID complete
  log/bookend recovery included-success and replay refusal passed. Observed token
  balances: sender999998.75, recipient1.25. Independent local process reopened the
  same v3 submitted/hash, denied replay with0 RPC/signer/authorizer callbacks and
  no stored-file changes; local inspect does not repeat chain confirmation.
- Fresh offline15 host/805 focused regression/11 local token tests, zero skips,
  and three builds passed. [Baseline guide](./docs/43-os-erc20-test-asset-baseline.md),
  [original report](./docs/evidence/evm-capability/2026-12-26-e217-os-erc20-deployment-payment.json), [validation](./docs/evidence/evm-capability/2026-12-26-e217-os-erc20-deployment-payment-validation.json).
- Post-run135 release-script tests,109 Markdown-link files and diff checks passed;
  exact9-file scope and428 unchanged reference digests verified. Sealed host/
  application and E2.16 public/private claim/report unchanged; no staged changes.
- Grant consumed; original claim/journal/report retained. No more live writes or
  reads authorized by unused budget. This is self-deployed test-asset acceptance,
  not USDC/USDT/stable backing, Keystore/TTY live UX, real abnormal recovery,
  merchant identity/fulfillment/B2B settlement or L1 finality. Business verification
  flags remain false. No runtime/default/registry/dependency/version edits or release.

## E2.16 Authorized deployment/payment attempt — 2026-12-26

- Exact grant: selected existing `.env` test-key field, OS8022833, one ZKTEST
  deployment then1.25-token protected payment; fee caps0.0003/0.0001 test ETH,
  at most2 signatures/2 broadcasts and64 reads. No independent Keystore password
  supplied, so none generated/persisted and no Keystore or legacy-key migration.
- Offline host tests15/15, focused existing regressions406/406 and local token
  tests11/11 passed, no skips. Fresh core/provider/CLI builds passed. Full mocked
  batch exercised deployment, ERC20 protected submission, original-ID recovery and
  replay refusal; this is synthetic, not a live payment.
- Actual run at09:13 UTC made13 read RPC calls. Chain/EOA/nonce/balance/fee
  preflight passed. At deployment-sign, the source was a current-owner regular
  file but mode0664 (group writable); the selector rejects that metadata before
  reading its contents. Original report retains generic BOUNDED_HOST_STOPPED;
  a separate metadata-only diagnostic identifies the failed guard. Its
  `credentialReads:1` is one load attempt, not successful key-content access.
- Zero signatures, broadcasts, deployments, token transfers or on-chain fees;
  no actual transaction hash/contract address. Preview CREATE address is NOT a
  deployment. Payment reservation/recovery/replay checks were not reached live.
- Preserve original one-run claim/report. Grant consumed; no automatic chmod,
  retry or replacement. Owner confirmation is needed to harden `.env` to0600 and
  start another bounded attempt. [Baseline/status guide](./docs/43-os-erc20-test-asset-baseline.md),
  [original report](./docs/evidence/evm-capability/2026-12-26-e216-os-erc20-deployment-payment.json)
  and [validation](./docs/evidence/evm-capability/2026-12-26-e216-os-erc20-deployment-payment-validation.json).
- Post-run135 release-script tests,109 Markdown-link files and diff checks passed;
  exact9-file scope and428 unchanged reference digests verified. Sealed
  application/host digests match the pre-run gate; no full workspace rerun.
- This did not change product signer/TTY policy, token registry, chain defaults,
  dependencies or package versions; no commit/push/release or B2B acceptance.

## E2.15 Minimal-token deployment preparation — 2026-12-26

- Candidate: existing unchanged MIT StandardTestToken, ZK Agent Test Token /
  ZKTEST, decimals6, constructor-only supply1,000,000 (1000000000000 base units).
  No official USDC/USDT or stable-value claim.
- Added opt-in `pnpm --filter @zk-agent/paymaster-test-assets test:token:local`.
  Installed solc0.8.24/London bytecode actually deploys and executes in isolated
  local Anvil chain31337:10 behavior cases,11 Node tests including parent passed.
  Synthetic unlocked accounts only, empty cwd/HOME, no fork or real credential.
- Fresh official OS listing verified. Exactly12 read-only RPC calls on chain8022833
  observed public account0x523226698d86a8696D90C1fbfd3DFFfeBA5ccD28: pending nonce2,
  balance0.0480417413275252 test ETH, estimated deployment gas584439. 130% gas
  buffer and 2x quoted gas price give a proposed maximum0.0002321621607906 test ETH.
  This is a dated unsigned estimate, not spending permission or a deployed address.
- User approved deployment direction. Signing account/credential method and exact
  transaction/fee scope remain to confirm; no legacy `.env` key or Keystore read,
  signature/broadcast, on-chain mint or ERC20 payment performed. Old grants remain
  consumed; no automatic retry/replacement. Contract creation is not supported by
  the payment-only operator and cannot be smuggled through a transfer approval.
- [Preparation evidence](./docs/evidence/contract-preflight/2026-12-26-e215-minimal-token-deployment-preparation.json).
  Local functional tests are not OS/agent/merchant/B2B payment acceptance.
- Private asset package typecheck/build,135 release-script tests,108 Markdown-link
  files and batch diff checks passed. No full workspace or live payment rerun.

## Contract reference reuse assessment — 2026-12-26

- Inspected user-supplied sibling ATK `contracts/` and `ERC-3643/` snapshots,
  implementation/test scenarios, mixed SPDX declarations and compiler/OZ boundaries.
  [Assessment](./docs/42-contract-reference-reuse-assessment.md) and
  [source/compiler evidence](./docs/evidence/contract-preflight/2026-12-26-erc20-reference-review.json).
- Recommend existing MIT StandardTestToken for bounded basic ERC20 testing rather
  than a new issuance stack. Installed solc0.8.24, explicit London/optimizer200:
  in-memory compilation and ABI checks passed, no errors/warnings. Runtime output
  contains immutable placeholders and is not a deployed-code policy pin.
- ERC-3643 freeze/identity/compliance and ATK approval/XvP are reference scenarios,
  not implemented support. AgentRole is issuer administration, not AI payment
  authority. Licensing and optional restricted-asset adoption remain separate gates.
- No reference edits/source copies, runtime/Skills/dependency changes, credential
  access, RPC, signing, deployment or funds. Upstream suites not run: dependencies
  absent and installation excluded. E2.14 runtime validation below is retained,
  not rerun by this documentation/compilation assessment.
- This batch: 135 release-script tests, 108 Markdown-link files, documented
  compilation example and batch diff checks passed. Reference snapshot unchanged.

## E2.14 ERC20 operator / abnormal-recovery preparation — 2026-12-26

- Local operator config now accepts the existing strict ERC20 policy pins:
  address, decimals and runtimeCodeHash; no symbol discovery or token defaults.
  Approval distinguishes recipient from token transaction target and shows exact
  base units, native value, gas exposure and full runtime pin. Same journal,
  preflight, terminal/Keystore, signature/hash persistence and submission barrier.
- Added synthetic packaged ERC20 success/lost-ack paths and a 12-case read-only
  recovery matrix: null/reverted receipts, missing/wrong/ambiguous token events,
  wrong envelope, canonical/bookend contradictions, wrong chain and RPC errors.
  Recovery never unlocks or writes; replay is refused for the original ID.
- Normal error unwind releases its own active mutex; durable unknown state is
  still non-retryable. Recovery must preserve existing journal/claims/locks, not
  manufacture a permanent lock or infer retry permission from locked:false.
- Validation: focused41 checks,21 new regression cases, workspace1,972 tests
  (CLI481), full typecheck/build, strict supplemental test types and all four
  unskipped release-gate stages passed. 107Markdown links and9skill YAML checks
  passed; no model/Agent success rate is inferred.
  [Validation receipt](./docs/evidence/evm-capability/2026-12-26-e214-erc20-operator-recovery-validation.json).
  No real RPC, real credential access, live signatures,
  funds, deployments or new publication. Official USDC/USDT identity, token
  balances, simulation, proxy/storage behavior, live ERC20/failure acceptance and
  B2B business authorization/reconciliation remain unverified.

## E2.13 MCP host profiles / SDK declarations — 2026-12-26

- Development MCP defaults to eight reviewed read-only tools plus helper. Only
  explicit host `--profile trusted` / SDK `profile:'trusted'` restores legacy
  writes/signing/secret exports; never Agent JSON, signer presence or `--legacy`.
  Registration enforces discovery/call parity; helper recommendations stay in
  the available catalog. Local manual backup/direct trusted SDK remain intact.
- Both public entrypoints emit real declarations using installed TypeScript;
  private workspace type imports become packaged relative modules. JS default
  targets retained. The independent installed strict consumer includes negative
  assertions, `skipLibCheck:false` and no workspace resolution.
- Five new regression cases plus malformed backup-flag assertions. Final workspace
  1,951 tests, typecheck/build, strict test types and all four unskipped release
  gate stages passed. Independent installed consumer covers both public entries;
  initial focused run resolved104 genuine declarations. Printed configs pin
  read-only explicitly so pre-profile binaries reject instead of downgrading.
- No new dependencies, real credentials/RPC/funds, release or cached plugin update.
  These changes are not in published1.1.0. [Validation receipt](./docs/evidence/evm-capability/2026-12-26-e213-mcp-profiles-sdk-types-validation.json).
- Read-only is not an OS/storage sandbox or arbitrary metadata redaction;
  SDK context retains dotenv behavior. Trusted MCP can expose secrets and is
  not appropriate for untrusted agents. No OS Keystore unlock/self-approval.

## E2.13 initial interface/MCP/Skills review — 2026-12-26 (prior checkpoint)

- Review inventory: 34 CLI roots/157 leaf commands; 63 standard tools with63
  explicit MCP schemas, plus one recommendation helper. Nine Skills include
  the new focused OS guide. Structural parity is not complete CLI/B2B parity.
- Added independent `evmPaymentRecoveryReader` host context injection and public
  SDK factory/type export, with no fallback once explicitly selected. No new
  signer loader, approval bypass or credential/chain operation.
- MCP effect hints are conservative for old status/next/preview paths; the OS
  boundary is visible in help and descriptions. Skill examples are parsed by
  actual command wiring and OS config/preview code, never real credential actions.
- High-priority review finding: lifecycle tool redaction omitted
  `localExecutionAuthority.privateKey`, so default wallet output could disclose
  it despite the non-sensitive label. The narrow response-only fix preserves
  stored credentials; synthetic-only regression covers SDK/MCP and restore.
- At that checkpoint, sensitive export/raw session-request secrets needed a
  host-controlled MCP compatibility policy; SDK declarations also reproduced
  strict-consumerTS7016. Both were subsequently addressed in the profile/types
  follow-up above, not retroactively included in the initial review evidence.
- Business gap still open: no standard tools for the CLI Agent Pay request/export
  shell. No arbitrary-CLI escape tool is introduced.
- Nine new cases and1,946 workspace tests passed with no skips; workspace
  typecheck, strict new-test types, build and full release gate passed. No real
  credentials/RPC/funds, dependency changes, commit or release.
- Review and validation status: see [interface review](./docs/41-interface-mcp-skills-review.md).
  E2.14 remains the following asset/recovery batch, not a new live authorization.

## E2.13 supervised native OS operator / key safety — 2026-12-26

- `workflow evm-signer import/show` uses independent password-encrypted ethers JSON
  Keystores, hidden terminal input, checked owner/permissions/no-follow endpoints
  and exclusive durable publication. No colocated master key for new OS secrets,
  no password persistence or private-key/password argv/env/agent JSON fallback.
- Explicit non-secret `--config` wires existing evm-start/check/run and original-ID
  recovery. Native test EOA only; no dotenv, implicit wallet/RPC, MCP self-approval,
  schema migration, default-chain registration, dependency or version changes.
- Pending preflight, exact operator review, approval, password unlock and sender
  check precede the non-retryable barrier. Refusal/wrong password/mismatch does
  not consume the request. Exact binding is rechecked inside the barrier; signed
  hash persists before the only send. Unknown remains non-retryable.
- 52 new tests: focused50 plus two packaged synthetic-key/HTTP/terminal paths.
  Initial workspace1,936 passed; final release gate CLI446 includes the extra
  owner check, tools160/scripts135; no skips. Strict test types, workspace
  typecheck/build and actual-PTY no-echo/raw-mode restoration passed. Counts overlap.
- Initial release run had five CLI startup/service timeouts; affected-file40
  passed at file-concurrency4. CLI test script now caps file parallelism at4,
  without changing deadlines, KDF parameters, assertions or internal race tests.
- Existing real keys, wallets and E2.9/E2.12 journals were not accessed. Synthetic
  unfunded keys signed offline only; no genuine RPC, funds, deployment, paid
  model, commit/push/release. Old wallet secrets were not migrated: independent
  Keystore protection applies only to new OS credentials; not same-user/root
  malware resistance, chain-restricted delegation or enterprise custody.
- [Runbook](./docs/40-os-payment-operator.md) and
  [validation receipt](./docs/evidence/evm-capability/2026-12-26-e213-os-operator-keystore-validation.json). E2.14 follows; retained live grants are consumed.

## E2.12 authorized native recipient payment — 2026-12-26

- Sender `0x523226698d86a8696D90C1fbfd3DFFfeBA5ccD28`, user-supplied recipient
  `0xE2f4a51246EFa6e9eDE0E8Ac55aE036F34B0DDbf`, OS candidate8022833.
  One0.000001-ETH native transfer, included-success observed at block825245.
  Actual gas fee0.00000336313215ETH, below0.0001ETH approval; recipient latest
  balance observed0 ->0.000001ETH in separate non-atomic reads.
- Request `os-native-recipient-20261226-e212`; original hash
  `0xf8b0d24f43399d1da31671feb01b0580b40106a46dd82023d5d9f5da9f20e0eb`.
  Exact host pins/current-host inclusion assessment and E2.11 check exercised
  through the existing public workflow. Durable signed hash before the only
  broadcast, original-ID complete bookends/recovery and replay refusal passed.
- Thirty read RPC, one signature, one broadcast; no polling/retry/deployment.
  Separately reopened local journal with no account-key/RPC access and no file
  change. Retain `~/.zk-agent/validation/os-native-recipient-20261226-e212` and
  its claim. The one-run grant is consumed; no unused allowance carries over.
- Before execution: host18 and current regression196 tests passed, no skips;
  actual runner mock probe reached check with14 mock reads, no credentials.
  No application/schema/dependency/default or version changes; E2.11 full
  workspace/release gates are retained, not rerun or relabeled in this batch.
  Post-run scripts135/links104 passed with no skips.
- Recipient ownership is user supplied, not independently authenticated. No
  merchant delivery, L1 finality, ERC20 or B2B acceptance; verified flags stay
  false, resend forbidden. No paid model calls, commit/push/release or E2.9
  journal access. [Report](./docs/evidence/evm-capability/2026-12-26-e212-os-native-recipient.json)
  and [validation](./docs/evidence/evm-capability/2026-12-26-e212-os-native-recipient-validation.json).

## E2.11 explicit read-only preflight — 2026-12-26

- Original-ID unattempted v3 `workflow.check`, CLI `workflow evm-check`, MCP/SDK
  `workflowEvmCheckTool` share pending chain/EOA/nonce/native-affordability and
  configured token runtime checks, with closing chain/local-request reinspection.
- Separate host read transport only; no fallback to signer/submission/default RPC
  or agent JSON. No approval, signer call, journal/lock mutation, attempt, send or
  retry. Failed reads keep the original request unconsumed; attempted IDs recover.
- Shared preflight implementation preserves the submission callback order and
  exact host approval inside its durable barrier. Submission repeats checks.
- A check is non-atomic pending observation, not signer/token-balance/gas/execution
  simulation, recipient/merchant trust, fee reservation, finality or authority.
  All verified flags false, finality not-assessed, resubmission forbidden.
- 38 new tests (provider29/interface9), focused240 plus two supplemental wire
  cases, strict test types, workspace1,885 (no skips), typecheck/build/help passed.
  Full gate: scripts135, links104, package/standalone/offline install/SDK/MCP/relay,
  tools160, CLI403. Built SDK checks passed under network denial; catalog v2
  remains30/30 with zero network/real transactions. Counts overlap.
  [Usage](./docs/38-public-evm-payment-workflow.md#e211-explicit-read-only-preflight-before-the-first-attempt)
  and [receipt](./docs/evidence/evm-capability/2026-12-26-e211-readonly-preflight-validation.json).
  No genuine signing/RPC/funds, wallet/key/E2.9 journal access, deployment,
  paid models, package upgrade, commit/push/release.

## E2.10 host policy / inclusion-only assessment — 2026-12-26

- Optional host-only `defineWorkflowPaymentPolicy` pins one original request,
  OS8022833, sender, distinct nonzero recipient, exact amount, native/ERC20 asset
  and gas exposure. Configuration is captured/frozen before asynchronous work.
- Start/run reject mismatches before reservation/attempt. Preview and broadcast
  return the policy binding; the existing approval fingerprint binds its digest.
  Exact host approval still runs inside the durable barrier before callbacks.
- Opted-in ERC20 checks pending runtime code before signing. This does not pin
  proxy/storage/economic semantics or inclusion-time code; failure after barrier
  stays conservatively unknown and cannot be retried.
- Original-ID recovery optionally assesses **current host policy**, no extra RPC.
  Matched request plus complete canonical bookends/action/asset evidence may
  report observed-canonical-inclusion, never finality or settlement. Code/fees are
  not reobserved; original approval binding is not authenticated by recovery.
- CLI/SDK/MCP share the host option, not new agent JSON authority. Defaults,
  v3 schema, prior evidence, versions and dependencies stay unchanged.
- 50 new tests (core27/provider18/interface5), focused464, strict new-test types,
  workspace1,847 with no skips, typecheck/build/help passed. Full unskipped gate:
  scripts135, links104, tarball/standalone/offline install/SDK/MCP proof,
  tools160, CLI394. Built SDK native/ERC20 probes passed under network denial;
  catalog v2 remains30/30, zero network/real transactions. Counts overlap.
  [Usage/boundaries](./docs/39-host-payment-policy.md)
  and [validation receipt](./docs/evidence/evm-capability/2026-12-26-e210-host-payment-policy-validation.json).
  No real RPC, account-key/wallet/journal access, genuine signing, funds, deployments,
  paid models, commit/push/release. All verified flags false, finality not-assessed,
  resubmission forbidden; live ERC20/non-self and merchant/B2B gates remain open.

## E2.9 authorized OS self-transfer — 2026-12-25

- One approved native self-transfer on chain8022833, same sender/recipient
  `0x523226698d86a8696D90C1fbfd3DFFfeBA5ccD28`, value0.000001 test ETH.
  Successful official chain/RPC verification was saved **before** any RPC.
- Genuine signer selected only the existing exact test-key field; no full dotenv
  load, credential logging/persistence, provider-attached signer or wallet migration.
  Used public `createEvmPaymentWorkflow` with the existing encrypted v3 store.
- Original request `os-self-transfer-20261225-e29`; hash
  `0x063acf12d4439001a97a48dae2a6cd2bb3ff799062f52865893826904121e250`.
  One signature, one exact-preview authorization, one broadcast;21 RPC requests
  total (20 reads). Receipt/envelope bookends observed included-success in
  block823524. Actual gas21000, fee `3419293500000` wei (0.0000034192935 ETH),
  below the0.0001-ETH gas ceiling. No retry, fallback or receipt polling.
- Same-ID replay refused before additional signing/RPC. Separate-process local
  recovery reopened the original hash/state, with no account-key/RPC access and
  no journal-file changes. Storage/one-run claim retained at
  `~/.zk-agent/validation/os-self-transfer-20261225-e29`; do not move, delete or reissue.
- Evidence identifies `asset:self-transfer`, not merchant receipt. Verification
  flags stay false; finality not-assessed, resubmission forbidden. Stage B/C are
  exercised only for this native happy path; D/ERC20, E/B2B and live failure
  injection remain open. No global/default writes,312 deployment, release or push.
- [Live report](./docs/evidence/evm-capability/2026-12-25-e29-os-self-transfer.json)
  and [validation](./docs/evidence/evm-capability/2026-12-25-e29-os-self-transfer-validation.json).
  Host39/current workflow+recovery197 tests passed before execution, no skips;
  release-document scripts135/links103 passed afterward. All695 retained source/
  historical files match (current evidence index intentionally updated); no
  runtime code changed or full workspace/release gate rerun in this batch.
  This transaction/read grant is consumed; new external operations need new scope.

## OS account read-only preflight — 2026-12-25

- Separate owner approval allowed one run/five RPC reads for public account
  `0x523226698d86a8696D90C1fbfd3DFFfeBA5ccD28` on explicit OS candidate8022833.
  Both chain checks matched; pending code was empty, nonce0 and balance
  `48049523753175200` wei (`0.048049523753175200` test ETH).
- Reused the existing explicit HTTP transport. Clean environment, isolated HOME,
  blocked dotenv, no wallet/journal access, no signing/write RPC/funds/deployment.
  Exactly5 live reads; no retry or fallback; authorization consumed in full.
- Single-node pending observations are not a block-pinned snapshot, proof of
  account control, a fee estimate, authorization, settlement or B2B acceptance.
  Do not assume a top-up is needed just because the older funding evidence is312.
- Official page lookup attempts preceded the run, but durable successful page
  verification was obtained afterward. The documented chain/RPC match. Corrected
  only the report's source-check metadata to its actual timing; original RPC
  observations/timestamps remain unchanged. This execution-order caveat is saved.
- [Live report](./docs/evidence/network-readonly/2026-12-25-e28-os-account-preflight.json)
  and [validation](./docs/evidence/network-readonly/2026-12-25-e28-os-account-preflight-validation.json).
  Genuine signer/account matching and any payment still require separate scope
  and authorization; do not repeat these reads under the consumed grant.

## E2.8 explicit public EVM workflow

- `workflow evm-start/evm-run --input <json>`, `workflowEvmStartTool` and
  `workflowEvmRunTool` share the existing v3 journal. Explicit OS EOA native/ERC20,
  chain/sender/nonce/gas/fees only; no default network or wallet migration.
- Public SDK `createEvmPaymentWorkflow` and `createEvmPaymentTransport` require
  explicit dependencies; stock broadcast fails closed. Host-only authorizer
  receives immutable exact original payment inside the durable barrier, before
  any signer/transport callback. JSON cannot grant authority or inject credentials.
- 50 new tests (provider39/interface11), focused222, strict new-test types,
  workspace1,797 (no skips), typecheck/build/help and source/built CLI probes passed.
  Full unskipped gate passed: scripts135, links103, local package/clean install/SDK/
  MCP proof, tools160, CLI389. Catalog v2 remains30/30; all34 retained digests match.
  Counts overlap; mock signing/HTTP only, isolated stores and no real wallet/key/RPC/funds access.
  Generic raw submission helper remains internal; no new storage schema/dependency.
- [Validation receipt](./docs/evidence/evm-capability/2026-12-25-e28-public-workflow-validation.json) and
  [retained catalog v2](./docs/evidence/evm-capability/2026-12-25-e28-public-workflow-v2.json).
- [Usage and failure boundary](./docs/38-public-evm-payment-workflow.md).
  E2.9 above subsequently validates one genuine-signer native self-transfer.
  Broader funds/asset/merchant, finality and B2B acceptance remain incomplete.
  No commit/push/release.

## E2.7 approved durable signed-hash implementation (checkpoint)

- Explicit new `createSignedHashRequest` + `executeWithSignedHash` negotiate v3;
  `createRequest` still allocates v2. Same store/locks, immutable execution binding,
  no migration, no raw signed bytes, no second payment runtime.
- Internal EOA adapter explicitly opts in with `signedHashBeforeBroadcast:true`.
  It persists the validated local hash before its final chain check and broadcast.
  Flush failure prevents broadcast; timeout, contradictory ack and final-write
  failure retain the original hash whenever its durable write succeeded.
- Recovery uses the existing original-ID read-only CLI/SDK/MCP path, even for
  locked `submitting/unknown`; it never clears locks, replaces the hash or resends.
  Legacy v1/v2 may still have unknown-without-hash; that behavior is not relabeled.
- 68 new tests (core37/provider27/CLI4), focused295, workspace1,747 (no skips),
  strict new-test types, typecheck/build/help and built surfaces passed.
  Full unskipped gate passed: scripts135, local package proof, tools160, CLI378.
  First gate hit two unchanged timing/cleanup tests; isolated13/13 and unchanged
  full rerun passed, with no relaxed timeouts/assertions. Root cause is unproven.
  Catalog v2 remains30/30 (zero network/transactions),24 retained digests match.
  Mock HTTP, isolated
  encrypted stores and independent process-kill/concurrency tests only; no real
  wallet, signing, RPC, funds, deployments, commit/push or release.
- [Validation receipt](./docs/evidence/evm-capability/2026-12-25-e27-signed-hash-validation.json) and
  [retained catalog v2](./docs/evidence/evm-capability/2026-12-25-e27-signed-hash-workflow-v2.json).
- [Protocol and failure matrix](./docs/37-readonly-recovery-and-live-validation.md#e27-durable-signed-hash-protocol).
  E2.8 supplies public wiring and E2.9 later exercises one genuine-signer native
  self-transfer. Broader asset/authority/live acceptance remains open. `paymentVerified:false`, finality
  `not-assessed` and resubmission refusal remain.

## E2.6 transport checkpoint (historical decision state)

- Internal `evm-payment-transport.ts` plugs into the existing E2.5 submission
  adapter. Explicit HTTPS/fetch only; fresh chain checks, pending reads, raw
  broadcast, strict JSON-RPC validation, deadline and no automatic retries.
- No public write export, registry/default/schema/version/dependency change.
  Mock native/ERC20 wire tests use isolated durable stores and public synthetic
  signature fixtures, not a private key, actual signature operation or live RPC.
- At the E2.6 checkpoint, v2 could become unknown without a hash and the
  [v3 proposal](./docs/37-readonly-recovery-and-live-validation.md#e26-http-transport-and-hash-proposal)
  was unapproved/unimplemented. E2.7 now implements the approved opt-in protocol;
  legacy v2 retains its original behavior. Existing
  `paymentVerified:false`, finality `not-assessed` and resubmission refusal remain.
- 46 new tests; focused201, workspace1,679 (7 packages, no skips), strict test types,
  typecheck/build/help, built surfaces and full four-stage local gate passed
  (scripts135, tarball/standalone/install proof, tools160, CLI374). Catalog v2 stays
  30/30 with zero network/transactions. Counts overlap, not chain/model acceptance.
- [Validation receipt](./docs/evidence/evm-capability/2026-12-25-e26-transport-validation.json)
  and [catalog](./docs/evidence/evm-capability/2026-12-25-e26-transport-workflow-v2.json).
  All26 retained digests match, including the unchanged store, prior E2.5 runtime,
  historical inputs/lockfile and Stage A live report. No commit/push/release.

## Read next

1. [B2B product plan](./docs/32-b2b-agent-payment-product-plan.md): target and business acceptance.
2. [Version roadmap](./docs/24-next-release-roadmap.md): E1 → 2.0 → 2.1 → 2.2 → conditional 2.3.
3. [PLANS.md](./PLANS.md): E2.9 live self-transfer scope and remaining E2 gates.
4. [ADR-0002](./docs/adr/0002-zksync-os-capability-boundary.md): accepted EVM-first/EraVM boundary.

The [historical checkpoint index](./docs/history/checkpoints/README.md) preserves
previous snapshots and batch logs. They do not override the documents above.

## Current public baseline

- first proof path:
  `setup -> start -> wallet create --await-local -> next -> pay`
- explicit machine output: `zk-agent --json ...` or `zk-agent --format json|text ...`
- `start` is the public first-touch command; `next` is the canonical routing contract
- `pay` is the direct-send shortcut; `workflow pay` is its scoped form
- `mcp` and imports from `zk-agent-cli` / `zk-agent-cli/mcp` use `packages/agent-tools`
- `suite` is the default post-flagship packaged surface
- Agent Pay public shell:
  `submit -> payment next -> approval -> workspace -> handoff -> feed`
- current public hosted-preview proof:
  `payment publish -> payment serve -> verify-preview`
- boundary: local-first workbench and operator-controlled hosted preview, not
  a multi-tenant control plane or independent merchant settlement verification

## Current stable-line focus

- keep the shipped baseline stable while implementing the approved 2.0 boundary
- keep Agent Pay attached to the same runtime, not a second payment engine
- keep hosted-preview proof bounded; old hosted reports are dated evidence
- make machine-readable output explicit; do not scrape changing human CLI text
- retain `sed-lite` as the existing EraVM AA profile; not a new EVM default and
  not proof of constrained session-key execution
- keep `validate:release` as the minimum release gate; it does not authorize release

## Implemented development assets and open acceptance gaps

These are working-tree/development facts, not claims that 2.0 or B2B has shipped.

| Area | Available asset | Still missing / explicit boundary |
| --- | --- | --- |
| Protected native/token workflow | Shared validation, journal, exclusion, immutable execution binding, CLI/SDK/MCP wiring | Guarantees are bounded to the protected workflow, not funding/DeFi/low-level send |
| Legacy/custom adapters | Untrusted legacy requests and stores without the execution protocol cannot broadcast | No automatic provenance backfill, wallet migration, lock clearing or new-ID resend workaround |
| Recovery | Original-ID reconcile, optional complete receipt/envelope/log evidence on CLI/SDK/MCP, typed recovery plan | Single-RPC read-only source; `paymentVerified:false`, `finality:'not-assessed'`, `resubmissionAllowed:false` |
| Offline settlement/AA work | Retained test-only contract/AA checks; E2.2 projection reused by E2.4 opt-in read-only collection | Offline input or explicit single-RPC observations, not trusted token identity, confirmation policy or merchant settlement verification |
| Agent interfaces | MCP stdio baseline, explicit standard tool input schemas, thin SDK exports | No measured real-model payment reliability or framework-wide integration claim |
| Agent Pay | Request/approval/history/quote/local settlement/workspace/handoff/feed views | No enterprise authority, business-document deduplication, independent merchant verification or delivery reconciliation |
| Delegation | Explicit failure for session-key execution | `SESSION_KEY_NOT_SUPPORTED`; owner-key access is not bounded agent authority |
| OS/EVM candidate | Unsigned construction, dated preview reads, fixed read-only source, internal exact-byte protected EOA submission and explicit HTTP adapters | Public explicit workflow plus host signer/authorization validated by one genuine native self-transfer and original-ID recovery; no global/default write registration, ERC20/merchant/finality or B2B acceptance. Stock CLI cannot broadcast this path; legacy v1/v2 stay unchanged |

Implementation/evidence references:
[local execution protocol](./docs/26-local-execution-store.md),
[offline settlement](./docs/27-settlement-evidence-contract.md),
[sed-lite binding](./docs/28-sed-lite-execution-binding.md),
[versioned 30-scenario evaluation](./docs/25-workflow-evaluation.md).
The v2 30/30 and retained v1 29/30 observations are offline catalog results,
not chain/model success rates; prior validation detail remains in history.

## Testnet evidence — dated, not current balance checks

Era312, legacy300 and mainnet324 remain separate identities. Existing global
config and encrypted wallets were not migrated; the local config's mainnet
default is a known hazard. Always select and verify the test network/account.

| Evidence / date | Allowed conclusion | Not established |
| --- | --- | --- |
| [Two-network reads, 2026-12-24](./docs/evidence/network-readonly/2026-12-24-era312-baseline.json) | Dated Sepolia/Era312 observations | Historical300 deployments are not312 deployments |
| [312 integration reads, 2026-12-24](./docs/evidence/network-readonly/2026-12-24-era312-integration.json) | Registry, isolated RPC/public config and provider/tool/CLI reads | CLI transfer/AA/paymaster/payment acceptance |
| [Authorized deposit](./docs/evidence/network-funding/2026-12-24-era312-deposit.json) and [post-funding reads](./docs/evidence/network-funding/2026-12-24-era312-after-funding-baseline.json) | One completed 0.05-test-ETH SDK funding operation | Reusable funds authorization, current balance or public CLI bridge acceptance |
| [Contract estimates](./docs/evidence/contract-preflight/2026-12-24-era312-contracts.json) and [local validation](./docs/evidence/contract-preflight/2026-12-24-era312-validation.json) | Read-only EraVM deployment preflight | Deployment, hook activation or payment execution |

Details and configuration boundaries: [312 reference](./docs/30-era-testnet-312.md)
and [baseline history](./docs/29-testnet-baseline.md). New local setup defaults to
312 only when no existing config applies; this did not switch this machine's
existing default. The `ERA_TESTNET_DEFI_NOT_VALIDATED` gate stays in place.
The 312 Account + Hook proposal is **paused/unapproved**; the completed funding
authorization is consumed. OS public preview now has a [dated read-only baseline](./docs/33-evm-capability-baseline.md),
not payment, VM identity or constrained-delegation acceptance.

## Existing inputs and operational risks

- Reuse existing public test inputs; do not ask for a complete new environment.
  The ignored/untracked `.env` contains real test-wallet credentials as well as
  public config. Do not dump it, load all of it with dotenv, or read keys for probes.
- Saved deployment metadata under `packages/paymaster-test-assets/deployments/`
  and `packages/account-profiles/deployments/` is legacy300 history, not312/OS config.
- Default storage includes `main` and sed-lite wallet records. Their existence
  does not verify network, usable balance or authority; no decryption/migration
  was performed by this cleanup.
- Historical hosted evidence includes the September29 release rehearsals and
  October2 hosted-preview reports; no current endpoint availability or December
  payment acceptance follows from those reports. See [evidence index](./docs/evidence/README.md).
- Owner approved and applied the AGENTS.md authority-link clarification on
  2026-12-25: product scope/version order follow the B2B plan, version roadmap
  and PLANS; older productization priorities are historical, not the active roadmap.
- Owner-side revocation/rotation of the previously identified remote credential
  remains unconfirmed. No credential value is reproduced here.
- Direction approval does not authorize signing/authorization issuance, new
  credentials, deployments, funds, default switches, migrations, paid models,
  customer data, dependency changes, publishing or pushes.

## Documentation cleanup checkpoint — 2026-12-25

- Preserved full pre-cleanup PLANS, PROJECT_STATE, roadmap, architecture and dated
  research snapshots, with relocated relative Markdown links and history warnings.
- Current entries now separate product goal, version order, current batch,
  implementation reference, dated evidence and historical proposals.
- Removed release-check coupling to obsolete strategy text; added snapshot-field
  negative tests and actual-repository document assertions. Runtime is unchanged.
- Validation: release-script tests 103/103, links across 97 Markdown files,
  current-entry stale-reference/anchor search, tracked and new-file whitespace
  checks passed. The full runtime/build/release/chain gate was not rerun because
  this batch only changes documentation and its assertions.
- No new chain reads/writes, wallet/key access, evidence JSON edits, dependencies,
  version bump, commit, push or release. Pre-existing working-tree changes retained.

## Latest E1 checkpoint — 2026-12-25

- Core tuple/guard rejects unknown or mixed new-path capabilities and all broadcasts;
  legacy providers and existing registry/defaults remain unchanged.
- Internal ethers EIP1559 native/ERC20 builder and reused test-only settlement
  evidence cases are implemented; no CLI/SDK/MCP write adapter was added.
- Public preview probe made 6 reads, matched chain8022833 and rechecked block821774.
  [Report](./docs/evidence/network-readonly/2026-12-25-os-preview-readonly.json);
  [scope/matrix](./docs/33-evm-capability-baseline.md). No wallet/key access or signing.
- E1 complete: 33 core +44 construction/evidence +32 probe new checks (109 total).
  All7 test-bearing packages passed (1,167 tests, via package runs and full gate),
  plus135 release-script tests, strict new-test types, workspace typecheck/build
  and all4 unskipped `validate:release` stages. Markdown links98 files/whitespace
  passed. [Validation receipt](./docs/evidence/evm-capability/2026-12-25-e1-validation.json).
- The constructor is absent from provider/packaged SDK exports; builtin IDs remain
  300/312/324. E1 does not close live payment, delegation or real-model acceptance.
- No version bump, migration, dependencies, funds, deployments, paid models or release.

## E2.1 completed checkpoint — 2026-12-25

- Internal unsigned EVM adapter reuses E1 construction and existing v2 reservation,
  action binding, encrypted journal, request locks and recovery. No second engine.
- Optional `unsignedEvaluation` binds exact unsigned bytes (including nonce/fees),
  with an explicit non-authorization sentinel, never a submitted txHash.
- Store/low-level/workflow submission gates reject evaluation identities; removing
  the marker cannot repurpose the same ID. Recovery is an explicit manual stop.
- New focused checks: core27 + wallet28 + CLI/SDK/MCP3 =58; passed.
  All7 test-bearing packages passed (1,225 tests, including the new focused checks).
  Strict new-test types, workspace typecheck/build, full4-stage release gate with
  no skips and135 release-script tests passed. Original L1 catalog v2:30/30;
  not real-model or onchain success. Links99 files and whitespace pass.
- [Validation receipt](./docs/evidence/evm-capability/2026-12-25-e2-unsigned-validation.json)
  and [retained-catalog report](./docs/evidence/evm-capability/2026-12-25-e2-unsigned-workflow-v2.json).
- [Scope and compatibility](./docs/34-unsigned-evm-journal-adapter.md).
- No live-chain reads/writes, user wallet/key access, signing, migration, deployment,
  default/registry change, dependencies, version bump, publishing or pushes.

## Latest E2.2 completed checkpoint — 2026-12-25

- Internal offline evidence adapter reuses original-ID recovery (one inspect),
  existing receipt/envelope validation and the shared request/action matcher.
  No second journal/state engine, migration or public CLI/SDK/MCP entrypoint.
- Separate inclusion, exact native/ERC20 envelope, asset observations and explicitly
  unassessed confirmation. Only the v2 candidate EOA/EIP1559/native-fee binding is
  interpreted. Caller-supplied logs are not token identity or completeness proof.
- E2.1 IDs remain non-submit. Assessment does not rewrite files, clear locks,
  certify approval/payment/finality or allow resend, including unknown outcomes.
- 159 new core checks plus1 deterministic smoke regression. A fresh `pnpm test`
  passed all7 test-bearing packages (1,385 tests). Strict core-test types,
  workspace typecheck/build, source help and the full4-stage release gate passed
  without skips (135 script checks; tools160/CLI370). Original L1 catalog v2:30/30;
  zero catalog network attempts/real transactions, not model/chain success.
- First gate attempt stalled in a pre-existing hosted-recovery late close-listener
  race and was interrupted, not passed. Fixed the listener timing; the new fixture
  forces actual child close before expiry I/O returns. Complete reruns passed.
- [Scope](./docs/35-offline-payment-evidence.md),
  [validation receipt](./docs/evidence/evm-capability/2026-12-25-e2-payment-evidence-validation.json)
  and [catalog report](./docs/evidence/evm-capability/2026-12-25-e2-payment-evidence-workflow-v2.json).
  Links100 files and whitespace/JSON checks passed. Historical model/catalog unchanged.
- No new live chain probes, user wallet/key access, signing, funds, deployments,
  registry/default changes, dependencies, version bump, publishing or pushes.

## Latest E2.3 completed checkpoint — 2026-12-25

- Existing receipt reader now shares a private implementation with an internal
  full-log variant; old call count/output/log-optional behavior remains intact.
  Internal collector brackets the existing envelope reader with two chain/receipt/
  canonical-block/log snapshots (8 reads when included,6 when absent). No retries.
- Complete unfiltered logs have strict identity/shape/unique-index/removed checks;
  nested arrays are captured before awaiting block reads. Changed bookends or
  incompatible envelope blocks fail closed. Errors do not expose RPC credentials.
- Native/ERC20 mock-RPC handoff into E2.2 against real isolated journals passes;
  journal bytes, non-resubmit barrier and permanent unsigned rejection are retained.
  Single-node matching is not honesty, atomicity, authorization, asset identity or finality.
- 89 new tests; fresh full workspace1,474 tests with no skips. Strict test types,
  workspace typecheck/build, source help and complete release gate passed
  (scripts135; local tarball/standalone/install proof; tools160; CLI370).
  Original L1 catalog remains30/30 with network/real-transaction counters0.
- Built core/provider/SDK/MCP expose none of the new internal functions; built-in
  IDs remain300/312/324. E2.2's22 implementation/toolchain digests remain unchanged.
- Re-read official OS candidate network-details and FAQ pages; this source review
  does not establish an executable candidate finality policy. No threshold selected.
- [Scope/trust model](./docs/36-readonly-payment-evidence.md),
  [validation receipt](./docs/evidence/evm-capability/2026-12-25-e23-readonly-evidence-validation.json)
  and [catalog report](./docs/evidence/evm-capability/2026-12-25-e23-readonly-evidence-workflow-v2.json).
  No live RPC, signer/approval issuance, funds, deployments, defaults, migration,
  dependency/version change, commit, push or publication in this batch.

## E2.4 completed checkpoint — 2026-12-25

- Existing original-ID recovery CLI/tool/SDK/MCP now accepts explicit
  `includePaymentEvidence` / `--include-payment-evidence` with receipt-read approval.
  Default output/read behavior remains unchanged. One original journal snapshot
  drives the bounded default-provider collector and reused E2.2 assessment.
- Added optional provider read capability and strict four-method HTTP transport;
  fixed candidate8022833 source is read-only, not writable registry/default support.
  Missing/unsigned IDs make zero RPC calls; original journal/lock bytes remain intact.
- Native/ERC20 mock HTTP exercises all four entrypoints. 101 new tests; fresh
  workspace1,575 tests with no skips, strict new-test types, typecheck/build, help,
  built exports/schema and complete release gate passed (scripts135; local package
  proof; tools160; CLI374). Unchanged L1 catalog v2:30/30, zero network/transactions.
- [Guide/live-test stages](./docs/37-readonly-recovery-and-live-validation.md),
  [validation receipt](./docs/evidence/evm-capability/2026-12-25-e24-recovery-validation.json)
  and [catalog report](./docs/evidence/evm-capability/2026-12-25-e24-recovery-workflow-v2.json).
  These are local mock/regression results, not finality, authorization, trusted asset,
  merchant settlement or real-model acceptance. Production verification stays false.
- Standard CLI/default tool context still loads `.env`; do not use that bootstrap
  for credential-isolated live reads. The guide provides explicit core/provider
  dependencies instead. No live RPC, real credentials, signing, funds, deployments,
  defaults, migration, dependency/version changes, commits, pushes or publication.

## Live-test Stage A completed — 2026-12-25

- Owner approved exactly one six-read public probe, with no wallet/credential,
  signing, funds or deployment scope. Executed once using the existing script,
  empty inherited environment except PATH, plus a temporary credential-file guard.
- Actual chain8022833 matched twice; block822079 and its hash/timestamp/base fee
  were rechecked unchanged. All6 read requests succeeded; no retries or fallback.
- [Raw report](./docs/evidence/network-readonly/2026-12-25-e24-os-preview-readonly.json)
  and [validation receipt](./docs/evidence/network-readonly/2026-12-25-e24-os-preview-validation.json).
  Previous report/source digests are unchanged. Stage A is only a single-source
  network observation, not VM identity, payment, finality or write acceptance.
- Stage B original-transaction recovery was not run; no journal, hash or wallet
  was selected. Stages C/D still require protected signer/write integration and
  explicit account/recipient/amount/fee/asset authorization. This read approval
  is consumed; it does not permit another probe or a transaction query/write.

## E2.5 completed checkpoint — 2026-12-25 (internal injected scope)

- Internal `evm-payment-submission.ts` reuses exact EIP1559 construction and the
  existing v2 store. It accepts explicit original request/action, nonce/gas/fees
  and injected signer/transport, with no wallet/env/RPC construction or public export.
- It checks chain/EOA code/pending nonce/worst-case balance/signer, exact signed
  bytes and recovered sender, rechecks chain, and requires one broadcast-method
  response hash to match. All callbacks start behind durable `submitting`.
- Focused227 checks passed, including58 new adapter checks and native/ERC20
  mock submission→same-ID complete evidence recovery. Fresh full workspace1,633
  tests passed with no skips, plus strict test types, typecheck/build, help, built
  export/schema/registry checks and full four-stage release gate (scripts135;
  local package proof; tools160; CLI374). Original catalog v2:30/30, zero network/
  real transactions; not chain/model acceptance. Counts overlap.
- [Validation receipt](./docs/evidence/evm-capability/2026-12-25-e25-submission-validation.json)
  and [catalog report](./docs/evidence/evm-capability/2026-12-25-e25-submission-workflow-v2.json).
  All18 E2.4 source/toolchain digests, historical model/catalog/lockfile and prior
  Stage A live report unchanged. No schema/dependency/version/default changes.
- No real RPC, private key or actual signing. Injected clients are trusted and
  must not hide retries, cached-chain declarations or signer-side broadcasts.
  Unknown preflight/sign/broadcast is non-retryable; lost/contradictory broadcast
  acknowledgment can leave no persisted hash under that legacy v2 protocol.
  E2.7 adds opt-in v3 without changing those historical requests.
- At that checkpoint, public OS workflow/signer/transport registration was open;
  E2.8 now supplies explicit host wiring, not global/default provider registration.
  E2.9 above later exercises one genuine-signer self-transfer; sender/asset policy,
  broader live payment, finality and B2B remain open.
  No existing evaluation ID is promoted.

## Immediate restart

Use the remaining E2 gates in [PLANS.md](./PLANS.md), not another journal/model.
The six-read OS probe, five-read account preflight and E2.9 single-transfer grants
are all consumed. Do not query/sign/send again under them or resume the old312
deployment. No default-chain switch is authorized.

E2.9 now supplies a genuine original v3 request/hash and bounded receipt/envelope
bookends. Its permanent journal and one-run claim must remain in their original
storage root. Local recovery is available with no signer; any new RPC observation
requires a new bounded scope. Never replace the ID, clear locks or retry payment.
See the [E2.9 record](./docs/38-public-evm-payment-workflow.md#e29-authorized-native-self-transfer).

Next: recipient/asset trust and a supported network confirmation policy, then
separately approved non-self native/ERC20 validation. Business-document deduplication,
independent merchant receipt/delivery and B2B acceptance remain subsequent gates.
The one successful self-transfer is not general signing/delegation, live-failure
acceptance, finality, verified payment or release readiness.
