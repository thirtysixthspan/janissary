import { afterEach, describe, expect, it, vi } from 'vitest';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type * as Fs from 'node:fs';
import { atomicWriteFile, atomicWritePrivateFile, createFileExclusively } from './atomic-write.js';

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof Fs>();
  return { ...actual, renameSync: vi.fn(actual.renameSync), writeFileSync: vi.fn(actual.writeFileSync) };
});

const roots: string[] = [];

function root(): string {
  const directory = mkdtempSync(path.join(tmpdir(), 'janus-atomic-write-'));
  roots.push(directory);
  return directory;
}

afterEach(() => {
  for (const directory of roots) rmSync(directory, { recursive: true, force: true });
  roots.length = 0;
});

describe('atomicWriteFile', () => {
  it('writes binary data without decoding it', () => {
    const directory = root();
    const target = path.join(directory, 'data.bin');
    const bytes = Uint8Array.from([0, 255, 128, 10]);
    atomicWriteFile(target, bytes);
    expect(readFileSync(target)).toEqual(Buffer.from(bytes));
  });

  it('preserves an existing file mode', () => {
    const directory = root();
    const target = path.join(directory, 'private.json');
    writeFileSync(target, 'before');
    chmodSync(target, 0o600);

    atomicWriteFile(target, 'after');

    expect(statSync(target).mode & 0o777).toBe(0o600);
  });

  it('applies a create mode only when the target does not exist yet', () => {
    const directory = root();
    const target = path.join(directory, 'created.json');

    atomicWriteFile(target, 'first', 0o600);
    expect(statSync(target).mode & 0o777).toBe(0o600);

    atomicWriteFile(target, 'second', 0o644);
    expect(statSync(target).mode & 0o777).toBe(0o600);
    expect(readFileSync(target, 'utf8')).toBe('second');
  });

  it('replaces a wider target with an owner-only file through the private writer', () => {
    const target = path.join(root(), 'credential.json');
    writeFileSync(target, 'before');
    chmodSync(target, 0o644);

    atomicWritePrivateFile(target, 'after');

    expect(statSync(target).mode & 0o777).toBe(0o600);
    expect(readFileSync(target, 'utf8')).toBe('after');
  });

  it('leaves an existing directory in place and cleans the temporary file when replacement fails', () => {
    const directory = root();
    const target = path.join(directory, 'target');
    mkdirSync(target);
    expect(() => atomicWriteFile(target, 'content')).toThrow();
    expect(existsSync(target)).toBe(true);
    expect(readdirSync(directory)).toEqual(['target']);
  });

  it('preserves an existing file and removes the temporary file when the final rename fails', () => {
    const directory = root();
    const target = path.join(directory, 'target');
    writeFileSync(target, 'before');
    vi.mocked(renameSync).mockImplementationOnce(() => {
      throw Object.assign(new Error('forced replacement failure'), { code: 'EIO' });
    });

    expect(() => atomicWriteFile(target, 'after')).toThrow('forced replacement failure');

    expect(renameSync).toHaveBeenCalledOnce();
    expect(readFileSync(target, 'utf8')).toBe('before');
    expect(readdirSync(directory)).toEqual(['target']);
  });
});

describe('createFileExclusively', () => {
  it('creates a missing file once', () => {
    const target = path.join(root(), 'created.txt');

    expect(createFileExclusively(target, 'first')).toBe(true);
    expect(readFileSync(target, 'utf8')).toBe('first');
  });

  it('returns false on an existing file and leaves its bytes untouched', () => {
    const target = path.join(root(), 'existing.txt');
    writeFileSync(target, 'external');

    expect(createFileExclusively(target, 'draft')).toBe(false);
    expect(readFileSync(target, 'utf8')).toBe('external');
  });

  it('removes a partially written file and rethrows the write error', () => {
    const directory = root();
    const target = path.join(directory, 'partial.txt');
    const failure = Object.assign(new Error('forced body write failure'), { code: 'EIO' });
    vi.mocked(writeFileSync).mockImplementationOnce(() => {
      throw failure;
    });

    let thrown: unknown;
    try {
      createFileExclusively(target, 'draft');
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBe(failure);
    expect(existsSync(target)).toBe(false);
    expect(readdirSync(directory)).toEqual([]);
  });
});
