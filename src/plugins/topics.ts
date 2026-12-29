import type { Managers } from '../managers.js';
import { messageBus, type Subscription } from '../bus.js';
import type {
  TabPluginNotification,
  TabPluginNotificationTopic,
  TabPluginTopicAction,
} from './api/topics/index.js';
import { subscribeTabs } from './tabs-topic.js';
import { tabActivityRows } from './activity.js';
import { scheduleTopicAction } from './schedule-topic-actions.js';
import { runscriptTopicAction } from './runscript-topic-actions.js';
import { readRunscriptRows } from '../schedule/system/runscript/rows.js';
import { readConnectionsTopic, runConnectionsTopicAction, subscribeConnectionsTopic } from './connections/topic.js';
import { readCommandsTopic, runCommandsTopicAction, subscribeCommandsTopic } from './commands/topic.js';
import { readModelsTopic, runModelsTopicAction, subscribeModelsTopic } from './models/topic.js';
import type { AwaitedTabPluginTopicAction } from './api/topic-action-capability.js';
import { actOnConversations } from './conversation-topic-actions.js';
import { actOnSessions } from './session-topic-actions.js';
import { actOnDatabases } from './database-topic-actions.js';

// Where each host topic comes from, what it carries, and what a plugin may ask the host to do to it.
// One entry per topic, so adding a topic is a data change here rather than a new branch anywhere
// else — the notification dispatcher, the `topicData` capability, and the `topicAction` capability
// all read this table.
type TopicSource<T extends TabPluginNotificationTopic> = {
  subscribe(managers: Managers, fire: () => void): Subscription;
  read(managers: Managers): TabPluginNotification['data'];
  act(
    managers: Managers, action: Extract<TabPluginTopicAction, { topic: T }>,
  ): string | undefined | Promise<string | undefined>;
  empty: TabPluginNotification['data'];
};

// Focus the tab a `tabs` row names, refused for a label with no open tab — the same
// authorisation-by-current-state rule `sessions.focus` follows, checked against the manager's own
// tab list rather than against a payload the host remembers having delivered. It is also strictly
// narrower than a grant a plugin already holds: `dispatchLineWithOutput` reaches the application's
// whole command table, `close <name>` included, so being able to focus a tab by its label adds no
// reach a plugin did not already have.
function actOnTabs(managers: Managers, action: Extract<TabPluginTopicAction, { topic: 'tabs' }>): void {
  if (action.action !== 'focus') return;
  const index = managers.tab.findIndex(action.label);
  if (index === -1) return;
  managers.tab.setActiveTab(index);
}

const TOPIC_SOURCES: { [T in TabPluginNotificationTopic]: TopicSource<T> } = {
  schedules: {
    subscribe: (_managers, fire) => messageBus.on('schedules', 'changed', fire),
    read: (managers) => managers.schedule.aggregatedView(),
    act: scheduleTopicAction,
    empty: [],
  },
  conversations: {
    subscribe: (_managers, fire) => messageBus.on('conversations', 'changed', fire),
    read: (managers) => managers.conversations.view(),
    act: (managers, action) => { actOnConversations(managers, action); },
    empty: { summaries: [], windows: [], models: [] },
  },
  sessions: {
    subscribe: (_managers, fire) => messageBus.on('sessions', 'changed', fire),
    read: (managers) => managers.sessions.view(),
    act: (managers, action) => { actOnSessions(managers, action); },
    empty: [],
  },
  databases: {
    subscribe: (_managers, fire) => messageBus.on('databases', 'changed', fire),
    read: (managers) => managers.database.readView(),
    act: (managers, action) => { actOnDatabases(managers, action); },
    empty: { databases: [], results: [], lastOpened: null },
  },
  tabs: {
    // The one topic that rides the raw state broadcast, because every display-relevant tab fact — a
    // focus, a badge, a dock, a title, an open, a close — ends there and nowhere else. The rows it
    // hands over are minute-rounded, so a republish is forced by a real change and not by every
    // transcript append.
    subscribe: (_managers, fire) => subscribeTabs(fire),
    read: (managers) => tabActivityRows(managers),
    act: (managers, action) => { actOnTabs(managers, action); },
    empty: [],
  },
  runscripts: {
    subscribe: (_managers, fire) => messageBus.on('runscripts', 'changed', fire),
    read: (managers) => readRunscriptRows(managers),
    act: (managers, action) => { runscriptTopicAction(managers, action); },
    empty: { rows: [] },
  },
  connections: {
    subscribe: (_managers, fire) => subscribeConnectionsTopic(fire),
    read: readConnectionsTopic,
    act: runConnectionsTopicAction,
    empty: { rows: [] },
  },
  models: {
    subscribe: (_managers, fire) => subscribeModelsTopic(fire),
    read: readModelsTopic,
    act: runModelsTopicAction,
    empty: { groups: [], refreshing: false },
  },
  commands: {
    subscribe: subscribeCommandsTopic,
    read: readCommandsTopic,
    act: runCommandsTopicAction,
    empty: { commands: [], source: 'default', path: '' },
  },
};

export function subscribeTopic(
  managers: Managers, topic: TabPluginNotificationTopic, fire: () => void,
): Subscription {
  return TOPIC_SOURCES[topic].subscribe(managers, fire);
}

export function readTopicData(
  managers: Managers, topic: TabPluginNotificationTopic,
): TabPluginNotification['data'] {
  return TOPIC_SOURCES[topic].read(managers);
}

export function emptyTopicData(
  topic: TabPluginNotificationTopic,
): TabPluginNotification['data'] {
  return TOPIC_SOURCES[topic].empty;
}

function topicSource<T extends TabPluginNotificationTopic>(topic: T): TopicSource<T> {
  return TOPIC_SOURCES[topic];
}

export function runTopicAction(managers: Managers, action: AwaitedTabPluginTopicAction): Promise<string | undefined>;
export function runTopicAction(
  managers: Managers, action: Exclude<TabPluginTopicAction, AwaitedTabPluginTopicAction>,
): string | undefined;
export function runTopicAction(
  managers: Managers, action: TabPluginTopicAction,
): string | undefined | Promise<string | undefined>;
export function runTopicAction(
  managers: Managers, action: TabPluginTopicAction,
): string | undefined | Promise<string | undefined> {
  return topicSource(action.topic).act(managers, action);
}
