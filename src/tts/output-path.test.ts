import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { canonicalPath } from '../file-read/canonical.js';
import {
  TTS_OUTPUT_DIRECTORY,
  defaultTtsOutput,
  resolveTtsOutput,
  ttsOutputFormat,
  ttsOutputRefusal,
} from './output-path.js';

let root: string;
let outside: string;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'janus-tts-output-'));
  outside = mkdtempSync(path.join(tmpdir(), 'janus-tts-output-outside-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
});

const NOW = new Date(2026, 11, 21, 14, 30, 5);

function seed(relative: string): void {
  const file = path.join(root, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, '');
}

describe('ttsOutputFormat', () => {
  it('uses --format over the --output extension', () => {
    expect(ttsOutputFormat({ format: 'wav', output: 'a.mp3' })).toBe('wav');
    expect(ttsOutputFormat({ format: 'mp3', output: 'a.wav' })).toBe('mp3');
  });

  it('infers mp3 from a .mp3 name in any case', () => {
    expect(ttsOutputFormat({ output: 'clips/a.mp3' })).toBe('mp3');
    expect(ttsOutputFormat({ output: 'a.MP3' })).toBe('mp3');
  });

  it('falls back to wav for a .wav name, another extension, or no --output', () => {
    expect(ttsOutputFormat({ output: 'a.wav' })).toBe('wav');
    expect(ttsOutputFormat({ output: 'a.ogg' })).toBe('wav');
    expect(ttsOutputFormat({})).toBe('wav');
  });
});

describe('ttsOutputRefusal', () => {
  it('names the given format when --output ends in another extension', () => {
    expect(ttsOutputRefusal({ format: 'wav', output: 'a.mp3' }, 'wav')).toBe('TTS: --output must name a .wav file.');
    expect(ttsOutputRefusal({ format: 'mp3', output: 'a.WAV' }, 'mp3')).toBe('TTS: --output must name a .mp3 file.');
  });

  it('names both formats when neither --format nor a known extension is given', () => {
    const command = { output: 'clips/hi.ogg' };
    expect(ttsOutputRefusal(command, ttsOutputFormat(command))).toBe('TTS: --output must name a .wav or .mp3 file.');
  });

  it('refuses a name ending in a separator', () => {
    expect(ttsOutputRefusal({ format: 'wav', output: 'clips.wav/' }, 'wav')).toBe('TTS: --output must name a .wav file.');
  });

  it('accepts a matching extension in any case and a missing --output', () => {
    expect(ttsOutputRefusal({ format: 'wav', output: 'a.Wav' }, 'wav')).toBeUndefined();
    expect(ttsOutputRefusal({ output: 'a.mp3' }, 'mp3')).toBeUndefined();
    expect(ttsOutputRefusal({ format: 'mp3' }, 'mp3')).toBeUndefined();
    expect(ttsOutputRefusal({}, 'wav')).toBeUndefined();
  });
});

describe('resolveTtsOutput', () => {
  it('refuses a path that escapes the root lexically', () => {
    expect(resolveTtsOutput(root, '../a.wav')).toEqual({ error: 'Outside the workspace: ../a.wav.' });
  });

  it('refuses an absolute path even inside the root', () => {
    const absolute = path.join(root, 'a.wav');
    expect(resolveTtsOutput(root, absolute)).toEqual({ error: `Outside the workspace: ${absolute}.` });
  });

  it('refuses a path through a symlinked directory pointing outside the root', () => {
    symlinkSync(outside, path.join(root, 'escape'), 'dir');
    expect(resolveTtsOutput(root, 'escape/a.wav')).toEqual({ error: 'Outside the workspace: escape/a.wav.' });
  });

  it('refuses a typed path under the Janissary state directory', () => {
    expect(resolveTtsOutput(root, '.janissary/tts/a.wav')).toEqual({ error: 'Protected file: .janissary/tts/a.wav.' });
  });

  it('allows missing parent directories without creating them', () => {
    expect(resolveTtsOutput(root, 'deep/new/a.wav')).toEqual({
      path: path.join(canonicalPath(root), 'deep', 'new', 'a.wav'),
    });
    expect(existsSync(path.join(root, 'deep'))).toBe(false);
  });

  it('resolves a name in the root itself', () => {
    expect(resolveTtsOutput(root, 'hi.mp3')).toEqual({ path: path.join(canonicalPath(root), 'hi.mp3') });
  });
});

describe('defaultTtsOutput', () => {
  it('names a local-time stamped wav file under the tts directory', () => {
    expect(defaultTtsOutput(root, 'wav', NOW)).toBe(path.join(root, '.janissary', 'tts', 'tts-20261221-143005.wav'));
  });

  it('names a local-time stamped mp3 file under the tts directory', () => {
    expect(defaultTtsOutput(root, 'mp3', NOW)).toBe(path.join(root, '.janissary', 'tts', 'tts-20261221-143005.mp3'));
  });

  it('zero-pads every stamp field', () => {
    const early = new Date(2027, 0, 2, 3, 4, 5);
    expect(defaultTtsOutput(root, 'wav', early)).toBe(path.join(root, '.janissary', 'tts', 'tts-20270102-030405.wav'));
  });

  it('inserts -2 and then -3 before the extension while the name is taken', () => {
    seed('.janissary/tts/tts-20261221-143005.wav');
    expect(defaultTtsOutput(root, 'wav', NOW)).toBe(path.join(root, '.janissary', 'tts', 'tts-20261221-143005-2.wav'));
    seed('.janissary/tts/tts-20261221-143005-2.wav');
    expect(defaultTtsOutput(root, 'wav', NOW)).toBe(path.join(root, '.janissary', 'tts', 'tts-20261221-143005-3.wav'));
  });

  it('counts only names of the same format as taken', () => {
    seed('.janissary/tts/tts-20261221-143005.mp3');
    expect(defaultTtsOutput(root, 'wav', NOW)).toBe(path.join(root, '.janissary', 'tts', 'tts-20261221-143005.wav'));
  });

  it('creates no directory', () => {
    defaultTtsOutput(root, 'wav', NOW);
    expect(existsSync(path.join(root, '.janissary'))).toBe(false);
  });
});

describe('TTS_OUTPUT_DIRECTORY', () => {
  it('is the tts directory under the Janissary state directory', () => {
    expect(TTS_OUTPUT_DIRECTORY).toBe(path.join('.janissary', 'tts'));
  });
});
