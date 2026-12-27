import type { ScreenCapture } from '../screen.js';
import { HARNESS_NAMES } from '../index.js';
import { parseInterval, parseMonthDay, parseTimeOfDay } from '../../schedule/parsing.js';
import { fmtTime } from '../../schedule/display.js';
import type { ScheduleEntry, TimeOfDay } from '../../schedule/types.js';

// How long after the stated reset the resume is typed in. The reset a harness names is the earliest
// moment it will take work again, so the resume waits for it rather than racing it.
export const RESUME_MARGIN_MS = 60_000;

// The trailing rows a limit screen is read from, and the reason it stops where it does: a message
// the harness later quotes in its scrollback has anything the harness printed since below it, and is
// history rather than a live blockage. Eight covers a recognized banner and the composer block the
// harness keeps painted beneath it — codex's banner wraps across three rows at the eighty columns a
// harness PTY gets by default, above its input box and `⏎ send` hint, and opencode's footer banner
// sits above the input, hint and model rows.
const LIMIT_WINDOW_ROWS = 8;

// opencode's usage-limit notice sits in the transcript rather than the footer, so more is painted
// beneath it: from its title down, eight rows of notice (the reset line, its wrap, the Extra Usage
// link and its wrapped URL, the border padding), then the agent footer row, three composer input
// rows, and the model, rule and status rows — fifteen in all. A resume prompt's message adds at least
// two more beneath it, which pushes a notice the app already acted on out of sixteen.
const NOTICE_WINDOW_ROWS = 16;

// A reset date this far behind now names next year's date: neither harness prints a year the
// parsers keep, and a reset only just passed is minutes behind, never months.
const HALF_YEAR_MS = 182 * 24 * 60 * 60 * 1000;

// How far ahead a stated duration is trusted. Matching what claude itself will wait for before it
// hands the decision back to the user; a larger number is more likely a misparse than a real wait.
const MAX_RELATIVE_MS = 24 * 60 * 60 * 1000;

// What the harness said it would accept work again at, as printed. `at` is a clock time today or
// tomorrow, `on` a calendar date (a weekly window), `in` a duration from now.
export type ResumeReset =
  | { kind: 'at'; time: TimeOfDay }
  | { kind: 'on'; month: number; day: number; time: TimeOfDay }
  | { kind: 'in'; ms: number };

// codex's usage-limit banner: the limit wording, then the reset clause it ends with. The clause
// runs to the next sentence break, so the surrounding upgrade/purchase links and the trailing full
// stop never reach the parsers. Anchored on "hit your usage limit" rather than the "You've" in front
// of it, which is what lets a typographic apostrophe match without the pattern caring which one
// codex printed.
const LIMIT_PATTERN = /hit your usage limit[^]{0,200}?try again (at|in) ([^.;]+)/i;

// opencode's usage-limit banner: `` `${limitName} usage limit` `` (or `Usage limit` when the response
// names no window), then ` reached. It will reset in ${duration}.`. Every spelling of `limitName`
// carries the same tail, so anchoring on it covers all of them at once. Its reset is always a
// duration from now, so the literal `in` is captured as the keyword and the clause that follows is
// read by the same arm codex's `try again in` clause uses. Both banner forms stay inside the 80
// characters opencode shows — the longest, `monthly usage limit reached. It will reset in 10 days 19
// hours.`, is 66 — so neither half is ever truncated away.
const OPENCODE_LIMIT_PATTERN = /usage limit reached[^]{0,120}?it will reset (in) ([^.;]+)/i;

// opencode's transcript notice: a title ending `usage limit reached` (`OpenCode Go 5 hour usage
// limit reached`, `<model> usage limit reached`, or `Usage limit reached`), then a body opening
// `Resets ${formatReset(reset)}.`, where the reset reads `7:48 PM today`, `Dec 1, 7:48 PM`, or a bare
// `Dec 1` for midnight. The clause runs to the full stop that ends it.
const OPENCODE_NOTICE_PATTERN = /usage limit reached[^]{0,120}?resets ([^.;]+)/i;

// One `N<unit>` token of a stated duration, e.g. `4 days` or `23h`.
const DURATION_TOKEN = /(\d+)\s*(m|h|d|w)/gi;

// The reset clause as `ResumeReset`, or undefined when it is a form the app will not trust. The
// clause's first character picks the arm: a letter means a dated reset, a digit a clock time.
// Commas are dropped first, because the banner separates an ordinal from its year with one
// (`Jul 8th, 2026 10:59 AM`) and the parsers below read bare tokens. Exported for
// `claude-continuation.ts`, which reads Claude's own notice with the same forms.
export function parseResetClause(keyword: string, clause: string): ResumeReset | undefined {
  const tokens = clause.replaceAll(',', ' ').trim().split(/\s+/).filter((token) => token !== '');
  if (keyword.toLowerCase() === 'in') return relativeReset(clause);
  if (/^[a-z]/i.test(tokens[0] ?? '')) {
    const date = parseMonthDay(tokens);
    if (!date) return undefined;
    const rest = tokens.slice(date.consumed);
    if (/^\d{4}$/.test(rest[0] ?? '')) rest.shift();
    if (rest[0]?.toLowerCase() === 'at') rest.shift();
    const time = parseTimeOfDay(rest.join(' '));
    return time ? { kind: 'on', month: date.month, day: date.day, time } : undefined;
  }
  const time = parseTimeOfDay(tokens.join(' '));
  return time ? { kind: 'at', time } : undefined;
}

// A stated duration, its tokens summed through the scheduler's own interval parser. Longer than the
// ceiling, or carrying a token it cannot read, and the app does not schedule anything.
function relativeReset(clause: string): ResumeReset | undefined {
  let ms = 0;
  let tokens = 0;
  for (const match of clause.matchAll(DURATION_TOKEN)) {
    const interval = parseInterval(`${match[1]}${match[2]}`);
    if (interval === undefined) return undefined;
    ms += interval;
    tokens++;
  }
  return tokens > 0 && ms <= MAX_RELATIVE_MS ? { kind: 'in', ms } : undefined;
}

// opencode's notice clause as `ResumeReset`: a clock time today, a date and clock time, or a bare
// date for midnight. Commas, the trailing `today`, and any border glyph a wrapped row carries in
// are dropped before the scheduler's own parsers read the rest.
function parseNoticeReset(clause: string): ResumeReset | undefined {
  const tokens = clause.replaceAll(',', ' ').split(/\s+/)
    .filter((token) => /[a-z0-9]/i.test(token) && token.toLowerCase() !== 'today');
  const date = parseMonthDay(tokens);
  if (!date) {
    const time = parseTimeOfDay(tokens.join(' '));
    return time ? { kind: 'at', time } : undefined;
  }
  const rest = tokens.slice(date.consumed).join(' ');
  const time = rest === '' ? { hour: 0, minute: 0 } : parseTimeOfDay(rest);
  return time ? { kind: 'on', month: date.month, day: date.day, time } : undefined;
}

export function detectResumeLimit(text: string, harnessName: string): ResumeReset | undefined {
  return observeResumeLimit(text, harnessName)?.reset;
}

export function observeResumeLimit(text: string, harnessName: string): { reset?: ResumeReset } | undefined {
  const entry = RESUME_TABLE[harnessName];
  if (!entry) return undefined;
  const lines = text.split('\n').filter((row) => row.trim() !== '');
  let recognized = false;
  for (const detector of entry.detectors) {
    const tail = lines.slice(-detector.windowRows);
    const match = detector.pattern.exec(tail.join(' ').replaceAll(/\s+/g, ' '));
    const reset = match ? detector.read(match) : undefined;
    if (reset) return { reset };
    if (match || detector.withoutReset.test(tail.map((row) => row.trim()).join('\n'))) recognized = true;
  }
  return recognized ? {} : undefined;
}

// When the resume is due for a stated `reset`: the reset itself plus the margin, or — when the
// reset is already behind us — the margin from now. codex prints its reset time without seconds, so
// a limit hit at 7:36:15 against a reset at 7:36:40 states a time that has already gone; reading it
// as tomorrow's would park the tab for a day.
export function resumeInstant(reset: ResumeReset, now: Date): number {
  return Math.max(dateAt(reset, now), now.getTime()) + RESUME_MARGIN_MS;
}

// The instant the reset names, on this year for a dated one unless that date is months behind, as a
// late-December screen naming a January reset is. Deliberately not
// `nextOccurrenceOfTime`/`nextDateTime`: both roll a past value forward a whole day or a whole year,
// which is the day-late and year-late failure this rule exists to avoid for a reset just passed.
function dateAt(reset: ResumeReset, now: Date): number {
  if (reset.kind === 'in') return now.getTime() + reset.ms;
  const date = new Date(now);
  date.setMonth(reset.kind === 'on' ? reset.month : date.getMonth(), reset.kind === 'on' ? reset.day : date.getDate());
  date.setHours(reset.time.hour, reset.time.minute, 0, 0);
  if (reset.kind === 'on' && date.getTime() < now.getTime() - HALF_YEAR_MS) date.setFullYear(date.getFullYear() + 1);
  return date.getTime();
}

// One limit-screen form: the pattern that finds it, how many trailing rows it is read from, and
// the reader that turns its match into a reset.
type ResumeDetector = {
  pattern: RegExp;
  withoutReset: RegExp;
  windowRows: number;
  read: (match: RegExpExecArray) => ResumeReset | undefined;
};

type ResumeEntry = { detectors: ResumeDetector[] };

const readTryAgainClause = (match: RegExpExecArray) => parseResetClause(match[1], match[2]);

// Per-harness limit-screen detectors, one entry per bundled harness whose limit states a reset the
// app can act on. opencode carries two: the footer banner older releases paint, and the transcript
// notice current releases paint. Membership here is also the source of truth for which harnesses
// accept `--auto-resume` (see supportsHarnessAutoResume) and which ones the launch dialog offers it
// for. claude is absent because it resumes itself (`autoContinueAtUsageLimit`); its observation,
// native wait versus a stop the delegated run may cover, lives in `claude-continuation.ts`.
const RESUME_TABLE: Record<string, ResumeEntry> = {
  codex: {
    detectors: [{
      pattern: LIMIT_PATTERN,
      withoutReset: /^(?:■ )?you(?:['’]ve| have) hit your usage limit\b/im,
      windowRows: LIMIT_WINDOW_ROWS,
      read: readTryAgainClause,
    }],
  },
  opencode: {
    detectors: [
      {
        pattern: OPENCODE_LIMIT_PATTERN,
        withoutReset: /^(?:usage|(?:\d+ hour|hourly|daily|weekly|monthly) usage) limit reached(?:\.|$)/im,
        windowRows: LIMIT_WINDOW_ROWS,
        read: readTryAgainClause,
      },
      {
        pattern: OPENCODE_NOTICE_PATTERN,
        withoutReset: /^┃ [^\n]*usage limit reached\n┃ +switch to a free model/im,
        windowRows: NOTICE_WINDOW_ROWS,
        read: (match) => parseNoticeReset(match[1]),
      },
    ],
  },
};

// Whether `harnessName` has an installed limit-screen detector and therefore supports auto-resume.
// Command parsing derives its accepted set from this predicate, so validation cannot drift from the
// detectors that actually exist.
export function supportsHarnessAutoResume(harnessName: string): boolean {
  return RESUME_TABLE[harnessName] !== undefined;
}

// Every harness that supports auto-resume, in catalog order — delivered to the launch dialog so it
// offers the checkbox for exactly the harnesses the command parser accepts `--auto-resume` for.
export function autoResumeHarnessNames(): string[] {
  return HARNESS_NAMES.filter((name) => supportsHarnessAutoResume(name));
}

// The auto-resume harnesses as prose ("codex"), for the refusal that names them.
export function describeAutoResumeHarnesses(): string {
  return new Intl.ListFormat('en', { style: 'long', type: 'conjunction' }).format(autoResumeHarnessNames());
}

// The prompt typed into a harness whose limit has reset. The harness has no way to know it was
// interrupted, so it is told plainly: the limit is over, pick the task back up.
export const RESUME_PROMPT = 'resume the task you were working on.';

// The id the resume carries in the tab's schedule, so it reads as its own timer and
// `schedule cancel auto-resume` reaches it.
export const RESUME_ENTRY_ID = 'auto-resume';

// The one-shot entry a scheduled resume is delivered as, for the local wiring and a remote session's
// replayed report alike. Its `spec` reads as a hand-written `at` timer.
export function resumeEntry(resumeAt: number): ScheduleEntry {
  const date = new Date(resumeAt);
  const clock: TimeOfDay = { hour: date.getHours(), minute: date.getMinutes() };
  return {
    id: RESUME_ENTRY_ID,
    command: RESUME_PROMPT,
    spec: `at ${fmtTime(clock)}`,
    nextRun: resumeAt,
    recurring: false,
  };
}

export type ResumeObserverOptions = {
  harnessName: string;
  // Append the one-shot resume to the tab's schedule, returning its id.
  schedule: (resumeAt: number) => string;
  // Drop a pending resume, for a blockage that cleared before it was due.
  cancel: () => void;
  // Report a scheduled resume: the reset the harness stated, the instant it resolves to, and the
  // screen that carried it.
  onScheduled: (reset: ResumeReset, resumeAt: number, capture: ScreenCapture) => void;
  // Report that the pending resume has left the tab schedule, delivered or withdrawn.
  onSettled: () => void;
};

// Watches a harness's screen captures and schedules one resume for the limit it recognizes. The
// parked window — a blockage acted on, up to the screen changing — is what busy/ready tracking is
// told about, so a tab the app is about to recover on its own neither blinks nor badges.
export class HarnessAutoResumer {
  private lastText: string | undefined;
  private actedAt: number | undefined;
  private pendingId: string | undefined;

  constructor(private opts: ResumeObserverOptions) {}

  // Whether this tab is parked on a resume the app has already scheduled.
  get isParked(): boolean { return this.actedAt !== undefined; }

  onCapture(capture: ScreenCapture): void {
    if (!supportsHarnessAutoResume(this.opts.harnessName)) return;
    if (capture.text === this.lastText) return;
    this.lastText = capture.text;
    const reset = detectResumeLimit(capture.text, this.opts.harnessName);
    if (!reset) {
      this.actedAt = undefined;
      if (this.pendingId !== undefined) {
        this.pendingId = undefined;
        this.opts.cancel();
      }
      return;
    }
    if (this.pendingId !== undefined) return;
    const resumeAt = resumeInstant(reset, new Date());
    if (this.actedAt === resumeAt) return;
    this.actedAt = resumeAt;
    this.pendingId = this.opts.schedule(resumeAt);
    this.opts.onScheduled(reset, resumeAt, capture);
  }

  // The pending entry is gone from the tab schedule — delivered, cancelled, or cleared — so whatever
  // the caller was showing for it is over.
  onSettled(): void {
    if (this.pendingId === undefined) return;
    this.pendingId = undefined;
    this.opts.onSettled();
  }
}
