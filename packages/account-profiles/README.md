# @zk-agent/account-profiles

This package hosts built-in zkSync smart-account profiles that `zk-agent-cli`
can recognize without forcing the user to manually wire every account artifact.

Current scope:

- `sed-lite`
- `daily-spend-limit`

Important boundary:

- the Solidity source is checked in here
- the exported zkSync EraVM artifacts for the current first-party profiles are
  generated under `artifacts/` (Git-ignored); source checkouts must run
  `compile:eravm` before artifact-dependent commands
- the packaged `zk-agent-cli` release now bundles those exported artifacts so
  built-in `--profile` predict/deploy flows work from the npm package too
- `ZK_AGENT_ACCOUNT_PROFILES_ROOT` is only needed when you want to override the
  artifact root during source development or in a custom runtime layout

Rebuild the exported EraVM artifacts with:

```bash
pnpm --filter @zk-agent/account-profiles compile:eravm
```

The Hardhat zkSync config for this package must keep
`zksolc.settings.enableEraVMExtensions = true`; without it, native smart-account
validation paths that touch zkSync system contracts can deploy successfully but
fail at runtime.

For the funded Era Testnet312 development target, use the workspace read-only
preflight after compilation:

```bash
# Run from the workspace root; an explicit public wallet address must be configured.
pnpm --filter @zk-agent/account-profiles compile:eravm
pnpm preflight:era312-contracts -- --chain-id 312
pnpm test:era312-contracts
```

This prepares the existing `create2Account` account recipe and native `create`
hook recipes without a signer, estimates each on312, and never broadcasts.
It does not load the legacy deployment configuration or reuse its addresses.
The existing `deploy:*` utilities below remain legacy300 tools and are **not**
the312 deployment path. An estimate is not execution approval or AA acceptance.
See [network and acceptance details](../../docs/30-era-testnet-312.md).

This writes:

- `artifacts-zk/` as the raw Hardhat zkSync output
- `artifacts/sed-lite/Account.json` as the minimal CLI-readable export
- `artifacts/sed-lite/EOAValidator.json` as the standalone K1 validator export used by the upgraded SED Lite auth path
- `artifacts/sed-lite/NativePerTxLimitHook.json` as the first SED Lite policy-hook export
- `artifacts/sed-lite/TargetAllowlistHook.json` as the second SED Lite policy-hook export
- `artifacts/sed-lite/TargetSelectorAllowlistHook.json` as the third SED Lite policy-hook export
- `artifacts/daily-spend-limit/Account.json` as the minimal CLI-readable export

Why this package exists:

- keep built-in account recipes out of the generic provider core
- give the CLI a stable registry for first-party AA profiles
- leave room for later profiles such as multisig or WebAuthn-backed accounts

Current `sed-lite` notes:

- constructor shape is `Account(address owner)`
- recommended default deployment is `create2Account`
- default salt is `0x00...00` for deterministic first-pass prediction
- it is inspired by Clave's account architecture, but intentionally keeps the
  current repository's raw ECDSA smart-account signing flow
- account validation is now routed through a dedicated K1 validator contract
  instead of being hardcoded inside the account core
- each new account bootstraps its own default `EOAValidator` during
  construction, and the validator can be rotated later through a self-call
- the account internals are now split into lightweight `Auth` and `*Manager`
  contracts, borrowing Clave's separation of concerns without copying its full
  linked-list storage and proxy stack
- it is a better AA base profile than `daily-spend-limit` for general account
  lifecycle work because owner rotation and module toggling are first-class
  self-calls instead of hardcoded policy branches
- it now includes a minimal validation-hook pipeline so policy contracts can be
  attached without re-baking the account core
- live Sepolia validation now covers deploy, native transfer, validation-time
  rejection for over-cap native transfers, and the first standalone
  `NativePerTxLimitHook` deployment / enablement path
- `TargetAllowlistHook` is now also compiled/exported and exposed through the
  CLI hook-management surface; it is deployed on Sepolia at
  `0x7d397543D22a01e38e73c1029af7EbdF6F8D13BD`, and live validation now confirms
  that allowlisted recipients succeed while non-allowlisted recipients are
  rejected during account validation with `Target is not allowlisted`
- `TargetSelectorAllowlistHook` is now also compiled/exported and exposed
  through the CLI hook-management surface; it is deployed on Sepolia at
  `0x06FBe4ddda312311694DB81f9471b20E66101dEe`, and live validation now confirms
  that an allowlisted selector call succeeds while a different selector on the
  same target is rejected during account validation with
  `Target selector is not allowlisted`
- the same hook is now also validated on the approval-based paymaster path:
  below-cap transfers succeed and over-cap transfers fail during fee estimation
  with the hook-specific validation reason

Current `daily-spend-limit` notes:

- constructor shape is `Account(address owner)`
- recommended default deployment is `create2Account`
- default salt is `0x00...00` for deterministic first-pass prediction
- the policy module currently guards native-token spend, not generic ERC-20
  calldata parsing
- live Sepolia validation still shows that native transfer enforcement for this
  profile needs more EraVM-specific work; moving the policy into validation
  immediately hits the documented `SystemContext` restriction because the policy
  relies on `block.timestamp`
