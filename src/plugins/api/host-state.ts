export type TabPluginHostStateSlice = 'connections' | 'schedule';

const HOST_STATE_SLICES = new Set<TabPluginHostStateSlice>(['connections', 'schedule']);

export function isTabPluginHostStateSlice(name: string): name is TabPluginHostStateSlice {
  return HOST_STATE_SLICES.has(name as TabPluginHostStateSlice);
}

export type TabPluginHostState = {
  // Addressed by instance key, because that is what `updateTab` takes — the handler's job is to merge
  // these rows into a payload, and merging needs the key it will be writing under.
  instanceKey: string;
  // What the tab currently holds, so a handler can merge rather than replace: the host hands over the
  // payload it is about to be asked to replace, and only the plugin knows which fields are its own.
  tabPayload: unknown;
  connections: unknown[];
  schedule: unknown[];
};
