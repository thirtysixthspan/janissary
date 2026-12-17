import { constants, type BigIntStats } from 'node:fs';
import { lstat, open, realpath } from 'node:fs/promises';
import { constants as osConstants } from 'node:os';
import path from 'node:path';
import { realContainedPath } from '../path-containment.js';
import { confinedOpenError, directoryConfinement } from './confinement.js';
import { directoryFileDescriptor } from './descriptor.js';

type FileIdentity = Pick<BigIntStats, 'dev' | 'ino'>;
export type DirectoryGrant = Readonly<FileIdentity & { root: string }>;

type DirectoryRequestPath = { relative: string; directoryLocation?: string };

export function parseDirectoryRequestPath(url: string | undefined): DirectoryRequestPath | 400 | 404 {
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
  const validated = segments.filter(Boolean);
  const relative = validated.join(path.sep);
  if (pathname.endsWith('/')) return { relative };
  const query = url.slice(pathname.length);
  const encodedPath = validated.map((segment) => encodeURIComponent(segment)).join('/');
  return { relative, directoryLocation: `/${encodedPath}/${query}` };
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
    if (index?.stats.isFile()) return { ...index, name: 'index.html', isIndex: true };
    return;
  }
  if (target.stats.isFile()) return { ...target, name: path.basename(relative), isIndex: false };
}

async function openByRealPath(grant: DirectoryGrant, relative: string) {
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
    return { handle, size: Number(opened.size), name: target.name, isIndex: target.isIndex };
  } finally {
    if (!accepted) await handle.close();
  }
}

async function openUnderGrant(
  grant: DirectoryGrant, relative: string, confinement: NonNullable<ReturnType<typeof directoryConfinement>>,
) {
  const root = await open(grant.root, confinement.rootFlags);
  let fd = -1;
  let isIndex = true;
  try {
    try {
      const identity = await root.stat({ bigint: true });
      if (!identity.isDirectory() || !sameIdentity(grant, identity)) return;
      // Try the index first so a directory only needs search permission.
      fd = await confinement.open(root.fd, path.join(relative, 'index.html'));
      if (fd === -osConstants.errno.ENOTDIR && relative) {
        isIndex = false;
        fd = await confinement.open(root.fd, relative);
      }
      if (fd < 0) throw confinedOpenError(fd);
    } finally {
      await root.close();
    }
  } catch (error) {
    if (fd >= 0) await directoryFileDescriptor(fd).close();
    throw error;
  }

  const handle = directoryFileDescriptor(fd);
  let accepted = false;
  try {
    const stats = await handle.stat();
    if (!stats.isFile() || !await rootMatches(grant)) return;
    accepted = true;
    return { handle, size: Number(stats.size), name: isIndex ? 'index.html' : path.basename(relative), isIndex };
  } finally {
    if (!accepted) await handle.close();
  }
}

export async function openDirectoryRequestFile(grant: DirectoryGrant, relative: string) {
  if (!await rootMatches(grant)) return;
  const confinement = directoryConfinement();
  return confinement ? openUnderGrant(grant, relative, confinement) : openByRealPath(grant, relative);
}
