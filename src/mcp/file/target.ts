import { existsSync } from 'node:fs';
import path from 'node:path';
import { canonicalPath, tryCanonicalPathMissingLeaf } from '../../file/read/canonical.js';
import {
  checkProtectedPath, checkRealTarget, isSecretPath, type FilePolicyFailure,
} from '../../file/read/policy.js';
import { errorCode } from '../../error-text.js';
import { readBoundedEditorFile, readBoundedEditorFileAsync } from '../../file/write/bounded-read.js';
import { EDITOR_MAX_BYTES, editorSizeRefusal } from '../../openers/editor.js';

export type FileTargetResult =
  | { ok: true; path: string; newFile: boolean }
  | { ok: false; reason: string };

export type FileTargetAuthorization =
  | { ok: true; path: string }
  | { ok: false; reason: string; kind: 'outside' | 'secret' | 'protected' }
  | { ok: false; reason: string; kind: 'unresolvable'; path: string };

export type HarnessLaunch = { workspaceDir?: string };

const OUTSIDE = 'Outside the workspace';

export function harnessFileRoot(launch: HarnessLaunch, projectDir: string): string {
  return launch.workspaceDir || projectDir;
}

export type RemoteFileTarget =
  | { ok: true; relative: string }
  | { ok: false; reason: string };

// A remote root does not exist on this machine, so neither realpath nor existsSync can judge its
// paths. Normalize into the root and apply only the lexical rules the source host's own validators
// agree on; the port applies the remaining checks where the file actually lives.
export function resolveRemoteFileTarget(root: string, requested: string): RemoteFileTarget {
  const relative = path.isAbsolute(requested) ? path.relative(root, requested) : requested;
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    return { ok: false, reason: OUTSIDE };
  }
  if (isSecretPath(relative)) return { ok: false, reason: 'Secret file' };
  const protectedRefusal = checkProtectedPath(relative);
  if (protectedRefusal !== undefined) return { ok: false, reason: protectedRefusal };
  return { ok: true, relative };
}

function requestedRelative(root: string, requested: string): { relative: string } | { reason: FilePolicyFailure } {
  const relative = path.isAbsolute(requested) ? path.relative(root, requested) : requested;
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) return { reason: OUTSIDE };
  return { relative };
}

export function classifyTextFile(filePath: string): FileTargetResult {
  const name = path.basename(filePath);
  const tooLarge = (bytes: number) => editorSizeRefusal(name, bytes)!;
  const result = readBoundedEditorFile(filePath, EDITOR_MAX_BYTES, tooLarge);
  return result.ok ? { ok: true, path: filePath, newFile: false } : { ok: false, reason: result.reason };
}

export async function classifyTextFileAsync(filePath: string): Promise<FileTargetResult> {
  const name = path.basename(filePath);
  const tooLarge = (bytes: number) => editorSizeRefusal(name, bytes)!;
  const result = await readBoundedEditorFileAsync(filePath, EDITOR_MAX_BYTES, tooLarge);
  return result.ok ? { ok: true, path: filePath, newFile: false } : { ok: false, reason: result.reason };
}

function missingPath(error: unknown): boolean {
  const code = errorCode(error);
  return code === 'ENOENT' || code === 'ENOTDIR';
}

function failureKind(reason: FilePolicyFailure): 'outside' | 'secret' | 'protected' {
  return reason === 'Secret file' ? 'secret' : reason === 'Protected file' ? 'protected' : 'outside';
}

export function authorizeFileTarget(root: string, requested: string): FileTargetAuthorization {
  let realRoot: string;
  try {
    realRoot = canonicalPath(root);
  } catch (error) {
    if (!missingPath(error)) throw error;
    return { ok: false, reason: OUTSIDE, kind: 'outside' };
  }
  const resolved = requestedRelative(root, requested);
  if ('reason' in resolved) return { ok: false, reason: resolved.reason, kind: 'outside' };
  const { relative } = resolved;
  const lexical = path.resolve(root, relative);
  const realTarget = tryCanonicalPathMissingLeaf(lexical);
  if (realTarget === undefined) {
    const resolvedRoot = path.resolve(root);
    const contained = lexical === resolvedRoot || lexical.startsWith(`${resolvedRoot}${path.sep}`);
    if (!contained || isSecretPath(relative) || checkProtectedPath(relative) !== undefined) {
      return { ok: false, reason: OUTSIDE, kind: 'outside' };
    }
    return { ok: false, reason: OUTSIDE, kind: 'unresolvable', path: lexical };
  }
  const requestedRefusal = checkRealTarget(realRoot, realTarget);
  if (requestedRefusal !== undefined) {
    return { ok: false, reason: requestedRefusal, kind: failureKind(requestedRefusal) };
  }
  const protectedRefusal = checkProtectedPath(relative);
  if (protectedRefusal !== undefined) return { ok: false, reason: protectedRefusal, kind: 'protected' };
  const canonicalRefusal = checkProtectedPath(path.relative(realRoot, realTarget));
  if (canonicalRefusal !== undefined) return { ok: false, reason: canonicalRefusal, kind: 'protected' };
  return { ok: true, path: realTarget };
}

export function resolveAuthorizedFileTarget(filePath: string): FileTargetResult {
  return existsSync(filePath) ? classifyTextFile(filePath) : { ok: true, path: filePath, newFile: true };
}

export function resolveFileTarget(root: string, requested: string): FileTargetResult {
  const authorized = authorizeFileTarget(root, requested);
  if (!authorized.ok) return { ok: false, reason: authorized.reason };
  return resolveAuthorizedFileTarget(authorized.path);
}
