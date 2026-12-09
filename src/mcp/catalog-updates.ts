import type { ServerNotifier } from '@modelcontextprotocol/server';
import { messageBus, type Subscription } from '../bus.js';
import type { ModelCatalog } from '../models/catalog-file.js';
import { copyModelCatalog, modelCatalogsEqual } from '../models/manager-catalog.js';
import { CATALOG_RESOURCE_URI, harnessCatalogUri, type CatalogReader } from './catalog-resource.js';

function harnessView(catalog: ModelCatalog, harness: string): ModelCatalog {
  return Object.hasOwn(catalog, harness) ? { [harness]: catalog[harness] ?? [] } : {};
}

function sameMembership(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((harness) => right.includes(harness));
}

export function forwardCatalogChanges(notify: ServerNotifier, readCatalog: CatalogReader): Subscription {
  let previous = copyModelCatalog(readCatalog());
  return messageBus.on('models', 'changed', () => {
    const current = readCatalog();
    if (modelCatalogsEqual(previous, current)) return;
    const previousKeys = Object.keys(previous);
    const currentKeys = Object.keys(current);
    const membershipChanged = !sameMembership(previousKeys, currentKeys);
    notify.resourceUpdated(CATALOG_RESOURCE_URI);
    const changedHarnesses = new Set([...previousKeys, ...currentKeys]);
    for (const harness of changedHarnesses) {
      if (modelCatalogsEqual(harnessView(previous, harness), harnessView(current, harness))) continue;
      notify.resourceUpdated(harnessCatalogUri(harness));
    }
    if (membershipChanged) notify.resourcesChanged();
    previous = copyModelCatalog(current);
  });
}
