import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

import { ContractFactory, JsonRpcProvider, ZeroAddress, parseUnits } from 'ethers';
import solc from 'solc';

// Deliberately do not import config.ts, compiler.ts or any deployment entrypoint:
// they initialize the legacy dotenv configuration. This suite is localhost-only.
const source = await readFile(new URL('../contracts/StandardTestToken.sol', import.meta.url), 'utf8');
const expectedSourceSha256 = '4401fb16568be4fc2f0bcfc8a01a530b5e746ef6db9c617584f40e061ae66b74';
const amount = value => parseUnits(value, 6);

async function unusedLoopbackPort() {
  const server = net.createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}

async function localChain(t) {
  const port = await unusedLoopbackPort();
  const url = `http://127.0.0.1:${port}`;
  const directory = await mkdtemp(join(tmpdir(), 'zk-standard-token-local-'));
  const child = spawn('anvil', ['--host', '127.0.0.1', '--port', String(port), '--chain-id', '31337'], {
    // Never print Anvil's development private keys, even on startup failure.
    stdio: 'ignore',
    // An empty cwd/HOME and minimal env prevent legacy dotenv/Foundry config
    // discovery and inherited fork/RPC settings. All funds are local fixtures.
    cwd: directory,
    env: { PATH: process.env.PATH, HOME: directory, TMPDIR: directory }
  });
  let startupError;
  child.once('error', error => { startupError = error; });
  t.after(async () => {
    try {
      if (child.exitCode === null && child.pid) {
        const exited = once(child, 'exit');
        const killTimer = setTimeout(() => child.kill('SIGKILL'), 5000);
        child.kill('SIGTERM');
        try { await exited; } finally { clearTimeout(killTimer); }
      }
    } finally { await rm(directory, { recursive: true, force: true }); }
  });
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (startupError) throw new Error('Local tests require the existing anvil executable on PATH. No installation or live fallback is performed.');
    if (child.exitCode !== null) throw new Error('The isolated local Anvil process exited before readiness.');
    try {
      const response = await fetch(url, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(1000),
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_chainId', params: [] }) });
      const body = await response.json();
      if (body.id === 1 && body.result === '0x7a69') {
        const provider = new JsonRpcProvider(url);
        provider.pollingInterval = 25;
        t.after(() => provider.destroy());
        return provider;
      }
    } catch { /* Retry only local process startup, never a public endpoint. */ }
    await delay(50);
  }
  throw new Error('Local Anvil did not become ready; no live fallback is available.');
}

function compile() {
  assert.equal(createHash('sha256').update(source).digest('hex'), expectedSourceSha256);
  assert.match(solc.version(), /^0\.8\.24\+/);
  const output = JSON.parse(solc.compile(JSON.stringify({ language: 'Solidity',
    sources: { 'StandardTestToken.sol': { content: source } }, settings: {
      optimizer: { enabled: true, runs: 200 }, viaIR: false, evmVersion: 'london',
      outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } }
    }
  })));
  assert.deepEqual(output.errors ?? [], []);
  return output.contracts['StandardTestToken.sol'].StandardTestToken;
}

async function minedRevert(submit) {
  const transaction = await submit();
  let receipt;
  await assert.rejects(async () => { receipt = await transaction.wait(); }, error => {
    receipt = error.receipt;
    return error.code === 'CALL_EXCEPTION' && receipt?.status === 0;
  });
  assert.equal(receipt.status, 0);
  assert.equal(receipt.logs.length, 0);
}

test('minimal token executes on isolated local Anvil, never OS or a real wallet', { timeout: 90000 }, async t => {
  const artifact = compile();
  const provider = await localChain(t);
  const owner = await provider.getSigner(0);
  const recipient = await provider.getSigner(1);
  const spender = await provider.getSigner(2);
  const ownerAddress = await owner.getAddress();
  const recipientAddress = await recipient.getAddress();
  const spenderAddress = await spender.getAddress();
  const supply = amount('1000000');
  const factory = new ContractFactory(artifact.abi, `0x${artifact.evm.bytecode.object}`, owner);
  const token = await factory.deploy('ZK Agent Test Token', 'ZKTEST', 6, supply, ownerAddress);
  const creation = await token.deploymentTransaction().wait();
  const address = await token.getAddress();

  await t.test('deployment fixes metadata, six decimals, supply and mint recipient', async () => {
    assert.equal((await provider.getNetwork()).chainId, 31337n);
    assert.equal(creation.status, 1);
    assert.notEqual(await provider.getCode(address), '0x');
    assert.equal(await token.name(), 'ZK Agent Test Token');
    assert.equal(await token.symbol(), 'ZKTEST');
    assert.equal(await token.decimals(), 6n);
    assert.equal(await token.totalSupply(), supply);
    assert.equal(await token.balanceOf(ownerAddress), supply);
    assert.equal(await token.balanceOf(recipientAddress), 0n);
    assert.equal(creation.logs.length, 1);
    const event = token.interface.parseLog(creation.logs[0]);
    assert.equal(event.name, 'Transfer');
    assert.deepEqual(Array.from(event.args), [ZeroAddress, ownerAddress, supply]);
    assert.equal(artifact.abi.some(entry => entry.type === 'function' && /mint/i.test(entry.name)), false);
  });
  await t.test('1.25-token transfer uses exactly 1250000 base units and one Transfer event', async () => {
    const receipt = await (await token.transfer(recipientAddress, amount('1.25'))).wait();
    assert.equal(receipt.status, 1);
    assert.equal(receipt.logs.length, 1);
    const event = token.interface.parseLog(receipt.logs[0]);
    assert.equal(event.name, 'Transfer');
    assert.deepEqual(Array.from(event.args), [ownerAddress, recipientAddress, 1250000n]);
    assert.equal(await token.balanceOf(recipientAddress), 1250000n);
    assert.equal(await token.balanceOf(ownerAddress), supply - 1250000n);
  });
  await t.test('approve/transferFrom spends only the authorized allowance', async () => {
    const approval = await (await token.approve(spenderAddress, amount('2'))).wait();
    const event = token.interface.parseLog(approval.logs[0]);
    assert.equal(event.name, 'Approval');
    assert.deepEqual(Array.from(event.args), [ownerAddress, spenderAddress, amount('2')]);
    await (await token.connect(spender).transferFrom(ownerAddress, recipientAddress, amount('0.5'))).wait();
    assert.equal(await token.allowance(ownerAddress, spenderAddress), amount('1.5'));
    assert.equal(await token.balanceOf(recipientAddress), amount('1.75'));
  });
  await t.test('insufficient balance actually reverts on EVM without a success log or balance change', async () => {
    const before = await token.balanceOf(recipientAddress);
    await minedRevert(() => token.connect(recipient).transfer(ownerAddress, before + 1n, { gasLimit: 200000 }));
    assert.equal(await token.balanceOf(recipientAddress), before);
    assert.equal(await token.totalSupply(), supply);
  });
  await t.test('insufficient allowance reverts without consuming allowance or moving funds', async () => {
    const before = await token.balanceOf(ownerAddress);
    await minedRevert(() => token.connect(spender).transferFrom(ownerAddress, recipientAddress, amount('2'), { gasLimit: 200000 }));
    assert.equal(await token.allowance(ownerAddress, spenderAddress), amount('1.5'));
    assert.equal(await token.balanceOf(ownerAddress), before);
    assert.equal(await token.balanceOf(recipientAddress), amount('1.75'));
  });
  await t.test('zero-address transfer actually reverts and leaves total supply unchanged', async () => {
    await minedRevert(() => token.transfer(ZeroAddress, 1n, { gasLimit: 200000 }));
    assert.equal(await token.totalSupply(), supply);
    assert.equal(await token.balanceOf(ZeroAddress), 0n);
  });
  await t.test('zero-address approval actually reverts with no allowance', async () => {
    await minedRevert(() => token.approve(ZeroAddress, 1n, { gasLimit: 200000 }));
    assert.equal(await token.allowance(ownerAddress, ZeroAddress), 0n);
  });
  await t.test('zero-value transfer emits a zero event without moving balances', async () => {
    const before = await token.balanceOf(recipientAddress);
    const receipt = await (await token.transfer(recipientAddress, 0n)).wait();
    const event = token.interface.parseLog(receipt.logs[0]);
    assert.equal(event.name, 'Transfer');
    assert.deepEqual(Array.from(event.args), [ownerAddress, recipientAddress, 0n]);
    assert.equal(await token.balanceOf(recipientAddress), before);
  });
  await t.test('self-transfer preserves balance and fixed total supply', async () => {
    const before = await token.balanceOf(ownerAddress);
    await (await token.transfer(ownerAddress, amount('1'))).wait();
    assert.equal(await token.balanceOf(ownerAddress), before);
    assert.equal(await token.totalSupply(), supply);
  });
  await t.test('constructor rejects zero initial recipient before broadcast', async () => {
    await assert.rejects(() => factory.deploy('ZK Agent Test Token', 'ZKTEST', 6, supply, ZeroAddress),
      error => error.code === 'CALL_EXCEPTION');
  });
});
