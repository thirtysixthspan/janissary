import {
  createConnectionGuards,
  type ConnectionRow as SharedConnectionRow,
  type ConnectionsPayload as SharedConnectionsPayload,
  type RecordConnectionRow as SharedRecordConnectionRow,
} from '@shared/plugins/connections/shared';
import { isAgentTerminalStatus, type AgentTerminalStatus } from '../api';

export type ConnectionRow = SharedConnectionRow<AgentTerminalStatus>;
export type ConnectionsPayload = SharedConnectionsPayload<AgentTerminalStatus>;
export type RecordConnectionRow = SharedRecordConnectionRow<AgentTerminalStatus>;

export const { isConnectionsPayload } = createConnectionGuards(isAgentTerminalStatus);
