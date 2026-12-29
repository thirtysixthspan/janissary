import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { TabDirtyHandle, TabPluginState } from './api';

type PluginTabHost = {
  registerPluginDirtyHandle: (label: string, handle: TabDirtyHandle | null) => void;
  getPluginTabState: (label: string) => TabPluginState;
};

const PluginTabHostContext = createContext<PluginTabHost | null>(null);

export function PluginTabHostProvider({
  registerPluginDirtyHandle, getPluginTabState, children,
}: PluginTabHost & { children: ReactNode }) {
  const host = useMemo(
    () => ({ registerPluginDirtyHandle, getPluginTabState }),
    [registerPluginDirtyHandle, getPluginTabState],
  );
  return <PluginTabHostContext.Provider value={host}>{children}</PluginTabHostContext.Provider>;
}

export function usePluginTabHost(): PluginTabHost {
  const host = useContext(PluginTabHostContext);
  if (host === null) throw new Error('no PluginTabHostProvider above this plugin');
  return host;
}
