import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  AgentError,
  createWorkflowCheckpointRecord,
  loadWorkflowCheckpoint,
  saveWalletSession,
  saveWorkflowCheckpoint,
  type DefiProvider,
  type WalletProvider,
  type WalletSessionRecord
} from '@zk-agent/agent-core';

import { createPayCommand, createWorkflowCommand } from '../src/commands/workflow.ts';

for (const commandName of ['run', 'resume', 'auto', 'pay', 'top-level-pay']) {
  test(`${commandName} cannot execute a checkpoint with an existing goal broadcast`, async () => {
    const previousStorage = process.env.ZK_AGENT_STORAGE_DIR;
    const storage = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-cli-replay-'));
    process.env.ZK_AGENT_STORAGE_DIR = storage;
    try {
      const wallet: WalletSessionRecord = {
        walletName: 'main',
        walletAddress: `0x${'11'.repeat(20)}`,
        chain: 'zksync-sepolia',
        chainId: 300,
        provider: 'zksync-sso',
        accountKind: 'smart-account',
        paymasterMode: 'none',
        createdAt: '2026-12-22T00:00:00.000Z'
      };
      const checkpoint = createWorkflowCheckpointRecord({
        requestId: 'wf-cli-replay',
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
        executedAt: checkpoint.createdAt,
        mode: 'broadcast',
        txHash: `0x${'aa'.repeat(32)}`
      };
      await saveWalletSession(wallet);
      await saveWorkflowCheckpoint(checkpoint);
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
          throw new AgentError('MOCK_SEND_REACHED', 'Replay reached the mock send provider.');
        }
      };
      const deps = {
        provider: provider as unknown as WalletProvider,
        defiProvider: {} as DefiProvider
      };
      const topLevel = commandName === 'top-level-pay';
      const command = topLevel ? createPayCommand(deps) : createWorkflowCommand(deps);
      command.exitOverride();
      const args = ['node', 'test-workflow'];
      if (!topLevel) args.push(commandName);
      args.push('--request-id', checkpoint.requestId);
      if (commandName === 'auto') args.push('--execute-when-ready');
      await assert.rejects(() => command.parseAsync(args), (error: unknown) => {
        assert.ok(error instanceof AgentError);
        assert.equal(error.code, 'WORKFLOW_GOAL_ALREADY_SUBMITTED');
        assert.equal(error.details?.txHash, checkpoint.lastRun?.txHash);
        return true;
      });
      assert.equal(sendCalls, 0);
      assert.deepEqual((await loadWorkflowCheckpoint(checkpoint.requestId))?.lastRun, checkpoint.lastRun);
    } finally {
      if (previousStorage === undefined) delete process.env.ZK_AGENT_STORAGE_DIR;
      else process.env.ZK_AGENT_STORAGE_DIR = previousStorage;
      await rm(storage, { recursive: true, force: true });
    }
  });
}
