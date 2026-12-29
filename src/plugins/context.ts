import type { Managers } from '../managers.js';
import { getConfig } from '../config.js';
import { notify } from '../notifications/index.js';
import { didOsOpen } from '../openers/os-open.js';
import {
  TAB_PLUGIN_CAPABILITY_NAMES,
  TabPluginRejection,
  type TabPluginActivation,
  type TabPluginCapabilityName,
  type TabPluginDeclaration,
  type TabPluginNotificationTopic,
  type TabPluginServerCapabilities,
  type TabPluginTopicAction,
} from './api/index.js';
import type { PluginFailureOrigin } from './failure.js';
import type { HandlerDeadline } from './guard.js';
import { HARNESS_NAMES } from '../harness/index.js';
import { EFFORT_LEVELS } from '../harness/effort-levels.js';
import { readPluginSettings, savePluginSettings } from './settings.js';
import { liveRecordingPaths } from './live-recordings.js';
import { disabledTopicActionResult, type AwaitedTabPluginTopicAction } from './api/topic-action-capability.js';
import { emptyTopicData, readTopicData, runTopicAction } from './topics.js';
import { declaredResources } from './declared-resources.js';
import { lineCapabilities } from './line-capabilities.js';
import { acpCapabilities } from './acp-capabilities.js';
import { launchCapabilities, type DeferredPluginCall } from './launch/tab/index.js';
import { remoteCapabilities } from './remote/capabilities.js';
import { remoteJoinCapabilities } from './remote/join-capabilities.js';
import { PluginRemoteResources } from './remote/resources.js';
import { ownTabCapabilities } from './own-tab-capabilities.js';
import { projectCapabilities } from './project-capabilities.js';
import { isPluginSettings, validateTabValue } from './tab-value.js';
import { tabActivityRows } from './activity.js';
import { withRunAllocation } from './run-allocation.js';
import { queueCapabilities } from './queue-capabilities.js';
import { updateTabCapability } from './update-tab-capability.js';
import { ownedPluginTabs } from '../tab/lookup.js';

// Holds a plugin to the capability set its own manifest asked for. Without this the `capabilities`
// field is decorative: every plugin receives the whole context regardless of what it declared, so
// an under-declared manifest keeps working and the declaration stops describing anything. Reaching
// past the declaration is a plugin-authoring mistake rather than a bad request from a caller, so it
// throws an ordinary error and crosses the failure boundary like any other broken plugin.
function restrictToDeclared(
  capabilities: TabPluginServerCapabilities,
  declared: readonly TabPluginCapabilityName[],
): TabPluginServerCapabilities {
  const granted = new Set<string>(declared);
  const restricted = { ...capabilities };
  for (const capability of TAB_PLUGIN_CAPABILITY_NAMES) {
    if (granted.has(capability)) continue;
    restricted[capability] = () => {
      throw new Error(`used capability "${capability}" without declaring it`);
    };
  }
  return restricted;
}

// Reading or acting on a topic the manifest never named reaches past the declaration exactly as
// using an undeclared capability does, so it fails the same way: an ordinary error across the
// failure boundary rather than a rejection the caller could have avoided.
function requireDeclaredTopic(
  declaration: TabPluginDeclaration,
  topic: TabPluginNotificationTopic,
): void {
  if (!(declaration.notifications ?? []).includes(topic)) {
    throw new Error(`used topic "${topic}" without declaring it`);
  }
}

function topicActionCapability(
  managers: Managers,
  declaration: TabPluginDeclaration,
  isEnabled: () => boolean,
): TabPluginServerCapabilities['topicAction'] {
  function topicAction(action: AwaitedTabPluginTopicAction): Promise<string | undefined>;
  function topicAction(
    action: Exclude<TabPluginTopicAction, AwaitedTabPluginTopicAction>,
  ): string | undefined;
  function topicAction(action: TabPluginTopicAction): string | undefined | Promise<string | undefined>;
  function topicAction(action: TabPluginTopicAction): string | undefined | Promise<string | undefined> {
    requireDeclaredTopic(declaration, action.topic);
    if (!isEnabled()) return disabledTopicActionResult(action);
    return runTopicAction(managers, action);
  }
  return topicAction;
}

// The named inputs to one guarded plugin call. Keeping them in one object means the failure-disabling
// callback and the adopted PTY id cannot be swapped between `invokePlugin` and this context builder.
export type PluginInvocationOptions = {
  // Collects `openClaimedFiles` targets for the host to run once the guarded call has returned.
  openRequests?: string[];
  // The tab whose client asked, when the call came from one — an intent, or a selection action on a
  // plugin tab. Distinct from `origin`, which is the tab a *command* was invoked from and which stays
  // that way for every capability.
  answeringLabel?: string;
  // The guarded call's clock, so a capability that runs host work the plugin waits on can stop it.
  deadline?: HandlerDeadline;
  // A later guarded call into this plugin, for a handler that outlives this one — `launchTab`'s ready.
  deferred?: DeferredPluginCall;
  adoptPtyId?: string;
  disable?: (error: unknown, origin: PluginFailureOrigin) => void;
  remoteResources?: PluginRemoteResources;
};

export function createPluginContext(
  managers: Managers,
  declaration: TabPluginDeclaration,
  activation: TabPluginActivation,
  origin: PluginFailureOrigin,
  isEnabled: () => boolean,
  options: PluginInvocationOptions = {},
): TabPluginServerCapabilities {
  const {
    openRequests = [], answeringLabel, deadline, deferred, adoptPtyId, disable,
    remoteResources = new PluginRemoteResources(),
  } = options;
  return restrictToDeclared({
    note: (text) => {
      if (!isEnabled()) return;
      if (managers.tab.tabs.some((tab) => tab.label === origin.label)) {
        if (origin.invocationId) {
          managers.tab.appendForInvocation(origin.label, { input: origin.command, output: text }, origin.invocationId);
        } else managers.tab.append(origin.label, { input: origin.command, output: text });
      }
    },
    // The plugin's own line into the notifications feed, kept distinct from the host's failure path
    // by its own event type: a plugin says something happened, it never says a plugin broke. The one
    // thing the plugin may add is a file for the line to carry, which the host serves from the
    // plugin's own workspace like any other plugin-registered file. A line may name one of the
    // plugin's own tabs to be attributed to, resolved here so it can never name anybody else's.
    notifyUser: (text, options) => {
      if (!isEnabled()) return;
      const own = options?.tab === undefined
        ? undefined
        : managers.tab.pluginTabByInstanceKey(declaration.id, options.tab);
      notify(managers, 'plugin-note', own?.label ?? origin.label, text, {
        ...(options?.openFile && { openFile: options.openFile }),
      });
    },
    // A launch origin is the one origin with no tab behind it, and the tab it opens takes its label.
    // The source is the tab `originTab` reports: the answering tab when one asked, the origin otherwise.
    openOrFocusTab: (instanceKey, factory) => withRunAllocation(managers, origin.runId, (registerTab) => {
      if (!isEnabled()) return;
      const answering = answeringLabel !== undefined && managers.tab.byLabel(answeringLabel) ? answeringLabel : undefined;
      if (!answering && !origin.launch && managers.tab.tabs.every((tab) => tab.label !== origin.label)) return;
      const existed = ownedPluginTabs(managers.tab.tabs, declaration.id, instanceKey).length > 0;
      managers.tab.openPluginTab({
        pluginId: declaration.id,
        labelPrefix: declaration.tabLabelPrefix,
        instanceKey,
        schemaVersion: declaration.payloadSchemaVersion,
        sourceLabel: answering ?? origin.label,
        factory: (resources) => {
          const created = factory(declaredResources(declaration, resources));
          validateTabValue(activation, created);
          return created;
        },
        ...(origin.launch
          ? { preset: { label: origin.label } }
          : { agentNamed: declaration.agentNamedTabs === true }),
      });
      if (!existed) {
        const created = ownedPluginTabs(managers.tab.tabs, declaration.id, instanceKey)[0]?.tab;
        if (created) registerTab(created.label);
      }
    }),
    ...launchCapabilities({
      managers, declaration, origin, answeringLabel, isEnabled, deferred,
      validate: (value) => { validateTabValue(activation, value); },
      adoptPtyId,
    }),
    // Unlike `openOrFocusTab`, this does not require the originating tab to still exist: the target
    // is the plugin's own tab, not the transcript that asked for the change.
    updateTab: updateTabCapability({ managers, declaration, activation, origin, isEnabled, disable }),
    ...ownTabCapabilities({ managers, declaration, isEnabled }),
    tabActivity: (tailLines) => (isEnabled() ? tabActivityRows(managers, tailLines) : []),
    openClaimedFiles: (target) => {
      if (!isEnabled()) return;
      openRequests.push(target);
    },
    // The harness launch vocabulary: the model catalog the launcher dialog reads, plus the effort
    // levels. Each call re-reads the catalog file through the authoritative model manager, so a catalog
    // refreshed by another process or edited by hand is what the caller sees; empty while the plugin is
    // disabled, the way `projectFileList` answers its empty values.
    harnessLaunchCatalog: () => {
      if (!isEnabled()) return { models: {}, efforts: [...EFFORT_LEVELS] };
      managers.models.reload();
      return {
        models: Object.fromEntries(HARNESS_NAMES.map((name) => [name, managers.models.modelsFor(name)])),
        efforts: [...EFFORT_LEVELS],
      };
    },
    topicData: (topic) => {
      requireDeclaredTopic(declaration, topic);
      return isEnabled() ? readTopicData(managers, topic) : emptyTopicData(topic);
    },
    topicAction: topicActionCapability(managers, declaration, isEnabled),
    configuredViewer: () => isEnabled() ? getConfig().externalViewers?.[declaration.id] ?? '' : '',
    openExternally: (absPath, application) => isEnabled() && didOsOpen(absPath, application),
    readSettings: () => isEnabled() ? readPluginSettings(declaration.id) : {},
    saveSettings: (settings) => {
      if (!isPluginSettings(settings)) throw new Error('saved settings that are not a JSON object');
      return isEnabled() && savePluginSettings(declaration.id, settings);
    },
    // True only while an open tab's recorder is still writing this very file. The host owns the
    // recorders, so the host is what answers; a plugin reaches no tab list of its own to ask.
    isRecordingLive: (absPath) => isEnabled() && liveRecordingPaths(managers).has(absPath),
    // The four a plugin tab needs to be a place a line can be typed and a process can be checked on,
    // moved out whole because they depend on nothing here beyond what they are handed.
    ...lineCapabilities({ managers, declaration, origin, answeringLabel, isEnabled, deadline }),
    ...queueCapabilities({ managers, declaration, origin, answeringLabel, isEnabled, deadline }),
    ...remoteCapabilities({ managers, originLabel: origin.label, answeringLabel, declaration, remoteResources, isEnabled }),
    openMemoryTarget: () => isEnabled() && declaration.capabilities.includes('openMemoryTarget')
      ? origin.memory
      : undefined,
    ...remoteJoinCapabilities({ managers, declaration, remoteResources, isEnabled }),
    ...projectCapabilities({ managers, declaration, origin, isEnabled }),
    ...acpCapabilities({ managers, declaration, origin, answeringLabel, isEnabled, deadline }),
    rejectRequest: (reason) => {
      throw new TabPluginRejection(reason);
    },
    terminateAgentRun: async () => {
      if (!isEnabled()) return;
      const tab = answeringLabel ? managers.tab.byLabel(answeringLabel) : undefined;
      const runId = declaration.agentMonitor === true && tab?.plugin?.id === declaration.id
        ? tab.plugin.agentRunId : undefined;
      if (!runId || !managers.agent.runs.has(runId)) throw new TabPluginRejection('agent run is no longer available');
      await (deadline
        ? deadline.exempt(() => managers.agent.finish(runId, 'terminated'))
        : managers.agent.finish(runId, 'terminated'));
    },
    reportFailure: (reason) => {
      throw reason instanceof Error ? reason : new Error(String(reason));
    },
  }, declaration.capabilities);
}
