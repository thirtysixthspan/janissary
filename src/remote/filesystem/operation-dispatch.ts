import type { MaybePromise } from '../../maybe-promise.js';
import type {
  RemoteFilesystemArgumentsByOperation, RemoteFilesystemOperation, RemoteFilesystemRequest,
} from '../protocol-frames.js';
import { operationDescriptor, type RemoteFilesystemOperationResult } from './operations.js';
import type { OperationContext } from './operation-types.js';

export function runFilesystemOperation<K extends RemoteFilesystemOperation>(
  operation: K, context: OperationContext, args: RemoteFilesystemArgumentsByOperation[K],
): MaybePromise<RemoteFilesystemOperationResult<K>> {
  const run = operationDescriptor(operation).run as (
    context: OperationContext, typedArgs: RemoteFilesystemArgumentsByOperation[K],
  ) => MaybePromise<RemoteFilesystemOperationResult<K>>;
  return run(context, args);
}

export function filesystemPaths<K extends RemoteFilesystemOperation>(
  operation: K, args: RemoteFilesystemArgumentsByOperation[K],
): string[] {
  const paths = operationDescriptor(operation).paths as (
    typedArgs: RemoteFilesystemArgumentsByOperation[K],
  ) => string[];
  return paths(args);
}

export function filesystemRefusal<K extends RemoteFilesystemOperation>(
  operation: K, args: RemoteFilesystemArgumentsByOperation[K], attempted: string[], reason: string,
): { classified: true; value: unknown } | { classified: false } {
  const refusal = operationDescriptor(operation).refusal as (
    (typedArgs: RemoteFilesystemArgumentsByOperation[K], attempted: string[], reason: string) => unknown
  ) | undefined;
  return refusal
    ? { classified: true, value: refusal(args, attempted, reason) }
    : { classified: false };
}

export function filesystemRequestFrame<K extends RemoteFilesystemOperation>(
  session: string, request: string, operation: K, args: RemoteFilesystemArgumentsByOperation[K],
): RemoteFilesystemRequest<K> {
  return { type: 'filesystem-request', session, request, operation, args };
}
