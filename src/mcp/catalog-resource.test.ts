import type { McpHttpHandler } from '@modelcontextprotocol/server';
import { describe, expect, it, vi } from 'vitest';
import { encodeModelCatalog, type ModelCatalog } from '../models/catalog-file.js';
import type { CatalogReader } from './catalog-resource.js';
import { createHandler, type RunResourceReader } from './handler.js';
import type { ToolExecutor } from './tools.js';

const CATALOG_URI = 'models://catalog';
const DATA_PREFIX = 'data: ';

async function rpc(
  handler: McpHttpHandler,
  method: string,
  params: Record<string, unknown> = {},
): Promise<unknown> {
  const response = await handler.fetch(new Request('http://localhost/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'mcp-protocol-version': '2025-11-25',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  }));
  expect(response.status).toBe(200);
  const body = await response.text();
  const data = body.split('\n').find((line) => line.startsWith(DATA_PREFIX));
  if (data === undefined) throw new Error('Expected an SSE response with JSON-RPC data.');
  const reply = JSON.parse(data.slice(DATA_PREFIX.length)) as { result?: unknown };
  expect(reply).toHaveProperty('result');
  return reply.result;
}

describe('fixed model catalog resource', () => {
  it('lists the fixed catalog with metadata', async () => {
    const readCatalog = vi.fn<CatalogReader>(() => ({ claude: [{ id: 'standard' }] }));
    const handler = createHandler(vi.fn<ToolExecutor>(), undefined, undefined, readCatalog);

    expect(await rpc(handler, 'resources/list')).toEqual({ resources: [{
      uri: CATALOG_URI,
      name: 'catalog',
      title: 'Model catalog',
      description: 'The models each harness on this host accepts for a delegated launch, with disabled and hidden flags.',
      mimeType: 'application/json',
    }] });
    expect(readCatalog).not.toHaveBeenCalled();
  });

  it('serves the snapshot in the catalog file shape with flags', async () => {
    const catalog: ModelCatalog = {
      claude: [
        { id: 'standard', name: 'Standard' },
        { id: 'disabled', disabled: true, hidden: false },
        { id: 'hidden', disabled: false, hidden: true },
        { id: 'disabled-and-hidden', disabled: true, hidden: true },
      ],
      codex: [],
    };
    const readCatalog = vi.fn<CatalogReader>(() => catalog);
    const handler = createHandler(vi.fn<ToolExecutor>(), undefined, undefined, readCatalog);

    const result = await rpc(handler, 'resources/read', { uri: CATALOG_URI }) as { contents: { text: string }[] };
    expect(result).toEqual({ contents: [{
      uri: CATALOG_URI,
      mimeType: 'application/json',
      text: encodeModelCatalog(catalog),
    }] });
    expect(JSON.parse(result.contents[0]!.text)).toEqual({
      claude: [
        { id: 'standard', name: 'Standard' },
        { id: 'disabled', disabled: true },
        { id: 'hidden', hidden: true },
        { id: 'disabled-and-hidden', disabled: true, hidden: true },
      ],
      codex: [],
    });
    expect(readCatalog).toHaveBeenCalledTimes(1);
  });

  it('serves an empty catalog as an empty object', async () => {
    const handler = createHandler(vi.fn<ToolExecutor>(), undefined, undefined, () => ({}));

    expect(await rpc(handler, 'resources/read', { uri: CATALOG_URI })).toEqual({ contents: [{
      uri: CATALOG_URI,
      mimeType: 'application/json',
      text: '{}\n',
    }] });
  });

  it('registers no catalog resource and no new tool without a reader', async () => {
    const executor = vi.fn<ToolExecutor>();
    const readRun = vi.fn<RunResourceReader>();
    const withoutCatalog = createHandler(executor, undefined, readRun);
    const withCatalog = createHandler(executor, undefined, readRun, () => ({}));

    expect(await rpc(withoutCatalog, 'resources/list')).toEqual({ resources: [] });
    expect(await rpc(withCatalog, 'tools/list')).toEqual(await rpc(withoutCatalog, 'tools/list'));
  });
});
