import { existsSync } from 'node:fs';
import path from 'node:path';
import { checkProtectedPath, createRequestedTargetCheck, type FilePolicyFailure } from '../file-read/policy.js';
import { readBoundedEditorFile } from '../file-write/bounded-read.js';
import { EDITOR_MAX_BYTES, editorSizeRefusal } from '../openers/editor.js';

export type FileTargetResult =
  | { ok: true; path: string; newFile: boolean }
  | { ok: false; reason: string };

export type HarnessLaunch = { workspaceDir?: string };

const OUTSIDE = 'Outside the workspace';

export function harnessFileRoot(launch: HarnessLaunch, projectDir: string): string {
  return launch.workspaceDir ?? projectDir;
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

export function resolveFileTarget(root: string, requested: string): FileTargetResult {
  const resolved = requestedRelative(root, requested);
  if ('reason' in resolved) return { ok: false, reason: resolved.reason };
  const { relative } = resolved;
  const refusal = createRequestedTargetCheck(root)(relative) ?? checkProtectedPath(relative);
  if (refusal !== undefined) return { ok: false, reason: refusal };
  const target = path.resolve(root, relative);
  return existsSync(target) ? classifyTextFile(target) : { ok: true, path: target, newFile: true };
}
