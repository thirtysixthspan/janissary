import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { containedPath, containedStrictly } from '../../../path-containment.js';
import type { FileSystemPort } from '../filesystem-port.js';

export type RemoteFileRecord = {
  filesystem: FileSystemPort;
  root: string;
  relPath: string;
  label: string;
  authorizedRoot?: string;
  sourceId?: string;
};

export type RemoteFileCacheOwner = {
  destination: string;
  workspaceRoot: string;
  workspaceLabel: string;
};

let cacheRoot = '';
const records = new Map<string, RemoteFileRecord>();

function ownerDirectory(owner: RemoteFileCacheOwner): string {
  const identity = JSON.stringify([owner.destination, owner.workspaceRoot, owner.workspaceLabel]);
  return path.join(cacheRoot, createHash('sha256').update(identity).digest('hex'));
}

export function initRemoteFileCache(projectDirectory: string): void {
  cacheRoot = path.join(projectDirectory, '.janissary', 'remote-files');
}

// The one local path a canonical remote file occupies for a workspace identity. A second open of
// the same file resolves to this path without writing anything, so an existing editor can be found
// before a transfer would overwrite its cached bytes.
export function remoteCacheFilePath(
  owner: RemoteFileCacheOwner, root: string, relPath: string,
): string | undefined {
  if (!cacheRoot) return undefined;
  const remotePath = containedPath(root, relPath);
  if (!remotePath) return undefined;
  const identity = createHash('sha256').update(remotePath).digest('hex');
  return path.join(ownerDirectory(owner), identity, path.basename(remotePath));
}

// Whether the cached copy at `file` still holds the remote file described by `size` and
// `modifiedMs`, comparing modification times rounded to whole milliseconds on both sides: the
// chunk route reports an already-rounded time while a row stat carries the raw one, and a copy
// published by either route must match the other's check.
export function cachedRemoteCopyMatches(file: string, size: number, modifiedMs: number): boolean {
  try {
    const stat = statSync(file);
    return stat.isFile() && stat.size === size && Math.round(stat.mtimeMs) === Math.round(modifiedMs);
  } catch {
    return false;
  }
}

// Record a cached copy's write-back route without writing it, for a reuse that serves the copy
// as it stands. Answers the copy's path, or undefined when it lies outside the cache.
export function rememberRemoteFile(
  owner: RemoteFileCacheOwner, root: string, relPath: string, record: RemoteFileRecord,
): string | undefined {
  const file = remoteCacheFilePath(owner, root, relPath);
  if (!file) return undefined;
  records.set(path.resolve(file), record);
  return file;
}

export function materializeRemoteFile(
  owner: RemoteFileCacheOwner, relPath: string, content: Uint8Array, record: RemoteFileRecord,
): string {
  if (!cacheRoot) throw new Error('Remote file cache is not initialized.');
  const file = remoteCacheFilePath(owner, record.root, relPath);
  if (!file) throw new Error('The path is outside the remote file cache.');
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content);
  records.set(path.resolve(file), record);
  return file;
}

// The navigator port a cached file writes back through. A record lives exactly as long as that
// port: once its navigator closes or is re-rooted, the record is forgotten, so a save can never be
// sent through a port that has already been disposed.
export function remoteFileFor(file: string): RemoteFileRecord | undefined {
  return records.get(path.resolve(file));
}

// Move a cached record to the editor's new local name without changing the remote file it writes to:
// the local rename happens before the source host confirms, and a refusal leaves the remote name as
// it was.
export function rekeyRemoteFileRecord(oldFile: string, newFile: string): void {
  const record = records.get(path.resolve(oldFile));
  if (!record) return;
  records.delete(path.resolve(oldFile));
  records.set(path.resolve(newFile), record);
}

// Advance the remote file a cached record writes to once the source host confirms its rename.
export function updateRemoteFileRelPath(file: string, relPath: string): void {
  const record = records.get(path.resolve(file));
  if (!record) return;
  records.set(path.resolve(file), { ...record, relPath });
}

// Follow a cached remote file to its new local and remote names together, for callers that retarget
// only after the source host has confirmed.
export function retargetRemoteFileRecord(oldFile: string, newFile: string): void {
  const record = records.get(path.resolve(oldFile));
  if (!record) return;
  const relPath = path.posix.join(path.posix.dirname(record.relPath), path.basename(newFile));
  rekeyRemoteFileRecord(oldFile, newFile);
  updateRemoteFileRelPath(newFile, relPath);
}

// Whether `file` is a cached copy of a remote file, whether or not the navigator it came from is
// still open — the cache holds nothing else. A cached copy with no record is orphaned: it has no
// route back to its remote, so it must not be saved or committed as if it were a local file.
export function isRemoteCacheFile(file: string): boolean {
  if (!cacheRoot) return false;
  return containedStrictly(cacheRoot, file);
}

// Forget every cached file that writes back through `filesystem`, at the moment its navigator
// disposes it. The files themselves stay: an editor may still hold one open.
export function forgetRemoteFilesOf(filesystem: FileSystemPort): void {
  for (const [file, record] of records) if (record.filesystem === filesystem) records.delete(file);
}

export function clearRemoteFileCacheForWorkspace(owner: RemoteFileCacheOwner): void {
  if (!cacheRoot) return;
  const workspace = ownerDirectory(owner);
  try { rmSync(workspace, { recursive: true, force: true }); } catch { /* ignore */ }
  for (const [file] of records) if (containedStrictly(workspace, file)) records.delete(file);
}

export function clearRemoteFileCache(): void {
  if (!cacheRoot) return;
  try { rmSync(cacheRoot, { recursive: true, force: true }); } catch { /* ignore */ }
  records.clear();
}
