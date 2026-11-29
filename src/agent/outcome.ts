export type AgentOutcome = 'completed' | 'failed' | 'terminated' | 'partial';

const terminalStatusByOutcome = {
  completed: 'Completed',
  failed: 'Failed',
  terminated: 'Terminated',
  partial: 'Partial',
} as const satisfies Record<AgentOutcome, string>;

export type AgentTerminalStatus = typeof terminalStatusByOutcome[AgentOutcome];

const terminalStatuses = new Set<string>(Object.values(terminalStatusByOutcome));

export function terminalStatusFor(outcome: AgentOutcome): AgentTerminalStatus {
  return terminalStatusByOutcome[outcome];
}

export function isAgentTerminalStatus(value: unknown): value is AgentTerminalStatus {
  return typeof value === 'string' && terminalStatuses.has(value);
}
