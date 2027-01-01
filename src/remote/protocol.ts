// The frame contract shared by both ends of a remote janissary session: imported by
// `janus remote-serve` on the far side and by the local channel on this one, so there is exactly
// one definition of what may cross the wire. It carries its own version constant, checked at the
// handshake, plus the codec — newline-delimited JSON with base64 payloads, which is
// `JSON.parse`/`JSON.stringify` and `Buffer`, so it needs no module of its own.

// The contract's version, checked at the handshake. It covers what the frames *carry*, not only
// their shape: a field one end fills in and the other is expected to honor is as much a contract as
// a new frame type, because an end that merely ignores it looks healthy while doing the wrong
// thing. That is why the handshake admits only an exact match, and why a peer parked across an
// upgrade is refused at relay time by the version its peer record carries, not by the version the
// relaying process announces.
//
// Version 57 is the current version. Its per-version rationale, and that of every version before
// it, lives in the protocol-versions section of `product/specs/remote-server.md`, not here: add
// the next bump's entry there, and leave only this invariant beside the constant.
export const REMOTE_PROTOCOL_VERSION = 57;

// The single line that flips the channel from a raw terminal to a framed transport. Chosen so it
// cannot occur in ordinary ssh banner, motd, or authentication output.
export const HANDSHAKE_SENTINEL = '__JANUS_REMOTE__';

export type RemoteHandshake = { version: number; session?: string; refusal?: string };

// The frame shapes live in `protocol-frames.ts`; this module is the codec over them.
import { BINARY_FIELDS } from './base64-fields.js';
import { decodeKnownFrame } from './frame/decode/index.js';
import type { RemoteFrame } from './protocol-frames.js';
import { CLIENT_FRAME_TYPES, SERVER_FRAME_TYPES } from './frame/type-tables.js';

// A predicate rather than a bare membership test, so the narrowed type reaches `decodeKnownFrame`
// and its switch can be exhaustive over the union instead of over `string`.
function isRemoteFrameType(type: string): type is RemoteFrame['type'] {
  return Object.hasOwn(CLIENT_FRAME_TYPES, type) || Object.hasOwn(SERVER_FRAME_TYPES, type);
}

function encodeText(text: string): string {
  return Buffer.from(text, 'utf8').toString('base64');
}

// Terminal bytes and rendered transcript blocks travel base64-encoded so no control byte, escape
// sequence, or embedded newline in a payload can ever be mistaken for framing. Which fields those
// are lives with the frame union; this is one pass over that declaration.
function toWire(frame: RemoteFrame): Record<string, unknown> {
  const wire: Record<string, unknown> = { ...frame };
  const fields = BINARY_FIELDS[frame.type];
  for (const field of fields) {
    const value = wire[field.field];
    if (value === undefined) continue;
    if (field.shape === 'text') wire[field.field] = encodeText(value as string);
    else if (field.shape === 'list') wire[field.field] = (value as string[]).map((item) => encodeText(item));
    else {
      const { inner } = field;
      wire[field.field] = (value as Record<string, unknown>[]).map((item) => ({
        ...item,
        [inner]: encodeText(item[inner] as string),
      }));
    }
  }
  return wire;
}

export function encodeFrame(frame: RemoteFrame): string {
  return JSON.stringify(toWire(frame));
}

// Parse one line into a frame, rejecting anything outside the union rather than ignoring it — an
// unrecognized frame means the two ends disagree about the contract, which is not a thing to
// silently skip past.
//
// A line that is not a JSON object at all is a different thing, and says so with `stray`. `ssh -t`
// folds the far side's stderr into the same tty the frames travel on, so anything the remote prints
// outside the protocol — node-pty's own write-error log among them — arrives here looking like a
// frame and is not one. That is terminal output, not a contract disagreement, and the caller is
// what decides the difference (see `RemoteChannel.dispatch`).
export function decodeFrame(line: string): RemoteFrame | { error: string; stray?: true } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    return { error: `Malformed remote frame: ${line.slice(0, 80)}`, stray: true };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { error: 'Malformed remote frame: not an object.', stray: true };
  }
  const record = parsed as Record<string, unknown>;
  const type = record.type;
  if (typeof type !== 'string' || !isRemoteFrameType(type)) {
    return { error: `Unknown remote frame type "${String(type)}".` };
  }
  return decodeKnownFrame(type, record);
}

export function encodeHandshake(session?: string, refusal?: string): string {
  return `${HANDSHAKE_SENTINEL} ${JSON.stringify({ version: REMOTE_PROTOCOL_VERSION, session, refusal })}`;
}

// Read the handshake line's payload, rejecting a protocol version this build does not speak. The
// message names both versions so it is obvious which side is behind.
export function parseHandshake(line: string): RemoteHandshake | { error: string; refused?: boolean } {
  const payload = line.slice(line.indexOf(HANDSHAKE_SENTINEL) + HANDSHAKE_SENTINEL.length).trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return { error: 'Malformed remote handshake.' };
  }
  if (typeof parsed !== 'object' || parsed === null) return { error: 'Malformed remote handshake.' };
  const record = parsed as Record<string, unknown>;
  const version = typeof record.version === 'number' ? record.version : -1;
  if (version !== REMOTE_PROTOCOL_VERSION) {
    return {
      error: `Remote janissary speaks protocol version ${version}; this one speaks ${REMOTE_PROTOCOL_VERSION}. `
        + 'Update janissary so both hosts match.',
      refused: true,
    };
  }
  if (typeof record.refusal === 'string') return { error: record.refusal, refused: true };
  if (record.session !== undefined && (typeof record.session !== 'string' || !/^[a-f\d-]{36}$/.test(record.session))) {
    return { error: 'Malformed remote session id.' };
  }
  return { version, ...(typeof record.session === 'string' && { session: record.session }) };
}

// How many trailing characters of `text` must be held back because they could be the start of
// `sentinel` split across two reads. Normally zero, so pre-handshake bytes — including a
// newline-less `password:` prompt — reach the terminal the moment they arrive.
export function heldBackLength(text: string, sentinel = HANDSHAKE_SENTINEL): number {
  const most = Math.min(text.length, sentinel.length - 1);
  for (let n = most; n > 0; n--) {
    if (text.endsWith(sentinel.slice(0, n))) return n;
  }
  return 0;
}
