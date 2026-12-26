# E2.8 — public OS EVM payment workflow

Status: scoped implementation and local acceptance complete on 2026-12-25.
This E2.8 checkpoint is not live payment or B2B release acceptance.
The later authorized E2.9 self-transfer and E2.12 distinct-recipient payment
below are separate, bounded live observations; neither is B2B release acceptance.

## What is public

- CLI: `workflow evm-start --input <json>` and `workflow evm-run --input <json>`.
- Standard tool/SDK/MCP: `workflowEvmStartTool` and `workflowEvmRunTool`.
- SDK/provider: `createEvmPaymentWorkflow`, `createEvmPaymentTransport` and their
  public input/dependency types. Raw `submitProtectedEvmPayment` and unsigned
  construction/evaluation helpers remain internal.
- Same v3 journal, request namespace, locks and original-ID recovery. No new
  journal schema, wallet type, chain registry entry or parallel payment engine.

Without an explicit operator config, the stock CLI can reserve/preview and still
requires trusted host dependencies to check/broadcast. JSON `broadcast:true` is
intent, not authority. There is no implicit wallet/environment/transport fallback.

E2.13 adds a separately approved [native OS operator path](./40-os-payment-operator.md):
`workflow evm-signer import/show` and explicit `--config <path>` on evm-start,
evm-check, evm-run and recovery-plan. It uses independent password-encrypted
Keystores, exact local terminal approval and no dotenv or legacy wallet discovery.
No private-key/password argv, agent JSON approval or MCP signer loader is added.
Other legacy CLI/default SDK actions retain their dotenv behavior. Existing
trusted programmatic host injection is unchanged. The new operator path is
locally tested, not a new live-chain or enterprise custody acceptance.

## Explicit new request, then original-ID preview

The following synthetic example is local reservation/preview only. Addresses,
nonce and fees are placeholders, not approved real-chain payment parameters.
Use a genuinely new business payment, never a new ID to retry an uncertain one.
`walletName` is a logical account label here: the workflow does not load a wallet.

```sh
zk-agent --json workflow evm-start --input '{"requestId":"new-payment-001","walletName":"explicit-eoa","from":"0x1111111111111111111111111111111111111111","chainId":8022833,"goal":{"intent":"send-native","to":"0x2222222222222222222222222222222222222222","amount":"0.001"},"nonce":0,"gasLimit":"60000","maxFeePerGas":"1000000000","maxPriorityFeePerGas":"1000000"}'

zk-agent --json workflow evm-run --input '{"requestId":"new-payment-001","nonce":0,"gasLimit":"60000","maxFeePerGas":"1000000000","maxPriorityFeePerGas":"1000000"}'
```

Inputs are inline JSON objects, not `@file`. Both commands require explicit nonce,
gas limit, max fee and priority fee. No fee/nonce estimation, filling or polling is
implicit. ERC20 uses `goal.intent:"send-token"`, plus `tokenAddress` and `decimals`;
`symbol` is optional metadata, not trusted asset identity. Native fees only;
paymaster, if supplied, must be exactly `{ "mode":"none" }`.

`evm-start` validates before reserving v3 and returns `state:"reserved"` plus a
JSON-safe unsigned preview; `evm-run` previews by default without changing files.
The preview contains decimal-string values/fees, exact transaction fields and
`unsignedTransactionHash`. This is **not** a signed tx hash, approval, fee
reservation or proof of non-submission. Run takes only original `requestId`,
explicit nonce/gas/fees and optional `broadcast`; sender/network/goal/hash cannot
be replaced by the caller. The first attempted submission binds its exact
unsigned hash in the existing action fingerprint. Earlier previews are not
immutable execution records or transferable authorizations.

Only chain8022833's explicit candidate tuple is accepted by this service; it is
not added to global defaults/registry. This number is a scoped development
candidate, not a fresh network/VM observation. Era312, legacy300, mainnet324 and
Sepolia remain separate. Existing v1/v2 and unsigned evaluation IDs cannot be
upgraded. Generic `workflow resume` is not this v3 submission path.

## E2.11 explicit read-only preflight before the first attempt

`workflow evm-check --input <json>`, `workflowEvmCheckTool` and SDK
`workflow.check(input)` perform the **same explicit pending reads** on the
original unattempted v3 request. They never reserve, prepare, approve, sign,
change journal bytes/locks, or consume a durable submission attempt. Failed
checks do not consume an attempt. A concurrent writer may still consume it; a
check never restores eligibility. An already attempted/locked request is refused;
use original-ID recovery instead.

Input fields are exactly `requestId`, `nonce`, `gasLimit`, `maxFeePerGas` and
`maxPriorityFeePerGas`. Unlike run, check does **not** accept even `broadcast:false`.
Sender, chain, recipient and asset come from the original journal; host policy
and fee exposure are checked before any transport call.

Read access must be configured **separately by the trusted host**:

```ts
// Wiring sketch only: store, policy and readTransport must be provided by the host.
const workflow = createEvmPaymentWorkflow({
  executionStore: store,
  paymentPolicy: policy,
  readTransport // getNetwork, getCode, getTransactionCount, getBalance only
});
const check = await workflow.check({
  requestId: policy.requestId, nonce: 0, gasLimit: '60000',
  maxFeePerGas: '1000000000', maxPriorityFeePerGas: '1000000'
});
```

SDK/tool context and programmatic CLI constructor use `evmPaymentReadTransport`;
the direct workflow uses `readTransport`. A submission transport is **not** a
fallback grant of read access. Agent JSON cannot configure RPC URLs, credentials,
policy, transport or approval. Without explicit operator `--config`, stock CLI
returns `EVM_PAYMENT_READ_TRANSPORT_REQUIRED`, without RPC. E2.13
[native operator configuration](./40-os-payment-operator.md) adds explicit read
access without dotenv or signer access; no ambient read fallback is introduced.

Checks, in order: chain, pending empty sender code (undelegated EOA), exact nonce,
native balance covering value plus maximum gas exposure; then configured ERC20
pending runtime pin, followed by chain recheck. The local original request is
reinspected afterward; an observed concurrent attempt/change refuses the check.
These are **non-atomic pending reads**, not a consistent-block snapshot or a lock.
With the built-in explicit HTTP transport the happy path uses five read RPC calls,
or six for pinned ERC20; custom transports can have different underlying budgets.
No automatic retry, estimation or receipt polling is added.

Success returns the unsigned preview/policy binding with `mode:'check'`,
`readOnly:true`, `readiness:'pending-checks-passed'`, pending nonce/native balance,
required native balance and `runtimeCodePin:'matched-pending-code'|'not-configured'`.
It also reports `signerChecked:false`, `tokenBalance:'not-assessed'`,
`executionSimulation:'not-performed'`, `consistency:'non-atomic-pending-reads'`.
Gas sufficiency, recipient execution compatibility, token balances/semantics and
merchant identity are **not** established. Runtime pins retain the
[proxy/storage/inclusion-time limits](./39-host-payment-policy.md).
All existing verified flags remain false; finality not-assessed, resend forbidden.

Known failures use safe diagnostics: `EVM_PAYMENT_CHECK_CHAIN_MISMATCH`,
`EVM_PAYMENT_CHECK_NOT_EOA`, `EVM_PAYMENT_CHECK_NONCE_MISMATCH`,
`EVM_PAYMENT_CHECK_BALANCE_INSUFFICIENT`, `EVM_PAYMENT_CHECK_RUNTIME_MISMATCH` or
`EVM_PAYMENT_CHECK_QUERY_FAILED`. Dependency error messages/data are discarded.
A passed check is not authorization, a fee reservation or permission to retry.
State can change immediately; **submission still repeats its original checks**
inside the durable barrier, after exact host approval. A post-barrier submission
failure remains conservatively unknown even if an earlier read check passed.

## Trusted host configuration, not agent-supplied authorization

The SDK below is a wiring sketch: `store`, `signer`, `explicitRpcUrl`,
`hostFetch`, `operatorApprovesExactPayment` and `runInput` must be supplied by a
trusted host. It intentionally contains no credential reading or live execution.

```ts
import { createEvmPaymentWorkflow, createEvmPaymentTransport } from 'zk-agent-cli';

const workflow = createEvmPaymentWorkflow({
  executionStore: store,
  submission: {
    signer,
    transport: createEvmPaymentTransport({ rpcUrl: explicitRpcUrl, fetch: hostFetch }),
    authorize: operatorApprovesExactPayment
  }
});
// Only after a separately authorized real request and host integration:
// await workflow.run({ ...runInput, broadcast: true });
```

For shared tools/MCP, pass `evmPaymentSubmission:{signer,transport,authorize}` to
`createAgentToolContext` (existing credential-independent explicit-context factory)
or as an explicit default-context option. It is context configuration, never a
tool input/schema field. `createZkAgentMcpServer({context})` and
`runZkAgentTool(name,input,context)` use that same execution store and dependency.
Programmatic CLI command construction also accepts that host dependency; the
stock shell command does not create one. E2.8 itself used mocks; the later E2.9
record below exercises an explicitly supplied genuine test signer, not a generic
wallet loader or unattended signing capability.

The authorizer receives a deeply frozen public preview of the **original request
and exact unsigned transaction**, including chain/sender/recipient/value/data,
nonce/gas/fees and unsigned hash. It must return exactly `true`; missing, false,
undefined, throwing or attempted mutation does not authorize submission. Host
methods are captured so later configuration mutation cannot replace them during
submission. Public inputs are snapshotted before asynchronous reads.

The host must independently bind operator approval to the actual account,
recipient/token, amount, fee exposure and exact transaction being reviewed.
Never implement an unattended production authorizer as `async () => true` or use
an agent-provided boolean as its decision. This hook does not implement B2B
enterprise authority, delegated spending limits, session keys or cryptographic
payment authorization. It is called once before preflight; expiry/revocation
changes during the remaining operation are not a continuously enforced policy.
Signer must sign only, never broadcast; transport must observe chain freshly and
must not retry, repopulate, switch endpoints or hide additional broadcasts.

## Execution order and conservative failures

1. Strict input validation and explicit dependency/capability negotiation.
2. Load original v3 request; reject missing/legacy/unknown/submitting/submitted or
   locked identities before authorization. Preview does not authorize replay.
3. Existing lock/action binding and durable `submitting` barrier.
4. Exact-payment authorizer, **before any signer or transport callback**.
5. Existing chain/EOA-code/pending nonce/balance and signer checks, then exact-byte
   signature/sender validation.
6. Await durable original signed hash; fresh chain check; one broadcast and
   consistent acknowledgment; durable `submitted`.

Missing host configuration rejects before touching the store. Once inside the
barrier, denied/failed authorization and preflight/sign failures conservatively
leave `unknown` (possibly without a hash), not a reusable request. This is an
intentional continuation of the existing no-retry barrier, not a claim that a
denied payment was sent. Use manual review; do not reapprove/reissue the ID
implicitly. Lost acknowledgment keeps the original durable hash. Hash-write
failure prevents broadcast. Neither not-found nor success permits resubmission.

```sh
zk-agent --json workflow recovery-plan --request-id new-payment-001
# Explicit RPC reads require separately scoped approval:
# zk-agent --json workflow recovery-plan --request-id <original-id> --query-receipt --include-payment-evidence
```

Local recovery does not require the signer/authorizer. Its observations never
verify merchant receipt, asset identity or settlement: `authorizationVerified`,
`assetIdentityVerified` and `paymentVerified` remain false, finality is
`not-assessed`, resubmission is false. No auto retry, lock clearing, raw signed
bytes in the journal, wallet migration, default switch or deployment is added.

## Validation and remaining gates

New tests: provider39 and CLI/SDK/MCP11. They use public synthetic
signature fixtures (no private key or signing algorithm), real isolated encrypted
journals, explicit mock HTTP and denied ambient network. Native/ERC20 previews,
exact authorization order, denied/mutating/missing dependencies, immutable inputs,
concurrency, replay refusal, lost ack/original-hash recovery and strict schemas
are covered. Scoped acceptance passed: focused222, workspace1,797 (no skips),
strict new-test types, typecheck/build/help and source/built CLI native/ERC20
reservation/preview/fail-closed probes. The full unskipped release gate passed:
scripts135, links103, local tarball/standalone/clean-install/SDK/MCP proof, tools160
and CLI389. Catalog v2 remains30/30 and all34 retained digests match. Counts overlap.
See the [validation receipt](./evidence/evm-capability/2026-12-25-e28-public-workflow-validation.json)
and [retained catalog](./evidence/evm-capability/2026-12-25-e28-public-workflow-v2.json);
these are not live-chain or real-agent/model success rates.

At the E2.8 checkpoint the next gate was a separately authorized genuine signer/
account/payment. E2.9 below exercises that gate for one native self-transfer only.
Token identity, confirmation policy, independent merchant verification and
business-document idempotency remain 2.0/2.1 gaps, not solved by this wrapper.

## E2.9 authorized native self-transfer

On 2026-12-25, after a new exact owner approval, the existing public SDK workflow
submitted one self-transfer on the pinned OS candidate8022833:

| Observation | Result |
| --- | --- |
| Request | `os-self-transfer-20261225-e29` |
| Sender and recipient | `0x523226698d86a8696D90C1fbfd3DFFfeBA5ccD28` |
| Native value | `1000000000000` wei (0.000001 ETH) |
| Hash | `0x063acf12d4439001a97a48dae2a6cd2bb3ff799062f52865893826904121e250` |
| Inclusion | block823524, receipt success and matching envelope/bookends |
| Gas used / observed fee | 21000 / `3419293500000` wei (0.0000034192935 ETH) |
| Approved gas ceiling | `100000000000000` wei (0.0001 ETH) |
| Signature / broadcast / RPC counts | 1 / 1 /21 (20 reads) |

Successful official-page verification preceded all RPC. A narrowly scoped host
selected only the existing exact test-private-key field without full dotenv
loading, retained no credential/raw signed bytes, and attached no provider to the
signer. Fresh pending account, base fee/gas price and estimate checks selected
explicit nonce/gas/fees below the ceiling; the authorizer matched the deeply
frozen exact preview inside the v3 durable barrier. The original signed hash
existed in the journal before the single broadcast. No retry, fallback or polling.

Same-ID replay was refused with no further signer/RPC calls. A separate process
reopened the journal and original hash with no account-key or RPC access, leaving
all journal files unchanged. Keep the original root and one-run claim at
`~/.zk-agent/validation/os-self-transfer-20261225-e29`; do not delete, move, rerun
the one-off host or create a replacement ID. All live requests in this grant are
consumed; new RPC observations or payments require separate bounded approval.

The observation explicitly reports `asset:"self-transfer"`, not merchant receipt.
All verified flags stay false; finality is not-assessed and resubmission forbidden.
This covers the Stage B/C native happy path only, not ERC20, live unknown/revert/
crash injection, supported confirmation policy, merchant/B2B or model benchmarks.
No global/default registration, deployment, version change, commit or release.
See the [unaltered live report](./evidence/evm-capability/2026-12-25-e29-os-self-transfer.json)
and [validation receipt](./evidence/evm-capability/2026-12-25-e29-os-self-transfer-validation.json).
E2.10 adds optional [host payment pins and testnet-inclusion assessment](./39-host-payment-policy.md),
with no new agent JSON authority or default behavior change. It does not prove
merchant/asset identity, the original approval policy or L1 finality. The next live
gate remains separately authorized non-self native/ERC20 validation; the E2.9
self-transfer report and consumed grant stay unchanged.

## E2.12 authorized distinct-recipient native payment — 2026-12-26

The owner supplied `0xE2f4a51246EFa6e9eDE0E8Ac55aE036F34B0DDbf` and approved
the previously stated one-shot native budget. Sender remained
`0x523226698d86a8696D90C1fbfd3DFFfeBA5ccD28`; exact0.000001ETH, gas exposure
ceiling0.0001ETH, maximum32 read RPC/one signature/one broadcast.

The existing `createEvmPaymentWorkflow` was configured with E2.10 exact host
pins, a separate E2.11 read transport and an exact frozen-preview authorizer.
The original-ID check passed with unchanged journal before any account credential
read. The selected existing test-key field matched the sender; no full dotenv
load, provider-attached signer, alternate payment runtime or default write
registration was introduced. Sender and recipient pending code were empty.

One signature/broadcast and30 read RPC produced hash
`0xf8b0d24f43399d1da31671feb01b0580b40106a46dd82023d5d9f5da9f20e0eb`,
observed included-success in block825245. Actual fee was0.00000336313215ETH.
Complete receipt/envelope bookends matched; the current host policy reported
`observed-canonical-inclusion`. Recipient balance was observed0 ->0.000001ETH
in separate non-atomic reads. Durable original hash, same-ID recovery and local
replay refusal were checked. A separate process reopened the local journal
without RPC/account-key reads or journal-file changes.

Retain request `os-native-recipient-20261226-e212` and its one-run claim under
`~/.zk-agent/validation/os-native-recipient-20261226-e212`. The grant is consumed;
no spare reads or additional send are authorized. Do not retry or replace the ID.
E2.9 state/journal was not opened. No deployment, dependency/version/default
change, paid model call, commit/push/release.

[Live report](./evidence/evm-capability/2026-12-26-e212-os-native-recipient.json)
and [validation receipt](./evidence/evm-capability/2026-12-26-e212-os-native-recipient-validation.json).
User-supplied ownership is not independently authenticated. Merchant receipt/
fulfillment, ERC20, L1 finality and B2B acceptance remain open; verified flags
remain false and resubmission forbidden.
