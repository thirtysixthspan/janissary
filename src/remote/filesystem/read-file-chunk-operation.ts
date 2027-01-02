import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import path from 'node:path';
import { errorCode } from '../../error-text.js';
import { createRequestedTargetCheck } from '../../file/read/policy.js';
import { boundedInteger, requireBoundedInteger, requireString, stringValue } from './argument-checks.js';
import { descriptorFor, type OperationContext } from './operation-types.js';
import { resultDecoders } from './result-decoders.js';

const CHUNK_BYTES = 512 * 1024;

async function readFileChunk(
  context: OperationContext, args: { path: string; offset: number },
): Promise<{ content: string; size: number; modified: number }> {
  const failure = createRequestedTargetCheck(context.root)(args.path);
  if (failure !== undefined) throw new Error(`${failure}: ${args.path}.`);
  let handle;
  try {
    handle = await open(path.join(context.root, args.path), constants.O_RDONLY | constants.O_NONBLOCK);
  } catch (error) {
    const code = errorCode(error);
    if (code === 'ENOENT' || code === 'ENOTDIR') throw new Error(`open: ${args.path}: no such file`, { cause: error });
    throw error;
  }
  try {
    const stats = await handle.stat();
    if (!stats.isFile()) throw new Error(`open: ${path.basename(args.path)}: not a media file.`);
    const buffer = Buffer.alloc(CHUNK_BYTES);
    const { bytesRead } = await handle.read({ buffer, offset: 0, length: CHUNK_BYTES, position: args.offset });
    return {
      content: buffer.subarray(0, bytesRead).toString('base64'),
      size: stats.size,
      modified: Math.round(stats.mtimeMs),
    };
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
