# E2.10 — host payment pins and testnet inclusion assessment

Status: local acceptance passed (2026-12-26). This is not a new live-chain,
finality, merchant or B2B acceptance claim. E2.9 remains a separate native
self-transfer observation; its grant and journal must not be reused.

## Trust and scope

A trusted host can opt into one `WorkflowPaymentPolicy` on the existing v3 EVM
payment workflow. It pins the original request ID, chain8022833, nonzero sender,
a **different nonzero recipient**, exact positive amount text, native/ERC20 asset
and maximum `gasLimit * maxFeePerGas` exposure in wei. ERC20 additionally pins
address, decimals and runtime-code hash. Policy IDs and request IDs use the same
bounded identifier alphabet as the workflow. No asset or recipient discovery,
registry default, wallet migration, dependency or storage schema is introduced.

These are host configuration assertions, not proof of enterprise authority,
merchant identity, asset authenticity or economic semantics. `"1"` and `"1.0"`
are deliberately different amount pins. Addresses and code hashes are normalized
to lowercase; inputs are copied and deeply frozen before asynchronous work.
Unknown policy fields, self/zero recipients, unrepresentable or zero amounts,
unsupported chains and confirmation modes fail closed.

## Programmatic configuration

This **non-executable wiring sketch** uses synthetic addresses and illustrative
fees. It does not read credentials or approve a real payment. The host must supply
`store`, `signer`, `transport` and `approveExactPayment` independently; possession
of policy data never grants signing authority.

```ts
import { createEvmPaymentWorkflow, defineWorkflowPaymentPolicy } from 'zk-agent-cli';

const policy = defineWorkflowPaymentPolicy({
  id: 'host-policy-001',
  requestId: 'new-payment-001',
  chainId: 8022833,
  sender: '0x1111111111111111111111111111111111111111',
  recipient: '0x2222222222222222222222222222222222222222',
  amount: '0.001',
  asset: { kind: 'native' },
  maxGasFeeWei: '100000000000000',
  confirmation: 'testnet-inclusion-only'
});
const workflow = createEvmPaymentWorkflow({
  executionStore: store,
  paymentPolicy: policy,
  submission: { signer, transport, authorize: approveExactPayment }
});
```

For ERC20, replace `asset` with
`{ kind: 'erc20', address: independentlyCheckedTokenAddress, decimals: independentlyCheckedDecimals, runtimeCodeHash: independentlyCheckedRuntimeCodeHash }`.
The hash must be the standard EVM `keccak256` of the exact runtime bytecode, not
an ABI/source hash. No mock token, symbol or address is a trusted asset default.

Direct workflow and recovery dependencies use **`paymentPolicy`**. The existing
SDK/tool context and programmatic CLI command constructor use **`evmPaymentPolicy`**;
`createZkAgentToolContext({ evmPaymentPolicy: policy, ...hostDependencies })`
forwards that explicit option. It is not a new shell flag, agent tool parameter,
MCP JSON field or authorization override. Public input schemas still reject
policy/verification injection. Without operator configuration, the stock CLI has
no policy/signer/RPC fallback. E2.13 separately adds the explicitly selected
[native operator config and password Keystore](./40-os-payment-operator.md), with
local terminal approval and no dotenv. Programmatic context fields are not new
agent/MCP authority inputs; other default contexts retain their dotenv behavior.

## Explicit pre-submission read check

E2.11 adds [original-ID `workflow.check` / CLI / MCP preflight](./38-public-evm-payment-workflow.md#e211-explicit-read-only-preflight-before-the-first-attempt).
With separate host read access, check pending EOA/nonce/native affordability and
configured ERC20 runtime pins **before** consuming a non-retryable attempt.
Failure does not change the journal. This is not token balance/gas simulation,
authorization or a block-consistent snapshot. Submission always repeats checks;
never reuse a read-check result to bypass the durable approval boundary.

## Submission behavior

- `start` validates request pins and fee exposure before creating a reservation.
  `run` checks the **original journal request**, before any new attempt, approval,
  transport or signer callback. A mismatch does not rewrite the journal.
- Preview and successful broadcast results add only the optional `paymentPolicy`
  binding `{ id, digest, confirmation }`. The existing first-submission approval
  fingerprint includes this binding and the exact unsigned transaction hash.
  A preview is not an immutable approval or a reservation of fees.
- The host's exact-payment authorizer must still return strictly `true`. It runs
  under the durable submission barrier, before any signer/transport callback,
  with a frozen preview. Policy match is not a substitute for this gate.
- Opted-in ERC20 adds one `getCode(tokenAddress, 'pending')` read after ordinary
  account preflight and before signing. Empty, failing or mismatching code stops
  signing/broadcast. As with other failures **after** the durable barrier, the
  request becomes conservatively unknown and cannot be retried under a new ID.
- A runtime pin does **not** pin proxy implementation/storage, balances, transfer
  behavior, fees-on-transfer or inclusion-time code. A matching Transfer event
  likewise does not prove economic receipt or merchant acceptance.

No-policy callers retain their existing outputs, authority gates and behavior.
This opt-in policy does not constrain low-level sends, funding, DeFi or other
wallet paths; it is not wallet-wide delegated spending enforcement.
No automatic estimation, polling, retry, migration or default chain switch exists.

## Original-ID recovery: current host policy, not historical proof

```ts
import { planWorkflowRecovery } from 'zk-agent-cli';

const recovery = await planWorkflowRecovery({
  requestId: policy.requestId,
  queryReceipt: true,
  includePaymentEvidence: true
}, {
  executionStore: store,
  paymentPolicy: policy,
  getTransactionEvidence: explicitReadOnlyEvidenceCollector
});
```

This is another wiring sketch, not permission to query a real RPC. Reuse the
existing explicitly configured complete-bookend collector; adding policy itself
performs **zero additional RPC**. Omitting query options keeps recovery local.
The original request/hash remains authoritative, including locked/unknown cases;
recovery never unlocks, signs, rebroadcasts or replaces it.

Optional `recovery.paymentPolicy` reports:

| Field | Meaning |
| --- | --- |
| `configuration: 'current-host-policy'` | Configuration supplied for this recovery, not authenticated submission-time policy |
| `requestMatch` | `matched-request-pins`, `mismatch` or `not-assessed` against the stored original request |
| `confirmationStatus` | `observed-canonical-inclusion` only with matching request, included-success, canonical receipt, complete matched receipt/envelope bookends and matching native/token evidence; otherwise `not-observed` |
| `runtimeCodePin`, `feeExposure` | Both `not-observed-by-recovery`; request matching does not recheck code or historical gas exposure |
| `approvalBindingVerified` | Always `false`; this assessment does not authenticate the original approval/policy digest |

Only `confirmation: 'testnet-inclusion-only'` is accepted. It means **observed
inclusion**, not a confirmation count, L1 finality or guaranteed settlement.
`authorizationVerified`, `assetIdentityVerified`, `paymentVerified` remain `false`;
`finality: 'not-assessed'`, `resubmissionAllowed: false` remain unchanged. This
restriction is a repository capability boundary, not a claim that the network
has no finality mechanism.

## Acceptance and next gates

See the [independent local validation receipt](./evidence/evm-capability/2026-12-26-e210-host-payment-policy-validation.json)
and [current plan](../PLANS.md). Isolated mock tests cover policy rejection,
mutation, approval ordering, runtime mismatch, lost acknowledgment, concurrent
submission, replay refusal and CLI/SDK/MCP parity. They are not real signatures
or real-chain/merchant acceptance.

Before another live run: separately approve the exact account, distinct recipient,
asset evidence, amount, fee/RPC budget and original-ID recovery procedure. ERC20
requires independently checked contract/decimals/runtime and explicit treatment
of proxies or nonstandard behavior. L1 finality, merchant settlement, B2B service
fulfillment/reconciliation and paid model benchmarks remain separate gates.

### E2.12 bounded native live observation

On2026-12-26 the separately authorized distinct-recipient native test exercised
these exact host pins together with E2.11 read-only check, the existing protected
submission and original-ID recovery. One0.000001-ETH payment was observed
included-success; current policy reported `observed-canonical-inclusion`.
See [live report](./evidence/evm-capability/2026-12-26-e212-os-native-recipient.json)
and [validation](./evidence/evm-capability/2026-12-26-e212-os-native-recipient-validation.json).
This grant is consumed. It does not validate ERC20 runtime/asset semantics,
merchant ownership/delivery, historical approval binding, L1 finality or B2B.
