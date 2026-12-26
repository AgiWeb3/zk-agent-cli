import fs from 'node:fs';
import path from 'node:path';

import { AgentError, storageDir, syncLocalDirectory } from '@zk-agent/agent-core';

function unsafe(): never {
  throw new AgentError('OS_PAYMENT_STORAGE_UNSAFE',
    'Operator storage must use owned regular files/directories, without symlink endpoints or group/other writes. Keystore directories require 0700 and files 0600. No automatic permission repair was performed.');
}
function requirePosixFileChecks(): void {
  if (typeof process.getuid !== 'function' || !Number.isInteger(fs.constants.O_NOFOLLOW)) unsafe();
}
function owned(stat: fs.Stats): boolean {
  return stat.uid === process.getuid!();
}
function privateDirectory(directory: string): void {
  const stat = fs.lstatSync(directory);
  if (!stat.isDirectory() || !owned(stat) || (stat.mode & 0o777) !== 0o700) unsafe();
}

/** No storage initialization or legacy master-key access on a read. */
export function osSignerPath(name: string, create = false): string {
  if (typeof name !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(name)) {
    throw new AgentError('OS_PAYMENT_SIGNER_NAME_INVALID', 'Use a signer name of 1-64 letters, digits, underscores or hyphens, beginning with a letter or digit.');
  }
  requirePosixFileChecks();
  const root = storageDir(false), directory = path.join(root, 'os-signers');
  try {
    const firstCreated = create ? fs.mkdirSync(root, { recursive: true, mode: 0o700 }) : undefined;
    privateDirectory(root);
    if (firstCreated !== undefined) {
      // Flush every new directory entry up to its already-existing parent.
      const stop = path.dirname(path.resolve(firstCreated));
      for (let current = path.resolve(root); ; current = path.dirname(current)) {
        syncLocalDirectory(current);
        if (current === stop) break;
      }
    }
    if (create && !fs.existsSync(directory)) fs.mkdirSync(directory, { mode: 0o700 });
    privateDirectory(directory);
    if (create) syncLocalDirectory(root);
    return path.join(directory, `${name}.json`);
  } catch (error) {
    if (error instanceof AgentError) throw error;
    throw new AgentError('OS_PAYMENT_SIGNER_STORAGE_UNAVAILABLE',
      'OS signer storage is unavailable. Import a dedicated test signer explicitly; no legacy wallet or key fallback exists.');
  }
}

/** Open without following a symlink; validate the opened inode before bounded read. */
export function readOsOperatorFile(file: string, secret = false): string {
  requirePosixFileChecks();
  let fd: number | undefined;
  try {
    fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || !owned(stat) || stat.nlink !== 1 || stat.size > 65_536 ||
        (secret ? (stat.mode & 0o777) !== 0o600 : (stat.mode & 0o022) !== 0)) unsafe();
    // Read one bounded buffer, not an unbounded readFile after a size-check race.
    const buffer = Buffer.alloc(65_537);
    try {
      const bytes = fs.readSync(fd, buffer, 0, buffer.length, 0);
      if (bytes > 65_536) unsafe();
      return buffer.toString('utf8', 0, bytes);
    } finally { buffer.fill(0); }
  } catch (error) {
    if (error instanceof AgentError) throw error;
    throw new AgentError('OS_PAYMENT_FILE_UNAVAILABLE',
      'Unable to open the explicit operator file safely. No configuration, wallet or credential fallback exists.');
  } finally { if (fd !== undefined) fs.closeSync(fd); }
}
