export type ConnectionKind = 'sqlite' | 'shell' | 'acp' | 'browser' | 'ssh' | 'terminal';

export type CloseOutcome = { closed: boolean; text: string };
