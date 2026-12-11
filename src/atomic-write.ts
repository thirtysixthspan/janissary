import { randomUUID } from 'node:crypto';
import { closeSync, fchmodSync, openSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { hasErrorCode } from './error-text.js';

export const OWNER_ONLY_FILE_MODE = 0o600;

function existingMode(file: string): number | undefined {
  try { return statSync(file).mode & 0o777; } catch { return undefined; }
}

function replaceAtomically(file: string, write: (temporary: string) => void): void {
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    write(temporary);
    renameSync(temporary, file);
  } catch (error) {
    try { rmSync(temporary, { force: true }); } catch { /* best-effort cleanup */ }
    throw error;
  }
}

// eslint-disable-next-line unicorn/no-non-function-verb-prefix -- `createMode` is a mode value, not a factory
export function atomicWriteFile(file: string, content: string | Uint8Array, createMode?: number): void {
  replaceAtomically(file, (temporary) => {
    const mode = existingMode(file) ?? createMode;
    writeFileSync(temporary, content, { mode });
  });
}

export function atomicWritePrivateFile(file: string, content: string | Uint8Array): void {
  replaceAtomically(file, (temporary) => {
    const descriptor = openSync(temporary, 'wx', OWNER_ONLY_FILE_MODE);
    try {
      fchmodSync(descriptor, OWNER_ONLY_FILE_MODE);
      writeFileSync(descriptor, content);
    } finally {
      closeSync(descriptor);
    }
  });
}

// Publish a file only when it does not exist yet. A failed body write removes the partial file so a
// collision or write error never leaves a half-created editor target behind.
export function createFileExclusively(file: string, content: string | Uint8Array): boolean {
  let descriptor: number | undefined;
  try {
    descriptor = openSync(file, 'wx');
    writeFileSync(descriptor, content);
    closeSync(descriptor);
    return true;
  } catch (error) {
    if (descriptor !== undefined) {
      try { closeSync(descriptor); } catch { /* best-effort cleanup */ }
      try { rmSync(file, { force: true }); } catch { /* best-effort cleanup */ }
    }
    if (hasErrorCode(error, 'EEXIST')) return false;
    throw error;
  }
}
