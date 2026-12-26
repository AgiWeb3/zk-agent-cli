// Test-only subprocess harness: synthetic secrets enter through the terminal
// event stream. No production env switch or automatic approval path is added.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Socket } from 'node:net';
import { syncBuiltinESMExports } from 'node:module';
import { Interface, Transaction } from 'ethers';

const fixture = JSON.parse(fs.readFileSync(process.env.TEST_OS_FIXTURE, 'utf8'));
const tracePath = process.env.TEST_OS_TRACE;
const trace = fs.existsSync(tracePath) ? JSON.parse(fs.readFileSync(tracePath, 'utf8')) : { events: [] };
const writeFile = fs.writeFileSync;
function record(event) { trace.events.push(event); writeFile(tracePath, JSON.stringify(trace), { mode: 0o600 }); }
function observe(file) {
  const name = file instanceof URL ? file.pathname : String(file);
  if (['.env', '.env.local'].includes(path.basename(name))) {
    record({ kind: 'dotenv-read' }); throw new Error('OFFLINE_DOTENV_MUST_NOT_BE_READ');
  }
  if (name.includes('/os-signers/') && name.endsWith('.json')) record({ kind: 'signer-file-read' });
}
const read = fs.readFileSync, open = fs.openSync, readAsync = fs.promises.readFile;
fs.readFileSync = function(file, ...args) { observe(file); return Reflect.apply(read, this, [file, ...args]); };
fs.openSync = function(file, ...args) { if (typeof args[0] === 'number' && args[0] === (fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK)) observe(file); return Reflect.apply(open, this, [file, ...args]); };
fs.promises.readFile = async function(file, ...args) { observe(file); return Reflect.apply(readAsync, this, [file, ...args]); };
syncBuiltinESMExports();
Socket.prototype.connect = function() { record({ kind: 'real-network' }); throw new Error('OFFLINE_NETWORK_FORBIDDEN'); };

if (process.env.TEST_OS_TTY === '1') {
  Object.defineProperty(process.stdin, 'isTTY', { value: true });
  Object.defineProperty(process.stderr, 'isTTY', { value: true });
  process.stdin.setRawMode = (mode) => { process.stdin.isRaw = mode; return process.stdin; };
  const stderrWrite = process.stderr.write;
  process.stderr.write = function(chunk, ...args) {
    const text = String(chunk);
    let answer;
    if (text.startsWith('Dedicated TEST EOA')) answer = fixture.privateKey;
    if (text.startsWith('New independent') || text.startsWith('Confirm Keystore')) answer = fixture.passphrase;
    if (text.startsWith('Unlock this OS signer')) { record({ kind: 'unlock-prompt' }); answer = fixture.wrongPassword ? 'WRONG-SYNTHETIC-only' : fixture.passphrase; }
    if (text.startsWith('Type approve ')) {
      record({ kind: 'approval-prompt' }); answer = fixture.decline ? 'no' : text.match(/^Type (approve [a-f0-9]+)/)[1];
    }
    const result = Reflect.apply(stderrWrite, this, [chunk, ...args]);
    if (answer !== undefined) queueMicrotask(() => {
      for (const char of answer) process.stdin.emit('keypress', char, {});
      process.stdin.emit('keypress', '\r', { name: 'return' });
    });
    return result;
  };
}

const erc20 = new Interface(['function transfer(address,uint256) returns (bool)', 'event Transfer(address indexed from,address indexed to,uint256 value)']);
let receiptReads = 0;
globalThis.fetch = async (url, options) => {
  assert.equal(String(url), fixture.rpcUrl);
  const { id, method, params } = JSON.parse(options.body);
  record({ kind: 'rpc', method, ...(['eth_getTransactionReceipt', 'eth_getTransactionByHash'].includes(method) ? { queryHash: params[0] } : {}) });
  const fault = fixture.recoveryFault;
  if (fault === 'rpc') throw new Error(`SYNTHETIC_RPC_FAILURE:${fixture.privateKey}:${fixture.passphrase}`);
  let result;
  if (method === 'eth_chainId') result = `0x${(fault === 'chain' ? 312 : 8022833).toString(16)}`;
  else if (method === 'eth_getCode') result = fixture.token && params[0].toLowerCase() === fixture.token.address.toLowerCase() ? fixture.token.code : '0x';
  else if (method === 'eth_getTransactionCount') result = '0x0';
  else if (method === 'eth_getBalance') result = '0x3635c9adc5dea00000';
  else if (method === 'eth_sendRawTransaction') {
    const tx = Transaction.from(params[0]);
    assert.equal(tx.from, fixture.sender);
    assert.equal(tx.to.toLowerCase(), (fixture.token?.address ?? fixture.recipient).toLowerCase());
    assert.equal(tx.chainId, 8022833n); assert.equal(tx.value, fixture.token ? 0n : 1_000_000_000_000n);
    assert.equal(tx.data, fixture.token ? erc20.encodeFunctionData('transfer', [fixture.recipient, fixture.token.amountBaseUnits]) : '0x');
    trace.submitted = { hash: tx.hash, chainId: `0x${(8022833).toString(16)}`, from: tx.from, to: tx.to, value: `0x${tx.value.toString(16)}`,
      input: tx.data, type: '0x2', blockNumber: '0x123', blockHash: `0x${'bb'.repeat(32)}` };
    record({ kind: 'validated-synthetic-signature', hash: tx.hash });
    // Test-only abrupt death after the synthetic node accepts the exact signed
    // transaction; no catch/finally in the CLI can finalize the durable journal.
    if (fixture.killAfterBroadcast) process.kill(process.pid, 'SIGKILL');
    if (fixture.lostAck) throw new Error(`SYNTHETIC_LOST_ACK:${fixture.privateKey}:${fixture.passphrase}`);
    result = tx.hash;
  } else if (method === 'eth_getTransactionReceipt') {
    receiptReads++;
    let logs = [];
    if (fixture.token && trace.submitted && !['no-log', 'reverted'].includes(fault)) {
      const event = erc20.encodeEventLog(erc20.getEvent('Transfer'), [fixture.sender,
        fault === 'wrong-recipient' ? `0x${'44'.repeat(20)}` : fixture.recipient,
        BigInt(fixture.token.amountBaseUnits) + (fault === 'wrong-amount' ? 1n : 0n)]);
      logs = [{ address: fault === 'wrong-contract' ? `0x${'44'.repeat(20)}` : fixture.token.address,
        ...event, transactionHash: trace.submitted.hash, blockNumber: trace.submitted.blockNumber,
        blockHash: trace.submitted.blockHash, logIndex: '0x0', removed: false }];
      if (fault === 'ambiguous-logs') logs.push({ ...logs[0], logIndex: '0x1' });
    }
    result = trace.submitted && fault !== 'missing' ? { transactionHash: trace.submitted.hash,
      status: fault === 'reverted' || (fault === 'bookend' && receiptReads > 1) ? '0x0' : '0x1',
      blockHash: trace.submitted.blockHash, blockNumber: trace.submitted.blockNumber, logs } : null;
  } else if (method === 'eth_getTransactionByHash') result = fault === 'missing' ? null :
    trace.submitted && { ...trace.submitted, ...(fault === 'envelope' ? { input: '0x' } : {}) };
  else if (method === 'eth_getBlockByNumber') result = {
    hash: fault === 'reorg' ? `0x${'cc'.repeat(32)}` : trace.submitted.blockHash,
    number: trace.submitted.blockNumber, transactions: [trace.submitted.hash] };
  else assert.fail(`Forbidden RPC: ${method}`);
  return { ok: true, async json() { return { jsonrpc: '2.0', id, result }; } };
};
record({ kind: 'harness-ready' });
