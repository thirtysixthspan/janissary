import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import type * as NodeFs from 'node:fs';
import type * as NodeFsPromises from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { EDITOR_MAX_BYTES } from '../openers/editor.js';
import {
  classifyTextFile, classifyTextFileAsync, harnessFileRoot, resolveFileTarget, resolveRemoteFileTarget,
} from './file-target.js';

const reads = vi.hoisted(() => [] as string[]);
const asyncReads = vi.hoisted(() => [] as string[]);
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof NodeFs>();
  return {
    ...actual,
    readFileSync: (...args: Parameters<typeof actual.readFileSync>) => {
      reads.push(String(args[0]));
      return actual.readFileSync(...args);
    },
  };
});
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

let dir: string | undefined;
function tempRoot(): string {
  dir = mkdtempSync(path.join(tmpdir(), 'janus-file-target-'));
  return dir;
}

afterEach(() => {
  if (dir !== undefined) rmSync(dir, { recursive: true, force: true });
  dir = undefined;
  reads.length = 0;
  asyncReads.length = 0;
});

describe('harnessFileRoot', () => {
  it('uses the workspace root of a workspace-backed harness', () => {
    expect(harnessFileRoot({ workspaceDir: '/srv/ws' }, '/project')).toBe('/srv/ws');
  });

  it('falls back to the project root when the harness has no clone', () => {
    expect(harnessFileRoot({}, '/project')).toBe('/project');
  });

  it('falls back to the project root for an empty workspaceDir', () => {
    expect(harnessFileRoot({ workspaceDir: '' }, '/project')).toBe('/project');
  });
});

describe('resolveRemoteFileTarget', () => {
  it('normalizes a relative target and an in-root absolute target to the same remote relative path', () => {
    expect(resolveRemoteFileTarget('/remote/ws', 'src/notes.md')).toEqual({ ok: true, relative: 'src/notes.md' });
    expect(resolveRemoteFileTarget('/remote/ws', '/remote/ws/src/notes.md')).toEqual({ ok: true, relative: 'src/notes.md' });
  });

  it.each([
    ['../outside.md', 'Outside the workspace'],
    [path.join('/remote', 'outside.md'), 'Outside the workspace'],
    ['.env', 'Secret file'],
    ['.git/config', 'Protected file'],
    ['.janissary/state.json', 'Protected file'],
  ])('refuses %s without touching this machine', (requested, reason) => {
    expect(resolveRemoteFileTarget('/remote/ws', requested)).toEqual({ ok: false, reason });
  });
});

describe('resolveFileTarget with an empty harness workspaceDir', () => {
  it('anchors containment at the project root instead of the process working directory', () => {
    const root = tempRoot();
    const target = path.join(root, 'notes.md');
    writeFileSync(target, 'hello');
    const emptyRoot = harnessFileRoot({ workspaceDir: '' }, root);

    expect(resolveFileTarget(emptyRoot, 'notes.md')).toEqual({ ok: true, path: target, newFile: false });
    expect(reads).toContain(target);
    expect(resolveFileTarget(emptyRoot, path.join(root, '..', 'outside.md'))).toEqual({ ok: false, reason: 'Outside the workspace' });
  });
});

describe('classifyTextFile', () => {
  it('accepts a file at exactly 16 MiB', () => {
    const root = tempRoot();
    const target = path.join(root, 'exact.txt');
    writeFileSync(target, 'x'.repeat(EDITOR_MAX_BYTES));
    expect(classifyTextFile(target)).toEqual({ ok: true, path: target, newFile: false });
    expect(reads).toContain(target);
  });

  it('refuses one byte over 16 MiB before reading the body', () => {
    const root = tempRoot();
    const target = path.join(root, 'over.txt');
    writeFileSync(target, 'x'.repeat(EDITOR_MAX_BYTES + 1));
    reads.length = 0;
    expect(classifyTextFile(target)).toMatchObject({ ok: false, reason: expect.stringContaining('limit 16 MB') });
    expect(reads).toEqual([]);
  });
});

describe('classifyTextFileAsync', () => {
  it('accepts a file at exactly 16 MiB', async () => {
    const root = tempRoot();
    const target = path.join(root, 'exact-async.txt');
    writeFileSync(target, 'x'.repeat(EDITOR_MAX_BYTES));
    expect(await classifyTextFileAsync(target)).toEqual({ ok: true, path: target, newFile: false });
    expect(asyncReads).toContain(target);
  });

  it('refuses one byte over 16 MiB before reading the body', async () => {
    const root = tempRoot();
    const target = path.join(root, 'over-async.txt');
    writeFileSync(target, 'x'.repeat(EDITOR_MAX_BYTES + 1));
    asyncReads.length = 0;
    expect(await classifyTextFileAsync(target)).toMatchObject({ ok: false, reason: expect.stringContaining('limit 16 MB') });
    expect(asyncReads).toEqual([]);
  });
});

describe('resolveFileTarget new-file classification', () => {
  it('returns a missing target as an authorized new file without creating it', () => {
    const root = tempRoot();
    const target = path.join(root, 'missing.txt');
    expect(resolveFileTarget(root, 'missing.txt')).toEqual({ ok: true, path: target, newFile: true });
    expect(existsSync(target)).toBe(false);
  });
});

describe('resolveFileTarget with a missing authorization root', () => {
  it('refuses a target under a removed root without reading a body', () => {
    const root = tempRoot();
    writeFileSync(path.join(root, 'notes.md'), 'hello');
    rmSync(root, { recursive: true, force: true });

    expect(resolveFileTarget(root, 'notes.md')).toEqual({ ok: false, reason: 'Outside the workspace' });
    expect(reads).toEqual([]);
  });
});

describe('resolveFileTarget canonical target', () => {
  it('resolves an in-root symlink to its canonical target and reads that path', () => {
    const root = tempRoot();
    const folder = path.join(root, 'real');
    mkdirSync(folder);
    const target = path.join(folder, 'notes.md');
    writeFileSync(target, 'hello');
    const link = path.join(root, 'link.md');
    symlinkSync(target, link);

    expect(resolveFileTarget(root, 'link.md')).toEqual({ ok: true, path: target, newFile: false });
    expect(reads).toEqual([target]);
  });
});
