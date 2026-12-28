// Cooperative Node regression guard, NOT an OS sandbox. Never log environment,
// full argv, URLs, request bodies or arbitrary error messages.
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import tls from 'node:tls';
import { fileURLToPath } from 'node:url';
import { syncBuiltinESMExports } from 'node:module';

const config = JSON.parse(fs.readFileSync(process.env.ZK_AGENT_ISOLATION_CONFIG ||
  fileURLToPath(new URL('./guard-config.json', import.meta.url)), 'utf8'));
const append = fs.appendFileSync.bind(fs);
const realpath = fs.realpathSync.bind(fs);
const inside = (root, value) => value === root || value.startsWith(root + path.sep);
const testFile = process.argv.find(value => /\.(?:test|integration)\.[cm]?[jt]s$/.test(value));
function workspacePath(value) {
  if (!value) return undefined;
  const resolved = path.resolve(value);
  return inside(config.workspace, resolved) ? path.relative(config.workspace, resolved) : undefined;
}
const identity = { pid: process.pid, ppid: process.ppid, phase: process.env.ZK_AGENT_ISOLATION_PHASE || config.phase,
  testFile: workspacePath(testFile), entry: workspacePath(process.argv[1]) || '<external-or-eval-node-entry>' };
if (config.processes) append(config.processes, JSON.stringify(identity) + '\n');
function relativeFrame(value) {
  const index = value.indexOf(config.workspace);
  return index < 0 ? undefined : '<workspace>' + value.slice(index + config.workspace.length);
}
function refuse(kind, details = {}) {
  const frames = new Error().stack.split('\n').slice(1).map(relativeFrame).filter(Boolean).slice(0, 8);
  const event = {
    kind, ...identity,
    frames, ...details
  };
  append(config.events, JSON.stringify(event) + '\n');
  throw new Error(`ISOLATED_REGRESSION_DENIED_${kind}`);
}
function check(value) {
  if (value instanceof URL) value = fileURLToPath(value);
  if (typeof value !== 'string' && !Buffer.isBuffer(value)) return;
  const resolved = path.resolve(String(value));
  let canonical = resolved;
  try { canonical = realpath(resolved); } catch { /* Missing files retain lexical check. */ }
  for (const candidate of [resolved, canonical]) {
    if (config.forbiddenRoots.some(root => inside(root, candidate)) ||
        (!inside(config.disposableRoot, candidate) &&
          (/^\.env(?:\.|$)/.test(path.basename(candidate)) ||
           ['.npmrc', '.netrc'].includes(path.basename(candidate))))) {
      refuse('REAL_CREDENTIAL_ACCESS');
    }
  }
}
for (const name of ['readFileSync', 'readFile', 'openSync', 'open', 'createReadStream']) {
  const original = fs[name].bind(fs);
  fs[name] = function (value, ...args) { check(value); return original(value, ...args); };
}
for (const name of ['readFile', 'open']) {
  const original = fs.promises[name].bind(fs.promises);
  fs.promises[name] = function (value, ...args) { check(value); return original(value, ...args); };
}
function checkConnection(args) {
  // Node also calls Socket.connect with its already-normalized [options, cb].
  let input = args[0];
  if (Array.isArray(input)) input = input[0];
  let host;
  if (input && typeof input === 'object') {
    if (input.path) return; // Local Unix IPC used by tsx and tests.
    host = input.host ?? input.hostname;
  } else if (typeof input === 'number' || (typeof input === 'string' && /^\d+$/.test(input))) {
    host = typeof args[1] === 'string' ? args[1] : undefined;
  } else if (typeof input === 'string') {
    return; // Unix IPC path overload.
  }
  if (host === undefined) return; // Node's default is localhost.
  if (!['127.0.0.1', '::1', 'localhost'].includes(String(host).toLowerCase())) {
    // Hostnames only; refuse to echo strings containing URL credentials or paths.
    const safeHost = /^[a-z\d.:[\]-]{1,253}$/i.test(String(host)) ? String(host) : '<redacted>';
    refuse('NON_LOOPBACK_CONNECT', { host: safeHost });
  }
}
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  checkConnection(args);
  return connect.apply(this, args);
};
const tlsConnect = tls.connect;
tls.connect = function (...args) {
  checkConnection(args);
  return tlsConnect.apply(this, args);
};
syncBuiltinESMExports();
