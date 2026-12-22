import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  applyWorkflowCheckpointUpdate,
  createLocalWorkflowExecutionStore,
  workflowExecutionRequest,
  createWorkflowCheckpointRecord,
  type DefiProvider,
  type WalletProvider,
  type WalletSessionRecord,
  type WorkflowCheckpointLastRun
} from '@zk-agent/agent-core';

import { createAgentToolContext, createStandardAgentTools } from '../src/index.js';

const hash = `0x${'aa'.repeat(32)}`;
const submitted: WorkflowCheckpointLastRun = {
  stage: 'goal-executed',
  executedAt: '2026-12-22T00:00:00.000Z',
  mode: 'broadcast',
  txHash: hash
};

async function withFixture(run: (fixture: Awaited<ReturnType<typeof createFixture>>) => Promise<void>) {
  const previousStorage = process.env.ZK_AGENT_STORAGE_DIR;
  const storage = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-replay-test-'));
  process.env.ZK_AGENT_STORAGE_DIR = storage;
  try {
    await run(await createFixture());
  } finally {
    if (previousStorage === undefined) delete process.env.ZK_AGENT_STORAGE_DIR;
    else process.env.ZK_AGENT_STORAGE_DIR = previousStorage;
    await rm(storage, { recursive: true, force: true });
  }
}

async function createFixture() {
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
  wallet.sessionPayload = { version: 1, provider: wallet.provider, chain: wallet.chain,
    chainId: wallet.chainId, walletAddress: wallet.walletAddress,
    sessionPublicKey: 'offline-replay-approval-v1', permissions: {} };
  let checkpoint = createWorkflowCheckpointRecord({
    requestId: 'wf-replay-test',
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
  let sendCalls = 0;
  const modes: boolean[] = [];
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
    async sendNative(input: { broadcast?: boolean }) {
      sendCalls++;
      modes.push(Boolean(input.broadcast));
      return input.broadcast
        ? { mode: 'broadcast', txHash: hash, notes: [] }
        : { mode: 'preview', preview: {}, notes: [] };
    }
  };
  const executionStore = createLocalWorkflowExecutionStore();
  // This fixture represents explicit NEW-request creation, not legacy recovery.
  await executionStore.createRequest(workflowExecutionRequest(checkpoint.requestId, wallet, checkpoint.goal as any));
  const tools = createStandardAgentTools(createAgentToolContext({
    executionStore,
    provider: provider as unknown as WalletProvider,
    defiProvider: {} as DefiProvider,
    loadProjectConfig: async () => null,
    loadWallet: async () => wallet,
    loadWorkflowCheckpoint: async () => checkpoint,
    saveWorkflowCheckpoint: async (value) => { checkpoint = value; }
  }));
  return {
    tools,
    modes,
    get sendCalls() { return sendCalls; },
    get checkpoint() { return checkpoint; },
    setLastRun(lastRun: WorkflowCheckpointLastRun) { checkpoint.lastRun = { ...lastRun }; },
    setBroadcast(broadcast: boolean) {
      checkpoint = applyWorkflowCheckpointUpdate(checkpoint, { broadcast });
    }
  };
}

for (const name of [
  'workflowRunByCheckpointTool',
  'workflowAutoTool',
  'workflowOrchestratorTool',
  'workflowPayTool'
] as const) {
  test(`${name} refuses a previously broadcast goal without sending again`, async () => {
    await withFixture(async (fixture) => {
      fixture.setLastRun(submitted);
      const tool = fixture.tools[name];
      for (let retry = 0; retry < 2; retry++) {
        const input = {
          requestId: fixture.checkpoint.requestId,
          executeWhenReady: true,
          to: `0x${'22'.repeat(20)}`,
          amount: '0.001'
        };
        const result = await tool.execute(input);
        assert.equal(result.ok, false);
        if (!result.ok) {
          assert.equal(result.error.code, 'WORKFLOW_GOAL_ALREADY_SUBMITTED');
          assert.equal(result.error.details?.txHash, hash);
          assert.ok(result.error.suggestedAction);
        }
      }
      assert.equal(fixture.sendCalls, 0);
      assert.deepEqual(fixture.checkpoint.lastRun, submitted);
    });
  });
}

test('a successful broadcast is persisted and the next call cannot replay it', async () => {
  await withFixture(async (fixture) => {
    const tool = fixture.tools.workflowRunByCheckpointTool;
    assert.equal((await tool.execute({ requestId: fixture.checkpoint.requestId })).ok, true);
    assert.equal(fixture.checkpoint.lastRun?.txHash, hash);
    const retry = await tool.execute({ requestId: fixture.checkpoint.requestId });
    assert.equal(retry.ok, false);
    if (!retry.ok) assert.equal(retry.error.code, 'WORKFLOW_GOAL_ALREADY_SUBMITTED');
    assert.equal(fixture.sendCalls, 1);
  });
});

test('switching back to preview cannot erase a previous goal submission', async () => {
  await withFixture(async (fixture) => {
    fixture.setLastRun(submitted);
    fixture.setBroadcast(false);
    const result = await fixture.tools.workflowRunByCheckpointTool.execute({
      requestId: fixture.checkpoint.requestId
    });
    assert.equal(result.ok, false);
    assert.equal(fixture.sendCalls, 0);
    assert.deepEqual(fixture.checkpoint.lastRun, submitted);
  });
});

test('a broadcast-mode goal without a hash is not safe to resubmit', async () => {
  await withFixture(async (fixture) => {
    fixture.setLastRun({ ...submitted, txHash: undefined });
    const result = await fixture.tools.workflowRunByCheckpointTool.execute({
      requestId: fixture.checkpoint.requestId
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.error.code, 'WORKFLOW_GOAL_ALREADY_SUBMITTED');
    assert.equal(fixture.sendCalls, 0);
  });
});

test('preview can be repeated and then changed to a first broadcast', async () => {
  await withFixture(async (fixture) => {
    fixture.setBroadcast(false);
    const tool = fixture.tools.workflowRunByCheckpointTool;
    const input = { requestId: fixture.checkpoint.requestId };
    assert.equal((await tool.execute(input)).ok, true);
    assert.equal((await tool.execute(input)).ok, true);
    assert.equal(fixture.checkpoint.lastRun?.mode, 'preview');
    fixture.setBroadcast(true);
    assert.equal((await tool.execute(input)).ok, true);
    assert.deepEqual(fixture.modes, [false, false, true]);
    assert.equal((await tool.execute(input)).ok, false);
    assert.equal(fixture.sendCalls, 3);
  });
});

test('a funding broadcast does not prevent executing the funded goal', async () => {
  await withFixture(async (fixture) => {
    fixture.setLastRun({
      stage: 'funding-dispatched',
      executedAt: submitted.executedAt,
      mode: 'broadcast',
      fundingKind: 'deposit',
      fundingTxHash: hash
    });
    assert.equal((await fixture.tools.workflowRunByCheckpointTool.execute({
      requestId: fixture.checkpoint.requestId
    })).ok, true);
    assert.equal(fixture.sendCalls, 1);
    assert.equal(fixture.checkpoint.lastRun?.stage, 'goal-executed');
  });
});

test('read-only orchestration retains the submission evidence', async () => {
  await withFixture(async (fixture) => {
    fixture.setLastRun(submitted);
    const result = await fixture.tools.workflowAutoTool.execute({
      requestId: fixture.checkpoint.requestId,
      executeWhenReady: false
    });
    assert.equal(result.ok, true);
    assert.equal(fixture.sendCalls, 0);
    assert.deepEqual(fixture.checkpoint.lastRun, submitted);
  });
});
