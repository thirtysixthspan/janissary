import { useState, type ReactNode } from 'react';
import type { TabDirtyHandle } from './api';
import { PluginHostProvider, type PluginHost } from './host';
import { PluginTabHostProvider } from './PluginTabHost';
import { PluginTabStateStore } from './tab-state-store';

export function pluginTabHostWrapper(
  host: PluginHost,
  registerPluginDirtyHandle: (label: string, handle: TabDirtyHandle | null) => void = () => {},
) {
  return function Wrapper({ children }: { children: ReactNode }) {
    const [getPluginTabState] = useState(() => {
      const store = new PluginTabStateStore();
      return (label: string) => store.forTab(label);
    });
    return (
      <PluginHostProvider host={host}>
        <PluginTabHostProvider registerPluginDirtyHandle={registerPluginDirtyHandle} getPluginTabState={getPluginTabState}>
          {children}
        </PluginTabHostProvider>
      </PluginHostProvider>
    );
  };
}
