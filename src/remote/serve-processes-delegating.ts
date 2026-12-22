import { messageBus } from '../bus.js';
import type { ServerFrame } from './protocol-frames.js';
import { buildHarnessDetection, type HarnessDetection, type ResumeHandlers } from './serve-processes-detect.js';
import type { SpawnFrame } from './serve-processes-types.js';

export function buildProcessHarnessDetection(
  frame: SpawnFrame, input: (keystroke: string) => void, send: (frame: ServerFrame) => void,
  isOutstanding: () => boolean, resume?: ResumeHandlers,
): HarnessDetection | undefined {
  if (frame.harness === undefined) return undefined;
  return buildHarnessDetection(
    frame.id, frame.harness, frame.cols, frame.rows, frame.autoApprove ?? false, frame.autoResume ?? false,
    input, send, isOutstanding, resume,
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
