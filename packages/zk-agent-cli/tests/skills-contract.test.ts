import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Command } from 'commander';
import { keccak256 } from 'ethers';
import { createLocalWorkflowExecutionStore } from '@zk-agent/agent-core';
import { createWorkflowCommand } from '../src/commands/workflow.js';
import { createWalletCommand } from '../src/commands/wallet.js';
import { defineOsPaymentConfig, executeConfiguredOsPayment } from '../src/lib/os-payment-host.js';
import { withEvaluationStorage, withoutEvaluationNetwork } from '../../agent-tools/evals/workflow-fixture.mjs';

const skill = readFileSync(new URL('../../../skills/zk-os-payment/SKILL.md', import.meta.url), 'utf8');

// Parse only: replace EVERY leaf action before using real command/option wiring.
// This must never prompt, import credentials, load wallets or call a provider.
function parseCommand(line: string) {
  const tokens = line.match(/'[^']*'|\S+/g)!.map(token => token.startsWith("'") ? token.slice(1, -1) : token);
  assert.equal(tokens.shift(), 'zk-agent');
  const root = new Command().option('--json').exitOverride()
    .addCommand(createWorkflowCommand()).addCommand(createWalletCommand());
  let parsed: { command: string; options: Record<string, unknown> } | undefined;
  function stub(command: Command) {
    command.exitOverride();
    for (const child of command.commands) stub(child);
    if (!command.commands.length) command.action(() => {
      parsed = { command: command.name(), options: command.opts() };
    });
  }
  stub(root); root.parse(['node', 'test', ...tokens]);
  assert.ok(parsed, `Missing CLI action for ${line}`);
  return parsed;
}

test('OS skill example config and every executable example agree with real CLI parsing and offline preview', async () => {
  await withoutEvaluationNetwork(async (network: { attempts: number }) => withEvaluationStorage(async () => {
    const configBlock = skill.match(/```json\n([\s\S]*?)\n```/)![1]!;
    const config = defineOsPaymentConfig(JSON.parse(configBlock));
    assert.equal(new URL(config.rpcUrl).hostname, 'synthetic.invalid');
    const commands = [...skill.matchAll(/^zk-agent .+$/gm)].map(match => parseCommand(match[0]));
    assert.equal(commands.length, 6);
    assert.deepEqual(commands.map(command => command.command), ['import', 'show', 'evm-start', 'evm-run', 'recovery-plan', 'recovery-plan']);
    const start = commands.find(command => command.command === 'evm-start')!;
    const run = commands.find(command => command.command === 'evm-run')!;
    const store = createLocalWorkflowExecutionStore();
    const dependencies = { executionStore: store,
      createTransport: () => assert.fail('Documented preview must not construct an RPC transport'),
      unlockSigner: async () => assert.fail('Documented preview must never unlock a key') };
    const started = await executeConfiguredOsPayment('start', JSON.parse(String(start.options.input)), config, dependencies);
    const preview = await executeConfiguredOsPayment('run', JSON.parse(String(run.options.input)), config, dependencies);
    assert.equal(started.mode, 'preview'); assert.equal(preview.mode, 'preview');
    assert.equal(preview.paymentVerified, false); assert.equal(network.attempts, 0);
  }));
});

test('legacy signer guidance uses the implemented public show command, not invented or secret-bearing parameters', () => {
  for (const path of ['SKILL.md', 'zk-aa/SKILL.md', 'zk-relay/SKILL.md']) {
    const text = readFileSync(new URL(`../../../skills/${path}`, import.meta.url), 'utf8');
    const lines = [...text.matchAll(/^zk-agent wallet signer .+$/gm)];
    assert.ok(lines.length > 0);
    for (const line of lines) {
      const parsed = parseCommand(line[0]);
      assert.equal(parsed.command, 'show');
      assert.deepEqual(parsed.options, { name: 'main' });
    }
  }
});

test('OS skill and runbook ERC20 patches produce exact pinned offline transfer previews', async () => {
  await withoutEvaluationNetwork(async (network: { attempts: number }) => withEvaluationStorage(async () => {
    const runbook = readFileSync(new URL('../../../docs/40-os-payment-operator.md', import.meta.url), 'utf8');
    const jsonBlocks = (text: string) => [...text.matchAll(/```json\n([\s\S]*?)\n```/g)].map(match => JSON.parse(match[1]!));
    const [base, patch, goal] = jsonBlocks(skill), runbookBlocks = jsonBlocks(runbook);
    assert.deepEqual(runbookBlocks.slice(1), [patch, goal]);
    assert.equal(patch.asset.runtimeCodeHash, keccak256('0x60006000'));
    const config = defineOsPaymentConfig({ ...base, paymentPolicy: { ...base.paymentPolicy, ...patch,
      id: 'synthetic-erc20-policy', requestId: 'synthetic-erc20-example' } });
    const commands = [...skill.matchAll(/^zk-agent .+$/gm)].map(match => parseCommand(match[0]));
    const nativeStart = JSON.parse(String(commands.find(command => command.command === 'evm-start')!.options.input));
    const nativeRun = JSON.parse(String(commands.find(command => command.command === 'evm-run')!.options.input));
    const dependencies = { executionStore: createLocalWorkflowExecutionStore(),
      createTransport: () => assert.fail('ERC20 docs preview must stay offline'),
      unlockSigner: async () => assert.fail('ERC20 docs preview must never unlock') };
    await executeConfiguredOsPayment('start', { ...nativeStart, requestId: config.paymentPolicy.requestId, goal }, config, dependencies);
    const preview = await executeConfiguredOsPayment('run', { ...nativeRun, requestId: config.paymentPolicy.requestId }, config, dependencies);
    assert.equal(preview.mode, 'preview');
    if (preview.mode !== 'preview') assert.fail('Expected preview');
    assert.equal(preview.transaction.to.toLowerCase(), patch.asset.address);
    assert.equal(preview.request.goal.to, goal.to); assert.notEqual(preview.transaction.to.toLowerCase(), goal.to);
    assert.equal(preview.transaction.value, '0');
    assert.equal(BigInt(`0x${preview.transaction.data.slice(-64)}`), 1250000n);
    assert.equal(preview.assetIdentityVerified, false); assert.equal(preview.paymentVerified, false);
    assert.equal(network.attempts, 0);
  }));
});
