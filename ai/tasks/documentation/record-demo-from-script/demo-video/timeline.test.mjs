import { describe, expect, it } from 'vitest';
import { createTimeline } from './timeline.mjs';

const EPOCH = 1_700_000_000_000;

function makeClock(startEpoch = EPOCH) {
  let reading = startEpoch;
  let nowCalls = 0;
  return {
    now() {
      nowCalls += 1;
      return reading;
    },
    wait: async (ms) => {
      reading += ms;
    },
    advance(ms) {
      reading += ms;
    },
    get reading() {
      return reading;
    },
    get nowCalls() {
      return nowCalls;
    },
  };
}

const clip = (precedingHold = 0) => ({ precedingHold });
const spoken = (clips, trailingHold = 0) => ({ clips, trailingHold });

describe('createTimeline construction', () => {
  it('fails on an empty passage list', () => {
    expect(() => createTimeline([], [])).toThrow(/at least one passage/);
  });

  it('fails on a passage with no clips', () => {
    expect(() => createTimeline([spoken([clip()]), spoken([])], [1000])).toThrow(/passage 2 has no clips/);
  });

  it('fails when the duration count does not match the clips', () => {
    const passages = [spoken([clip(), clip()]), spoken([clip()])];
    expect(() => createTimeline(passages, [1000, 2000])).toThrow(/needs 3 clip durations, got 2/);
    expect(() => createTimeline(passages, [1000, 2000, 3000, 4000])).toThrow(/needs 3 clip durations, got 4/);
  });

  it('fails on a non-positive or non-finite duration', () => {
    const passages = [spoken([clip()])];
    expect(() => createTimeline(passages, [0])).toThrow(/clip duration 1 must be a positive/);
    expect(() => createTimeline(passages, [-5])).toThrow(/clip duration 1 must be a positive/);
    expect(() => createTimeline(passages, [NaN])).toThrow(/clip duration 1 must be a positive/);
    expect(() => createTimeline(passages, [Infinity])).toThrow(/clip duration 1 must be a positive/);
  });

  it('fails on an invalid preceding or trailing hold at construction', () => {
    expect(() => createTimeline([spoken([clip(-1)])], [1000])).toThrow(/passage 1 clip hold must be a finite/);
    expect(() => createTimeline([spoken([clip(NaN)])], [1000])).toThrow(/passage 1 clip hold must be a finite/);
    expect(() => createTimeline([spoken([clip(Infinity)])], [1000])).toThrow(/passage 1 clip hold must be a finite/);
    expect(() => createTimeline([spoken([clip('1')])], [1000])).toThrow(/passage 1 clip hold must be a finite/);
    expect(() => createTimeline([spoken([clip()], -1)], [1000])).toThrow(/passage 1 trailing hold must be a finite/);
    expect(() => createTimeline([spoken([clip()], NaN)], [1000])).toThrow(/passage 1 trailing hold must be a finite/);
    expect(() => createTimeline([spoken([clip()], Infinity)], [1000])).toThrow(/passage 1 trailing hold must be a finite/);
    expect(() => createTimeline([spoken([clip()], '1')], [1000])).toThrow(/passage 1 trailing hold must be a finite/);
  });

  it('fails on a clock missing either half', () => {
    const passages = [spoken([clip()])];
    expect(() => createTimeline(passages, [1000], { now: () => EPOCH })).toThrow(/clock with now\(\) and wait/);
    expect(() => createTimeline(passages, [1000], { wait: async () => {} })).toThrow(/clock with now\(\) and wait/);
  });

  it('runs on the real clock when no clock is given', async () => {
    const timeline = createTimeline([spoken([clip()])], [10]);
    const before = Date.now();
    await timeline.say(1);
    expect(timeline.finish().clips).toEqual([0]);
    expect(timeline.snapshot().start).toBeGreaterThanOrEqual(before);
    expect(timeline.snapshot().start).toBeLessThanOrEqual(Date.now());
  });
});

describe('say timing', () => {
  it('returns at the previous narration end when the driver is early, so following actions run under the new passage', async () => {
    const clock = makeClock();
    const timeline = createTimeline([spoken([clip()]), spoken([clip()])], [3000, 2000], clock);

    await timeline.say(1);
    clock.advance(1000);
    await timeline.say(2);

    expect(clock.reading).toBe(1_700_000_003_000);
    expect(timeline.snapshot()).toEqual({ start: EPOCH, clips: [0, 3000] });
    clock.advance(500);
    expect(timeline.finish()).toEqual({ start: EPOCH, endOffset: 5000, clips: [0, 3000] });
  });

  it('returns at once with the clip at the actual reading when the driver overruns the previous end', async () => {
    const clock = makeClock();
    const timeline = createTimeline([spoken([clip()]), spoken([clip()])], [3000, 2000], clock);

    await timeline.say(1);
    clock.advance(4500);
    await timeline.say(2);

    expect(clock.reading).toBe(1_700_000_004_500);
    expect(timeline.snapshot()).toEqual({ start: EPOCH, clips: [0, 4500] });
    clock.advance(100);
    expect(timeline.finish()).toEqual({ start: EPOCH, endOffset: 6500, clips: [0, 4500] });
  });

  it('spaces a passage with an inner hold by exactly that hold', async () => {
    const clock = makeClock();
    const timeline = createTimeline([spoken([clip(), clip(1.5)])], [2000, 1000], clock);

    await timeline.say(1);

    expect(clock.reading).toBe(EPOCH);
    expect(timeline.snapshot()).toEqual({ start: EPOCH, clips: [0, 3500] });
    expect(timeline.finish()).toEqual({ start: EPOCH, endOffset: 4500, clips: [0, 3500] });
  });

  it('delays the return of say and the first clip by a leading passage hold', async () => {
    const clock = makeClock();
    const timeline = createTimeline(
      [spoken([clip(2)]), spoken([clip()])],
      [1000, 1000],
      clock,
    );

    await timeline.say(1);
    expect(clock.reading).toBe(1_700_000_002_000);
    expect(timeline.snapshot()).toEqual({ start: EPOCH, clips: [2000] });

    await timeline.say(2);
    expect(clock.reading).toBe(1_700_000_003_000);
    expect(timeline.finish()).toEqual({ start: EPOCH, endOffset: 4000, clips: [2000, 3000] });
  });

  it('extends the scheduled end by a trailing passage hold that the next say waits out', async () => {
    const clock = makeClock();
    const timeline = createTimeline(
      [spoken([clip()], 3), spoken([clip()])],
      [1000, 500],
      clock,
    );

    await timeline.say(1);
    clock.advance(100);
    await timeline.say(2);

    expect(clock.reading).toBe(1_700_000_004_000);
    expect(timeline.finish()).toEqual({ start: EPOCH, endOffset: 4500, clips: [0, 4000] });
  });

  it('sets time zero at the first say, excluding earlier advanced time and the non-zero epoch', async () => {
    const clock = makeClock();
    const timeline = createTimeline([spoken([clip()])], [1000], clock);

    clock.advance(7000);
    await timeline.say(1);

    expect(timeline.snapshot()).toEqual({ start: 1_700_000_007_000, clips: [0] });
    expect(timeline.finish()).toEqual({ start: 1_700_000_007_000, endOffset: 1000, clips: [0] });
  });
});

describe('hold timing', () => {
  it('sets time zero as the first call and elapses when a standalone hold comes first', async () => {
    const clock = makeClock();
    const timeline = createTimeline([spoken([clip()])], [1000], clock);

    clock.advance(2500);
    await timeline.hold(2);

    expect(clock.reading).toBe(1_700_000_004_500);
    expect(timeline.snapshot()).toEqual({ start: 1_700_000_002_500, clips: [] });

    await timeline.say(1);
    expect(timeline.finish()).toEqual({ start: 1_700_000_002_500, endOffset: 3000, clips: [2000] });
  });

  it('waits out the narration end and then holds between passages', async () => {
    const clock = makeClock();
    const timeline = createTimeline([spoken([clip()]), spoken([clip()])], [2000, 1000], clock);

    await timeline.say(1);
    clock.advance(500);
    await timeline.hold(1);

    expect(clock.reading).toBe(1_700_000_003_000);
    await timeline.say(2);
    expect(timeline.finish()).toEqual({ start: EPOCH, endOffset: 4000, clips: [0, 3000] });
  });

  it('extends the take when a final hold is the last call', async () => {
    const clock = makeClock();
    const timeline = createTimeline([spoken([clip()])], [1000], clock);

    await timeline.say(1);
    await timeline.hold(4);

    expect(clock.reading).toBe(1_700_000_005_000);
    expect(timeline.finish()).toEqual({ start: EPOCH, endOffset: 5000, clips: [0] });
  });

  it('fails on zero, negative and non-finite holds before anything is scheduled', async () => {
    const clock = makeClock();
    const timeline = createTimeline([spoken([clip()])], [1000], clock);

    clock.advance(1000);
    await expect(timeline.hold(0)).rejects.toThrow(/hold needs a positive finite/);
    await expect(timeline.hold(-2)).rejects.toThrow(/hold needs a positive finite/);
    await expect(timeline.hold(NaN)).rejects.toThrow(/hold needs a positive finite/);
    await expect(timeline.hold(Infinity)).rejects.toThrow(/hold needs a positive finite/);

    expect(clock.reading).toBe(1_700_000_001_000);
    expect(timeline.snapshot()).toEqual({ start: null, clips: [] });

    clock.advance(1000);
    await timeline.say(1);
    expect(timeline.snapshot()).toEqual({ start: 1_700_000_002_000, clips: [0] });
  });
});

describe('passage order', () => {
  it('fails a skipped first passage without setting time zero or advancing, then accepts passage 1', async () => {
    const clock = makeClock();
    const timeline = createTimeline([spoken([clip()]), spoken([clip()])], [1000, 1000], clock);

    clock.advance(1000);
    await expect(timeline.say(2)).rejects.toThrow(/expected passage 1, got 2/);
    expect(clock.reading).toBe(1_700_000_001_000);
    expect(timeline.snapshot()).toEqual({ start: null, clips: [] });

    clock.advance(1000);
    await timeline.say(1);
    expect(timeline.snapshot()).toEqual({ start: 1_700_000_002_000, clips: [0] });
  });

  it('fails a repeat and a reordering without advancing the expected passage', async () => {
    const clock = makeClock();
    const timeline = createTimeline(
      [spoken([clip()]), spoken([clip()]), spoken([clip()])],
      [1000, 1000, 1000],
      clock,
    );

    await timeline.say(1);
    await expect(timeline.say(1)).rejects.toThrow(/expected passage 2, got 1/);
    await expect(timeline.say(3)).rejects.toThrow(/expected passage 2, got 3/);
    expect(clock.reading).toBe(EPOCH);

    await timeline.say(2);
    await timeline.say(3);
    expect(timeline.finish()).toEqual({ start: EPOCH, endOffset: 3000, clips: [0, 1000, 2000] });
  });

  it('fails out-of-range and non-integer passage numbers before waiting', async () => {
    const clock = makeClock();
    const timeline = createTimeline([spoken([clip()]), spoken([clip()])], [1000, 1000], clock);

    await expect(timeline.say(0)).rejects.toThrow(/expected passage 1, got 0/);
    await expect(timeline.say(3)).rejects.toThrow(/expected passage 1, got 3/);
    await expect(timeline.say(1.5)).rejects.toThrow(/passage number must be an integer/);
    await expect(timeline.say('1')).rejects.toThrow(/passage number must be an integer/);

    expect(clock.reading).toBe(EPOCH);
    expect(timeline.snapshot()).toEqual({ start: null, clips: [] });
  });

  it('fails a passage number past the last passage with a named error and still finishes', async () => {
    const clock = makeClock();
    const timeline = createTimeline([spoken([clip()])], [1000], clock);

    await timeline.say(1);
    const callsBefore = clock.nowCalls;
    await expect(timeline.say(2)).rejects.toThrow(/passage 2 is out of range/);
    await expect(timeline.say(2)).rejects.toThrow(/passage 2 is out of range/);
    expect(clock.nowCalls).toBe(callsBefore);
    expect(clock.reading).toBe(EPOCH);
    expect(timeline.snapshot()).toEqual({ start: EPOCH, clips: [0] });

    expect(timeline.finish()).toEqual({ start: EPOCH, endOffset: 1000, clips: [0] });
  });

  it('fails the expected number past the last passage of a completed take and still finishes', async () => {
    const clock = makeClock();
    const timeline = createTimeline(
      [spoken([clip(), clip()]), spoken([clip()])],
      [1000, 500, 2000],
      clock,
    );

    await timeline.say(1);
    await timeline.say(2);
    const callsBefore = clock.nowCalls;
    await expect(timeline.say(3)).rejects.toThrow(/passage 3 is out of range/);
    await expect(timeline.say(3)).rejects.toThrow(/passage 3 is out of range/);
    expect(clock.nowCalls).toBe(callsBefore);
    expect(clock.reading).toBe(1_700_000_001_500);
    expect(timeline.snapshot()).toEqual({ start: EPOCH, clips: [0, 1000, 1500] });

    expect(timeline.finish()).toEqual({ start: EPOCH, endOffset: 3500, clips: [0, 1000, 1500] });
  });
});

describe('finish', () => {
  it('reports the scheduled end when the driver returns early', async () => {
    const clock = makeClock();
    const timeline = createTimeline([spoken([clip()])], [3000], clock);

    await timeline.say(1);
    clock.advance(1000);

    expect(timeline.finish()).toEqual({ start: EPOCH, endOffset: 3000, clips: [0] });
  });

  it('reports the reading at finish when the driver returns late', async () => {
    const clock = makeClock();
    const timeline = createTimeline([spoken([clip()])], [1000], clock);

    await timeline.say(1);
    clock.advance(2500);

    expect(timeline.finish()).toEqual({ start: EPOCH, endOffset: 2500, clips: [0] });
  });

  it('fails naming the first unspoken passage, and fails before time zero is set', async () => {
    const clock = makeClock();
    const timeline = createTimeline([spoken([clip()]), spoken([clip()])], [1000, 1000], clock);

    expect(() => timeline.finish()).toThrow(/say or hold call to set time zero/);

    const other = createTimeline([spoken([clip()]), spoken([clip()])], [1000, 1000], makeClock());
    await other.say(1);
    expect(() => other.finish()).toThrow(/passage 2 is unspoken/);
    void clock;
  });

  it('repeats the first result on a second finish and fails say and hold after finish', async () => {
    const clock = makeClock();
    const timeline = createTimeline([spoken([clip()])], [1000], clock);

    await timeline.say(1);
    const first = timeline.finish();
    clock.advance(9000);
    const second = timeline.finish();

    expect(first).toEqual({ start: EPOCH, endOffset: 1000, clips: [0] });
    expect(second).toEqual({ start: EPOCH, endOffset: 1000, clips: [0] });
    await expect(timeline.say(1)).rejects.toThrow(/cannot say after finish/);
    await expect(timeline.hold(1)).rejects.toThrow(/cannot hold after finish/);
  });
});

describe('snapshot', () => {
  it('returns null start and no clips before any say or hold, reads no clock and sets nothing', async () => {
    const clock = makeClock();
    const timeline = createTimeline([spoken([clip()])], [1000], clock);

    clock.advance(3000);
    const callsBefore = clock.nowCalls;
    expect(timeline.snapshot()).toEqual({ start: null, clips: [] });
    expect(timeline.snapshot()).toEqual({ start: null, clips: [] });
    expect(clock.nowCalls).toBe(callsBefore);

    clock.advance(1000);
    await timeline.say(1);
    expect(timeline.snapshot()).toEqual({ start: 1_700_000_004_000, clips: [0] });
  });

  it('returns only the spoken passages mid-take, with copies later says and mutations cannot change', async () => {
    const clock = makeClock();
    const timeline = createTimeline(
      [spoken([clip(), clip(1)]), spoken([clip()])],
      [1000, 1000, 500],
      clock,
    );

    await timeline.say(1);
    const midTake = timeline.snapshot();
    expect(midTake).toEqual({ start: EPOCH, clips: [0, 2000] });

    midTake.clips.push(999);
    expect(timeline.snapshot()).toEqual({ start: EPOCH, clips: [0, 2000] });

    const beforeSecond = timeline.snapshot();
    await timeline.say(2);
    expect(beforeSecond).toEqual({ start: EPOCH, clips: [0, 2000] });
    expect(timeline.snapshot()).toEqual({ start: EPOCH, clips: [0, 2000, 3000] });
  });

  it('keeps the partial values after a finish fails over an unspoken passage and does not revive', async () => {
    const clock = makeClock();
    const timeline = createTimeline(
      [spoken([clip()]), spoken([clip()]), spoken([clip()])],
      [1000, 2000, 500],
      clock,
    );

    await timeline.say(1);
    await timeline.say(2);
    expect(() => timeline.finish()).toThrow(/passage 3 is unspoken/);
    expect(timeline.snapshot()).toEqual({ start: EPOCH, clips: [0, 1000] });

    await expect(timeline.say(3)).rejects.toThrow(/cannot say after finish/);
    await expect(timeline.hold(1)).rejects.toThrow(/cannot hold after finish/);
    expect(timeline.snapshot()).toEqual({ start: EPOCH, clips: [0, 1000] });
    expect(() => timeline.finish()).toThrow(/passage 3 is unspoken/);
  });

  it('repeats the successful finish start and clips with exactly those two fields', async () => {
    const clock = makeClock();
    const timeline = createTimeline([spoken([clip()])], [1500], clock);

    await timeline.say(1);
    expect(timeline.finish()).toEqual({ start: EPOCH, endOffset: 1500, clips: [0] });
    expect(timeline.snapshot()).toEqual({ start: EPOCH, clips: [0] });
  });
});

describe('timelapse', () => {
  const started = async (durations = [1000, 1000]) => {
    const clock = makeClock();
    const timeline = createTimeline(durations.map(() => spoken([clip()])), durations, clock);
    await timeline.say(1);
    return { clock, timeline };
  };

  it('places what follows on the shortened clock and reports the real stretch', async () => {
    const { clock, timeline } = await started();
    clock.advance(5000);
    await timeline.timelapse(20, async () => clock.advance(600_000));
    await timeline.say(2);

    expect(timeline.lapses()).toEqual([{ start: EPOCH + 5000, end: EPOCH + 605_000, durationMs: 20_000 }]);
    expect(timeline.finish()).toEqual({ start: EPOCH, endOffset: 26_000, clips: [0, 25_000] });
  });

  it('keeps narration that is still playing when the time-lapse is shorter than it', async () => {
    const { clock, timeline } = await started([30_000, 1000]);
    await timeline.timelapse(20, async () => clock.advance(600_000));
    await timeline.say(2);
    expect(timeline.finish().clips).toEqual([0, 30_000]);
  });

  it.each([[19_999], [20_000]])('leaves an action of %i ms in real time', async (ms) => {
    const { clock, timeline } = await started([1000]);
    await timeline.timelapse(20, async () => clock.advance(ms));
    expect(timeline.lapses()).toEqual([]);
    expect(timeline.finish().endOffset).toBe(ms);
  });

  it('refuses to start before time zero or after finish', async () => {
    const timeline = createTimeline([spoken([clip()])], [1000], makeClock());
    await expect(timeline.timelapse(20, async () => {})).rejects.toThrow('timelapse needs a say or hold call first');
    await timeline.say(1);
    timeline.finish();
    await expect(timeline.timelapse(20, async () => {})).rejects.toThrow('cannot time-lapse after finish');
  });

  it.each([
    ['say', (timeline) => timeline.say(2), 'cannot say during a time-lapse'],
    ['hold', (timeline) => timeline.hold(1), 'cannot hold during a time-lapse'],
    ['timelapse', (timeline) => timeline.timelapse(1, async () => {}), 'cannot time-lapse during a time-lapse'],
  ])('refuses %s inside a time-lapse', async (_name, act, message) => {
    const { timeline } = await started();
    await expect(timeline.timelapse(20, () => act(timeline))).rejects.toThrow(message);
  });

  it('refuses a length that is not above zero and an action that is not a function', async () => {
    const { timeline } = await started();
    await expect(timeline.timelapse(0, async () => {})).rejects.toThrow('timelapse needs a positive finite number of seconds');
    await expect(timeline.timelapse(20)).rejects.toThrow('timelapse needs an action to run');
  });
});
