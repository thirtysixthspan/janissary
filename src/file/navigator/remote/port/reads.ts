import path from 'node:path';
import { fileFailureLine } from '../../../failure.js';
import type { RemoteRequest } from './git.js';
import type { RemotePortPaths } from './paths.js';
import { failureResult, type FileOperationResult } from '../../file-operation-result.js';
import { NO_MATCHING_TEXT_REASON, type FileEditValue, type FileWritePolicy } from '../../../write/types.js';
import type { FileGlobArgs } from '../../../glob/command.js';
import type { FileGrepArgs } from '../../../grep/command.js';
import type { WebSearchCommand } from '../../../../web/search/command.js';
import type { WebFetchCommand } from '../../../../web/fetch/command.js';

// `RemoteFileSystemPort`'s line read, glob, write, text edit and patch, extracted so that file stays under the size limit — the same
// split `port-moves.ts` uses. It takes the port's bound request sender and its path mapper as
// parameters, so nothing here knows about the port's session bookkeeping.

// An absolute path is answered here, before anything waits on the workspace or the session: the
// path mapper would turn one inside the remote workspace into a relative path and read it, while
// the local reader refuses every absolute path. Answering with the reader's own line keeps both
// tabs saying the same thing. `path` is the spelling actually sent, so a caller can tell when the
// mapping changed what the user typed.
export async function remoteReadLines(
  request: RemoteRequest, paths: RemotePortPaths,
  root: string, relPath: string, offset?: number, limit?: number,
): Promise<{ text: string; path: string }> {
  if (path.posix.isAbsolute(relPath)) return { text: `Outside the workspace: ${relPath}.`, path: relPath };
  const sent = await paths.to(root, relPath);
  const result = await request('read-lines', {
    path: sent,
    ...(offset !== undefined && { offset }),
    ...(limit !== undefined && { limit }),
  });
  return { text: result.text, path: sent };
}

export async function remoteReadFileChunk(
  request: RemoteRequest, paths: RemotePortPaths, root: string, relPath: string, offset: number,
): Promise<{ bytes: Uint8Array; size: number; modified: number }> {
  const result = await request('read-file-chunk', { path: await paths.to(root, relPath), offset });
  return { bytes: Buffer.from(result.content, 'base64'), size: result.size, modified: result.modified };
}

// The glob follows the line read's rules: an absolute `--path` is answered here without a request,
// and `dir` is the spelling actually sent. `paths.to` turns a `--path` naming the root into `''`,
// which the far side globs as the root, where a literal `.` would be refused.
export async function remoteGlobPaths(
  request: RemoteRequest, paths: RemotePortPaths, root: string, args: FileGlobArgs,
): Promise<{ text: string; dir: string | undefined }> {
  if (args.dir !== undefined && path.posix.isAbsolute(args.dir)) {
    return { text: `Outside the workspace: ${args.dir}.`, dir: args.dir };
  }
  const dir = args.dir === undefined ? undefined : await paths.to(root, args.dir);
  const result = await request('glob-paths', {
    pattern: args.pattern,
    ...(dir !== undefined && { dir }),
    ...(args.hidden && { hidden: true }),
    ...(args.dirs && { dirs: true }),
    limit: args.limit,
  });
  return { text: result.text, dir };
}

// Grep follows the same rules for its `--path`: an absolute one is answered here without a request,
// and `path` is the spelling actually sent, so a far-side `Path not found:` line can be rewritten to
// what the user typed. Every switch travels even when false or empty, because the far side's
// validator requires all of them; only `path` is optional on the wire.
export async function remoteGrepFiles(
  request: RemoteRequest, paths: RemotePortPaths, root: string, args: FileGrepArgs,
): Promise<{ text: string; path: string | undefined }> {
  if (args.path !== undefined && path.posix.isAbsolute(args.path)) {
    return { text: `Outside the workspace: ${args.path}.`, path: args.path };
  }
  const sent = args.path === undefined ? undefined : await paths.to(root, args.path);
  const result = await request('grep-files', {
    pattern: args.pattern,
    include: args.include,
    exclude: args.exclude,
    literal: args.literal,
    word: args.word,
    caseSensitive: args.caseSensitive,
    ...(sent !== undefined && { path: sent }),
    limit: args.limit,
  });
  return { text: result.text, path: sent };
}

function outsideForbidden(relPath: string): string {
  return fileFailureLine('Outside the workspace', relPath) ?? 'forbidden';
}

export async function remoteListDirectory(
  request: RemoteRequest, paths: RemotePortPaths, root: string, relPath: string,
): Promise<{ text: string; path: string }> {
  if (path.posix.isAbsolute(relPath)) return { text: outsideForbidden(relPath), path: relPath };
  const sent = await paths.to(root, relPath);
  const result = await request('list-directory', { path: sent });
  return { text: result.text, path: sent };
}

export async function remoteStatPath(
  request: RemoteRequest, paths: RemotePortPaths, root: string, relPath: string,
): Promise<{ text: string; path: string }> {
  if (path.posix.isAbsolute(relPath)) return { text: outsideForbidden(relPath), path: relPath };
  const sent = await paths.to(root, relPath);
  const result = await request('stat-path', { path: sent });
  return { text: result.text, path: sent };
}

export async function remotePathExists(
  request: RemoteRequest, paths: RemotePortPaths, root: string, relPath: string,
): Promise<{ text: string; path: string }> {
  if (path.posix.isAbsolute(relPath)) return { text: outsideForbidden(relPath), path: relPath };
  const sent = await paths.to(root, relPath);
  const result = await request('path-exists', { path: sent });
  return { text: result.text, path: sent };
}

export async function remoteHeadLines(
  request: RemoteRequest, paths: RemotePortPaths, root: string, relPath: string, count: number,
): Promise<{ text: string; path: string }> {
  if (path.posix.isAbsolute(relPath)) return { text: `Outside the workspace: ${relPath}.`, path: relPath };
  const sent = await paths.to(root, relPath);
  const result = await request('head-lines', { path: sent, count });
  return { text: result.text, path: sent };
}

export async function remoteTailLines(
  request: RemoteRequest, paths: RemotePortPaths, root: string, relPath: string, count: number,
): Promise<{ text: string; path: string }> {
  if (path.posix.isAbsolute(relPath)) return { text: `Outside the workspace: ${relPath}.`, path: relPath };
  const sent = await paths.to(root, relPath);
  const result = await request('tail-lines', { path: sent, count });
  return { text: result.text, path: sent };
}

export async function remoteWebSearch(request: RemoteRequest, args: WebSearchCommand): Promise<string> {
  const result = await request('web-search', {
    query: args.query,
    numResults: args.numResults,
    maxChars: args.maxChars,
    depth: args.depth,
    provider: args.provider,
  });
  return result.text;
}

export async function remoteWebFetch(request: RemoteRequest, args: WebFetchCommand): Promise<string> {
  const result = await request('web-fetch', {
    url: args.url,
    format: args.format,
    timeoutSeconds: args.timeoutSeconds,
    maxChars: args.maxChars,
    offset: args.offset,
    provider: args.provider,
  });
  return result.text;
}

// Content crosses as one base64 copy. Under the tool policy an absolute path is refused here with the
// local tool branch's own reason, as is a relative path that climbs out of the root, for the same mapping reason as the line read above; an editor save
// keeps mapping and sending it.
function outsideRoot(root: string, relPath: string): boolean {
  if (path.posix.isAbsolute(relPath)) return true;
  const rel = path.posix.relative(root, path.posix.resolve(root, relPath));
  return rel === '..' || rel.startsWith('../');
}

export async function remoteWriteFile(
  request: RemoteRequest, paths: RemotePortPaths, root: string, relPath: string,
  content: Uint8Array, expectedHash?: string, policy?: FileWritePolicy, editor?: { authorizedRoot: string; sourceId: string },
): Promise<FileOperationResult> {
  if (policy !== undefined && outsideRoot(root, relPath)) return failureResult('Outside the workspace');
  return request('write-file', {
    path: await paths.to(root, relPath), content: Buffer.from(content).toString('base64'),
    ...(expectedHash !== undefined && { expectedHash }),
    ...(policy !== undefined && { policy }),
    ...(editor !== undefined && { editor }),
  });
}

// A text edit always runs under the tool rules, so an absolute or root-escaping path is refused here like a tool write.
// The path crosses plain; only the old and new text are one base64 layer of UTF-8. The reply is
// already validated by the `edit-file` result decoder.
export async function remoteEditFile(
  request: RemoteRequest, paths: RemotePortPaths, root: string, relPath: string,
  oldString: string, newString: string, replaceAll: boolean,
): Promise<FileOperationResult<FileEditValue>> {
  if (outsideRoot(root, relPath)) return failureResult('Outside the workspace');
  if (!oldString.isWellFormed()) return failureResult(NO_MATCHING_TEXT_REASON);
  if (!newString.isWellFormed()) return failureResult('Not a text file');
  return request('edit-file', {
    path: await paths.to(root, relPath),
    oldString: Buffer.from(oldString, 'utf8').toString('base64'),
    newString: Buffer.from(newString, 'utf8').toString('base64'),
    replaceAll,
  });
}

// A patch crosses unmapped and unchecked, one base64 layer of UTF-8: its sections name paths relative
// to the workspace the far side applies them against. Ill-formed text is refused before it can be
// encoded into a different patch than the one the caller holds.
export async function remoteApplyPatch(
  request: RemoteRequest, _root: string, patchText: string,
): Promise<string> {
  if (!patchText.isWellFormed()) throw new Error('Not a text file');
  const result = await request('apply-patch', { patchText: Buffer.from(patchText, 'utf8').toString('base64') });
  return result.text;
}
