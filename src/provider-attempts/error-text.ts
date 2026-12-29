import { hasErrorCode } from '../error-text.js';

export function firstLine(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const first = message.split(/\r?\n/u, 1)[0]?.trim().replace(/[.!?]+$/u, '');
  return first || 'provider request failed';
}

export function isTimeout(error: unknown): boolean {
  if (!(error instanceof Error) || isAbortError(error)) return false;
  return error.name === 'TimeoutError'
    || hasErrorCode(error, 'ETIMEDOUT')
    || isKilledChildProcess(error);
}

function isAbortError(error: Error): boolean {
  return error.name === 'AbortError' || hasErrorCode(error, 'ABORT_ERR');
}

function isKilledChildProcess(error: Error): boolean {
  return 'killed' in error && error.killed === true;
}
