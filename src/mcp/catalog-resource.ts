import { ResourceNotFoundError, ResourceTemplate, type McpServer } from '@modelcontextprotocol/server';
import { encodeModelCatalog, type ModelCatalog } from '../models/catalog-file.js';

export const CATALOG_RESOURCE_URI = 'models://catalog';

function harnessLink(harness: string): string {
  return `${CATALOG_RESOURCE_URI}/${harness}`;
}

export const HARNESS_CATALOG_TEMPLATE = harnessLink('{harness}');

export type CatalogReader = () => ModelCatalog;

export function encodeResourceSegment(name: string): string {
  if (name === '') return '%7E';
  if (name === '.') return '%7E.';
  if (name === '..') return '%7E..';
  return encodeURIComponent(name);
}

export function harnessCatalogUri(harness: string): string {
  return harnessLink(encodeResourceSegment(harness));
}

export function decodeResourceSegment(segment: string): string | undefined {
  if (segment === '%7E') return '';
  if (segment === '%7E.') return '.';
  if (segment === '%7E..') return '..';
  try {
    return decodeURIComponent(segment);
  } catch {
    return undefined;
  }
}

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

  const template = new ResourceTemplate(HARNESS_CATALOG_TEMPLATE, {
    list: () => ({
      resources: Object.keys(readCatalog()).map((harness) => ({ uri: harnessCatalogUri(harness), name: harness })),
    }),
  });
  server.registerResource(
    'harness-catalog',
    template,
    {
      title: 'Harness model catalog',
      description: "One harness's records from the model catalog.",
      mimeType,
    },
    (uri, variables) => {
      const segment = variables.harness;
      const harness = typeof segment === 'string' ? decodeResourceSegment(segment) : undefined;
      const catalog = readCatalog();
      if (harness === undefined || !Object.hasOwn(catalog, harness)) throw new ResourceNotFoundError(uri.href);
      return {
        contents: [{ uri: uri.href, mimeType, text: encodeModelCatalog({ [harness]: catalog[harness] }) }],
      };
    },
  );
}
