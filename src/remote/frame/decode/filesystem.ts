import { stringValue } from '../../filesystem/argument-checks.js';
import { filesystemRequestFrame } from '../../filesystem/operation-dispatch.js';
import { isFilesystemOperation, isRemoteFilesystemOperationResult, operationDescriptor } from '../../filesystem/operations.js';
import { malformed, nonEmptyString, type DecodeResult } from './shared.js';
import { isRecord } from '../../../value-guards.js';

const REPLY = 'filesystem-reply';

function decodeRequest(record: Record<string, unknown>): DecodeResult {
  const operation = record.operation;
  if (!nonEmptyString(record.session) || !nonEmptyString(record.request)
    || !isFilesystemOperation(operation) || !isRecord(record.args)) return malformed('filesystem-request');
  const descriptor = operationDescriptor(operation);
  if (!descriptor.valid(record.args)) return malformed('filesystem-request');
  return filesystemRequestFrame(record.session, record.request, operation, descriptor.decode(record.args));
}

function decodeReply(record: Record<string, unknown>): DecodeResult {
  const hasResult = Object.hasOwn(record, 'result');
  const hasError = Object.hasOwn(record, 'error');
  if (!nonEmptyString(record.session) || !nonEmptyString(record.request)
    || hasResult === hasError || (hasError && !nonEmptyString(record.error))) return malformed(REPLY);
  if (hasError) {
    return { type: REPLY, session: record.session, request: record.request, error: record.error as string };
  }
  if (!isRemoteFilesystemOperationResult(record.result)) return malformed(REPLY);
  return { type: REPLY, session: record.session, request: record.request, result: record.result };
}

function decodeOpen(record: Record<string, unknown>): DecodeResult {
  if (!nonEmptyString(record.session)) return malformed('filesystem-open');
  const root = record.root;
  if (root === undefined) return { type: 'filesystem-open', session: record.session };
  return nonEmptyString(root)
    ? { type: 'filesystem-open', session: record.session, root }
    : malformed('filesystem-open');
}

export function decodeFilesystemFrame(type: string, record: Record<string, unknown>): DecodeResult {
  if (type === 'filesystem-close') {
    return nonEmptyString(record.session) ? { type, session: record.session } : malformed(type);
  }
  if (type === 'filesystem-open') return decodeOpen(record);
  if (type === 'filesystem-request') return decodeRequest(record);
  if (type === REPLY) return decodeReply(record);
  if (type === 'filesystem-event') {
    return nonEmptyString(record.session) && stringValue(record.path)
      ? { type, session: record.session, path: record.path }
      : malformed(type);
  }
  return { error: `Unknown remote frame type "${type}".` };
}
