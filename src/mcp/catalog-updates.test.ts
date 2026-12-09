import type { ServerNotifier } from '@modelcontextprotocol/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { messageBus, type Subscription } from '../bus.js';
import type { ModelCatalog } from '../models/catalog-file.js';
import { copyModelCatalog } from '../models/manager-catalog.js';
import { CATALOG_RESOURCE_URI, harnessCatalogUri } from './catalog-resource.js';
import { forwardCatalogChanges } from './catalog-updates.js';

const LIST = 'list';
const subscriptions: Subscription[] = [];

function setup(initial: ModelCatalog) {
  let catalog = copyModelCatalog(initial);
  const events: string[] = [];
  const notify: ServerNotifier = {
    toolsChanged: vi.fn(),
    promptsChanged: vi.fn(),
    resourcesChanged: vi.fn(() => { events.push(LIST); }),
    resourceUpdated: vi.fn((uri: string) => { events.push(uri); }),
  };
  subscriptions.push(forwardCatalogChanges(notify, () => copyModelCatalog(catalog)));
  const update = (next: ModelCatalog) => {
    catalog = copyModelCatalog(next);
    messageBus.emit('models', { type: 'changed' });
  };
  return { events, update };
}

afterEach(() => {
  for (const subscription of subscriptions) subscription.unsubscribe();
  subscriptions.length = 0;
});

describe('catalog change forwarding', () => {
  it('announces the catalog and only the changed harness after a content change', () => {
    const { events, update } = setup({ claude: [{ id: 'standard' }], codex: [{ id: 'kept' }] });

    update({ claude: [{ id: 'standard', disabled: false }], codex: [{ id: 'kept' }] });

    expect(events).toEqual([CATALOG_RESOURCE_URI, harnessCatalogUri('claude')]);
  });

  it('announces nothing for a models event with an unchanged catalog', () => {
    const { events, update } = setup({ claude: [{ id: 'standard' }], codex: [] });

    update({ claude: [{ id: 'standard' }], codex: [] });
    update({ claude: [{ id: 'standard' }], codex: [] });

    expect(events).toEqual([]);
  });

  it('announces a list change only when harness keys change', () => {
    const { events, update } = setup({ alpha: [{ id: 'a' }], beta: [{ id: 'b' }] });

    update({ alpha: [{ id: 'a' }], beta: [{ id: 'b' }], gamma: [] });
    expect(events).toEqual([CATALOG_RESOURCE_URI, harnessCatalogUri('gamma'), LIST]);

    events.length = 0;
    update({ alpha: [{ id: 'a' }], gamma: [] });
    expect(events).toEqual([CATALOG_RESOURCE_URI, harnessCatalogUri('beta'), LIST]);

    events.length = 0;
    update({ gamma: [], alpha: [{ id: 'a' }] });
    expect(events).toEqual([CATALOG_RESOURCE_URI]);
  });

  it('announces a removed harness URI', () => {
    const { events, update } = setup({ codex: [] });

    update({});

    expect(events).toEqual([CATALOG_RESOURCE_URI, harnessCatalogUri('codex'), LIST]);
  });
});
