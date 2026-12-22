import type {
  WorkflowExecutionStore,
  DefiProvider,
  ProjectConfig,
  WalletRequestRecord,
  WorkflowCheckpointRecord,
  WalletProvider,
  WalletSessionRecord
} from '@zk-agent/agent-core';
import type { RelayApprovalResponse, RelayCreateResponse } from '@zk-agent/agent-session-protocol';

export interface AgentToolError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
  classification?: AgentToolErrorClassification;
  suggestedAction?: string;
}

export interface AgentToolErrorClassification {
  domain: 'paymaster-validation' | 'transaction-validation' | 'bridge-router';
  stage?: 'estimation' | 'broadcast';
  policyHook?: string;
  validationKind?: string;
}

export interface AgentToolSuccess<Output> {
  ok: true;
  data: Output;
}

export interface AgentToolFailure {
  ok: false;
  error: AgentToolError;
}

export type AgentToolResult<Output> = AgentToolSuccess<Output> | AgentToolFailure;

export interface AgentToolContext {
  executionStore?: WorkflowExecutionStore;
  provider: WalletProvider;
  defiProvider?: DefiProvider;
  loadProjectConfig(): Promise<ProjectConfig | null>;
  loadWallet(walletName: string): Promise<WalletSessionRecord | null>;
  saveWallet(wallet: WalletSessionRecord): Promise<void>;
  loadWalletRequest(requestId: string): Promise<WalletRequestRecord | null>;
  saveWalletRequest(request: WalletRequestRecord): Promise<void>;
  deleteWalletRequest(requestId: string): Promise<boolean>;
  publishWalletRequestToRelay(
    walletRequest: WalletRequestRecord,
    relayUrl: string
  ): Promise<RelayCreateResponse>;
  fetchRelayApproval(
    requestId: string,
    relayUrl: string
  ): Promise<RelayApprovalResponse>;
  loadWorkflowCheckpoint(requestId: string): Promise<WorkflowCheckpointRecord | null>;
  saveWorkflowCheckpoint(checkpoint: WorkflowCheckpointRecord): Promise<void>;
  listWorkflowCheckpointIds(): Promise<string[]>;
  deleteWorkflowCheckpoint(requestId: string): Promise<boolean>;
}

export interface WalletNameInput {
  walletName: string;
}

export interface AgentTool<Input, Output> {
  name: string;
  description: string;
  execute(input: Input): Promise<AgentToolResult<Output>>;
}
