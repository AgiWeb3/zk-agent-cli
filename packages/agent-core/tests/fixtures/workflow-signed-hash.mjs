// Public synthetic identities only; no key, signer or network.
export const signedHash = `0x${'aa'.repeat(32)}`;
export const signedRequest = { requestId: 'v3-process-payment', walletName: 'synthetic-only',
  walletAddress: `0x${'11'.repeat(20)}`, chainId: 8022833,
  goal: { intent: 'send-native', to: `0x${'22'.repeat(20)}`, amount: '0.001', paymaster: { mode: 'none' } } };
export const signedAction = { ...structuredClone(signedRequest), phase: 'goal',
  approvalReference: `approval-v1:${'ab'.repeat(32)}`,
  execution: { accountKind: 'eoa', profile: null, executionAddress: signedRequest.walletAddress,
    encoding: 'evm-eip1559-direct-v1' } };
