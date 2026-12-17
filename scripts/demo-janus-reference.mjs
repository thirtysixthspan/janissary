// Extracts silhouette profiles and material statistics from the reference set into
// demo/janus/reference/profiles.json. The manifest and the output path resolve from the
// working directory; the image maths lives in demo-janus-reference-metrics.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { openBrowser } from './docs-screenshots/browser.mjs';
import {
  dominantPeriod,
  figureMask,
  luminanceSpread,
  maskBounds,
  normalizeMask,
  sampleExtents,
} from './demo-janus-reference-metrics.mjs';

export const MANIFEST_PATH = 'demo/janus/reference/manifest.json';
export const PROFILES_PATH = 'demo/janus/reference/profiles.json';
const GENERATED_SKIP_LINE = 'yusuf-fallback: generated front, right, and back views and material close-ups skipped';

export function parseManifest(text, manifestPath = MANIFEST_PATH) {
  let manifest;
  try {
    manifest = JSON.parse(text);
  } catch (error) {
    return { error: `${manifestPath}: invalid JSON (${error.message})` };
  }
  if (manifest === null || typeof manifest !== 'object' || Array.isArray(manifest)) {
    return { error: `${manifestPath}: expected a JSON object` };
  }
  return { manifest };
}

function validatePathEntry(entry, field, manifestPath) {
  if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return `${field} is not an object`;
  if (!Object.hasOwn(entry, 'path')) return `${field}.path is missing`;
  if (typeof entry.path !== 'string' || entry.path === '') return `${field}.path must be a non-empty string`;
  if (!fs.existsSync(path.resolve(path.dirname(manifestPath), entry.path))) {
    return `${field}.path ${JSON.stringify(entry.path)} does not exist`;
  }
  return null;
}

function frontViewName(manifest) {
  const views = manifest.views ?? {};
  for (const name of [manifest.frontView, 'front', 'south']) {
    if (typeof name === 'string' && Object.hasOwn(views, name)) return name;
  }
  return null;
}

export function validateManifest(manifest, manifestPath = MANIFEST_PATH) {
  if (manifest === null || typeof manifest !== 'object' || Array.isArray(manifest)) {
    return { error: `${manifestPath}: expected a JSON object` };
  }
  if (!Object.hasOwn(manifest, 'mode')) return { error: `${manifestPath}: mode is missing` };
  if (manifest.mode !== 'generated' && manifest.mode !== 'yusuf-fallback') {
    return { error: `${manifestPath}: mode ${JSON.stringify(manifest.mode)} is not "generated" or "yusuf-fallback"` };
  }
  if (manifest.views === null || typeof manifest.views !== 'object' || Array.isArray(manifest.views) || Object.keys(manifest.views).length === 0) {
    return { error: `${manifestPath}: views is missing or empty` };
  }
  for (const [name, view] of Object.entries(manifest.views)) {
    const error = validatePathEntry(view, `${manifestPath}: views.${name}`, manifestPath);
    if (error) return { error };
  }
  if (!frontViewName(manifest)) return { error: `${manifestPath}: views has no front view` };
  if (manifest.landmarks === null || typeof manifest.landmarks !== 'object' || Array.isArray(manifest.landmarks)) {
    return { error: `${manifestPath}: landmarks is missing` };
  }
  for (const [name, value] of Object.entries(manifest.landmarks)) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return { error: `${manifestPath}: landmarks.${name} is not a number` };
    }
  }
  if (manifest.closeups === undefined) return { error: `${manifestPath}: closeups is missing` };
  if (manifest.closeups === null || typeof manifest.closeups !== 'object' || Array.isArray(manifest.closeups)) {
    return { error: `${manifestPath}: closeups must be an object` };
  }
  for (const [name, closeup] of Object.entries(manifest.closeups)) {
    const error = validatePathEntry(closeup, `${manifestPath}: closeups.${name}`, manifestPath);
    if (error) return { error };
    if (!Object.hasOwn(closeup, 'fieldCm')) return { error: `${manifestPath}: closeups.${name}.fieldCm is missing` };
    if (typeof closeup.fieldCm !== 'number' || closeup.fieldCm <= 0) {
      return { error: `${manifestPath}: closeups.${name}.fieldCm must be a positive number` };
    }
  }
  return { manifest };
}

export function sortAndRound(value) {
  if (Array.isArray(value)) return value.map((item) => sortAndRound(item));
  if (value !== null && typeof value === 'object') {
    const sorted = {};
    const keys = Object.keys(value).toSorted((a, b) => a.localeCompare(b));
    for (const key of keys) sorted[key] = sortAndRound(value[key]);
    return sorted;
  }
  if (typeof value === 'number') return Math.round(value * 10_000) / 10_000;
  return value;
}

async function decodeImage(page, file) {
  const dataUrl = `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`;
  const decoded = await page.evaluate(async (source) => {
    const image = new globalThis.Image();
    const loaded = await new Promise((resolve) => {
      image.addEventListener('load', () => resolve(true), { once: true });
      image.addEventListener('error', () => resolve(false), { once: true });
      image.src = source;
    });
    if (!loaded) return { error: 'the browser could not decode it' };
    const canvas = globalThis.document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    let binary = '';
    const chunk = 0x80_00;
    for (let offset = 0; offset < pixels.data.length; offset += chunk) {
      binary += String.fromCodePoint(...pixels.data.subarray(offset, offset + chunk));
    }
    return { width: pixels.width, height: pixels.height, base64: btoa(binary) };
  }, dataUrl);
  if (decoded.error) throw new Error(decoded.error);
  return { width: decoded.width, height: decoded.height, data: Buffer.from(decoded.base64, 'base64') };
}

function viewRecord(manifest, name, image) {
  const mask = figureMask(image);
  if (mask.error) {
    throw new Error(`${MANIFEST_PATH}: views.${name}.path ${JSON.stringify(manifest.views[name].path)}: ${mask.error}`);
  }
  const record = { samples: sampleExtents(normalizeMask(mask, { bounds: maskBounds(mask) })) };
  if (name === frontViewName(manifest)) record.landmarks = manifest.landmarks;
  return record;
}

function materialRecord(closeup, image) {
  const stats = luminanceSpread(image);
  if (stats.error) throw new Error(`${MANIFEST_PATH}: closeups ${JSON.stringify(closeup.path)}: ${stats.error}`);
  const lag = dominantPeriod(image);
  if (typeof lag === 'object' && lag !== null) throw new Error(`${MANIFEST_PATH}: closeups ${JSON.stringify(closeup.path)}: ${lag.error}`);
  return {
    meanLab: stats.meanLab,
    stdDevLab: stats.stdDevLab,
    periodMm: lag === null ? null : (lag * closeup.fieldCm * 10) / image.width,
  };
}

function imageLabel(manifest, job) {
  return job.kind === 'view'
    ? `views.${job.name}.path ${JSON.stringify(manifest.views[job.name].path)}`
    : `closeups ${JSON.stringify(job.closeup.path)}`;
}

export async function decodeImages(manifest, jobs, decode) {
  const images = new Map();
  for (const job of jobs) {
    if (images.has(job.file)) continue;
    try {
      images.set(job.file, await decode(job.file));
    } catch (error) {
      throw new Error(`${MANIFEST_PATH}: ${imageLabel(manifest, job)}: ${error.message}`, { cause: error });
    }
  }
  return images;
}

async function extractProfiles(manifest) {
  const jobs = Object.entries(manifest.views).map(([name, view]) => ({
    file: path.resolve(path.dirname(MANIFEST_PATH), view.path),
    kind: 'view',
    name,
  }));
  if (manifest.mode !== 'yusuf-fallback') {
    for (const [name, closeup] of Object.entries(manifest.closeups)) {
      jobs.push({ closeup, file: path.resolve(path.dirname(MANIFEST_PATH), closeup.path), kind: 'closeup', name });
    }
  }
  let session;
  try {
    session = await openBrowser();
  } catch (error) {
    throw new Error(`No browser to drive: ${error.message}`, { cause: error });
  }
  try {
    const page = await session.browser.newPage();
    const images = await decodeImages(manifest, jobs, (file) => decodeImage(page, file));
    const views = {};
    const materials = {};
    for (const job of jobs) {
      if (job.kind === 'view') views[job.name] = viewRecord(manifest, job.name, images.get(job.file));
      else materials[job.name] = materialRecord(job.closeup, images.get(job.file));
    }
    return { mode: manifest.mode, views, materials };
  } finally {
    await session.release();
  }
}

async function main() {
  let text;
  try {
    text = fs.readFileSync(MANIFEST_PATH, 'utf8');
  } catch (error) {
    throw new Error(`${MANIFEST_PATH}: ${error.code === 'ENOENT' ? 'does not exist' : error.message}`, { cause: error });
  }
  const parsed = parseManifest(text);
  if (parsed.error) throw new Error(parsed.error);
  const validated = validateManifest(parsed.manifest);
  if (validated.error) throw new Error(validated.error);
  const profiles = sortAndRound(await extractProfiles(validated.manifest));
  fs.writeFileSync(PROFILES_PATH, `${JSON.stringify(profiles, null, 2)}\n`);
  return validated.manifest.mode === 'yusuf-fallback' ? GENERATED_SKIP_LINE : null;
}

const entryPoint = process.argv[1] === undefined ? null : pathToFileURL(path.resolve(process.argv[1])).href;
if (import.meta.url === entryPoint) {
  let code = 0;
  try {
    const line = await main();
    if (line) fs.writeSync(1, `${line}\n`);
  } catch (error) {
    fs.writeSync(2, `${error.message.replaceAll(/\s*\n\s*/g, ' ')}\n`);
    code = 1;
  }
  // The attached browser's connection has no release that keeps the browser
  // alive, so it keeps the event loop open; the one-off script exits itself.
  process.exit(code);
}
