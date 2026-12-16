import type { RemoteEntry } from './attach.js';
import type { ServerFrame } from './protocol-frames.js';
import { createRemoteTranscriptSource, type RemoteTranscriptSource } from './transcript-source.js';

// The per-process transcript sources one remote entry hands out and routes into. The entry's own
// source tails the owner's process; a delegated child's projected tab tails its own, keyed by its
// far-side process id, and a source buffered for a process before its tab existed wins over both —
// the replayed history a reattach sends ahead of the tabs it rebuilds.
export function resolveEntryTranscript(
  entry: RemoteEntry, processId: string | undefined, childProcessId: string | undefined,
): RemoteTranscriptSource {
  const buffered = processId === undefined ? undefined : entry.transcripts?.get(processId);
  if (buffered !== undefined) return buffered;
  if (childProcessId !== undefined) return childTranscriptSource(entry, childProcessId);
  if (processId !== undefined) entry.ownerTranscriptId = processId;
  return entry.transcript;
}

// Route one inbound transcript frame to the source its process id names: a known child's (or a
// buffered, not-yet-projected process's) own source, and everything else — a frame with no id, or
// the entry owner's — to the entry source.
export function pushEntryTranscript(
  entry: RemoteEntry, frame: Extract<ServerFrame, { type: 'transcript' }>,
): void {
  if (frame.id === undefined || frame.id === entry.ownerTranscriptId) {
    entry.transcript.push(frame.blocks, frame.error);
    return;
  }
  childTranscriptSource(entry, frame.id).push(frame.blocks, frame.error);
}

export function childTranscriptSource(entry: RemoteEntry, processId: string): RemoteTranscriptSource {
  entry.transcripts ??= new Map();
  let source = entry.transcripts.get(processId);
  if (source === undefined) {
    source = createRemoteTranscriptSource();
    entry.transcripts.set(processId, source);
  }
  return source;
}
