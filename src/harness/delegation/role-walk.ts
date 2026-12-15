import {
  classifyRoleSignal,
  type RoleSignal,
} from './role-walk-classify.js';

export type RoleWalkEntry = Readonly<{
  harness: string;
  model: string;
  effort?: string;
}>;

export type RoleAttemptOutcome = 'running' | 'advanced' | 'failed' | 'served';

export type RoleAttempt = {
  harness: string;
  model: string;
  effort?: string;
  outcome: RoleAttemptOutcome;
  error?: string;
};

export type RoleWalkOutcome = 'advance' | 'commit' | 'settle' | 'exhausted' | 'ignore' | 'latched';

export type RoleWalkReport = Readonly<{ outcome: RoleWalkOutcome }>;

export type RoleWalk = {
  readonly role: string;
  readonly attempts: RoleAttempt[];
  servedBy?: RoleWalkEntry;
  currentEntry: () => RoleWalkEntry | undefined;
  report: (signal: RoleSignal) => RoleWalkReport;
};

function copyEntry(entry: RoleWalkEntry): RoleWalkEntry {
  return {
    harness: entry.harness,
    model: entry.model,
    ...(entry.effort !== undefined && { effort: entry.effort }),
  };
}

function runningAttempt(entry: RoleWalkEntry): RoleAttempt {
  return { ...copyEntry(entry), outcome: 'running' };
}

export function formatRoleExhaustion(role: string, attempts: readonly RoleAttempt[]): string {
  return [
    `every model in the ${role} role failed.`,
    ...attempts.map((attempt) => `- ${attempt.harness} ${attempt.model}: ${attempt.error ?? ''}`),
  ].join('\n');
}

export function createRoleWalk(role: string, entries: readonly RoleWalkEntry[]): RoleWalk {
  if (entries.length === 0) throw new Error('The role snapshot has no entries.');
  const snapshot = entries.map((entry) => copyEntry(entry));
  const attempts: RoleAttempt[] = [runningAttempt(snapshot[0])];
  let position = 0;
  let committed = false;
  let latched: RoleSignal | undefined;
  let finished = false;

  const walk: RoleWalk = {
    role,
    attempts,
    currentEntry: () => (finished ? undefined : snapshot[position]),
    report(signal: RoleSignal): RoleWalkReport {
      if (finished) return { outcome: 'ignore' };
      const current = attempts[position];
      const disposition = classifyRoleSignal(signal, {
        committed,
        ...(latched !== undefined && { latchedKind: latched.kind }),
      });
      if (disposition === 'ignore') return { outcome: 'ignore' };
      if (disposition === 'commit') {
        committed = true;
        current.outcome = 'served';
        walk.servedBy ??= copyEntry(snapshot[position]);
        return { outcome: 'commit' };
      }
      if (disposition === 'settle') {
        current.outcome = 'failed';
        if (signal.error !== undefined) current.error = signal.error;
        finished = true;
        return { outcome: 'settle' };
      }
      if (signal.kind === 'usage-limit' && latched === undefined) {
        latched = signal;
        return { outcome: 'latched' };
      }
      const error = signal.kind === 'exit' || signal.kind === 'failure'
        ? (latched?.error ?? signal.error)
        : (signal.error ?? latched?.error);
      if (position === snapshot.length - 1) {
        current.outcome = 'failed';
        if (error !== undefined) current.error = error;
        finished = true;
        return { outcome: 'exhausted' };
      }
      current.outcome = 'advanced';
      if (error !== undefined) current.error = error;
      position += 1;
      committed = false;
      latched = undefined;
      attempts.push(runningAttempt(snapshot[position]));
      return { outcome: 'advance' };
    },
  };
  return walk;
}
