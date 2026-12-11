import type { McpHttpHandler } from '@modelcontextprotocol/server';
import { describe, expect, it, vi } from 'vitest';
import { createHandler, type RunResourceReader } from './handler.js';
import { rpc, type RpcReply } from './http.test.fixture.js';
import { findRoleText, parseRolesListing, roleListEntries, type RolesSource } from './roles-resource.js';
import type { ToolExecutor } from './tools.js';

const LISTING_TEXT = `{
  "roles": [
    {
      "description": "Plans the work",
      "name": "planning",
      "models": [],
      "commands": ["roles list"]
    },
    {
      "name": "code review",
      "description": "Reviews the code",
      "models": [],
      "commands": []
    },
    {
      "name": "__proto__",
      "description": "Prototype named role",
      "models": [],
      "commands": []
    },
    {
      "name": "quiet",
      "description": "",
      "models": [],
      "commands": []
    }
  ]
}`;

describe('roles listing core', () => {
  it('parses a listing keeping role objects and order', () => {
    const roles = parseRolesListing(LISTING_TEXT);

    expect(roles.map((role) => role.name)).toEqual(['planning', 'code review', '__proto__', 'quiet']);
    expect(JSON.stringify(roles[0])).toBe(
      '{"description":"Plans the work","name":"planning","models":[],"commands":["roles list"]}',
    );
  });

  it('throws Roles listing is malformed for text outside the listing shape', () => {
    const malformedTexts = [
      'not json',
      '[]',
      '{}',
      '{"roles":{}}',
      '{"roles":[{"description":"x"}]}',
      '{"roles":[{"name":"x","description":42}]}',
    ];

    for (const text of malformedTexts) {
      expect(() => parseRolesListing(text)).toThrow(new Error('Roles listing is malformed.'));
    }
  });

  it('builds list entries with encoded URIs, stored names and descriptions, omitting an empty description', () => {
    const roles = parseRolesListing(LISTING_TEXT);

    const entries = roleListEntries(roles);

    expect(entries).toEqual([
      { uri: 'roles://catalog/planning', name: 'planning', description: 'Plans the work' },
      { uri: 'roles://catalog/code%20review', name: 'code review', description: 'Reviews the code' },
      { uri: 'roles://catalog/__proto__', name: '__proto__', description: 'Prototype named role' },
      { uri: 'roles://catalog/quiet', name: 'quiet' },
    ]);
    expect(entries[3]).not.toHaveProperty('description');
  });

  it('finds a role by trimmed, case-insensitive, decoded segment', () => {
    const roles = parseRolesListing(LISTING_TEXT);
    const planningText = `{
  "roles": [
    {
      "description": "Plans the work",
      "name": "planning",
      "models": [],
      "commands": [
        "roles list"
      ]
    }
  ]
}`;

    expect(findRoleText(roles, 'PLANNING')).toBe(planningText);
    expect(findRoleText(roles, '%20planning')).toBe(planningText);
    expect(JSON.parse(findRoleText(roles, 'code%20review') ?? '')).toEqual({
      roles: [{ name: 'code review', description: 'Reviews the code', models: [], commands: [] }],
    });
    expect(JSON.parse(findRoleText(roles, '__proto__') ?? '')).toEqual({
      roles: [{ name: '__proto__', description: 'Prototype named role', models: [], commands: [] }],
    });
  });

  it('returns undefined for an unknown, absent built-in or undecodable role', () => {
    const roles = parseRolesListing(LISTING_TEXT);

    expect(findRoleText(roles, 'reviewer')).toBeUndefined();
    expect(findRoleText(roles, 'research')).toBeUndefined();
    expect(findRoleText(roles, '%ZZ')).toBeUndefined();
  });
});

const ROLES_URI = 'roles://catalog';

const ROLES_DESCRIPTION = 'The roles in effect, each with its description, the harness, model, and effort choices the model catalog enables, and its command grants. It sends no change notifications, so read it again for current roles.';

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

function fakeRolesSource(initialText: string) {
  let text = initialText;
  const signals: AbortSignal[] = [];
  const source: RolesSource = {
    read: async (signal) => {
      signals.push(signal);
      return text;
    },
  };
  return {
    source,
    signals,
    setText(next: string) {
      text = next;
    },
  };
}

describe('static roles catalog resource', () => {
  it('lists the static roles resource with the Roles title and no-notification description', async () => {
    const { source } = fakeRolesSource('roles text');
    const handler = createHandler(vi.fn<ToolExecutor>(), undefined, undefined, undefined, source);

    expect(await rpc(handler, 'resources/list')).toEqual({ resources: [{
      uri: ROLES_URI,
      name: 'roles',
      title: 'Roles',
      description: ROLES_DESCRIPTION,
      mimeType: 'application/json',
    }] });
  });

  it('serves the source text for roles://catalog and calls the reader on every read', async () => {
    const fake = fakeRolesSource('first roles text');
    const handler = createHandler(vi.fn<ToolExecutor>(), undefined, undefined, undefined, fake.source);

    expect(await rpc(handler, 'resources/read', { uri: ROLES_URI })).toEqual({ contents: [{
      uri: ROLES_URI,
      mimeType: 'application/json',
      text: 'first roles text',
    }] });
    fake.setText('second roles text');
    expect(await rpc(handler, 'resources/read', { uri: ROLES_URI })).toEqual({ contents: [{
      uri: ROLES_URI,
      mimeType: 'application/json',
      text: 'second roles text',
    }] });
    expect(fake.signals).toHaveLength(2);
    for (const signal of fake.signals) expect(signal).toBeInstanceOf(AbortSignal);
  });

  it('fails the static read with the reader\'s message', async () => {
    const lastKnown = vi.fn(() => 'stale roles text');
    const source: RolesSource = {
      read: async () => {
        throw new Error('Janissary is not connected.');
      },
      lastKnown,
    };
    const handler = createHandler(vi.fn<ToolExecutor>(), undefined, undefined, undefined, source);

    const reply = await rpcEnvelope(handler, 'resources/read', { uri: ROLES_URI });

    expect(reply).not.toHaveProperty('result');
    expect(reply.error).toMatchObject({ code: -32_603, message: 'Janissary is not connected.' });
    expect(lastKnown).not.toHaveBeenCalled();
  });

  it('registers no roles resource and no new tool without a source', async () => {
    const executor = vi.fn<ToolExecutor>();
    const readRun = vi.fn<RunResourceReader>();
    const { source } = fakeRolesSource('roles text');
    const withoutSource = createHandler(executor, undefined, readRun);
    const withSource = createHandler(executor, undefined, readRun, undefined, source);

    expect(await rpc(withoutSource, 'resources/list')).toEqual({ resources: [] });
    const toolNames = async (handler: McpHttpHandler) =>
      ((await rpc(handler, 'tools/list')) as { tools: { name: string }[] }).tools.map((tool) => tool.name);
    expect(await toolNames(withoutSource)).toEqual(await toolNames(withSource));
  });
});
