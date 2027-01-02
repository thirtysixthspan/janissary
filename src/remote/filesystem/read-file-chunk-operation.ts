import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import path from 'node:path';
import { errorCode } from '../../error-text.js';
import { canonicalPath, foldCase, tryCanonicalPathMissingLeaf } from '../../file/read/canonical.js';
import { checkProtectedPath, createRealTargetCheck } from '../../file/read/policy.js';
import { boundedInteger, requireBoundedInteger, requireString, stringValue } from './argument-checks.js';
import { descriptorFor, type OperationContext } from './operation-types.js';
import { resultDecoders } from './result-decoders.js';

const CHUNK_BYTES = 512 * 1024;

type ChunkAuthorizationSetup = {
  realRoot: string;
  checkRealTarget: ReturnType<typeof createRealTargetCheck>;
};

// The canonical root and home-secret anchors are derived once per copy, at its first chunk, and
// reused for its later chunks; the target spelling and verdict are still computed fresh per chunk.
const authorizationSetups = new Map<string, ChunkAuthorizationSetup>();

function authorizationSetupFor(
  root: string, requested: string, offset: number,
): { key: string; setup: ChunkAuthorizationSetup } {
  const key = JSON.stringify([root, requested]);
  const cached = offset === 0 ? undefined : authorizationSetups.get(key);
  if (cached !== undefined) return { key, setup: cached };
  const realRoot = canonicalPath(root);
  const setup: ChunkAuthorizationSetup = { realRoot, checkRealTarget: createRealTargetCheck(realRoot) };
  if (authorizationSetups.size >= 16) authorizationSetups.clear();
  authorizationSetups.set(key, setup);
  return { key, setup };
}

function canonicalProtectedFailure(realRoot: string, realTarget: string) {
  const segments = path.relative(realRoot, realTarget).split(path.sep);
  const clone = segments[2];
  const rest = foldCase(segments[0] ?? '') === '.janissary'
    && foldCase(segments[1] ?? '') === 'workspace'
    && clone !== undefined
    && foldCase(clone) !== '.git'
    && foldCase(clone) !== '.janissary'
    ? segments.slice(3)
    : segments;
  return checkProtectedPath(rest.join(path.sep));
}

async function readFileChunk(
  context: OperationContext, args: { path: string; offset: number },
): Promise<{ content: string; size: number; modified: number }> {
  const { key, setup } = authorizationSetupFor(context.root, args.path, args.offset);
  const realTarget = tryCanonicalPathMissingLeaf(path.resolve(context.root, args.path));
  const failure = realTarget === undefined
    ? 'Outside the workspace'
    : setup.checkRealTarget(realTarget) ?? canonicalProtectedFailure(setup.realRoot, realTarget);
  if (failure !== undefined) {
    authorizationSetups.delete(key);
    throw new Error(`${failure}: ${args.path}.`);
  }
  let handle;
  try {
    handle = await open(path.join(context.root, args.path), constants.O_RDONLY | constants.O_NONBLOCK);
  } catch (error) {
    authorizationSetups.delete(key);
    const code = errorCode(error);
    if (code === 'ENOENT' || code === 'ENOTDIR') throw new Error(`open: ${args.path}: no such file`, { cause: error });
    throw error;
  }
  try {
    const stats = await handle.stat();
    if (!stats.isFile()) throw new Error(`open: ${path.basename(args.path)}: not a media file.`);
    const buffer = Buffer.alloc(CHUNK_BYTES);
    const { bytesRead } = await handle.read({ buffer, offset: 0, length: CHUNK_BYTES, position: args.offset });
    if (bytesRead < CHUNK_BYTES) authorizationSetups.delete(key);
    return {
      content: buffer.subarray(0, bytesRead).toString('base64'),
      size: stats.size,
      modified: Math.round(stats.mtimeMs),
    };
  } catch (error) {
    authorizationSetups.delete(key);
    throw error;
  } finally {
    await handle.close();
  }
}

export const readFileChunkOperation = descriptorFor<'read-file-chunk'>()({
  valid: (args) => stringValue(args.path)
    && boundedInteger(args.offset, 0, Number.MAX_SAFE_INTEGER),
  decode: (args) => ({
    path: requireString(args.path),
    offset: requireBoundedInteger(args.offset, 0, Number.MAX_SAFE_INTEGER),
  }),
  paths: (args) => [args.path],
  decodeResult: resultDecoders['read-file-chunk'],
  run: (context, args) => readFileChunk(context, args),
});
