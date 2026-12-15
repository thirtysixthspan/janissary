import { encodeFrame } from '../protocol.js';
import type { RemoteFrame, ServerFrame } from '../protocol-frames.js';
import { PENDING_BUFFER_BUDGET_BYTES } from '../serve-detach.js';

// Output, retained-history, and exit frames whose process id has no listener yet.
//
// A detached peer flushes its whole replay buffer the instant it accepts an attach
// (`DetachedPeer.accept`), which is the right thing for the case that machinery was built for: the
// tabs were already open and only the transport had gone. A session attached after janissary
// restarted has no tabs at all, and the frames arrive before the ones it is about to build — so
// dropping what has no listener would lose the first burst of every attached process.
//
// Bounded by the same budget the far side holds itself to, and for the same reason: a peer that
// replays a megabyte into a janissary whose tabs never arrive must not grow this without limit. The
// oldest frames go first, which is what the truncation line the local side already has reports.

export type PendingFrame = Extract<ServerFrame, { type: 'output' | 'exit' | 'shell-history' | 'gate-event' | 'busy-transition' | 'resume-event' | 'resume-cancel' | 'child-created' | 'child-state' | 'child-closed' }>;

export type PendingChildFrame = Extract<PendingFrame, { type: 'child-created' | 'child-state' | 'child-closed' }>;

const CHILD_FRAME_TYPES: ReadonlySet<PendingFrame['type']> = new Set(['child-created', 'child-state', 'child-closed']);

export function isChildFrame(frame: PendingFrame): frame is PendingChildFrame {
  return CHILD_FRAME_TYPES.has(frame.type);
}

// Keyed by every `PendingFrame` kind, so a kind added to the union without a row here fails to compile.
const PROCESS_FRAME_TYPES: Record<PendingFrame['type'], true> = {
  'output': true, 'exit': true, 'shell-history': true, 'gate-event': true, 'busy-transition': true,
  'resume-event': true, 'resume-cancel': true, 'child-created': true, 'child-state': true, 'child-closed': true,
};

// Whether an inbound frame is addressed to a process id and so belongs to the session router.
export function isProcessFrame(frame: RemoteFrame): frame is PendingFrame {
  return Object.hasOwn(PROCESS_FRAME_TYPES, frame.type);
}

// The encoded length is kept beside each frame so a claim subtracts only what left, instead of
// re-encoding every survivor to recompute the total.
type HeldFrame = { frame: PendingFrame; bytes: number };

export class PendingFrames {
  private frames: HeldFrame[] = [];
  private bytes = 0;
  private dropped = false;

  hold(frame: PendingFrame): void {
    const bytes = encodeFrame(frame).length;
    this.frames.push({ frame, bytes });
    this.bytes += bytes;
    while (this.bytes > PENDING_BUFFER_BUDGET_BYTES) {
      const removed = this.frames.shift();
      if (!removed) break;
      this.bytes -= removed.bytes;
      this.dropped = true;
    }
  }

  // Everything held for this id, in arrival order, removed from the buffer. Arrival order is the
  // whole point: a process's output and the exit that ends it must reach its tab in the sequence the
  // far side produced them, or the tab shows a session that ended before it spoke.
  claim(id: string): PendingFrame[] {
    const claimed = this.frames.filter((held) => held.frame.id === id);
    if (claimed.length === 0) return [];
    this.frames = this.frames.filter((held) => held.frame.id !== id);
    this.bytes -= claimed.reduce((total, held) => total + held.bytes, 0);
    return claimed.map((held) => held.frame);
  }

  // Every delegated-child frame still held, in arrival order, removed from the buffer. A child
  // frame is addressed to a run rather than to one process's tab, so an attach that settles
  // without claiming it still has the caller-side projection to hand it to; its bytes leave too,
  // so the budget keeps describing only what is still held.
  claimChildren(): PendingChildFrame[] {
    const kept: HeldFrame[] = [];
    const claimed: PendingChildFrame[] = [];
    let bytes = this.bytes;
    for (const held of this.frames) {
      if (!isChildFrame(held.frame)) { kept.push(held); continue; }
      claimed.push(held.frame);
      bytes -= held.bytes;
    }
    this.frames = kept;
    this.bytes = bytes;
    return claimed;
  }

  // Whether anything was dropped since this was last asked, clearing the flag so one overflow is
  // reported once rather than on every subsequent attach.
  overflowed(): boolean {
    const dropped = this.dropped;
    this.dropped = false;
    return dropped;
  }

  clear(): void {
    this.frames = [];
    this.bytes = 0;
    this.dropped = false;
  }
}
