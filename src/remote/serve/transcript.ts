import { createTranscriptSource } from '../../harness/transcript/sources.js';
import type { TranscriptSource } from '../../harness/transcript/source.js';
import type { ServerFrame } from '../protocol-frames.js';

// How often a harness's own session record is re-read and pushed, matching the local tailer's
// cadence (`src/harness/transcript/tailer.ts`).
const TRANSCRIPT_POLL_MS = 2000;

// The harness's session record lives in this machine's dot directory, so the ordinary source builder
// runs here and each poll's blocks are pushed to the local tailer, addressed by the process id they
// belong to: the entry's owner and every delegated child each follow their own record. A process
// already followed is a no-op, and one before its workspace is provisioned has no dot directory to
// read. The poll stops when the session does, whether it was shut down or attached away from.
export class RemoteTranscriptFollow {
  private follows = new Map<string, { source: TranscriptSource; timer: NodeJS.Timeout }>();

  constructor(private emit: (frame: ServerFrame) => void) {}

  follow(id: string, harness: string, dir: string | undefined, sessionId?: string): void {
    if (this.follows.has(id) || dir === undefined) return;
    const source = createTranscriptSource(harness, dir, Date.now(), dir, sessionId);
    if (!source) return;
    const timer = setInterval(() => {
      const result = source.poll();
      if (!Array.isArray(result)) {
        this.forget(id);
        this.emit({ type: 'transcript', id, blocks: result.blocks ?? [], error: result.error });
      } else if (result.length > 0) {
        this.emit({ type: 'transcript', id, blocks: result });
      }
    }, TRANSCRIPT_POLL_MS);
    timer.unref();
    this.follows.set(id, { source, timer });
  }

  forget(id: string): void {
    const followed = this.follows.get(id);
    if (followed === undefined) return;
    this.follows.delete(id);
    clearInterval(followed.timer);
    followed.source.dispose?.();
  }

  dispose(): void {
    for (const id of this.follows.keys()) this.forget(id);
  }
}
