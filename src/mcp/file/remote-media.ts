import { mkdirSync, statSync, utimesSync } from 'node:fs';
import path from 'node:path';
import { atomicWriteFile } from '../../atomic-write.js';
import { remoteCacheFilePath } from '../../file/navigator/remote/file-cache.js';
import { humanSize } from '../../openers/size.js';
import type { RemoteFileToolPort } from '../remote-file-port.js';
import { FILE_CANCELLED } from './cancelled.js';

export const REMOTE_MEDIA_MAX_BYTES = 64 * 1024 * 1024;

export type RemoteMediaCopyResult = { path: string } | { refusal: string };

function cancelled(): RemoteMediaCopyResult {
  return { refusal: FILE_CANCELLED };
}

function changed(name: string): RemoteMediaCopyResult {
  return { refusal: `open: ${name} changed while it was being copied. Try again.` };
}

type MediaChunk = { bytes: Uint8Array; size: number; modified: number };

function chunkDisagrees(first: MediaChunk, reply: MediaChunk, held: number): boolean {
  return reply.size !== first.size
    || Math.trunc(reply.modified) !== Math.trunc(first.modified)
    || reply.bytes.byteLength === 0
    || held + reply.bytes.byteLength > first.size;
}

function firstChunkInvalid(first: MediaChunk): boolean {
  return first.bytes.byteLength > first.size || (first.bytes.byteLength === 0 && first.size > 0);
}

function publish(destination: string, chunks: Uint8Array[], size: number, modified: number): void {
  mkdirSync(path.dirname(destination), { recursive: true });
  const content = Buffer.alloc(size);
  let position = 0;
  for (const chunk of chunks) {
    content.set(chunk, position);
    position += chunk.byteLength;
  }
  atomicWriteFile(destination, content);
  utimesSync(destination, new Date(modified), new Date(modified));
}

function cachedCopyMatches(destination: string, size: number, modified: number): boolean {
  try {
    const stat = statSync(destination);
    return stat.isFile() && stat.size === size && Math.trunc(stat.mtimeMs) === Math.trunc(modified);
  } catch {
    return false;
  }
}

export async function copyRemoteMedia(
  tool: RemoteFileToolPort, relPath: string, signal: AbortSignal,
): Promise<RemoteMediaCopyResult> {
  const destination = remoteCacheFilePath(tool.owner, tool.root, relPath);
  if (destination === undefined) throw new Error('Remote file cache is not initialized.');
  if (signal.aborted) return cancelled();
  const name = path.basename(relPath);
  const first = await tool.port.readFileChunk(tool.root, relPath, 0);
  if (signal.aborted) return cancelled();
  if (first.size > REMOTE_MEDIA_MAX_BYTES) {
    return {
      refusal: `open: ${name} is ${humanSize(first.size)} — too large to open from a remote workspace (limit ${humanSize(REMOTE_MEDIA_MAX_BYTES)}).`,
    };
  }
  if (cachedCopyMatches(destination, first.size, first.modified)) return { path: destination };
  if (firstChunkInvalid(first)) return changed(name);
  const chunks: Uint8Array[] = [first.bytes];
  let held = first.bytes.byteLength;
  while (held < first.size) {
    if (signal.aborted) return cancelled();
    const reply = await tool.port.readFileChunk(tool.root, relPath, held);
    if (signal.aborted) return cancelled();
    if (chunkDisagrees(first, reply, held)) return changed(name);
    chunks.push(reply.bytes);
    held += reply.bytes.byteLength;
  }
  if (signal.aborted) return cancelled();
  publish(destination, chunks, first.size, first.modified);
  return { path: destination };
}
