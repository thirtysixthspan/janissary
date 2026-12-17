import { constants, type BigIntStats } from 'node:fs';
import { lstat, open, realpath } from 'node:fs/promises';
import path from 'node:path';
import { realContainedPath } from '../path-containment.js';

type FileIdentity = Pick<BigIntStats, 'dev' | 'ino'>;
export type DirectoryGrant = Readonly<FileIdentity & { root: string }>;

export function parseDirectoryRequestPath(url: string | undefined): string | 400 | 404 {
  if (!url?.startsWith('/')) return 400;
  const [pathname] = url.split('?', 1);
  let segments: string[];
  try {
    segments = pathname.split('/').map((segment) => decodeURIComponent(segment));
  } catch {
    return 400;
  }
  if (segments.some((segment) => segment.includes('\0'))) return 400;
  if (segments.some((segment) => segment.startsWith('.') || segment.includes('/') || segment.includes('\\'))) {
    return 404;
  }
  return segments.filter(Boolean).join(path.sep);
}

function sameIdentity(first: FileIdentity, second: FileIdentity): boolean {
  return first.dev === second.dev && first.ino === second.ino;
}

async function rootMatches(grant: DirectoryGrant): Promise<boolean> {
  if (await realpath(grant.root) !== grant.root) return false;
  const stats = await lstat(grant.root, { bigint: true });
  return stats.isDirectory() && sameIdentity(grant, stats);
}

async function resolveTarget(root: string, relative: string) {
  const absolute = await realContainedPath(root, relative);
  if (!absolute) return;
  return { absolute, stats: await lstat(absolute, { bigint: true }) };
}

async function resolveFile(root: string, relative: string) {
  const target = await resolveTarget(root, relative);
  if (!target) return;
  if (target.stats.isDirectory()) {
    const index = await resolveTarget(root, path.join(relative, 'index.html'));
    if (index?.stats.isFile()) return { ...index, name: 'index.html' };
    return;
  }
  if (target.stats.isFile()) return { ...target, name: path.basename(relative) };
}

export async function openDirectoryRequestFile(grant: DirectoryGrant, relative: string) {
  if (!await rootMatches(grant)) return;
  const target = await resolveFile(grant.root, relative);
  if (!target) return;
  const handle = await open(target.absolute, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  let accepted = false;
  try {
    const opened = await handle.stat({ bigint: true });
    if (!opened.isFile() || !sameIdentity(opened, target.stats)) return;
    const current = await resolveFile(grant.root, relative);
    if (!current || current.absolute !== target.absolute || !sameIdentity(opened, current.stats)) return;
    if (!await rootMatches(grant)) return;
    accepted = true;
    return { handle, size: Number(opened.size), name: target.name };
  } finally {
    if (!accepted) await handle.close();
  }
}
