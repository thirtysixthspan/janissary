import { isAgentTerminalStatus, type AgentTerminalStatus } from '../api/index.js';
import {
  createConnectionGuards,
  type ConnectionRow as SharedConnectionRow,
  type ConnectionsPayload as SharedConnectionsPayload,
  type RecordConnectionRow as SharedRecordConnectionRow,
} from './shared.js';

export type ConnectionRow = SharedConnectionRow<AgentTerminalStatus>;
export type ConnectionsPayload = SharedConnectionsPayload<AgentTerminalStatus>;
export type RecordConnectionRow = SharedRecordConnectionRow<AgentTerminalStatus>;

export const { isConnectionRow, isConnectionsPayload } = createConnectionGuards(isAgentTerminalStatus);
