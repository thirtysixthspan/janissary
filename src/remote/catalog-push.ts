import { messageBus, type Subscription } from '../bus.js';
import type { ModelCatalog } from '../models/catalog-file.js';
import { copyModelCatalog, modelCatalogsEqual } from '../models/manager-catalog.js';
import type { ClientFrame } from './protocol-frames.js';

type CatalogChannel = {
  attached: boolean;
  send: (frame: ClientFrame) => void;
};

type CatalogManagers = {
  models: {
    snapshot: () => ModelCatalog;
    report: (message: string) => void;
  };
};

export type CatalogSink = {
  opened: () => ModelCatalog;
  accepted: () => void;
  close: () => void;
};

type SinkState = {
  host: string;
  channel: CatalogChannel;
  live: boolean;
  copy?: ModelCatalog;
};

const sinks = new Set<SinkState>();
let subscription: Subscription | undefined;
let subscriptionManagers: CatalogManagers | undefined;

function publishCatalogChange(): void {
  if (subscriptionManagers === undefined) return;
  const catalog = subscriptionManagers.models.snapshot();
  const hosts: string[] = [];
  for (const sink of sinks) {
    if (!sink.live || !sink.channel.attached) continue;
    if (sink.copy !== undefined && modelCatalogsEqual(sink.copy, catalog)) continue;
    sink.channel.send({ type: 'models-catalog', catalog });
    sink.copy = copyModelCatalog(catalog);
    if (!hosts.includes(sink.host)) hosts.push(sink.host);
  }
  for (const host of hosts) subscriptionManagers.models.report(`Model catalog sent to ${host}.`);
}

export function createCatalogSink(managers: CatalogManagers, host: string, channel: CatalogChannel): CatalogSink {
  const state: SinkState = { host, channel, live: false };
  return {
    opened: () => {
      if (!sinks.has(state)) {
        sinks.add(state);
        if (subscription === undefined) {
          subscriptionManagers = managers;
          subscription = messageBus.on('models', 'changed', publishCatalogChange);
        }
      }
      state.live = false;
      const catalog = managers.models.snapshot();
      state.copy = copyModelCatalog(catalog);
      return catalog;
    },
    accepted: () => {
      const catalog = managers.models.snapshot();
      state.copy = copyModelCatalog(catalog);
      state.live = true;
      channel.send({ type: 'models-catalog', catalog });
    },
    close: () => {
      if (!sinks.delete(state)) return;
      state.live = false;
      state.copy = undefined;
      if (sinks.size === 0) {
        subscription?.unsubscribe();
        subscription = undefined;
        subscriptionManagers = undefined;
      }
    },
  };
}
