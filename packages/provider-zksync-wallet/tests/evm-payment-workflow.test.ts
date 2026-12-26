import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createLocalWorkflowExecutionStore, planWorkflowRecovery } from '@zk-agent/agent-core';
import { createEvmPaymentWorkflow, createEvmPaymentTransport, type EvmPaymentSubmissionDependencies } from '../src/index.js';
import { workflowFixture } from './fixtures/evm-payment-workflow.js';
import { withEvaluationStorage, withoutEvaluationNetwork } from '../../agent-tools/evals/workflow-fixture.mjs';
import { snapshotFiles, assertFilesUnchanged } from '../../agent-tools/tests/fixtures/workflow-reconciliation.mjs';

const isolated = (run: () => Promise<void>) => withoutEvaluationNetwork(async () => withEvaluationStorage(async () => {
  fs.mkdirSync(process.env.ZK_AGENT_STORAGE_DIR!, { recursive: true }); await run();
}));
const code = (code: string) => ({ code });
for (const token of [false, true]) {
  test(`public ${token ? 'ERC20' : 'native'} start/preview is JSON-safe, v3 and zero external callbacks`, async () => isolated(async () => {
    const store = createLocalWorkflowExecutionStore(); const f = workflowFixture(store, token);
    const service = createEvmPaymentWorkflow({ executionStore: store, submission: f.submission });
    const start = await service.start(f.start); const before = snapshotFiles();
    const preview = await service.run({ ...f.run, broadcast: false });
    assert.deepEqual(preview, (({ schemaVersion, state, ...rest }) => rest)(start));
    assert.equal(start.schemaVersion, 3); assert.equal(start.state, 'reserved'); assert.equal(start.paymentVerified, false);
    assert.equal(start.unsignedTransactionHash, f.signed.unsignedHash);
    assert.deepEqual(f.events, []); assertFilesUnchanged(before); JSON.stringify(start);
    await assert.rejects(service.start(f.start), code('WORKFLOW_EXECUTION_REQUEST_EXISTS'));
  }));
  test(`public ${token ? 'ERC20' : 'native'} submission authorizes exact bytes inside barrier and persists hash before broadcast`, async () => isolated(async () => {
    const store = createLocalWorkflowExecutionStore(); const f = workflowFixture(store, token);
    const service = createEvmPaymentWorkflow({ executionStore: store, submission: f.submission });
    await service.start(f.start); const result = await service.run(f.run);
    assert.equal('txHash' in result && result.txHash, f.signed.hash); assert.equal(result.paymentVerified, false);
    assert.equal(result.authorizationVerified, false); assert.equal(result.finality, 'not-assessed');
    assert.equal(result.resubmissionAllowed, false); assert.equal(result.scope, 'os-evm-payment-workflow'); JSON.stringify(result);
    assert.deepEqual(f.events, ['authorize','chain','code','nonce','balance','address','sign','chain','broadcast']);
    const before = snapshotFiles();
    for (const broadcast of [false, true]) await assert.rejects(service.run({ ...f.run, broadcast }), code('WORKFLOW_EXECUTION_UNCERTAIN'));
    assertFilesUnchanged(before); assert.equal(f.events.filter(x => x === 'broadcast').length, 1);
  }));
}
for (const fault of ['deny','throw','not-true','mutate'] as const) test(`host authorization ${fault} never reaches signer/transport and cannot reopen the ID`, async () => isolated(async () => {
  const store = createLocalWorkflowExecutionStore(); const f = workflowFixture(store);
  f.submission.authorize = async (review) => {
    f.events.push('authorize'); assert.equal((await store.inspect(f.run.requestId))?.state, 'submitting');
    if (fault === 'throw') throw new Error('SYNTHETIC_SECRET_DO_NOT_LEAK');
    if (fault === 'mutate') review.transaction.to = `0x${'44'.repeat(20)}`;
    return fault === 'not-true' ? undefined as unknown as boolean : false;
  };
  const service = createEvmPaymentWorkflow({ executionStore: store, submission: f.submission }); await service.start(f.start);
  await assert.rejects(service.run(f.run), (error: unknown) => {
    assert.equal((error as { code: string }).code, 'WORKFLOW_EXECUTION_UNCERTAIN');
    assert.ok(!JSON.stringify(error).includes('SYNTHETIC_SECRET_DO_NOT_LEAK')); return true;
  });
  assert.deepEqual(f.events, ['authorize']); const before = snapshotFiles();
  await assert.rejects(service.run(f.run), code('WORKFLOW_EXECUTION_UNCERTAIN')); assertFilesUnchanged(before);
  assert.equal((await store.inspect(f.run.requestId))?.txHash, undefined);
}));
for (const missing of ['authorize','signer','transport']) test(`host configuration requires ${missing}, not an agent approval flag`, async () => isolated(async () => {
  const store = createLocalWorkflowExecutionStore(); const f = workflowFixture(store); const before = snapshotFiles();
  assert.throws(() => createEvmPaymentWorkflow({ executionStore: store,
    submission: { ...f.submission, [missing]: undefined } as unknown as EvmPaymentSubmissionDependencies }), code('EVM_PAYMENT_SUBMISSION_DEPENDENCIES_REQUIRED'));
  assertFilesUnchanged(before); assert.deepEqual(f.events, []);
}));
test('stock runtime refuses broadcast before touching store; missing/custom store never falls back to default', async () => isolated(async () => {
  const store = createLocalWorkflowExecutionStore(); const f = workflowFixture(store); const before = snapshotFiles();
  await assert.rejects(createEvmPaymentWorkflow({}).run(f.run), code('EVM_PAYMENT_SUBMISSION_DEPENDENCIES_REQUIRED'));
  await assert.rejects(createEvmPaymentWorkflow({}).start(f.start), code('WORKFLOW_EXECUTION_STORE_REQUIRED'));
  const { signedHashSubmissionVersion, ...legacy } = store;
  await assert.rejects(createEvmPaymentWorkflow({ executionStore: legacy }).start(f.start), code('WORKFLOW_EXECUTION_ADAPTER_INCOMPATIBLE'));
  assertFilesUnchanged(before);
}));
for (const patch of [ { chainId:312 }, { chainId:324 }, { rpcUrl:'https://synthetic.invalid' }, { approved:true },
  { privateKey:'SYNTHETIC_NOT_A_KEY' }, { requestId:'../outside' }, { nonce:-1 }, { gasLimit:'00' },
  { maxPriorityFeePerGas:'2000000000' }, { walletName:'' }, { goal:{ intent:'call-write',to:`0x${'22'.repeat(20)}`,data:'0x' } }
]) test(`invalid public reservation rejects without storage side effects: ${Object.keys(patch).join(',')}`, async () => isolated(async () => {
  const store = createLocalWorkflowExecutionStore(); const f = workflowFixture(store); const before = snapshotFiles();
  await assert.rejects(createEvmPaymentWorkflow({ executionStore: store }).start({ ...f.start, ...patch } as never));
  assertFilesUnchanged(before);
}));
for (const extra of ['txHash','from','chainId','goal','approved','authorize','rpcUrl','signer']) test(`public run refuses caller ${extra} override`, async () => isolated(async () => {
  const store = createLocalWorkflowExecutionStore(); const f = workflowFixture(store); await createEvmPaymentWorkflow({ executionStore: store }).start(f.start);
  const before = snapshotFiles(); await assert.rejects(createEvmPaymentWorkflow({ executionStore: store, submission:f.submission })
    .run({ ...f.run,[extra]:true }),code('EVM_PAYMENT_WORKFLOW_INPUT_INVALID'));
  assertFilesUnchanged(before); assert.deepEqual(f.events,[]);
}));
for (const kind of ['absent','v2','unknown','locked'] as const) test(`public submission refuses ${kind} original identity before authorization`, async () => isolated(async () => {
  const store = createLocalWorkflowExecutionStore(); const f = workflowFixture(store); const service = createEvmPaymentWorkflow({executionStore:store,submission:f.submission});
  if (kind === 'v2') await store.createRequest({ requestId:f.start.requestId,walletName:f.start.walletName,walletAddress:f.start.from,chainId:f.start.chainId,goal:f.start.goal });
  if (kind === 'unknown') {
    await service.start(f.start); f.submission.authorize = async () => false;
    await assert.rejects(createEvmPaymentWorkflow({executionStore:store,submission:f.submission}).run(f.run));
  }
  if (kind === 'locked') {
    await service.start(f.start);
    fs.writeFileSync(path.join(process.env.ZK_AGENT_STORAGE_DIR!, 'workflow-executions', `${f.run.requestId}.goal.lock`), 'synthetic-orphan', { mode: 0o600 });
  }
  const before=snapshotFiles(); await assert.rejects(service.run(f.run)); assert.deepEqual(f.events,[]); assertFilesUnchanged(before);
}));
test('constructor captures host methods; caller mutation during inspect cannot change the payment', async () => isolated(async () => {
  const store = createLocalWorkflowExecutionStore(); const f = workflowFixture(store);
  const service = createEvmPaymentWorkflow({ executionStore:store,submission:f.submission }); await service.start(f.start);
  f.submission.authorize = async () => assert.fail('Changed authorizer'); f.submission.signer.signTransaction = async () => assert.fail('Changed signer');
  f.submission.transport.broadcastTransaction = async () => assert.fail('Changed transport');
  const input={...f.run}; const pending=service.run(input); input.nonce=99;input.maxFeePerGas='2';
  const result=await pending; assert.equal('txHash' in result && result.txHash,f.signed.hash);
}));
test('two public submitters sharing one ID perform at most one authorization and acceptance', async () => isolated(async () => {
  const store=createLocalWorkflowExecutionStore();const f=workflowFixture(store);const service=createEvmPaymentWorkflow({executionStore:store,submission:f.submission});
  await service.start(f.start);const results=await Promise.allSettled([service.run(f.run),service.run(f.run)]);
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1);assert.equal(f.events.filter(x=>x==='authorize').length,1);
  assert.equal(f.events.filter(x=>x==='broadcast').length,1);
}));
for (const token of [false,true]) test(`public ${token ? 'ERC20':'native'} HTTP lost ack retains original hash for read-only recovery`,async()=>isolated(async()=>{
  const store=createLocalWorkflowExecutionStore();const f=workflowFixture(store,token);let broadcasts=0;let chainReads=0;
  f.submission.transport=createEvmPaymentTransport({rpcUrl:'https://synthetic.invalid',fetch:async(_url,init)=>{
    const body=JSON.parse(String(init?.body));assert.equal(f.events[0],'authorize');let result:unknown;
    switch(body.method){
      case 'eth_chainId':chainReads++;result='0x7a6b31';break;
      case 'eth_getCode':result='0x';break;
      case 'eth_getTransactionCount':result='0x0';break;
      case 'eth_getBalance':result='0xffffffffffffffff';break;
      case 'eth_sendRawTransaction':broadcasts++;assert.deepEqual(body.params,[f.signed.serialized]);assert.equal((await store.inspect(f.run.requestId))?.txHash,f.signed.hash);throw new Error('SYNTHETIC_LOST_ACK');
      default:assert.fail('Unexpected RPC');
    }
    return Response.json({jsonrpc:'2.0',id:body.id,result});
  }});
  const service=createEvmPaymentWorkflow({executionStore:store,submission:f.submission});await service.start(f.start);await assert.rejects(service.run(f.run),code('WORKFLOW_EXECUTION_UNCERTAIN'));
  assert.equal(broadcasts,1);assert.equal(chainReads,2);const before=snapshotFiles();
  const recovery=await planWorkflowRecovery({requestId:f.run.requestId},{executionStore:store});
  assert.equal(recovery.execution?.txHash,f.signed.hash);assert.equal(recovery.resubmissionAllowed,false);assert.equal(recovery.paymentVerified,false);
  await assert.rejects(service.run(f.run));assert.equal(broadcasts,1);assertFilesUnchanged(before);
}));
