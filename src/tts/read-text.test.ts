import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TtsCommand } from './command.js';
import { ttsText } from './read-text.js';

let root: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), 'janus-tts-read-')));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function fileCommand(file: string): TtsCommand {
  return { kind: 'file', path: file, provider: 'auto', play: false };
}

describe('ttsText', () => {
  it('passes typed text through', () => {
    const command: TtsCommand = { kind: 'text', text: 'Hello there', provider: 'auto', play: false };
    expect(ttsText(root, command)).toStrictEqual({ text: 'Hello there' });
  });

  it('returns a file\'s text untrimmed', () => {
    writeFileSync(path.join(root, 'notes.txt'), '  Read me aloud.\n');
    expect(ttsText(root, fileCommand('notes.txt'))).toStrictEqual({ text: '  Read me aloud.\n' });
  });

  it('gives the file read line for a path outside the root', () => {
    expect(ttsText(root, fileCommand('../elsewhere.txt'))).toStrictEqual({
      error: 'Outside the workspace: ../elsewhere.txt.',
    });
  });

  it('gives the file read line for a missing file', () => {
    expect(ttsText(root, fileCommand('missing.txt'))).toStrictEqual({ error: 'File not found: missing.txt.' });
  });

  it('gives the file read line for a binary file', () => {
    writeFileSync(path.join(root, 'clip.bin'), Uint8Array.of(0x48, 0x00, 0x69));
    expect(ttsText(root, fileCommand('clip.bin'))).toStrictEqual({ error: 'Not a text file: clip.bin.' });
  });

  it('gives the file read line for a directory', () => {
    mkdirSync(path.join(root, 'docs'));
    expect(ttsText(root, fileCommand('docs'))).toStrictEqual({ error: 'Is a directory: docs.' });
  });

  it('refuses an empty file with the path as typed', () => {
    writeFileSync(path.join(root, 'empty.txt'), '');
    expect(ttsText(root, fileCommand('./empty.txt'))).toStrictEqual({
      error: 'TTS: nothing to speak in ./empty.txt.',
    });
  });

  it('refuses a whitespace-only file', () => {
    writeFileSync(path.join(root, 'blank.txt'), ' \n\t \n');
    expect(ttsText(root, fileCommand('blank.txt'))).toStrictEqual({
      error: 'TTS: nothing to speak in blank.txt.',
    });
  });
});
