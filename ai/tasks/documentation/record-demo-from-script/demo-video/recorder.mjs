/* global document, window */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { openSession as defaultOpenSession, readAppUrl as defaultReadAppUrl } from './session.mjs';
import { createFrameThinner } from './timelapse.mjs';
import { createTimeline } from './timeline.mjs';

const WIDTH_TIMEOUT_MS = 15_000;
const INSPECT_HELPERS = 'scripts/e2e/inspect.mjs';

function oneLine(text) {
  return String(text).replaceAll(/\s+/g, ' ').trim();
}

function clipText(clip) {
  return typeof clip === 'string' ? clip : clip?.text;
}

function expandDurations(passages, distinctClips) {
  const byText = new Map();
  const distinct = distinctClips ?? [];
  for (const clip of distinct) {
    const text = clipText(clip);
    if (typeof text === 'string' && text !== '' && !byText.has(text)) byText.set(text, clip);
  }
  const durations = [];
  const allPassages = passages ?? [];
  for (const passage of allPassages) {
    const passageClips = passage?.clips ?? [];
    for (const clip of passageClips) {
      const text = clipText(clip);
      const record = byText.get(text);
      if (record === undefined) throw new Error(`no narration clip for passage text: ${text}`);
      const seconds = record.duration;
      if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
        throw new Error(`narration clip ${record.fileName ?? text} has no measured duration`);
      }
      durations.push(seconds * 1000);
    }
  }
  return durations;
}

function resolveAddress(logPath, urlAddress, readAppUrlImpl) {
  const hasLog = logPath !== undefined;
  const hasUrl = urlAddress !== undefined;
  if (hasLog === hasUrl) throw new Error('record needs exactly one of --log <server log> or --url <address>');
  const address = hasLog ? readAppUrlImpl(logPath) : urlAddress;
  let parsed;
  try {
    parsed = new URL(address);
  } catch {
    throw new Error('record address must be on 127.0.0.1 or localhost');
  }
  if (parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost') {
    throw new Error('record address must be on 127.0.0.1 or localhost');
  }
  return { address, hasLog };
}

// The helpers read the Janissary UI's own markup, so they come from the checkout being recorded.
async function loadInspectHelpers(projectRoot) {
  const helpersPath = path.join(projectRoot, INSPECT_HELPERS);
  if (!existsSync(helpersPath)) {
    throw new Error(`${INSPECT_HELPERS}: no such file; --log records a Janissary checkout, use --url for any other app`);
  }
  return await import(pathToFileURL(helpersPath).href);
}

async function setViewportMeta(page) {
  await page.evaluate(() => {
    let meta = document.querySelector('meta[name="viewport"]');
    if (meta === null) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'viewport');
      document.head.append(meta);
    }
    meta.setAttribute('content', 'width=1280');
  });
}

async function waitForRecordWidth(page) {
  try {
    await page.waitForFunction(() => window.innerWidth === 1280, undefined, { timeout: WIDTH_TIMEOUT_MS });
  } catch (error) {
    throw new Error('recording page never reported an inner width of 1280', { cause: error });
  }
}

function asError(error) {
  return error instanceof Error ? error : new Error(String(error));
}

export async function recordTake({
  outputDirectory,
  passages,
  clips,
  driverPath,
  logPath,
  url,
  projectRoot = process.cwd(),
  openSession: openSessionImpl = defaultOpenSession,
  readAppUrl: readAppUrlImpl = defaultReadAppUrl,
  clock,
} = {}) {
  const { address, hasLog } = resolveAddress(logPath, url, readAppUrlImpl);
  const inspectHelpers = hasLog ? await loadInspectHelpers(projectRoot) : {};
  const timeline = createTimeline(passages, expandDurations(passages, clips), clock);
  const readNow = () => (clock ? clock.now() : Date.now());
  let session;
  try {
    session = await openSessionImpl({
      appUrl: address,
      viewport: { width: 2560, height: 1600 },
      contextOptions: { isMobile: true },
      ready: hasLog ? undefined : { load: 'load' },
    });
    const page = session.page;
    await setViewportMeta(page);
    await waitForRecordWidth(page);
    const driverModule = await import(driverPath);
    if (typeof driverModule.default !== 'function') {
      throw new TypeError(`driver ${driverPath} has no function default export`);
    }
    await page.screencast.showActions({
      cursor: 'pointer',
      style: {
        point: 'width: 20px; height: 20px; border-radius: 50%; background: red',
        title: 'display: none',
      },
    });
    mkdirSync(outputDirectory, { recursive: true });
    const frames = [];
    let frameFailure = null;
    let frameChain = Promise.resolve();
    let frameNumber = 0;
    const writeFrame = (frame) => {
      frameNumber += 1;
      const file = `frame-${String(frameNumber).padStart(4, '0')}.jpg`;
      const previous = frameChain;
      frameChain = (async () => {
        await previous;
        if (frameFailure !== null) return;
        try {
          writeFileSync(path.join(outputDirectory, file), frame.data);
          frames.push({ file, timestamp: frame.timestamp });
        } catch (error) {
          frameFailure ??= asError(error);
        }
      })();
      return frameChain;
    };
    const thinner = createFrameThinner(writeFrame);
    const timelapse = (seconds, action) => timeline.timelapse(seconds, action, { onStart: thinner.start, onStop: thinner.stop });
    await page.screencast.start({ size: { width: 2560, height: 1600 }, quality: 90, onFrame: thinner.frame });
    let failure = null;
    let finished = null;
    try {
      await driverModule.default({ page, say: timeline.say, hold: timeline.hold, timelapse, ...inspectHelpers });
      finished = timeline.finish();
    } catch (error) {
      failure = asError(error);
    }
    try {
      await page.screencast.stop();
    } catch (error) {
      failure ??= asError(error);
    }
    const stopMoment = readNow();
    await frameChain;
    failure ??= frameFailure;
    if (failure === null && frames.length === 0) failure = new Error('recorded take has no frames');
    let take;
    if (failure === null) {
      take = {
        start: finished.start,
        end: finished.start + finished.endOffset,
        clips: [...finished.clips],
        frames,
      };
      const lapses = timeline.lapses();
      if (lapses.length > 0) take.lapses = lapses;
    } else {
      const snapshot = timeline.snapshot();
      take = {
        start: snapshot.start,
        end: stopMoment,
        clips: snapshot.clips,
        frames,
        error: oneLine(failure.message),
      };
    }
    writeFileSync(path.join(outputDirectory, 'take.json'), `${JSON.stringify(take, null, 2)}\n`);
    if (failure !== null) {
      failure.takePath = path.join(outputDirectory, 'take.json');
      throw failure;
    }
    return take;
  } finally {
    if (session) {
      await session.close();
      try {
        await session.browser?.close?.();
      } catch {
        // The connection can already be gone; the take is already written either way.
      }
    }
  }
}
