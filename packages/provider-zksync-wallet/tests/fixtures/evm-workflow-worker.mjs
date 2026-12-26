import { prepareLocalUnsignedEvmWorkflow } from '../../src/evm-workflow-candidate.ts';
import { candidateInput, candidateRequest } from './evm-workflow-input.ts';

// Isolated child-process exercise of the real local adapter. No RPC, wallet or signer.
globalThis.fetch = async () => { throw new Error('RPC is forbidden in offline evaluation'); };
process.once('message', async () => {
  try {
    const result = await prepareLocalUnsignedEvmWorkflow(candidateRequest(), candidateInput());
    process.send({ ok: true, record: result.execution });
  } catch (error) {
    process.send({ ok: false, code: error.code });
  } finally {
    process.disconnect();
  }
});
process.send({ ready: true });
