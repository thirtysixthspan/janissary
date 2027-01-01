// Monitor-domain wire types and RPCs, composed into the shared contract by ../protocol.ts.
import type { MONITOR_SCHEMAS } from '../protocol-schemas/monitor.js';
import type { RpcCalls } from '../protocol-schemas/rpc-types.js';

// One AI-monitor suggestion in the monitor window's feed: which persona produced it, which
// tab's activity it is about, and the optional one-click command.
export type SuggestionView = {
  id: string;
  text: string;
  command?: string;
  timestamp: number;
  persona: string;
  about: string;
};

export type MonitorRpcCall = RpcCalls<typeof MONITOR_SCHEMAS>;
