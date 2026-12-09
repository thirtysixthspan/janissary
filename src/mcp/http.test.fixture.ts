import type { McpHttpHandler } from '@modelcontextprotocol/server';
import { expect } from 'vitest';

const DATA_PREFIX = 'data: ';

export const MODERN_PROTOCOL_VERSION = '2026-07-28';

export type RpcReply = {
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
};

export async function rpc(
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

export function modernMeta(clientName: string): Record<string, unknown> {
  return {
    'io.modelcontextprotocol/protocolVersion': MODERN_PROTOCOL_VERSION,
    'io.modelcontextprotocol/clientInfo': { name: clientName, version: '1.0.0' },
    'io.modelcontextprotocol/clientCapabilities': {},
  };
}

export async function modernRpc(
  handler: McpHttpHandler,
  method: string,
  params: Record<string, unknown> = {},
  clientName = 'mcp-test-client',
): Promise<RpcReply> {
  const response = await handler.fetch(new Request('http://localhost/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'mcp-protocol-version': MODERN_PROTOCOL_VERSION,
      'mcp-method': method,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: { ...params, _meta: modernMeta(clientName) } }),
  }));
  expect(response.status).toBe(200);
  const body = await response.text();
  const data = body.split('\n').find((line) => line.startsWith(DATA_PREFIX));
  if (data === undefined) {
    try {
      return JSON.parse(body) as RpcReply;
    } catch {
      throw new Error(`Expected a JSON-RPC response, got: ${body}`);
    }
  }
  return JSON.parse(data.slice(DATA_PREFIX.length)) as RpcReply;
}
