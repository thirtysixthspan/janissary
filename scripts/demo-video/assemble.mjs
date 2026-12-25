import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildCaptions } from './captions.mjs';
import { clipHash, SHARED_MODEL, SHARED_VOICE_ID } from './narration.mjs';
import { parseScript } from './script.mjs';

const VIDEO_WIDTH = 2560;
const VIDEO_HEIGHT = 1600;
const DURATION_TOLERANCE_MS = 100;

function defaultRun(command, args) {
  return new Promise((resolve, reject) => {
    execFile(command, args, { encoding: 'utf8' }, (error, stdout, stderr) => {
      if (error) {
        reject(Object.assign(error, { stdout: stdout ?? '', stderr: stderr ?? '' }));
        return;
      }
      resolve({ stdout: stdout ?? '', stderr: stderr ?? '' });
    });
  });
}

function oneLine(text) {
  return String(text ?? '').replaceAll(/\s+/g, ' ').trim();
}

function errorDetail(error) {
  const stderr = typeof error?.stderr === 'string' ? oneLine(error.stderr) : '';
  if (stderr !== '') return stderr;
  return oneLine(error instanceof Error ? error.message : String(error));
}

function missingTool(error, command) {
  return error?.code === 'ENOENT' ? new Error(`${command} is missing from PATH`) : null;
}

function secondsText(milliseconds) {
  return (milliseconds / 1000).toFixed(3);
}

function loadParsed(root, name, supplied) {
  if (supplied !== undefined) return supplied;
  const scriptPath = path.join(root, 'demos', name, 'script.md');
  let text;
  try {
    text = readFileSync(scriptPath, 'utf8');
  } catch (error) {
    throw new Error(`demos/${name}/script.md: ${error?.code === 'ENOENT' ? 'no such file' : 'cannot be read'}`, { cause: error });
  }
  const parsed = parseScript(text);
  const lines = parsed.problems.map((problem) => `script.md:${problem.line}: ${problem.message}`);
  if (lines.length > 0) throw new Error(lines.join('\n'));
  return parsed;
}

function readTake(outputDirectory, name) {
  const takePath = path.join(outputDirectory, 'take.json');
  let take;
  try {
    take = JSON.parse(readFileSync(takePath, 'utf8'));
  } catch {
    throw new Error(`temp/demos/${name}/take.json: cannot be read`);
  }
  if (take === null || typeof take !== 'object' || Array.isArray(take)) {
    throw new Error(`temp/demos/${name}/take.json: invalid take`);
  }
  if ('error' in take) {
    const detail = typeof take.error === 'string' ? oneLine(take.error) : '';
    throw new Error(`temp/demos/${name}/take.json: recording failed${detail ? `: ${detail}` : ''}`);
  }
  if (!Number.isFinite(take.start) || !Number.isFinite(take.end) || take.end <= take.start) {
    throw new Error(`temp/demos/${name}/take.json: no usable start and end`);
  }
  if (!Array.isArray(take.frames) || take.frames.length === 0) {
    throw new Error(`temp/demos/${name}/take.json: no frames`);
  }
  const frames = take.frames.map((frame, index) => {
    if (typeof frame?.file !== 'string' || path.basename(frame.file) !== frame.file) {
      throw new Error(`temp/demos/${name}/take.json: frame ${index + 1} is not a frame file name`);
    }
    if (!Number.isFinite(frame.timestamp)) {
      throw new TypeError(`temp/demos/${name}/take.json: frame ${index + 1} has no timestamp`);
    }
    return { file: frame.file, timestamp: frame.timestamp };
  });
  return { start: take.start, end: take.end, clips: Array.isArray(take.clips) ? take.clips : [], frames };
}

function clipTexts(parsed) {
  const texts = [];
  const passages = parsed?.passages ?? [];
  for (const passage of passages) {
    const clips = passage?.clips ?? [];
    for (const clip of clips) {
      const text = typeof clip === 'string' ? clip : clip?.text;
      if (typeof text === 'string' && text !== '') texts.push(text);
    }
  }
  return texts;
}

async function measureClip(run, filePath) {
  let result;
  try {
    result = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath]);
  } catch (error) {
    const missing = missingTool(error, 'ffprobe');
    if (missing !== null) throw missing;
    return null;
  }
  const stdout = typeof result?.stdout === 'string' ? result.stdout : '';
  for (const line of stdout.split('\n')) {
    const seconds = Number(line.trim());
    if (line.trim() !== '' && Number.isFinite(seconds) && seconds > 0) return Math.round(seconds * 1000);
  }
  return null;
}

async function resolveClips({ name, parsed, offsets, root, run }) {
  const texts = clipTexts(parsed);
  if (offsets.length === 0) {
    throw new Error(`take has no clips: script has ${texts.length} clips and take has 0 clip offsets`);
  }
  if (texts.length !== offsets.length) {
    throw new Error(`clip count mismatch: script has ${texts.length} clips but take has ${offsets.length} clip offsets`);
  }
  const voiceValue = typeof parsed?.voice === 'string' && parsed.voice !== '' ? parsed.voice : SHARED_VOICE_ID;
  const model = typeof parsed?.model === 'string' && parsed.model !== '' ? parsed.model : SHARED_MODEL;
  const distinct = new Map();
  const entries = [];
  for (const [index, text] of texts.entries()) {
    const startMs = offsets[index];
    if (!Number.isFinite(startMs)) throw new Error(`take.json clip offset ${index + 1} is not a number`);
    const hash = clipHash(voiceValue, model, text);
    let record = distinct.get(hash);
    if (record === undefined) {
      const fileName = `${hash}.mp3`;
      const committedPath = path.join(root, 'demos', name, 'narration', fileName);
      const waitingPath = path.join(root, 'temp', 'demos', name, 'narration', fileName);
      record = null;
      if (existsSync(committedPath)) {
        const durationMs = await measureClip(run, committedPath);
        if (durationMs !== null) record = { fileName, path: committedPath, durationMs };
      }
      if (record === null && existsSync(waitingPath)) {
        const durationMs = await measureClip(run, waitingPath);
        if (durationMs !== null) record = { fileName, path: waitingPath, durationMs };
      }
      if (record === null && !existsSync(committedPath) && !existsSync(waitingPath)) {
        throw new Error(`narration clip ${fileName} is missing from demos/${name}/narration/ and temp/demos/${name}/narration/`);
      }
      if (record === null) throw new Error(`narration clip ${fileName} has no measurable duration`);
      distinct.set(hash, record);
    }
    entries.push({ text, startMs, durationMs: record.durationMs, fileName: record.fileName, path: record.path });
  }
  return entries;
}

function frameSegments(frames, start, durationMs) {
  const relative = frames
    .toSorted((left, right) => left.timestamp - right.timestamp)
    .map((frame) => ({ file: frame.file, at: frame.timestamp - start }));
  let firstKept = 0;
  for (const [index, frame] of relative.entries()) {
    if (frame.at <= 0) firstKept = index;
  }
  const eligible = relative.slice(firstKept);
  const segments = [];
  for (const [index, frame] of eligible.entries()) {
    const segmentStart = index === 0 ? 0 : frame.at;
    if (segmentStart >= durationMs) continue;
    const nextAt = eligible[index + 1]?.at;
    const segmentEnd = nextAt === undefined ? durationMs : Math.min(nextAt, durationMs);
    if (segmentEnd > segmentStart) segments.push({ file: frame.file, durationMs: segmentEnd - segmentStart });
  }
  return segments;
}

function concatFileLine(file) {
  return `file '${file.replaceAll("'", String.raw`'\''`)}'`;
}

function concatListText(segments) {
  const lines = [];
  for (const segment of segments) {
    lines.push(concatFileLine(segment.file), `duration ${secondsText(segment.durationMs)}`);
  }
  const last = segments.at(-1);
  if (last !== undefined) lines.push(concatFileLine(last.file));
  return `${lines.join('\n')}\n`;
}

function encodeArgs({ captionsPath, clipEntries, concatPath, durationMs, outputPath }) {
  const args = ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-f', 'concat', '-safe', '0', '-i', concatPath];
  for (const entry of clipEntries) args.push('-i', entry.path);
  const captionsInput = clipEntries.length + 1;
  args.push('-i', captionsPath);
  const duration = secondsText(durationMs);
  const filters = [`[0:v]fps=30:round=down,trim=end=${duration},setpts=PTS-STARTPTS,format=yuv420p[vout]`];
  const audioLabels = [];
  for (const [index, entry] of clipEntries.entries()) {
    filters.push(`[${index + 1}:a]adelay=${Math.round(entry.startMs)}[a${index}]`);
    audioLabels.push(`[a${index}]`);
  }
  filters.push(`${audioLabels.join('')}amix=inputs=${clipEntries.length}:normalize=0,apad,atrim=0:${duration}[aout]`);
  args.push(
    '-filter_complex', filters.join(';'),
    '-map', '[vout]', '-map', '[aout]', '-map', `${captionsInput}:0`,
    '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-c:s', 'mov_text', '-disposition:s:0', 'none',
    '-movflags', '+faststart', outputPath,
  );
  return args;
}

async function probeOutput(run, outputPath) {
  const args = ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height,duration', '-show_entries', 'format=duration', '-of', 'json', outputPath];
  let result;
  try {
    result = await run('ffprobe', args);
  } catch (error) {
    const missing = missingTool(error, 'ffprobe');
    if (missing !== null) throw missing;
    throw new Error(`assemble self-check failed: ffprobe could not probe the output (${errorDetail(error)})`, { cause: error });
  }
  try {
    return JSON.parse(typeof result?.stdout === 'string' ? result.stdout : '');
  } catch {
    throw new Error('assemble self-check failed: ffprobe output is not JSON');
  }
}

function validateProbe(probed, durationMs) {
  const fail = (message) => {
    throw new Error(`assemble self-check failed: ${message}`);
  };
  const streams = Array.isArray(probed?.streams) ? probed.streams : [];
  const byType = (type) => streams.filter((stream) => stream?.codec_type === type);
  const videos = byType('video');
  if (videos.length !== 1) fail(`expected exactly one video stream, found ${videos.length}`);
  if (videos[0].codec_name !== 'h264') fail(`video stream codec is ${videos[0].codec_name ?? 'missing'}, expected h264`);
  if (Number(videos[0].width) !== VIDEO_WIDTH || Number(videos[0].height) !== VIDEO_HEIGHT) {
    fail(`video stream is ${videos[0].width ?? 'missing'}x${videos[0].height ?? 'missing'}, expected ${VIDEO_WIDTH}x${VIDEO_HEIGHT}`);
  }
  const audios = byType('audio');
  if (audios.length !== 1) fail(`expected exactly one audio stream, found ${audios.length}`);
  if (audios[0].codec_name !== 'aac') fail(`audio stream codec is ${audios[0].codec_name ?? 'missing'}, expected aac`);
  const subtitles = byType('subtitle');
  if (subtitles.length !== 1) fail(`expected exactly one subtitle stream, found ${subtitles.length}`);
  if (subtitles[0].codec_name !== 'mov_text') fail(`subtitle stream codec is ${subtitles[0].codec_name ?? 'missing'}, expected mov_text`);
  const streamDuration = (stream, label) => {
    const seconds = Number(stream?.duration);
    if (!Number.isFinite(seconds) || seconds <= 0) fail(`${label} stream has no duration`);
    return Math.round(seconds * 1000);
  };
  const pictureMs = streamDuration(videos[0], 'video');
  const soundMs = streamDuration(audios[0], 'audio');
  if (Math.abs(pictureMs - durationMs) > DURATION_TOLERANCE_MS) {
    fail(`video duration ${pictureMs} ms is more than 100 ms from the take duration ${durationMs} ms`);
  }
  if (Math.abs(soundMs - durationMs) > DURATION_TOLERANCE_MS) {
    fail(`audio duration ${soundMs} ms is more than 100 ms from the take duration ${durationMs} ms`);
  }
  if (Math.abs(pictureMs - soundMs) > DURATION_TOLERANCE_MS) {
    fail(`video and audio durations differ by more than 100 ms (${pictureMs} ms and ${soundMs} ms)`);
  }
}

export async function assembleDemo({ name, root, run = defaultRun, parsed: suppliedParsed } = {}) {
  if (typeof name !== 'string' || name === '') throw new Error('assemble needs a demo name');
  if (typeof root !== 'string' || root === '') throw new Error('assemble needs a workspace root');
  const workspaceRoot = path.resolve(root);
  const outputDirectory = path.join(workspaceRoot, 'temp', 'demos', name);
  const parsed = loadParsed(workspaceRoot, name, suppliedParsed);
  const take = readTake(outputDirectory, name);
  const durationMs = Math.round(take.end - take.start);
  const clipEntries = await resolveClips({ name, offsets: take.clips, parsed, root: workspaceRoot, run });
  mkdirSync(outputDirectory, { recursive: true });
  const captionsPath = path.join(outputDirectory, 'captions.vtt');
  writeFileSync(captionsPath, buildCaptions(clipEntries));
  const concatPath = path.join(outputDirectory, 'concat.txt');
  writeFileSync(concatPath, concatListText(frameSegments(take.frames, take.start, durationMs)));
  const outputPath = path.join(outputDirectory, `${name}.mp4`);
  try {
    await run('ffmpeg', encodeArgs({ captionsPath, clipEntries, concatPath, durationMs, outputPath }));
  } catch (error) {
    const missing = missingTool(error, 'ffmpeg');
    if (missing !== null) throw missing;
    throw new Error(`ffmpeg encode failed: ${errorDetail(error) || 'ffmpeg failed'}`, { cause: error });
  }
  validateProbe(await probeOutput(run, outputPath), durationMs);
  for (const frame of take.frames) rmSync(path.join(outputDirectory, frame.file), { force: true });
  return { name, outputPath, captionsPath, concatPath, durationMs, frameCount: take.frames.length };
}
