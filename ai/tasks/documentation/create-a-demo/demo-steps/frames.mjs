import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';

const CUE_TIME = /^(?:(\d+):)?(\d{2}):(\d{2}\.\d{3}) --> (?:(\d+):)?(\d{2}):(\d{2}\.\d{3})/;
// Stays inside the caption, so a cut at its edge doesn't show the neighboring moment.
const EDGE_SECONDS = 0.05;

const seconds = (hours, minutes, rest) => Number(hours ?? 0) * 3600 + Number(minutes) * 60 + Number(rest);

export function parseCaptions(text) {
  const cues = [];
  for (const block of text.replaceAll('\r\n', '\n').split(/\n{2,}/)) {
    const lines = block.split('\n');
    const at = lines.findIndex((line) => CUE_TIME.test(line));
    if (at === -1) continue;
    const match = CUE_TIME.exec(lines[at]);
    cues.push({
      start: seconds(match[1], match[2], match[3]),
      end: seconds(match[4], match[5], match[6]),
      text: lines.slice(at + 1).join(' ').trim(),
    });
  }
  return cues;
}

function runTool(run, tool, args, failure) {
  const result = run(tool, args);
  if (result.error?.code === 'ENOENT') throw new Error(`${tool} is not installed`);
  if (result.status !== 0) throw new Error(`${failure}: ${result.stderr.trim().split('\n').at(-1)}`);
  return result.stdout;
}

function videoPath(root, name) {
  const file = path.join(root, 'temp', 'demos', name, `${name}.mp4`);
  if (!existsSync(file)) throw new Error(`temp/demos/${name}/${name}.mp4: no such file`);
  return file;
}

export function videoSeconds(root, name, run) {
  const output = runTool(run, 'ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', videoPath(root, name)], 'Can\'t read the video length');
  const length = Number(output.trim());
  if (!Number.isFinite(length) || length <= 0) throw new Error('Can\'t read the video length');
  return length;
}

// One picture per caption: the screen as the line starts on the left, and as it ends on the right.
export function cutReviewFrames({ root, name, run }) {
  const video = videoPath(root, name);
  const captionsPath = path.join(root, 'temp', 'demos', name, 'captions.vtt');
  if (!existsSync(captionsPath)) throw new Error(`temp/demos/${name}/captions.vtt: no such file`);
  const cues = parseCaptions(readFileSync(captionsPath, 'utf8'));
  if (cues.length === 0) throw new Error(`temp/demos/${name}/captions.vtt: no captions`);
  const directory = path.join(root, 'temp', 'create-a-demo', name, 'review');
  rmSync(directory, { recursive: true, force: true });
  mkdirSync(directory, { recursive: true });
  return cues.map((cue, index) => {
    const file = `line-${String(index + 1).padStart(2, '0')}.jpg`;
    const from = cue.start + EDGE_SECONDS;
    const to = Math.max(from, cue.end - EDGE_SECONDS);
    runTool(run, 'ffmpeg', [
      '-v', 'error', '-y', '-ss', from.toFixed(3), '-i', video, '-ss', to.toFixed(3), '-i', video,
      '-filter_complex', '[0:v]scale=960:-2[a];[1:v]scale=960:-2[b];[a][b]hstack[out]', '-map', '[out]',
      '-frames:v', '1', '-q:v', '3', path.join(directory, file),
    ], `Can't cut ${file}`);
    return { ...cue, file };
  });
}

export function cutStills({ root, name, at, run }) {
  const video = videoPath(root, name);
  const length = videoSeconds(root, name, run);
  if (at < 0 || at >= length) throw new Error(`${at} is outside the video, which is ${length.toFixed(1)} seconds long`);
  const directory = path.join(root, 'temp', 'create-a-demo', name);
  mkdirSync(directory, { recursive: true });
  const cuts = [
    // The site shows stills at 16:10, the shape of the take.
    { file: `${name}.jpg`, filter: 'scale=2560:1600' },
    // YouTube wants 16:9, so the bottom is cut off and the tab strip stays.
    { file: `${name}-youtube.jpg`, filter: 'crop=iw:iw*9/16:0:0,scale=1920:1080' },
  ];
  for (const { file, filter } of cuts) {
    const output = path.join(directory, file);
    rmSync(output, { force: true });
    runTool(run, 'ffmpeg', ['-v', 'error', '-y', '-ss', String(at), '-i', video, '-vf', filter, '-frames:v', '1', '-q:v', '2', output], `Can't cut ${file}`);
    if (!existsSync(output)) throw new Error(`Can't cut ${file}: the video has no frame at ${at}`);
  }
  return cuts.map(({ file }) => file);
}
