import type { McpServer } from '@modelcontextprotocol/server';
import { encodeModelCatalog, type ModelCatalog } from '../models/catalog-file.js';

export const CATALOG_RESOURCE_URI = 'models://catalog';

export type CatalogReader = () => ModelCatalog;

export function registerCatalogResources(server: McpServer, readCatalog: CatalogReader): void {
  const mimeType = 'application/json';
  server.registerResource(
    'catalog',
    CATALOG_RESOURCE_URI,
    {
      title: 'Model catalog',
      description: 'The models each harness on this host accepts for a delegated launch, with disabled and hidden flags.',
      mimeType,
    },
    (uri) => ({ contents: [{ uri: uri.href, mimeType, text: encodeModelCatalog(readCatalog()) }] }),
  );
}
