---
name: zk-os-payment
description: Operate the published zk-agent-cli 2.0.0-beta.1 supervised ZKsync OS native/ERC20 payment path, explicit operator config, hidden-input Keystore, unsigned preview, pending preflight, and original-ID recovery. Use for workflow evm-start/check/run or OS payment MCP/SDK integration. Not for Era sed-lite onboarding, generic Agent Pay requests, permission to repeat live acceptance, or autonomous B2B signing.
---

# Supervised OS native/ERC20 payment

## Choose the correct surface

This is the **2.0.0-beta.1 supervised testnet developer preview**, published under
`beta`; stable `latest` remains1.1.0. Node.js>=24 is required. With an approved beta
installation, check `npx --yes zk-agent-cli@2.0.0-beta.1 workflow --help` first.
In a source checkout use `pnpm zk-agent` in place of `zk-agent` below. Do not install/upgrade a plugin, change chains,
import keys, query RPC, deploy or pay without the operator's relevant approval.

The repository's scoped candidate is chain **8022833**, separate from Era312
and the legacy Era/sed-lite path. Do not route OS payments through `pay`,
`workflow auto`, wallet reapproval, a paymaster, a bridge or `wallet signer attach`.
The local operator config supports native ETH or exact ERC20 address/decimals/
runtime-code pins. E2.22 observed bounded native/ERC20 Keystore/TTY normal and
ACK-loss cold recovery with self-deployed ZKTEST. This is not a verified USDC/USDT
deployment, merchant settlement or fresh permission to repeat those payments.
[Beta publication evidence](../../docs/evidence/evm-capability/2026-12-26-e225-npm-publication.json).

The source/plugin candidate is `2.0.0-beta.2` (unpublished). For an explicitly
approved local candidate install, inspect that installed `zk-agent workflow --help`
instead of fetching the public beta.1 command above. The same supervised safety
boundaries apply; candidate preparation is not upgrade or payment authorization.

## Credentials stay with the operator

Ask the operator to run these locally; never ask for the private key or password
in chat, tool JSON, argv, environment variables, a file attachment or logs:

```bash
zk-agent workflow evm-signer import --name os-test
zk-agent --json workflow evm-signer show --name os-test
```

Import requires a local stdin/stderr TTY and hidden key/password/confirmation
input. The independent password is at least 16 characters. The encrypted
Keystore is under `~/.zk-agent/os-signers/` (or an explicit storage root outside
the repository); it does not use the legacy same-directory `.encryption-key`.
Do not overwrite or migrate old keys. Use a dedicated test EOA with minimal
funds, not a main wallet or a key already exposed in legacy storage.

This protects at-rest copies, not a compromised same-user shell/PTY, root,
debugger or malicious dependency. A short-lived one-signature handle does not
make an EOA an onchain-constrained session key; JS memory erasure is not assured.
Back up the encrypted Keystore offline and the password separately. Never read
or change the operator's credentials simply to validate documentation.

## Exact, non-secret host configuration

One config pins one genuinely new payment. These are synthetic addresses,
nonce/fees and an intentionally unusable RPC placeholder, **not live parameters
or authorization**. The operator must independently choose and approve the public
HTTPS RPC, sender, recipient, amount, fee exposure and original request ID.
Do not put a service token in the URL (including its path).

```json
{
  "schemaVersion": 1,
  "rpcUrl": "https://synthetic.invalid/",
  "signerName": "os-test",
  "paymentPolicy": {
    "id": "os-native-policy-001",
    "requestId": "os-native-example-001",
    "chainId": 8022833,
    "sender": "0x1111111111111111111111111111111111111111",
    "recipient": "0x2222222222222222222222222222222222222222",
    "amount": "0.000001",
    "asset": { "kind": "native" },
    "maxGasFeeWei": "60000000000000",
    "confirmation": "testnet-inclusion-only"
  }
}
```

Save as `os-payment.json`, owned by the operator and not writable by other users.
`evm-signer` and the explicit `--config` workflow commands skip dotenv entirely;
no legacy wallet or RPC fallback. Other legacy CLI actions and the default
SDK/MCP context retain their existing dotenv behavior.

## Reserve, preview, preflight, then operator approval

Only reserve a new ID for a genuinely new authorized business payment, never to
retry an unknown one. `walletName` here is a journal label, not a wallet loader.

```bash
zk-agent --json workflow evm-start --config ./os-payment.json --input '{"requestId":"os-native-example-001","walletName":"os-test","from":"0x1111111111111111111111111111111111111111","chainId":8022833,"goal":{"intent":"send-native","to":"0x2222222222222222222222222222222222222222","amount":"0.000001","paymaster":{"mode":"none"}},"nonce":0,"gasLimit":"60000","maxFeePerGas":"1000000000","maxPriorityFeePerGas":"1000000"}'
zk-agent --json workflow evm-run --config ./os-payment.json --input '{"requestId":"os-native-example-001","nonce":0,"gasLimit":"60000","maxFeePerGas":"1000000000","maxPriorityFeePerGas":"1000000"}'
```

`evm-start` reserves local journal state; neither step does RPC, approval or
signing. With **separate permission to read the selected RPC**, use the same
run-input fields with `workflow evm-check`. It checks pending chain/EOA/nonce and
native affordability without mutating the journal. This is not simulation, gas
estimation, fee reservation, merchant authentication or settlement.

To submit, the **human operator**, in their own local interactive terminal, uses
`workflow evm-run` with the reviewed input plus `"broadcast":true`. The CLI
preflights, shows the exact chain/RPC/parties/wei/fee exposure/transaction/hash/
policy binding, asks for the displayed approval token, then hidden password.
An Agent must not answer the approval prompt, unlock via a PTY or synthesize the
human decision. There is no `--yes`, secret JSON or non-TTY approval bypass.

Decline/wrong password/sender mismatch occur before the non-retryable attempt
barrier. Before any broadcast, the protected path rechecks the approved binding
and pending state, and durably records the signed hash. After the barrier, even
an error before an observed broadcast may be conservatively unknown.

## Recover the original payment, never replace it

Start locally (no Keystore unlock or RPC):

```bash
zk-agent --json workflow recovery-plan --config ./os-payment.json --request-id os-native-example-001
```

Only after explicit approval for original-hash read-only queries:

```bash
zk-agent --json workflow recovery-plan --config ./os-payment.json --request-id os-native-example-001 --query-receipt --include-payment-evidence
```

Preserve the original ID, full journal, claim/lock and original configuration.
Never change ID, sender, nonce, config or storage root to re-pay an uncertain
request. A null receipt is not evidence that no broadcast happened. Do not clear
locks, auto-retry, poll indefinitely or roll back a backup to make payment run.
A pre-barrier rejection may be corrected only after checking the original
request remains unattempted; keep its ID.

A hash is not confirmation; canonical inclusion is not merchant settlement or
L1 finality. Keep `paymentVerified:false`, `resubmissionAllowed:false`,
`approvalBindingVerified:false` and `finality:not-assessed` where returned.
Enterprise authorization, invoice-level deduplication across IDs, independent
merchant verification, fulfillment and reconciliation are not completed here.

## ERC20 variant: explicit identity, same supervised flow

For an independently verified asset, replace the native config's policy amount
and asset with the following shape, then use a matching `send-token` start goal.
These are **offline-only synthetic** examples: the hash is keccak256 of mock code
`0x60006000`, not a deployed ERC20, USDC or USDT. Do not copy them onto a live RPC.
Keep the rest of the exact request pins; use a different ID only for a genuinely
new payment, never to replace an unknown native or token request.

```json
{
  "amount": "1.25",
  "asset": {
    "kind": "erc20",
    "address": "0x3333333333333333333333333333333333333333",
    "decimals": 6,
    "runtimeCodeHash": "0x5e3ce470a8506d55e59815db7232a08774174ae0c7fdb2fbc81a49e4e242b0d6"
  }
}
```

Matching replacement for the start input's `goal` (not a complete CLI input):

```json
{
  "intent": "send-token",
  "to": "0x2222222222222222222222222222222222222222",
  "amount": "1.25",
  "tokenAddress": "0x3333333333333333333333333333333333333333",
  "decimals": 6,
  "paymaster": { "mode": "none" }
}
```

The existing preview/check/run/recovery commands and Keystore boundary are
unchanged. Check contract vs recipient, decimals, amount/base units (`1250000`
here), native `valueWei:0`, gas paid in ETH and runtime hash at approval.
Symbol is not identity. Pending code checks do not verify proxy/storage behavior,
token balance, transfer return semantics or execution simulation. Stop for review
on failed preflight; after a submission attempt never unlock or re-pay to recover.
A successful receipt with missing or ambiguous Transfer events is not token
payment evidence. A matched event still does not verify asset identity, merchant
settlement or L1 finality. Use the [operator runbook](../../docs/40-os-payment-operator.md)
for recovery outcomes and live-acceptance limits.

## MCP and SDK are host-configured, not Keystore operators

The matching tools are `workflowEvmStartTool`, `workflowEvmRunTool`,
`workflowEvmCheckTool` and `workflowRecoveryPlanTool`. Agent JSON supplies only the
strict payment/query fields, never `config`, RPC, signer, policy, reader or
approval authority. A plain `zk-agent mcp` does not load the OS operator config
or automatically inherit a local Keystore signer.

A trusted host can inject `executionStore`, `evmPaymentPolicy`,
`evmPaymentReadTransport`, `evmPaymentRecoveryReader`, and (only with separately
approved external signing/authorization) `evmPaymentSubmission` into a context.
The public SDK exports `createEvmPaymentRecoveryReader({ rpcUrl, fetch })` for an
explicit read-only original-hash source. A supplied reader never falls back to
the wallet provider, even on failure. `queryReceipt` remains opt-in; having a read
source does not authorize its use or imply write capability.

Development MCP defaults to eight reviewed read-only tools plus its helper;
OS start/run, wallet export/create/restore and other mutating tools are absent.
Only the operator may select host `--profile trusted` (SDK `profile: 'trusted'`),
which restores legacy signing/writes and explicit sensitive backup/raw session
secrets. Never promote a connection via Agent JSON or as an error-repair step.
Published 1.1.0 predates profiles; read-only is not an OS/storage sandbox.
Do not query legacy secrets or attach untrusted Agents to valuable credentials.

MCP effect annotations are hints, not permission enforcement. The recommended
sequence helper still describes legacy Era onboarding, not an OS/B2B workflow.
If the required trusted-host dependencies are missing, surface the typed error
and stop; do not repair it by injecting authority through Agent input.
