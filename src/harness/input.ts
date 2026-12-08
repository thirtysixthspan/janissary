// Janissary types commands into a harness PTY on the user's behalf — a scheduled command firing,
// or a `send <label> <text>` command — as one burst write followed by a separately delayed Enter.
// A burst write is exactly what a terminal delivers for a paste, so harnesses whose composers
// classify such input that way are given the framing a paste carries: the text wrapped in
// bracketed-paste markers, which routes it through their explicit-paste path and keeps the
// delayed Enter an unconditional submit. codex's composer is the one harness that needs this
// today: without the framing it classifies the write as a paste burst and suppresses any Enter
// within 120ms of the last burst character — inserting a newline instead of submitting, with the
// window stretching further the longer the command is. Harnesses without that behavior, and
// anything else that can live behind the harness view (an ssh tab runs programs that never asked
// for paste framing), are written plain.
import type { WriteBoundary } from './write-boundary.js';

const PASTE_FRAME_NAMES = new Set(['codex']);
const PASTE_START = '\u{1B}[200~';
const PASTE_END = '\u{1B}[201~';
export const ENTER_DELAY_MS = 50;

// The PTY as prompt writers reach it. `boundary` is present on the live PTY manager: it serializes
// automated writers on one PTY and holds human typing out of the paste-and-Enter span. A writer
// without one (a test double, a plugin terminal) just writes.
export type HarnessPty = {
  input: (id: string, data: string) => void;
  boundary?: WriteBoundary;
};

export function typeIntoHarness(
  pty: HarnessPty,
  ptyId: string,
  name: string,
  text: string,
  onWritten?: () => void,
  onDropped?: () => void,
): void {
  const payload = PASTE_FRAME_NAMES.has(name) ? `${PASTE_START}${text}${PASTE_END}` : text;
  const boundary = pty.boundary;
  if (boundary === undefined) {
    pty.input(ptyId, payload);
    onWritten?.();
    setTimeout(() => {
      try {
        pty.input(ptyId, '\r');
      } catch {
        onDropped?.();
      }
    }, ENTER_DELAY_MS);
    return;
  }
  boundary.acquire(ptyId, (lease) => {
    try {
      pty.input(ptyId, payload);
    } catch (error) {
      // A failed paste must not leave the lease held, and must not submit whatever the
      // composer already holds.
      if (onDropped === undefined) {
        lease.release();
        throw error;
      }
      onDropped();
      try {
        lease.release();
      } catch {
        // The failed write was already reported; a secondary release failure must not escape.
      }
      return;
    }
    onWritten?.();
    setTimeout(() => {
      try {
        // A PTY closed or replaced under the lease must not receive the submit meant for the old one.
        if (boundary.owns(lease)) pty.input(ptyId, '\r');
      } catch {
        onDropped?.();
      } finally {
        try {
          lease.release();
        } catch {
          // This write's outcome is already settled; a held-input replay failure must not escape the timer.
        }
      }
    }, ENTER_DELAY_MS);
  }, onDropped);
}
