import { emitKeypressEvents } from 'node:readline';

import { AgentError } from '@zk-agent/agent-core';

export interface OperatorTerminal {
  assertInteractive(): void;
  readSecret(prompt: string): Promise<string>;
  approve(review: string, token: string): Promise<boolean>;
}

function cancelled(): AgentError {
  return new AgentError('OS_PAYMENT_INPUT_CANCELLED', 'Operator input cancelled. No payment was approved.');
}

/** No /dev/tty fallback: an automated stdin must not silently acquire a terminal. */
export function createOperatorTerminal(
  input: NodeJS.ReadStream = process.stdin,
  output: NodeJS.WriteStream = process.stderr
): OperatorTerminal {
  function assertInteractive(): void {
    if (!input.isTTY || !output.isTTY || typeof input.setRawMode !== 'function') {
      throw new AgentError('OS_PAYMENT_TERMINAL_REQUIRED',
        'A local interactive stdin and stderr terminal is required. No argv, environment, JSON or piped secret/approval input is accepted.');
    }
  }
  function readSecret(prompt: string): Promise<string> {
    assertInteractive();
    return new Promise((resolve, reject) => {
      const wasRaw = Boolean(input.isRaw), wasFlowing = input.readableFlowing;
      let value = '', finished = false;
      function finish(error?: Error): void {
        if (finished) return;
        finished = true;
        input.removeListener('keypress', keypress);
        input.removeListener('end', abort);
        input.removeListener('close', abort);
        input.removeListener('error', abort);
        process.removeListener('SIGINT', abort);
        process.removeListener('SIGTERM', abort);
        try {
          input.setRawMode(wasRaw);
          if (!wasFlowing) input.pause();
          output.write('\n');
        } catch {
          error = new AgentError('OS_PAYMENT_TERMINAL_FAILED', 'Unable to restore the operator terminal. No further payment input is accepted.');
        }
        const result = value;
        value = '';
        if (error) reject(error); else resolve(result);
      }
      function abort(): void { finish(cancelled()); }
      function keypress(text: string | undefined, key: { name?: string; ctrl?: boolean; meta?: boolean }): void {
        if (key?.ctrl && ['c', 'd'].includes(key.name ?? '')) { abort(); return; }
        if (key?.name === 'escape') { abort(); return; }
        if (key?.name === 'return' || key?.name === 'enter') { finish(); return; }
        if (key?.name === 'backspace') { value = Array.from(value).slice(0, -1).join(''); return; }
        if (key?.ctrl || key?.meta || !text || /[\u0000-\u001f\u007f-\u009f]/u.test(text)) return;
        if (value.length + text.length > 1024) { finish(cancelled()); return; }
        value += text;
      }
      try {
        emitKeypressEvents(input);
        input.on('keypress', keypress);
        input.once('end', abort);
        input.once('close', abort);
        input.once('error', abort);
        process.once('SIGINT', abort);
        process.once('SIGTERM', abort);
        input.setRawMode(true);
        output.write(prompt);
        if (input.readableEnded || input.destroyed) abort(); else input.resume();
      } catch {
        finish(new AgentError('OS_PAYMENT_TERMINAL_FAILED', 'Unable to read the operator terminal safely.'));
      }
    });
  }
  return {
    assertInteractive,
    readSecret,
    async approve(review, token) {
      assertInteractive();
      output.write(`${review}\n`);
      return await readSecret(`Type ${token} to approve this exact payment (hidden input; anything else cancels): `) === token;
    }
  };
}
