import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  detectResumeLimit,
  observeResumeLimit,
  resumeInstant,
  supportsHarnessAutoResume,
  autoResumeHarnessNames,
  describeAutoResumeHarnesses,
  HarnessAutoResumer,
  RESUME_MARGIN_MS,
  RESUME_PROMPT,
  RESUME_ENTRY_ID,
} from './auto-resume.js';
import type { ScreenCapture } from './screen.js';
import { observeClaudeLimit } from './claude-continuation.js';
import { opencodeBanner, opencodeFooter, UNSCHEDULED_LIMITS } from './usage-limit-test-fixture.js';

const BANNER = `■ You’ve hit your usage limit. Upgrade to Pro (https://chatgpt.com/explore/pro), visit https://chatgpt.com/codex/settings/usage to purchase more credits or try again at 1:20 PM.`;
const ACCOUNT_BANNER = 'You’ve hit your usage limit. Upgrade to Pro (https://chatgpt.com/explore/pro), visit https://chatgpt.com/settings/usage to purchase more credits or try again at 12:33 PM.';

describe('observeResumeLimit', () => {
  it.each(UNSCHEDULED_LIMITS)('recognizes a live %s limit with no trusted reset', (harness, text) => {
    expect(observeResumeLimit(text, harness)).toEqual({});
    expect(detectResumeLimit(text, harness)).toBeUndefined();
    const history = [text, ...Array.from({ length: 16 }, () => 'New transcript row')].join('\n');
    expect(observeResumeLimit(history, harness)).toBeUndefined();
    expect(observeResumeLimit(text, harness === 'codex' ? 'opencode' : 'codex')).toBeUndefined();
  });

  it('recognizes the live OpenCode notice with an unreadable or absent reset', () => {
    expect(observeResumeLimit(opencodeNoticeScreen({ reset: 'soon' }), 'opencode')).toEqual({});
    const noReset = opencodeNoticeScreen().replace('Resets 7:48 PM today. ', '');
    expect(observeResumeLimit(noReset, 'opencode')).toEqual({});
    const prompt = ['  ┃', '  ┃  resume the task you were working on.', '  ┃'];
    expect(observeResumeLimit(opencodeNoticeScreen({ reset: 'soon', below: prompt }), 'opencode')).toBeUndefined();
  });

  it('ignores ordinary mentions of a limit in current output', () => {
    expect(observeResumeLimit('The message said you’ve hit your usage limit.', 'codex')).toBeUndefined();
    expect(observeResumeLimit('I handled a daily usage limit reached message.', 'opencode')).toBeUndefined();
  });
});

// The banner as codex actually paints it: it wraps mid-sentence across two rows.
const WRAPPED = ['■ You’ve hit your usage limit. Upgrade to Pro (https://chatgpt.com/explore/pro), visit https://chatgpt.com/codex/settings/usage to', 'purchase more credits or try again at 1:20 PM.'].join('\n');

// The reported banner, wrapped across three rows at the eighty columns a harness PTY gets by
// default, with codex's composer painted beneath it. The banner's first row is seven rows from the
// bottom of the screen, which is what the trailing-row window has to reach.
const REPORTED = [
  '■ You’ve hit your usage limit. Upgrade to Pro (https://chatgpt.com/explore/pro),',
  'visit https://chatgpt.com/settings/usage to purchase more credits or try again',
  'at 12:33 PM.',
].join('\n');

// codex's composer: the input box's border, input and border rows, then the send hint row that
// `isLiveComposerLine` in `codex-permission-gate.ts` identifies as the live composer.
const COMPOSER = [
  '╭──────────────────────────────────────────────────────────────────────────────╮',
  '│ >                                                                              │',
  '╰──────────────────────────────────────────────────────────────────────────────╯',
  '  ⏎ send   ⇧⏎ newline',
].join('\n');

const screen = (text: string): ScreenCapture => ({ text, capturedAt: 1_700_000_000_000 });

describe('detectResumeLimit', () => {
  it('reads a clock-time reset', () => {
    expect(detectResumeLimit(BANNER, 'codex')).toEqual({ kind: 'at', time: { hour: 13, minute: 20 } });
  });

  it('reads the reset after Codex upgrade and purchase links', () => {
    expect(detectResumeLimit(ACCOUNT_BANNER, 'codex')).toEqual({ kind: 'at', time: { hour: 12, minute: 33 } });
  });

  it('reads the same banner wrapped across two rows', () => {
    expect(detectResumeLimit(WRAPPED, 'codex')).toEqual({ kind: 'at', time: { hour: 13, minute: 20 } });
  });

  it('reads the reported banner wrapped across three rows above codex’s composer', () => {
    expect(detectResumeLimit([REPORTED, COMPOSER].join('\n'), 'codex'))
      .toEqual({ kind: 'at', time: { hour: 12, minute: 33 } });
  });

  it('reads the reported banner with one row of output printed since', () => {
    expect(detectResumeLimit([REPORTED, 'Anything else?', COMPOSER].join('\n'), 'codex'))
      .toEqual({ kind: 'at', time: { hour: 12, minute: 33 } });
  });

  it('matches a straight apostrophe as well as a typographic one', () => {
    const straight = BANNER.replace('You’ve', "You've");
    expect(detectResumeLimit(straight, 'codex')).toEqual({ kind: 'at', time: { hour: 13, minute: 20 } });
  });

  it('reads a 24-hour clock and an hour-only time', () => {
    expect(detectResumeLimit(limit('at 13:20'), 'codex')).toEqual({ kind: 'at', time: { hour: 13, minute: 20 } });
    expect(detectResumeLimit(limit('at 2pm'), 'codex')).toEqual({ kind: 'at', time: { hour: 14, minute: 0 } });
  });

  it('reads a dated reset, ignoring the year', () => {
    expect(detectResumeLimit(limit('at Jul 8th, 2026 10:59 AM'), 'codex')).toEqual({
      kind: 'on', month: 6, day: 8, time: { hour: 10, minute: 59 },
    });
    expect(detectResumeLimit(limit('at Jul 8 at 10:59am'), 'codex')).toEqual({
      kind: 'on', month: 6, day: 8, time: { hour: 10, minute: 59 },
    });
  });

  it('reads a relative reset, summing its tokens', () => {
    expect(detectResumeLimit(limit('in 4 hours 23 minutes'), 'codex')).toEqual({
      kind: 'in', ms: 4 * 3_600_000 + 23 * 60_000,
    });
    expect(detectResumeLimit(limit('in 90m'), 'codex')).toEqual({ kind: 'in', ms: 90 * 60_000 });
  });

  it('refuses a duration past the 24-hour ceiling', () => {
    expect(detectResumeLimit(limit('in 4 days 23 hours'), 'codex')).toBeUndefined();
    expect(detectResumeLimit(limit('in 49 hours'), 'codex')).toBeUndefined();
  });

  it('refuses a date with no time, and a clause it cannot read', () => {
    expect(detectResumeLimit(limit('at Jul 8th'), 'codex')).toBeUndefined();
    expect(detectResumeLimit(limit('at tomorrow'), 'codex')).toBeUndefined();
  });

  it('refuses the limit wording with no reset clause', () => {
    expect(detectResumeLimit('You’ve hit your usage limit. Try again later.', 'codex')).toBeUndefined();
  });

  it('refuses a limit message the harness has scrolled past', () => {
    const scrolled = [WRAPPED, ...Array.from({ length: 7 }, () => '> working on the next step')].join('\n');
    expect(detectResumeLimit(scrolled, 'codex')).toBeUndefined();
  });

  it('refuses a harness with no detector, and never reads one harness banner as another', () => {
    expect(detectResumeLimit(BANNER, 'claude')).toBeUndefined();
    expect(detectResumeLimit(BANNER, 'opencode')).toBeUndefined();
    expect(detectResumeLimit(opencodeFooter('', '1 hour 59 minutes'), 'codex')).toBeUndefined();
    expect(supportsHarnessAutoResume('claude')).toBe(false);
    expect(supportsHarnessAutoResume('opencode')).toBe(true);
    expect(supportsHarnessAutoResume('codex')).toBe(true);
    expect(autoResumeHarnessNames()).toEqual(['opencode', 'codex']);
    expect(describeAutoResumeHarnesses()).toBe('opencode and codex');
  });
});

describe('detectResumeLimit in opencode', () => {
  it('reads the duration from the banner with no window named and with the 5-hour window', () => {
    expect(detectResumeLimit(opencodeFooter('', '1 hour 59 minutes'), 'opencode')).toEqual({
      kind: 'in', ms: 3_600_000 + 59 * 60_000,
    });
    expect(detectResumeLimit(opencodeFooter('5 hour', '5 hours 23 minutes'), 'opencode')).toEqual({
      kind: 'in', ms: 5 * 3_600_000 + 23 * 60_000,
    });
    expect(detectResumeLimit(opencodeFooter('', '15 minutes'), 'opencode')).toEqual({ kind: 'in', ms: 900_000 });
    expect(detectResumeLimit(opencodeFooter('5 hour', '1 hour'), 'opencode')).toEqual({ kind: 'in', ms: 3_600_000 });
  });

  it('refuses a window whose duration is past the 24-hour ceiling', () => {
    expect(detectResumeLimit(opencodeFooter('weekly', '2 days 3 hours'), 'opencode')).toBeUndefined();
    expect(detectResumeLimit(opencodeFooter('monthly', '10 days 19 hours'), 'opencode')).toBeUndefined();
  });

  it('refuses a reset that states no duration it can read', () => {
    expect(detectResumeLimit(opencodeFooter('', 'less than a minute'), 'opencode')).toBeUndefined();
    expect(detectResumeLimit('Usage limit reached. Try again later.', 'opencode')).toBeUndefined();
  });

  it('reads both halves through the 80 characters opencode shows', () => {
    const message = opencodeBanner('monthly', '10 days 19 hours');
    expect(message.length).toBeGreaterThan(80);
    expect(message.slice(0, 80)).toContain('usage limit reached. It will reset in 10 days');
    // Refused only by the duration ceiling, never by truncation: the 5-hour form is the same length.
    expect(detectResumeLimit(opencodeFooter('5 hour', '10 days 19 hours'), 'opencode')).toBeUndefined();
    expect(detectResumeLimit(opencodeFooter('5 hour', '1 hour 59 minutes'), 'opencode')).toEqual({
      kind: 'in', ms: 3_600_000 + 59 * 60_000,
    });
  });

  it('reads the banner wrapped across two rows', () => {
    const footer = opencodeFooter('', '1 hour 59 minutes');
    const head = 'Usage limit reached. It will reset in';
    expect(detectResumeLimit(`${head}\n${footer.slice(footer.indexOf(head) + head.length)}`, 'opencode'))
      .toEqual({ kind: 'in', ms: 3_600_000 + 59 * 60_000 });
  });

  // opencode paints its banner in the editor footer, so the banner's first row sits above the input
  // row, the hint row and the model row. Its own table row widens the window to reach them.
  it('reads the banner with five rows of editor chrome below it', () => {
    const chrome = ['▌ > ', '▌ ', '· anthropic/claude-opus-5 · high', '▌ esc to interrupt', ''];
    const screen = [opencodeFooter('', '1 hour 59 minutes'), ...chrome].join('\n');
    expect(detectResumeLimit(screen, 'opencode')).toEqual({ kind: 'in', ms: 3_600_000 + 59 * 60_000 });
  });

  it('stops reading the banner once its window has passed', () => {
    const stale = [opencodeFooter('', '1 hour 59 minutes'), ...Array.from({ length: 8 }, () => '▌ > ')];
    expect(detectResumeLimit(stale.join('\n'), 'opencode')).toBeUndefined();
  });
});

describe('detectResumeLimit in the opencode usage-limit notice', () => {
  it('reads a clock time today from the notice as opencode paints it, link, footer and composer included', () => {
    expect(detectResumeLimit(opencodeNoticeScreen(), 'opencode')).toEqual({ kind: 'at', time: { hour: 19, minute: 48 } });
  });

  it('reads a reset on another day and a bare date at midnight', () => {
    expect(detectResumeLimit(opencodeNoticeScreen({ reset: 'Dec 1, 7:48 PM' }), 'opencode')).toEqual({
      kind: 'on', month: 11, day: 1, time: { hour: 19, minute: 48 },
    });
    expect(detectResumeLimit(opencodeNoticeScreen({ reset: 'Dec 1' }), 'opencode')).toEqual({
      kind: 'on', month: 11, day: 1, time: { hour: 0, minute: 0 },
    });
  });

  it('reads every notice title opencode prints', () => {
    for (const title of ['OpenCode Go weekly usage limit reached', 'Gemini 4 Argon usage limit reached', 'Usage limit reached']) {
      expect(detectResumeLimit(opencodeNoticeScreen({ title }), 'opencode')).toEqual({
        kind: 'at', time: { hour: 19, minute: 48 },
      });
    }
  });

  it('stops reading the notice once the resume prompt is painted beneath it', () => {
    const prompt = ['  ┃', '  ┃  resume the task you were working on.', '  ┃'];
    expect(detectResumeLimit(opencodeNoticeScreen({ below: prompt }), 'opencode')).toBeUndefined();
  });

  it('schedules nothing for a reset it cannot read, or a notice that names no reset', () => {
    expect(detectResumeLimit(opencodeNoticeScreen({ reset: 'soon' }), 'opencode')).toBeUndefined();
    const noReset = opencodeNoticeScreen().replace('Resets 7:48 PM today. ', '');
    expect(detectResumeLimit(noReset, 'opencode')).toBeUndefined();
  });

  it('never reads the notice as a codex banner, or a codex banner as the notice', () => {
    expect(detectResumeLimit(opencodeNoticeScreen(), 'codex')).toBeUndefined();
    expect(detectResumeLimit(BANNER, 'opencode')).toBeUndefined();
  });
});

describe('resumeInstant', () => {
  const now = new Date('2026-10-03T12:00:00');

  it('adds the margin to a clock time later today', () => {
    expect(resumeInstant({ kind: 'at', time: { hour: 13, minute: 20 } }, now))
      .toBe(new Date('2026-10-03T13:21:00').getTime());
  });

  it('resumes a minute out when the stated clock time has already gone', () => {
    const instant = resumeInstant({ kind: 'at', time: { hour: 7, minute: 36 } }, new Date('2026-10-03T07:36:15'));
    expect(instant).toBe(new Date('2026-10-03T07:36:15').getTime() + RESUME_MARGIN_MS);
  });

  it('resumes a minute out rather than parking until tomorrow', () => {
    const instant = resumeInstant({ kind: 'at', time: { hour: 0, minute: 5 } }, new Date('2026-10-03T23:59:00'));
    expect(instant).toBe(new Date('2026-10-03T23:59:00').getTime() + RESUME_MARGIN_MS);
  });

  it('takes a dated reset on its own date', () => {
    expect(resumeInstant({ kind: 'on', month: 9, day: 8, time: { hour: 10, minute: 59 } }, now))
      .toBe(new Date('2026-10-08T11:00:00').getTime());
  });

  it('resumes at once for a dated reset already past, rather than next year', () => {
    expect(resumeInstant({ kind: 'on', month: 6, day: 8, time: { hour: 10, minute: 59 } }, now))
      .toBe(now.getTime() + RESUME_MARGIN_MS);
  });

  it('adds the margin to a duration from now', () => {
    expect(resumeInstant({ kind: 'in', ms: 3_600_000 }, now)).toBe(now.getTime() + 3_600_000 + RESUME_MARGIN_MS);
  });

  it('takes a January reset read in late December as next year', () => {
    const instant = resumeInstant({ kind: 'on', month: 0, day: 2, time: { hour: 9, minute: 0 } }, new Date('2026-12-31T20:00:00'));
    expect(instant).toBe(new Date('2027-01-02T09:01:00').getTime());
  });
});

const CLAUDE_LIMIT = 'Claude usage limit reached. Your limit will reset at 1:20 PM.';

describe('observeClaudeLimit', () => {
  it('reports a native wait with its parsed reset', () => {
    expect(observeClaudeLimit(`${CLAUDE_LIMIT}\nWaiting for the limit to reset…`)).toEqual({
      kind: 'limit', native: true, reset: { kind: 'at', time: { hour: 13, minute: 20 } },
    });
  });

  it('reports a stop candidate once the prompt is back', () => {
    expect(observeClaudeLimit(`${CLAUDE_LIMIT}\n❯ `)).toEqual({
      kind: 'limit', native: false, reset: { kind: 'at', time: { hour: 13, minute: 20 } },
    });
  });

  it('reads a duration reset', () => {
    expect(observeClaudeLimit('Claude usage limit reached. Your limit will reset in 2 hours 30 minutes.\n❯ ')).toEqual({
      kind: 'limit', native: false, reset: { kind: 'in', ms: 2 * 3_600_000 + 30 * 60_000 },
    });
  });

  it('keeps a limit whose reset it cannot trust', () => {
    expect(observeClaudeLimit('Claude usage limit reached. Try again later.\n❯ ')).toEqual({ kind: 'limit', native: false });
  });

  it('ignores a notice the harness has scrolled past', () => {
    const scrolled = [CLAUDE_LIMIT, ...Array.from({ length: 12 }, () => 'working on the next step')].join('\n');
    expect(observeClaudeLimit(scrolled)).toEqual({ kind: 'none' });
  });

  it('reports no limit for ordinary output', () => {
    expect(observeClaudeLimit('All done. Anything else?\n❯ ')).toEqual({ kind: 'none' });
  });

  it('reads the hit-your-limit notice form', () => {
    expect(observeClaudeLimit("You've hit your limit · resets 3pm.\n❯ ")).toEqual({
      kind: 'limit', native: false, reset: { kind: 'at', time: { hour: 15, minute: 0 } },
    });
  });

  it('reads a hit-your-limit notice with no trailing full stop', () => {
    expect(observeClaudeLimit("You've hit your limit · resets 3pm\n❯ ")).toEqual({
      kind: 'limit', native: false, reset: { kind: 'at', time: { hour: 15, minute: 0 } },
    });
  });

  it('drops a time-zone suffix from the reset clause', () => {
    expect(observeClaudeLimit("You've hit your limit · resets 3pm (America/New_York)\n❯ ")).toEqual({
      kind: 'limit', native: false, reset: { kind: 'at', time: { hour: 15, minute: 0 } },
    });
  });

  it('ends the reset clause at its own row above a status row', () => {
    expect(observeClaudeLimit('5-hour limit reached ∙ resets 2am\nesc to interrupt\n❯ ')).toEqual({
      kind: 'limit', native: false, reset: { kind: 'at', time: { hour: 2, minute: 0 } },
    });
  });

  it('ignores a diff row that resets a rate limiter', () => {
    expect(observeClaudeLimit('  42 +    rateLimiter.reset();\n❯ ')).toEqual({ kind: 'none' });
  });

  it('ignores prose that says a limit resets', () => {
    expect(observeClaudeLimit('The token bucket limit resets in 5 minutes.\n❯ ')).toEqual({ kind: 'none' });
  });

  it('ignores the approaching-limit warning', () => {
    expect(observeClaudeLimit('Approaching usage limit · resets at 9pm\n❯ ')).toEqual({ kind: 'none' });
  });
});

// opencode's usage-limit notice as the user's screen shows it: the notice box with its Extra Usage
// link wrapped across two rows, the agent footer row, then the composer's three input rows, model
// row, rule and status row. `below` is painted between the agent footer and the composer.
function opencodeNoticeScreen(options: { title?: string; reset?: string; below?: string[] } = {}): string {
  const { title = 'OpenCode Go 5 hour usage limit reached', reset = '7:48 PM today', below = [] } = options;
  return [
    '    ┃',
    `    ┃ ${title}`,
    `    ┃ Resets ${reset}. Switch to a free model with ctrl+x`,
    '    ┃ m to continue.',
    '    ┃',
    '    ┃ Or turn on Extra Usage on your Go page to keep going now:',
    '    ┃ https://opencode.ai/console/',
    '    ┃ wrk_01KWDQA4K98JPTFEBGE3V5YN7V/go',
    '    ┃',
    '',
    '     Build · Gemini 4 Argon · 11m 52s',
    '',
    ...below,
    '  ┃',
    '  ┃',
    '  ┃',
    '  ┃  Build · Gemini 4 Argon OpenCode Go · high',
    '  ╹▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀',
    '  …/janis…/.janissary/workspace/opencode-2:master  349.8K (33%)',
  ].join('\n');
}

// A limit banner whose reset is `clause` — the part after `try again`.
function limit(clause: string): string {
  return `■ You’ve hit your usage limit. Upgrade to Pro, or try again ${clause}.`;
}

function makeResumer(overrides: Partial<{ harnessName: string; scheduledAt: number[]; delivered: number; cancelled: number }> = {}) {
  const scheduledAt: number[] = overrides.scheduledAt ?? [];
  const state = { delivered: 0, cancelled: 0 };
  const resumer = new HarnessAutoResumer({
    harnessName: overrides.harnessName ?? 'codex',
    schedule: (resumeAt) => { scheduledAt.push(resumeAt); return RESUME_ENTRY_ID; },
    cancel: () => { state.cancelled++; },
    onScheduled: () => {},
    onSettled: () => { state.delivered++; },
  });
  return { resumer, scheduledAt, state };
}

// The observer turns a stated reset into an instant against `Date.now()`, so every case here runs
// on a frozen clock: a suite that read the wall clock passed at noon and failed at 19:00, when two
// clock-time resets in one test both clamped to `now + margin` and stopped looking like two blockages.
describe('HarnessAutoResumer', () => {
  const pinned = new Date('2026-10-03T12:00:00');

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(pinned);
  });

  afterEach(() => { vi.useRealTimers(); });

  it('schedules one resume for a recognized blockage and reports it', () => {
    const { resumer, scheduledAt } = makeResumer();
    resumer.onCapture(screen(BANNER));
    expect(scheduledAt).toHaveLength(1);
    expect(resumer.isParked).toBe(true);
  });

  it('schedules a resume for the reported banner above codex’s composer', () => {
    const { resumer, scheduledAt } = makeResumer();
    resumer.onCapture(screen([REPORTED, COMPOSER].join('\n')));
    expect(scheduledAt).toEqual([pinned.getTime() + 33 * 60_000 + RESUME_MARGIN_MS]);
    expect(resumer.isParked).toBe(true);
  });

  it('schedules nothing for a screen redrawn unchanged', () => {
    const { resumer, scheduledAt } = makeResumer();
    resumer.onCapture(screen(BANNER));
    resumer.onCapture(screen(BANNER));
    expect(scheduledAt).toHaveLength(1);
  });

  it('does nothing at all for a harness with no detector', () => {
    const { resumer, scheduledAt } = makeResumer();
    resumer.onCapture(screen(BANNER));
    expect(scheduledAt).toHaveLength(1);
    const claude = new HarnessAutoResumer({
      harnessName: 'claude',
      schedule: () => RESUME_ENTRY_ID,
      cancel: () => {},
      onScheduled: () => {},
      onSettled: () => {},
    });
    claude.onCapture(screen(BANNER));
    expect(claude.isParked).toBe(false);
  });

  it('schedules for an opencode banner, against the clock it was read on', () => {
    const { resumer, scheduledAt } = makeResumer({ harnessName: 'opencode' });
    resumer.onCapture(screen(opencodeFooter('', '1 hour 59 minutes')));
    expect(scheduledAt).toEqual([pinned.getTime() + 3_600_000 + 59 * 60_000 + RESUME_MARGIN_MS]);
    expect(resumer.isParked).toBe(true);
  });

  it('schedules for an opencode usage-limit notice at its stated clock time', () => {
    const { resumer, scheduledAt } = makeResumer({ harnessName: 'opencode' });
    resumer.onCapture(screen(opencodeNoticeScreen()));
    expect(scheduledAt).toEqual([new Date('2026-10-03T19:49:00').getTime()]);
    expect(resumer.isParked).toBe(true);
  });

  // Relative resets, so the two instants differ by the duration rather than by what time of day
  // the suite happens to run at.
  it('keeps its scheduled reset while a changed limit screen remains blocked, then detects a new reset after delivery', () => {
    const { resumer, scheduledAt } = makeResumer();
    resumer.onCapture(screen(limit('in 4 hours')));
    resumer.onCapture(screen(limit('in 5 hours')));
    expect(scheduledAt).toEqual([pinned.getTime() + 4 * 3_600_000 + RESUME_MARGIN_MS]);

    resumer.onSettled();
    resumer.onCapture(screen(limit('in 6 hours')));
    expect(scheduledAt).toEqual([
      pinned.getTime() + 4 * 3_600_000 + RESUME_MARGIN_MS,
      pinned.getTime() + 6 * 3_600_000 + RESUME_MARGIN_MS,
    ]);
  });

  it('cancels a pending resume and re-arms when the blockage clears', () => {
    const { resumer, scheduledAt, state } = makeResumer();
    resumer.onCapture(screen(limit('in 4 hours')));
    resumer.onCapture(screen('Anything else?'));
    expect(state.cancelled).toBe(1);
    expect(resumer.isParked).toBe(false);
    // The clock moves on before the blockage returns, as it would between two screen captures.
    vi.advanceTimersByTime(60_000);
    resumer.onCapture(screen(limit('in 4 hours')));
    expect(scheduledAt).toHaveLength(2);
  });

  it('does not cancel when no resume was ever scheduled', () => {
    const { resumer, state } = makeResumer();
    resumer.onCapture(screen('Anything else?'));
    expect(state.cancelled).toBe(0);
  });

  it('reports delivery once, and stops being parked only when the screen changes', () => {
    const { resumer, state } = makeResumer();
    resumer.onCapture(screen(BANNER));
    resumer.onSettled();
    resumer.onSettled();
    expect(state.delivered).toBe(1);
    expect(resumer.isParked).toBe(true);
    resumer.onCapture(screen('Anything else?'));
    expect(resumer.isParked).toBe(false);
  });

  it('reports delivery for a tab that scheduled nothing', () => {
    const { resumer, state } = makeResumer();
    resumer.onSettled();
    expect(state.delivered).toBe(0);
  });

  it('schedules the prompt and the id the plan fixes', () => {
    expect(RESUME_PROMPT).toBe('resume the task you were working on.');
    expect(RESUME_ENTRY_ID).toBe('auto-resume');
  });
});
