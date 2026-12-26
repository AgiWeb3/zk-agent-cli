# Agent Pay Architecture Reference

Updated: 2026-12-25. This file records existing package responsibilities and
compatibility constraints, not a second product roadmap or mandatory refactor list.

- Product target: [B2B plan](./32-b2b-agent-payment-product-plan.md).
- Version order: [roadmap](./24-next-release-roadmap.md).
- Active implementation batch: [PLANS.md](../PLANS.md).
- Implemented/validated state: [PROJECT_STATE.md](../PROJECT_STATE.md).
- Accepted VM/account boundary: [ADR-0002](./adr/0002-zksync-os-capability-boundary.md).
- Previous architecture proposal and incremental status log:
  [historical snapshot](./history/checkpoints/2026-12-25-pre-e1-agent-pay-architecture.md).
  Its target directories, expanded state model and recommended implementation order
  are not approved requirements to restructure the current code.

## Current implementation

`packages/agent-pay/src/` currently uses flat modules, including:

| File / package | Existing responsibility |
| --- | --- |
| `payment-request.ts` | Version1 request record, payer/payee/asset, execution preference, local settlement and history |
| `service.ts` | Request use cases, wallet resolution and assembling follow-up/reporting views |
| `execution-plan.ts`, `execution.ts` | Execution planning and request execution views |
| `approval.ts`, `quote.ts`, `settlement.ts` | Local approval, quote and settlement projections |
| `storage.ts` | Local request persistence |
| `workspace` command, `report.ts`, `dashboard.ts`, `handoff.ts`, `feed.ts` | Operator and integration-facing views over the same request/runtime data |
| `agent-core` | Shared wallet/storage/provider contracts and protected workflow execution/recovery infrastructure |
| Wallet/DeFi providers | Network-specific execution and observation, behind existing contracts |
| CLI / `agent-tools` | User/agent entrypoints; do not create independent payment semantics |

The request model already carries wallet identity/snapshots and append-only
history. It is not a new business invoice schema. Existing local `paid`/`confirmed`
views are not independent merchant settlement evidence. See the
[execution protocol](./26-local-execution-store.md) for precise guarantees and
[settlement evidence contract](./27-settlement-evidence-contract.md) for test-only work.

## Package and compatibility boundaries

- Payment intent, request follow-up, approval/settlement meaning and reporting
  belong in `agent-pay`; do not move them into CLI command handlers.
- `agent-pay` may consume `agent-core`; keep the reverse dependency out and do
  not import CLI command files into domain/service modules.
- Providers handle chain/account/fee-specific behavior. EVM-first investment
  does not reinterpret existing EraVM bindings, artifacts or history as EVM support.
- Prefer stable wallet identity; preserve compatible reads of legacy name-linked
  records. Do not silently migrate records as part of this documentation cleanup.
- Keep business intent, execution attempt and settlement claims distinguishable;
  a conceptual distinction is not permission to replace storage or schemas.
- Reuse the protected execution/recovery runtime. Funding, low-level commands,
  future offchain authorizations and existing request views do not automatically
  acquire its journal guarantees.
- Human/JSON CLI, SDK and MCP consume the same underlying contract; stable errors
  and explicit unsupported states are preferable to guessed capabilities.

## Current public shell

- First proof: `setup -> start -> wallet create --await-local -> next -> pay`.
- Request follow-up: `submit -> payment next -> approval -> workspace -> handoff -> feed`.
- Hosted preview: `payment publish -> payment serve -> verify-preview`.

The hosted preview is an operator-controlled export/serve contract, not a hosted
control plane, remote payment authority, tenant isolation or current endpoint SLA.
For commands use the [packaged manual](../packages/zk-agent-cli/README.md);
for the bounded existing demo use [demo narrative](./20-agent-pay-demo-narrative.md).
Do not treat low-level execution adapters as a bypass around protected B2B payment.

## B2B target is not implemented by relabeling

The accepted target requires trusted buyer/supplier details, business-document
identity/deduplication, bound approval, protected execution, independent merchant
payment evidence, delivery and reconciliation. Existing payer/payee/metadata/history
fields alone do not satisfy these requirements.

x402 is a candidate channel, not the domain model. Prividium integration depends
on a real target environment, not an instruction to build a multi-tenant platform.
Concrete new APIs, storage evolution or account choices require the smallest
design and tests in the active batch; this reference does not mandate a directory
rewrite, broad AA framework or speculative platform state machine.
