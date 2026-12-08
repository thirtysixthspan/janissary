import { parseResetClause, type ResumeReset } from './auto-resume.js';

// The Claude half of usage-limit observation, kept out of `auto-resume.ts` so its table stays the
// harnesses Janissary schedules for itself. Claude resumes itself by default, so what the delegated
// run needs from its screen is not a reset to schedule at but a decision: is Claude holding the
// session for the reset, or has it stopped and handed the prompt back?

// How many trailing non-blank rows the notice is read from. The notice sits in the transcript above
// the composer, so a screen that has printed since is history rather than a live blockage.
const CLAUDE_WINDOW_ROWS = 12;

// Claude's limit notice: the limit wording and then the moment it resets. The clause goes through
// the same reader the other harnesses use, so a clock time, a date, and a duration resolve alike.
// Anchored on the notice's own "limit reached" or "hit your limit" wording, so output that merely
// mentions a limit and a reset, or the "Approaching usage limit" warning Claude shows while it keeps
// working, never reads as a stop. The clause ends at a full stop, at the end of its own row (rows are
// joined with `;`), or before a parenthesised suffix such as a time zone, so a notice with no
// trailing period still parses.
const CLAUDE_LIMIT_PATTERN = /\b(?:limit (?:reached|hit)|hit your (?:usage )?limit)\b[^]{0,200}?(?:try again|resets?|reset)\s*(at|in)?\s*([^.;(]+)/i;

// The wording Claude paints while it holds the session for the reset itself. A native wait owns
// the resumption, so nothing Janissary schedules may run beside it.
const CLAUDE_NATIVE_WAIT = /(?:waiting (?:for|until) .{0,60}(?:limit|reset)|will (?:automatically )?continue|continuing automatically|automatically resum)/i;

export type ClaudeLimitObservation =
  | Readonly<{ kind: 'none' }>
  | Readonly<{ kind: 'limit'; native: boolean; reset?: ResumeReset }>;

// What one Claude capture shows: no limit, or a live limit notice that is either Claude's own wait
// or a stop. The reset is present only when its clause parsed into a form the app trusts; a stop
// without one is still a stop, so the caller can keep the run blocked without scheduling anything.
export function observeClaudeLimit(text: string): ClaudeLimitObservation {
  const tail = text
    .split('\n')
    .filter((row) => row.trim() !== '')
    .slice(-CLAUDE_WINDOW_ROWS)
    .join(';')
    .replaceAll(/\s+/g, ' ');
  const match = CLAUDE_LIMIT_PATTERN.exec(tail);
  if (match === null) return { kind: 'none' };
  const reset = parseResetClause(match[1] ?? 'at', match[2] ?? '');
  return {
    kind: 'limit',
    native: CLAUDE_NATIVE_WAIT.test(tail),
    ...(reset !== undefined && { reset }),
  };
}
