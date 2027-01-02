import { existsSync } from 'node:fs';
import path from 'node:path';
import { canonicalPath } from '../../file/read/canonical.js';
import {
  checkProtectedPath, checkRealTarget, createRequestedTargetCheck, isSecretPath, type FilePolicyFailure,
} from '../../file/read/policy.js';
import { errorCode } from '../../error-text.js';
import { readBoundedEditorFile, readBoundedEditorFileAsync } from '../../file/write/bounded-read.js';
import { EDITOR_MAX_BYTES, editorSizeRefusal } from '../../openers/editor.js';

export type FileTargetResult =
  | { ok: true; path: string; newFile: boolean }
  | { ok: false; reason: string };

export type FileTargetAuthorization =
  | { ok: true; path: string }
  | { ok: false; reason: string };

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

function canonicalTarget(location: string): string | undefined {
  try {
    return canonicalPath(location);
  } catch (error) {
    if (!missingPath(error)) return undefined;
    const parent = path.dirname(location);
    return parent === location ? location : path.join(canonicalTarget(parent) ?? location, path.basename(location));
  }
}

export function authorizeFileTarget(root: string, requested: string): FileTargetAuthorization {
  let realRoot: string;
  try {
    realRoot = canonicalPath(root);
  } catch (error) {
    if (!missingPath(error)) throw error;
    return { ok: false, reason: OUTSIDE };
  }
  const resolved = requestedRelative(root, requested);
  if ('reason' in resolved) return { ok: false, reason: resolved.reason };
  const { relative } = resolved;
  const refusal = createRequestedTargetCheck(root)(relative) ?? checkProtectedPath(relative);
  if (refusal !== undefined) return { ok: false, reason: refusal };
  const realTarget = canonicalTarget(path.resolve(root, relative));
  if (realTarget === undefined) return { ok: false, reason: OUTSIDE };
  const canonicalRefusal = checkRealTarget(realRoot, realTarget) ?? checkProtectedPath(path.relative(realRoot, realTarget));
  if (canonicalRefusal !== undefined) return { ok: false, reason: canonicalRefusal };
  return { ok: true, path: realTarget };
}

export function unresolvableFileTarget(root: string, requested: string): string | undefined {
  try {
    canonicalPath(root);
  } catch {
    return undefined;
  }
  const resolved = requestedRelative(root, requested);
  if ('reason' in resolved) return undefined;
  const { relative } = resolved;
  if (isSecretPath(relative) || checkProtectedPath(relative) !== undefined) return undefined;
  const lexical = path.resolve(root, relative);
  const resolvedRoot = path.resolve(root);
  if (lexical !== resolvedRoot && !lexical.startsWith(`${resolvedRoot}${path.sep}`)) return undefined;
  return canonicalTarget(lexical) === undefined ? lexical : undefined;
}

export function resolveAuthorizedFileTarget(filePath: string): FileTargetResult {
  return existsSync(filePath) ? classifyTextFile(filePath) : { ok: true, path: filePath, newFile: true };
}

export function resolveFileTarget(root: string, requested: string): FileTargetResult {
  const authorized = authorizeFileTarget(root, requested);
  if (!authorized.ok) return authorized;
  return resolveAuthorizedFileTarget(authorized.path);
}
