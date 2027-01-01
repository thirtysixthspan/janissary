// Claude can split a long raw write into several pastes and miss the following Enter.
// Codex can interpret a quick Enter after a burst as a newline. Both accept bracketed
// paste as a single input. Keep other targets plain since SSH can run arbitrary programs.
import { messageBus } from '../bus.js';
import type { WriteBoundary, WriteLease } from './write-boundary.js';

const PASTE_FRAME_NAMES = new Set(['claude', 'codex']);
const PASTE_START = '\u{1B}[200~';
const PASTE_END = '\u{1B}[201~';
export const ENTER_DELAY_MS = 50;

// The PTY as prompt writers reach it. `boundary` is present on the live PTY manager: it serializes
// automated writers on one PTY and holds human typing out of the paste-and-Enter span. A writer
// without one (a test double, a plugin terminal) just writes.
export type HarnessPty = {
  input: (id: string, data: string) => void | false;
  boundary?: WriteBoundary;
};

export function typeIntoHarness(
  pty: HarnessPty,
  ptyId: string,
  name: string,
  text: string,
  onFinished?: (submitted: boolean) => void,
  detectRejection = false,
): void {
  const payload = PASTE_FRAME_NAMES.has(name) ? `${PASTE_START}${text}${PASTE_END}` : text;
  const boundary = pty.boundary;
  const write = (lease?: WriteLease): void => {
    const finish = (submitted: boolean, enterWritten = false): void => {
      try {
        lease?.release();
      } catch {
        // A held-input replay failure must not prevent the write's completion.
      }
      if (enterWritten) messageBus.emit('pty', { type: 'prompt-submitted', id: ptyId });
      onFinished?.(submitted);
    };
    if (pty.input(ptyId, payload) === false && detectRejection) {
      finish(false);
      return;
    }
    setTimeout(() => {
      let submitted = false;
      let enterWritten = false;
      try {
        // A PTY closed or replaced under the lease must not receive the submit meant for the old one.
        if (lease === undefined || boundary?.owns(lease)) {
          enterWritten = pty.input(ptyId, '\r') !== false;
          submitted = enterWritten || !detectRejection;
        }
      } catch {
        // A failed delayed submit has no synchronous caller to receive the error.
      } finally {
        finish(submitted, enterWritten);
      }
    }, ENTER_DELAY_MS);
  };
  if (boundary === undefined) write();
  else boundary.acquire(ptyId, write, () => { onFinished?.(false); });
}
