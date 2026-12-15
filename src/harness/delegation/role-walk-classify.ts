export type RoleSignalKind =
  | 'sign-in'
  | 'usage-limit'
  | 'startup-refusal'
  | 'exit'
  | 'failure'
  | 'progress'
  | 'clarification'
  | 'working';

export type RoleSignalDisposition = 'advance' | 'commit' | 'settle' | 'ignore';

export type RoleSignal = Readonly<{
  kind: RoleSignalKind;
  error?: string;
}>;

export type RoleAttemptSignalState = Readonly<{
  committed: boolean;
  latchedKind?: RoleSignalKind;
}>;

const ELIGIBLE_KINDS: ReadonlySet<RoleSignalKind> = new Set(['sign-in', 'usage-limit', 'startup-refusal']);
const COMMIT_KINDS: ReadonlySet<RoleSignalKind> = new Set(['progress', 'clarification', 'working']);
const ENDING_KINDS: ReadonlySet<RoleSignalKind> = new Set(['exit', 'failure']);

export function classifyRoleSignal(
  signal: RoleSignal,
  state: RoleAttemptSignalState,
): RoleSignalDisposition {
  if (state.committed) {
    return COMMIT_KINDS.has(signal.kind) ? 'ignore' : 'settle';
  }
  if (state.latchedKind !== undefined) {
    if (signal.kind === state.latchedKind) return 'ignore';
    if (signal.kind === 'exit' || signal.kind === 'failure') return 'advance';
    if (signal.kind === 'sign-in' || signal.kind === 'startup-refusal') return 'advance';
    return 'ignore';
  }
  if (ELIGIBLE_KINDS.has(signal.kind)) return 'advance';
  if (COMMIT_KINDS.has(signal.kind)) return 'commit';
  if (ENDING_KINDS.has(signal.kind)) return 'settle';
  return 'ignore';
}
