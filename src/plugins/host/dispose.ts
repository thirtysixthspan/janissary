import type { Subscription } from '../../bus.js';
import type { PluginRecord } from '../status.js';
import { disposePluginActivation } from '../activate.js';
import type { PluginRemoteResources } from '../remote/resources.js';

export function disposePluginRecord(record: PluginRecord): void {
  if (!record.activation || record.activationDisposed) return;
  record.activationDisposed = true;
  disposePluginActivation(record.activation);
  record.activation = undefined;
}

export function disposePluginHost(
  subscriptions: readonly Subscription[],
  records: Iterable<PluginRecord>,
  remoteResources: PluginRemoteResources,
): void {
  for (const subscription of subscriptions) subscription.unsubscribe();
  remoteResources.releaseAll();
  for (const record of records) disposePluginRecord(record);
}
