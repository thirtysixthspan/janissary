import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { writeFile } from '../../../../../scripts/git-fixture.mjs';
import { cutReviewFrames, cutStills, parseCaptions } from './frames.mjs';

const CAPTIONS = 'WEBVTT\n\n00:00:00.000 --> 00:00:02.500\nFirst line.\n\n01:00:03.000 --> 01:00:04.250\nSecond\nline.\n';

let root;
let calls;

// Stands in for ffmpeg and ffprobe: a 12.5-second video whose pictures are always written.
function run(tool, args) {
  calls.push([tool, args]);
  if (tool === 'ffprobe') return { status: 0, stdout: '12.5\n', stderr: '' };
  writeFileSync(args.at(-1), 'picture');
  return { status: 0, stdout: '', stderr: '' };
}

const seeks = (args) => args.filter((_, index) => args[index - 1] === '-ss');

beforeEach(() => {
  calls = [];
  root = mkdtempSync(path.join(os.tmpdir(), 'demo-frames-'));
  writeFile(root, 'temp/demos/example/example.mp4', 'video');
  writeFile(root, 'temp/demos/example/captions.vtt', CAPTIONS);
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('parseCaptions', () => {
  it('reads times past an hour and joins a wrapped line', () => {
    expect(parseCaptions(CAPTIONS)).toEqual([
      { start: 0, end: 2.5, text: 'First line.' },
      { start: 3603, end: 3604.25, text: 'Second line.' },
    ]);
  });
});

describe('cutReviewFrames', () => {
  it('cuts each line just inside its start and end, and clears the last review', () => {
    writeFile(root, 'temp/create-a-demo/example/review/line-09.jpg', 'old');

    const frames = cutReviewFrames({ root, name: 'example', run });

    expect(frames.map(({ file, text }) => [file, text])).toEqual([['line-01.jpg', 'First line.'], ['line-02.jpg', 'Second line.']]);
    expect(calls.map(([, args]) => seeks(args))).toEqual([['0.050', '2.450'], ['3603.050', '3604.200']]);
    expect(existsSync(path.join(root, 'temp/create-a-demo/example/review/line-09.jpg'))).toBe(false);
  });

  it('names the video when nothing is assembled', () => {
    rmSync(path.join(root, 'temp/demos/example/example.mp4'));

    expect(() => cutReviewFrames({ root, name: 'example', run })).toThrow('temp/demos/example/example.mp4: no such file');
  });

  it('says when there are no captions', () => {
    writeFile(root, 'temp/demos/example/captions.vtt', 'WEBVTT\n');

    expect(() => cutReviewFrames({ root, name: 'example', run })).toThrow('no captions');
  });
});

describe('cutStills', () => {
  it('saves the site still and the YouTube thumbnail', () => {
    expect(cutStills({ root, name: 'example', at: 12.4, run })).toEqual(['example.jpg', 'example-youtube.jpg']);
    expect(existsSync(path.join(root, 'temp/create-a-demo/example/example-youtube.jpg'))).toBe(true);
  });

  it('refuses a moment at the end of the video', () => {
    expect(() => cutStills({ root, name: 'example', at: 12.5, run })).toThrow('12.5 is outside the video, which is 12.5 seconds long');
  });

  it('names a tool that is not installed', () => {
    const missing = () => ({ status: 1, stdout: '', stderr: '', error: { code: 'ENOENT' } });

    expect(() => cutStills({ root, name: 'example', at: 1, run: missing })).toThrow('ffprobe is not installed');
  });
});
