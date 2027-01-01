import { ProviderRequestError, type ProviderCapability } from './contract.js';
import { errorFirstLine } from '../error-text.js';
import { isTimeout } from './error-text.js';

export function attemptSignal(capability: ProviderCapability, timeoutMs: number): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  return capability.signal ? AbortSignal.any([capability.signal, timeout]) : timeout;
}

export function classifyRequestError(
  signal: AbortSignal | undefined,
  error: unknown,
  timeoutMs: number,
): unknown {
  if (signal?.aborted === true) return error;
  if (isTimeout(error)) return new ProviderRequestError(`timed out after ${timeoutMs / 1000} s`);
  return new ProviderRequestError(errorFirstLine(error, 'provider request failed'));
}
