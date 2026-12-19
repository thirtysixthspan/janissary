import React, { useLayoutEffect } from 'react';
// Type-only, so nothing from the catalog or any manifest reaches the browser bundle. It exists to
// make a client entry that is missing, misspelled, or left behind a compile error rather than a
// runtime "unknown client plugin" the first time somebody opens that plugin's tab.
import type { ProductionTabPluginId } from '@shared/plugins/catalog';
import type { AgentRunView, TabPluginClientCapabilities } from './api';

// `Payload` is the plugin's own payload type. A plugin entry states it once, through the return type
// of its `isPayload` guard, and gets a component typed in its own terms rather than one taking
// `unknown` and casting. The registry erases it again at `ClientPluginRegistration`, which is what
// lets one map hold plugins that disagree about what a payload is.
export type ClientPluginProperties<Payload = unknown> = {
  payload: Payload;
  capabilities: TabPluginClientCapabilities;
  agentRun?: AgentRunView;
};

export type ClientPluginModule<Payload> = {
  default: React.ComponentType<ClientPluginProperties<Payload>>;
  isPayload(value: unknown): value is Payload;
};

type MountedProperties = ClientPluginProperties & { onMounted(): void };
export type ClientPluginRegistration = {
  schemaVersion: number;
  Component: React.LazyExoticComponent<React.ComponentType<MountedProperties>>;
};

export type ClientPluginLoader<Payload = unknown> = () => Promise<ClientPluginModule<Payload>>;

// Checked only for catalog parity, not payload type: a loader map entry is a bare import, and the
// payload each one resolves to is deliberately different per plugin.
export const clientPluginLoaders = {
  'agent-monitor': () => import('./agent-monitor/index'),
  asciicast: () => import('./asciicast/index'),
  audio: () => import('./audio/index'),
  commands: () => import('./commands/index'),
  connections: () => import('./connections/index'),
  conversations: () => import('./conversations/index'),
  diff: () => import('./diff/index'),
  hosts: () => import('./hosts/index'),
  image: () => import('./image/index'),
  launcher: () => import('./launcher/index'),
  markdown: () => import('./markdown/index'),
  models: () => import('./models/index'),
  page: () => import('./page/index'),
  pdf: () => import('./pdf/index'),
  roles: () => import('./roles/index'),
  schedules: () => import('./schedules/index'),
  scripts: () => import('./scripts/index'),
  search: () => import('./search/index'),
  serve: () => import('./serve/index'),
  sessions: () => import('./sessions/index'),
  shell: () => import('./shell/index'),
  sql: () => import('./sql/index'),
  video: () => import('./video/index'),
} satisfies Record<ProductionTabPluginId, () => Promise<unknown>>;

// Wraps one plugin entry in the guard the host runs before any plugin behavior renders. The guard
// narrows `unknown` to that plugin's own payload type, so the component below receives it already
// validated and already typed — no plugin needs an unchecked assertion of its own.
export function clientPlugin<Payload>(
  schemaVersion: number,
  loader: ClientPluginLoader<Payload>,
): ClientPluginRegistration {
  const Component = React.lazy(async () => {
    const module = await loader();
    const Plugin = module.default;
    const ValidatedPlugin = ({ payload, capabilities, agentRun, onMounted }: MountedProperties) => {
      useLayoutEffect(onMounted, [onMounted]);
      if (!module.isPayload(payload)) throw new Error('invalid plugin payload');
      return <Plugin payload={payload} capabilities={capabilities} agentRun={agentRun} />;
    };
    return { default: ValidatedPlugin };
  });
  return { schemaVersion, Component };
}

export function createClientPluginRegistry(
  entries: Record<string, ClientPluginRegistration>,
): ReadonlyMap<string, ClientPluginRegistration> {
  return new Map(Object.entries(entries));
}

// Schema versions are literals rather than imports from a plugin's shared contract. Importing one
// here would pull that plugin's guards into the entry bundle — the eager cost the lazy chunk exists
// to avoid — because this module is reachable from the entry. `registry.test.tsx` pins every literal
// against its plugin's own constant, so the duplication cannot drift silently.
export const clientPluginRegistry = createClientPluginRegistry({
  'agent-monitor': clientPlugin(1, clientPluginLoaders['agent-monitor']),
  asciicast: clientPlugin(1, clientPluginLoaders.asciicast),
  audio: clientPlugin(1, clientPluginLoaders.audio),
  commands: clientPlugin(1, clientPluginLoaders.commands),
  connections: clientPlugin(2, clientPluginLoaders.connections),
  conversations: clientPlugin(1, clientPluginLoaders.conversations),
  diff: clientPlugin(10, clientPluginLoaders.diff),
  hosts: clientPlugin(1, clientPluginLoaders.hosts),
  image: clientPlugin(1, clientPluginLoaders.image),
  launcher: clientPlugin(1, clientPluginLoaders.launcher),
  markdown: clientPlugin(1, clientPluginLoaders.markdown),
  models: clientPlugin(1, clientPluginLoaders.models),
  page: clientPlugin(1, clientPluginLoaders.page),
  pdf: clientPlugin(1, clientPluginLoaders.pdf),
  roles: clientPlugin(4, clientPluginLoaders.roles),
  schedules: clientPlugin(3, clientPluginLoaders.schedules),
  scripts: clientPlugin(1, clientPluginLoaders.scripts),
  search: clientPlugin(2, clientPluginLoaders.search),
  serve: clientPlugin(1, clientPluginLoaders.serve),
  sessions: clientPlugin(1, clientPluginLoaders.sessions),
  shell: clientPlugin(5, clientPluginLoaders.shell),
  sql: clientPlugin(2, clientPluginLoaders.sql),
  video: clientPlugin(1, clientPluginLoaders.video),
} satisfies Record<ProductionTabPluginId, ClientPluginRegistration>);
