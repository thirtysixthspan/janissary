import type { JanusClient } from './shared/ws/ws';
import { useLatestRef } from './shared/useLatestRef';
import { useWindowKeys } from './useWindowKeys';
import type { StateSnapshot, Callbacks } from './window-key-dispatch';
import type { PluginChordRegistry } from './plugins/PluginChords';

// Binds App's picker/chooser state and handlers to the window key handler: one useLatestRef snapshot
// serves as both the state and the callbacks side of useWindowKeys (they are disjoint field sets).
// Split out of App.tsx to keep it under the file-size limit.
export function useAppWindowKeys(
  client: JanusClient,
  deps: StateSnapshot & Callbacks,
  chords: PluginChordRegistry,
): void {
  const reference = useLatestRef(deps);
  useWindowKeys(client, reference, reference, chords);
}
