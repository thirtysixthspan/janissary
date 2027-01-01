import type { LayoutSizes } from '../protocol/core-rpc.js';
import type { LayoutUpdate } from '../protocol/events.js';

let lastReported: LayoutSizes | undefined;

// In-process holder for the latest sidebar/tab-area sizes reported by the web client via the
// `reportLayout` RPC, patched by server->client `layout` updates. `layout show` reads this
// synchronously when it reports the current sizes; last report wins. Mirrors `window-resizer.ts`.
export function setClientLayout(layout: LayoutSizes): void {
  lastReported = layout;
}

export function patchClientLayout(update: LayoutUpdate): void {
  if (!lastReported) return;
  lastReported = {
    ...lastReported,
    ...(update.sidebarLeft !== undefined && { sidebarLeft: update.sidebarLeft }),
    ...(update.sidebarRight !== undefined && { sidebarRight: update.sidebarRight }),
    ...(update.tabAreaPct !== undefined && { tabAreaPct: update.tabAreaPct }),
    ...(update.splitPct !== undefined && { splitPct: update.splitPct }),
  };
}

export function getClientLayout(): LayoutSizes | undefined {
  return lastReported;
}
