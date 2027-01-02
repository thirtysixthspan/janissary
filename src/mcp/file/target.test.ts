import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import type * as NodeFs from 'node:fs';
import type * as NodeFsPromises from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { EDITOR_MAX_BYTES } from '../../openers/editor.js';
import {
  authorizeFileTarget, classifyTextFile, classifyTextFileAsync, harnessFileRoot, resolveAuthorizedFileTarget, resolveFileTarget,
  resolveRemoteFileTarget,
} from './target.js';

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
  dir = realpathSync(mkdtempSync(path.join(tmpdir(), 'janus-file-target-')));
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

describe('authorizeFileTarget', () => {
  it('authorizes an in-root file to its canonical path without reading its body', () => {
    const root = tempRoot();
    const target = path.join(root, 'notes.md');
    writeFileSync(target, 'hello');

    expect(authorizeFileTarget(root, 'notes.md')).toEqual({ ok: true, path: target });
    expect(reads).toEqual([]);
  });

  it('authorizes an in-root link to its canonical target', () => {
    const root = tempRoot();
    const folder = path.join(root, 'real');
    mkdirSync(folder);
    const target = path.join(folder, 'notes.md');
    writeFileSync(target, 'hello');
    symlinkSync(target, path.join(root, 'link.md'));

    expect(authorizeFileTarget(root, 'link.md')).toEqual({ ok: true, path: target });
    expect(reads).toEqual([]);
  });

  it('refuses an absolute path that escapes the root', () => {
    const root = tempRoot();

    expect(authorizeFileTarget(root, path.join(root, '..', 'outside.md')))
      .toEqual({ ok: false, reason: 'Outside the workspace', kind: 'outside' });
    expect(reads).toEqual([]);
  });

  it('refuses a link that resolves outside the root', () => {
    const root = tempRoot();
    const outsideRoot = mkdtempSync(path.join(tmpdir(), 'janus-file-target-outside-'));
    try {
      const outside = path.join(outsideRoot, 'outside.md');
      writeFileSync(outside, 'hello');
      symlinkSync(outside, path.join(root, 'link.md'));

      expect(authorizeFileTarget(root, 'link.md')).toEqual({ ok: false, reason: 'Outside the workspace', kind: 'outside' });
      expect(reads).toEqual([]);
    } finally {
      rmSync(outsideRoot, { recursive: true, force: true });
    }
  });

  it('refuses a secret path', () => {
    const root = tempRoot();
    writeFileSync(path.join(root, '.env'), 'SECRET=1');

    expect(authorizeFileTarget(root, '.env')).toEqual({ ok: false, reason: 'Secret file', kind: 'secret' });
    expect(reads).toEqual([]);
  });

  it('refuses a protected path', () => {
    const root = tempRoot();
    mkdirSync(path.join(root, '.git'));
    writeFileSync(path.join(root, '.git', 'config'), 'x');

    expect(authorizeFileTarget(root, path.join('.git', 'config'))).toEqual({ ok: false, reason: 'Protected file', kind: 'protected' });
    expect(reads).toEqual([]);
  });

  it.each([
    path.join('.git', 'config'),
    path.join('.janissary', 'state.json'),
  ])('refuses a link that resolves to a protected path inside the root (%s)', (protectedPath) => {
    const root = tempRoot();
    const target = path.join(root, protectedPath);
    mkdirSync(path.dirname(target));
    writeFileSync(target, 'x');
    symlinkSync(target, path.join(root, 'link.md'));

    expect(authorizeFileTarget(root, 'link.md')).toEqual({ ok: false, reason: 'Protected file', kind: 'protected' });
    expect(reads).toEqual([]);
  });

  it('authorizes a missing target under an existing root without creating or reading it', () => {
    const root = tempRoot();
    const target = path.join(root, 'missing.txt');

    expect(authorizeFileTarget(root, 'missing.txt')).toEqual({ ok: true, path: target });
    expect(existsSync(target)).toBe(false);
    expect(reads).toEqual([]);
  });

  it('refuses a target under a missing root as outside the workspace', () => {
    const root = tempRoot();
    writeFileSync(path.join(root, 'notes.md'), 'hello');
    rmSync(root, { recursive: true, force: true });

    expect(authorizeFileTarget(root, 'notes.md')).toEqual({ ok: false, reason: 'Outside the workspace', kind: 'outside' });
    expect(reads).toEqual([]);
  });

  it('authorizes a non-text in-root file without reading its body', () => {
    const root = tempRoot();
    const target = path.join(root, 'bad.bin');
    writeFileSync(target, Buffer.from([0xff, 0xfe, 0xfd]));

    expect(authorizeFileTarget(root, 'bad.bin')).toEqual({ ok: true, path: target });
    expect(reads).toEqual([]);
  });
});

describe('authorizeFileTarget unresolvable kind', () => {
  it('answers the unresolvable kind with the lexical path for a self-referencing image link', () => {
    const root = tempRoot();
    const link = path.join(root, 'loop.png');
    symlinkSync(link, link);

    expect(authorizeFileTarget(root, 'loop.png'))
      .toEqual({ ok: false, reason: 'Outside the workspace', kind: 'unresolvable', path: link });
  });

  it('declines a media link that resolves outside the root as outside', () => {
    const root = tempRoot();
    const outsideRoot = mkdtempSync(path.join(tmpdir(), 'janus-file-target-outside-'));
    try {
      const outside = path.join(outsideRoot, 'photo.png');
      writeFileSync(outside, Buffer.alloc(10));
      symlinkSync(outside, path.join(root, 'link.png'));

      expect(authorizeFileTarget(root, 'link.png'))
        .toEqual({ ok: false, reason: 'Outside the workspace', kind: 'outside' });
    } finally {
      rmSync(outsideRoot, { recursive: true, force: true });
    }
  });

  it('authorizes a missing media target instead of answering unresolvable', () => {
    const root = tempRoot();
    const target = path.join(realpathSync(root), 'missing.png');

    expect(authorizeFileTarget(root, 'missing.png')).toEqual({ ok: true, path: target });
  });

  it('declines a self-referencing link under a protected path as outside', () => {
    const root = tempRoot();
    const folder = path.join(root, '.git');
    mkdirSync(folder);
    const link = path.join(folder, 'loop.png');
    symlinkSync(link, link);

    expect(authorizeFileTarget(root, path.join('.git', 'loop.png')))
      .toEqual({ ok: false, reason: 'Outside the workspace', kind: 'outside' });
  });

  it('declines a self-referencing secret image link as outside', () => {
    const root = tempRoot();
    const link = path.join(root, '.env.png');
    symlinkSync(link, link);

    expect(authorizeFileTarget(root, '.env.png'))
      .toEqual({ ok: false, reason: 'Outside the workspace', kind: 'outside' });
  });

  it('declines an escaping requested path as outside', () => {
    const root = tempRoot();

    expect(authorizeFileTarget(root, path.join(root, '..', 'loop.png')))
      .toEqual({ ok: false, reason: 'Outside the workspace', kind: 'outside' });
  });

  it('declines a target under a removed root as outside', () => {
    const root = tempRoot();
    rmSync(root, { recursive: true, force: true });

    expect(authorizeFileTarget(root, 'loop.png'))
      .toEqual({ ok: false, reason: 'Outside the workspace', kind: 'outside' });
  });
});

describe('resolveAuthorizedFileTarget', () => {
  it('accepts an existing text file at its authorized path and reads that path', () => {
    const root = tempRoot();
    const target = path.join(root, 'notes.md');
    writeFileSync(target, 'hello');

    expect(resolveAuthorizedFileTarget(target)).toEqual({ ok: true, path: target, newFile: false });
    expect(reads).toEqual([target]);
  });

  it('refuses a non-text file at its authorized path as today', () => {
    const root = tempRoot();
    const target = path.join(root, 'bad.bin');
    writeFileSync(target, Buffer.from([0xff, 0xfe, 0xfd]));

    expect(resolveAuthorizedFileTarget(target)).toEqual({ ok: false, reason: 'Not a text file' });
  });

  it('answers a missing authorized path as a new file without creating it', () => {
    const root = tempRoot();
    const target = path.join(root, 'missing.txt');

    expect(resolveAuthorizedFileTarget(target)).toEqual({ ok: true, path: target, newFile: true });
    expect(existsSync(target)).toBe(false);
    expect(reads).toEqual([]);
  });
});

describe('resolveFileTarget unchanged after the authorization split', () => {
  it('refuses a non-text file as today', () => {
    const root = tempRoot();
    writeFileSync(path.join(root, 'bad.bin'), Buffer.from([0xff, 0xfe, 0xfd]));

    expect(resolveFileTarget(root, 'bad.bin')).toEqual({ ok: false, reason: 'Not a text file' });
  });

  it('refuses a directory as today', () => {
    const root = tempRoot();
    mkdirSync(path.join(root, 'folder'));

    expect(resolveFileTarget(root, 'folder')).toEqual({ ok: false, reason: 'Not a text file' });
  });

  it('refuses a secret path with the same reason as today', () => {
    const root = tempRoot();
    writeFileSync(path.join(root, '.env'), 'SECRET=1');

    expect(resolveFileTarget(root, '.env')).toEqual({ ok: false, reason: 'Secret file' });
  });

  it('refuses a protected path with the same reason as today', () => {
    const root = tempRoot();
    mkdirSync(path.join(root, '.git'));
    writeFileSync(path.join(root, '.git', 'config'), 'x');

    expect(resolveFileTarget(root, path.join('.git', 'config'))).toEqual({ ok: false, reason: 'Protected file' });
  });
});
