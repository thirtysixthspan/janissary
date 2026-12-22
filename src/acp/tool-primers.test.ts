import { describe, expect, it } from 'vitest';
import { TTS_FILE_USAGE, TTS_TEXT_USAGE } from '../tts/command.js';
import { TTS_FILE_PRIMER_LINE, TTS_TEXT_PRIMER_LINE } from '../tts/primer.js';
import { WEB_FETCH_PRIMER } from '../web/fetch/command.js';
import { WEB_SEARCH_PRIMER } from '../web/search/command.js';
import { ttsPrimer, webPrimer } from './tool-primers.js';

const BOTH = [
  'To turn text into speech, put exactly one command inside a final fenced block whose info string is exactly `janissary`. Write the command without a `janissary` prefix; prose may follow the block.',
  'tts text <text> [--provider <name>] [--model <id>] [--voice-name <name> | --voice-id <id>] [--format wav|mp3] [--output <path>]',
  'tts file <path> [--provider <name>] [--model <id>] [--voice-name <name> | --voice-id <id>] [--format wav|mp3] [--output <path>]',
  'The command writes an audio file and answers with one line: `Wrote <path> (<seconds> s).`',
  'Example:',
  '```janissary',
  'tts text Welcome to the demo. --output narration/intro.wav',
  '```',
].join('\n');

const exampleCount = (primer: string) => primer.split('\n').filter((line) => line === 'Example:').length;

describe('ttsPrimer', () => {
  it('gives the full primer with one example for both grants', () => {
    const primer = ttsPrimer(['tts text', 'tts file']);
    expect(primer).toBe(BOTH);
    expect(exampleCount(primer)).toBe(1);
  });

  it('gives the text line and text example for a tts text grant', () => {
    const primer = ttsPrimer(['tts text']);
    expect(primer).toContain(TTS_TEXT_PRIMER_LINE);
    expect(primer).toContain('tts text Welcome to the demo. --output narration/intro.wav');
    expect(primer).not.toContain('tts file');
    expect(exampleCount(primer)).toBe(1);
  });

  it('gives the file line and file example for a tts file grant', () => {
    const primer = ttsPrimer(['tts file']);
    expect(primer).toContain(TTS_FILE_PRIMER_LINE);
    expect(primer).toContain('tts file notes/intro.txt --output narration/intro.wav');
    expect(primer).not.toContain('tts text');
    expect(exampleCount(primer)).toBe(1);
  });

  it.each([[[]], [['web search']]])('is empty for grants %j', (grants) => {
    expect(ttsPrimer(grants)).toBe('');
  });

  it('never mentions --play', () => {
    for (const grants of [['tts text'], ['tts file'], ['tts text', 'tts file']]) {
      expect(ttsPrimer(grants)).not.toContain('--play');
    }
  });

  it('keeps each grammar line in step with its usage line', () => {
    const strip = (usage: string) => usage.replace(/^Usage: /, '').replace(/ \[--play\]$/, '');
    expect(TTS_TEXT_PRIMER_LINE).toBe(strip(TTS_TEXT_USAGE));
    expect(TTS_FILE_PRIMER_LINE).toBe(strip(TTS_FILE_USAGE));
  });
});

describe('webPrimer', () => {
  it('gives the search primer, the fetch primer, or both joined by a blank line', () => {
    expect(webPrimer(['web search'])).toBe(WEB_SEARCH_PRIMER);
    expect(webPrimer(['web fetch'])).toBe(WEB_FETCH_PRIMER);
    expect(webPrimer(['web search', 'web fetch'])).toBe(`${WEB_SEARCH_PRIMER}\n\n${WEB_FETCH_PRIMER}`);
  });
});
