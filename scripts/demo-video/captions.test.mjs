import { describe, expect, it } from 'vitest';
import { buildCaptions } from './captions.mjs';

describe('buildCaptions', () => {
  it('makes one caption per sentence, sharing the clip span by sentence length', () => {
    expect(buildCaptions([{ text: 'Aa. Bbbb.', startMs: 1000, durationMs: 3000 }])).toBe([
      'WEBVTT',
      '',
      '00:00:01.000 --> 00:00:02.125',
      'Aa.',
      '',
      '00:00:02.125 --> 00:00:04.000',
      'Bbbb.',
      '',
    ].join('\n'));
  });

  it('splits after exclamation and question marks as well as periods', () => {
    expect(buildCaptions([{ text: 'Stop! Go? Wait.', startMs: 0, durationMs: 1300 }])).toBe([
      'WEBVTT',
      '',
      '00:00:00.000 --> 00:00:00.500',
      'Stop!',
      '',
      '00:00:00.500 --> 00:00:00.800',
      'Go?',
      '',
      '00:00:00.800 --> 00:00:01.300',
      'Wait.',
      '',
    ].join('\n'));
  });

  it('makes one caption from a passage with no end punctuation', () => {
    expect(buildCaptions([{ text: 'Hello world', startMs: 0, durationMs: 2000 }])).toBe([
      'WEBVTT',
      '',
      '00:00:00.000 --> 00:00:02.000',
      'Hello world',
      '',
    ].join('\n'));
  });

  it('makes a trailing fragment after a punctuated sentence the final caption', () => {
    expect(buildCaptions([{ text: 'Done. Trailing bit', startMs: 0, durationMs: 1700 }])).toBe([
      'WEBVTT',
      '',
      '00:00:00.000 --> 00:00:00.500',
      'Done.',
      '',
      '00:00:00.500 --> 00:00:01.700',
      'Trailing bit',
      '',
    ].join('\n'));
  });

  it('does not split a sentence at a decimal point between digits', () => {
    expect(buildCaptions([{ text: 'Pi is 3.5 today. Yes!', startMs: 0, durationMs: 2000 }])).toBe([
      'WEBVTT',
      '',
      '00:00:00.000 --> 00:00:01.600',
      'Pi is 3.5 today.',
      '',
      '00:00:01.600 --> 00:00:02.000',
      'Yes!',
      '',
    ].join('\n'));
  });

  it('collapses multi-line flattened text to single-line cue text', () => {
    expect(buildCaptions([{ text: 'Hello\n   world.  Next\tline.', startMs: 500, durationMs: 2200 }])).toBe([
      'WEBVTT',
      '',
      '00:00:00.500 --> 00:00:01.700',
      'Hello world.',
      '',
      '00:00:01.700 --> 00:00:02.700',
      'Next line.',
      '',
    ].join('\n'));
  });

  it('ends each clip at its own end and begins the next at its recorded start, with no caption spanning the gap between them', () => {
    expect(buildCaptions([
      { text: 'One.', startMs: 0, durationMs: 1000 },
      { text: 'Two.', startMs: 3000, durationMs: 1000 },
    ])).toBe([
      'WEBVTT',
      '',
      '00:00:00.000 --> 00:00:01.000',
      'One.',
      '',
      '00:00:03.000 --> 00:00:04.000',
      'Two.',
      '',
    ].join('\n'));
  });
});
