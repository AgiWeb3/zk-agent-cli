import assert from 'node:assert/strict';
import { PassThrough, Writable } from 'node:stream';
import test from 'node:test';

import { createOperatorTerminal } from '../src/lib/operator-terminal.js';

function fixture(tty = true) {
  const input = new PassThrough() as unknown as NodeJS.ReadStream;
  let output = '';
  const sink = new Writable({ write(chunk, _encoding, done) { output += chunk.toString(); done(); } }) as unknown as NodeJS.WriteStream;
  input.isTTY = tty; sink.isTTY = tty;
  const modes: boolean[] = [];
  input.setRawMode = (mode) => { modes.push(mode); Object.assign(input, { isRaw: mode }); return input; };
  return { input, sink, modes, terminal: createOperatorTerminal(input, sink), output: () => output };
}
test('terminal refuses non-TTY secrets and approvals without reading input', async () => {
  const f = fixture(false);
  assert.throws(() => f.terminal.assertInteractive(), { code: 'OS_PAYMENT_TERMINAL_REQUIRED' });
  assert.throws(() => f.terminal.readSecret('prompt'), { code: 'OS_PAYMENT_TERMINAL_REQUIRED' });
  await assert.rejects(f.terminal.approve('review', 'token'), { code: 'OS_PAYMENT_TERMINAL_REQUIRED' });
  assert.equal(f.input.listenerCount('keypress'), 0); assert.equal(f.output(), '');
});
test('terminal never echoes pasted secrets; handles backspace and restores raw mode/listeners', async () => {
  const f = fixture();
  const value = f.terminal.readSecret('hidden: ');
  f.input.emit('keypress', 'synthetic-only-X', {});
  f.input.emit('keypress', undefined, { name: 'backspace' });
  f.input.emit('keypress', '密', {});
  f.input.emit('keypress', '\r', { name: 'return' });
  assert.equal(await value, 'synthetic-only-密');
  assert.equal(f.output(), 'hidden: \n'); assert.deepEqual(f.modes, [true, false]);
  assert.equal(f.input.listenerCount('keypress'), 0);
});
for (const name of ['c', 'd', 'escape']) test(`terminal ${name} cancels and cleans up without returning partial input`, async () => {
  const f = fixture(), value = f.terminal.readSecret('hidden: ');
  f.input.emit('keypress', 'partial-secret', {});
  f.input.emit('keypress', undefined, { name, ctrl: name !== 'escape' });
  await assert.rejects(value, { code: 'OS_PAYMENT_INPUT_CANCELLED' });
  assert.equal(f.output(), 'hidden: \n'); assert.deepEqual(f.modes, [true, false]);
  assert.equal(f.input.listenerCount('keypress'), 0);
});
test('terminal accepts only the exact approval token and keeps JSON stdout separate', async () => {
  for (const answer of ['approve deadbeef', 'yes', 'approve badc0ffe']) {
    const f = fixture(), result = f.terminal.approve('public review', 'approve deadbeef');
    f.input.emit('keypress', answer, {}); f.input.emit('keypress', '\r', { name: 'return' });
    assert.equal(await result, answer === 'approve deadbeef');
    assert.match(f.output(), /^public review\n/); assert.doesNotMatch(f.output(), /\nyes/);
  }
});
test('terminal aborts on EOF and bounds oversized secret input', async () => {
  for (const event of ['end', 'oversized']) {
    const f = fixture(), value = f.terminal.readSecret('hidden: ');
    if (event === 'end') f.input.emit('end'); else f.input.emit('keypress', 'x'.repeat(1025), {});
    await assert.rejects(value, { code: 'OS_PAYMENT_INPUT_CANCELLED' });
    assert.deepEqual(f.modes, [true, false]);
  }
});

test('terminal close and setup failure settle without leaking input or retaining signal handlers', async () => {
  const listeners = process.listenerCount('SIGINT');
  const f = fixture(), value = f.terminal.readSecret('hidden: ');
  f.input.emit('close'); await assert.rejects(value, { code: 'OS_PAYMENT_INPUT_CANCELLED' });
  assert.equal(process.listenerCount('SIGINT'), listeners);
  const broken = fixture(); broken.input.setRawMode = () => { throw new Error('SYNTHETIC_RAW_ERROR'); };
  await assert.rejects(broken.terminal.readSecret('hidden: '), { code: 'OS_PAYMENT_TERMINAL_FAILED' });
  assert.equal(process.listenerCount('SIGINT'), listeners); assert.equal(broken.input.listenerCount('keypress'), 0);
});
