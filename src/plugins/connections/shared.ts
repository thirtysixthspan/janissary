export const CONNECTIONS_PAYLOAD_SCHEMA_VERSION = 2;

export type AcpRole = string;

export type ConnectionKind = 'sqlite' | 'shell' | 'acp' | 'browser' | 'ssh' | 'terminal';
type ConnectionStatus<AgentStatus extends string> = typeof recordStatuses[number] | AgentStatus;
export type ConnectionActivity = {
  kind: 'message' | 'thought' | 'tool' | 'plan' | 'permission';
  text: string;
  timestamp: number;
  toolPhase?: 'command' | 'reply';
  toolCommand?: string;
};
export type ConnectionBlock = {
  prompt: string;
  preamble?: string;
  startedAt: number;
  entries: ConnectionActivity[];
  answer?: string;
  replies?: string[];
  endedAt?: number;
};
export type ConnectionSource =
  | { kind: 'acp'; model: string; ownerLabel: string; ownerName: string; role?: AcpRole }
  | { kind: 'agent'; model: string; ownerLabel: string; ownerName: string; runId: string; taskPath: string; subagentRole?: string };

export type ConnectionWindow = {
  id: string;
  source: ConnectionSource;
  blocks: ConnectionBlock[];
  totalBlocks: number;
  offset: number;
  hasOlder: boolean;
};

type ConnectionRowBase = {
  id: string;
  host: string;
  ownerLabel: string;
  ownerName: string;
  orderingTimestamp: number;
  focusTarget?: string;
  acpRef?: { scope: 'tab'; label: string; role: AcpRole } | { scope: 'monitor'; name: string };
};

export type LiveConnectionRow = ConnectionRowBase & {
  type: 'live'; kind: ConnectionKind; display: string; status: 'Open'; permanent?: true;
};
export type RecordConnectionRow<AgentStatus extends string> = ConnectionRowBase & {
  type: 'record'; kind: ConnectionKind | 'agent'; title: string; model: string; role?: AcpRole;
  status: ConnectionStatus<AgentStatus>; runId?: string; subagentRole?: string; startedAt: number; updatedAt: number; endedAt?: number; window?: ConnectionWindow;
};
export type ConnectionRow<AgentStatus extends string> = LiveConnectionRow | RecordConnectionRow<AgentStatus>;

export function recordConnectionName(row: Pick<RecordConnectionRow<string>, 'kind' | 'ownerName' | 'role' | 'subagentRole'>): string {
  if (row.kind === 'agent' && row.subagentRole !== undefined) return `subagent:${row.subagentRole}`;
  return row.kind === 'acp' && row.role !== undefined
    ? `acp:${row.role}:${row.ownerName}`
    : `${row.kind}:${row.ownerName}`;
}

export type ConnectionsPayload<AgentStatus extends string> =
  | { kind: 'connection'; record: ConnectionRow<AgentStatus> }
  | { kind: 'list'; rows: ConnectionRow<AgentStatus>[] };

export type ConnectionsIntent =
  | { intent: 'open' | 'close'; payload: { kind: ConnectionKind; id: string; ownerLabel: string } }
  | { intent: 'open-record'; payload: { id: string } }
  | { intent: 'refresh'; payload: Record<string, never> }
  | { intent: 'cancel' | 'close-session' | 'terminate' | 'delete' | 'focus' | 'load-older' | 'open-record-json'; payload: { id: string } };

const kinds = ['sqlite', 'shell', 'acp', 'browser', 'ssh', 'terminal'] as const;
const recordStatuses = ['Idle', 'Running', 'Closed'] as const;
type AgentStatusGuard<AgentStatus extends string> = (value: unknown) => value is AgentStatus;
const hasOwn = (value: object, key: string): boolean => Object.hasOwn(value, key);

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAcpRole(value: unknown): value is AcpRole {
  return typeof value === 'string' && value.trim().length > 0;
}

function optionalString(row: Record<string, unknown>, key: string): boolean {
  return !hasOwn(row, key) || typeof row[key] === 'string';
}

function optionalNonemptyString(row: Record<string, unknown>, key: string): boolean {
  if (!hasOwn(row, key)) return true;
  const value = row[key];
  return typeof value === 'string' && value.trim().length > 0;
}

function optionalNumber(row: Record<string, unknown>, key: string): boolean {
  return !hasOwn(row, key) || (typeof row[key] === 'number' && Number.isFinite(row[key]));
}

function isActivity(value: unknown): value is ConnectionActivity {
  if (!object(value) || !['message', 'thought', 'tool', 'plan', 'permission'].includes(String(value.kind))
    || typeof value.text !== 'string' || typeof value.timestamp !== 'number' || !Number.isFinite(value.timestamp)) return false;
  if (hasOwn(value, 'toolPhase') && value.toolPhase !== 'command' && value.toolPhase !== 'reply') return false;
  return !hasOwn(value, 'toolCommand') || typeof value.toolCommand === 'string';
}

function isBlock(value: unknown): value is ConnectionBlock {
  return object(value) && typeof value.prompt === 'string'
    && typeof value.startedAt === 'number' && Number.isFinite(value.startedAt)
    && Array.isArray(value.entries) && value.entries.every(isActivity)
    && optionalString(value, 'preamble') && optionalString(value, 'answer') && optionalNumber(value, 'endedAt')
    && (!hasOwn(value, 'replies') || (Array.isArray(value.replies)
      && value.replies.every((reply: unknown) => typeof reply === 'string')));
}

function isSource(value: unknown): value is ConnectionSource {
  if (!object(value) || typeof value.model !== 'string' || typeof value.ownerLabel !== 'string'
    || typeof value.ownerName !== 'string') return false;
  if (value.kind === 'acp') return !hasOwn(value, 'subagentRole')
    && (!hasOwn(value, 'role') || isAcpRole(value.role));
  return value.kind === 'agent' && !hasOwn(value, 'role')
    && typeof value.runId === 'string' && typeof value.taskPath === 'string'
    && optionalNonemptyString(value, 'subagentRole');
}

function isWindow(value: unknown): value is ConnectionWindow {
  return object(value) && typeof value.id === 'string'
    && isSource(value.source) && Array.isArray(value.blocks) && value.blocks.every(isBlock)
    && typeof value.totalBlocks === 'number' && Number.isFinite(value.totalBlocks)
    && typeof value.offset === 'number' && Number.isFinite(value.offset)
    && typeof value.hasOlder === 'boolean';
}

function isAcpRef(value: unknown): boolean {
  if (!object(value)) return false;
  if (value.scope === 'tab') return typeof value.label === 'string' && isAcpRole(value.role);
  return value.scope === 'monitor' && typeof value.name === 'string';
}

function validateRow<AgentStatus extends string>(
  value: unknown,
  isAgentStatus: AgentStatusGuard<AgentStatus>,
): value is ConnectionRow<AgentStatus> {
  if (!object(value) || typeof value.id !== 'string' || typeof value.host !== 'string'
    || typeof value.ownerLabel !== 'string'
    || typeof value.ownerName !== 'string' || typeof value.orderingTimestamp !== 'number'
    || !Number.isFinite(value.orderingTimestamp) || !optionalString(value, 'focusTarget') || !optionalString(value, 'runId')
    || !optionalNumber(value, 'startedAt') || !optionalNumber(value, 'updatedAt')
    || !optionalNumber(value, 'endedAt') || (hasOwn(value, 'window') && !isWindow(value.window))
    || (hasOwn(value, 'acpRef') && !isAcpRef(value.acpRef))) return false;
  if (value.type === 'live') {
    return kinds.includes(value.kind as typeof kinds[number]) && typeof value.display === 'string'
      && value.status === 'Open' && (!hasOwn(value, 'permanent') || value.permanent === true)
      && !hasOwn(value, 'role');
  }
  return value.type === 'record' && (kinds.includes(value.kind as typeof kinds[number]) || value.kind === 'agent')
    && (value.kind === 'acp'
      ? !hasOwn(value, 'subagentRole') && (!hasOwn(value, 'role') || isAcpRole(value.role))
      : !hasOwn(value, 'role') && optionalNonemptyString(value, 'subagentRole'))
    && typeof value.title === 'string' && typeof value.model === 'string'
    && (recordStatuses.includes(value.status as typeof recordStatuses[number]) || isAgentStatus(value.status))
    && typeof value.startedAt === 'number' && typeof value.updatedAt === 'number';
}

export function createConnectionGuards<AgentStatus extends string>(isAgentStatus: AgentStatusGuard<AgentStatus>) {
  const isConnectionRow = (value: unknown): value is ConnectionRow<AgentStatus> => validateRow(value, isAgentStatus);
  const isConnectionsPayload = (value: unknown): value is ConnectionsPayload<AgentStatus> => {
    if (!object(value)) return false;
    if (value.kind === 'list') return Array.isArray(value.rows) && value.rows.every(isConnectionRow);
    return value.kind === 'connection' && isConnectionRow(value.record) && value.record.type === 'record';
  };
  return { isConnectionRow, isConnectionsPayload };
}

export function isKindIdOwnerIntent(value: unknown): value is { kind: ConnectionKind; id: string; ownerLabel: string } {
  return object(value) && Object.keys(value).length === 3
    && kinds.includes(value.kind as typeof kinds[number]) && typeof value.id === 'string'
    && typeof value.ownerLabel === 'string';
}
