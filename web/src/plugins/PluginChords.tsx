import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { useLatestRef } from '../shared/useLatestRef';
import { createKeyedRegistry } from '../shared/keyed-registry';

// A chord a plugin tab claims while it is the visible one. The handler runs instead of the
// application's action; it returns nothing, because a chord handler's only job is to have run. It is
// told which chord fired, so a body claiming several can answer each through one registration.
//
// Registered by the mounted body while the host reports that tab visible, and released the moment it
// does not. That is the whole of the precedence rule: a claim exists exactly while the tab the user is
// looking at is on screen, so focusing anything else hands the chord straight back to the application
// without anything having to be undone.
export type PluginChordHandler = (chordId: string) => void;

// Keyed by plugin id and chord together, so two plugins claiming the same chord cannot overwrite each
// other, and releasing one is releasing only its own claim.
export type PluginChordRegistry = {
  register(pluginId: string, tabLabel: string, chordId: string, handler: PluginChordHandler): () => void;
  run(chordId: string, focusedTabLabel?: string): boolean;
};

type PluginChordClaim = {
  tabLabel: string;
  chordId: string;
  handler: PluginChordHandler;
};

export function createPluginChordRegistry(): PluginChordRegistry {
  const claims = createKeyedRegistry<string, PluginChordClaim>();
  return {
    register: (pluginId, tabLabel, chordId, handler) =>
      claims.register(JSON.stringify([pluginId, tabLabel, chordId]), { tabLabel, chordId, handler }),
    // No claim registered means the application keeps the chord, which is what makes a declaration that
    // claims one nothing ever answers for harmless rather than a swallowed key. Neither does a chord
    // pressed in no plugin tab: a harness tab's body carries no label, and guessing the one visible
    // claim would hand a docked shell a key typed into the harness tab beside it.
    run: (chordId, focusedTabLabel) => {
      if (focusedTabLabel === undefined) return false;
      for (const [, claim] of claims.entries()) {
        if (claim.tabLabel !== focusedTabLabel || claim.chordId !== chordId) continue;
        claim.handler(chordId);
        return true;
      }
      return false;
    },
  };
}

const PluginChordContext = createContext<PluginChordRegistry | null>(null);

export function PluginChordProvider({ registry, children }: {
  registry: PluginChordRegistry;
  children: ReactNode;
}) {
  return <PluginChordContext.Provider value={registry}>{children}</PluginChordContext.Provider>;
}

// Throws rather than answering "no chord claimed": a missing provider is a wiring mistake, and
// answering quietly would make every claimed chord silently inert.
export function usePluginChords(): PluginChordRegistry {
  const registry = useContext(PluginChordContext);
  if (registry === null) throw new Error('no PluginChordProvider above this plugin');
  return registry;
}

// Holds every chord this plugin claims for as long as one of its tabs is the visible one. The handler
// goes through a ref so that changing what the handler does does not re-register the claim — which
// would drop and retake the chord in the same tick, and a key pressed inside that window would fall
// through to the application.
//
// The claim list is keyed by its joined form, and read through a ref, for the same reason. It arrives
// on the tab's wire view, which the host rebuilds on every state broadcast, so depending on the
// array's identity would release and retake the claim continuously and open exactly that window to
// ordinary use.
export function usePluginChordClaims(
  pluginId: string,
  tabLabel: string,
  chords: readonly string[],
  active: boolean,
  handler: PluginChordHandler,
): void {
  const registry = usePluginChords();
  const handlerRef = useLatestRef(handler);
  const chordsRef = useLatestRef(chords);
  const currentLabel = useLatestRef(tabLabel);
  const claimed = chords.join(' ');
  useEffect(() => {
    const ids = chordsRef.current;
    if (!active || ids.length === 0) return;
    const releases = ids.map((chordId) =>
      registry.register(pluginId, currentLabel.current, chordId, () => { handlerRef.current(chordId); }));
    return () => { for (const release of releases) release(); };
  }, [registry, pluginId, tabLabel, active, claimed, chordsRef, currentLabel, handlerRef]);
}
