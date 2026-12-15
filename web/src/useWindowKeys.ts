import { useEffect } from 'react';
import type { JanusClient } from './shared/ws/ws';
import type { PluginChordRegistry } from './plugins/PluginChords';
import { dispatchWindowKey, type StateSnapshot, type Callbacks } from './window-key-dispatch';

export function useWindowKeys(
  client: JanusClient,
  stateRef: React.RefObject<StateSnapshot>,
  callbacksRef: React.RefObject<Callbacks>,
  chords: PluginChordRegistry,
) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const snap = stateRef.current;
      const cb = callbacksRef.current;
      if (!snap || !cb) return;
      dispatchWindowKey(e, snap, cb, chords, client);
    };
    globalThis.addEventListener('keydown', onKey);
    return () => {
      globalThis.removeEventListener('keydown', onKey);
    };
  }, [client, stateRef, callbacksRef, chords]);
}
