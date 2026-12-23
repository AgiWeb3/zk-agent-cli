# Evidence Index

This directory is the entrypoint for repo-tracked release evidence.

Use it when the question is about:

- what evidence backed the RC line
- what evidence backed the first stable cut
- which repo-tracked review artifact is the newest baseline

Current evidence sets:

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
