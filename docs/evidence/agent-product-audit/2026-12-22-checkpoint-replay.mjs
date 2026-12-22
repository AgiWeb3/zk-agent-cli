// Post-fix audit probe: the historical baseline reached mock send twice; the
// current implementation must refuse both calls. Uses temporary storage; no signing,
// RPC requests, real wallets, or real broadcasts. Run from the repository root:
// node --import tsx docs/evidence/agent-product-audit/2026-12-22-checkpoint-replay.mjs
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { createWorkflowCheckpointRecord } from '../../../packages/agent-core/src/workflow-checkpoint.ts';
import { createAgentToolContext, createStandardAgentTools } from '../../../packages/agent-tools/src/index.ts';

const storage = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-replay-audit-'));
process.env.ZK_AGENT_STORAGE_DIR = storage;
process.env.ZK_AGENT_ENFORCE_TEST_STORAGE = '1';

try {
  const wallet = {
    walletName: 'audit-mock',
    walletAddress: `0x${'11'.repeat(20)}`,
    chain: 'zksync-sepolia',
    chainId: 300,
    accountKind: 'smart-account',
    paymasterMode: 'none'
  };
  let checkpoint = createWorkflowCheckpointRecord({
    requestId: 'audit-mock-replay',
    walletName: wallet.walletName,
    intent: 'send-native',
    broadcast: true,
    goal: {
      intent: 'send-native',
      to: `0x${'22'.repeat(20)}`,
      amount: '0.001',
      paymaster: { mode: 'none' }
    }
  });
  checkpoint.lastRun = {
    stage: 'goal-executed',
    executedAt: new Date().toISOString(),
    mode: 'broadcast',
    txHash: `0x${'aa'.repeat(32)}`
  };
  let sendCalls = 0;
  const provider = {
    async inspectWallet() {
      return {
        ...wallet,
        executionAddress: wallet.walletAddress,
        deploymentStatus: 'deployed',
        approvalReady: true,
        codeLength: 1,
        sessionPrivateKeyStored: true,
        writeReady: true,
        blockers: [],
        notes: []
      };
    },
    async getBalances() {
      return {
        ...wallet,
        balances: [{ type: 'native', symbol: 'ETH', balance: '1', decimals: 18 }]
      };
    },
    async sendNative() {
      sendCalls++;
      return {
        mode: 'broadcast',
        txHash: `0x${String(sendCalls).padStart(64, '0')}`,
        notes: []
      };
    }
  };
  const context = createAgentToolContext({
    provider,
    defiProvider: {},
    loadWallet: async () => wallet,
    loadWorkflowCheckpoint: async () => checkpoint,
    saveWorkflowCheckpoint: async (value) => {
      checkpoint = value;
    }
  });
  const tool = createStandardAgentTools(context).workflowRunByCheckpointTool;
  const first = await tool.execute({ requestId: checkpoint.requestId });
  const second = await tool.execute({ requestId: checkpoint.requestId });

  console.log(JSON.stringify({
    evidenceTier: 'offline-mock',
    historicalMockSendCallsBeforeFix: 2,
    preexistingBroadcastTxHash: true,
    sameCheckpointCalls: 2,
    firstOk: first.ok,
    secondOk: second.ok,
    mockSendCalls: sendCalls,
    realTransactions: 0
  }, null, 2));
  assert.equal(first.ok, false);
  assert.equal(second.ok, false);
  assert.equal(first.error?.code, 'WORKFLOW_GOAL_ALREADY_SUBMITTED');
  assert.equal(second.error?.code, 'WORKFLOW_GOAL_ALREADY_SUBMITTED');
  assert.equal(sendCalls, 0);
} finally {
  await rm(storage, { recursive: true, force: true });
}
