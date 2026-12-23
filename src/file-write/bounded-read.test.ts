import { assert, afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type * as NodeFsPromises from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { readBoundedEditorFile, readBoundedEditorFileAsync, readBoundedRegularFile } from './bounded-read.js';
import { FILE_POLICY_MAX_BYTES } from '../file-read/policy.js';

const asyncReads = vi.hoisted(() => [] as string[]);
vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof NodeFsPromises>();
  return {
    ...actual,
    readFile: (...args: Parameters<typeof actual.readFile>) => {
      asyncReads.push(String(args[0]));
      return actual.readFile(...args);
    },
  };
});

const roots: string[] = [];

function tempRoot(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'janus-bounded-read-'));
  roots.push(dir);
  return dir;
}

function fileAt(dir: string, name: string, content: string | Uint8Array): string {
  const file = path.join(dir, name);
  writeFileSync(file, content);
  return file;
}

function tooLarge(bytes: number): string {
  return `refused at ${bytes} bytes`;
}

afterEach(() => {
  for (const dir of roots) rmSync(dir, { recursive: true, force: true });
  roots.length = 0;
  asyncReads.length = 0;
});

describe('readBoundedEditorFile', () => {
  it('reads a regular text file', () => {
    const file = fileAt(tempRoot(), 'notes.txt', 'hello\n');
    expect(readBoundedEditorFile(file, 1024, tooLarge)).toEqual({ ok: true, value: 'hello\n' });
  });

  it('reads an empty file as text', () => {
    const file = fileAt(tempRoot(), 'empty.txt', '');
    expect(readBoundedEditorFile(file, 1024, tooLarge)).toEqual({ ok: true, value: '' });
  });

  it('reads an extensionless file as text', () => {
    const file = fileAt(tempRoot(), 'Makefile', 'all:\n');
    expect(readBoundedEditorFile(file, 1024, tooLarge)).toEqual({ ok: true, value: 'all:\n' });
  });

  it('refuses a directory', () => {
    expect(readBoundedEditorFile(tempRoot(), 1024, tooLarge)).toEqual({ ok: false, reason: 'Not a text file' });
  });

  it('refuses invalid UTF-8', () => {
    const file = fileAt(tempRoot(), 'binary.txt', Uint8Array.from([0xff, 0xfe, 0x41]));
    expect(readBoundedEditorFile(file, 1024, tooLarge)).toEqual({ ok: false, reason: 'Not a text file' });
  });

  it('refuses a NUL byte', () => {
    const file = fileAt(tempRoot(), 'nul.txt', Uint8Array.from([0x61, 0x00, 0x62]));
    expect(readBoundedEditorFile(file, 1024, tooLarge)).toEqual({ ok: false, reason: 'Not a text file' });
  });

  it('reports a missing path to the caller rather than throwing', () => {
    const missing = path.join(tempRoot(), 'missing.txt');
    expect(existsSync(missing)).toBe(false);
    const result = readBoundedEditorFile(missing, 1024, tooLarge);
    assert(!result.ok, 'expected the read to fail');
    expect(result.reason).toContain('no longer exists');
  });

  it('applies the parameterized ceiling and the mapped reason before reading the body', () => {
    const file = fileAt(tempRoot(), 'bounded.txt', 'x'.repeat(5));
    expect(readBoundedEditorFile(file, 4, tooLarge)).toEqual({ ok: false, reason: 'refused at 5 bytes' });
    expect(readBoundedEditorFile(file, 5, tooLarge)).toEqual({ ok: true, value: 'xxxxx' });
  });
});

describe('readBoundedEditorFileAsync', () => {
  it('reads a regular text file through awaited I/O', async () => {
    const file = fileAt(tempRoot(), 'notes.txt', 'hello\n');
    expect(await readBoundedEditorFileAsync(file, 1024, tooLarge)).toEqual({ ok: true, value: 'hello\n' });
    expect(asyncReads).toEqual([file]);
  });

  it('refuses invalid UTF-8 and a NUL byte', async () => {
    const dir = tempRoot();
    const invalid = fileAt(dir, 'binary.txt', Uint8Array.from([0xff, 0xfe, 0x41]));
    const nul = fileAt(dir, 'nul.txt', Uint8Array.from([0x61, 0x00, 0x62]));
    expect(await readBoundedEditorFileAsync(invalid, 1024, tooLarge)).toEqual({ ok: false, reason: 'Not a text file' });
    expect(await readBoundedEditorFileAsync(nul, 1024, tooLarge)).toEqual({ ok: false, reason: 'Not a text file' });
  });

  it('refuses a directory', async () => {
    expect(await readBoundedEditorFileAsync(tempRoot(), 1024, tooLarge)).toEqual({ ok: false, reason: 'Not a text file' });
  });

  it('applies the parameterized ceiling before reading the body', async () => {
    const file = fileAt(tempRoot(), 'bounded.txt', 'x'.repeat(5));
    asyncReads.length = 0;
    expect(await readBoundedEditorFileAsync(file, 4, tooLarge)).toEqual({ ok: false, reason: 'refused at 5 bytes' });
    expect(asyncReads).toEqual([]);
    expect(await readBoundedEditorFileAsync(file, 5, tooLarge)).toEqual({ ok: true, value: 'xxxxx' });
    expect(asyncReads).toEqual([file]);
  });

  it('reports a missing path to the caller rather than throwing', async () => {
    const missing = path.join(tempRoot(), 'missing.txt');
    expect(existsSync(missing)).toBe(false);
    const result = await readBoundedEditorFileAsync(missing, 1024, tooLarge);
    assert(!result.ok, 'expected the read to fail');
    expect(result.reason).toContain('no longer exists');
  });
});

describe('readBoundedRegularFile', () => {
  it('keeps the workspace text ceiling separate from the editor ceiling', () => {
    const file = fileAt(tempRoot(), 'notes.txt', 'x'.repeat(FILE_POLICY_MAX_BYTES + 1));
    expect(readBoundedRegularFile(file)).toEqual({ ok: false, reason: 'File too large (>5 MB)' });
  });
});
