import type { RemoteFrame, RemoteProcessState } from '../../protocol-frames.js';
import { isRecord, isShellMarkerNonce } from '../../../value-guards.js';
import { isKeepAliveSetting, type KeepAliveSetting } from '../../../harness/keep/alive/setting.js';

// The result type and value-shape predicates every frame decoder is built from, in one place so the
// dispatcher and each family module refuse a frame with the same text and check a field the same way.

export type DecodeResult = RemoteFrame | { error: string };

export function malformed(type: string): DecodeResult {
  return { error: `Malformed remote frame "${type}".` };
}

export function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

export function optionalNonEmptyString(value: unknown): value is string | undefined {
  return value === undefined || nonEmptyString(value);
}

export function positiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

export function nonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function decodeShellMarker(value: unknown): RemoteProcessState['shell'] | false {
  if (value === undefined) return undefined;
  if (!isRecord(value) || !isShellMarkerNonce(value.nonce)) return false;
  return { nonce: value.nonce };
}

export function decodeKeepAliveSetting(value: unknown): KeepAliveSetting | undefined | false {
  if (value === undefined) return undefined;
  if (!isKeepAliveSetting(value)) return false;
  return {
    minutes: value.minutes,
    ...(value.limitMinutes !== undefined && { limitMinutes: value.limitMinutes }),
  };
}
