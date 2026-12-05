import { readFileSync, statSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { failureResult, fileOperationReason, type FileOperationResult } from '../file-navigator/file-operation-result.js';
import { FILE_POLICY_MAX_BYTES } from '../file-read/policy.js';
import { decodeText } from '../file-read/read.js';

export function readBoundedRegularFile(realPath: string): FileOperationResult<Buffer> {
  const stats = statSync(realPath);
  if (!stats.isFile()) return failureResult<Buffer>('Not a text file');
  if (stats.size > FILE_POLICY_MAX_BYTES) return failureResult<Buffer>('File too large (>5 MB)');
  const bytes = readFileSync(realPath);
  if (bytes.byteLength > FILE_POLICY_MAX_BYTES) return failureResult<Buffer>('File too large (>5 MB)');
  return { ok: true, value: bytes };
}

export function readBoundedEditorFile(
  realPath: string,
  maxBytes: number,
  tooLarge: (bytes: number) => string,
): FileOperationResult<string> {
  try {
    const stats = statSync(realPath);
    if (!stats.isFile()) return failureResult<string>('Not a text file');
    if (stats.size > maxBytes) return failureResult<string>(tooLarge(stats.size));
    const bytes = readFileSync(realPath);
    if (bytes.byteLength > maxBytes) return failureResult<string>(tooLarge(bytes.byteLength));
    const text = decodeText(bytes);
    if (text === undefined) return failureResult<string>('Not a text file');
    return { ok: true, value: text };
  } catch (error) {
    return failureResult<string>(fileOperationReason(error));
  }
}

export async function readBoundedEditorFileAsync(
  realPath: string,
  maxBytes: number,
  tooLarge: (bytes: number) => string,
): Promise<FileOperationResult<string>> {
  try {
    const stats = await stat(realPath);
    if (!stats.isFile()) return failureResult<string>('Not a text file');
    if (stats.size > maxBytes) return failureResult<string>(tooLarge(stats.size));
    const bytes = await readFile(realPath);
    if (bytes.byteLength > maxBytes) return failureResult<string>(tooLarge(bytes.byteLength));
    const text = decodeText(bytes);
    if (text === undefined) return failureResult<string>('Not a text file');
    return { ok: true, value: text };
  } catch (error) {
    return failureResult<string>(fileOperationReason(error));
  }
}
