import type { CompletionCursor, CompletionResult } from './types.js';
import { completeWord } from './helpers.js';

export type SystemScheduleCompletions = {
  names: string[];
  scripts: string[];
  activeRecurringNames: string[];
  pausedNames: string[];
};

const WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

export function completeSystemSchedule(
  cursor: CompletionCursor,
  options: SystemScheduleCompletions | undefined,
): CompletionResult | null {
  const { command, argumentIndex, preceding } = cursor;
  if (command !== 'schedule') return null;
  if (argumentIndex === 1) return completeWord(cursor, ['system']);
  if (preceding[1]?.toLowerCase() !== 'system') return null;
  if (argumentIndex === 2) return completeWord(cursor, ['list', 'cancel', 'clear', 'pause', 'resume']);
  if (argumentIndex === 3) return completeWord(cursor, thirdArgumentCandidates(preceding[2], options));
  if (preceding.at(-1)?.toLowerCase() === 'script') return completeWord(cursor, options?.scripts ?? []);
  if (preceding[3]?.toLowerCase() === 'every') {
    if (argumentIndex === 4) return completeWord(cursor, ['day', ...WEEKDAYS]);
    if (['day', ...WEEKDAYS].includes(preceding[4]?.toLowerCase() ?? '') && argumentIndex === 5) {
      return completeWord(cursor, ['at']);
    }
  }
  if (shouldCompleteDate(cursor)) {
    return completeWord(cursor, ['at']);
  }
  return null;
}

function thirdArgumentCandidates(
  subcommand: string | undefined,
  options: SystemScheduleCompletions | undefined,
): string[] {
  const action = subcommand?.toLowerCase();
  if (action === 'cancel') return options?.names ?? [];
  if (action === 'pause') return options?.activeRecurringNames ?? [];
  if (action === 'resume') return options?.pausedNames ?? [];
  return ['at', 'on', 'every'];
}

function shouldCompleteDate({ preceding, argumentIndex }: CompletionCursor): boolean {
  return preceding[3]?.toLowerCase() === 'on' && argumentIndex >= 5
    && (/^\d{1,2}\/\d{1,2}$/.test(preceding[4] ?? '')
      || Boolean(preceding[5] && /^\d{1,2}(st|nd|rd|th)?$/i.test(preceding[5])));
}
