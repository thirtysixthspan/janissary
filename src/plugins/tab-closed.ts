import type { Managers } from '../managers.js';
import { BACKGROUND_ORIGIN } from './background-delivery.js';
import type { PluginCallOutcome } from './invoke.js';
import type { PluginFailureOrigin } from './failure.js';
import type { TabPluginActivation, TabPluginServerCapabilities } from './api/index.js';
import type { PluginRecord } from './status.js';

export type TabClosedInvoke = (
  record: PluginRecord,
  activation: TabPluginActivation,
  origin: PluginFailureOrigin,
  call: (capabilities: TabPluginServerCapabilities) => void,
  timeoutMs: number,
) => Promise<PluginCallOutcome<void>>;

// Tells a plugin that one of its tabs has closed, naming the tab by the instance key it was opened
// with. The tab still resolves by label here because the close walk releases resources before the
// tab leaves the tab manager. Delivery never activates a plugin: a plugin that has not activated,
// is disabled, or supplies no hook has no per-tab state to be told about, so each is a no-op, as
// are an unknown label and a tab no plugin owns. A hook that fails crosses the same guarded
// boundary as a background delivery: the plugin alone is disabled, under the background origin.
export function deliverTabClosed(
  managers: Managers,
  record: (id: string) => PluginRecord | undefined,
  invoke: TabClosedInvoke,
  disable: (record: PluginRecord, error: unknown, origin: PluginFailureOrigin) => void,
  timeoutMs: number,
  label: string,
): void {
  const plugin = managers.tab.byLabel(label)?.plugin;
  if (!plugin) return;
  const resolved = record(plugin.id);
  const activation = resolved?.activation;
  if (!resolved || resolved.state !== 'active' || !activation?.tabClosed) return;
  const instanceKey = plugin.instanceKey;
  const tabClosed = activation.tabClosed;
  void invoke(resolved, activation, BACKGROUND_ORIGIN, () => tabClosed(instanceKey), timeoutMs)
    .then((outcome) => {
      if (outcome.status === 'failed') disable(resolved, outcome.error, BACKGROUND_ORIGIN);
    });
}
