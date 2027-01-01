import type { RpcCall } from '@shared/protocol';
import { errorText } from '@shared/error-text';
import {
  createJSONRPCErrorResponse, createJSONRPCNotification, JSONRPCClient, JSONRPCErrorException,
  type JSONRPCResponse,
} from 'json-rpc-2.0';

const CONNECTION_ENDED = 'connection closed';
const REQUEST_TIMED_OUT = 'request timed out';

export type RequestResult<T> = { ok: true; value: T } | { ok: false; error?: string; code?: number };
export type RequestOptions = { timeoutMs?: number };

type RequestHolder = {
  encodingError?: unknown;
  localFailure?: boolean;
  id?: number;
};

export class RpcExchange {
  private client: JSONRPCClient<RequestHolder>;
  private holders = new Map<number, RequestHolder>();

  constructor(private socket: () => WebSocket) {
    this.client = new JSONRPCClient<RequestHolder>((payload, holder) => {
      this.sendPayload(payload, holder);
    });
  }

  private sendPayload(payload: unknown, holder?: RequestHolder): void {
    let encoded: string;
    try {
      encoded = JSON.stringify(payload);
    } catch (error) {
      if (holder) {
        holder.encodingError = error;
        holder.localFailure = true;
      }
      throw error;
    }
    const id = (payload as { id?: unknown }).id;
    if (holder && typeof id === 'number') {
      holder.id = id;
      this.holders.set(id, holder);
    }
    try {
      this.socket().send(encoded);
    } catch {
      if (holder) holder.localFailure = true;
      throw new Error(CONNECTION_ENDED);
    }
  }

  send(call: RpcCall): void {
    const socket = this.socket();
    if (socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify(createJSONRPCNotification(call.method, call.params)));
  }

  receive(response: unknown): void {
    this.client.receive(response as JSONRPCResponse);
  }

  drain(): void {
    for (const holder of this.holders.values()) holder.localFailure = true;
    this.holders.clear();
    this.client.rejectAllPendingRequests(CONNECTION_ENDED);
  }

  async request<T>(call: RpcCall, options?: RequestOptions): Promise<RequestResult<T>> {
    if (this.socket().readyState !== WebSocket.OPEN) return { ok: false };
    const holder: RequestHolder = {};
    const timeoutMs = options?.timeoutMs;
    const requester = timeoutMs === undefined
      ? this.client
      : this.client.timeout(timeoutMs, (id) => {
        if (typeof id === 'number') {
          const timedOut = this.holders.get(id);
          if (timedOut) timedOut.localFailure = true;
        }
        return createJSONRPCErrorResponse(id, 0, REQUEST_TIMED_OUT);
      });
    try {
      const value: unknown = await requester.request(call.method, call.params, holder);
      if (holder.id !== undefined) this.holders.delete(holder.id);
      return { ok: true, value: value as T };
    } catch (error) {
      if (holder.id !== undefined) this.holders.delete(holder.id);
      if (holder.encodingError !== undefined) throw holder.encodingError;
      if (error instanceof JSONRPCErrorException) {
        return holder.localFailure
          ? { ok: false, error: error.message }
          : { ok: false, error: error.message, code: error.code };
      }
      return { ok: false, error: errorText(error) };
    }
  }
}
