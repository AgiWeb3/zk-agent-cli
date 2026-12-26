import { AgentError } from '@zk-agent/agent-core';
import { Command } from 'commander';

import { printResult, shouldJsonOutput } from '../lib/io.js';
import { importOsPaymentSigner, showOsPaymentSigner } from '../lib/os-payment-keystore.js';
import { createOperatorTerminal } from '../lib/operator-terminal.js';

export function createOsPaymentSignerCommand(): Command {
  const command = new Command('evm-signer')
    .exitOverride((error) => {
      if (error.exitCode === 0) throw error;
      throw new AgentError(error.code, 'Invalid OS signer command. Use import/show --name <name>; secret arguments and automatic approval are not accepted.');
    })
    .configureOutput({ writeErr: (text) => { if (!shouldJsonOutput()) process.stderr.write(text); } })
    .description('Dedicated OS TEST EOA password-encrypted Keystore; never imports from argv, env, JSON or legacy wallets');
  command.command('import')
    .description('Explicit local TTY-only private-key import; passphrase is never stored, no chain access')
    .requiredOption('--name <name>', 'New dedicated test signer name; existing files are never replaced')
    .action(async (options: { name: string }) => {
      const result = await importOsPaymentSigner(options.name, createOperatorTerminal());
      printResult([['signer', result.name], ['address', result.address], ['password stored', 'no']], { ok: true, ...result });
    });
  command.command('show')
    .description('Show only the public address and Keystore format; never unlocks or queries RPC')
    .requiredOption('--name <name>', 'Explicit OS test signer name')
    .action((options: { name: string }) => {
      const result = showOsPaymentSigner(options.name);
      printResult([['signer', result.name], ['address', result.address], ['password stored', 'no']], { ok: true, ...result });
    });
  return command;
}
