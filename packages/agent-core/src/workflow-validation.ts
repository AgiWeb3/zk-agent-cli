import { AgentError } from './errors.js';

const intents = new Set(['send-native', 'send-token', 'call-write', 'swap', 'bridge', 'deposit', 'withdraw']);

function invalid(field: string): never {
  // Do not echo untrusted input: it can contain credentials or unrelated data.
  throw new AgentError('WORKFLOW_INPUT_INVALID', `Invalid workflow field: ${field}.`, { field });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Validate switches before wrappers can coerce strings such as "false" to true. */
export function assertWorkflowBooleanOptions(input: unknown): void {
  if (!isRecord(input)) invalid('input');
  for (const field of ['broadcast', 'autoSync', 'createCheckpoint', 'executeWhenReady', 'ensureWalletSession']) {
    if (input[field] !== undefined && typeof input[field] !== 'boolean') invalid(field);
  }
}

/** Shared execution-boundary checks, not a replacement for provider/policy validation. */
export function assertWorkflowExecutionInput(input: unknown): void {
  assertWorkflowBooleanOptions(input);
  if (!isRecord(input)) invalid('input');
  if (typeof input.intent !== 'string' || !intents.has(input.intent)) invalid('intent');
  if (!isRecord(input.goal)) invalid('goal');
  const goal = input.goal;
  if (goal.intent !== input.intent) {
    throw new AgentError('WORKFLOW_GOAL_INTENT_MISMATCH', 'Workflow goal.intent must match the requested workflow intent.');
  }
  // Other intents retain their existing provider checks. This batch hardens payments.
  if (goal.intent !== 'send-native' && goal.intent !== 'send-token') return;
  if (typeof goal.to !== 'string' || !/^0x[a-fA-F0-9]{40}$/.test(goal.to)) invalid('goal.to');
  let decimals = 18;
  if (goal.intent === 'send-token') {
    if (typeof goal.tokenAddress !== 'string' || !/^0x[a-fA-F0-9]{40}$/.test(goal.tokenAddress)) invalid('goal.tokenAddress');
    if (typeof goal.decimals !== 'number' || !Number.isInteger(goal.decimals) || goal.decimals < 0 || goal.decimals > 255) invalid('goal.decimals');
    decimals = goal.decimals;
  }
  if (typeof goal.amount !== 'string' || !/^\d+(\.\d+)?$/.test(goal.amount.trim())) invalid('goal.amount');
  // Match the existing wallet provider's decimal syntax/precision, including zero
  // and surrounding whitespace. Do not silently round or convert through Number.
  if ((goal.amount.trim().split('.')[1]?.length ?? 0) > decimals) invalid('goal.amount');
}
