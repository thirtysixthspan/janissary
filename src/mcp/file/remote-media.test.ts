import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, truncateSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { initRemoteFileCache, remoteCacheFilePath, type RemoteFileCacheOwner } from '../../file/navigator/remote/file-cache.js';
import type { RemoteFileToolPort } from '../remote-file-port.js';
import { copyRemoteMedia, REMOTE_MEDIA_MAX_BYTES } from './remote-media.js';

type Chunk = { bytes: Uint8Array; size: number; modified: number };
type Handler = (offset: number, call: number) => Chunk;

const OWNER: RemoteFileCacheOwner = {
  destination: 'devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'claude',
};
const ROOT = '/remote/ws';
const REL_PATH = 'media/clip.mp4';
const MODIFIED = 1_700_000_000_000;
const EARLIER_MODIFIED = 1_690_000_000_000;

function fakePort(handler: Handler) {
  const requests: number[] = [];
  let inFlight = 0;
  let maxInFlight = 0;
  let calls = 0;
  const readFileChunk = async (_root: string, _relPath: string, offset: number): Promise<Chunk> => {
    requests.push(offset);
    const call = calls;
    calls += 1;
    inFlight += 1;
    maxInFlight = Math.max(maxInFlight, inFlight);
    await new Promise<void>((resolve) => { setTimeout(() => resolve(), 0); });
    inFlight -= 1;
    return handler(offset, call);
  };
  return { maxInFlight: () => maxInFlight, readFileChunk, requests };
}

function toolFor(readFileChunk: RemoteFileToolPort['port']['readFileChunk']): RemoteFileToolPort {
  return { owner: OWNER, port: { readFileChunk }, root: ROOT } as unknown as RemoteFileToolPort;
}

function harness(handler: Handler, controller = new AbortController()) {
  initRemoteFileCache(mkdtempSync(path.join(tmpdir(), 'janus-remote-media-')));
  const fake = fakePort(handler);
  const destination = remoteCacheFilePath(OWNER, ROOT, REL_PATH)!;
  return { controller, destination, fake, tool: toolFor(fake.readFileChunk) };
}

function seed(destination: string, content: string, modified: number): void {
  mkdirSync(path.dirname(destination), { recursive: true });
  writeFileSync(destination, content);
  utimesSync(destination, new Date(modified), new Date(modified));
}

function slicing(content: Uint8Array, modified: number, chunkBytes: number): Handler {
  return (offset) => ({ bytes: content.subarray(offset, offset + chunkBytes), modified, size: content.length });
}

function programmed(replies: Array<Chunk | Error>): Handler {
  return (_offset, call) => {
    const reply = replies[call];
    if (reply === undefined) throw new Error(`unexpected chunk request ${call}`);
    if (reply instanceof Error) throw reply;
    return reply;
  };
}

function abortingOnCall(controller: AbortController, callToAbort: number, handler: Handler): Handler {
  return (offset, call) => {
    if (call === callToAbort) controller.abort();
    return handler(offset, call);
  };
}

describe('copyRemoteMedia', () => {
  it('copies several chunks intact one at a time with the reported modification time', async () => {
    const content = Buffer.from('aaaabbbbccccdddd');
    const { destination, fake, tool, controller } = harness(slicing(content, MODIFIED, 4));

    const result = await copyRemoteMedia(tool, REL_PATH, controller.signal);

    expect(result).toEqual({ path: destination });
    expect(fake.requests).toEqual([0, 4, 8, 12]);
    expect(fake.maxInFlight()).toBe(1);
    expect(readFileSync(destination)).toEqual(content);
    expect(Math.trunc(statSync(destination).mtimeMs)).toBe(MODIFIED);
  });

  it('passes a file of exactly 64 MiB through the limit', async () => {
    const chunk = 8 * 1024 * 1024;
    const { destination, fake, tool, controller } = harness((offset) => ({
      bytes: Buffer.alloc(Math.min(chunk, REMOTE_MEDIA_MAX_BYTES - offset), offset / chunk),
      modified: MODIFIED,
      size: REMOTE_MEDIA_MAX_BYTES,
    }));

    const result = await copyRemoteMedia(tool, REL_PATH, controller.signal);
    const published = readFileSync(destination);

    expect(result).toEqual({ path: destination });
    expect(fake.requests).toEqual([0, 8_388_608, 16_777_216, 25_165_824, 33_554_432, 41_943_040, 50_331_648, 58_720_256]);
    expect(published.byteLength).toBe(67_108_864);
    expect(published[0]).toBe(0);
    expect(published[8_388_608]).toBe(1);
    expect(published[67_108_863]).toBe(7);
  });

  it('refuses one byte over 64 MiB after one request, leaving a matching seeded copy untouched', async () => {
    const { destination, fake, tool, controller } = harness(programmed([
      { bytes: Buffer.from('remote'), modified: MODIFIED, size: REMOTE_MEDIA_MAX_BYTES + 1 },
    ]));
    seed(destination, 'earlier copy', MODIFIED);
    truncateSync(destination, REMOTE_MEDIA_MAX_BYTES + 1);
    utimesSync(destination, new Date(MODIFIED), new Date(MODIFIED));

    const result = await copyRemoteMedia(tool, REL_PATH, controller.signal);

    expect(result).toEqual({
      refusal: 'open: clip.mp4 is 64 MB — too large to open from a remote workspace (limit 64 MB).',
    });
    expect(fake.requests).toEqual([0]);
    expect(statSync(destination).size).toBe(67_108_865);
    expect(Math.trunc(statSync(destination).mtimeMs)).toBe(MODIFIED);
  });

  it('returns an unchanged seeded copy after exactly one request and writes nothing', async () => {
    const { destination, fake, tool, controller } = harness(programmed([
      { bytes: Buffer.from('remote?'), modified: MODIFIED, size: 7 },
    ]));
    seed(destination, 'cached!', MODIFIED);

    const result = await copyRemoteMedia(tool, REL_PATH, controller.signal);

    expect(result).toEqual({ path: destination });
    expect(fake.requests).toEqual([0]);
    expect(readFileSync(destination, 'utf8')).toBe('cached!');
    expect(Math.trunc(statSync(destination).mtimeMs)).toBe(MODIFIED);
  });

  it('recopies when the cached copy matches the modification time but not the size', async () => {
    const content = Buffer.from('aaaabbbbcccc');
    const { destination, fake, tool, controller } = harness(slicing(content, MODIFIED, 4));
    seed(destination, 'stale', MODIFIED);

    const result = await copyRemoteMedia(tool, REL_PATH, controller.signal);

    expect(result).toEqual({ path: destination });
    expect(fake.requests).toEqual([0, 4, 8]);
    expect(readFileSync(destination)).toEqual(content);
    expect(Math.trunc(statSync(destination).mtimeMs)).toBe(MODIFIED);
  });

  it('refuses a midway size change and leaves the earlier copy intact', async () => {
    const { destination, fake, tool, controller } = harness(programmed([
      { bytes: Buffer.from('aaaa'), modified: MODIFIED, size: 12 },
      { bytes: Buffer.from('bbbb'), modified: MODIFIED, size: 13 },
    ]));
    seed(destination, 'earlier copy', EARLIER_MODIFIED);

    const result = await copyRemoteMedia(tool, REL_PATH, controller.signal);

    expect(result).toEqual({ refusal: 'open: clip.mp4 changed while it was being copied. Try again.' });
    expect(fake.requests).toEqual([0, 4]);
    expect(readFileSync(destination, 'utf8')).toBe('earlier copy');
    expect(Math.trunc(statSync(destination).mtimeMs)).toBe(EARLIER_MODIFIED);
  });

  it('refuses a midway modification time change and leaves the earlier copy intact', async () => {
    const { destination, fake, tool, controller } = harness(programmed([
      { bytes: Buffer.from('aaaa'), modified: MODIFIED, size: 12 },
      { bytes: Buffer.from('bbbb'), modified: MODIFIED + 1000, size: 12 },
    ]));
    seed(destination, 'earlier copy', EARLIER_MODIFIED);

    const result = await copyRemoteMedia(tool, REL_PATH, controller.signal);

    expect(result).toEqual({ refusal: 'open: clip.mp4 changed while it was being copied. Try again.' });
    expect(fake.requests).toEqual([0, 4]);
    expect(readFileSync(destination, 'utf8')).toBe('earlier copy');
  });

  it('refuses an empty chunk before the end and leaves the earlier copy intact', async () => {
    const { destination, fake, tool, controller } = harness(programmed([
      { bytes: Buffer.from('aaaa'), modified: MODIFIED, size: 12 },
      { bytes: new Uint8Array(), modified: MODIFIED, size: 12 },
    ]));
    seed(destination, 'earlier copy', EARLIER_MODIFIED);

    const result = await copyRemoteMedia(tool, REL_PATH, controller.signal);

    expect(result).toEqual({ refusal: 'open: clip.mp4 changed while it was being copied. Try again.' });
    expect(fake.requests).toEqual([0, 4]);
    expect(readFileSync(destination, 'utf8')).toBe('earlier copy');
  });

  it('refuses a chunk running past the reported end and leaves the earlier copy intact', async () => {
    const { destination, fake, tool, controller } = harness(programmed([
      { bytes: Buffer.from('aaaa'), modified: MODIFIED, size: 12 },
      { bytes: Buffer.from('bbbbbbbbb'), modified: MODIFIED, size: 12 },
    ]));
    seed(destination, 'earlier copy', EARLIER_MODIFIED);

    const result = await copyRemoteMedia(tool, REL_PATH, controller.signal);

    expect(result).toEqual({ refusal: 'open: clip.mp4 changed while it was being copied. Try again.' });
    expect(fake.requests).toEqual([0, 4]);
    expect(readFileSync(destination, 'utf8')).toBe('earlier copy');
  });

  it('refuses an empty first chunk for a non-empty file and leaves the earlier copy intact', async () => {
    const { destination, fake, tool, controller } = harness(programmed([
      { bytes: new Uint8Array(), modified: MODIFIED, size: 12 },
    ]));
    seed(destination, 'earlier copy', EARLIER_MODIFIED);

    const result = await copyRemoteMedia(tool, REL_PATH, controller.signal);

    expect(result).toEqual({ refusal: 'open: clip.mp4 changed while it was being copied. Try again.' });
    expect(fake.requests).toEqual([0]);
    expect(readFileSync(destination, 'utf8')).toBe('earlier copy');
    expect(Math.trunc(statSync(destination).mtimeMs)).toBe(EARLIER_MODIFIED);
  });

  it('refuses a first chunk longer than the reported size and leaves the earlier copy intact', async () => {
    const { destination, fake, tool, controller } = harness(programmed([
      { bytes: Buffer.from('aaaaaaaaaaaaa'), modified: MODIFIED, size: 12 },
    ]));
    seed(destination, 'earlier copy', EARLIER_MODIFIED);

    const result = await copyRemoteMedia(tool, REL_PATH, controller.signal);

    expect(result).toEqual({ refusal: 'open: clip.mp4 changed while it was being copied. Try again.' });
    expect(fake.requests).toEqual([0]);
    expect(readFileSync(destination, 'utf8')).toBe('earlier copy');
    expect(Math.trunc(statSync(destination).mtimeMs)).toBe(EARLIER_MODIFIED);
  });

  it('refuses an empty first chunk from a matching cache and leaves the seeded copy intact', async () => {
    const { destination, fake, tool, controller } = harness(programmed([
      { bytes: new Uint8Array(), modified: MODIFIED, size: 12 },
    ]));
    seed(destination, 'earlier copy', MODIFIED);

    const result = await copyRemoteMedia(tool, REL_PATH, controller.signal);

    expect(result).toEqual({ refusal: 'open: clip.mp4 changed while it was being copied. Try again.' });
    expect(fake.requests).toEqual([0]);
    expect(readFileSync(destination, 'utf8')).toBe('earlier copy');
    expect(Math.trunc(statSync(destination).mtimeMs)).toBe(MODIFIED);
  });

  it('refuses a first chunk longer than the reported size from a matching cache and leaves the seeded copy intact', async () => {
    const { destination, fake, tool, controller } = harness(programmed([
      { bytes: Buffer.from('aaaaaaaaaaaaa'), modified: MODIFIED, size: 12 },
    ]));
    seed(destination, 'earlier copy', MODIFIED);

    const result = await copyRemoteMedia(tool, REL_PATH, controller.signal);

    expect(result).toEqual({ refusal: 'open: clip.mp4 changed while it was being copied. Try again.' });
    expect(fake.requests).toEqual([0]);
    expect(readFileSync(destination, 'utf8')).toBe('earlier copy');
    expect(Math.trunc(statSync(destination).mtimeMs)).toBe(MODIFIED);
  });

  it('stops after a chunk when cancelled, answers cancelled, and publishes nothing', async () => {
    const controller = new AbortController();
    const content = Buffer.from('aaaabbbbccccdddd');
    const { destination, fake, tool } = harness(
      abortingOnCall(controller, 0, slicing(content, MODIFIED, 4)),
      controller,
    );
    seed(destination, 'earlier copy', EARLIER_MODIFIED);

    const result = await copyRemoteMedia(tool, REL_PATH, controller.signal);

    expect(result).toEqual({ refusal: 'File call cancelled.' });
    expect(fake.requests).toEqual([0]);
    expect(readFileSync(destination, 'utf8')).toBe('earlier copy');
    expect(Math.trunc(statSync(destination).mtimeMs)).toBe(EARLIER_MODIFIED);
  });

  it('publishes nothing when cancelled during the final chunk', async () => {
    const controller = new AbortController();
    const content = Buffer.from('aaaabbbb');
    const { destination, fake, tool } = harness(
      abortingOnCall(controller, 1, slicing(content, MODIFIED, 4)),
      controller,
    );
    seed(destination, 'earlier copy', EARLIER_MODIFIED);

    const result = await copyRemoteMedia(tool, REL_PATH, controller.signal);

    expect(result).toEqual({ refusal: 'File call cancelled.' });
    expect(fake.requests).toEqual([0, 4]);
    expect(readFileSync(destination, 'utf8')).toBe('earlier copy');
  });

  it('requests nothing when the signal is already aborted', async () => {
    const controller = new AbortController();
    const { destination, fake, tool } = harness(slicing(Buffer.from('aaaa'), MODIFIED, 4), controller);
    seed(destination, 'earlier copy', EARLIER_MODIFIED);
    controller.abort();

    const result = await copyRemoteMedia(tool, REL_PATH, controller.signal);

    expect(result).toEqual({ refusal: 'File call cancelled.' });
    expect(fake.requests).toEqual([]);
    expect(readFileSync(destination, 'utf8')).toBe('earlier copy');
  });

  it('publishes an empty copy for a size zero file', async () => {
    const { destination, fake, tool, controller } = harness(programmed([
      { bytes: new Uint8Array(), modified: MODIFIED, size: 0 },
    ]));

    const result = await copyRemoteMedia(tool, REL_PATH, controller.signal);

    expect(result).toEqual({ path: destination });
    expect(fake.requests).toEqual([0]);
    expect(readFileSync(destination).byteLength).toBe(0);
    expect(Math.trunc(statSync(destination).mtimeMs)).toBe(MODIFIED);
  });

  it('rejects with a missing file refusal text unchanged and publishes nothing', async () => {
    const { destination, fake, tool, controller } = harness(programmed([
      new Error('open: media/clip.mp4: no such file'),
    ]));
    seed(destination, 'earlier copy', EARLIER_MODIFIED);

    await expect(copyRemoteMedia(tool, REL_PATH, controller.signal))
      .rejects.toThrow('open: media/clip.mp4: no such file');

    expect(fake.requests).toEqual([0]);
    expect(readFileSync(destination, 'utf8')).toBe('earlier copy');
  });

  it('rejects with a directory refusal text unchanged and publishes nothing', async () => {
    const { destination, fake, tool, controller } = harness(programmed([
      new Error('open: clip.mp4: not a media file.'),
    ]));

    await expect(copyRemoteMedia(tool, REL_PATH, controller.signal))
      .rejects.toThrow('open: clip.mp4: not a media file.');

    expect(fake.requests).toEqual([0]);
    expect(existsSync(destination)).toBe(false);
  });

  it('rejects when the connection ends mid-copy and leaves the earlier copy intact', async () => {
    const { destination, fake, tool, controller } = harness(programmed([
      { bytes: Buffer.from('aaaa'), modified: MODIFIED, size: 12 },
      new Error('The remote connection ended.'),
    ]));
    seed(destination, 'earlier copy', EARLIER_MODIFIED);

    await expect(copyRemoteMedia(tool, REL_PATH, controller.signal))
      .rejects.toThrow('The remote connection ended.');

    expect(fake.requests).toEqual([0, 4]);
    expect(readFileSync(destination, 'utf8')).toBe('earlier copy');
    expect(Math.trunc(statSync(destination).mtimeMs)).toBe(EARLIER_MODIFIED);
  });
});
