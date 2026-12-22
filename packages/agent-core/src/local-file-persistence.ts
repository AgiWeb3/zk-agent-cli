// Internal primitives for the local filesystem only, not NFS/distributed locks.
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function syncLocalDirectory(directory: string): void {
  const fd = fs.openSync(directory, 'r');
  try {
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Publish a completely written file in the same directory. With exclusive=true,
 * hard-link publication refuses to replace an existing destination. No reader
 * can observe a partially initialized key. File and directory flushes can throw;
 * callers must fail closed even when publication may already have succeeded.
 * flushDirectory=false is only for legacy key-initialization portability: it
 * still flushes the file, but does NOT claim directory-entry durability.
 */
export function writeLocalFileDurably(
  filePath: string,
  data: string | Buffer,
  options: { exclusive?: boolean; flushDirectory?: boolean } = {}
): boolean {
  const { exclusive = false, flushDirectory = true } = options;
  const directory = path.dirname(filePath);
  const temporaryPath = path.join(directory, `.${path.basename(filePath)}.${randomUUID()}.tmp`);
  const fd = fs.openSync(temporaryPath, 'wx', 0o600);
  try {
    try {
      fs.writeFileSync(fd, data);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    if (exclusive) {
      try {
        fs.linkSync(temporaryPath, filePath);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
        if (flushDirectory) syncLocalDirectory(directory);
        return false;
      }
    } else {
      fs.renameSync(temporaryPath, filePath);
    }
    if (flushDirectory) syncLocalDirectory(directory);
    return true;
  } finally {
    fs.rmSync(temporaryPath, { force: true });
  }
}
