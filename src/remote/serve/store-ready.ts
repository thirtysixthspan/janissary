import { messageBus, type Subscription } from '../../bus.js';
import type { RemoteProcessState, ServerFrame } from '../protocol-frames.js';

// A memory action's store handle has closed, so the store exists on this host. Only this side knows
// which process owns that id, so the readiness frame names the process rather than asking the client
// to guess a mapping it cannot see.
export function reportFarStoreReady(
  states: () => readonly RemoteProcessState[], emit: (frame: ServerFrame) => void,
): () => void {
  const subscription: Subscription | undefined = messageBus.on('memory', 'store-ready', ({ memory }) => {
    const process = states().find((state) => state.store === memory);
    if (!process) return;
    emit({ type: 'store-ready', id: process.id, store: memory });
  });
  return () => subscription?.unsubscribe();
}
