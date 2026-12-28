import type { Managers } from '../managers.js';
import type { Subscription } from '../bus.js';
import type {
  TabPluginNotification,
  TabPluginNotificationTopic,
} from './api/index.js';
import { readTopicData, subscribeTopic } from './topics.js';
import { deliverBackground, type BackgroundDeliveryPort } from './background-delivery.js';
import { ownedPluginTabs } from '../tab/lookup.js';

// A notification handler does no I/O beyond reading the slice it was handed, so it gets a tighter
// budget than the 5000 ms a user-initiated opener, command, or intent runs under.
export const TAB_PLUGIN_NOTIFY_TIMEOUT_MS = 1000;

// What the dispatcher needs from the host: its plugin records, the guarded-call path, and the way it
// disables a plugin. Passing these as functions keeps the delivery policy here and leaves the host
// holding only the subscription's lifetime. The guarded delivery itself is shared with the host-state
// channel, which answers a failure the same way.
export type TabPluginNotificationPort = BackgroundDeliveryPort & {
  managers: Managers;
};

// The instance keys of the tabs this plugin currently owns. Empty means there is nothing to tell it
// about, which is also the test for whether to deliver at all.
function ownedTabs(managers: Managers, id: string): string[] {
  return ownedPluginTabs(managers.tab.tabs, id).map(({ tab }) => tab.plugin.instanceKey);
}

// A notification never activates a plugin: only one that is already active, still enabled, and
// already showing something can be told that the thing it is showing has moved on.
function subscribers(port: TabPluginNotificationPort, topic: TabPluginNotificationTopic) {
  return port.records().filter((record) =>
    record.state === 'active'
    && record.activation?.notify !== undefined
    && (record.declaration.notifications ?? []).includes(topic));
}

// Fan out one topic to every subscriber concurrently: a notification cannot influence a host
// outcome, so nothing waits on it, and one slow plugin never delays another.
function dispatch(port: TabPluginNotificationPort, topic: TabPluginNotificationTopic): void {
  const records = subscribers(port, topic).filter(
    (record) => ownedTabs(port.managers, record.declaration.id).length > 0,
  );
  if (records.length === 0) return;
  const data = readTopicData(port.managers, topic);
  for (const record of records) {
    void deliverBackground(port, record, record.activation?.notify, {
      topic,
      data,
      tabs: ownedTabs(port.managers, record.declaration.id),
    } as TabPluginNotification);
  }
}

// Subscribes once per topic some declaration actually names, and returns the subscriptions for the
// host to release on dispose. A build in which no plugin subscribes to anything takes no
// subscription at all.
export function subscribeTabPluginNotifications(
  port: TabPluginNotificationPort,
  topics: Iterable<TabPluginNotificationTopic>,
): Subscription[] {
  return [...new Set(topics)].map((topic) =>
    subscribeTopic(port.managers, topic, () => { dispatch(port, topic); }));
}
