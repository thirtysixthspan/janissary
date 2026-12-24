import { messageBus } from '../bus.js';
import type { HarnessPty } from '../harness/input.js';
import type { WriteBoundary } from '../harness/write-boundary.js';
import type { ServerFrame } from './protocol-frames.js';
import { buildHarnessDetection, type HarnessDetection, type ResumeHandlers } from './serve-processes-detect.js';
import type { PendingQuestions } from './serve-pending-questions.js';
import type { SpawnFrame } from './serve-processes-types.js';

// The process table as the far-side detection builder reads it: its raw write, its shared
// write boundary, and its per-process question marks. The table itself satisfies this shape.
export type ProcessHarnessWriterView = Readonly<{
  input: (id: string, data: string) => void | false;
  boundary: WriteBoundary;
  questions: PendingQuestions;
}>;

export function buildProcessHarnessDetection(
  frame: SpawnFrame, processes: ProcessHarnessWriterView, send: (frame: ServerFrame) => void,
  isOutstanding: () => boolean, resume?: ResumeHandlers,
): HarnessDetection | undefined {
  if (frame.harness === undefined) return undefined;
  const pty: HarnessPty = {
    input: (id, data) => processes.input(id, data),
    boundary: processes.boundary,
  };
  return buildHarnessDetection(
    frame.id, frame.harness, frame.cols, frame.rows, frame.autoApprove ?? false, frame.autoResume ?? false,
    pty, () => processes.questions.has(frame.id), frame.keepAlive, send, isOutstanding, resume,
  );
}

export function subscribeProcessDelegation(
  detectionFor: (id: string) => HarnessDetection | undefined,
): () => void {
  let active = true;
  function recheck(id: string, delivered: boolean): void {
    const detection = detectionFor(id);
    if (detection === undefined) return;
    queueMicrotask(() => {
      if (active && detectionFor(id) === detection) detection.recheck(delivered);
    });
  }

  const subscription = messageBus.on('delegation', 'outstanding-changed', (event) => {
    const { callerIncarnation, childIncarnation, delivered } = event;
    recheck(callerIncarnation, delivered === true);
    if (childIncarnation !== undefined && childIncarnation !== callerIncarnation) recheck(childIncarnation, false);
  });
  return () => {
    if (!active) return;
    active = false;
    subscription.unsubscribe();
  };
}
