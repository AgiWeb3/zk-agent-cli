import assert from 'node:assert/strict';
import test from 'node:test';
import { createLocalWorkflowExecutionStore } from '@zk-agent/agent-core';
import { createAgentToolContext, type AgentToolContext } from '@zk-agent/agent-tools';
import * as wallet from '@zk-agent/provider-zksync-wallet';
import { createWorkflowCommand } from '../src/commands/workflow.js';
import { buildMcpInputSchema } from '../src/mcp-server.js';
import { createEvmPaymentWorkflow, createZkAgentMcpServer, planWorkflowRecovery, runZkAgentTool } from '../src/sdk.js';
import { workflowFixture } from '../../provider-zksync-wallet/tests/fixtures/evm-payment-workflow.js';
import { createWorkflowEvaluationFixture, withEvaluationStorage, withoutEvaluationNetwork } from '../../agent-tools/evals/workflow-fixture.mjs';
import { snapshotFiles, assertFilesUnchanged } from '../../agent-tools/tests/fixtures/workflow-reconciliation.mjs';

async function capture(run: () => Promise<unknown>) {
  const write=process.stdout.write;let output='';process.stdout.write=((chunk:string)=>{output+=String(chunk);return true;}) as typeof write;
  try { await run(); } finally { process.stdout.write=write; }
  const {ok,...data}=JSON.parse(output);assert.equal(ok,true);return data;
}
async function invoke(surface:string,operation:'start'|'run',input:unknown,context:AgentToolContext) {
  if(surface==='direct') return createEvmPaymentWorkflow({executionStore:context.executionStore,submission:context.evmPaymentSubmission})[operation](input as never);
  if(surface==='cli') return capture(()=>createWorkflowCommand({evmPaymentSubmission:context.evmPaymentSubmission})
    .parseAsync(['node','test',operation==='start'?'evm-start':'evm-run','--input',JSON.stringify(input)]));
  const name=operation==='start'?'workflowEvmStartTool':'workflowEvmRunTool';
  let result;
  if(surface==='tool') result=await runZkAgentTool(name,input,context);
  else {
    const server=createZkAgentMcpServer({context, profile: 'trusted'});
    try {const response=await (server as any)._registeredTools[name].handler(input);result=JSON.parse(response.content[0].text).result;}
    finally {await server.close();}
  }
  if(!result.ok) throw Object.assign(new Error(result.error.message),{code:result.error.code});
  return result.data;
}
for(const token of [false,true]) for(const fault of ['none','lost-ack','denied'] as const) {
  test(`public ${token?'ERC20':'native'} ${fault} has identical direct SDK/tool/MCP/CLI semantics`,async()=>{
    const observed:unknown[]=[];
    await withoutEvaluationNetwork(async(network:{attempts:number})=>{
      for(const surface of ['direct','tool','mcp','cli']) await withEvaluationStorage(async()=>{
        const store=createLocalWorkflowExecutionStore();const f=workflowFixture(store,token);
        if(fault==='denied') f.submission.authorize=async()=>{f.events.push('authorize');return false;};
        if(fault==='lost-ack') {
          const broadcast=f.submission.transport.broadcastTransaction;
          f.submission.transport.broadcastTransaction=async(raw)=>{await broadcast(raw);throw new Error('SYNTHETIC_LOST_ACK');};
        }
        const base=(await createWorkflowEvaluationFixture({seed:false})).createContext();
        const context=createAgentToolContext({...base,executionStore:store,evmPaymentSubmission:f.submission});
        for(const key of ['loadWallet','saveWallet','loadWalletRequest','saveWalletRequest','loadWorkflowCheckpoint','saveWorkflowCheckpoint'] as const) {
          context[key]=async()=>assert.fail('Public EVM workflow must not load a wallet or acquire approval implicitly');
        }
        const start=await invoke(surface,'start',f.start,context);const before=snapshotFiles();
        const preview=await invoke(surface,'run',{...f.run,broadcast:false},context);assertFilesUnchanged(before);assert.deepEqual(f.events,[]);
        let result;
        if(fault==='none') result=await invoke(surface,'run',f.run,context);
        else await assert.rejects(invoke(surface,'run',f.run,context),{code:'WORKFLOW_EXECUTION_UNCERTAIN'});
        const after=snapshotFiles();const eventCount=f.events.length;
        await assert.rejects(invoke(surface,'run',f.run,context),{code:'WORKFLOW_EXECUTION_UNCERTAIN'});
        assertFilesUnchanged(after);assert.equal(f.events.length,eventCount);
        const recovery=await planWorkflowRecovery({requestId:f.run.requestId},{executionStore:store});
        assert.equal(recovery.resubmissionAllowed,false);assert.equal(recovery.paymentVerified,false);
        assert.equal(recovery.execution?.txHash,fault==='denied'?undefined:f.signed.hash);
        assertFilesUnchanged(after);observed.push({start,preview,result,events:f.events,state:recovery.execution?.state});
      });
      assert.equal(network.attempts,0);
    });
    for(const result of observed.slice(1)) assert.deepEqual(result,observed[0]);
  });
}
for(const surface of ['direct','tool','mcp','cli']) test(`${surface} default broadcast fails closed without host configuration`,async()=>{
  await withoutEvaluationNetwork(async()=>withEvaluationStorage(async()=>{
    const store=createLocalWorkflowExecutionStore();const f=workflowFixture(store);const base=(await createWorkflowEvaluationFixture({seed:false})).createContext();
    const context={...base,executionStore:store};await invoke(surface,'start',f.start,context);const before=snapshotFiles();
    await assert.rejects(invoke(surface,'run',f.run,context),{code:'EVM_PAYMENT_SUBMISSION_DEPENDENCIES_REQUIRED'});
    assert.equal((await store.inspect(f.run.requestId))?.state,'reserved');assertFilesUnchanged(before);assert.deepEqual(f.events,[]);
  }));
});
test('new MCP schemas are explicit/strict; agent JSON cannot inject authority, signer, chain overrides or RPC',()=>{
  const f=workflowFixture(createLocalWorkflowExecutionStore());
  for(const [name,input] of [['workflowEvmStartTool',f.start],['workflowEvmRunTool',f.run]] as const){
    const schema=buildMcpInputSchema(undefined,name);assert.equal(schema.safeParse(input).success,true);
    for(const field of ['approved','authorize','signer','privateKey','rpcUrl','txHash','evmPaymentSubmission']) assert.equal(schema.safeParse({...input,[field]:true}).success,false);
    for(const field of ['nonce','gasLimit','maxFeePerGas','maxPriorityFeePerGas','requestId']) {
      const missing={...input} as Record<string,unknown>;delete missing[field];assert.equal(schema.safeParse(missing).success,false);
    }
  }
  assert.equal(buildMcpInputSchema(undefined,'workflowEvmStartTool').safeParse({...f.start,chainId:324}).success,false);
  assert.equal(buildMcpInputSchema(undefined,'workflowEvmStartTool').safeParse({...f.start,goal:{...f.start.goal,approved:true}}).success,false);
  assert.equal(buildMcpInputSchema(undefined,'workflowEvmRunTool').safeParse({...f.run,from:f.start.from}).success,false);
  assert.equal(typeof wallet.createEvmPaymentWorkflow,'function');assert.equal(typeof wallet.createEvmPaymentTransport,'function');
  assert.equal((wallet as Record<string,unknown>).submitProtectedEvmPayment,undefined);
});
