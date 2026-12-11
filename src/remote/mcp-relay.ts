import { readRolesListing } from '../commands/roles.js';
import type { Managers } from '../managers.js';
import { createLocalExecutor, MCP_CHANNEL_CLOSED, type RestoredMcpTab } from '../mcp/executor.js';
import { ROLES_RELAY } from '../mcp/roles-resource.js';
import type { ToolResult } from '../mcp/tools.js';
import { decodeRelayCall } from './mcp-relay-call.js';
import type { ClientFrame, ServerFrame } from './protocol-frames.js';

type McpCallFrame = Extract<ServerFrame, { type: 'mcp-call' }>;
type McpCancelFrame = Extract<ServerFrame, { type: 'mcp-cancel' }>;

export function createMcpRelay(managers: Managers, send: (frame: ClientFrame) => void, restoredTab?: RestoredMcpTab) {
  const execute = createLocalExecutor(managers, restoredTab);
  const pending = new Map<string, AbortController>();
  const settled = new Map<string, ToolResult>();

  const answer = (call: string, result: ToolResult): void => {
    send({ type: 'mcp-result', call, text: result.text, isError: result.isError });
  };

  return {
    handle(frame: McpCallFrame): void {
      const result = settled.get(frame.call);
      if (result) { answer(frame.call, result); return; }
      if (pending.has(frame.call)) return;
      if (frame.tool === ROLES_RELAY) {
        let result: ToolResult;
        try {
          result = { text: readRolesListing(managers), isError: false };
        } catch (error: unknown) {
          result = { text: error instanceof Error ? error.message : String(error), isError: true };
        }
        settled.set(frame.call, result);
        answer(frame.call, result);
        return;
      }
      const call = decodeRelayCall(managers, frame);
      if (call.error !== undefined) {
        answer(frame.call, { text: call.error, isError: true });
        return;
      }
      const controller = new AbortController();
      pending.set(frame.call, controller);
      const settle = (result: ToolResult): void => {
        if (pending.get(frame.call) !== controller) return;
        pending.delete(frame.call);
        settled.set(frame.call, result);
        answer(frame.call, result);
      };
      void execute(frame.tool, call.args, controller.signal, call.identity).then(settle, (error: unknown) => {
        settle({ text: error instanceof Error ? error.message : String(error), isError: true });
      });
    },
    cancel(frame: McpCancelFrame): void {
      if (frame.received) settled.delete(frame.call);
      else pending.get(frame.call)?.abort();
    },
    reconcile(replayable: readonly string[]): void {
      const candidates = new Set(replayable);
      for (const call of settled.keys()) {
        if (!candidates.has(call)) settled.delete(call);
      }
    },
    clear(): void {
      const controllers = [...pending.values()].toReversed();
      pending.clear();
      settled.clear();
      for (const controller of controllers) controller.abort(MCP_CHANNEL_CLOSED);
    },
  };
}
