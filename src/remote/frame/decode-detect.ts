import { malformed, nonEmptyString, type DecodeResult } from './decode-shared.js';
import { decodeOrigin } from './decode-root.js';
import { KEEP_ALIVE_STATES, type KeepAliveState } from '../../harness/keep-alive-setting.js';
import type { ResumeReset } from '../../harness/auto-resume.js';
import type { TimeOfDay } from '../../schedule/types.js';

// The decoders for the version-18 detection family — `capture-request`/`capture-reply` and
// `gate-event`/`busy-transition` — in their own module for the same reason `decode-history.ts`
// has one: `decode.ts` is the dispatcher, and four frame shapes are more validation than a
// dispatcher arm should hold.

// `new Date(timestamp).toISOString()`, which `harnessArtifactFilename` calls on every capturedAt
// this family carries, throws RangeError outside this range — a peer-supplied value must be bounded
// before it reaches that call rather than merely finite.
function validCapturedAt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && Math.abs(value) <= 8.64e15;
}

export function decodeCaptureRequest(record: Record<string, unknown>): DecodeResult {
  const { session, id, request } = record;
  const origin = decodeOrigin(record.origin);
  if (typeof session !== 'string' || !/^[a-f\d-]{36}$/.test(session) || !nonEmptyString(id) || !nonEmptyString(request)
    || origin === false) {
    return malformed('capture-request');
  }
  return { type: 'capture-request', session, id, request, ...(origin !== undefined && { origin }) };
}

export function decodeCaptureReply(record: Record<string, unknown>): DecodeResult {
  const { id, request, text, capturedAt } = record;
  if (!nonEmptyString(id) || !nonEmptyString(request)) return malformed('capture-reply');
  if (text === undefined && capturedAt === undefined) return { type: 'capture-reply', id, request };
  if (typeof text !== 'string' || !validCapturedAt(capturedAt)) {
    return malformed('capture-reply');
  }
  return { type: 'capture-reply', id, request, text: Buffer.from(text, 'base64').toString('utf8'), capturedAt };
}

export function decodeGateEvent(record: Record<string, unknown>): DecodeResult {
  const { id, message, capturedAt, capture } = record;
  if (!nonEmptyString(id) || !nonEmptyString(message)
    || !validCapturedAt(capturedAt)
    || !(capture === undefined || typeof capture === 'string')) return malformed('gate-event');
  return {
    type: 'gate-event', id, message, capturedAt,
    ...(capture !== undefined && { capture: Buffer.from(capture, 'base64').toString('utf8') }),
  };
}

// Whether a decoded frame carries a `ResumeReset` the client can act on: one of the three shapes
// `resumeInstant` resolves, with the numbers they need. A peer-supplied reset is validated here
// rather than trusted, because a malformed one reaches `resumeInstant`, which indexes a `Date` with
// it.
function isResumeReset(value: unknown): value is ResumeReset {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  const time = record.time as TimeOfDay | undefined;
  const validTime = typeof time === 'object' && time !== null
    && Number.isSafeInteger(time.hour) && time.hour >= 0 && time.hour <= 23
    && Number.isSafeInteger(time.minute) && time.minute >= 0 && time.minute <= 59;
  if (record.kind === 'at') return validTime;
  if (record.kind === 'on') {
    return validTime && Number.isSafeInteger(record.month) && (record.month as number) >= 0
      && (record.month as number) <= 11 && Number.isSafeInteger(record.day) && (record.day as number) >= 1;
  }
  return record.kind === 'in' && typeof record.ms === 'number' && Number.isFinite(record.ms) && record.ms >= 0;
}

export function decodeResumeEvent(record: Record<string, unknown>): DecodeResult {
  const { id, reset, capturedAt, capture } = record;
  if (!nonEmptyString(id) || !isResumeReset(reset)
    || !validCapturedAt(capturedAt)
    || !(capture === undefined || typeof capture === 'string')) return malformed('resume-event');
  return {
    type: 'resume-event', id, reset, capturedAt,
    ...(capture !== undefined && { capture: Buffer.from(capture, 'base64').toString('utf8') }),
  };
}

// The two resume frames that carry nothing but the spawn id: the client's ack and the far side's
// withdrawal.
export function decodeResumeAddressed(type: 'resume-ack' | 'resume-cancel', record: Record<string, unknown>): DecodeResult {
  const { id } = record;
  if (!nonEmptyString(id)) return malformed(type);
  return { type, id };
}

function isKeepAliveState(value: unknown): value is KeepAliveState {
  return typeof value === 'string' && (KEEP_ALIVE_STATES as readonly string[]).includes(value);
}

export function decodeKeepAliveState(record: Record<string, unknown>): DecodeResult {
  const { id, state } = record;
  if (!nonEmptyString(id) || !isKeepAliveState(state)) {
    return malformed('keep-alive-state');
  }
  return { type: 'keep-alive-state', id, state };
}

export function decodeBusyTransition(record: Record<string, unknown>): DecodeResult {
  const { id, busy, unread, unreadIfClear, keepUnread } = record;
  if (!nonEmptyString(id) || typeof busy !== 'boolean' || typeof unread !== 'boolean') return malformed('busy-transition');
  if (unreadIfClear !== undefined && unreadIfClear !== true) return malformed('busy-transition');
  if (keepUnread !== undefined && keepUnread !== true) return malformed('busy-transition');
  return { type: 'busy-transition', id, busy, unread, ...(unreadIfClear && { unreadIfClear }), ...(keepUnread && { keepUnread }) };
}
