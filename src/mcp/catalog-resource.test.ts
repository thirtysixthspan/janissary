import type { McpHttpHandler } from '@modelcontextprotocol/server';
import { describe, expect, it, vi } from 'vitest';
import { encodeModelCatalog, type ModelCatalog } from '../models/catalog-file.js';
import type { CatalogReader } from './catalog-resource.js';
import { createHandler, type RunResourceReader } from './handler.js';
import { rpc } from './http.test.fixture.js';
import type { ToolExecutor } from './tools.js';

const CATALOG_URI = 'models://catalog';
const MODERN_VERSION = '2026-07-28';
const MODERN_META = {
  'io.modelcontextprotocol/protocolVersion': MODERN_VERSION,
  'io.modelcontextprotocol/clientInfo': { name: 'catalog-test', version: '1.0.0' },
  'io.modelcontextprotocol/clientCapabilities': {},
};

type RpcReply = {
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
};

async function rpcEnvelope(
  handler: McpHttpHandler,
  method: string,
  params: Record<string, unknown> = {},
): Promise<RpcReply> {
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
  const data = body.split('\n').find((line) => line.startsWith('data: '));
  if (data === undefined) throw new Error('Expected an SSE response with JSON-RPC data.');
  return JSON.parse(data.slice('data: '.length)) as RpcReply;
}

async function modernRpc(handler: McpHttpHandler, method: string, params: Record<string, unknown> = {}): Promise<RpcReply> {
  const response = await handler.fetch(new Request('http://localhost/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'mcp-protocol-version': MODERN_VERSION,
      'mcp-method': method,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: { ...params, _meta: MODERN_META } }),
  }));
  expect(response.status).toBe(200);
  const body = await response.text();
  const data = body.split('\n').find((line) => line.startsWith('data: '));
  if (data === undefined) {
    try {
      return JSON.parse(body) as RpcReply;
    } catch {
      throw new Error(`Expected a JSON-RPC response, got: ${body}`);
    }
  }
  return JSON.parse(data.slice('data: '.length)) as RpcReply;
}

describe('fixed model catalog resource', () => {
  it('advertises resource subscriptions only to modern-era instances', async () => {
    const withCatalog = createHandler(vi.fn<ToolExecutor>(), undefined, undefined, () => ({}));
    const withoutCatalog = createHandler(vi.fn<ToolExecutor>());

    const modernWithReader = await modernRpc(withCatalog, 'server/discover');
    expect(modernWithReader.result).toMatchObject({
      capabilities: { resources: { subscribe: true, listChanged: true } },
    });
    const modernWithoutReader = await modernRpc(withoutCatalog, 'server/discover');
    expect(modernWithoutReader.result).not.toHaveProperty('capabilities.resources.subscribe');
    const legacyWithReader = await rpcEnvelope(withCatalog, 'initialize', {
      protocolVersion: '2025-11-25',
      capabilities: {},
      clientInfo: { name: 'test', version: '1.0.0' },
    });
    expect(legacyWithReader.result).not.toHaveProperty('capabilities.resources.subscribe');
  });

  it('lists the catalog and one entry per harness key', async () => {
    const readCatalog = vi.fn<CatalogReader>(() => ({ claude: [{ id: 'standard' }], codex: [] }));
    const handler = createHandler(vi.fn<ToolExecutor>(), undefined, undefined, readCatalog);
    const harnessMetadata = {
      title: 'Harness model catalog',
      description: "One harness's records from the model catalog.",
      mimeType: 'application/json',
    };

    expect(await rpc(handler, 'resources/list')).toEqual({ resources: [
      {
        uri: CATALOG_URI,
        name: 'catalog',
        title: 'Model catalog',
        description: 'The models each harness on this host accepts for a delegated launch, with disabled and hidden flags.',
        mimeType: 'application/json',
      },
      { uri: `${CATALOG_URI}/claude`, name: 'claude', ...harnessMetadata },
      { uri: `${CATALOG_URI}/codex`, name: 'codex', ...harnessMetadata },
    ] });
    expect(await rpc(handler, 'resources/templates/list')).toEqual({ resourceTemplates: [
      { name: 'harness-catalog', uriTemplate: 'models://catalog/{harness}', ...harnessMetadata },
    ] });
    expect(readCatalog).toHaveBeenCalledTimes(1);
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
    expect(await rpc(handler, 'resources/list')).toEqual({ resources: [{
      uri: CATALOG_URI,
      name: 'catalog',
      title: 'Model catalog',
      description: 'The models each harness on this host accepts for a delegated launch, with disabled and hidden flags.',
      mimeType: 'application/json',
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

describe('harness model catalog resource', () => {
  function handlerFor(catalog: ModelCatalog, readCatalog = vi.fn<CatalogReader>(() => catalog)) {
    return { handler: createHandler(vi.fn<ToolExecutor>(), undefined, undefined, readCatalog), readCatalog };
  }

  it('serves one harness as a single-key object and an empty harness as an empty list', async () => {
    const catalog: ModelCatalog = { claude: [{ id: 'standard', name: 'Standard' }], codex: [] };
    const { handler, readCatalog } = handlerFor(catalog);

    for (const [uri, expected] of [
      [`${CATALOG_URI}/claude`, { claude: catalog.claude }],
      [`${CATALOG_URI}/codex`, { codex: [] }],
    ] as const) {
      const result = await rpc(handler, 'resources/read', { uri }) as { contents: { text: string }[] };
      expect(result).toEqual({ contents: [{
        uri,
        mimeType: 'application/json',
        text: encodeModelCatalog(expected),
      }] });
      expect(JSON.parse(result.contents[0]!.text)).toEqual(expected);
    }
    expect(readCatalog).toHaveBeenCalledTimes(2);
  });

  it('refuses an unknown harness with the resource-not-found error', async () => {
    const { handler } = handlerFor({ claude: [{ id: 'standard' }] });

    for (const uri of [`${CATALOG_URI}/gemini`, `${CATALOG_URI}/toString`, `${CATALOG_URI}/%ZZ`]) {
      const reply = await rpcEnvelope(handler, 'resources/read', { uri });
      expect(reply).not.toHaveProperty('result');
      expect(reply.error).toMatchObject({ code: -32_602, data: { uri } });
      expect(reply.error?.data).toEqual({ uri });
    }
  });

  it('lists and reads a harness key that needs percent-encoding', async () => {
    const catalog: ModelCatalog = { 'my harness': [{ id: 'standard' }] };
    const { handler } = handlerFor(catalog);

    expect(await rpc(handler, 'resources/list')).toEqual({ resources: [
      {
        uri: CATALOG_URI,
        name: 'catalog',
        title: 'Model catalog',
        description: 'The models each harness on this host accepts for a delegated launch, with disabled and hidden flags.',
        mimeType: 'application/json',
      },
      {
        uri: `${CATALOG_URI}/my%20harness`,
        name: 'my harness',
        title: 'Harness model catalog',
        description: "One harness's records from the model catalog.",
        mimeType: 'application/json',
      },
    ] });
    const result = await rpc(handler, 'resources/read', { uri: `${CATALOG_URI}/my%20harness` }) as { contents: { text: string }[] };
    expect(JSON.parse(result.contents[0]!.text)).toEqual(catalog);
  });

  it('round-trips empty and dot harness keys alongside tilde keys', async () => {
    const catalog: ModelCatalog = {
      '': [{ id: 'empty' }],
      '.': [{ id: 'dot' }],
      '..': [{ id: 'dotdot' }],
      '~': [{ id: 'tilde' }],
      '~.': [{ id: 'tilde-dot' }],
      '~..': [{ id: 'tilde-dotdot' }],
    };
    const { handler } = handlerFor(catalog);
    const expected = [
      [`${CATALOG_URI}/%7E`, ''],
      [`${CATALOG_URI}/%7E.`, '.'],
      [`${CATALOG_URI}/%7E..`, '..'],
      [`${CATALOG_URI}/~`, '~'],
      [`${CATALOG_URI}/~.`, '~.'],
      [`${CATALOG_URI}/~..`, '~..'],
    ] as const;

    const listing = await rpc(handler, 'resources/list') as { resources: { uri: string; name: string }[] };
    expect(listing.resources.map(({ uri, name }) => ({ uri, name }))).toEqual([
      { uri: CATALOG_URI, name: 'catalog' },
      ...expected.map(([uri, name]) => ({ uri, name })),
    ]);
    for (const [uri, harness] of expected) {
      const result = await rpc(handler, 'resources/read', { uri }) as { contents: { text: string }[] };
      expect(result.contents).toEqual([{
        uri,
        mimeType: 'application/json',
        text: encodeModelCatalog({ [harness]: catalog[harness] }),
      }]);
    }
  });
});
