import { ttsProviderCatalog } from './catalog.js';
import { createTtsProviderRegistry } from './registry.js';

export const ttsProviderRegistry = createTtsProviderRegistry(ttsProviderCatalog);
