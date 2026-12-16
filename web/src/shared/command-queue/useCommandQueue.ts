import { useCallback, useEffect, useState } from 'react';
import { useLatestRef } from '../useLatestRef';
import { CommandQueue, type QueueTransport, type QueuedLineRunner } from './command-queue';

// Keeps one drain alive across renders; tab-specific routing and transport arrive as callbacks.
export function useCommandQueue(
  transport: QueueTransport,
  run: QueuedLineRunner,
  initiallyBusy: boolean,
  onQueued: (line: string) => void,
  queuedLines: readonly string[],
): { queue: CommandQueue; submit: (line: string) => void } {
  const transportReference = useLatestRef(transport);
  const runReference = useLatestRef(run);
  const onQueuedReference = useLatestRef(onQueued);
  const [queue] = useState(() => new CommandQueue({
    enqueue: (line) => transportReference.current.enqueue(line),
    dequeue: () => transportReference.current.dequeue(),
  }, (line, queued) => runReference.current(line, queued), initiallyBusy));

  useEffect(() => {
    queue.attach();
    return () => { queue.dispose(); };
  }, [queue]);
  useEffect(() => {
    if (queuedLines.length > 0) queue.wake();
  }, [queue, queuedLines]);
  const submit = useCallback((line: string) => {
    if (queue.submit(line)) onQueuedReference.current(line);
  }, [queue, onQueuedReference]);
  return { queue, submit };
}
