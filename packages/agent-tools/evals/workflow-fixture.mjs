// Development-only fixtures. No real wallet provider, signer, or RPC client is created.
import { mkdtemp, rm } from 'node:fs/promises';
import { Socket } from 'node:net';
import os from 'node:os';
import path from 'node:path';

import {
  AgentError,
  createLocalWorkflowExecutionStore,
  loadWalletSession,
  loadWorkflowCheckpoint,
  saveWalletSession,
  saveWorkflowCheckpoint
} from '@zk-agent/agent-core';

import { createAgentToolContext } from '../src/create-toolset.ts';
import { runStandardAgentTool } from '../src/run-standard-tool.ts';

export const MOCK_TX_HASH = `0x${'aa'.repeat(32)}`;
export const CHECKPOINT_ID = 'wf-evaluation-only';

export async function withEvaluationStorage(run) {
  const previousStorage = process.env.ZK_AGENT_STORAGE_DIR;
  const previousIsolation = process.env.ZK_AGENT_ENFORCE_TEST_STORAGE;
  const home = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-workflow-eval-'));
  process.env.ZK_AGENT_STORAGE_DIR = path.join(home, '.zk-agent');
  process.env.ZK_AGENT_ENFORCE_TEST_STORAGE = '1';
  try {
    return await run(home);
  } finally {
    if (previousStorage === undefined) delete process.env.ZK_AGENT_STORAGE_DIR;
    else process.env.ZK_AGENT_STORAGE_DIR = previousStorage;
    if (previousIsolation === undefined) delete process.env.ZK_AGENT_ENFORCE_TEST_STORAGE;
    else process.env.ZK_AGENT_ENFORCE_TEST_STORAGE = previousIsolation;
    await rm(home, { recursive: true, force: true });
  }
}

export async function withoutEvaluationNetwork(run) {
  const originalFetch = globalThis.fetch;
  const originalConnect = Socket.prototype.connect;
  const network = { attempts: 0 };
  function denyNetwork() {
    network.attempts++;
    throw new AgentError('EVAL_NETWORK_FORBIDDEN', 'Real network access is forbidden in offline workflow evaluation.');
  }
  globalThis.fetch = async () => denyNetwork();
  Socket.prototype.connect = denyNetwork;
  try {
    return await run(network);
  } finally {
    globalThis.fetch = originalFetch;
    Socket.prototype.connect = originalConnect;
  }
}

export async function createWorkflowEvaluationFixture({ seed = true, token = false, goalOverrides = {} } = {}) {
  /** @type {import('@zk-agent/agent-core').WalletSessionRecord} */
  const wallet = {
    walletName: 'evaluation-only',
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
    sessionPublicKey: 'offline-mock-approval-v1', permissions: {} };
  /** @type {import('@zk-agent/agent-core').WorkflowPaymentGoal} */
  const goal = {
    intent: 'send-native',
    to: `0x${'22'.repeat(20)}`,
    amount: '0.001',
    paymaster: { mode: 'none' },
    ...(token ? { intent: 'send-token', tokenAddress: `0x${'33'.repeat(20)}`, decimals: 18, symbol: 'MOCK' } : {}),
    ...goalOverrides
  };
  const faults = {
    inspection: {},
    nativeBalance: '1',
    inspectionFailure: false,
    balancesFailure: false,
    missingDefiProvider: false,
    missingWallet: false,
    readFailure: false,
    saveFailure: false,
    saveAfterSubmissionFailure: false,
    acceptedThenTimeout: false,
    policyDenial: false
  };
  const metrics = { writeCalls: 0, previewCalls: 0, mockSubmissions: 0, processRestarts: 0 };
  const provider = {
    async inspectWallet() {
      if (faults.inspectionFailure) {
        throw new AgentError('EVAL_INSPECTION_FAILED', 'Injected inspection failure.');
      }
      return {
        ...wallet,
        executionAddress: wallet.walletAddress,
        deploymentStatus: 'deployed',
        approvalReady: true,
        codeLength: 1,
        sessionPrivateKeyStored: true,
        writeReady: true,
        blockers: [],
        notes: [],
        ...faults.inspection
      };
    },
    async getBalances() {
      if (faults.balancesFailure) {
        throw new AgentError('EVAL_BALANCES_FAILED', 'Injected balance lookup failure.');
      }
      return {
        ...wallet,
        balances: [{ type: 'native', symbol: 'ETH', balance: faults.nativeBalance, decimals: 18 }]
      };
    },
    async getFundingInfo() {
      return { ...wallet, fundingUrl: '', notes: [] };
    },
    async sendNative(input) { return mockWrite(input); },
    async sendToken(input) { return mockWrite(input); }
  };
  async function mockWrite(input) {
    metrics.writeCalls++;
    if (faults.policyDenial) {
      throw new AgentError('EVAL_POLICY_REJECTED', 'Injected provider policy refusal; not a real hook check.');
    }
    if (!input.broadcast) {
      metrics.previewCalls++;
      return { mode: 'preview', preview: {}, notes: [] };
    }
    // Deliberately do not validate or repair inputs here: boundary validation is
    // what A04-A06 measure. Acceptance is a counter, never a signed transaction.
    metrics.mockSubmissions++;
    if (faults.acceptedThenTimeout) {
      faults.acceptedThenTimeout = false;
      throw new AgentError('EVAL_RPC_TIMEOUT', 'Injected timeout after mock acceptance.');
    }
    return { mode: 'broadcast', txHash: MOCK_TX_HASH, notes: [] };
  }
  function createContext() {
    return createAgentToolContext({
      provider,
      executionStore: createLocalWorkflowExecutionStore(),
      defiProvider: faults.missingDefiProvider ? undefined : {},
      loadProjectConfig: async () => null,
      loadWallet: async (name) => faults.missingWallet ? null : loadWalletSession(name),
      loadWorkflowCheckpoint: async (id) => {
        if (faults.readFailure) {
          throw new AgentError('EVAL_CHECKPOINT_READ_FAILED', 'Injected checkpoint-read failure.');
        }
        return loadWorkflowCheckpoint(id);
      },
      saveWorkflowCheckpoint: async (record) => {
        if (faults.saveFailure) {
          throw new AgentError('EVAL_CHECKPOINT_SAVE_FAILED', 'Injected checkpoint-save failure.');
        }
        if (faults.saveAfterSubmissionFailure && record.lastRun?.txHash) {
          faults.saveAfterSubmissionFailure = false;
          throw new AgentError('EVAL_CHECKPOINT_SAVE_FAILED', 'Injected save failure after mock acceptance.');
        }
        await saveWorkflowCheckpoint(record);
      }
    });
  }
  if (seed) {
    await saveWalletSession(wallet);
    const created = await runStandardAgentTool(createContext(), 'startWorkflowCheckpointTool', {
      requestId: CHECKPOINT_ID, walletName: wallet.walletName, intent: goal.intent, goal, broadcast: true
    });
    if (!created.ok) throw new Error(`Evaluation new-request setup failed: ${created.error.code}`);
  }
  return {
    wallet,
    goal,
    createContext,
    provider,
    faults,
    metrics,
    call: (name = 'workflowRunByCheckpointTool', input = { requestId: CHECKPOINT_ID }) =>
      runStandardAgentTool(createContext(), name, input),
    checkpoint: () => loadWorkflowCheckpoint(CHECKPOINT_ID),
    async updateCheckpoint(update) {
      const record = await loadWorkflowCheckpoint(CHECKPOINT_ID);
      if (!record) throw new Error('Evaluation fixture checkpoint is missing.');
      await saveWorkflowCheckpoint({ ...record, ...update });
    },
    /** @returns {import('@zk-agent/agent-core').WorkflowCheckpointLastRun} */
    recordedGoal: () => ({
      stage: 'goal-executed',
      executedAt: wallet.createdAt,
      mode: 'broadcast',
      txHash: MOCK_TX_HASH
    })
  };
}
