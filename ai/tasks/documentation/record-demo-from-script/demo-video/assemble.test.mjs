import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { assembleDemo } from './assemble.mjs';
import { clipHash, SHARED_MODEL, SHARED_VOICE_ID } from './narration.mjs';

const EPOCH = 1_700_000_000_000;
const FIRST_HASH = clipHash(SHARED_VOICE_ID, SHARED_MODEL, 'First clip.');
const SECOND_HASH = clipHash(SHARED_VOICE_ID, SHARED_MODEL, 'Second clip.');
const GEORGE_FIRST_HASH = 'ebb2975be9f80330';
const GEORGE_SECOND_HASH = '8267d4b8b6a66269';
const DEFAULT_SCRIPT = '> First clip. [hold 1s] Second clip.\n';
const DEFAULT_FRAMES = [
  { file: 'frame-0001.jpg', timestamp: EPOCH - 500 },
  { file: 'frame-0002.jpg', timestamp: EPOCH - 100 },
  { file: 'frame-0003.jpg', timestamp: EPOCH + 200 },
  { file: 'frame-0004.jpg', timestamp: EPOCH + 2000 },
];

let root;

function writeFixture(relative, content) {
  const full = path.join(root, relative);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content);
}

function committedPath(hash) {
  return path.join(root, 'demos', 'example', 'narration', `${hash}.mp3`);
}

function waitingPath(hash) {
  return path.join(root, 'temp', 'demos', 'example', 'narration', `${hash}.mp3`);
}

function outputPath(relative) {
  return path.join(root, 'temp', 'demos', 'example', relative);
}

function writeFrameFiles(frames) {
  for (const frame of frames) writeFixture(`temp/demos/example/${frame.file}`, `jpeg ${frame.file}\n`);
}

function writeTake({ clips = [250, 1750], end = EPOCH + 3000, error, frames = DEFAULT_FRAMES, start = EPOCH } = {}) {
  writeFrameFiles(frames);
  const take = { start, end, clips, frames };
  if (error !== undefined) take.error = error;
  writeFixture('temp/demos/example/take.json', `${JSON.stringify(take, null, 2)}\n`);
}

function writeScript(text = DEFAULT_SCRIPT) {
  writeFixture('demos/example/script.md', text);
}

function writeClips() {
  writeFixture(`demos/example/narration/${FIRST_HASH}.mp3`, 'first clip audio\n');
  writeFixture(`temp/demos/example/narration/${SECOND_HASH}.mp3`, 'second clip audio\n');
}

function validProbe() {
  return {
    streams: [
      { codec_type: 'video', codec_name: 'h264', width: 2560, height: 1600, duration: '3.000' },
      { codec_type: 'audio', codec_name: 'aac', duration: '3.000' },
      { codec_type: 'subtitle', codec_name: 'mov_text', duration: '3.000' },
    ],
    format: { duration: '3.000' },
  };
}

function makeRunner({ probe = validProbe(), probeError = null, probeText = null, encodeError = null, durationError = null, durations = null } = {}) {
  const calls = [];
  const durationByPath = durations ?? new Map([
    [committedPath(FIRST_HASH), 1],
    [waitingPath(FIRST_HASH), 1],
    [committedPath(SECOND_HASH), 1],
    [waitingPath(SECOND_HASH), 1],
  ]);
  const run = async (command, args) => {
    calls.push({ command, args: [...args] });
    if (command === 'ffprobe' && args.some((arg) => arg.startsWith('stream='))) {
      if (probeError !== null) throw probeError;
      return { stdout: probeText ?? JSON.stringify(probe), stderr: '' };
    }
    if (command === 'ffprobe') {
      if (durationError !== null) throw durationError;
      const duration = durationByPath.get(args.at(-1));
      return { stdout: duration === undefined || duration === null ? '' : `${duration}\n`, stderr: '' };
    }
    if (command === 'ffmpeg') {
      if (encodeError !== null) {
        writeFileSync(args.at(-1), 'partial mp4\n');
        throw encodeError;
      }
      writeFileSync(args.at(-1), 'fake mp4\n');
      return { stdout: '', stderr: '' };
    }
    throw new Error(`unexpected command ${command}`);
  };
  return { calls, run };
}

function errorWith(stderr, code = 1) {
  return Object.assign(new Error(stderr), { stderr, code });
}

async function assemble(run) {
  return assembleDemo({ name: 'example', root, run });
}

function expectFramesRemain(frames = DEFAULT_FRAMES) {
  for (const frame of frames) expect(existsSync(outputPath(frame.file))).toBe(true);
}

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'demo-video-assemble-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('assembleDemo success', () => {
  it('repeats frames by recorded times, mixes clips at their offsets, maps captions once and deletes only frames', async () => {
    writeScript();
    writeClips();
    writeTake();
    const { calls, run } = makeRunner();

    const result = await assemble(run);

    expect(result).toEqual({
      name: 'example',
      outputPath: outputPath('example.mp4'),
      captionsPath: outputPath('captions.vtt'),
      concatPath: outputPath('concat.txt'),
      durationMs: 3000,
      frameCount: 4,
    });
    expect(readFileSync(outputPath('concat.txt'), 'utf8')).toBe([
      "file 'frame-0002.jpg'",
      'duration 0.200',
      "file 'frame-0003.jpg'",
      'duration 1.800',
      "file 'frame-0004.jpg'",
      'duration 1.000',
      "file 'frame-0004.jpg'",
      '',
    ].join('\n'));
    expect(readFileSync(outputPath('captions.vtt'), 'utf8')).toBe([
      'WEBVTT',
      '',
      '00:00:00.250 --> 00:00:01.250',
      'First clip.',
      '',
      '00:00:01.750 --> 00:00:02.750',
      'Second clip.',
      '',
    ].join('\n'));
    const ffmpegCalls = calls.filter((call) => call.command === 'ffmpeg');
    expect(ffmpegCalls).toHaveLength(1);
    const args = ffmpegCalls[0].args;
    expect(args.slice(0, 9)).toEqual(['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-f', 'concat', '-safe', '0']);
    expect(args).toContain(committedPath(FIRST_HASH));
    expect(args).toContain(waitingPath(SECOND_HASH));
    expect(args.at(Math.max(0, args.indexOf(outputPath('captions.vtt')) - 1))).toBe('-i');
    expect(args.filter((arg) => arg === '3:0')).toHaveLength(1);
    expect(args.at(args.indexOf('3:0') - 1)).toBe('-map');
    expect(args).toContain('libx264');
    expect(args).toContain('aac');
    expect(args).toContain('mov_text');
    expect(args).toContain('+faststart');
    const crfAt = args.indexOf('-crf');
    expect(args[crfAt + 1]).toBe('18');
    const pixFmtAt = args.indexOf('-pix_fmt');
    expect(args[pixFmtAt + 1]).toBe('yuv420p');
    const dispositionAt = args.indexOf('-disposition:s:0');
    expect(args[dispositionAt + 1]).toBe('none');
    const filterAt = args.indexOf('-filter_complex');
    expect(args[filterAt + 1]).toBe(
      '[0:v]fps=30:round=down,trim=end=3.000,setpts=PTS-STARTPTS,format=yuv420p[vout];'
      + '[1:a]adelay=250[a0];[2:a]adelay=1750[a1];'
      + '[a0][a1]amix=inputs=2:normalize=0,apad,atrim=0:3.000[aout]',
    );
    const durationProbePaths = calls
      .filter((call) => call.command === 'ffprobe' && call.args.includes('format=duration') && call.args.every((arg) => !arg.startsWith('stream=')))
      .map((call) => call.args.at(-1));
    expect(durationProbePaths).toEqual([committedPath(FIRST_HASH), waitingPath(SECOND_HASH)]);
    for (const frame of DEFAULT_FRAMES) expect(existsSync(outputPath(frame.file))).toBe(false);
    expect(readFileSync(outputPath('example.mp4'), 'utf8')).toBe('fake mp4\n');
    expect(existsSync(outputPath('captions.vtt'))).toBe(true);
    expect(existsSync(outputPath('take.json'))).toBe(true);
    expect(existsSync(committedPath(FIRST_HASH))).toBe(true);
    expect(existsSync(waitingPath(SECOND_HASH))).toBe(true);
  });

  it('mixes a single clip alone and maps its captions after the picture and clip', async () => {
    writeScript('> First clip.\n');
    writeFixture(`demos/example/narration/${FIRST_HASH}.mp3`, 'first clip audio\n');
    writeTake({ clips: [250] });
    const { calls, run } = makeRunner();

    await assemble(run);

    const ffmpegCalls = calls.filter((call) => call.command === 'ffmpeg');
    expect(ffmpegCalls).toHaveLength(1);
    const args = ffmpegCalls[0].args;
    expect(args.slice(9, 15)).toEqual([
      '-i', outputPath('concat.txt'),
      '-i', committedPath(FIRST_HASH),
      '-i', outputPath('captions.vtt'),
    ]);
    const filterAt = args.indexOf('-filter_complex');
    expect(args[filterAt + 1]).toBe(
      '[0:v]fps=30:round=down,trim=end=3.000,setpts=PTS-STARTPTS,format=yuv420p[vout];'
      + '[1:a]adelay=250[a0];'
      + '[a0]amix=inputs=1:normalize=0,apad,atrim=0:3.000[aout]',
    );
    expect(args.filter((arg) => arg === '2:0')).toHaveLength(1);
    expect(args.at(args.indexOf('2:0') - 1)).toBe('-map');
    expect(args).not.toContain('3:0');
  });

  it('holds the earliest frame from the start when no frame is at or before time zero', async () => {
    writeScript('> First clip.\n');
    writeFixture(`demos/example/narration/${FIRST_HASH}.mp3`, 'first clip audio\n');
    writeTake({
      clips: [0],
      frames: [
        { file: 'frame-0001.jpg', timestamp: EPOCH + 500 },
        { file: 'frame-0002.jpg', timestamp: EPOCH + 1500 },
      ],
    });
    const { run } = makeRunner();

    await assemble(run);

    expect(readFileSync(outputPath('concat.txt'), 'utf8')).toBe([
      "file 'frame-0001.jpg'",
      'duration 1.500',
      "file 'frame-0002.jpg'",
      'duration 1.500',
      "file 'frame-0002.jpg'",
      '',
    ].join('\n'));
  });

  it('falls back to a measurable waiting clip when the committed clip is unmeasurable', async () => {
    writeScript('> First clip.\n');
    writeFixture(`demos/example/narration/${FIRST_HASH}.mp3`, 'bad committed audio\n');
    writeFixture(`temp/demos/example/narration/${FIRST_HASH}.mp3`, 'waiting audio\n');
    writeTake({ clips: [0] });
    const durations = new Map([[committedPath(FIRST_HASH), null], [waitingPath(FIRST_HASH), 1]]);
    const { calls, run } = makeRunner({ durations });

    await assemble(run);

    const ffmpeg = calls.find((call) => call.command === 'ffmpeg');
    expect(ffmpeg.args).toContain(waitingPath(FIRST_HASH));
    expect(ffmpeg.args).not.toContain(committedPath(FIRST_HASH));
  });

  it('uses the committed clip and its duration when both committed and waiting files are measurable', async () => {
    writeScript('> First clip.\n');
    writeFixture(`demos/example/narration/${FIRST_HASH}.mp3`, 'committed audio\n');
    writeFixture(`temp/demos/example/narration/${FIRST_HASH}.mp3`, 'waiting audio\n');
    writeTake({ clips: [250] });
    const durations = new Map([[committedPath(FIRST_HASH), 1], [waitingPath(FIRST_HASH), 2]]);
    const { calls, run } = makeRunner({ durations });

    await assemble(run);

    const ffmpeg = calls.find((call) => call.command === 'ffmpeg');
    expect(ffmpeg.args).toContain(committedPath(FIRST_HASH));
    expect(ffmpeg.args).not.toContain(waitingPath(FIRST_HASH));
    expect(readFileSync(outputPath('captions.vtt'), 'utf8')).toBe([
      'WEBVTT',
      '',
      '00:00:00.250 --> 00:00:01.250',
      'First clip.',
      '',
    ].join('\n'));
    const durationProbePaths = calls
      .filter((call) => call.command === 'ffprobe' && call.args.includes('format=duration') && call.args.every((arg) => !arg.startsWith('stream=')))
      .map((call) => call.args.at(-1));
    expect(durationProbePaths).toEqual([committedPath(FIRST_HASH)]);
  });

  it('passes a probe exactly 100 ms from the take duration', async () => {
    writeScript();
    writeClips();
    writeTake();
    const probe = validProbe();
    probe.streams[0].duration = '3.100';
    const { run } = makeRunner({ probe });

    await assemble(run);

    for (const frame of DEFAULT_FRAMES) expect(existsSync(outputPath(frame.file))).toBe(false);
  });

  it('resolves string, object, empty and non-string clips through the shared reading', async () => {
    const parsed = {
      passages: [
        { clips: ['First clip.', { text: '' }] },
        { clips: [null, 42, {}, { text: 42 }, { text: 'Second clip.' }] },
      ],
    };
    writeClips();
    writeTake();
    const { calls, run } = makeRunner();

    await assembleDemo({ name: 'example', root, run, parsed });

    expect(readFileSync(outputPath('captions.vtt'), 'utf8')).toBe([
      'WEBVTT',
      '',
      '00:00:00.250 --> 00:00:01.250',
      'First clip.',
      '',
      '00:00:01.750 --> 00:00:02.750',
      'Second clip.',
      '',
    ].join('\n'));
    const ffmpeg = calls.find((call) => call.command === 'ffmpeg');
    expect(ffmpeg.args).toContain(committedPath(FIRST_HASH));
    expect(ffmpeg.args).toContain(waitingPath(SECOND_HASH));
  });

  it('falls back to the shared voice and model for empty-string overrides through the shared reading', async () => {
    const parsed = {
      model: '',
      passages: [{ clips: [{ text: 'First clip.' }, { text: 'Second clip.' }] }],
      voice: '',
    };
    writeClips();
    writeTake();
    const { calls, run } = makeRunner();

    await assembleDemo({ name: 'example', root, run, parsed });

    const ffmpeg = calls.find((call) => call.command === 'ffmpeg');
    expect(ffmpeg.args).toContain(committedPath(FIRST_HASH));
    expect(ffmpeg.args).toContain(waitingPath(SECOND_HASH));
  });

  it('uses both given Voice and Model overrides through the shared reading', async () => {
    const parsed = {
      model: 'other_model',
      passages: [{ clips: [{ text: 'First clip.' }, { text: 'Second clip.' }] }],
      voice: 'George',
    };
    writeFixture(`demos/example/narration/${GEORGE_FIRST_HASH}.mp3`, 'first clip audio\n');
    writeFixture(`temp/demos/example/narration/${GEORGE_SECOND_HASH}.mp3`, 'second clip audio\n');
    writeTake();
    const durations = new Map([
      [committedPath(GEORGE_FIRST_HASH), 1],
      [waitingPath(GEORGE_SECOND_HASH), 1],
    ]);
    const { calls, run } = makeRunner({ durations });

    await assembleDemo({ name: 'example', root, run, parsed });

    expect(readFileSync(outputPath('captions.vtt'), 'utf8')).toContain('First clip.');
    expect(readFileSync(outputPath('captions.vtt'), 'utf8')).toContain('Second clip.');
    const ffmpeg = calls.find((call) => call.command === 'ffmpeg');
    expect(ffmpeg.args).toContain(committedPath(GEORGE_FIRST_HASH));
    expect(ffmpeg.args).toContain(waitingPath(GEORGE_SECOND_HASH));
  });
});

describe('assembleDemo input resolution failures', () => {
  it('fails a count-matching take carrying a recorded error before any call, keeping frames and writing nothing', async () => {
    writeScript();
    writeClips();
    writeTake({ error: 'driver blew\n  up   badly' });
    const { calls, run } = makeRunner();

    let error;
    try {
      await assemble(run);
    } catch (error_) {
      error = error_;
    }

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe('temp/demos/example/take.json: recording failed: driver blew up badly');
    expect(calls).toEqual([]);
    expectFramesRemain();
    expect(existsSync(outputPath('take.json'))).toBe(true);
    expect(existsSync(outputPath('captions.vtt'))).toBe(false);
    expect(existsSync(outputPath('concat.txt'))).toBe(false);
    expect(existsSync(outputPath('example.mp4'))).toBe(false);
  });

  it('fails a take whose error field is empty before any call, keeping frames', async () => {
    writeScript();
    writeClips();
    writeTake({ error: '' });
    const { calls, run } = makeRunner();

    let error;
    try {
      await assemble(run);
    } catch (error_) {
      error = error_;
    }

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe('temp/demos/example/take.json: recording failed');
    expect(calls).toEqual([]);
    expectFramesRemain();
    expect(existsSync(outputPath('captions.vtt'))).toBe(false);
    expect(existsSync(outputPath('example.mp4'))).toBe(false);
  });

  it('fails an early failed take with no start naming the recorded error, keeping frames', async () => {
    writeScript();
    writeClips();
    const frames = [{ file: 'frame-0001.jpg', timestamp: EPOCH + 100 }];
    writeTake({ clips: [], end: EPOCH + 500, error: 'driver blew up', frames, start: null });
    const { calls, run } = makeRunner();

    let error;
    try {
      await assemble(run);
    } catch (error_) {
      error = error_;
    }

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe('temp/demos/example/take.json: recording failed: driver blew up');
    expect(calls).toEqual([]);
    expectFramesRemain(frames);
    expect(existsSync(outputPath('captions.vtt'))).toBe(false);
    expect(existsSync(outputPath('example.mp4'))).toBe(false);
  });

  it('fails when take.json is missing, keeping frames and writing nothing', async () => {
    writeScript();
    writeFrameFiles(DEFAULT_FRAMES);
    const { calls, run } = makeRunner();

    await expect(assemble(run)).rejects.toThrow('temp/demos/example/take.json: cannot be read');

    expect(calls).toEqual([]);
    expectFramesRemain();
    expect(existsSync(outputPath('captions.vtt'))).toBe(false);
    expect(existsSync(outputPath('concat.txt'))).toBe(false);
    expect(existsSync(outputPath('example.mp4'))).toBe(false);
  });

  it('fails when take.json is corrupt JSON, keeping frames and writing nothing', async () => {
    writeScript();
    writeFrameFiles(DEFAULT_FRAMES);
    writeFixture('temp/demos/example/take.json', '{not json\n');
    const { calls, run } = makeRunner();

    await expect(assemble(run)).rejects.toThrow('temp/demos/example/take.json: cannot be read');

    expect(calls).toEqual([]);
    expectFramesRemain();
    expect(existsSync(outputPath('captions.vtt'))).toBe(false);
    expect(existsSync(outputPath('concat.txt'))).toBe(false);
    expect(existsSync(outputPath('example.mp4'))).toBe(false);
  });

  it('fails when take.json is not an object, keeping frames and writing nothing', async () => {
    writeScript();
    writeFrameFiles(DEFAULT_FRAMES);
    writeFixture('temp/demos/example/take.json', '[]\n');
    const { calls, run } = makeRunner();

    await expect(assemble(run)).rejects.toThrow('temp/demos/example/take.json: invalid take');

    expect(calls).toEqual([]);
    expectFramesRemain();
    expect(existsSync(outputPath('captions.vtt'))).toBe(false);
    expect(existsSync(outputPath('concat.txt'))).toBe(false);
    expect(existsSync(outputPath('example.mp4'))).toBe(false);
  });

  it('fails when take end is at or before its start, keeping frames and writing nothing', async () => {
    writeScript();
    writeClips();
    writeTake({ end: EPOCH });
    const { calls, run } = makeRunner();

    await expect(assemble(run)).rejects.toThrow('temp/demos/example/take.json: no usable start and end');

    expect(calls).toEqual([]);
    expectFramesRemain();
    expect(existsSync(outputPath('captions.vtt'))).toBe(false);
    expect(existsSync(outputPath('concat.txt'))).toBe(false);
    expect(existsSync(outputPath('example.mp4'))).toBe(false);
  });

  it('fails when take start is not finite, keeping frames and writing nothing', async () => {
    writeScript();
    writeClips();
    writeTake({ start: null });
    const { calls, run } = makeRunner();

    await expect(assemble(run)).rejects.toThrow('temp/demos/example/take.json: no usable start and end');

    expect(calls).toEqual([]);
    expectFramesRemain();
    expect(existsSync(outputPath('captions.vtt'))).toBe(false);
    expect(existsSync(outputPath('concat.txt'))).toBe(false);
    expect(existsSync(outputPath('example.mp4'))).toBe(false);
  });

  it('fails when the take has no frames, writing nothing', async () => {
    writeScript();
    writeClips();
    writeTake({ frames: [] });
    const { calls, run } = makeRunner();

    await expect(assemble(run)).rejects.toThrow('temp/demos/example/take.json: no frames');

    expect(calls).toEqual([]);
    expect(existsSync(outputPath('take.json'))).toBe(true);
    expect(existsSync(outputPath('captions.vtt'))).toBe(false);
    expect(existsSync(outputPath('concat.txt'))).toBe(false);
    expect(existsSync(outputPath('example.mp4'))).toBe(false);
  });

  it('fails on a frame file that is not a basename, keeping frames and the outside file and writing nothing', async () => {
    writeScript();
    writeClips();
    const frames = [
      { file: 'frame-0001.jpg', timestamp: EPOCH - 500 },
      { file: '../outside.jpg', timestamp: EPOCH + 100 },
      { file: 'frame-0003.jpg', timestamp: EPOCH + 200 },
    ];
    writeTake({ frames });
    const { calls, run } = makeRunner();

    await expect(assemble(run)).rejects.toThrow('temp/demos/example/take.json: frame 2 is not a frame file name');

    expect(calls).toEqual([]);
    expectFramesRemain(frames);
    expect(existsSync(path.join(root, 'temp', 'demos', 'outside.jpg'))).toBe(true);
    expect(existsSync(outputPath('captions.vtt'))).toBe(false);
    expect(existsSync(outputPath('concat.txt'))).toBe(false);
    expect(existsSync(outputPath('example.mp4'))).toBe(false);
  });

  it('fails on empty and dot frame file names, keeping frames and writing nothing', async () => {
    writeScript();
    writeClips();
    for (const file of ['', '.', '..']) {
      const frames = [
        { file: 'frame-0001.jpg', timestamp: EPOCH - 500 },
        { file, timestamp: EPOCH + 100 },
        { file: 'frame-0003.jpg', timestamp: EPOCH + 200 },
      ];
      writeFixture('temp/demos/example/frame-0001.jpg', 'jpeg frame-0001.jpg\n');
      writeFixture('temp/demos/example/frame-0003.jpg', 'jpeg frame-0003.jpg\n');
      writeFixture(
        'temp/demos/example/take.json',
        `${JSON.stringify({ start: EPOCH, end: EPOCH + 3000, clips: [250, 1750], frames }, null, 2)}\n`,
      );
      const { calls, run } = makeRunner();

      await expect(assemble(run)).rejects.toThrow('temp/demos/example/take.json: frame 2 is not a frame file name');

      expect(calls).toEqual([]);
      expect(existsSync(outputPath('frame-0001.jpg'))).toBe(true);
      expect(existsSync(outputPath('frame-0003.jpg'))).toBe(true);
      expect(existsSync(outputPath('captions.vtt'))).toBe(false);
      expect(existsSync(outputPath('concat.txt'))).toBe(false);
      expect(existsSync(outputPath('example.mp4'))).toBe(false);
    }
  });

  it('fails when a frame has no timestamp, keeping frames and writing nothing', async () => {
    writeScript();
    writeClips();
    const frames = [
      { file: 'frame-0001.jpg', timestamp: EPOCH - 500 },
      { file: 'frame-0002.jpg' },
      { file: 'frame-0003.jpg', timestamp: EPOCH + 200 },
    ];
    writeTake({ frames });
    const { calls, run } = makeRunner();

    let error;
    try {
      await assemble(run);
    } catch (error_) {
      error = error_;
    }

    expect(error).toBeInstanceOf(TypeError);
    expect(error.message).toBe('temp/demos/example/take.json: frame 2 has no timestamp');
    expect(calls).toEqual([]);
    expectFramesRemain(frames);
    expect(existsSync(outputPath('captions.vtt'))).toBe(false);
    expect(existsSync(outputPath('concat.txt'))).toBe(false);
    expect(existsSync(outputPath('example.mp4'))).toBe(false);
  });

  it('fails when a clip offset is not a number, keeping frames and encoding nothing', async () => {
    writeScript();
    writeClips();
    writeTake({ clips: [250, null] });
    const { calls, run } = makeRunner();

    await expect(assemble(run)).rejects.toThrow('take.json clip offset 2 is not a number');

    expectFramesRemain();
    expect(calls.some((call) => call.command === 'ffmpeg')).toBe(false);
    expect(existsSync(outputPath('captions.vtt'))).toBe(false);
    expect(existsSync(outputPath('concat.txt'))).toBe(false);
    expect(existsSync(outputPath('example.mp4'))).toBe(false);
  });

  it('fails naming a missing clip file while keeping frames and making no encode call', async () => {
    writeScript();
    writeFixture(`demos/example/narration/${FIRST_HASH}.mp3`, 'first clip audio\n');
    writeTake();
    const { calls, run } = makeRunner();

    await expect(assemble(run)).rejects.toThrow(new RegExp(String.raw`narration clip ${SECOND_HASH}\.mp3 is missing`));

    expectFramesRemain();
    expect(calls.some((call) => call.command === 'ffmpeg')).toBe(false);
    expect(existsSync(outputPath('captions.vtt'))).toBe(false);
  });

  it('fails on a clip count mismatch naming both counts', async () => {
    writeScript();
    writeClips();
    writeTake({ clips: [250] });
    const { calls, run } = makeRunner();

    await expect(assemble(run)).rejects.toThrow('clip count mismatch: script has 2 clips but take has 1 clip offsets');

    expectFramesRemain();
    expect(calls).toEqual([]);
  });

  it('fails when the take has no clips', async () => {
    writeScript();
    writeClips();
    writeTake({ clips: [] });
    const { run } = makeRunner();

    await expect(assemble(run)).rejects.toThrow('take has no clips: script has 2 clips and take has 0 clip offsets');

    expectFramesRemain();
  });

  it('fails naming a clip with no measurable duration', async () => {
    writeScript('> First clip.\n');
    writeFixture(`demos/example/narration/${FIRST_HASH}.mp3`, 'unmeasurable audio\n');
    writeTake({ clips: [0] });
    const durations = new Map([[committedPath(FIRST_HASH), null]]);
    const { run } = makeRunner({ durations });

    await expect(assemble(run)).rejects.toThrow(new RegExp(String.raw`narration clip ${FIRST_HASH}\.mp3 has no measurable duration`));

    expectFramesRemain();
  });

  it('fails naming ffprobe when ffprobe is missing at measurement time', async () => {
    writeScript();
    writeClips();
    writeTake();
    const { run } = makeRunner({ durationError: errorWith('spawn ffprobe ENOENT', 'ENOENT') });

    await expect(assemble(run)).rejects.toThrow('ffprobe is missing from PATH');

    expectFramesRemain();
  });
});

describe('assembleDemo encode and self-check failures', () => {
  it('fails naming the ffmpeg stderr, keeping frames and the partial MP4', async () => {
    writeScript();
    writeClips();
    writeTake();
    const { run } = makeRunner({ encodeError: errorWith('encode exploded') });

    await expect(assemble(run)).rejects.toThrow('ffmpeg encode failed: encode exploded');

    expectFramesRemain();
    expect(readFileSync(outputPath('example.mp4'), 'utf8')).toBe('partial mp4\n');
  });

  it('fails naming ffmpeg when ffmpeg is missing', async () => {
    writeScript();
    writeClips();
    writeTake();
    const { run } = makeRunner({ encodeError: errorWith('spawn ffmpeg ENOENT', 'ENOENT') });

    await expect(assemble(run)).rejects.toThrow('ffmpeg is missing from PATH');

    expectFramesRemain();
  });

  const probeCases = [
    {
      title: 'a missing subtitle stream',
      mutate(probe) {
        probe.streams = probe.streams.filter((stream) => stream.codec_type !== 'subtitle');
      },
      message: 'assemble self-check failed: expected exactly one subtitle stream, found 0',
    },
    {
      title: 'a wrong video codec',
      mutate(probe) {
        probe.streams[0].codec_name = 'vp9';
      },
      message: 'assemble self-check failed: video stream codec is vp9, expected h264',
    },
    {
      title: 'a wrong video size',
      mutate(probe) {
        probe.streams[0].width = 1280;
        probe.streams[0].height = 800;
      },
      message: 'assemble self-check failed: video stream is 1280x800, expected 2560x1600',
    },
    {
      title: 'a wrong subtitle codec',
      mutate(probe) {
        probe.streams[2].codec_name = 'srt';
      },
      message: 'assemble self-check failed: subtitle stream codec is srt, expected mov_text',
    },
    {
      title: 'a video duration more than 100 ms from the take',
      mutate(probe) {
        probe.streams[0].duration = '3.200';
      },
      message: 'assemble self-check failed: video duration 3200 ms is more than 100 ms from the take duration 3000 ms',
    },
    {
      title: 'picture and sound durations more than 100 ms apart',
      mutate(probe) {
        probe.streams[0].duration = '2.900';
        probe.streams[1].duration = '3.100';
      },
      message: 'assemble self-check failed: video and audio durations differ by more than 100 ms (2900 ms and 3100 ms)',
    },
    {
      title: 'two video streams',
      mutate(probe) {
        probe.streams.push({ ...probe.streams[0] });
      },
      message: 'assemble self-check failed: expected exactly one video stream, found 2',
    },
    {
      title: 'two audio streams',
      mutate(probe) {
        probe.streams.push({ ...probe.streams[1] });
      },
      message: 'assemble self-check failed: expected exactly one audio stream, found 2',
    },
    {
      title: 'a wrong audio codec',
      mutate(probe) {
        probe.streams[1].codec_name = 'mp3';
      },
      message: 'assemble self-check failed: audio stream codec is mp3, expected aac',
    },
    {
      title: 'an audio duration more than 100 ms from the take',
      mutate(probe) {
        probe.streams[1].duration = '3.200';
      },
      message: 'assemble self-check failed: audio duration 3200 ms is more than 100 ms from the take duration 3000 ms',
    },
    {
      title: 'a video stream with no duration',
      mutate(probe) {
        delete probe.streams[0].duration;
      },
      message: 'assemble self-check failed: video stream has no duration',
    },
    {
      title: 'an audio stream with an invalid duration',
      mutate(probe) {
        probe.streams[1].duration = '0';
      },
      message: 'assemble self-check failed: audio stream has no duration',
    },
  ];

  for (const probeCase of probeCases) {
    it(`fails while keeping frames on ${probeCase.title}`, async () => {
      writeScript();
      writeClips();
      writeTake();
      const probe = validProbe();
      probeCase.mutate(probe);
      const { run } = makeRunner({ probe });

      await expect(assemble(run)).rejects.toThrow(probeCase.message);

      expectFramesRemain();
    });
  }

  it('fails while keeping frames when the stream probe throws', async () => {
    writeScript();
    writeClips();
    writeTake();
    const { run } = makeRunner({ probeError: errorWith('probe exploded') });

    await expect(assemble(run)).rejects.toThrow('assemble self-check failed: ffprobe could not probe the output (probe exploded)');

    expectFramesRemain();
  });

  it('fails while keeping frames when the stream probe returns non-JSON', async () => {
    writeScript();
    writeClips();
    writeTake();
    const { run } = makeRunner({ probeText: 'not json\n' });

    await expect(assemble(run)).rejects.toThrow('assemble self-check failed: ffprobe output is not JSON');

    expectFramesRemain();
  });
});

describe('assembleDemo time-lapse', () => {
  const lapsedTake = (lapses) => {
    const frames = [
      { file: 'frame-0001.jpg', timestamp: EPOCH },
      { file: 'frame-0002.jpg', timestamp: EPOCH + 51_000 },
      { file: 'frame-0003.jpg', timestamp: EPOCH + 101_500 },
    ];
    writeScript();
    writeClips();
    writeFrameFiles(frames);
    writeFixture('temp/demos/example/take.json', JSON.stringify({ start: EPOCH, end: EPOCH + 3000, clips: [250, 1750], frames, lapses }));
  };

  it('shows the frames of a time-lapse at their shortened times', async () => {
    lapsedTake([{ start: EPOCH + 1000, end: EPOCH + 101_000, durationMs: 1000 }]);
    await assemble(makeRunner().run);
    expect(readFileSync(outputPath('concat.txt'), 'utf8')).toBe([
      "file 'frame-0001.jpg'",
      'duration 1.500',
      "file 'frame-0002.jpg'",
      'duration 1.000',
      "file 'frame-0003.jpg'",
      'duration 0.500',
      "file 'frame-0003.jpg'",
      '',
    ].join('\n'));
  });

  it('refuses an unusable time-lapse before encoding or deleting anything', async () => {
    lapsedTake([{ start: EPOCH + 1000, end: EPOCH + 1000, durationMs: 1000 }]);
    const { calls, run } = makeRunner();
    await expect(assemble(run)).rejects.toThrow('temp/demos/example/take.json: time-lapse 1 is not usable');
    expect(calls).toEqual([]);
    expect(existsSync(outputPath('frame-0001.jpg'))).toBe(true);
  });
});
