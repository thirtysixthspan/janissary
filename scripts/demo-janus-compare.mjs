// Compares the demo's authoring stills and material swatches with the reference set and the
// extracted profiles: one row per view and material, a contact sheet showing each render beside
// its reference, and a machine-readable report, all under temp/demo-janus-compare/.
//
// The manifest and profiles resolve from the working directory. The image maths lives in
// demo-janus-reference-metrics.mjs; this script only does I/O, scoring, and reporting.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { attachedBrowserFromEnv, openBrowser } from './docs-screenshots/browser.mjs';
import { parseManifest, validateManifest } from './demo-janus-reference.mjs';
import {
  PROFILE_HEIGHT,
  deltaE2000,
  dominantPeriod,
  figureMask,
  luminanceSpread,
  maskIoU,
  normalizeMask,
  srgbToLab,
} from './demo-janus-reference-metrics.mjs';

export const MANIFEST_PATH = 'demo/janus/reference/manifest.json';
export const PROFILES_PATH = 'demo/janus/reference/profiles.json';
export const PAGE_PATH = 'demo/janus/index.html';
export const OUTPUT_DIR = 'temp/demo-janus-compare';
export const CONTACT_SHEET_PATH = 'temp/demo-janus-compare/contact-sheet.png';
export const REPORT_PATH = 'temp/demo-janus-compare/report.json';

export const WEBGL_MESSAGE = 'WebGL is unavailable in the automation browser.';
const WEBGL_SENTENCE = 'This demo requires WebGL, which is unavailable in this browser.';
const LOAD_FAILURE_SENTENCE = 'This demo could not load its 3D viewer.';
const LOADING_TEXT = 'Loading 3D viewer…';

// Turnaround thresholds for the generated front, right, and back references.
export const TURNAROUND_THRESHOLDS = { front: 0.85, right: 0.8, back: 0.85 };
// Yusuf-view thresholds, scored below the chin landmark.
export const YUSUF_THRESHOLDS = { south: 0.78, 'south-east': 0.72, 'south-west': 0.72 };
// Material limits: anchor colour, luminance spread, and repeat period.
export const ANCHOR_LIMIT = 6;
export const LUMINANCE_LIMIT = 0.35;
export const PERIOD_LIMIT = 0.3;
// The three-quarter sweep runs 0 to 45 degrees in 5 degree steps toward its side.
export const YAW_STEP = 5;
export const YAW_LIMIT = 45;

// Requirement 23's period palette, matched to the swatch rows it was sampled for. Steel has
// no palette anchor, so only its close-up variation is checked.
export const ANCHORS = {
  'wool-green': '#1d4424',
  'wool-crimson': '#8a1219',
  'silk-banner': '#8a1219',
  felt: '#e2d8bb',
  'wool-brown': '#3f2a18',
  leather: '#66401f',
  brass: '#9d7526',
  wood: '#4a2c14',
  skin: '#b47846',
  hair: '#4c4a47',
  plume: '#8c2a26',
};

// The close-ups the reference set defines. In fallback mode none exist, and each is named as a
// skipped check so a missing check is never silent.
export const CLOSEUP_MATERIALS = ['wool-green', 'wool-crimson', 'wool-brown', 'silk-banner', 'felt', 'leather', 'wood', 'brass', 'steel'];

const VIEW_ORDER = ['front', 'right', 'back', 'south', 'south-east', 'south-west'];
const THREE_QUARTER_SIDES = { 'south-east': 1, 'south-west': -1 };

export class InputError extends Error {}

export function round4(value) {
  return Math.round(value * 10_000) / 10_000;
}

function hexToLab(hex) {
  const channels = [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16));
  return srgbToLab(...channels);
}

export function anchorLab(name) {
  const hex = ANCHORS[name];
  return hex === undefined ? null : hexToLab(hex);
}

// One side of a three-quarter sweep: 0, 5, ... 45 degrees toward the view's side.
export function yawSweep(name) {
  const side = THREE_QUARTER_SIDES[name];
  const yaws = [0];
  for (let step = YAW_STEP; step <= YAW_LIMIT; step += YAW_STEP) yaws.push(side * step);
  return yaws;
}

// Highest IoU wins; an exact tie goes to the smaller |yaw| so the report is deterministic.
export function bestYaw(samples) {
  let best = samples[0];
  for (const sample of samples) {
    const better = sample.iou > best.iou
      || (sample.iou === best.iou && Math.abs(sample.yaw) < Math.abs(best.yaw));
    if (better) best = sample;
  }
  return best;
}

// The first row below the chin, from landmarks normalized from the sole (0) to the finial (1).
export function chinRow(chin, height) {
  return height - Math.round(chin * height);
}

// Both masks at one normalized height, centred in a canvas as wide as the wider pair.
export function normalizePair(maskA, maskB) {
  const first = normalizeMask(maskA);
  if (first.error) throw new InputError(first.error);
  const second = normalizeMask(maskB);
  if (second.error) throw new InputError(second.error);
  const width = Math.max(first.width, second.width);
  const pairA = first.width === width ? first : normalizeMask(maskA, { width });
  const pairB = second.width === width ? second : normalizeMask(maskB, { width });
  if (pairA.error || pairB.error) throw new InputError(pairA.error ?? pairB.error);
  return [pairA, pairB];
}

export function pairIoU(maskA, maskB, fromRow = 0) {
  const [pairA, pairB] = normalizePair(maskA, maskB);
  return maskIoU(pairA, pairB, fromRow);
}

function formatRatio(ratio) {
  const percent = Math.round((ratio - 1) * 100);
  return `${percent >= 0 ? '+' : ''}${percent}%`;
}

function formatYaw(yaw) {
  return `${yaw > 0 ? '+' : ''}${yaw}°`;
}

// Scores one swatch against its anchor, its close-up's luminance spread, and its period. A
// metric whose reference is missing does not participate; the close-up's mean colour is never
// used because the anchor takes precedence.
export function scoreMaterial(name, swatch, closeup = null) {
  const anchor = anchorLab(name);
  const deltaE = anchor ? deltaE2000(anchor, swatch.meanLab) : null;
  const luminanceRatio = closeup ? swatch.stdDevLab[0] / closeup.stdDevLab[0] : null;
  const periodMm = swatch.periodPx === null ? null : (swatch.periodPx * swatch.tileCm * 10) / swatch.width;
  const referencePeriodMm = closeup && typeof closeup.periodMm === 'number' ? closeup.periodMm : null;
  const passes = [];
  if (deltaE !== null) passes.push(deltaE <= ANCHOR_LIMIT);
  if (luminanceRatio !== null) passes.push(Math.abs(luminanceRatio - 1) <= LUMINANCE_LIMIT);
  if (referencePeriodMm !== null) passes.push(periodMm !== null && Math.abs(periodMm / referencePeriodMm - 1) <= PERIOD_LIMIT);
  return {
    name,
    deltaE,
    deltaELimit: deltaE === null ? null : ANCHOR_LIMIT,
    luminanceRatio,
    periodMm,
    referencePeriodMm,
    pass: passes.every(Boolean),
  };
}

// The report copy of a material result: fixed key order, every number at four decimals.
export function roundedMaterial(result) {
  return {
    name: result.name,
    deltaE: result.deltaE === null ? null : round4(result.deltaE),
    deltaELimit: result.deltaELimit,
    luminanceRatio: result.luminanceRatio === null ? null : round4(result.luminanceRatio),
    periodMm: result.periodMm === null ? null : round4(result.periodMm),
    referencePeriodMm: result.referencePeriodMm,
    pass: result.pass,
  };
}

// The measured, limit, and detail columns for one material row.
export function materialCells(result) {
  const measured = [];
  const limits = [];
  if (result.deltaE !== null) {
    measured.push(`dE ${result.deltaE.toFixed(1)}`);
    limits.push(`dE<=${result.deltaELimit}`);
  }
  if (result.luminanceRatio !== null) {
    measured.push(`lum ${formatRatio(result.luminanceRatio)}`);
    limits.push('lum±35%');
  }
  if (result.periodMm !== null) measured.push(`period ${result.periodMm.toFixed(1)}mm`);
  if (result.referencePeriodMm !== null) {
    limits.push('period±30%');
    if (result.periodMm === null) measured.push('period -');
  }
  return {
    measured: measured.length > 0 ? measured.join(' ') : '-',
    limit: limits.length > 0 ? limits.join(' ') : '-',
    detail: result.referencePeriodMm === null ? '-' : `period ref ${result.referencePeriodMm.toFixed(1)}mm`,
  };
}

export function formatTable(rows) {
  const headers = ['check', 'measured', 'limit', 'detail', 'result'];
  const cells = rows.map((row) => [row.check, row.measured, row.limit, row.detail, row.result]);
  const widths = headers.map((header, column) => Math.max(header.length, ...cells.map((row) => row[column].length)));
  return [headers, ...cells]
    .map((row) => row.map((cell, column) => (column === row.length - 1 ? cell : cell.padEnd(widths[column]))).join('  ').trimEnd())
    .join('\n');
}

export function loadManifest(manifestPath = MANIFEST_PATH) {
  let text;
  try {
    text = fs.readFileSync(manifestPath, 'utf8');
  } catch (error) {
    throw new InputError(`${manifestPath}: ${error.code === 'ENOENT' ? 'does not exist' : error.message}`);
  }
  const parsed = parseManifest(text, manifestPath);
  if (parsed.error) throw new InputError(parsed.error);
  const validated = validateManifest(parsed.manifest, manifestPath);
  if (validated.error) throw new InputError(validated.error);
  return validated.manifest;
}

export function loadProfiles(profilesPath = PROFILES_PATH) {
  let text;
  try {
    text = fs.readFileSync(profilesPath, 'utf8');
  } catch (error) {
    throw new InputError(`${profilesPath}: ${error.code === 'ENOENT' ? 'does not exist' : error.message}`);
  }
  let profiles;
  try {
    profiles = JSON.parse(text);
  } catch (error) {
    throw new InputError(`${profilesPath}: invalid JSON (${error.message})`);
  }
  if (profiles === null || typeof profiles !== 'object' || Array.isArray(profiles)) {
    throw new InputError(`${profilesPath}: expected a JSON object`);
  }
  if (profiles.views === null || typeof profiles.views !== 'object' || Array.isArray(profiles.views)) {
    throw new InputError(`${profilesPath}: views is missing`);
  }
  if (profiles.materials === null || typeof profiles.materials !== 'object' || Array.isArray(profiles.materials)) {
    throw new InputError(`${profilesPath}: materials is missing`);
  }
  return profiles;
}

function frontViewName(manifest) {
  const views = manifest.views ?? {};
  for (const name of [manifest.frontView, 'front', 'south']) {
    if (typeof name === 'string' && Object.hasOwn(views, name)) return name;
  }
  return null;
}

export function chinFrom(manifest, profiles, profilesPath = PROFILES_PATH) {
  const name = frontViewName(manifest);
  const record = profiles.views[name];
  if (record === null || typeof record !== 'object' || Array.isArray(record)) {
    throw new InputError(`${profilesPath}: views.${name} is missing`);
  }
  const chin = record.landmarks?.chin;
  if (typeof chin !== 'number' || !(chin > 0 && chin <= 1)) {
    throw new InputError(`${profilesPath}: views.${name}.landmarks.chin is missing`);
  }
  return chin;
}

const MIME_TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
};

// Serves one directory tree on an ephemeral loopback port. Only files under root are answered,
// and only for the lifetime of one compare run.
export async function startStaticServer(root) {
  const directory = path.resolve(root);
  const server = http.createServer((request, response) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
    } catch {
      response.writeHead(400);
      response.end();
      return;
    }
    if (pathname.includes('\0')) {
      response.writeHead(400);
      response.end();
      return;
    }
    const file = path.resolve(directory, `.${pathname}`);
    if (file !== directory && !file.startsWith(`${directory}${path.sep}`)) {
      response.writeHead(403);
      response.end();
      return;
    }
    fs.readFile(file, (error, data) => {
      if (error) {
        response.writeHead(404);
        response.end();
        return;
      }
      response.writeHead(200, { 'content-type': MIME_TYPES[path.extname(file)] ?? 'application/octet-stream' });
      response.end(data);
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, origin: `http://127.0.0.1:${server.address().port}` };
}

function pageTarget(base, view, yaw) {
  const query = new URLSearchParams({ view });
  if (yaw !== undefined) query.set('yaw', String(yaw));
  return `${base}/index.html?${query.toString()}`;
}

function waitForStatus(page, timeout) {
  return page.waitForFunction((loading) => {
    const status = globalThis.document.querySelector('#status');
    if (!status) return true;
    return status.hidden || (status.textContent ?? '') !== loading;
  }, LOADING_TEXT, { timeout });
}

async function openView(page, url, label) {
  await page.goto(url);
  try {
    await waitForStatus(page, 30_000);
  } catch {
    throw new InputError(`${label}: the page neither finished loading nor reported a failure within 30 seconds`);
  }
  const text = await page.evaluate(() => globalThis.document.querySelector('#status')?.textContent ?? '');
  if (text.includes(WEBGL_SENTENCE)) throw new InputError(WEBGL_MESSAGE);
  if (text.includes(LOAD_FAILURE_SENTENCE)) throw new InputError(`${label}: ${LOAD_FAILURE_SENTENCE}`);
}

// Screenshots the still canvas with the page background omitted, so the alpha channel is the
// render mask, and decodes that PNG back inside the same page (Node has no PNG decoder).
async function captureStill(page, url, label) {
  await openView(page, url, label);
  await page.addStyleTag({ content: 'html, body { background: transparent !important; }' });
  await page.evaluate(() => new Promise((resolve) => globalThis.requestAnimationFrame(() => resolve())));
  const png = await page.locator('#viewer').screenshot({ omitBackground: true });
  const base64 = png.toString('base64');
  const alpha = await decodePng(page, base64, true);
  const mask = {
    width: alpha.width,
    height: alpha.height,
    data: Uint8Array.from(alpha.data, (value) => (value >= 128 ? 1 : 0)),
  };
  return { mask, base64 };
}

// Decodes a PNG inside the page through an Image and a 2D canvas and returns its pixels as a
// base64 RGBA buffer, or only its alpha channel when asked.
async function decodePng(page, base64, alphaOnly = false) {
  const decoded = await page.evaluate(async ([source, alpha]) => {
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
    const out = alpha ? new Uint8Array(canvas.width * canvas.height) : pixels.data;
    if (alpha) {
      for (let index = 0; index < out.length; index += 1) out[index] = pixels.data[index * 4 + 3];
    }
    let binary = '';
    const chunk = 0x80_00;
    for (let offset = 0; offset < out.length; offset += chunk) {
      binary += String.fromCodePoint(...out.subarray(offset, offset + chunk));
    }
    return { width: canvas.width, height: canvas.height, base64: btoa(binary) };
  }, [`data:image/png;base64,${base64}`, alphaOnly]);
  if (decoded.error) throw new InputError(decoded.error);
  return { width: decoded.width, height: decoded.height, data: Buffer.from(decoded.base64, 'base64') };
}

// Reads every colour swatch by its data attributes, with the full-resolution pixels for the
// metrics and a 160-pixel preview for the contact sheet.
async function readSwatches(page) {
  const entries = await page.evaluate(() => {
    const out = [];
    for (const canvas of globalThis.document.querySelectorAll('canvas[data-map="color"]')) {
      const context = canvas.getContext('2d');
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      let binary = '';
      const chunk = 0x80_00;
      for (let offset = 0; offset < pixels.data.length; offset += chunk) {
        binary += String.fromCodePoint(...pixels.data.subarray(offset, offset + chunk));
      }
      const preview = globalThis.document.createElement('canvas');
      preview.width = 160;
      preview.height = 160;
      preview.getContext('2d').drawImage(canvas, 0, 0, 160, 160);
      out.push({
        material: canvas.dataset.material,
        tileCm: Number(canvas.dataset.tileCm),
        width: pixels.width,
        height: pixels.height,
        base64: btoa(binary),
        preview: preview.toDataURL('image/png'),
      });
    }
    return out;
  });
  const swatches = new Map();
  for (const entry of entries) {
    const image = { width: entry.width, height: entry.height, data: Buffer.from(entry.base64, 'base64') };
    const stats = luminanceSpread(image);
    if (stats.error) throw new InputError(`swatches ${entry.material}: ${stats.error}`);
    const period = dominantPeriod(image);
    if (typeof period === 'object' && period !== null) throw new InputError(`swatches ${entry.material}: ${period.error}`);
    swatches.set(entry.material, {
      meanLab: stats.meanLab,
      stdDevLab: stats.stdDevLab,
      periodPx: period,
      tileCm: entry.tileCm,
      width: entry.width,
      preview: entry.preview,
    });
  }
  return swatches;
}

// The colored diff of one aligned pair: reference-only pixels red, render-only pixels blue,
// shared silhouette grey.
export function diffPixels(reference, render) {
  const [pairReference, pairRender] = normalizePair(reference, render);
  const { width, height } = pairReference;
  const data = new Uint8Array(width * height * 4);
  for (let index = 0; index < width * height; index += 1) {
    const inReference = pairReference.data[index] !== 0;
    const inRender = pairRender.data[index] !== 0;
    const offset = index * 4;
    if (inReference || inRender) {
      const colour = inReference && inRender ? [110, 110, 110] : inReference ? [220, 44, 44] : [68, 120, 235];
      data.set([...colour, 255], offset);
    }
  }
  return { width, height, data };
}

// Draws the whole sheet on one in-page canvas and returns its PNG data URL.
async function drawContactSheet(page, rows) {
  return page.evaluate(async (sheetRows) => {
    const WIDTH = 1280;
    const PADDING = 16;
    const GAP = 12;
    const LABEL_HEIGHT = 20;
    const load = (source) => new Promise((resolve, reject) => {
      const image = new globalThis.Image();
      image.addEventListener('load', () => resolve(image), { once: true });
      image.addEventListener('error', () => reject(new Error('the contact sheet could not decode an image')), { once: true });
      image.src = source;
    });
    const heights = sheetRows.map((row) => row.tileHeight + LABEL_HEIGHT + GAP);
    const canvas = globalThis.document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = PADDING * 2 + heights.reduce((sum, height) => sum + height, 0);
    const context = canvas.getContext('2d');
    context.fillStyle = '#1a1a1a';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.font = '14px monospace';
    let y = PADDING;
    for (const [index, row] of sheetRows.entries()) {
      context.fillStyle = '#ffffff';
      context.fillText(row.label, PADDING, y + 14);
      let x = PADDING;
      const top = y + LABEL_HEIGHT;
      for (const tile of row.tiles) {
        if (tile.image) {
          const image = await load(tile.image);
          const width = (image.naturalWidth * row.tileHeight) / image.naturalHeight;
          context.drawImage(image, x, top, width, row.tileHeight);
          x += width + GAP;
        } else if (tile.color) {
          context.fillStyle = tile.color;
          context.fillRect(x, top, row.tileHeight, row.tileHeight);
          x += row.tileHeight + GAP;
        } else {
          const source = globalThis.document.createElement('canvas');
          source.width = tile.pixels.width;
          source.height = tile.pixels.height;
          const image = source.getContext('2d').createImageData(tile.pixels.width, tile.pixels.height);
          const binary = atob(tile.pixels.base64);
          for (let offset = 0; offset < binary.length; offset += 1) image.data[offset] = binary.codePointAt(offset);
          source.getContext('2d').putImageData(image, 0, 0);
          const width = (tile.pixels.width * row.tileHeight) / tile.pixels.height;
          context.drawImage(source, x, top, width, row.tileHeight);
          x += width + GAP;
        }
      }
      y += heights[index];
    }
    return canvas.toDataURL('image/png');
  }, rows);
}

function referenceFile(manifest, name) {
  return path.resolve(path.dirname(MANIFEST_PATH), manifest.views[name].path);
}

function referencePath(manifest, name) {
  return path.relative(process.cwd(), referenceFile(manifest, name)).split(path.sep).join('/');
}

function fileDataUrl(file) {
  return `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`;
}

function materialLabel(result) {
  const cells = materialCells(result);
  return `${result.name}  ${cells.measured}  ${result.pass ? 'ok' : 'MISS'}`;
}

async function openSession() {
  try {
    return await openBrowser();
  } catch (error) {
    throw new InputError(`No browser to drive: ${error.message}`);
  }
}

async function compare() {
  const manifest = loadManifest();
  const profiles = loadProfiles();
  const chin = chinFrom(manifest, profiles);
  const fallback = manifest.mode === 'yusuf-fallback';
  const attached = Boolean(attachedBrowserFromEnv(process.env));
  const session = await openSession();
  const rows = [];
  const sheetRows = [];
  const report = {
    mode: manifest.mode,
    summary: { passed: 0, missed: 0, skipped: 0, result: 'pass' },
    views: [],
    materials: [],
    skipped: [],
  };
  const skip = (name, reason) => {
    rows.push({ check: name, measured: '-', limit: '-', detail: reason, result: 'skip' });
    report.skipped.push({ name, reason });
  };

  let server = null;
  try {
    const context = await session.browser.newContext({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    let base;
    if (attached) {
      const started = await startStaticServer(path.resolve(path.dirname(PAGE_PATH)));
      server = started.server;
      base = started.origin;
      console.log(`note: the attached browser refuses file: navigation, so demo/janus/ is served over ${base} instead of file://`);
    } else {
      base = pathToFileURL(path.resolve(path.dirname(PAGE_PATH))).href;
    }

    // Materials first: the swatch page needs no WebGL, so its rows are scored even when the
    // figure views cannot render.
    await openView(page, pageTarget(base, 'swatches'), 'swatches');
    const swatches = await readSwatches(page);
    for (const [name, anchor] of Object.entries(ANCHORS)) {
      if (!swatches.has(name)) throw new InputError(`swatches: the page drew no colour canvas for ${name}`);
      const result = scoreMaterial(name, swatches.get(name), profiles.materials[name] ?? null);
      report.materials.push(roundedMaterial(result));
      rows.push({ check: name, ...materialCells(result), result: result.pass ? 'ok' : 'MISS' });
      const closeup = Object.hasOwn(manifest.closeups, name)
        ? { image: fileDataUrl(path.resolve(path.dirname(MANIFEST_PATH), manifest.closeups[name].path)) }
        : null;
      sheetRows.push({
        label: materialLabel(result),
        tileHeight: 160,
        tiles: [closeup ?? { color: anchor }, { image: swatches.get(name).preview }],
      });
    }
    for (const name of CLOSEUP_MATERIALS) {
      const closeup = profiles.materials[name] ?? null;
      if (!closeup) {
        skip(`${name} close-up`, `no close-up for ${name}`);
        continue;
      }
      if (Object.hasOwn(ANCHORS, name)) continue;
      const result = scoreMaterial(name, swatches.get(name), closeup);
      report.materials.push(roundedMaterial(result));
      rows.push({ check: name, ...materialCells(result), result: result.pass ? 'ok' : 'MISS' });
    }

    // Figure views. The first still decides whether the browser can render at all; the swatch
    // rows above stay printed even if it cannot.
    const captures = new Map();
    const capture = async (yaw) => {
      if (captures.has(yaw)) return captures.get(yaw);
      const label = yaw === 0 ? 'front' : `front yaw ${formatYaw(yaw)}`;
      const captured = await captureStill(page, pageTarget(base, 'front', yaw === 0 ? undefined : yaw), label);
      captures.set(yaw, captured);
      return captured;
    };
    let front;
    try {
      front = await capture(0);
    } catch (error) {
      if (error instanceof InputError && error.message === WEBGL_MESSAGE) {
        console.log(formatTable(rows));
        throw error;
      }
      throw error;
    }

    // Turnaround rows need the generated front, right, and back references.
    for (const name of ['front', 'right', 'back']) {
      if (fallback || !Object.hasOwn(manifest.views, name)) {
        skip(name, `no generated ${name} view`);
        continue;
      }
      const yaw = name === 'front' ? 0 : name === 'right' ? 90 : 180;
      const captured = await capture(yaw);
      const reference = figureMask(await decodePng(page, fs.readFileSync(referenceFile(manifest, name)).toString('base64')));
      if (reference.error) throw new InputError(`${MANIFEST_PATH}: views.${name}.path: ${reference.error}`);
      const iou = pairIoU(reference, captured.mask);
      const threshold = TURNAROUND_THRESHOLDS[name];
      const pass = iou >= threshold;
      report.views.push({ name, reference: referencePath(manifest, name), iou: round4(iou), threshold, pass });
      rows.push({
        check: name,
        measured: `IoU ${iou.toFixed(3)}`,
        limit: `>= ${threshold.toFixed(2)}`,
        detail: '-',
        result: pass ? 'ok' : 'MISS',
      });
      sheetRows.push({
        label: `${name}  IoU ${iou.toFixed(3)}  >= ${threshold.toFixed(2)}  ${pass ? 'ok' : 'MISS'}`,
        tileHeight: 240,
        tiles: [
          { image: fileDataUrl(referenceFile(manifest, name)) },
          { image: `data:image/png;base64,${captured.base64}` },
          { pixels: packPixels(diffPixels(reference, captured.mask)) },
        ],
      });
    }

    // Yusuf rows: south scores the front capture, the three-quarter views their best sweep yaw.
    for (const [name, threshold] of Object.entries(YUSUF_THRESHOLDS)) {
      const reference = figureMask(await decodePng(page, fs.readFileSync(referenceFile(manifest, name)).toString('base64')));
      if (reference.error) throw new InputError(`${MANIFEST_PATH}: views.${name}.path: ${reference.error}`);
      let iou;
      let best = null;
      let sweep = null;
      let render;
      if (Object.hasOwn(THREE_QUARTER_SIDES, name)) {
        sweep = [];
        for (const yaw of yawSweep(name)) {
          const captured = await capture(yaw);
          sweep.push({ yaw, iou: pairIoU(reference, captured.mask, chinRow(chin, PROFILE_HEIGHT)) });
        }
        best = bestYaw(sweep);
        iou = best.iou;
        render = captures.get(best.yaw);
      } else {
        render = front;
        iou = pairIoU(reference, front.mask, chinRow(chin, PROFILE_HEIGHT));
      }
      const pass = iou >= threshold;
      const entry = { name, reference: referencePath(manifest, name), iou: round4(iou), threshold, pass };
      if (best) {
        entry.bestYaw = best.yaw;
        entry.sweep = sweep.map((sample) => ({ yaw: sample.yaw, iou: round4(sample.iou) }));
      }
      report.views.push(entry);
      rows.push({
        check: name,
        measured: `IoU ${iou.toFixed(3)}`,
        limit: `>= ${threshold.toFixed(2)}`,
        detail: best ? `best yaw ${formatYaw(best.yaw)}` : '-',
        result: pass ? 'ok' : 'MISS',
      });
      sheetRows.push({
        label: `${name}  IoU ${iou.toFixed(3)}  >= ${threshold.toFixed(2)}${best ? `  yaw ${formatYaw(best.yaw)}` : ''}  ${pass ? 'ok' : 'MISS'}`,
        tileHeight: 240,
        tiles: [
          { image: fileDataUrl(referenceFile(manifest, name)) },
          { image: `data:image/png;base64,${render.base64}` },
          { pixels: packPixels(diffPixels(reference, render.mask)) },
        ],
      });
    }

    for (const row of rows) {
      if (row.result === 'skip') continue;
      if (row.result === 'ok') report.summary.passed += 1;
      else report.summary.missed += 1;
    }
    report.summary.skipped = report.skipped.length;
    report.summary.result = report.summary.missed === 0 ? 'pass' : 'miss';
    report.views.sort((a, b) => VIEW_ORDER.indexOf(a.name) - VIEW_ORDER.indexOf(b.name));

    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    fs.writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`);
    const sheetUrl = await drawContactSheet(page, sheetRows);
    fs.writeFileSync(CONTACT_SHEET_PATH, Buffer.from(sheetUrl.split(',', 2)[1], 'base64'));

    const exitCode = report.summary.missed === 0 ? 0 : 1;
    console.log(formatTable(rows));
    console.log(`passed ${report.summary.passed}  missed ${report.summary.missed}  skipped ${report.summary.skipped}  exit ${exitCode}`);
    return exitCode;
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    await session.release();
  }
}

function packPixels(image) {
  return { width: image.width, height: image.height, base64: Buffer.from(image.data).toString('base64') };
}

const entryPoint = process.argv[1] === undefined ? null : pathToFileURL(path.resolve(process.argv[1])).href;
if (import.meta.url === entryPoint) {
  let code = 2;
  try {
    code = await compare();
  } catch (error) {
    fs.writeSync(2, `${error.message.replaceAll(/\s*\n\s*/g, ' ')}\n`);
  }
  // The attached browser's connection keeps the event loop open; the one-off script exits itself.
  process.exit(code);
}
