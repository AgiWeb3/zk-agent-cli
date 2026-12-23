import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distEntry = path.join(packageRoot, 'dist', 'index.js');

test('packaged MCP legacy stdio supports discovery, safe calls, input rejection, and EOF shutdown', {
  timeout: 30_000
}, async (t) => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'zk-agent-mcp-stdio-'));
  const child = spawn(process.execPath, [distEntry, 'mcp', '--legacy', 'serve'], {
    cwd: homeDir,
    env: {
      PATH: process.env.PATH,
      HOME: homeDir,
      USERPROFILE: homeDir,
      ZK_AGENT_STORAGE_DIR: path.join(homeDir, '.zk-agent'),
      ZK_AGENT_ENFORCE_TEST_STORAGE: '1'
    },
    stdio: ['pipe', 'pipe', 'pipe']
  });
  const lines = createInterface({ input: child.stdout });
  const pending = new Map();
  let nextId = 0;
  let transportError;

  function failPending(error) {
    transportError = error;
    for (const request of pending.values()) request.reject(error);
    pending.clear();
  }

  // Drain diagnostics, but never mix stderr into the JSON-RPC stream.
  child.stderr.resume();
  child.on('error', failPending);
  child.stdin.on('error', failPending);
  const closed = new Promise((resolve) => {
    child.once('close', (code, signal) => {
      failPending(new Error(`MCP process closed: code=${code}, signal=${signal}`));
      resolve({ code, signal });
    });
  });
  lines.on('line', (line) => {
    try {
      const message = JSON.parse(line);
      assert.equal(message.jsonrpc, '2.0');
      const request = pending.get(message.id);
      if (request) {
        pending.delete(message.id);
        request.resolve(message);
      }
    } catch (error) {
      failPending(error);
    }
  });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await closed;
    lines.close();
    await rm(homeDir, { recursive: true, force: true });
  });

  async function request(method, params) {
    if (transportError) throw transportError;
    const id = ++nextId;
    let timer;
    try {
      return await new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new Error(`MCP request timed out: ${method}`)), 10_000);
        pending.set(id, { resolve, reject });
        child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
      });
    } finally {
      clearTimeout(timer);
      pending.delete(id);
    }
  }

  const initialized = await request('initialize', {
    protocolVersion: '2025-11-25',
    capabilities: {},
    clientInfo: { name: 'zk-agent-stdio-test', version: '1.0.0' }
  });
  assert.equal(initialized.error, undefined);
  assert.equal(initialized.result.protocolVersion, '2025-11-25');
  assert.equal(initialized.result.serverInfo.name, 'zk-agent-cli');
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);

  const listed = await request('tools/list', {});
  assert.equal(listed.error, undefined);
  const names = listed.result.tools.map((tool) => tool.name);
  assert.ok(names.includes('workflowPayTool'));
  assert.ok(names.includes('topLevelNextTool'));
  assert.ok(names.includes('zkAgentRecommendedSequence'));
  assert.equal(new Set(names).size, names.length);
  t.diagnostic(`tools/list: ${names.length} tools, ${Buffer.byteLength(JSON.stringify(listed.result))} JSON bytes`);

  const called = await request('tools/call', { name: 'zkAgentRecommendedSequence', arguments: {} });
  assert.equal(called.error, undefined);
  assert.notEqual(called.result.isError, true);
  assert.equal(called.result.structuredContent.ok, true);
  assert.ok(called.result.structuredContent.recommendedSequence.length > 0);
  assert.deepEqual(JSON.parse(called.result.content[0].text), called.result.structuredContent);

  assert.ok(names.includes('workflowRecoveryPlanTool'));
  const recovery = await request('tools/call', {
    name: 'workflowRecoveryPlanTool', arguments: { requestId: 'stdio-no-evidence' }
  });
  assert.equal(recovery.error, undefined);
  assert.notEqual(recovery.result.isError, true);
  assert.equal(recovery.result.structuredContent.result.data.status, 'no-evidence');
  assert.equal(recovery.result.structuredContent.result.data.resubmissionAllowed, false);
  assert.equal(recovery.result.structuredContent.result.data.paymentVerified, false);
  assert.ok(recovery.result.structuredContent.result.data.nextActions.every((action) => action.kind === 'manual'));
  const invalidRecovery = await request('tools/call', {
    name: 'workflowRecoveryPlanTool', arguments: { requestId: 'stdio-no-evidence', unlock: true }
  });
  assert.ok(invalidRecovery.error?.code === -32602 || invalidRecovery.result?.isError === true);

  // Missing write inputs must be rejected before reaching any wallet/provider.
  const invalid = await request('tools/call', { name: 'sendNativeTool', arguments: {} });
  assert.ok(invalid.error?.code === -32602 || invalid.result?.isError === true);
  assert.match(
    invalid.error?.message ?? invalid.result.content.map((item) => item.text ?? '').join('\n'),
    /validat|invalid.*arguments/i
  );
  const afterInvalid = await request('tools/call', { name: 'zkAgentRecommendedSequence', arguments: {} });
  assert.equal(afterInvalid.result.structuredContent.ok, true);
  assert.deepEqual(await readdir(homeDir), []);

  child.stdin.end();
  const shutdownTimer = setTimeout(() => child.kill('SIGKILL'), 3_000);
  try {
    const exit = await closed;
    assert.deepEqual(exit, { code: 0, signal: null });
  } finally {
    clearTimeout(shutdownTimer);
  }
});
