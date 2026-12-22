export const workerAction = {
  requestId: 'wf-process-test', phase: 'goal', walletName: 'mock-only',
  walletAddress: `0x${'11'.repeat(20)}`, chainId: 300, approvalReference: 'test-approval:v1',
  goal: { intent: 'send-native', to: `0x${'22'.repeat(20)}`, amount: '0.001', paymaster: { mode: 'none' } }
};
