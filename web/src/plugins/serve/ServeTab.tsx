import { useRef } from 'react';
import type { ServePayload } from '@shared/plugins/serve/shared';
import type { TabPluginClientCapabilities } from '../api';
import { ServeTabMeta } from './ServeTabMeta';
import { useServeTerminal } from './useServeTerminal';

// The web server tab: its metadata row over a read-only terminal showing what the server prints.
// There is no command bar and the terminal takes no typing, so the keyboard rests on the page.
export function ServeTab({ payload, capabilities }: {
  payload: ServePayload;
  capabilities: TabPluginClientCapabilities;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  useServeTerminal({ payload, capabilities, containerRef });
  return (
    <div className="tab-body serve-tab" data-dock={capabilities.dock ?? undefined}>
      <ServeTabMeta payload={payload} capabilities={capabilities} />
      <div className="harness-body serve-body" data-doc-shot="serve-view" ref={containerRef} />
    </div>
  );
}
