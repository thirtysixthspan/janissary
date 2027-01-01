import type { ServerEvent } from '../protocol.js';
import { isRecord } from '../client-params/guards.js';
import {
  createInvalidRequestResponse, createJSONRPCNotification, isJSONRPCRequest, type JSONRPCRequest,
} from 'json-rpc-2.0';

export type JsonRpcFrameClassification =
  | { kind: 'call'; request: JSONRPCRequest }
  | { kind: 'error'; response: string }
  | { kind: 'dropped' };

export function classifyJsonRpcFrame(raw: string): JsonRpcFrameClassification {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { kind: 'dropped' };
  }
  if (!isRecord(parsed)) return { kind: 'dropped' };
  const id = parsed.id;
  const usableId = typeof id === 'string' || (typeof id === 'number' && Number.isFinite(id));
  const callId = !Object.hasOwn(parsed, 'id') || usableId;
  if (isJSONRPCRequest(parsed) && typeof parsed.method === 'string' && callId) {
    return { kind: 'call', request: parsed };
  }
  if (usableId) {
    return { kind: 'error', response: JSON.stringify(createInvalidRequestResponse(parsed)) };
  }
  return { kind: 'dropped' };
}

export function encodeServerEventNotification(event: ServerEvent): string {
  const { t, ...params } = event;
  return JSON.stringify(createJSONRPCNotification(t, params));
}
