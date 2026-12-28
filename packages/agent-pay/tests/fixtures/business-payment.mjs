// Public synthetic fixtures only. No real wallet, approval, token identity or signed bytes.
export const businessScope = { namespace: 'host-a', buyerId: 'buyer-a', supplierId: 'supplier-a' };
export const mockTxHash = `0x${'aa'.repeat(32)}`;
export function businessTerms() {
  return {
    format: 'zk-agent-business-payment-terms', version: 1, ...businessScope, businessId: 'invoice-001',
    service: { reference: 'fixed-data-v1', termsHash: `0x${'55'.repeat(32)}` },
    payment: { chainId: 8022833, payer: `0x${'11'.repeat(20)}`, recipient: `0x${'22'.repeat(20)}`,
      asset: { kind: 'erc20', address: `0x${'33'.repeat(20)}`, decimals: 6, runtimeCodeHash: `0x${'44'.repeat(32)}` },
      amountBaseUnits: '1250000', maxGasFeeWei: '10000000000000', confirmation: 'testnet-inclusion-only' },
    validity: { notBefore: '2026-12-27T00:00:00.000Z', expiresAt: '2026-12-28T00:00:00.000Z' }
  };
}
export function businessRequest(reservation) {
  const terms = reservation.terms;
  if (terms.payment.asset.kind !== 'erc20' || terms.payment.amountBaseUnits !== '1250000' || terms.payment.asset.decimals !== 6) {
    throw new Error('This composition fixture only covers the fixed synthetic ERC20 payment');
  }
  return { requestId: reservation.workflowRequestId, walletName: 'synthetic-buyer', walletAddress: terms.payment.payer,
    chainId: terms.payment.chainId, goal: { intent: 'send-token', to: terms.payment.recipient,
      amount: '1.25', tokenAddress: terms.payment.asset.address, decimals: 6, paymaster: { mode: 'none' } } };
}
export function businessAction(request) {
  return { ...request, phase: 'goal', approvalReference: `approval-v1:${'bb'.repeat(32)}`,
    execution: { accountKind: 'eoa', profile: null, executionAddress: request.walletAddress, encoding: 'evm-eip1559-direct-v1' } };
}
