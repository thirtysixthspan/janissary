import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';

export const SHARED_VOICE_ID = 'JBFqnCBsd6RMkjVDRZzb';
export const SHARED_MODEL = 'eleven_multilingual_v2';

const FFPROBE_TIMEOUT_MS = 10_000;

export function probeWithFfprobe(filePath) {
  const result = spawnSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
    { encoding: 'utf8', timeout: FFPROBE_TIMEOUT_MS },
  );
  if (result.error) {
    throw new Error(`ffprobe could not be run: ${result.error.message}`);
  }
  if (result.status !== 0) return null;
  for (const line of result.stdout.split('\n')) {
    const duration = Number(line.trim());
    if (line.trim() !== '' && Number.isFinite(duration)) return duration;
  }
  return null;
}

export function clipHash(voiceValue, model, text) {
  return createHash('sha256')
    .update(`${voiceValue}\0${model}\0${text}`, 'utf8')
    .digest('hex')
    .slice(0, 16);
}

function measurableDuration(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

export function clipTexts(parsed) {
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

export function resolveVoiceModel(parsed) {
  const voice = typeof parsed?.voice === 'string' && parsed.voice !== '' ? parsed.voice : null;
  return {
    model: typeof parsed?.model === 'string' && parsed.model !== '' ? parsed.model : SHARED_MODEL,
    voiceField: voice === null ? 'voiceId' : 'voiceName',
    voiceValue: voice ?? SHARED_VOICE_ID,
  };
}

export function planNarration(parsed, name, root, probeDuration = probeWithFfprobe) {
  const workspaceRoot = path.resolve(root);
  const { model, voiceField, voiceValue } = resolveVoiceModel(parsed);
  const distinct = new Map();
  for (const text of clipTexts(parsed)) {
    const hash = clipHash(voiceValue, model, text);
    if (!distinct.has(hash)) distinct.set(hash, text);
  }

  const probe = (filePath) => {
    let measured;
    try {
      measured = probeDuration(filePath);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(`ffprobe could not be run: ${detail}`, { cause: error });
    }
    return measurableDuration(measured);
  };

  const clips = [];
  for (const [hash, text] of distinct) {
    const fileName = `${hash}.mp3`;
    const committedPath = path.join(workspaceRoot, 'demos', name, 'narration', fileName);
    const waitingPath = path.join(workspaceRoot, 'temp', 'demos', name, 'narration', fileName);
    const committedExists = existsSync(committedPath);
    const waitingExists = existsSync(waitingPath);
    let classification = 'to-make';
    let duration = probe(committedPath);
    if (duration !== null) classification = 'reused-from-committed';
    if (classification === 'to-make') {
      duration = probe(waitingPath);
      if (duration !== null) classification = 'present-waiting';
    }
    clips.push({
      classification,
      committedPath,
      duration: classification === 'to-make' ? null : duration,
      fileName,
      hash,
      model,
      reason: classification === 'to-make' ? (committedExists || waitingExists ? 'unmeasurable' : 'missing') : null,
      text,
      voiceField,
      voiceValue,
      waitingPath,
    });
  }

  return {
    clips,
    fileNames: clips.map((clip) => clip.fileName),
    reused: clips.filter((clip) => clip.classification !== 'to-make').length,
    toMake: clips.filter((clip) => clip.classification === 'to-make').length,
  };
}
