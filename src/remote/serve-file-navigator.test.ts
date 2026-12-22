import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import type * as fileSystemPromises from 'node:fs/promises';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { RemoteFileNavigators } from './serve-file-navigator.js';
import type { FileSystemPort, WatchHandle } from '../file-navigator/filesystem-port.js';
import type { ClientFrame, RemoteFilesystemArgumentsByOperation, ServerFrame } from './protocol-frames.js';
import { contentHash, SAVE_CONFLICT_ERROR } from '../editor/save-conflict.js';
import { readWorkspaceLines } from '../file-read/read.js';
import { FILE_READ_MAX_LIMIT } from '../file-read/command.js';
import { operationDescriptor } from './filesystem/operations.js';
import type * as grepModule from '../file-grep/grep.js';
import { grepWorkspace } from '../file-grep/grep.js';
import { OUTSIDE_ROOT_REASON } from '../file-navigator/file-operation-result.js';
import { webSearch } from '../web/search/search.js';
import { webFetch } from '../web/fetch/fetch.js';
import { runTts } from '../tts/run.js';

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof fileSystemPromises>();
  return { ...actual, readFile: vi.fn(actual.readFile) };
});

vi.mock('../file-grep/grep.js', async (importOriginal) => {
  const actual = await importOriginal<typeof grepModule>();
  return { ...actual, grepWorkspace: vi.fn(actual.grepWorkspace) };
});

vi.mock('../web/search/search.js', () => ({ webSearch: vi.fn() }));

vi.mock('../web/fetch/fetch.js', () => ({ webFetch: vi.fn() }));

vi.mock('../tts/run.js', () => ({ runTts: vi.fn() }));

type Request = Extract<ClientFrame, { type: 'filesystem-request' }>;

describe('RemoteFileNavigators', () => {
  let root: string;
  let frames: ServerFrame[];
  let files: RemoteFileNavigators;
  let outsideRoots: string[];

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'janus-remote-files-'));
    frames = [];
    outsideRoots = [];
    vi.mocked(grepWorkspace).mockClear();
    vi.mocked(readFile).mockClear();
    files = new RemoteFileNavigators((frame) => { frames.push(frame); }, root);
    files.open('files1');
  });

  afterEach(() => {
    files.dispose();
    rmSync(root, { recursive: true, force: true });
    for (const outside of outsideRoots) rmSync(outside, { recursive: true, force: true });
  });

  async function request(operation: Request['operation'], args: Request['args']): Promise<ServerFrame> {
    const id = `q${frames.length + 1}`;
    files.request({ type: 'filesystem-request', session: 'files1', request: id, operation, args });
    await vi.waitFor(() => expect(frames.some((frame) => frame.type === 'filesystem-reply' && frame.request === id)).toBe(true));
    return frames.find((frame) => frame.type === 'filesystem-reply' && frame.request === id)!;
  }

  // The frame decoder turns the wire's base64 edit text into plain text before the request is served.
  function edit(args: Record<string, unknown>): Promise<ServerFrame> {
    return request('edit-file', operationDescriptor('edit-file').decode(args));
  }

  function patch(args: Record<string, unknown>): Promise<ServerFrame> {
    return request('apply-patch', operationDescriptor('apply-patch').decode(args));
  }

  it('reads, lists, stats, searches, writes, and mutates inside the workspace', async () => {
    mkdirSync(path.join(root, 'src'));
    writeFileSync(path.join(root, 'src', 'a.txt'), 'héllo\nworld');

    expect(await request('read-directory', { path: 'src' })).toMatchObject({ result: [{ name: 'a.txt', dir: false }] });
    expect(await request('stat', { paths: ['src/a.txt'] })).toMatchObject({ result: { 'src/a.txt': expect.any(Object) } });
    expect(await request('search', {})).toMatchObject({ result: ['src/a.txt'] });
    expect(await request('search-text', {
      root: '', query: 'world', include: 'src/**', exclude: '', regex: false, matchCase: false, wholeWord: false,
    })).toMatchObject({ result: [{ path: 'src/a.txt', line: 2, match: 'world', start: 0, end: 5 }] });
    expect(await request('read-file', { path: 'src/a.txt' })).toMatchObject({ result: { content: Buffer.from('héllo\nworld').toString('base64') } });
    await request('write-file', { path: 'src/a.txt', content: Buffer.from('changed').toString('base64') });
    expect(readFileSync(path.join(root, 'src', 'a.txt'), 'utf8')).toBe('changed');
    await request('rename', { path: 'src/a.txt', name: 'b.txt' });
    await request('create-directory', { destination: 'src' });
    await request('move', { from: 'src/b.txt', to: '' });
    await request('delete', { path: 'b.txt' });
    expect(statSync(path.join(root, 'src', 'untitled')).isDirectory()).toBe(true);
  });

  // The source reports the exact byte count the near side compares with the editor ceiling, so an
  // oversized open can be refused before a `read-file` crosses the channel.
  it('stats a file one byte over the editor ceiling without reading its body', async () => {
    const oversized = 16 * 1024 * 1024 + 1;
    const target = path.join(root, 'oversized.txt');
    writeFileSync(target, '');
    truncateSync(target, oversized);
    vi.mocked(readFile).mockClear();

    expect(await request('stat', { paths: ['oversized.txt'] })).toMatchObject({
      result: { 'oversized.txt': { size: oversized } },
    });
    expect(readFile).not.toHaveBeenCalled();
  });

  it('checks a remote file precondition and leaves a stale write untouched', async () => {
    const target = path.join(root, 'notes.txt');
    writeFileSync(target, 'original');
    writeFileSync(target, 'changed remotely');

    const stale = await request('write-file', {
      path: 'notes.txt', content: Buffer.from('editor draft').toString('base64'),
      expectedHash: contentHash('original'),
    });

    expect(stale).toMatchObject({ result: { ok: false, reason: SAVE_CONFLICT_ERROR } });
    expect(readFileSync(target, 'utf8')).toBe('changed remotely');

    const overwrite = await request('write-file', {
      path: 'notes.txt', content: Buffer.from('editor draft').toString('base64'),
    });

    expect(overwrite).toMatchObject({ result: { ok: true } });
    expect(readFileSync(target, 'utf8')).toBe('editor draft');
  });

  it('runs a tool-text write in the far-side workspace only, creating nested parents', async () => {
    const reply = await request('write-file', {
      path: 'deep/nested/new.txt', content: Buffer.from('tool text\n').toString('base64'), policy: 'tool-text',
    });

    expect(reply).toMatchObject({ result: { ok: true } });
    expect(readFileSync(path.join(root, 'deep', 'nested', 'new.txt'), 'utf8')).toBe('tool text\n');
    expect(readdirSync(path.join(root, 'deep', 'nested'))).toEqual(['new.txt']);
    expect(readdirSync(root)).toEqual(['deep']);
  });

  it('refuses a secret path and invalid UTF-8 for a tool-text write on the far side', async () => {
    const secret = await request('write-file', {
      path: '.env', content: Buffer.from('KEY=1').toString('base64'), policy: 'tool-text',
    });
    expect(secret).toMatchObject({ result: { ok: false } });
    expect(existsSync(path.join(root, '.env'))).toBe(false);

    const binary = await request('write-file', {
      path: 'bad.txt', content: Buffer.from([0xff, 0xfe, 0x00]).toString('base64'), policy: 'tool-text',
    });
    expect(binary).toMatchObject({ result: { ok: false } });
    expect(readdirSync(root)).toEqual([]);
  });

  it('runs an edit in the far-side workspace only, with no cache entry or temporary file', async () => {
    const local = mkdtempSync(path.join(tmpdir(), 'janus-local-'));
    writeFileSync(path.join(local, 'notes.txt'), 'alpha beta');
    writeFileSync(path.join(root, 'notes.txt'), 'alpha beta');

    const reply = await edit({
      path: 'notes.txt', oldString: Buffer.from('beta').toString('base64'),
      newString: Buffer.from('gamma').toString('base64'), replaceAll: false,
    });

    expect(reply).toMatchObject({ result: { ok: true, value: { replacements: 1 } } });
    expect(readFileSync(path.join(root, 'notes.txt'), 'utf8')).toBe('alpha gamma');
    expect(readFileSync(path.join(local, 'notes.txt'), 'utf8')).toBe('alpha beta');
    expect(readdirSync(root)).toEqual(['notes.txt']);
    expect(readdirSync(local)).toEqual(['notes.txt']);
    rmSync(local, { recursive: true, force: true });
  });

  it('removes a leading byte order mark when a far-side edit names it', async () => {
    const bom = String.fromCodePoint(0xFE_FF);
    writeFileSync(path.join(root, 'bom.txt'), `${bom}hello\n`);

    const reply = await edit({
      path: 'bom.txt', oldString: Buffer.from(`${bom}hello`).toString('base64'),
      newString: Buffer.from('hello').toString('base64'), replaceAll: false,
    });

    expect(reply).toMatchObject({ result: { ok: true, value: { replacements: 1 } } });
    expect(readFileSync(path.join(root, 'bom.txt'), 'utf8')).toBe('hello\n');
  });

  it('refuses an escaping or secret edit path on the far side', async () => {
    writeFileSync(path.join(root, '.env'), 'KEY=1');
    const args = { oldString: Buffer.from('KEY').toString('base64'), newString: '', replaceAll: false };

    expect(await edit({ path: '../outside.txt', ...args })).toMatchObject({ result: { ok: false, reason: expect.any(String) } });
    expect(await edit({ path: '.env', ...args })).toMatchObject({ result: { ok: false, reason: expect.any(String) } });
    expect(readFileSync(path.join(root, '.env'), 'utf8')).toBe('KEY=1');
  });

  it('applies a patch in the far-side workspace only', async () => {
    const reply = await patch({ patchText: Buffer.from('*** Add File: a.md\n+hi\n*** End Patch').toString('base64') });

    expect(reply).toMatchObject({ result: { text: 'Patched 1 file:\nA a.md' } });
    expect(readFileSync(path.join(root, 'a.md'), 'utf8')).toBe('hi\n');
  });

  it('answers an escaping patch section with the runner failure text, not an error', async () => {
    const reply = await patch({ patchText: Buffer.from('*** Delete File: ../outside.txt').toString('base64') });

    expect(reply).toMatchObject({
      result: { text: 'Patch failed at section 1 (Delete File: ../outside.txt): Outside the workspace. No files were changed.' },
    });
    expect(reply).not.toHaveProperty('error');
    expect(existsSync(path.join(tmpdir(), 'outside.txt'))).toBe(false);
  });

  it('refuses tool writes and edits under .git and .janissary on the far side while reads and editor saves still work', async () => {
    mkdirSync(path.join(root, '.git'));
    mkdirSync(path.join(root, '.janissary'));
    const roles = path.join(root, '.janissary', 'roles.json');
    writeFileSync(roles, '{"roles":[]}');

    const hook = await request('write-file', {
      path: '.git/hooks/pre-commit', content: Buffer.from('#!/bin/sh\n').toString('base64'), policy: 'tool-text',
    });
    expect(hook).toMatchObject({ result: { ok: false, reason: 'Protected file' } });
    expect(existsSync(path.join(root, '.git', 'hooks'))).toBe(false);

    const edited = await edit({
      path: '.janissary/roles.json', oldString: Buffer.from('[]').toString('base64'),
      newString: Buffer.from('["granted"]').toString('base64'), replaceAll: false,
    });
    expect(edited).toMatchObject({ result: { ok: false, reason: 'Protected file' } });
    expect(readFileSync(roles, 'utf8')).toBe('{"roles":[]}');

    expect(await request('read-lines', { path: '.janissary/roles.json' })).toMatchObject({
      result: { text: readWorkspaceLines(root, { path: '.janissary/roles.json', offset: 1, limit: FILE_READ_MAX_LIMIT }) },
    });
    expect(await request('write-file', {
      path: '.janissary/roles.json', content: Buffer.from('{"roles":["saved"]}').toString('base64'),
    })).toMatchObject({ result: { ok: true } });
    expect(readFileSync(roles, 'utf8')).toBe('{"roles":["saved"]}');
  });

  it('refuses an ambiguous edit unless replaceAll is set', async () => {
    writeFileSync(path.join(root, 'twice.txt'), 'x y x');
    const args = { path: 'twice.txt', oldString: Buffer.from('x').toString('base64'), newString: Buffer.from('z').toString('base64') };

    expect(await edit({ ...args, replaceAll: false })).toMatchObject({ result: { ok: false, reason: expect.stringContaining('Multiple matches') } });
    expect(readFileSync(path.join(root, 'twice.txt'), 'utf8')).toBe('x y x');
    expect(await edit({ ...args, replaceAll: true })).toMatchObject({ result: { ok: true, value: { replacements: 2 } } });
    expect(readFileSync(path.join(root, 'twice.txt'), 'utf8')).toBe('z y z');
  });

  it('refuses a directory symlink that resolves outside the workspace', async () => {
    const outside = mkdtempSync(path.join(tmpdir(), 'janus-remote-outside-'));
    try {
      writeFileSync(path.join(outside, 'secret.txt'), 'outside data');
      symlinkSync(outside, path.join(root, 'linked'), 'dir');

      const reply = await request('read-directory', { path: 'linked' });

      expect(reply).toMatchObject({ error: expect.stringContaining('outside this file navigator') });
      expect(reply).not.toHaveProperty('result');
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it('refuses a missing child below a symlink that resolves outside the workspace', async () => {
    const outside = mkdtempSync(path.join(tmpdir(), 'janus-remote-outside-'));
    try {
      symlinkSync(outside, path.join(root, 'linked'), 'dir');

      const reply = await request('read-directory', { path: 'linked/not-created' });

      expect(reply).toMatchObject({ error: expect.stringContaining('outside this file navigator') });
      expect(reply).not.toHaveProperty('result');
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it('round-trips binary remote file writes and leaves a directory intact when replacement fails', async () => {
    const binary = Uint8Array.from([0, 255, 128, 10]);
    expect(await request('write-file', { path: 'binary.bin', content: Buffer.from(binary).toString('base64') }))
      .toMatchObject({ result: { ok: true } });
    expect(readFileSync(path.join(root, 'binary.bin'))).toEqual(Buffer.from(binary));
    mkdirSync(path.join(root, 'blocked'));
    expect(await request('write-file', {
      path: 'blocked', content: Buffer.from('replacement').toString('base64'),
    })).toMatchObject({ result: { ok: false } });
    expect(statSync(path.join(root, 'blocked')).isDirectory()).toBe(true);
    expect(readdirSync(root).toSorted((left, right) => left.localeCompare(right)))
      .toEqual(['binary.bin', 'blocked']);
  });

  it('refuses a move onto an existing file unless the request carries overwrite', async () => {
    mkdirSync(path.join(root, 'dest'));
    writeFileSync(path.join(root, 'a.txt'), 'new');
    writeFileSync(path.join(root, 'dest', 'a.txt'), 'old');

    expect(await request('move', { from: 'a.txt', to: 'dest' })).toMatchObject({ result: { conflictPaths: ['a.txt'] } });
    expect(readFileSync(path.join(root, 'a.txt'), 'utf8')).toBe('new');
    expect(readFileSync(path.join(root, 'dest', 'a.txt'), 'utf8')).toBe('old');

    expect(await request('move', { from: 'a.txt', to: 'dest', overwrite: true }))
      .toMatchObject({ result: { ok: true, value: { from: 'a.txt', to: 'dest/a.txt' } } });
    expect(existsSync(path.join(root, 'a.txt'))).toBe(false);
    expect(readFileSync(path.join(root, 'dest', 'a.txt'), 'utf8')).toBe('new');
  });

  it('refuses a remote rename onto an existing entry until overwrite is confirmed', async () => {
    writeFileSync(path.join(root, 'a.txt'), 'source');
    writeFileSync(path.join(root, 'b.txt'), 'destination');
    expect(await request('rename', { path: 'a.txt', name: 'b.txt' })).toMatchObject({ result: { conflict: true } });
    expect(readFileSync(path.join(root, 'a.txt'), 'utf8')).toBe('source');
    expect(readFileSync(path.join(root, 'b.txt'), 'utf8')).toBe('destination');
    expect(await request('rename', { path: 'a.txt', name: 'b.txt', overwrite: true })).toMatchObject({
      result: { ok: true },
    });
    expect(readFileSync(path.join(root, 'b.txt'), 'utf8')).toBe('source');
  });

  it('reads numbered lines from a workspace file as the reader formats them', async () => {
    const lines = Array.from({ length: 30 }, (_, index) => `line ${index + 1}`).join('\n');
    writeFileSync(path.join(root, 'notes.txt'), lines);

    expect(await request('read-lines', { path: 'notes.txt', offset: 1, limit: 30 }))
      .toMatchObject({ result: { text: readWorkspaceLines(root, { path: 'notes.txt', offset: 1, limit: 30 }) } });
    const windowed = readWorkspaceLines(root, { path: 'notes.txt', offset: 5, limit: 3 });
    expect(windowed).toContain('line 7');
    expect(windowed).not.toContain('line 8');
    expect(windowed).toContain('(showing lines 5-7 of 30; continue with --offset 8)');
    expect(await request('read-lines', { path: 'notes.txt', offset: 5, limit: 3 })).toMatchObject({ result: { text: windowed } });
  });

  it('defaults read-lines to the first line and the parser limit', async () => {
    writeFileSync(path.join(root, 'notes.txt'), 'alpha\nbeta');

    expect(await request('read-lines', { path: 'notes.txt' })).toMatchObject({
      result: { text: readWorkspaceLines(root, { path: 'notes.txt', offset: 1, limit: FILE_READ_MAX_LIMIT }) },
    });
  });

  it('answers read-lines reader failures as successful replies', async () => {
    writeFileSync(path.join(root, '.env'), 'TOKEN=secret');

    expect(await request('read-lines', { path: '.env' })).toMatchObject({ result: { text: 'Secret file: .env.' } });
    expect(await request('read-lines', { path: 'missing.txt' })).toMatchObject({ result: { text: 'File not found: missing.txt.' } });
    expect(await request('read-lines', { path: '' })).toMatchObject({ result: { text: 'Is a directory: .' } });
  });

  it('globs the far-side workspace and treats an empty dir as the root', async () => {
    mkdirSync(path.join(root, 'src'));
    writeFileSync(path.join(root, 'b.txt'), 'b');
    writeFileSync(path.join(root, 'src', 'a.txt'), 'a');
    writeFileSync(path.join(root, 'src', 'c.ts'), 'c');

    expect(await request('glob-paths', { pattern: '**/*.txt' })).toMatchObject({ result: { text: 'b.txt\nsrc/a.txt' } });
    expect(await request('glob-paths', { pattern: '**/*.txt', dir: '' })).toMatchObject({ result: { text: 'b.txt\nsrc/a.txt' } });
  });

  it('refuses a glob-paths dir that escapes the workspace as an error', async () => {
    const reply = await request('glob-paths', { pattern: '*', dir: '../x' });

    expect(reply).toMatchObject({ error: expect.stringContaining('outside this file navigator') });
    expect(reply).not.toHaveProperty('result');
  });

  it('refuses a glob-paths dir of . or the absolute root as an error, leaving the root to an empty dir', async () => {
    for (const dir of ['.', root]) {
      const reply = await request('glob-paths', { pattern: '*', dir });

      expect(reply).toMatchObject({ error: expect.stringContaining('outside this file navigator') });
      expect(reply).not.toHaveProperty('result');
    }
  });

  it('answers a missing or secret glob-paths dir as a successful reply', async () => {
    mkdirSync(path.join(root, '.aws'));
    writeFileSync(path.join(root, '.aws', 'credentials'), 'key');

    expect(await request('glob-paths', { pattern: '*', dir: 'missing' })).toMatchObject({ result: { text: 'Directory not found: missing.' } });
    expect(await request('glob-paths', { pattern: '*', dir: '.aws' })).toMatchObject({ result: { text: '(no matches)' } });
  });

  describe('grep-files', () => {
    function args(overrides: Partial<RemoteFilesystemArgumentsByOperation['grep-files']> = {}) {
      return {
        pattern: 'TODO', include: '', exclude: '',
        literal: false, word: false, caseSensitive: false, limit: 100, ...overrides,
      };
    }

    function writeFixture(): void {
      mkdirSync(path.join(root, 'src', 'nested'), { recursive: true });
      writeFileSync(path.join(root, 'b.txt'), 'TODO at root');
      writeFileSync(path.join(root, 'src', 'a.txt'), 'TODO in src');
      writeFileSync(path.join(root, 'src', 'nested', 'c.txt'), 'TODO deep');
    }

    function outsideDirectory(): string {
      const outside = mkdtempSync(path.join(tmpdir(), 'janus-remote-outside-'));
      outsideRoots.push(outside);
      writeFileSync(path.join(outside, 'outside.txt'), 'TODO outside');
      return outside;
    }

    function linkOutside(name: string, outside = outsideDirectory()): string {
      symlinkSync(outside, path.join(root, name));
      return outside;
    }

    function regexMessage(pattern: string): string {
      try {
        new RegExp(pattern, 'i');
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      }
      throw new Error(`Expected a malformed regular expression: ${pattern}`);
    }

    function expectText(reply: ServerFrame, text: string): void {
      expect(reply).toMatchObject({ result: { text } });
      expect(reply).not.toHaveProperty('error');
    }

    function expectOutsideRefusal(reply: ServerFrame): void {
      expect(reply).toEqual({
        type: 'filesystem-reply', session: 'files1', request: expect.any(String), error: OUTSIDE_ROOT_REASON,
      });
    }

    it('greps the root for an omitted path and keeps rows workspace-relative', async () => {
      writeFixture();

      expectText(await request('grep-files', args()), [
        'b.txt:1: TODO at root',
        'src/a.txt:1: TODO in src',
        'src/nested/c.txt:1: TODO deep',
      ].join('\n'));
    });

    it('treats an empty path as the root', async () => {
      writeFixture();

      expectText(await request('grep-files', args({ path: '' })), [
        'b.txt:1: TODO at root',
        'src/a.txt:1: TODO in src',
        'src/nested/c.txt:1: TODO deep',
      ].join('\n'));
    });

    it('prefixes rows for a nested directory with the path relative to the workspace root', async () => {
      writeFixture();

      expectText(await request('grep-files', args({ path: 'src' })),
        'src/a.txt:1: TODO in src\nsrc/nested/c.txt:1: TODO deep');
    });

    it('searches only a named file, excluding its siblings', async () => {
      writeFixture();

      expectText(await request('grep-files', args({ path: 'src/a.txt' })), 'src/a.txt:1: TODO in src');
    });

    it('answers no matches as successful text', async () => {
      writeFixture();

      expectText(await request('grep-files', args({ pattern: 'absent' })), '(no matches)');
    });

    it('answers a missing path as successful text', async () => {
      expectText(await request('grep-files', args({ path: 'missing' })), 'Path not found: missing.');
    });

    it('answers a contained secret as no matches without reading its contents', async () => {
      mkdirSync(path.join(root, '.aws'));
      writeFileSync(path.join(root, '.aws', 'credentials'), 'AWS_SECRET=hidden');

      expectText(await request('grep-files', args({ path: '.aws' })), '(no matches)');
      expect(vi.mocked(grepWorkspace)).toHaveBeenCalledOnce();
      expect(vi.mocked(readFile)).not.toHaveBeenCalled();
    });

    it('refuses a parent escape before running grep', async () => {
      expectOutsideRefusal(await request('grep-files', args({ path: '../x' })));
      expect(vi.mocked(grepWorkspace)).not.toHaveBeenCalled();
      expect(vi.mocked(readFile)).not.toHaveBeenCalled();
    });

    it('refuses an ordinary link resolving outside the workspace before running grep', async () => {
      linkOutside('outlink');

      expectOutsideRefusal(await request('grep-files', args({ path: 'outlink' })));
      expect(vi.mocked(grepWorkspace)).not.toHaveBeenCalled();
      expect(vi.mocked(readFile)).not.toHaveBeenCalled();
    });

    it('refuses a literal dot or the absolute root as an error', async () => {
      for (const requested of ['.', root]) {
        expectOutsideRefusal(await request('grep-files', args({ path: requested })));
      }
      expect(vi.mocked(grepWorkspace)).not.toHaveBeenCalled();
      expect(vi.mocked(readFile)).not.toHaveBeenCalled();
    });

    it('refuses an outside absolute path before running grep', async () => {
      const outside = outsideDirectory();

      expectOutsideRefusal(await request('grep-files', args({ path: outside })));
      expect(vi.mocked(grepWorkspace)).not.toHaveBeenCalled();
      expect(vi.mocked(readFile)).not.toHaveBeenCalled();
    });

    it('answers a contained absolute child with the workspace outside-the-workspace text', async () => {
      writeFixture();
      const child = path.join(root, 'src');

      expectText(await request('grep-files', args({ path: child })), `Outside the workspace: ${child}.`);
      expect(vi.mocked(grepWorkspace)).toHaveBeenCalledOnce();
      expect(vi.mocked(readFile)).not.toHaveBeenCalled();
    });

    it('refuses a secret spelling resolving through an outside link', async () => {
      linkOutside('.aws');

      expectOutsideRefusal(await request('grep-files', args({ path: '.aws' })));
      expect(vi.mocked(grepWorkspace)).not.toHaveBeenCalled();
      expect(vi.mocked(readFile)).not.toHaveBeenCalled();
    });

    it('reports a malformed regex before a contained secret', async () => {
      mkdirSync(path.join(root, '.aws'));
      writeFileSync(path.join(root, '.aws', 'credentials'), 'AWS_SECRET=hidden');

      expectText(await request('grep-files', args({ pattern: '[unclosed(', path: '.aws' })),
        `${regexMessage('[unclosed(')}\nUse --literal to search for the text as typed.`);
      expect(vi.mocked(grepWorkspace)).toHaveBeenCalledOnce();
      expect(vi.mocked(readFile)).not.toHaveBeenCalled();
    });

    it('reports an empty-matching regex before a missing path', async () => {
      expectText(await request('grep-files', args({ pattern: 'x*', path: 'missing' })),
        'Pattern matches empty text, so it would match every line: x*.');
      expect(vi.mocked(grepWorkspace)).toHaveBeenCalledOnce();
      expect(vi.mocked(readFile)).not.toHaveBeenCalled();
    });

    it('refuses an outside-resolving link before a malformed regex reaches the workspace', async () => {
      linkOutside('outlink');

      expectOutsideRefusal(await request('grep-files', args({ pattern: '[unclosed(', path: 'outlink' })));
      expect(vi.mocked(grepWorkspace)).not.toHaveBeenCalled();
      expect(vi.mocked(readFile)).not.toHaveBeenCalled();
    });

    it('refuses an outside-resolving secret spelling before an empty-matching regex reaches the workspace', async () => {
      linkOutside('.aws');

      expectOutsideRefusal(await request('grep-files', args({ pattern: 'x*', path: '.aws' })));
      expect(vi.mocked(grepWorkspace)).not.toHaveBeenCalled();
      expect(vi.mocked(readFile)).not.toHaveBeenCalled();
    });
  });

  it.each([
    ['read-file', { path: '../outside' }],
    ['read-lines', { path: '../outside' }],
    ['watch', { path: '../outside' }],
    ['read-directory', { path: '../outside' }],
    ['stat', { paths: ['../outside'] }],
    ['git-commit', { message: 'x', paths: [], root: '../outside' }],
  ] as const)('refuses escaping paths as an error for %s, which has no failure channel', async (operation, args) => {
    const reply = await request(operation, args);
    expect(reply).toMatchObject({ error: expect.stringContaining('outside this file navigator') });
    expect(reply).not.toHaveProperty('result');
  });

  it.each([
    ['write-file', { path: '../outside', content: '' }],
    ['move', { from: '../outside', to: '' }],
    ['delete', { path: '../outside' }],
    ['rename', { path: '../outside', name: 'x' }],
    ['create-file', { destination: '../outside' }],
    ['create-directory', { destination: '../outside' }],
  ] as const)('refuses escaping paths as a failure result for %s', async (operation, args) => {
    const reply = await request(operation, args);
    expect(reply).toMatchObject({
      result: { ok: false, reason: expect.stringContaining('outside this file navigator') },
    });
    expect(reply).not.toHaveProperty('error');
  });

  it.each([
    ['move-many', { sources: ['../outside'], destination: '' }, ['../outside', '']],
    ['delete-many', { paths: ['../outside'] }, ['../outside']],
    ['paste', { sources: [path.join(tmpdir(), 'outside')], destination: '', mode: 'copy' }, [path.join(tmpdir(), 'outside'), '']],
  ] as const)('refuses escaping paths as a batch report for %s', async (operation, args, attempted) => {
    const reply = await request(operation, args);

    expect(reply).toMatchObject({
      result: {
        total: attempted.length,
        failedPaths: [...attempted],
        mutated: false,
        failureReasons: Object.fromEntries(attempted.map((item) => [
          item, expect.stringContaining('outside this file navigator'),
        ])),
      },
    });
    expect(reply).not.toHaveProperty('error');
  });

  it('refuses an escaping replay as a result carrying the stacks back untouched', async () => {
    const undoStack = [{ entries: [{ from: '../outside', to: 'inside' }] }];
    const reply = await request('replay', {
      undoStack, redoStack: [], direction: 'undo', overwrite: false, skipConflicts: false,
    });

    expect(reply).toMatchObject({
      result: {
        result: { failedPaths: ['../outside', 'inside'], mutated: false },
        undoStack, redoStack: [], mutated: false,
      },
    });
    expect(reply).not.toHaveProperty('error');
  });

  it('names every path of a refused batch, not only the escaping one', async () => {
    writeFileSync(path.join(root, 'inside.txt'), 'keep');

    const reply = await request('delete-many', { paths: ['inside.txt', '../outside'] });

    expect(reply).toMatchObject({
      result: { total: 2, failedPaths: ['inside.txt', '../outside'], mutated: false },
    });
    expect(readFileSync(path.join(root, 'inside.txt'), 'utf8')).toBe('keep');
  });

  it('runs nothing at all when a paste source escapes but the destination is inside', async () => {
    mkdirSync(path.join(root, 'dest'));

    const reply = await request('paste', {
      sources: [path.join(tmpdir(), 'outside')], destination: 'dest', mode: 'copy',
    });

    expect(reply).toMatchObject({ result: { mutated: false, pairs: [] } });
    expect(existsSync(path.join(root, 'dest', 'outside'))).toBe(false);
  });

  it('scopes a sub-rooted navigator\'s whole-tree commit to its own subtree, not the workspace root', async () => {
    const commit = vi.fn().mockResolvedValue({ committed: false });
    const fake = { commit } as unknown as FileSystemPort;
    const holder = new RemoteFileNavigators((frame) => { frames.push(frame); }, root, fake);
    holder.open('files2');

    holder.request({
      type: 'filesystem-request', session: 'files2', request: 'q1',
      operation: 'git-commit', args: { message: 'commit: 2 files', paths: [], root: 'src' },
    });
    await vi.waitFor(() => expect(commit).toHaveBeenCalled());

    expect(commit).toHaveBeenCalledWith(path.join(root, 'src'), 'commit: 2 files', []);
    holder.dispose();
  });

  it('reads the change set of the workspace the session provisioned, with the files to expand', async () => {
    const changeSet = vi.fn().mockResolvedValue({ kind: 'files', files: [{ path: 'src/a.txt' }] });
    const fake = { changeSet } as unknown as FileSystemPort;
    const holder = new RemoteFileNavigators((frame) => { frames.push(frame); }, root, fake);
    holder.open('files2');

    holder.request({
      type: 'filesystem-request', session: 'files2', request: 'q1',
      operation: 'change-set', args: { fullFiles: ['src/a.txt'], source: 'commit' },
    });
    await vi.waitFor(() => expect(changeSet).toHaveBeenCalled());

    // The one workspace the peer provisioned, so the port is asked for the session's own root and
    // nothing else — there is no path to contain.
    expect(changeSet).toHaveBeenCalledWith(root, ['src/a.txt'], 'commit');
    expect(frames.find((frame) => frame.type === 'filesystem-reply' && frame.request === 'q1'))
      .toMatchObject({ result: { kind: 'files', files: [{ path: 'src/a.txt' }] } });
    holder.dispose();
  });

  it('stops every watcher on close and dispose', async () => {
    const stop = vi.fn();
    const fake = {
      watch: vi.fn((): WatchHandle => ({ stop })),
    } as unknown as FileSystemPort;
    const holder = new RemoteFileNavigators((frame) => { frames.push(frame); }, root, fake);
    holder.open('files2');
    holder.request({ type: 'filesystem-request', session: 'files2', request: 'watch', operation: 'watch', args: { path: '' } });
    await vi.waitFor(() => expect(fake.watch).toHaveBeenCalled());
    holder.dispose();
    expect(stop).toHaveBeenCalledOnce();
  });

  // The `request` helper above is bound to the suite's own navigator, so this one is bound to
  // whichever navigator and session a test hands it.
  async function replyOn(
    holder: RemoteFileNavigators, session: string, operation: Request['operation'], args: Request['args'],
  ): Promise<ServerFrame> {
    const id = `r${frames.length + 1}-${operation}`;
    holder.request({ type: 'filesystem-request', session, request: id, operation, args });
    await vi.waitFor(() => expect(frames.some((frame) => frame.type === 'filesystem-reply' && frame.request === id)).toBe(true));
    return frames.find((frame) => frame.type === 'filesystem-reply' && frame.request === id)!;
  }

  function overPort(port: unknown, session = 'files2'): RemoteFileNavigators {
    const holder = new RemoteFileNavigators((frame) => { frames.push(frame); }, root, port as FileSystemPort);
    holder.open(session);
    return holder;
  }

  describe('the session it was asked about', () => {
    it('refuses a request for a session it never opened, without running the operation', () => {
      const readDirectory = vi.fn();
      files.request({
        type: 'filesystem-request', session: 'ghost', request: 'q1', operation: 'read-directory', args: { path: '' },
      });
      expect(frames).toEqual([{
        type: 'filesystem-reply', session: 'ghost', request: 'q1',
        error: 'The remote file navigator session is not open.',
      }]);
      expect(readDirectory).not.toHaveBeenCalled();
    });

    it('serves a session rooted in a sibling clone under the workspace base', async () => {
      const base = mkdtempSync(path.join(tmpdir(), 'janus-remote-files-base-'));
      outsideRoots.push(base);
      const entry = path.join(base, 'entry-clone');
      const child = path.join(base, 'run-clone');
      mkdirSync(entry);
      mkdirSync(path.join(child, 'src'), { recursive: true });
      writeFileSync(path.join(child, 'src', 'child.txt'), 'child');
      writeFileSync(path.join(entry, 'entry.txt'), 'entry');
      const holder = new RemoteFileNavigators((frame) => { frames.push(frame); }, entry, undefined, {}, base);
      holder.open('child-files', child);

      expect(await replyOn(holder, 'child-files', 'read-directory', { path: 'src' }))
        .toMatchObject({ result: [{ name: 'child.txt', dir: false }] });
      expect(await replyOn(holder, 'child-files', 'read-directory', { path: '' }))
        .toMatchObject({ result: expect.arrayContaining([{ name: 'src', dir: true }]) });
      holder.dispose();
    });

    it('opens no session for a root outside the workspace base', async () => {
      const base = mkdtempSync(path.join(tmpdir(), 'janus-remote-files-base-'));
      outsideRoots.push(base);
      const entry = path.join(base, 'entry-clone');
      mkdirSync(entry);
      const holder = new RemoteFileNavigators((frame) => { frames.push(frame); }, entry, undefined, {}, base);
      holder.open('outside-files', root);

      expect(await replyOn(holder, 'outside-files', 'read-directory', { path: '' }))
        .toMatchObject({ error: 'The remote file navigator session is not open.' });
      holder.dispose();
    });

    it('closes a session once, and a second close of the same session answers nothing', () => {
      files.close('files1');
      files.close('files1');
      files.request({
        type: 'filesystem-request', session: 'files1', request: 'q1', operation: 'read-directory', args: { path: '' },
      });
      expect(frames).toEqual([{
        type: 'filesystem-reply', session: 'files1', request: 'q1',
        error: 'The remote file navigator session is not open.',
      }]);
    });
  });

  describe('an operation that fails', () => {
    it('answers as an error when the operation throws before it returns', async () => {
      const holder = overPort({
        readDirectory: vi.fn(() => { throw new Error('the tree is on fire'); }),
      });
      expect(await replyOn(holder, 'files2', 'read-directory', { path: 'src' }))
        .toEqual({ type: 'filesystem-reply', session: 'files2', request: expect.any(String), error: 'the tree is on fire' });
      holder.dispose();
    });

    it('answers as an error when the operation rejects', async () => {
      const holder = overPort({
        readFile: vi.fn(() => Promise.reject(new Error('the file is gone'))),
      });
      const reply = await replyOn(holder, 'files2', 'read-file', { path: 'src/a.txt' });
      expect(reply).toMatchObject({ error: 'the file is gone' });
      expect(reply).not.toHaveProperty('result');
      holder.dispose();
    });
  });

  describe('watching', () => {
    it('watches a path once, so a second watch of the same path runs nothing', async () => {
      const fake = { watch: vi.fn((): WatchHandle => ({ stop: vi.fn() })) };
      const holder = overPort(fake);
      expect(await replyOn(holder, 'files2', 'watch', { path: 'src' })).toMatchObject({ result: {} });
      expect(await replyOn(holder, 'files2', 'watch', { path: 'src' })).toMatchObject({ result: {} });
      expect(fake.watch).toHaveBeenCalledOnce();
      holder.dispose();
    });

    it('emits a filesystem-event naming the session and path that changed', async () => {
      let changed: (() => void) | undefined;
      const fake = {
        watch: vi.fn((_root: string, _relPath: string, onChange: () => void): WatchHandle => {
          changed = onChange;
          return { stop: vi.fn() };
        }),
      };
      const holder = overPort(fake);
      await replyOn(holder, 'files2', 'watch', { path: 'src' });
      changed!();
      expect(frames).toContainEqual({ type: 'filesystem-event', session: 'files2', path: 'src' });
      holder.dispose();
    });

    it('stores an asynchronous watch handle, and stops it on close', async () => {
      const stop = vi.fn();
      const fake = { watch: vi.fn(async (): Promise<WatchHandle> => ({ stop })) };
      const holder = overPort(fake);
      expect(await replyOn(holder, 'files2', 'watch', { path: 'src' })).toMatchObject({ result: {} });
      holder.close('files2');
      expect(stop).toHaveBeenCalledOnce();
    });
  });

  describe('unwatching', () => {
    it('stops and forgets a watched path, and tolerates one that was never watched', async () => {
      const stop = vi.fn();
      const fake = { watch: vi.fn((): WatchHandle => ({ stop })) };
      const holder = overPort(fake);
      await replyOn(holder, 'files2', 'watch', { path: 'src' });
      expect(await replyOn(holder, 'files2', 'unwatch', { path: 'src' })).toMatchObject({ result: {} });
      expect(stop).toHaveBeenCalledOnce();
      expect(await replyOn(holder, 'files2', 'unwatch', { path: 'never' })).toMatchObject({ result: {} });
      holder.dispose();
    });

    it('keeps a session\'s watchers when the same session is opened again', async () => {
      const stop = vi.fn();
      const fake = { watch: vi.fn((): WatchHandle => ({ stop })) };
      const holder = overPort(fake);
      await replyOn(holder, 'files2', 'watch', { path: 'src' });
      holder.open('files2');
      holder.dispose();
      expect(fake.watch).toHaveBeenCalledOnce();
      expect(stop).toHaveBeenCalledOnce();
    });
  });

  describe('the git metadata it reports', () => {
    it('answers with what the port hands back for the root', async () => {
      const metadata = { statuses: [['src/a.txt', 'modified']], branch: 'main', githubUrl: 'https://github.com/owner/repo' };
      const gitMetadata = vi.fn((_root: string, onResult: (value: unknown) => void) => { onResult(metadata); });
      const holder = overPort({ gitMetadata });
      expect(await replyOn(holder, 'files2', 'git', {}))
        .toMatchObject({ result: { branch: 'main', githubUrl: 'https://github.com/owner/repo' } });
      expect(gitMetadata).toHaveBeenCalledWith(root, expect.any(Function));
      holder.dispose();
    });
  });

  describe('the sources a paste names', () => {
    it('takes a relative source as it is and resolves an absolute one against the root', async () => {
      mkdirSync(path.join(root, 'src'));
      mkdirSync(path.join(root, 'dest'));
      writeFileSync(path.join(root, 'src', 'a.txt'), 'a');
      writeFileSync(path.join(root, 'src', 'b.txt'), 'b');

      const reply = await request('paste', {
        sources: ['src/a.txt', path.join(root, 'src', 'b.txt')], destination: 'dest', mode: 'copy',
      });

      expect(reply).toMatchObject({ result: { mutated: true, pairs: expect.any(Array) } });
      expect(readFileSync(path.join(root, 'dest', 'a.txt'), 'utf8')).toBe('a');
      expect(readFileSync(path.join(root, 'dest', 'b.txt'), 'utf8')).toBe('b');
    });
  });

  describe('a typed web search', () => {
    const command = { query: 'vitest 2026', numResults: 5, maxChars: 2000, depth: 'advanced', provider: 'tavily' } as const;

    beforeEach(() => {
      vi.mocked(webSearch).mockReset();
    });

    it('runs the search with the tokens it was given and answers its text', async () => {
      vi.mocked(webSearch).mockResolvedValue('1. [Vitest](https://vitest.dev)');
      const tokens = { tavily: 'tvly-key' };
      const holder = new RemoteFileNavigators((frame) => { frames.push(frame); }, root, undefined, tokens);
      holder.open('files2');

      const reply = await replyOn(holder, 'files2', 'web-search', command);

      expect(reply).toEqual({
        type: 'filesystem-reply', session: 'files2', request: expect.any(String),
        result: { text: '1. [Vitest](https://vitest.dev)' },
      });
      expect(webSearch).toHaveBeenCalledOnce();
      expect(webSearch).toHaveBeenCalledWith(command, { tokens, fetch: globalThis.fetch });
      const deps = vi.mocked(webSearch).mock.calls[0][1];
      expect(Object.hasOwn(deps, 'signal')).toBe(false);
      expect(Object.hasOwn(deps, 'reportDisabled')).toBe(false);
      holder.dispose();
    });

    it('passes an empty token set when the navigator was built without one', async () => {
      vi.mocked(webSearch).mockResolvedValue('No results for "vitest 2026".');

      expect(await request('web-search', command)).toMatchObject({ result: { text: 'No results for "vitest 2026".' } });
      expect(webSearch).toHaveBeenCalledWith(command, { tokens: {}, fetch: globalThis.fetch });
    });

    it('answers a rejected search as an error reply', async () => {
      vi.mocked(webSearch).mockRejectedValue(new Error('the web is closed'));
      const holder = overPort({});

      const reply = await replyOn(holder, 'files2', 'web-search', command);

      expect(reply).toMatchObject({ error: 'the web is closed' });
      expect(reply).not.toHaveProperty('result');
      holder.dispose();
    });
  });

  describe('a tts request', () => {
    const command = { kind: 'text', text: 'Hello from the remote', provider: 'auto', play: false } as const;

    beforeEach(() => {
      vi.mocked(runTts).mockReset();
    });

    it('runs the render in the session root with the tokens it was given and answers its line', async () => {
      const base = mkdtempSync(path.join(tmpdir(), 'janus-remote-files-base-'));
      outsideRoots.push(base);
      const entry = path.join(base, 'entry-clone');
      const child = path.join(base, 'run-clone');
      mkdirSync(entry);
      mkdirSync(child);
      const line = `Wrote ${path.join(child, '.janissary', 'tts', 'tts-20261221-143005.wav')} (1.42 s).`;
      vi.mocked(runTts).mockResolvedValue({ kind: 'ok', text: line, path: path.join(child, '.janissary', 'tts', 'tts-20261221-143005.wav') });
      const tokens = { elevenlabs: 'xi-key' };
      const holder = new RemoteFileNavigators((frame) => { frames.push(frame); }, entry, undefined, tokens, base);
      holder.open('child-files', child);

      const reply = await replyOn(holder, 'child-files', 'tts', command);

      expect(reply).toEqual({
        type: 'filesystem-reply', session: 'child-files', request: expect.any(String),
        result: { text: line, ok: true },
      });
      expect(runTts).toHaveBeenCalledOnce();
      expect(runTts).toHaveBeenCalledWith(child, command, { tokens, fetch: globalThis.fetch });
      holder.dispose();
    });

    it('answers a failure line with ok false', async () => {
      vi.mocked(runTts).mockResolvedValue({ kind: 'failure', text: 'Outside the workspace: ../a.txt.' });

      expect(await request('tts', { kind: 'file', path: '../a.txt', provider: 'auto', play: false }))
        .toMatchObject({ result: { text: 'Outside the workspace: ../a.txt.', ok: false } });
      expect(runTts).toHaveBeenCalledWith(root, { kind: 'file', path: '../a.txt', provider: 'auto', play: false }, { tokens: {}, fetch: globalThis.fetch });
    });

    it('answers a rejected render as an error reply', async () => {
      vi.mocked(runTts).mockRejectedValue(new Error('EACCES: permission denied, mkdir'));
      const holder = overPort({});

      const reply = await replyOn(holder, 'files2', 'tts', command);

      expect(reply).toMatchObject({ error: 'EACCES: permission denied, mkdir' });
      expect(reply).not.toHaveProperty('result');
      holder.dispose();
    });
  });

  describe('a web fetch', () => {
    const command = {
      url: 'https://example.com/page', format: 'markdown',
      timeoutSeconds: 30, maxChars: 10_000, offset: 0, provider: 'auto',
    } as const;

    beforeEach(() => {
      vi.mocked(webFetch).mockReset();
    });

    it('runs the fetch with the tokens it was given and answers its text', async () => {
      vi.mocked(webFetch).mockResolvedValue('Source: https://example.com/page');
      const tokens = { openai: 'sk-key' };
      const holder = new RemoteFileNavigators((frame) => { frames.push(frame); }, root, undefined, tokens);
      holder.open('files2');

      const reply = await replyOn(holder, 'files2', 'web-fetch', command);

      expect(reply).toEqual({
        type: 'filesystem-reply', session: 'files2', request: expect.any(String),
        result: { text: 'Source: https://example.com/page' },
      });
      expect(webFetch).toHaveBeenCalledOnce();
      expect(webFetch).toHaveBeenCalledWith(command, { tokens, fetch: globalThis.fetch });
      const deps = vi.mocked(webFetch).mock.calls[0][1];
      expect(Object.hasOwn(deps, 'signal')).toBe(false);
      expect(Object.hasOwn(deps, 'reportDisabled')).toBe(false);
      expect(Object.hasOwn(deps, 'now')).toBe(false);
      holder.dispose();
    });

    it('passes an empty token set when the navigator was built without one', async () => {
      vi.mocked(webFetch).mockResolvedValue('No page.');

      expect(await request('web-fetch', command)).toMatchObject({ result: { text: 'No page.' } });
      expect(webFetch).toHaveBeenCalledWith(command, { tokens: {}, fetch: globalThis.fetch });
    });

    it('answers a rejected fetch as an error reply', async () => {
      vi.mocked(webFetch).mockRejectedValue(new Error('the fetch is closed'));
      const holder = overPort({});

      const reply = await replyOn(holder, 'files2', 'web-fetch', command);

      expect(reply).toMatchObject({ error: 'the fetch is closed' });
      expect(reply).not.toHaveProperty('result');
      holder.dispose();
    });
  });
});
