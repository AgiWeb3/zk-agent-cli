import {
  createZkAgentToolContext, createZkAgentMcpServer, serveZkAgentMcpServer,
  createEvmPaymentRecoveryReader, createEvmPaymentWorkflow,
  createLocalWorkflowExecutionStore, runZkAgentTool,
  type ZkAgentToolContext, type CreateZkAgentToolContextOptions,
  type EvmPaymentRecoveryReader, type EvmPaymentWorkflowStartInput,
  type EvmPaymentWorkflowRunInput, type EvmPaymentSubmissionDependencies,
  type WorkflowRecoveryPlan, type TransactionReceiptObservation,
  type McpToolProfile, type CreateZkAgentMcpServerOptions
} from 'zk-agent-cli';
import {
  createZkAgentMcpServer as createMcp, serveZkAgentMcpServer as serveMcp,
  buildMcpInputSchema, buildMcpToolDescription,
  type McpToolProfile as SubpathProfile,
  type CreateZkAgentMcpServerOptions as SubpathOptions
} from 'zk-agent-cli/mcp';

type IsAny<T> = 0 extends (1 & T) ? true : false;
type NotAny<T> = IsAny<T> extends true ? false : true;
type Assert<T extends true> = T;
export type StrongDeclarations = [Assert<NotAny<ZkAgentToolContext>>,
  Assert<NotAny<CreateZkAgentToolContextOptions>>, Assert<NotAny<EvmPaymentRecoveryReader>>,
  Assert<NotAny<WorkflowRecoveryPlan>>, Assert<NotAny<TransactionReceiptObservation>>,
  Assert<NotAny<ReturnType<typeof createMcp>>>, Assert<NotAny<EvmPaymentSubmissionDependencies>>,
  Assert<NotAny<Awaited<ReturnType<typeof runZkAgentTool>>['ok']>>];

const reader: EvmPaymentRecoveryReader = createEvmPaymentRecoveryReader({
  rpcUrl: 'https://synthetic.invalid/', fetch: globalThis.fetch
});
const options: CreateZkAgentToolContextOptions = { evmPaymentRecoveryReader: reader };
const context: ZkAgentToolContext = createZkAgentToolContext(options);
const profile: McpToolProfile & SubpathProfile = 'read-only';
const host: CreateZkAgentMcpServerOptions & SubpathOptions = { context, profile };
const server = createMcp(host);
const sameFactory: typeof createMcp = createZkAgentMcpServer;
const sameServe: typeof serveMcp = serveZkAgentMcpServer;
void [server, sameFactory, sameServe, buildMcpInputSchema, buildMcpToolDescription];
const store = createLocalWorkflowExecutionStore();
const workflow = createEvmPaymentWorkflow({ executionStore: store });
declare const start: EvmPaymentWorkflowStartInput;
declare const run: EvmPaymentWorkflowRunInput;
void workflow.start(start);
void workflow.run(run);
void reader.getTransactionReceipt({ chainId: 8022833, txHash: '0x' + 'ab'.repeat(32) });
// @ts-expect-error Profile is a closed host policy, not arbitrary authority.
createMcp({ profile: 'all' });
// @ts-expect-error Recovery reader is read-only, not a submission transport.
reader.sendRawTransaction('0x');
// @ts-expect-error No signer/secret injection into context recovery transport.
const invalidOptions: CreateZkAgentToolContextOptions = { evmPaymentRecoveryReader: { signer: 'secret' } };
// @ts-expect-error Run fees are typed, not any.
workflow.run({ requestId: 'typecheck-only', nonce: '0', gasLimit: '21000', maxFeePerGas: '1', maxPriorityFeePerGas: '0' });
// @ts-expect-error Host policy is not an MCP serve protocol option.
serveMcp({ legacy: 'trusted' });
// @ts-expect-error Receipt observation types must remain checked through the full graph.
const invalidReceipt: TransactionReceiptObservation = { chainId: '8022833', txHash: '0x' };
void [invalidOptions, invalidReceipt];
