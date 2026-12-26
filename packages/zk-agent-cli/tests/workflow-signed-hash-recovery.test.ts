import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { createLocalWorkflowExecutionStore, type LocalWorkflowPaymentAction,
  type WorkflowExecutionRequest, type WorkflowRecoveryPlan } from '@zk-agent/agent-core';
import { ZkSyncWalletProvider } from '@zk-agent/provider-zksync-wallet';
import { createWorkflowCommand } from '../src/commands/workflow.js';
import { createZkAgentMcpServer, planWorkflowRecovery, runZkAgentTool } from '../src/sdk.js';
import { createWorkflowEvaluationFixture, withEvaluationStorage, withoutEvaluationNetwork } from '../../agent-tools/evals/workflow-fixture.mjs';
import { snapshotFiles, assertFilesUnchanged } from '../../agent-tools/tests/fixtures/workflow-reconciliation.mjs';

const from = `0x${'11'.repeat(20)}`; const to = `0x${'22'.repeat(20)}`;
const tokenAddress = `0x${'33'.repeat(20)}`; const txHash = `0x${'aa'.repeat(32)}`; const blockHash = `0x${'bb'.repeat(32)}`;
const topic = (a: string) => `0x${a.slice(2).padStart(64,'0')}`;
async function capture(run: () => Promise<unknown>) {
  const write = process.stdout.write; let output = '';
  process.stdout.write = ((chunk: string) => { output += String(chunk); return true; }) as typeof write;
  try { await run(); } finally { process.stdout.write = write; }
  return JSON.parse(output) as WorkflowRecoveryPlan & { ok: true };
}
function stable(input: WorkflowRecoveryPlan & { ok?: boolean }) {
  const { observedAt,ok,...rest } = input; return JSON.parse(JSON.stringify(rest));
}
for (const token of [false,true]) for (const found of [false,true]) {
  test(`v3 locked unknown ${token ? 'ERC20' : 'native'} ${found ? 'included' : 'not-found'} recovery matches CLI/SDK/MCP without writes`, async (t) => {
    await withoutEvaluationNetwork(async (network: { attempts: number }) => withEvaluationStorage(async () => {
      const f = await createWorkflowEvaluationFixture(); const store = createLocalWorkflowExecutionStore(); const provider = new ZkSyncWalletProvider();
      const request: WorkflowExecutionRequest = { requestId:'v3-public-recovery',walletName:'synthetic-only',walletAddress:from,chainId:8022833,
        goal:token ? { intent:'send-token',to,tokenAddress,amount:'1',decimals:6 } : { intent:'send-native',to,amount:'0.001' } };
      const action: LocalWorkflowPaymentAction = { ...structuredClone(request),phase:'goal',approvalReference:`approval-v1:${'ab'.repeat(32)}`,
        execution:{ accountKind:'eoa',profile:null,executionAddress:from,encoding:'evm-eip1559-direct-v1' } };
      await store.createSignedHashRequest(request);
      await assert.rejects(store.executeWithSignedHash(request,action,async (context) => {
        await context.persistSignedTransactionHash(txHash); throw new Error('SYNTHETIC_LOST_ACK');
      }),{ code:'WORKFLOW_EXECUTION_UNCERTAIN' });
      const lockFile = path.join(process.env.ZK_AGENT_STORAGE_DIR!,'workflow-executions',`${request.requestId}.goal.lock`);
      fs.writeFileSync(lockFile,JSON.stringify({ version:1,owner:'synthetic-orphan' }),{ mode:0o600 });
      const context = { ...f.createContext(),executionStore:store,provider };
      for (const key of ['loadWallet','saveWallet','loadWorkflowCheckpoint','saveWorkflowCheckpoint'] as const) {
        context[key] = async () => assert.fail('Read-only v3 recovery cannot touch a wallet/checkpoint');
      }
      const before = snapshotFiles();
      const http = t.mock.method(globalThis,'fetch',async (_url: unknown,init: RequestInit) => {
        const body = JSON.parse(String(init.body)); const block = { blockNumber:'0x2a',blockHash };
        let result: unknown;
        if (body.method === 'eth_chainId') result = '0x7a6b31';
        else if (body.method === 'eth_getTransactionReceipt') {
          assert.deepEqual(body.params,[txHash]);
          result = !found ? null : { ...block,transactionHash:txHash,status:'0x1',logs:token ? [{
            ...block,transactionHash:txHash,logIndex:'0x0',address:tokenAddress,
            topics:['0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',topic(from),topic(to)],
            data:`0x${(1000000n).toString(16).padStart(64,'0')}`,removed:false
          }] : [] };
        } else if (body.method === 'eth_getTransactionByHash') {
          assert.deepEqual(body.params,[txHash]);
          result = !found ? null : { ...block,hash:txHash,chainId:'0x7a6b31',from,to:token ? tokenAddress : to,
            value:token ? '0x0' : '0x38d7ea4c68000',type:'0x2',
            input:token ? `0xa9059cbb${topic(to).slice(2)}${(1000000n).toString(16).padStart(64,'0')}` : '0x' };
        } else if (body.method === 'eth_getBlockByNumber') result = { hash:blockHash,number:'0x2a',transactions:[txHash] };
        else assert.fail('No broadcast or other RPC is permitted');
        return Response.json({ jsonrpc:'2.0',id:body.id,result });
      });
      const input = { requestId:request.requestId,queryReceipt:true,includePaymentEvidence:true };
      const direct = await planWorkflowRecovery(input,{ executionStore:store,getTransactionEvidence:provider.getTransactionEvidence.bind(provider) });
      const cli = await capture(() => createWorkflowCommand({ provider }).parseAsync(['node','test','recovery-plan','--request-id',request.requestId,
        '--query-receipt','--include-payment-evidence']));
      const sdk = await runZkAgentTool('workflowRecoveryPlanTool',input,context); assert.equal(sdk.ok,true);
      const server = createZkAgentMcpServer({ context });
      try {
        const mcp = await (server as any)._registeredTools.workflowRecoveryPlanTool.handler(input); assert.notEqual(mcp.isError,true);
        for (const other of [cli,sdk.data as WorkflowRecoveryPlan,JSON.parse(mcp.content[0].text).result.data]) {
          assert.deepEqual(stable(other),stable(direct));
        }
      } finally { await server.close(); }
      assert.equal(direct.execution?.schemaVersion,3); assert.equal(direct.execution.state,'unknown'); assert.equal(direct.execution.locked,true);
      assert.equal(direct.execution.txHash,txHash); assert.equal(direct.status,found ? 'included-success' : 'receipt-not-found');
      assert.equal(direct.resubmissionAllowed,false); assert.equal(direct.paymentVerified,false); assert.equal(direct.finality,'not-assessed');
      if (found) assert.equal(direct.paymentEvidence?.asset,token ? 'token-event-observed' : 'native-call-observed');
      assert.equal(http.mock.callCount(),found ? 32 : 24); assert.equal(network.attempts,0); assertFilesUnchanged(before);
      await assert.rejects(store.executeWithSignedHash(request,action,async () => assert.fail('No resend')),{ code:'WORKFLOW_EXECUTION_LOCKED' });
      assertFilesUnchanged(before);
    }));
  });
}
