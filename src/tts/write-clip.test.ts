import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { atomicWriteFile } from '../atomic-write.js';
import type * as AtomicWrite from '../atomic-write.js';
import type { TtsCommand } from './command.js';
import { writeTtsClip } from './write-clip.js';

vi.mock('../atomic-write.js', async (importOriginal) => {
  const actual = await importOriginal<typeof AtomicWrite>();
  return { atomicWriteFile: vi.fn(actual.atomicWriteFile) };
});

let root: string;
let outside: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), 'janus-tts-write-')));
  outside = realpathSync(mkdtempSync(path.join(tmpdir(), 'janus-tts-write-outside-')));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
});

const NOW = new Date(2026, 11, 21, 14, 30, 5);

const BYTES = Uint8Array.of(1, 2, 3, 4);

const DEFAULT_NAME = 'tts-20261221-143005.wav';

function command(output?: string): TtsCommand {
  const base: TtsCommand = { kind: 'text', text: 'Hi', provider: 'auto', play: false };
  return output === undefined ? base : { ...base, output };
}

describe('writeTtsClip', () => {
  it('writes an --output target into a nested missing directory', () => {
    const written = writeTtsClip(root, command('clips/day one/hi.wav'), 'wav', NOW, BYTES);

    const file = path.join(root, 'clips', 'day one', 'hi.wav');
    expect(written).toStrictEqual({ path: file });
    expect(readFileSync(file)).toStrictEqual(Buffer.from(BYTES));
  });

  it('refuses an --output whose parent is a symlink to an outside directory', () => {
    symlinkSync(outside, path.join(root, 'link'));

    expect(writeTtsClip(root, command('link/hi.wav'), 'wav', NOW, BYTES)).toStrictEqual({
      error: 'Outside the workspace: link/hi.wav.',
    });
    expect(readdirSync(outside)).toStrictEqual([]);
  });

  it('refuses a default target whose .janissary/tts is a symlink to an outside directory', () => {
    mkdirSync(path.join(root, '.janissary'));
    symlinkSync(outside, path.join(root, '.janissary', 'tts'));

    expect(writeTtsClip(root, command(), 'wav', NOW, BYTES)).toStrictEqual({
      error: `Outside the workspace: ${path.join('.janissary', 'tts', DEFAULT_NAME)}.`,
    });
    expect(readdirSync(outside)).toStrictEqual([]);
  });

  it('creates .janissary/tts for the default target and writes the clip there', () => {
    expect(existsSync(path.join(root, '.janissary'))).toBe(false);

    const written = writeTtsClip(root, command(), 'wav', NOW, BYTES);

    const file = path.join(root, '.janissary', 'tts', DEFAULT_NAME);
    expect(written).toStrictEqual({ path: file });
    expect(readFileSync(file)).toStrictEqual(Buffer.from(BYTES));
  });

  it('returns a failure line when the default target\'s .janissary is a regular file', () => {
    writeFileSync(path.join(root, '.janissary'), '');

    expect(writeTtsClip(root, command(), 'wav', NOW, BYTES)).toStrictEqual({
      error: `Filesystem error ENOTDIR; check the item and destination, then try again: ${path.join('.janissary', 'tts', DEFAULT_NAME)}.`,
    });
    expect(statSync(path.join(root, '.janissary')).isFile()).toBe(true);
  });

  it('returns a failure line naming the typed --output when the clip write fails', () => {
    vi.mocked(atomicWriteFile).mockImplementationOnce(() => {
      throw Object.assign(new Error('no space'), { code: 'ENOSPC' });
    });

    expect(writeTtsClip(root, command('clips/hi.wav'), 'wav', NOW, BYTES)).toStrictEqual({
      error: 'The disk is full; free some space, then try again: clips/hi.wav.',
    });
    expect(readdirSync(path.join(root, 'clips'))).toStrictEqual([]);
  });
});
