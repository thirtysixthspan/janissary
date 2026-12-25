import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { planNarration } from './narration.mjs';
import { parseScript } from './script.mjs';
import { scriptPath } from '../script-path.mjs';

const runner = scriptPath('run.mjs');
const VOICE_ID = 'JBFqnCBsd6RMkjVDRZzb';
const MODEL = 'eleven_multilingual_v2';
const SPOKEN_HASH = '53eeefce9ed023cb';
const FIRST_HASH = '90891a68a69e3bef';
const SECOND_HASH = '72ec08e7c1a6d330';
const BOTH_OVERRIDES_HASH = '9d9774969ffa1969';
const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
const hasFfprobe = spawnSync('ffprobe', ['-version']).status === 0;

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

function parsedFor(texts, overrides = {}) {
  return {
    passages: [{ clips: texts.map((text) => ({ text })) }],
    ...overrides,
  };
}

function probeFromDurations(durations) {
  const calls = [];
  const probe = (filePath) => {
    calls.push(filePath);
    return durations.get(filePath) ?? null;
  };
  return { calls, probe };
}

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'demo-video-narration-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('planNarration', () => {
  it('reuses a measurable committed clip and does not list it to make', () => {
    writeFixture('demos/example/narration/53eeefce9ed023cb.mp3', 'mp3 bytes');
    const { probe } = probeFromDurations(new Map([[committedPath(SPOKEN_HASH), 1.25]]));

    const plan = planNarration(parsedFor(['Spoken words.']), 'example', root, probe);

    expect(plan.toMake).toBe(0);
    expect(plan.reused).toBe(1);
    expect(plan.clips).toEqual([expect.objectContaining({
      classification: 'reused-from-committed',
      committedPath: committedPath(SPOKEN_HASH),
      duration: 1.25,
      fileName: '53eeefce9ed023cb.mp3',
      hash: SPOKEN_HASH,
      model: MODEL,
      reason: null,
      text: 'Spoken words.',
      voiceField: 'voiceId',
      voiceValue: VOICE_ID,
      waitingPath: waitingPath(SPOKEN_HASH),
    })]);
    expect(plan.fileNames).toEqual(['53eeefce9ed023cb.mp3']);
  });

  it('counts a measurable waiting-only clip as present-waiting', () => {
    writeFixture('temp/demos/example/narration/53eeefce9ed023cb.mp3', 'mp3 bytes');
    const { probe } = probeFromDurations(new Map([[waitingPath(SPOKEN_HASH), 0.5]]));

    const plan = planNarration(parsedFor(['Spoken words.']), 'example', root, probe);

    expect(plan.toMake).toBe(0);
    expect(plan.reused).toBe(1);
    expect(plan.clips[0].classification).toBe('present-waiting');
    expect(plan.clips[0].duration).toBe(0.5);
    expect(plan.clips[0].reason).toBeNull();
  });

  it('reuses from committed even when a waiting file is unmeasurable', () => {
    writeFixture('demos/example/narration/53eeefce9ed023cb.mp3', 'mp3 bytes');
    writeFixture('temp/demos/example/narration/53eeefce9ed023cb.mp3', '');
    const durations = new Map([
      [committedPath(SPOKEN_HASH), 2],
      [waitingPath(SPOKEN_HASH), 0],
    ]);
    const { calls, probe } = probeFromDurations(durations);

    const plan = planNarration(parsedFor(['Spoken words.']), 'example', root, probe);

    expect(plan.clips[0].classification).toBe('reused-from-committed');
    expect(plan.toMake).toBe(0);
    expect(calls).toEqual([committedPath(SPOKEN_HASH)]);
  });

  it('gives a different hash, classified to-make, when the text changes', () => {
    const plan = planNarration(parsedFor(['Changed words.']), 'example', root, () => null);

    expect(plan.clips[0].hash).toBe('937ffb40075703c6');
    expect(plan.clips[0].hash).not.toBe(SPOKEN_HASH);
    expect(plan.clips[0].classification).toBe('to-make');
    expect(plan.clips[0].reason).toBe('missing');
  });

  it('to-makes a Voice-only override under voiceName with the default model', () => {
    const plan = planNarration(parsedFor(['Spoken words.'], { voice: 'George' }), 'example', root, () => null);

    expect(plan.clips[0]).toEqual(expect.objectContaining({
      classification: 'to-make',
      hash: '1e4147222e8b683f',
      model: MODEL,
      voiceField: 'voiceName',
      voiceValue: 'George',
    }));
    expect(plan.clips[0].hash).not.toBe(SPOKEN_HASH);
  });

  it('to-makes a Model-only override under the snapshot voiceId with the new model', () => {
    const plan = planNarration(parsedFor(['Spoken words.'], { model: 'other_model' }), 'example', root, () => null);

    expect(plan.clips[0]).toEqual(expect.objectContaining({
      classification: 'to-make',
      hash: '7c4a21f4974a86af',
      model: 'other_model',
      voiceField: 'voiceId',
      voiceValue: VOICE_ID,
    }));
    expect(plan.clips[0].hash).not.toBe(SPOKEN_HASH);
  });

  it('to-makes a clip with both Voice and Model overrides under voiceName with the given model', () => {
    const plan = planNarration(
      parsedFor(['Spoken words.'], { voice: 'George', model: 'other_model' }),
      'example',
      root,
      () => null,
    );

    expect(plan.clips[0]).toEqual(expect.objectContaining({
      classification: 'to-make',
      hash: BOTH_OVERRIDES_HASH,
      model: 'other_model',
      voiceField: 'voiceName',
      voiceValue: 'George',
    }));
    expect(plan.clips[0].hash).not.toBe('1e4147222e8b683f');
    expect(plan.clips[0].hash).not.toBe('7c4a21f4974a86af');
    expect(plan.clips[0].hash).not.toBe(SPOKEN_HASH);
  });

  it('names the two clips of a passage split by an inner hold separately', () => {
    const parsed = parseScript('> First part. [hold 1s] Second part.\n');

    const plan = planNarration(parsed, 'example', root, () => null);

    expect(plan.clips.map((clip) => clip.text)).toEqual(['First part.', 'Second part.']);
    expect(plan.clips.map((clip) => clip.hash)).toEqual(['c9387893ad2d1791', '632f23e461393404']);
    expect(plan.fileNames).toEqual(['c9387893ad2d1791.mp3', '632f23e461393404.mp3']);
    expect(plan.toMake).toBe(2);
  });

  it('counts a repeated segment once and names no clip for an empty segment', () => {
    const parsed = {
      passages: [
        { clips: [{ text: 'Spoken words.' }, { text: '' }] },
        { clips: [{ text: 'Spoken words.' }] },
      ],
    };

    const plan = planNarration(parsed, 'example', root, () => null);

    expect(plan.clips).toHaveLength(1);
    expect(plan.clips[0].hash).toBe(SPOKEN_HASH);
    expect(plan.toMake).toBe(1);
    expect(plan.reused).toBe(0);
  });

  it('lists a waiting file the probe reports as zero as to-make unmeasurable', () => {
    writeFixture('temp/demos/example/narration/53eeefce9ed023cb.mp3', 'mp3 bytes');
    const { probe } = probeFromDurations(new Map([[waitingPath(SPOKEN_HASH), 0]]));

    const plan = planNarration(parsedFor(['Spoken words.']), 'example', root, probe);

    expect(plan.clips[0].classification).toBe('to-make');
    expect(plan.clips[0].reason).toBe('unmeasurable');
    expect(plan.clips[0].duration).toBeNull();
    expect(plan.toMake).toBe(1);
  });

  it('lists a waiting file the probe reports as durationless as to-make unmeasurable', () => {
    writeFixture('temp/demos/example/narration/53eeefce9ed023cb.mp3', 'mp3 bytes');
    const { probe } = probeFromDurations(new Map([[waitingPath(SPOKEN_HASH), null]]));

    const plan = planNarration(parsedFor(['Spoken words.']), 'example', root, probe);

    expect(plan.clips[0].classification).toBe('to-make');
    expect(plan.clips[0].reason).toBe('unmeasurable');
  });

  it('lists a committed-only unmeasurable file with nothing waiting as unmeasurable', () => {
    writeFixture('demos/example/narration/53eeefce9ed023cb.mp3', '');
    const { probe } = probeFromDurations(new Map([[committedPath(SPOKEN_HASH), null]]));

    const plan = planNarration(parsedFor(['Spoken words.']), 'example', root, probe);

    expect(plan.clips[0].classification).toBe('to-make');
    expect(plan.clips[0].reason).toBe('unmeasurable');
    expect(plan.clips[0].waitingPath).toBe(waitingPath(SPOKEN_HASH));
  });

  it('aborts classification naming ffprobe when the probe cannot run', () => {
    writeFixture('temp/demos/example/narration/53eeefce9ed023cb.mp3', 'mp3 bytes');
    const probe = () => {
      throw new Error('spawnSync ffprobe ENOENT');
    };

    expect(() => planNarration(parsedFor(['Spoken words.']), 'example', root, probe))
      .toThrowError(/ffprobe/);
  });
});

function runNarration(...args) {
  return spawnSync(process.execPath, [runner, 'demo-video', 'narration', ...args], {
    cwd: root,
    encoding: 'utf8',
    timeout: 10_000,
  });
}

function writeTwoPassageDemo() {
  writeFixture(
    'demos/example/script.md',
    ['# Example', '', '> First spoken sentence.', '', '> Second spoken sentence.', ''].join('\n'),
  );
}

function writeMeasurableMp3(relative) {
  const full = path.join(root, relative);
  mkdirSync(path.dirname(full), { recursive: true });
  const result = spawnSync('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-nostdin', '-y',
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=0.2',
    '-codec:a', 'libmp3lame', full,
  ], { encoding: 'utf8', timeout: 10_000 });
  expect(result.stderr).toBe('');
  expect(result.status).toBe(0);
}

describe.skipIf(!hasFfmpeg || !hasFfprobe)('demo-video narration through the runner', () => {
  it('prints missing blocks and a summary and exits non-zero on a first run', () => {
    writeTwoPassageDemo();

    const result = runNarration('example');

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe([
      `missing temp/demos/example/narration/${FIRST_HASH}.mp3 voiceId ${VOICE_ID} model ${MODEL}`,
      'First spoken sentence.',
      `missing temp/demos/example/narration/${SECOND_HASH}.mp3 voiceId ${VOICE_ID} model ${MODEL}`,
      'Second spoken sentence.',
      '2 clips to make, 0 reused',
      '',
    ].join('\n'));
  });

  it('prints a missing block with both Voice and Model overrides from Setup', () => {
    writeFixture(
      'demos/example/script.md',
      ['## Setup', 'Voice: George', 'Model: other_model', '', '> Spoken words.', ''].join('\n'),
    );

    const result = runNarration('example');

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe([
      `missing temp/demos/example/narration/${BOTH_OVERRIDES_HASH}.mp3 voiceName George model other_model`,
      'Spoken words.',
      '1 clips to make, 0 reused',
      '',
    ].join('\n'));
  });

  it('lists an empty waiting file as unmeasurable on a rerun', () => {
    writeTwoPassageDemo();
    writeFixture(`temp/demos/example/narration/${FIRST_HASH}.mp3`, '');

    const result = runNarration('example');

    expect(result.status).toBe(1);
    expect(result.stdout).toBe([
      `unmeasurable temp/demos/example/narration/${FIRST_HASH}.mp3 voiceId ${VOICE_ID} model ${MODEL}`,
      'First spoken sentence.',
      `missing temp/demos/example/narration/${SECOND_HASH}.mp3 voiceId ${VOICE_ID} model ${MODEL}`,
      'Second spoken sentence.',
      '2 clips to make, 0 reused',
      '',
    ].join('\n'));
  });

  it('counts one measurable waiting clip as reused and still exits non-zero', () => {
    writeTwoPassageDemo();
    writeMeasurableMp3(`temp/demos/example/narration/${FIRST_HASH}.mp3`);

    const result = runNarration('example');

    expect(result.status).toBe(1);
    expect(result.stdout).toBe([
      `missing temp/demos/example/narration/${SECOND_HASH}.mp3 voiceId ${VOICE_ID} model ${MODEL}`,
      'Second spoken sentence.',
      '1 clips to make, 1 reused',
      '',
    ].join('\n'));
  });

  it('exits zero with 0 clips to make when every clip is measurable', () => {
    writeTwoPassageDemo();
    writeMeasurableMp3(`temp/demos/example/narration/${FIRST_HASH}.mp3`);
    writeMeasurableMp3(`temp/demos/example/narration/${SECOND_HASH}.mp3`);

    const result = runNarration('example');

    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe('0 clips to make, 2 reused\n');
  });

  it('treats a path-shaped name as unknown and lists no clips', () => {
    writeFixture('secret/script.md', '# Secret\n\n> Spoken words.\n');

    const result = runNarration('../secret');

    expect(result.status).toBe(1);
    expect(result.stdout).toBe('../secret: unknown demo\n');
  });

  it('names the missing script and lists no clips', () => {
    const result = runNarration('example');

    expect(result.status).toBe(1);
    expect(result.stdout).toBe('demos/example/script.md: no such file\n');
  });

  it('prints parser problems in the script.md shape and lists no clips', () => {
    writeFixture(
      'demos/example/script.md',
      ['> Spoken words.', 'Direction under the passage.', ''].join('\n'),
    );

    const result = runNarration('example');

    expect(result.status).toBe(1);
    expect(result.stdout).toBe('script.md:2: unmarked line directly under a passage\n');
  });

  it('rejects a script with no spoken passage and lists no clips', () => {
    writeFixture('demos/example/script.md', '# Example\n\nOpen the thing.\n');

    const result = runNarration('example');

    expect(result.status).toBe(1);
    expect(result.stdout).toBe('script.md:1: no spoken passage\n');
  });

  it('reports the usage line on stderr when the name is missing', () => {
    const result = runNarration();

    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe('usage: demo-video narration <name>\n');
  });

  it('reports the usage line on stderr when an extra argument is given', () => {
    writeTwoPassageDemo();

    const result = runNarration('example', 'extra');

    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe('usage: demo-video narration <name>\n');
  });
});
