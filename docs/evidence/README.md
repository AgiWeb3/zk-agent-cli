# Evidence Index

This directory is the entrypoint for repo-tracked release evidence.

Use it when the question is about:

- what evidence backed the RC line
- what evidence backed the first stable cut
- which repo-tracked review artifact is the newest baseline

## E2.22 Fresh bounded preflight / native operator preparation — 2026-12-26

- [Primary read evidence](./evm-capability/2026-12-26-e222-readonly-native-preparation.json)
  and [validation / exact native candidate](./evm-capability/2026-12-26-e222-readonly-native-preparation-validation.json).
- New64-read/2-signature/2-broadcast batch approved. Actual16 read attempts,
  zero real credential reads/signatures/broadcasts; remaining48 reads allocated
  18 native submit+recovery /30 later ERC20. No retries/polling/replacement IDs.
- Human reports public signer/TTY ready. Exact normal-native source/built preview
  matches; synthetic10-read submission/8-read cold recovery proof is not a new
  live payment. Human approval/unlock, ERC20 phase and publication remain pending.

## E2.21 One-shot abnormal-response host — 2026-12-26

- [Offline validation](./evm-capability/2026-12-26-e221-one-shot-host-validation.json)
  and [operator boundary/runbook](../44-keystore-tty-live-acceptance.md).
- Source-only ERC20 matching-ACK discard, sealed public plan/runtime sources,
  exclusive durable submit/recover claims and a shared read-attempt budget.
- Synthetic credentials/RPC and actual POSIX PTY tests only; no real wallet,
  RPC, signature, broadcast or new payment. E2.20's read grant stays consumed.
- Keystore/TTY live acceptance, abnormal-live acceptance and the new artifact's
  full package/install gate remain open; no publication is authorized.

## E2.20 Bounded OS read-only payment preflight — 2026-12-26

- [Primary RPC evidence](./evm-capability/2026-12-26-e220-readonly-payment-preflight.json)
  and [local validation/audit](./evm-capability/2026-12-26-e220-readonly-preflight-validation.json).
- Fresh grant: official chain/endpoint verification plus16 read-only calls;
  actual16, no retry/poll/fallback or `.env`/Keystore reads, unlock/sign/broadcast.
- Fixed-block balances/code/decimals, pending nonce, node gas price and unsigned
  native/ERC20 estimates only. No Keystore/TTY live-payment or abnormal-live
  acceptance. Grant consumed; [runbook](../44-keystore-tty-live-acceptance.md).

## E2.13 MCP host profiles / SDK declarations — 2026-12-26

- [Follow-up validation receipt](./evm-capability/2026-12-26-e213-mcp-profiles-sdk-types-validation.json)
  and [review/remaining boundaries](../41-interface-mcp-skills-review.md).
- Host-only authority profiles, explicit read-only launch config, literal-true
  sensitive-backup flag and real independent SDK/MCP type consumer validation.
- Final workspace1,951 tests, typecheck/build, strict test types and all four
  unskipped release-gate stages passed. Five new cases plus backup-flag assertions.
  No published version, genuine credentials/RPC/funds, cached plugin installation
  or B2B acceptance.

## E2.13 interface, MCP and Skills review — 2026-12-26

- [Review](../41-interface-mcp-skills-review.md) and
  [local validation receipt](./evm-capability/2026-12-26-e213-interface-review-validation.json).
- 34 CLI roots/157 leaf commands,63 standard tools/explicit MCP schemas plus
  one helper; nine Skills after adding the separate OS operator guide.
- Fixed default lifecycle-tool execution-key redaction; public SDK recovery-reader
  injection, conservative MCP effect hints and source skill/command parity have
  nine new regression cases. Workspace1,946, typecheck/build and full unskipped
  release gate passed; no genuine key or wallet access.
- At that checkpoint SDK declarations were not delivered; the separate follow-up
  above addresses them. Full CLI/B2B tool parity and real ERC20/business acceptance
  remain unclaimed. No genuine credentials/RPC/funds.

## E2.13 supervised OS operator / independent Keystore — 2026-12-26

- [Local validation receipt](./evm-capability/2026-12-26-e213-os-operator-keystore-validation.json)
  and [operator runbook](../40-os-payment-operator.md).
- Native-only explicit config, hidden terminal Keystore/approval and original-ID
  recovery use the existing v3 runtime; no credential migration or MCP approval.
- 52 new cases (focused50 + packaged2), initial workspace1,936, final gate CLI446/
  tools160/scripts135, typecheck/build and actual-PTY hidden-input checks passed;
  counts overlap. Final CLI gate includes the supplementary owner test. No skips.
- First gate had five startup/service timeouts; bounding test-file parallelism4
  made all40 affected-file tests and the full rerun pass. No KDF/deadline/assertion
  weakening. No genuine account keys, RPC, funds, deployment or release.

## E2.12 authorized distinct-recipient native payment — 2026-12-26

- [Live report](./evm-capability/2026-12-26-e212-os-native-recipient.json) and
  [validation receipt](./evm-capability/2026-12-26-e212-os-native-recipient-validation.json).
- Exact user-supplied recipient,0.000001ETH, OS candidate8022833, block825245
  included-success. Recipient balance observed0 ->0.000001ETH; actual gas
  fee0.00000336313215ETH, below0.0001ETH approval.
- 30 read RPC, one signature/broadcast. Existing public workflow, exact host
  pins and E2.11 check, durable hash, original-ID complete evidence/current-host
  assessment, replay refusal and separate-process local reopen exercised.
- Host18/current regression196 passed before execution, no skips. Source,
  schemas, defaults, dependencies and versions unchanged; E2.11 full gates
  retained, not rerun. Post-run scripts135/links104 passed, no skips.
- Grant consumed; retain the new journal/claim. No E2.9 journal access, further
  transfer, deployment, paid model, commit/push/release. This is not authenticated
  merchant ownership/delivery, ERC20, finality or B2B acceptance.

## E2.11 explicit read-only preflight — 2026-12-26

- [Local validation receipt](./evm-capability/2026-12-26-e211-readonly-preflight-validation.json)
  (passed) and [usage](../38-public-evm-payment-workflow.md#e211-explicit-read-only-preflight-before-the-first-attempt).
- Host-only explicit read access checks the original unattempted v3 payment
  before its durable submission attempt; no journal mutation, approval or signer.
  Shared submission checks retain their original ordering and always rerun.
- Pending observations are non-atomic, not token balance, gas/execution simulation,
  trusted merchant/asset, finality, authorization, fee reservation or live acceptance.
  Prior evidence is unchanged; no genuine RPC/signing/funds, commit/push/release.
- 38 new tests; focused240 plus two supplemental wire cases; workspace1,885,
  no skips; strict test types and typecheck/build/help passed. Full unskipped
  gate: scripts135, links104, package/standalone/offline install/SDK/MCP/relay,
  tools160, CLI403. Built SDK checks passed; catalog v2 stays30/30, zero network/
  real transactions. Counts overlap, not chain/model/merchant acceptance.

## E2.10 host payment policy — 2026-12-26

- [Local validation receipt](./evm-capability/2026-12-26-e210-host-payment-policy-validation.json)
  (passed), [retained catalog v2](./evm-capability/2026-12-26-e210-host-policy-workflow-v2.json)
  and [policy scope](../39-host-payment-policy.md).
- Host-only exact request/recipient/asset/fee pins, ERC20 pre-sign runtime check,
  and current-host-policy testnet-inclusion assessment on original-ID recovery.
  No extra recovery RPC, no genuine signature, funds or new live acceptance.
- This is not asset/merchant identity, historical approval authentication,
  L1 finality or B2B settlement; all verified flags remain false and no resend.
  E2.9 evidence and consumed one-run authorization remain unchanged.
- 50 new tests; focused464; workspace1,847, no skips; strict test types and
  typecheck/build/help passed. Full gate: scripts135, links104, package/standalone/
  offline install/SDK/MCP, tools160, CLI394. Built SDK policy probes passed;
  catalog v2 stays30/30 with zero network/transactions. Counts overlap.

## E2.9 authorized OS native self-transfer — 2026-12-25

- [Live report](./evm-capability/2026-12-25-e29-os-self-transfer.json) and
  [validation receipt](./evm-capability/2026-12-25-e29-os-self-transfer-validation.json).
- Public v3 workflow, genuine matched test signer, one0.000001-ETH self-transfer,
  one signature/broadcast,21 RPC requests (20 reads). Included-success observed at
  block823524; actual gas fee0.0000034192935 ETH, below the0.0001-ETH limit.
- Official chain/RPC check was saved before RPC. Exact frozen-preview authorization,
  durable original hash, same-ID evidence/replay refusal and separate-process local
  recovery exercised. Host39 + current regressions197 passed before execution.
- Self-transfer is not merchant settlement. All verified flags false, finality
  not-assessed, resubmission forbidden; no ERC20/B2B/live fault-injection acceptance.
  Journal/claim retained, authorization consumed. No runtime/default/dependency change.

## Authorized OS public-account preflight — 2026-12-25

- [Live account report](./network-readonly/2026-12-25-e28-os-account-preflight.json)
  and [validation receipt](./network-readonly/2026-12-25-e28-os-account-preflight-validation.json).
- Exactly five authorized RPC reads, chain8022833 rechecked; public test account
  observed empty pending code, nonce0 and `0.048049523753175200` test ETH.
  No fees/signer/transaction/payment/B2B acceptance; one pending, non-block-pinned
  public-RPC observation. No wallet/key/journal access or write operation.
- Temporary harness passed17 mock controls before the run; retained source and
  historical evidence digests match. No retry; this separate read grant is consumed.
- Official-page verification timing is recorded accurately: lookup attempts began
  before RPC, but durable successful page verification was captured after RPC.
  Corrected source-check metadata only; no RPC result or timestamp was changed.

## E2.8 public EVM workflow and host authorization — 2026-12-25

- [Public workflow scope](../38-public-evm-payment-workflow.md): explicit
  CLI/SDK/MCP reservation/preview; broadcast only with trusted host signer,
  transport and exact-payment authorization. Same v3 store; no raw public submit.
- [Validation receipt](./evm-capability/2026-12-25-e28-public-workflow-validation.json) and
  [retained catalog v2](./evm-capability/2026-12-25-e28-public-workflow-v2.json).
- 50 new/focused222/workspace1,797 tests (no skips), strict test types, typecheck/
  build/help and source/built CLI probes passed. Full unskipped gate: scripts135,
  links103, local package/clean install/SDK/MCP proof, tools160, CLI389.
  Catalog v2 remains30/30; all34 retained digests match. Counts overlap.
  Mock-only, no real wallet/key/RPC/signing/funds/deployment/default change.
  This is not live-chain or B2B release acceptance.

## E2.7 opt-in v3 durable signed-hash protocol — 2026-12-25

- Explicitly approved and implemented for new opted-in requests only; default
  allocation stays v2, no legacy migration and no automatic resend.
- 68 new tests, focused295, workspace1,747 (no skips), strict types/build/help,
  built surfaces and full unskipped gate passed (scripts135; local package proof;
  tools160; CLI378). First gate failed two unchanged timing/cleanup cases;
  isolated13/13 and unchanged full rerun passed, with no relaxed assertions.
- Mock HTTP/isolated stores, four process-kill points, concurrent workers and
  original-hash CLI/SDK/MCP recovery; no real signing/RPC. All24 retained digests
  match; catalog v2 stays30/30 with zero network/transactions. Counts overlap.
- [Validation receipt](./evm-capability/2026-12-25-e27-signed-hash-validation.json) and
  [retained catalog v2](./evm-capability/2026-12-25-e27-signed-hash-workflow-v2.json).
- [Protocol and failure matrix](../37-readonly-recovery-and-live-validation.md#e27-durable-signed-hash-protocol).
  At this checkpoint public workflow/trusted-signer wiring was open; E2.8 above
  adds explicit host wiring. Genuine signer/live payment acceptance remains open.

## E2.6 explicit HTTP payment transport — 2026-12-25 (checkpoint)

- [Validation receipt](./evm-capability/2026-12-25-e26-transport-validation.json):
  46 new mock wire/integration tests; focused201, workspace1,679 (no skips), strict
  types/build/help/built APIs and full unskipped gate (scripts135; local package;
  tools160; CLI374). All26 retained digests match. Counts overlap and do not
  measure live payment or real-agent success.
- [Transport and pending hash protocol](../37-readonly-recovery-and-live-validation.md#e26-http-transport-and-hash-proposal):
  explicit HTTPS/fetch, fresh chain checks, pending reads, raw broadcast and no
  retry. Real durable store with mock HTTP only; no private key, actual signing
  or live RPC. At this checkpoint, public writes awaited hash-protocol approval;
  E2.7 above supersedes that decision state, not the historical test results.
- Existing v2 unknown-without-hash behavior is tested, not fixed or relabeled.
  The v3 protocol was then a proposal; E2.7 implements it only for explicit new requests.
- [Unchanged catalog v2](./evm-capability/2026-12-25-e26-transport-workflow-v2.json):
  30/30 retained criteria, zero network attempts/real transactions; a separate
  batch report, not evidence that the new transport has run on chain.

## E2.5 protected EOA first-submission adapter — 2026-12-25

- [Validation receipt](./evm-capability/2026-12-25-e25-submission-validation.json):
  58 new tests; focused227, full workspace1,633, strict types/build/help/built APIs
  and full unskipped gate (scripts135; local package; tools160; CLI374). Native/ERC20
  mock submission→same-ID recovery and no-retry fault barriers pass. Counts overlap;
  these are local checks, not live-chain or real-model acceptance.
- [Unchanged catalog v2](./evm-capability/2026-12-25-e25-submission-workflow-v2.json):
  independent batch report; retained L1 criteria, not signed-transaction or chain coverage.
- [Scope and limitations](../37-readonly-recovery-and-live-validation.md#e25受保护eoa首次提交适配内部未注册):
  no public export/default registration, real RPC, private key or actual signing.
  Unknown broadcast can lack a persisted hash; no automatic recovery/resend claim.

## Live-test Stage A public reads — 2026-12-25

- [New raw observation](./network-readonly/2026-12-25-e24-os-preview-readonly.json):
  one authorized run,6 read requests, chain8022833 and pinned block822079 rechecked.
  No retries, `.env`, wallet/journal, signing, funds, deployments or default changes.
- [Validation receipt](./network-readonly/2026-12-25-e24-os-preview-validation.json):
  mock probe tests, raw-output/file-mode/identity/budget checks and unchanged prior
  reports/source digests. The single-run read approval is consumed.
- Only Stage A has passed live observation; original-tx recovery, protected first
  payment, trusted assets/finality and B2B remain separate, uncompleted live gates.

## E2.4 original-ID public read-only recovery — 2026-12-25

- [Validation receipt](./evm-capability/2026-12-25-e24-recovery-validation.json):
  101 new core/HTTP/CLI checks; workspace1,575 tests, strict types/build, built
  exports/schema and full unskipped gate (scripts135; local package; tools160; CLI374).
  Counts overlap; not live-chain or real-model acceptance.
- [Unchanged catalog v2](./evm-capability/2026-12-25-e24-recovery-workflow-v2.json):
  independent batch30/30; zero network attempts/real transactions.
- [Public usage and staged live-test gates](../37-readonly-recovery-and-live-validation.md):
  existing CLI/SDK/MCP opt-in, single-RPC limits, unsigned zero-RPC/non-submit.
  Standard CLI still loads `.env`; explicit dependencies avoid that bootstrap.
  No live RPC, wallet credentials, writes, verified payment or resend permission.

## E2.3 read-only complete-log snapshots — 2026-12-25

- [Validation receipt](./evm-capability/2026-12-25-e23-readonly-evidence-validation.json):
  89 new provider checks, full workspace1,474 tests, strict types/build and complete
  unskipped release gate (scripts135; local package; tools160; CLI370). Counts overlap.
- [Unchanged catalog v2](./evm-capability/2026-12-25-e23-readonly-evidence-workflow-v2.json):
  independent batch30/30; not model or chain-payment acceptance.
- [Scope and source review](../36-readonly-payment-evidence.md): mock-only collection,
  single-RPC completeness/consistency limits; official pages re-read, no finality policy.
  No wallet credentials, live RPC, verified payment, writes or resend permission.

## E2.2 offline payment evidence — 2026-12-25

- [Validation receipt](./evm-capability/2026-12-25-e2-payment-evidence-validation.json):
  159 new core checks +1 deterministic smoke regression; all7 packages1,385 tests,
  strict types/build and the full unskipped gate (135 script checks). The initial
  smoke-race stall and repair are retained; offline observations only.
- [Unchanged catalog v2](./evm-capability/2026-12-25-e2-payment-evidence-workflow-v2.json):
  independent batch report; not real-model or chain-payment acceptance.
- [Scope](../35-offline-payment-evidence.md): existing journal/recovery, separate
  inclusion/action/asset/confirmation. No verified payment, writes or resend.

## E2.1 local unsigned journal — 2026-12-25

- [Validation receipt](./evm-capability/2026-12-25-e2-unsigned-validation.json):
  58 new focused checks; all7 test-bearing packages1,225 tests,135 release-script
  checks, strict types/build and the full four-stage gate with no skips. Counts
  overlap; no real-model or chain-payment success is implied.
- [Unchanged catalog v2 regression](./evm-capability/2026-12-25-e2-unsigned-workflow-v2.json):
  original30/30 L1 offline wrapper scenarios; no modified criteria, live RPC or funds.
- [Scope and additive v2 marker](../34-unsigned-evm-journal-adapter.md):
  one existing journal/lock/recovery path, unsigned bytes bound, submission forbidden.
  E2 payment/settlement and production sender/asset/confirmation trust remain open.

## E1 OS preview — 2026-12-25

- [E1 validation receipt](./evm-capability/2026-12-25-e1-validation.json):
  109 new focused checks, 1,167 package tests, 135 release-script tests, strict
  types/build and the full four-stage machine gate. Counts overlap as documented;
  no real-model or payment success rate is implied.

- [OS read-only observation](./network-readonly/2026-12-25-os-preview-readonly.json):
  6 public RPC reads, chain8022833 and pinned block821774 rechecked. No wallet,
  key, signing, funding, write registration or payment verification.
- [Capability / unsigned EVM construction scope](../33-evm-capability-baseline.md):
  offline tests and real RPC evidence are separate; no VM or settlement proof.

## Earlier evidence sets

- [312 contract preflight](./contract-preflight/2026-12-24-era312-contracts.json)
  Independent SDK deployment quotes for the existing account and three hooks,
  with artifact/dependency identities, entrypoint code and chain/block rechecks.
  Read-only/no-key and no deployment authorization; not a batch simulation,
  signed fee cap, AA/paymaster execution or payment settlement acceptance.
  [Compilation/test/source-digest receipt](./contract-preflight/2026-12-24-era312-validation.json).

- [312 authorized funding](./network-funding/2026-12-24-era312-deposit.json)
  One owner-approved `0.05` test-ETH SDK deposit from Sepolia to312, with a
  `0.005` total-fee ceiling, exact calldata/signer checks and a single durable
  broadcast intent. L1/L2 execution and recipient balance are confirmed;
  [post-funding read-only baseline](./network-funding/2026-12-24-era312-after-funding-baseline.json)
  independently matches the receipt balances. This does not enable the public
  CLI bridge or establish protocol finality or agent/payment acceptance.

- [312 baseline](./network-readonly/2026-12-24-era312-baseline.json) and
  [312 integration / validation](./network-readonly/2026-12-24-era312-integration.json)
  Independent chain-312 registry and new public namespace. SDK, provider, tool and
  packaged CLI read-only observations, legacy mismatch rejection and local checks.
  No wallet/session migration, signing, funding, deployment or payment acceptance.
  [Migration boundary](../30-era-testnet-312.md). Earlier reports below remain
  historical; their registry limitations describe those earlier checkpoints.

- [./network-readonly/2026-12-24-product-baseline.json](./network-readonly/2026-12-24-product-baseline.json)
  Fresh, rerunnable product-aligned read-only baseline: L1 configured-wallet funds,
  explicit Era-312 code/balance observations and network/block identity rechecks.
  Collection success is not product support or live payment acceptance.
  [Validation receipt](./network-readonly/2026-12-24-product-validation.json) and
  [acceptance matrix](../29-testnet-baseline.md) separate offline checks, live
  observations and commercialization blockers; no keys, signing or spending.

- [./network-readonly/2026-12-24-chain-guard.json](./network-readonly/2026-12-24-chain-guard.json)
  Fail-closed wallet chain-identity fix: 51 focused regressions, offline create2
  prediction retained, and real provider/tool/CLI rejection against the existing Era endpoint.
  Bounded identity probes; no chain-312 registration, session migration, independent
  DeFi/L1 guard changes, funding, deployment or payment acceptance.

- [./network-readonly/2026-12-23-testnets.json](./network-readonly/2026-12-23-testnets.json)
  Live read-only Era / Ethereum Sepolia checkpoint. Era RPC reports 312 while the
  product expects and incorrectly labels generic reads as 300; configured legacy
  app addresses have no code on 312. L1 balance/token reads work; original-chain
  receipt/envelope readers reject mismatches. No signing, funding, deployment,
  finality, bridge lifecycle, paymaster execution or model acceptance.

- [./transaction-observation/2026-12-23-local.json](./transaction-observation/2026-12-23-local.json)
  Batch-8 opt-in RPC envelope evidence: 100 focused checks (58 newly added),
  996 workspace tests, strict focused-test typecheck and full local release gate.
  Actual packed SDK smoke uses fake normalized callbacks; no live RPC, signing,
  internal AA execution, deployed-profile, asset/finality or model validation.
- [./workflow-evaluation/2026-12-23-envelope-v2.json](./workflow-evaluation/2026-12-23-envelope-v2.json)
  Unchanged v2 submission catalog: 30/30 twice with identical prior observations.
  This is not envelope/receipt semantic coverage or a real-agent success rate.
- [./workflow-evaluation/2026-12-23-envelope-v1.json](./workflow-evaluation/2026-12-23-envelope-v1.json)
  Original v1 criteria: 29/30, P05 only, strict exit 1; historical evidence retained.

- [./workflow-evaluation/2026-12-22-binding-v2.json](./workflow-evaluation/2026-12-22-binding-v2.json)
  Historical batch-7 code against unchanged catalog v2: 30/30, identical across two
  complete runs and prior batch observations. Submission regression, not binding
  field coverage or model/chain success.
- [./workflow-evaluation/2026-12-22-binding-v1.json](./workflow-evaluation/2026-12-22-binding-v1.json)
  Unchanged v1 criteria: 29/30, only historical P05 difference, strict exit 1.
  No historical catalog/report was overwritten.

- [./execution-binding/2026-12-22-local.json](./execution-binding/2026-12-22-local.json)
  Batch-7 binding/compatibility evidence: 112 focused checks (including existing
  regressions), 83 newly added tests. New-request v2, unchanged v1 continuation,
  custom adapter negotiation, provider declarations, CLI/MCP and process/fault barriers.
  Not deployed-profile/payment/finality or model/chain success verification.

- [./sed-lite-execution/2026-12-22-offline.json](./sed-lite-execution/2026-12-22-offline.json)
  Batch-6 candidate AA adapter: 94 offline checks, including actual installed SDK
  population with no key/provider calls/signing. Struct/binding/block/hash inputs
  are fixtures, not VM execution or deployed-profile/payment verification.
  See the [binding proposal](../28-sed-lite-execution-binding.md); no schema change is enabled.

- [./settlement-contract/2026-12-22-offline.json](./settlement-contract/2026-12-22-offline.json)
  Batch-5 executable design: 123 offline contract tests, no production verification
  API or enabled finality policy. Model/test digests and individual test outcomes;
  not real contracts, model tasks or chain settlement. See the [contract](../27-settlement-evidence-contract.md).

- [./workflow-evaluation/2026-12-22-reconciliation-v2.json](./workflow-evaluation/2026-12-22-reconciliation-v2.json)
  Historical batch-4 submission regression, unchanged L1 catalog v2: 30/30. Two runs
  have identical observations and match batch 3. This catalog does not exercise
  receipt queries; those have separate core/provider/tool/CLI/MCP tests described
  in the [protocol guide](../26-local-execution-store.md).
- [./workflow-evaluation/2026-12-22-reconciliation-v1.json](./workflow-evaluation/2026-12-22-reconciliation-v1.json)
  Historical batch-4 code against unchanged v1 criteria: 29/30, P05 only, strict exit 1.
  Neither report is a real-model, live-chain or receipt-settlement success rate.

- [./workflow-evaluation/2026-12-22-protected-v2.json](./workflow-evaluation/2026-12-22-protected-v2.json)
  Historical batch-3 protected-workflow L1 catalog v2: 30 pass / 0 unmet / 0 driver errors.
  Actual CLI/tools share the submission boundary; not agent/model or chain success.
- [./workflow-evaluation/2026-12-22-protected-v1.json](./workflow-evaluation/2026-12-22-protected-v1.json)
  Historical batch-3 implementation against unchanged v1 criteria: 29 pass / 1 unmet / 0
  errors, strict exit 1. P05 is the conservative unknown error-contract difference;
  R03-R05 pass. Catalog v2 strengthens P05 with a same-request retry, not weaker
  submission counts. See the [evaluation guide](../25-workflow-evaluation.md).

- [./workflow-evaluation/2026-12-22-input-validation.json](./workflow-evaluation/2026-12-22-input-validation.json)
  Historical batch-2 L1 evaluation: 27 pass / 3 unmet / 0 driver errors. Journal
  foundations were not connected to payment paths at that checkpoint.

- [./workflow-evaluation/2026-12-22-baseline.json](./workflow-evaluation/2026-12-22-baseline.json)
  Historical first-batch L1 evaluation: 24 pass / 6 unmet / 0 driver errors; not a
  release approval or agent task-success rate. See the
  [evaluation guide](../25-workflow-evaluation.md).
- [./release-stage-reviews/README.md](./release-stage-reviews/README.md)
  RC review artifacts and earlier stage evidence
- [./release-final-reviews/README.md](./release-final-reviews/README.md)
  final-release rehearsal artifacts behind the first stable cut

Current meaning:

- treat these as traceability and release-discipline records
- do not treat them as the main product-entry docs
- start with [../../README.md](../../README.md) and
  [../../packages/zk-agent-cli/README.md](../../packages/zk-agent-cli/README.md)
  when the question is current product behavior
