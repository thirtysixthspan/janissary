import { execFileSync } from 'node:child_process';
import * as fileSystem from 'node:fs';
import { chmodSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TestWorkspace } from './descriptor-test-workspace.js';
import { createWorkspace, STAMP } from './descriptor-test-workspace.js';
import { readFileChunkOperation } from './read-file-chunk-operation.js';

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof fileSystem>();
  const native = vi.fn(actual.realpathSync.native);
  const realpathSync = Object.assign(vi.fn(actual.realpathSync), { native });
  return { ...actual, realpathSync };
});

const CHUNK_BYTES = 512 * 1024;
const MODIFIED_MS = STAMP * 1000;

let workspace: TestWorkspace;

beforeEach(() => { workspace = createWorkspace(); });
afterEach(() => workspace.cleanup());

async function run(relPath: string, offset: number) {
  return readFileChunkOperation.run(
    workspace.context, readFileChunkOperation.decode({ path: relPath, offset }),
  );
}

function makeBinaryFile(relPath: string, bytes: Buffer): void {
  const target = path.join(workspace.root, relPath);
  writeFileSync(target, bytes);
  chmodSync(target, 0o644);
  utimesSync(target, STAMP, STAMP);
}

function decodeContent(content: string): Buffer {
  return Buffer.from(content, 'base64');
}

describe('readFileChunkOperation', () => {
  it('validates and decodes a path and a bounded whole-number offset', () => {
    expect(readFileChunkOperation.valid({ path: 'a.bin', offset: 0 })).toBe(true);
    expect(readFileChunkOperation.valid({ path: 'a.bin', offset: Number.MAX_SAFE_INTEGER })).toBe(true);
    for (const args of [
      { offset: 0 },
      { path: 3, offset: 0 },
      { path: 'a.bin' },
      { path: 'a.bin', offset: -1 },
      { path: 'a.bin', offset: 1.5 },
      { path: 'a.bin', offset: '512' },
      { path: 'a.bin', offset: Number.MAX_SAFE_INTEGER + 1 },
    ]) {
      expect(readFileChunkOperation.valid(args)).toBe(false);
      expect(() => readFileChunkOperation.decode(args))
        .toThrow('Invalid remote filesystem operation arguments.');
    }
    expect(readFileChunkOperation.decode({ path: 'a.bin', offset: 512, extra: 'drop' }))
      .toEqual({ path: 'a.bin', offset: 512 });
  });

  it('names its path, with no root destination and no refusal shape', () => {
    expect(readFileChunkOperation.paths({ path: 'a.bin', offset: 512 })).toEqual(['a.bin']);
    expect(readFileChunkOperation.rootDestination).toBeUndefined();
    expect(readFileChunkOperation.refusal).toBeUndefined();
  });

  it('rejects a result without string content and numeric size and modified fields', () => {
    for (const bad of [
      { size: 1, modified: 2 },
      { content: 'YQ==', modified: 2 },
      { content: 'YQ==', size: 1 },
      { content: 3, size: 1, modified: 2 },
      { content: 'YQ==', size: '1', modified: 2 },
      { content: 'YQ==', size: 1, modified: '2' },
    ]) {
      expect(() => readFileChunkOperation.decodeResult(bad))
        .toThrow('Invalid remote filesystem operation result.');
    }
  });

  it('answers the first, middle and last chunks of a binary file larger than two chunks', async () => {
    const size = 2 * CHUNK_BYTES + 12_345;
    const bytes = Buffer.alloc(size);
    for (let index = 0; index < size; index += 1) bytes[index] = (index * 31) % 256;
    makeBinaryFile('media.bin', bytes);

    const first = await run('media.bin', 0);
    const middle = await run('media.bin', CHUNK_BYTES);
    const last = await run('media.bin', 2 * CHUNK_BYTES);

    expect(decodeContent(first.content)).toEqual(bytes.subarray(0, CHUNK_BYTES));
    expect(decodeContent(middle.content)).toEqual(bytes.subarray(CHUNK_BYTES, 2 * CHUNK_BYTES));
    expect(decodeContent(last.content)).toEqual(bytes.subarray(2 * CHUNK_BYTES));
    for (const chunk of [first, middle, last]) {
      expect(chunk.size).toBe(size);
      expect(chunk.modified).toBe(MODIFIED_MS);
    }
  });

  it('answers a short file whole at offset 0', async () => {
    workspace.makeFile('short.bin', 'abc');

    expect(await run('short.bin', 0)).toEqual({ content: 'YWJj', size: 3, modified: MODIFIED_MS });
  });

  it('rounds a fractional modification time to the nearest whole millisecond', async () => {
    workspace.makeFile('rounded-up.bin', 'abc');
    workspace.makeFile('rounded-down.bin', 'abc');
    utimesSync(path.join(workspace.root, 'rounded-up.bin'), STAMP + 0.0006, STAMP + 0.0006);
    utimesSync(path.join(workspace.root, 'rounded-down.bin'), STAMP + 0.0004, STAMP + 0.0004);

    expect(await run('rounded-up.bin', 0)).toEqual({
      content: 'YWJj', size: 3, modified: MODIFIED_MS + 1,
    });
    expect(await run('rounded-down.bin', 0)).toEqual({
      content: 'YWJj', size: 3, modified: MODIFIED_MS,
    });
  });

  it('answers an offset at the end and one past it with empty content and the file metadata', async () => {
    workspace.makeFile('short.bin', 'abc');

    expect(await run('short.bin', 3)).toEqual({ content: '', size: 3, modified: MODIFIED_MS });
    expect(await run('short.bin', 99)).toEqual({ content: '', size: 3, modified: MODIFIED_MS });
  });

  it('answers an empty file with size 0 and its modification time', async () => {
    workspace.makeFile('empty.bin', '');

    expect(await run('empty.bin', 0)).toEqual({ content: '', size: 0, modified: MODIFIED_MS });
  });

  it('answers a missing nested path with the path as sent', async () => {
    await expect(run('missing/deep/file.bin', 0))
      .rejects.toThrow('open: missing/deep/file.bin: no such file');
  });

  it('answers a target under a regular file with the no such file refusal for the path as sent', async () => {
    workspace.makeFile('regular.bin', 'x');

    await expect(run('regular.bin/child.bin', 0))
      .rejects.toThrow('open: regular.bin/child.bin: no such file');
  });

  it('refuses a directory named like a media file by its basename, with no content', async () => {
    workspace.makeDir('media/photo.png');

    await expect(run('media/photo.png', 0))
      .rejects.toThrow('open: photo.png: not a media file.');
  });

  it('refuses a FIFO named like a media file without blocking on it', async () => {
    execFileSync('mkfifo', [path.join(workspace.root, 'pipe.png')]);

    await expect(run('pipe.png', 0))
      .rejects.toThrow('open: pipe.png: not a media file.');
  });

  it('refuses a self-referencing media link as outside the workspace, reading no bytes', async () => {
    workspace.makeLink('loop.png', 'loop.png');

    await expect(run('loop.png', 0)).rejects.toThrow('Outside the workspace: loop.png.');
  });

  it('refuses a secret file by its own path and through a link, reading no bytes', async () => {
    workspace.makeFile('.env', 'secret-bytes');
    workspace.makeLink('leak.bin', '.env');

    await expect(run('.env', 0)).rejects.toThrow('Secret file: .env.');
    await expect(run('leak.bin', 0)).rejects.toThrow('Secret file: leak.bin.');
  });

  it('refuses a protected file by its own path and through a link, reading no bytes', async () => {
    workspace.makeFile('.git/config', 'protected-bytes');
    workspace.makeLink('clip.mp4', '.git/config');

    await expect(run('.git/config', 0)).rejects.toThrow('Protected file: .git/config.');
    await expect(run('clip.mp4', 0)).rejects.toThrow('Protected file: clip.mp4.');
  });

  it('refuses a link to Janissary state and a protected clone segment', async () => {
    workspace.makeFile('.janissary/opencode-token', 'token-bytes');
    workspace.makeLink('clip.mp4', '.janissary/opencode-token');
    workspace.makeFile('.janissary/workspace/.git/config', 'protected-bytes');

    await expect(run('.janissary/opencode-token', 0)).rejects.toThrow('Protected file: .janissary/opencode-token.');
    await expect(run('clip.mp4', 0)).rejects.toThrow('Protected file: clip.mp4.');
    await expect(run('.janissary/workspace/.git/config', 0))
      .rejects.toThrow('Protected file: .janissary/workspace/.git/config.');
  });

  it('answers a link to a regular in-workspace file with its target bytes and metadata', async () => {
    workspace.makeFile('real.bin', 'target-bytes');
    workspace.makeLink('link.bin', 'real.bin');

    const result = await run('link.bin', 0);

    expect(decodeContent(result.content).toString('utf8')).toBe('target-bytes');
    expect(result.size).toBe(12);
    expect(result.modified).toBe(MODIFIED_MS);
  });

  it('reads a file inside a clone under .janissary normally', async () => {
    workspace.makeFile('.janissary/workspace/clone/clip.bin', 'nested-bytes');

    const result = await run('.janissary/workspace/clone/clip.bin', 0);

    expect(decodeContent(result.content).toString('utf8')).toBe('nested-bytes');
    expect(result.size).toBe(12);
    expect(result.modified).toBe(MODIFIED_MS);
  });

  it('answers a link to a regular file inside a clone under .janissary', async () => {
    workspace.makeFile('.janissary/workspace/clone/real.mp4', 'clone-bytes');
    workspace.makeLink('clip.mp4', '.janissary/workspace/clone/real.mp4');

    const result = await run('clip.mp4', 0);

    expect(decodeContent(result.content).toString('utf8')).toBe('clone-bytes');
    expect(result.size).toBe(11);
    expect(result.modified).toBe(MODIFIED_MS);
  });

  it('refuses a link inside a clone to the clone protected file', async () => {
    workspace.makeFile('.janissary/workspace/clone/.git/config', 'protected-bytes');
    workspace.makeLink('.janissary/workspace/clone/clip.mp4', '.git/config');

    await expect(run('.janissary/workspace/clone/clip.mp4', 0))
      .rejects.toThrow('Protected file: .janissary/workspace/clone/clip.mp4.');
  });

  it('derives its authorization setup once per copy, canonicalizing only the target on later chunks', async () => {
    const size = 2 * CHUNK_BYTES + 12_345;
    makeBinaryFile('media.bin', Buffer.alloc(size, 65));

    await run('media.bin', 0);
    const nativeRealpath = vi.mocked(fileSystem.realpathSync.native);
    nativeRealpath.mockClear();
    await run('media.bin', CHUNK_BYTES);
    await run('media.bin', 2 * CHUNK_BYTES);

    expect(nativeRealpath.mock.calls.length).toBe(2);
  });

  it('refuses a later chunk whose link was swapped to a protected target', async () => {
    makeBinaryFile('real.bin', Buffer.alloc(CHUNK_BYTES + 1, 65));
    workspace.makeFile('.git/config', 'protected-bytes');
    workspace.makeLink('clip.bin', 'real.bin');

    await run('clip.bin', 0);
    rmSync(path.join(workspace.root, 'clip.bin'));
    workspace.makeLink('clip.bin', '.git/config');

    await expect(run('clip.bin', CHUNK_BYTES)).rejects.toThrow('Protected file: clip.bin.');
  });
});
