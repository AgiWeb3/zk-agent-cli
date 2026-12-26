# ADR-0002: ZKsync VM / account / payment capability boundary

- Date: 2026-12-24
- Status: **Accepted — option B approved by the owner on 2026-12-25**
- Approval boundary: EVM-first new investment and bounded capability/read-only/
  offline validation; no automatic wallet/chain migration, deployment or spending.
- Decision scope: next-release investment and compatibility boundary, not a
  deployment, wallet migration, dependency change or production launch.
- Context: [dated roadmap assessment](../31-zksync-roadmap-assessment.md),
  [approved execution-recovery ADR](./0001-workflow-execution-recovery.md),
  [312 baseline](../30-era-testnet-312.md).

## Context

The owner confirmed on 2026-12-25 that Polygon-class basic agent capability is
foundational and **B2B Agent Payment** is the product/business mainline. See the
[B2B product plan](../32-b2b-agent-payment-product-plan.md) and
[revised release plan](../24-next-release-roadmap.md).
Current production code uses EraVM-oriented
`zksync-ethers` wallet execution and sed-lite native AA. Session-key execution
is explicitly unsupported. Payment reconciliation does not yet verify settlement.

Official direction now favors OS/standard EVM and institutional use. OS is not
only a preview architecture: Matter Labs' Q3 report states v33 is deployed on
its operated mainnets. However the publicly documented Developer Preview
8022833, Era312 and individual institution-operated networks are separate
targets with separate availability and acceptance evidence. The OS FAQ says
EraVM native AA is not supported and ERC-4337 is supported; that alone does not
establish a usable bundler, account or paymaster on our selected network.

Existing312 funding and read-only/estimate evidence are useful but not proof of
CLI payment execution or a reason to expand chain-specific contracts by default.

## Options

| Option | Benefit | Cost / reason not preferred |
| --- | --- | --- |
| A. Continue EraVM-first contract expansion | Shortest reuse of existing sed-lite code and funded312 EOA | Adds dependence on a maintenance-oriented VM before closing merchant/payment evidence gaps |
| B. EVM-first new investment, preserve explicit EraVM compatibility | Aligns new work with OS; reuses existing runtime/journal and standard EVM tools; isolates account-specific differences | Requires a small capability boundary and verified target; does not make old AA portable |
| C. Replace the wallet stack immediately with ERC-4337/7702 | Could eventually enable delegated automation | No verified infrastructure/account choice; large migration, new trust/dependency surface;7702 cannot be presumed available |
| D. Wait for a fully settled public network roadmap | Avoids premature network commitments | Unnecessarily blocks chain-independent payment/recovery work; infrastructure can be evaluated without spending |

## Accepted decision: option B

The owner explicitly agreed to this direction on2026-12-25 and requested a
B2B-first version plan. The decision no longer needs reapproval. sed-lite remains
the existing EraVM main profile; chain/default/storage behavior does not change
merely because this ADR is accepted. Actual account migration or major new
implementation choices remain separately scoped decisions.

Apply the following constraints in small, separately validated batches:

1. Keep payment intent, approval, durable execution identity, recovery and
   settlement semantics in the existing shared runtime/package boundaries.
   Do not start a new generic AA framework or duplicate CLI/SDK/MCP logic.
2. Keep VM transaction encoding, account execution, fee sponsorship and
   cross-layer status in explicit adapters. Reuse interfaces where sufficient;
   capability types/public fields require a concrete implementation design.
3. Describe capability evidence per network/version and operation, not a single
   `evmCompatible=true` or `chainSupported=true`. Unknown/unverified write
   capabilities for new paths fail before signer access. Documentation, offline
   tests, live reads and authorized live writes are different evidence categories.
   Classify existing supported behavior explicitly before rollout; no silent
   global gating or removal of legacy behavior follows from this decision.
4. Preserve Era312/legacy300/mainnet324 identities and existing records. No
   default switch, account/key migration or automatic state/provenance backfill.
   Chain ID alone does not establish a VM version after a network upgrade.
5. Preserve immutable execution bindings and the approved recovery barriers.
   Do not reinterpret `eravm-native-*` as EVM EOA or ERC-4337, or treat a
   UserOperationHash / payment authorization as the existing transaction hash.
6. Evaluate direct EVM payments first as a **supervised candidate**, not as a
   replacement for constrained delegation. Existing owner-key access must not
   be marketed as restricted agent authority. No writable EOA support is
   inferred from approval of a read-only/offline evaluation batch.
7. Investigate ERC-4337 constraints early, but select account/bundler/paymaster
   only from verified infrastructure and explicit trust requirements. Keep
   7702 and broad session frameworks out of the default scope unless separately
   verified and approved. Do not copy EraVM paymaster assumptions into4337.
8. Treat x402 authorization and fulfillment as a future distinct safety design.
   Issuing a signed authorization may create a spending capability before any
   txHash exists. Neither journal guarantees nor onchain transaction hooks are
   presumed to cover that path.

## Initial capability matrix — not a runtime API

This table preserves the pre-E1 decision baseline. For the 2026-12-25 real OS
reads, offline construction, negative tests and current limitations, use the
[E1 capability baseline](../33-evm-capability-baseline.md). No write capability
or migration follows from either table.

| Target | Current repo evidence | Current acceptance / allowed conclusion |
| --- | --- | --- |
| Era312 / EraVM | Registry/isolated config, SDK/CLI reads, one authorized SDK deposit, sed-lite estimate | Preserve baseline; no new deployment/spend approved; payment/AA live acceptance pending |
| Era300 / legacy | Historical implementation/deployments | Keep identity/history; no borrowing addresses or new-deployment assumption |
| Era324 / mainnet | Existing registry/provider surface | Outside current testnet authorization; no new production acceptance claimed |
| OS public Developer Preview8022833 | Official documentation only | Candidate for isolated read-only/offline evaluation; not registered as supported or default |
| Other OS / Prividium chains | Official delivery reports / enterprise docs | No customer network, credentials or per-chain acceptance; no generic support claim |

For every future supported write path, record the target chain/network release,
execution/account encoding, artifact/address provenance where needed,
authorization enforcement, fee handling, receipt/asset evidence and finality
policy. No placeholder contract or service address is a deployment default.

## Validation and release gates

Before adding any write path:

- Approved target and operation scope; explicit source/recipient/asset/budget
  before credentials, signatures, broadcast or deployment are involved.
- Chain mismatch, unknown VM/capability, unsupported account and ambiguous
  execution encoding rejected before signing; no silent provider fallback.
- Existing journal/parallel/fault/restart regressions remain intact. A new
  authorized transaction cannot bypass the protected runtime through another
  tool, raw-send shortcut or replacement request ID.
- Transaction/receipt/log/block observations bound to the original action;
  verified payment requires the selected network's explicit evidence/finality
  policy. Inclusion alone is not merchant settlement.
- CLI/SDK/MCP use the same path and errors. Preserve JSON/non-TTY compatibility
  or record an approved major-version change rather than silently changing it.
- Real host/model evaluation, live network execution and offline fixtures have
  separate reports. No npm publish or Git push is authorized by this ADR.

## Approved immediate bounded batch

1. Design the smallest internal capability inventory and mixed-VM negative tests.
2. Add an isolated public-config, read-allowlisted OS probe; no key/session read,
   wallet creation, default change or write registration.
3. Validate direct-payment construction/evidence parsing offline using installed
   tooling. If new dependencies/local-node services are needed, ask first.
4. Return a factual support matrix and only then propose any live-write budget.

The earlier suggested312 Account + NativePerTxLimitHook deployment remains
**on hold and unapproved**. The completed one-off funding authorization does
not carry over. Approval of this direction does not authorize full account
migration, new wallet architecture, deployment or funds movement.

## Consequences and open decisions

- We preserve prior work without pretending all code is cross-VM compatible.
- OS preview instability cannot silently trigger fresh EraVM contract expansion.
  If no suitable OS target is usable, keep working offline and request a
  documented scope change; do not claim new-network support.
- A supervised first payment release is possible only if its chosen path passes
  the gates; unattended operation remains blocked on enforceable delegation.
- Final production network/account vendor, token/facilitator, finality policy,
  institutional access and business SLA remain unresolved, not implicitly selected.
- Repository instruction changes still require a shown diff and explicit owner
  approval. The authority-link clarification in AGENTS.md was separately approved
  and applied on 2026-12-25; this does not authorize unrelated instruction edits.
