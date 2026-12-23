import { assert, afterEach, describe, expect, it, vi } from 'vitest';
import type * as NodeFs from 'node:fs';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import * as fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { copyItem, deleteItem, moveItem, moveReplacingDestination, renameItem } from './filesystem.js';

vi.mock('node:fs', async (importOriginal) => {
  const original = await importOriginal<NodeFs>();
  return {
    ...original,
    cpSync: vi.fn(original.cpSync),
    renameSync: vi.fn(original.renameSync),
  };
});

const defaultCopy = vi.mocked(fs.cpSync).getMockImplementation();
const defaultRename = vi.mocked(fs.renameSync).getMockImplementation();
if (!defaultCopy || !defaultRename) throw new Error('filesystem operation mocks are not initialized');

let roots: string[] = [];

function root(): string {
  const created = mkdtempSync(path.join(os.tmpdir(), 'janissary-filesystem-'));
  roots.push(created);
  return created;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.mocked(fs.cpSync).mockReset().mockImplementation(defaultCopy);
  vi.mocked(fs.renameSync).mockReset().mockImplementation(defaultRename);
  for (const directory of roots) rmSync(directory, { recursive: true, force: true });
  roots = [];
});

describe('moveReplacingDestination', () => {
  it('renames directly when the destination does not exist', () => {
    const directory = root();
    const source = path.join(directory, 'a.txt');
    const destination = path.join(directory, 'b.txt');
    writeFileSync(source, 'a');
    expect(moveReplacingDestination(source, destination)).toMatchObject({ ok: true });
    expect(existsSync(source)).toBe(false);
    expect(readFileSync(destination, 'utf8')).toBe('a');
  });

  it('backs up and replaces an existing destination, then removes the backup', () => {
    const directory = root();
    const source = path.join(directory, 'a.txt');
    const destination = path.join(directory, 'b.txt');
    writeFileSync(source, 'new');
    writeFileSync(destination, 'old');
    expect(moveReplacingDestination(source, destination)).toMatchObject({ ok: true });
    expect(existsSync(source)).toBe(false);
    expect(readFileSync(destination, 'utf8')).toBe('new');
    const entries = readdirSync(directory);
    expect(entries.filter((name) => name.includes('.janissary-'))).toEqual([]);
  });

  it('restores the backup and returns false when the source move fails', () => {
    const directory = root();
    const source = path.join(directory, 'missing.txt');
    const destination = path.join(directory, 'b.txt');
    writeFileSync(destination, 'old');
    expect(moveReplacingDestination(source, destination)).toMatchObject({
      ok: false,
      reason: expect.stringContaining('no longer exists'),
    });
    expect(readFileSync(destination, 'utf8')).toBe('old');
  });
});

describe('copyItem', () => {
  it('copies a file, leaving the source in place', () => {
    const directory = root();
    const source = path.join(directory, 'a.txt');
    const destination = path.join(directory, 'b.txt');
    writeFileSync(source, 'a');
    expect(copyItem(source, destination, false)).toMatchObject({ ok: true });
    expect(readFileSync(source, 'utf8')).toBe('a');
    expect(readFileSync(destination, 'utf8')).toBe('a');
  });

  it('copies a directory tree', () => {
    const directory = root();
    const source = path.join(directory, 'src');
    mkdirSync(source);
    writeFileSync(path.join(source, 'x.txt'), 'x');
    const destination = path.join(directory, 'dest');
    expect(copyItem(source, destination, false)).toMatchObject({ ok: true });
    expect(readFileSync(path.join(destination, 'x.txt'), 'utf8')).toBe('x');
  });

  it('refuses an existing destination without overwrite', () => {
    const directory = root();
    const source = path.join(directory, 'a.txt');
    const destination = path.join(directory, 'b.txt');
    writeFileSync(source, 'new');
    writeFileSync(destination, 'old');
    expect(copyItem(source, destination, false)).toMatchObject({
      ok: false,
      reason: expect.stringContaining('already exists'),
    });
    expect(readFileSync(destination, 'utf8')).toBe('old');
  });

  it('replaces an existing destination with overwrite', () => {
    const directory = root();
    const source = path.join(directory, 'a.txt');
    const destination = path.join(directory, 'b.txt');
    writeFileSync(source, 'new');
    writeFileSync(destination, 'old');
    expect(copyItem(source, destination, true)).toMatchObject({ ok: true });
    expect(readFileSync(destination, 'utf8')).toBe('new');
  });

  const items = {
    file: {
      write: (target: string, _name: string, text: string) => { writeFileSync(target, text); },
      read: (target: string) => readFileSync(target, 'utf8'),
    },
    directory: {
      write: (target: string, name: string, text: string) => {
        mkdirSync(target);
        writeFileSync(path.join(target, name), text);
      },
      read: (target: string, name: string) => readFileSync(path.join(target, name), 'utf8'),
    },
  };

  it.each(['file', 'directory'] as const)('preserves an occupied destination after a partial %s copy fails', (kind) => {
    const directory = root();
    const source = path.join(directory, 'source');
    const destination = path.join(directory, 'destination');
    items[kind].write(source, 'new.txt', 'new');
    items[kind].write(destination, 'old.txt', 'old');
    vi.mocked(fs.cpSync).mockImplementationOnce((_source, stage) => {
      const stagePath = String(stage);
      if (kind === 'directory') mkdirSync(stagePath);
      else writeFileSync(stagePath, 'partial');
      throw new Error('copy failed');
    });

    expect(copyItem(source, destination, true)).toMatchObject({ ok: false });
    expect(items[kind].read(destination, 'old.txt')).toBe('old');
    expect(readdirSync(directory).filter((name) => name.includes('.stage'))).toEqual([]);
  });

  it('restores the destination when installing a completed stage fails', () => {
    const directory = root();
    const source = path.join(directory, 'source.txt');
    const destination = path.join(directory, 'destination.txt');
    writeFileSync(source, 'new');
    writeFileSync(destination, 'old');
    vi.mocked(fs.renameSync)
      .mockImplementationOnce((from, to) => defaultRename(from, to))
      .mockImplementationOnce(() => { throw new Error('install failed'); })
      .mockImplementationOnce((from, to) => defaultRename(from, to));

    expect(copyItem(source, destination, true)).toMatchObject({ ok: false });
    expect(readFileSync(destination, 'utf8')).toBe('old');
    expect(readdirSync(directory).filter((name) => name.endsWith('.backup'))).toEqual([]);
    expect(readdirSync(directory).filter((name) => name.endsWith('.stage'))).toEqual([]);
  });

  it('reports the backup path when installation and restoration both fail', () => {
    const directory = root();
    const source = path.join(directory, 'source.txt');
    const destination = path.join(directory, 'destination.txt');
    writeFileSync(source, 'new');
    writeFileSync(destination, 'old');
    vi.mocked(fs.renameSync)
      .mockImplementationOnce((from, to) => defaultRename(from, to))
      .mockImplementationOnce(() => { throw new Error('install failed'); })
      .mockImplementationOnce(() => { throw new Error('restore failed'); });

    const result = copyItem(source, destination, true);
    expect(result).toMatchObject({ ok: false, reason: expect.stringContaining('preserved at') });
    assert(!result.ok, 'expected copy failure');
    const backup = result.reason.split('preserved at ', 2)[1];
    expect(readFileSync(backup, 'utf8')).toBe('old');
    expect(existsSync(destination)).toBe(false);
  });
});

describe('moveItem', () => {
  it('moves a file into a subdirectory and reports the new relative path', () => {
    const directory = root();
    mkdirSync(path.join(directory, 'dest'));
    writeFileSync(path.join(directory, 'a.txt'), 'a');
    const result = moveItem(directory, 'a.txt', 'dest');
    expect(result).toEqual({ ok: true, value: { from: 'a.txt', to: 'dest/a.txt' } });
    expect(existsSync(path.join(directory, 'dest', 'a.txt'))).toBe(true);
  });

  it('moves a file to the root and reports just the name', () => {
    const directory = root();
    mkdirSync(path.join(directory, 'sub'));
    writeFileSync(path.join(directory, 'sub', 'a.txt'), 'a');
    const result = moveItem(directory, 'sub/a.txt', '');
    expect(result).toEqual({ ok: true, value: { from: 'sub/a.txt', to: 'a.txt' } });
    expect(existsSync(path.join(directory, 'a.txt'))).toBe(true);
  });

  it('returns the filesystem reason when the source does not exist', () => {
    const directory = root();
    const result = moveItem(directory, 'missing.txt', 'dest');
    expect(result).toMatchObject({ ok: false, reason: expect.stringContaining('no longer exists') });
  });

  it('rejects source and destination paths outside the navigator root', () => {
    const directory = root();
    writeFileSync(path.join(directory, 'a.txt'), 'a');
    expect(moveItem(directory, '../a.txt', '')).toMatchObject({ ok: false, reason: expect.stringContaining('outside') });
    expect(moveItem(directory, 'a.txt', '..')).toMatchObject({ ok: false, reason: expect.stringContaining('outside') });
  });

  it('refuses a move onto an existing same-named file without overwrite, leaving both files intact', () => {
    const directory = root();
    mkdirSync(path.join(directory, 'dest'));
    writeFileSync(path.join(directory, 'a.txt'), 'new');
    writeFileSync(path.join(directory, 'dest', 'a.txt'), 'old');
    expect(moveItem(directory, 'a.txt', 'dest')).toEqual({ conflictPaths: ['a.txt'] });
    expect(readFileSync(path.join(directory, 'a.txt'), 'utf8')).toBe('new');
    expect(readFileSync(path.join(directory, 'dest', 'a.txt'), 'utf8')).toBe('old');
  });

  it('refuses a move onto an existing same-named directory without overwrite', () => {
    const directory = root();
    mkdirSync(path.join(directory, 'dest', 'a'), { recursive: true });
    writeFileSync(path.join(directory, 'dest', 'a', 'keep.txt'), 'keep');
    mkdirSync(path.join(directory, 'a'));
    expect(moveItem(directory, 'a', 'dest')).toEqual({ conflictPaths: ['a'] });
    expect(readFileSync(path.join(directory, 'dest', 'a', 'keep.txt'), 'utf8')).toBe('keep');
  });

  it('replaces an existing same-named file when overwrite is set', () => {
    const directory = root();
    mkdirSync(path.join(directory, 'dest'));
    writeFileSync(path.join(directory, 'a.txt'), 'new');
    writeFileSync(path.join(directory, 'dest', 'a.txt'), 'old');
    expect(moveItem(directory, 'a.txt', 'dest', true)).toEqual({ ok: true, value: { from: 'a.txt', to: 'dest/a.txt' } });
    expect(existsSync(path.join(directory, 'a.txt'))).toBe(false);
    expect(readFileSync(path.join(directory, 'dest', 'a.txt'), 'utf8')).toBe('new');
  });

  it('treats a move into the item\'s own parent as a no-op rename rather than a conflict with itself', () => {
    const directory = root();
    mkdirSync(path.join(directory, 'dest'));
    writeFileSync(path.join(directory, 'dest', 'a.txt'), 'a');
    expect(moveItem(directory, 'dest/a.txt', 'dest')).toEqual({ ok: true, value: { from: 'dest/a.txt', to: 'dest/a.txt' } });
    expect(readFileSync(path.join(directory, 'dest', 'a.txt'), 'utf8')).toBe('a');
  });
});

describe('renameItem', () => {
  it('renames a file in place and returns the old and new absolute paths', () => {
    const directory = root();
    writeFileSync(path.join(directory, 'a.txt'), 'a');
    const result = renameItem(directory, 'a.txt', 'b.txt');
    expect(result).toEqual({
      ok: true,
      value: [path.join(directory, 'a.txt'), path.join(directory, 'b.txt')],
    });
    expect(existsSync(path.join(directory, 'b.txt'))).toBe(true);
  });

  it('refuses to replace an existing sibling until overwrite is confirmed', () => {
    const directory = root();
    writeFileSync(path.join(directory, 'a.txt'), 'source');
    writeFileSync(path.join(directory, 'b.txt'), 'destination');
    expect(renameItem(directory, 'a.txt', 'b.txt')).toEqual({ conflict: true });
    expect(readFileSync(path.join(directory, 'a.txt'), 'utf8')).toBe('source');
    expect(readFileSync(path.join(directory, 'b.txt'), 'utf8')).toBe('destination');
    expect(renameItem(directory, 'a.txt', 'b.txt', true).ok).toBe(true);
    expect(existsSync(path.join(directory, 'a.txt'))).toBe(false);
    expect(readFileSync(path.join(directory, 'b.txt'), 'utf8')).toBe('source');
  });

  // The rename answers this on its own rather than through the conflict check, so it holds on a
  // case-folding filesystem that reports a different inode for each spelling and on one that does
  // not. Under a case-folding filesystem the file is still readable under its old spelling.
  it('allows a case-only rename of the same entry', () => {
    const directory = root();
    writeFileSync(path.join(directory, 'name.txt'), 'content');
    expect(renameItem(directory, 'name.txt', 'NAME.txt')).toMatchObject({ ok: true });
    expect(existsSync(path.join(directory, 'name.txt')) || existsSync(path.join(directory, 'NAME.txt'))).toBe(true);
    expect(readdirSync(directory)).toHaveLength(1);
  });

  // The other half of that rule, and the one the change must not weaken: a destination that is a
  // genuinely different entry is still an ordinary conflict, refused rather than merged over. (Two
  // entries differing only by case cannot be constructed at all on a case-folding filesystem, which
  // is exactly why the case-only case is answered by the rename rather than by this check.)
  it('still refuses a rename onto a different entry', () => {
    const directory = root();
    writeFileSync(path.join(directory, 'name.txt'), 'content');
    writeFileSync(path.join(directory, 'other.txt'), 'other');

    expect(renameItem(directory, 'name.txt', 'other.txt')).toEqual({ conflict: true });
    expect(readFileSync(path.join(directory, 'other.txt'), 'utf8')).toBe('other');
    expect(renameItem(directory, 'name.txt', 'other.txt', true)).toMatchObject({ ok: true });
    expect(readFileSync(path.join(directory, 'other.txt'), 'utf8')).toBe('content');
  });

  it('rejects a new name containing a path separator', () => {
    const directory = root();
    writeFileSync(path.join(directory, 'a.txt'), 'a');
    expect(renameItem(directory, 'a.txt', 'sub/b.txt')).toMatchObject({
      ok: false,
      reason: expect.stringContaining('path separator'),
    });
    expect(existsSync(path.join(directory, 'a.txt'))).toBe(true);
  });

  it('returns the filesystem reason when the rename fails', () => {
    const directory = root();
    expect(renameItem(directory, 'missing.txt', 'b.txt')).toMatchObject({
      ok: false,
      reason: expect.stringContaining('no longer exists'),
    });
  });

  it('rejects a path outside the navigator root', () => {
    const directory = root();
    expect(renameItem(directory, '../outside.txt', 'b.txt')).toMatchObject({
      ok: false,
      reason: expect.stringContaining('outside'),
    });
  });
});

describe('deleteItem', () => {
  it('deletes an existing file', () => {
    const directory = root();
    writeFileSync(path.join(directory, 'a.txt'), 'a');
    expect(deleteItem(directory, 'a.txt')).toMatchObject({ ok: true });
    expect(existsSync(path.join(directory, 'a.txt'))).toBe(false);
  });

  it('returns false when the path does not exist', () => {
    const directory = root();
    expect(deleteItem(directory, 'missing.txt')).toMatchObject({
      ok: false,
      reason: expect.stringContaining('no longer exists'),
    });
  });

  it('rejects a path outside the navigator root', () => {
    const directory = root();
    expect(deleteItem(directory, '../outside.txt')).toMatchObject({
      ok: false,
      reason: expect.stringContaining('outside'),
    });
  });
});
