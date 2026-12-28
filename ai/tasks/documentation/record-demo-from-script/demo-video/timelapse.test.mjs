import { describe, expect, it } from 'vitest';
import { createFrameThinner, readLapses, toVideoTime } from './timelapse.mjs';

const TAKE = { start: 1000 };

describe('toVideoTime', () => {
  const lapses = [
    { start: 10_000, end: 110_000, durationMs: 10_000 },
    { start: 120_000, end: 140_000, durationMs: 5000 },
  ];

  it('leaves times up to the start of the first time-lapse unchanged', () => {
    expect(toVideoTime(4000, lapses)).toBe(4000);
    expect(toVideoTime(10_000, lapses)).toBe(10_000);
  });

  it('compresses times inside a time-lapse in proportion', () => {
    expect(toVideoTime(60_000, lapses)).toBe(15_000);
    expect(toVideoTime(130_000, lapses)).toBe(32_500);
  });

  it('shifts times after a time-lapse by everything removed so far', () => {
    expect(toVideoTime(110_000, lapses)).toBe(20_000);
    expect(toVideoTime(115_000, lapses)).toBe(25_000);
    expect(toVideoTime(141_000, lapses)).toBe(36_000);
  });
});

describe('readLapses', () => {
  it('reads a take without time-lapses as having none', () => {
    expect(readLapses(TAKE, 'take.json')).toEqual([]);
  });

  it('refuses time-lapses that are not a list', () => {
    expect(() => readLapses({ ...TAKE, lapses: {} }, 'take.json')).toThrow('take.json: invalid time-lapses');
  });

  it.each([
    ['has no numeric end', [{ start: 1000, durationMs: 10 }], 1],
    ['starts before the take', [{ start: 999, end: 2000, durationMs: 10 }], 1],
    ['has no video duration', [{ start: 1000, end: 2000, durationMs: 0 }], 1],
    ['does not shorten the take', [{ start: 1000, end: 2000, durationMs: 1000 }], 1],
    ['overlaps the one before it', [{ start: 1000, end: 2000, durationMs: 10 }, { start: 1999, end: 3000, durationMs: 10 }], 2],
  ])('refuses a time-lapse that %s', (_label, lapses, number) => {
    expect(() => readLapses({ ...TAKE, lapses }, 'take.json')).toThrow(`take.json: time-lapse ${number} is not usable`);
  });
});

describe('createFrameThinner', () => {
  const setup = () => {
    const written = [];
    const thinner = createFrameThinner(async (frame) => {
      written.push(frame.timestamp);
    });
    return { thinner, written };
  };

  it('writes every frame outside a time-lapse', async () => {
    const { thinner, written } = setup();
    for (const timestamp of [0, 10, 20]) await thinner.frame({ timestamp });
    expect(written).toEqual([0, 10, 20]);
  });

  it('writes at most one frame each half second during a time-lapse', async () => {
    const { thinner, written } = setup();
    thinner.start();
    for (const timestamp of [0, 499, 500, 999, 1000]) await thinner.frame({ timestamp });
    await thinner.stop();
    expect(written).toEqual([0, 500, 1000]);
  });

  it('writes the last skipped frame when the time-lapse ends', async () => {
    const { thinner, written } = setup();
    thinner.start();
    for (const timestamp of [0, 100, 200]) await thinner.frame({ timestamp });
    await thinner.stop();
    await thinner.frame({ timestamp: 210 });
    expect(written).toEqual([0, 200, 210]);
  });
});
