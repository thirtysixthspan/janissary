// Schedule-domain wire types and RPCs, composed into the shared contract by ../protocol.ts.
import type { SCHEDULE_SCHEMAS } from '../protocol-schemas/schedule.js';
import type { RpcCalls } from '../protocol-schemas/rpc-types.js';

// One row in the floating "schedule" panel.
export type ScheduleView = { id: string; spec: string; next: string; recurring: boolean };
// One row in the aggregated "schedules" tab: a ScheduleView plus its owner label and command. System
// rows carry their immutable key; tab rows keep the original shape.
export type AggregatedScheduleView = ScheduleView & { tab: string; command: string }
  & ({ owner?: 'tab'; key?: never } | { owner: 'system'; key: string; paused?: true });
// The open "New schedule" dialog's data: eligible tab labels, the active label, and the project
// runscript catalog. Null in the snapshot when the dialog is closed.
export type ScheduleLaunchView = { targets: string[]; active: string; runscripts: string[] };

export type ScheduleRpcCall = RpcCalls<typeof SCHEDULE_SCHEMAS>;
