import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { recordTake } from './recorder.mjs';

const EPOCH = 1_700_000_000_000;
const LOG_URL = 'http://127.0.0.1:59400/?token=secret-token';

let scratch;
let outputDirectory;
let driverPath;
let calls;
let clock;
let doc;
let page;
let opener;
let state;

function makeClock() {
  let reading = EPOCH;
  return {
    now: () => reading,
    wait: async (ms) => {
      reading += ms;
    },
    advance(ms) {
      reading += ms;
    },
    get reading() {
      return reading;
    },
  };
}

function fakeMetaDocument(existing) {
  const created = [];
  const makeElement = (attrs) => ({
    attrs,
    setAttribute(key, value) {
      attrs[key] = value;
    },
  });
  const existingMeta = existing ? makeElement({ name: 'viewport', content: 'width=device-width' }) : null;
  const children = [];
  const head = {
    children,
    append(element) {
      children.push(element);
    },
  };
  const documentFake = {
    querySelector: (selector) => (selector === 'meta[name="viewport"]' ? existingMeta : null),
    createElement: (tag) => {
      const element = { tag, ...makeElement({}) };
      created.push(element);
      return element;
    },
    head,
  };
  return { document: documentFake, existingMeta, created, head };
}

function makeFakePage({ width = 1280, stopError = null } = {}) {
  const fakePage = {
    onFrame: null,
    emitFrame(data, timestamp) {
      if (fakePage.onFrame === null) throw new Error('screencast has not started');
      return fakePage.onFrame({ data, timestamp, viewportWidth: 2560, viewportHeight: 1600 });
    },
    evaluate: async (fn) => {
      calls.push({ method: 'evaluate' });
      return runInNewContext(`(${fn.toString()})()`, { document: doc.document });
    },
    waitForFunction: async (fn, _arg, options) => {
      calls.push({ method: 'waitForFunction', timeout: options?.timeout });
      const reached = runInNewContext(`(${fn.toString()})()`, { window: { innerWidth: width } });
      if (!reached) throw new Error('fake width timeout');
    },
    screencast: {
      showActions: async (options) => {
        calls.push({ method: 'showActions', options });
        return {};
      },
      start: async (options) => {
        calls.push({
          method: 'screencast.start',
          options: {
            size: options.size,
            quality: options.quality,
            hasOnFrame: typeof options.onFrame === 'function',
          },
        });
        fakePage.onFrame = options.onFrame;
        return {};
      },
      stop: async () => {
        calls.push({ method: 'screencast.stop' });
        if (stopError !== null) throw stopError;
      },
    },
  };
  return fakePage;
}

function makeOpener({ browserCloseError = null } = {}) {
  const fakeOpener = async (options) => {
    fakeOpener.calls.push(options);
    calls.push({ method: 'openSession' });
    return {
      page,
      browser: {
        close: async () => {
          calls.push({ method: 'browser.close' });
          if (browserCloseError !== null) throw browserCloseError;
        },
      },
      close: async () => {
        calls.push({ method: 'session.close' });
      },
    };
  };
  fakeOpener.calls = [];
  return fakeOpener;
}

function setupFake({ existingMeta = true, width = 1280, stopError = null, browserCloseError = null } = {}) {
  doc = fakeMetaDocument(existingMeta);
  page = makeFakePage({ width, stopError });
  opener = makeOpener({ browserCloseError });
}

function writeDriver(source) {
  mkdirSync(outputDirectory, { recursive: true });
  writeFileSync(driverPath, source);
}

function writeDriverBody(body) {
  writeDriver([
    "import { state } from './shared.mjs';",
    'export default async (args) => {',
    '  state.driverCalls += 1;',
    '  state.driverArg = args;',
    "  state.calls.push({ method: 'driver' });",
    '  const { page, say, hold } = args;',
    body,
    '};',
    '',
  ].join('\n'));
}

function writeLog(url) {
  const logPath = path.join(scratch, 'server.log');
  writeFileSync(logPath, `__JANUS_URL__ ${url}\n`);
  return logPath;
}

function takeInput(overrides = {}) {
  return {
    outputDirectory,
    passages: [{ clips: [{ text: 'First.' }] }, { clips: [{ text: 'Second.' }] }],
    clips: [
      { text: 'First.', duration: 2, fileName: 'first.mp3' },
      { text: 'Second.', duration: 1, fileName: 'second.mp3' },
    ],
    driverPath,
    url: 'http://127.0.0.1:59400/?token=fake-token',
    openSession: opener,
    clock,
    ...overrides,
  };
}

const methods = () => calls.map((call) => call.method);
const readTake = () => JSON.parse(readFileSync(path.join(outputDirectory, 'take.json'), 'utf8'));

beforeEach(async () => {
  scratch = mkdtempSync(path.join(os.tmpdir(), 'demo-video-recorder-'));
  outputDirectory = path.join(scratch, 'temp', 'demos', 'example');
  driverPath = path.join(outputDirectory, 'driver.mjs');
  calls = [];
  clock = makeClock();
  mkdirSync(outputDirectory, { recursive: true });
  writeFileSync(
    path.join(outputDirectory, 'shared.mjs'),
    'export const state = { calls: [], clock: null, driverArg: null, driverCalls: 0, moduleLoads: 0 };\n',
  );
  const sharedModule = await import(path.join(outputDirectory, 'shared.mjs'));
  state = sharedModule.state;
  state.calls = calls;
  state.clock = clock;
  setupFake();
});

afterEach(() => {
  rmSync(scratch, { recursive: true, force: true });
});

describe('recordTake happy paths', () => {
  it('records the --log take at 2560x1600 mobile with hidden labels, tab-strip readiness and inspect helpers', async () => {
    const logPath = writeLog(LOG_URL);
    writeDriverBody([
      `  await page.emitFrame('jpeg-before', ${EPOCH - 500});`,
      '  await say(1);',
      `  await page.emitFrame('jpeg-1', ${EPOCH});`,
      '  await say(2);',
      `  await page.emitFrame('jpeg-2', ${EPOCH + 2000});`,
    ].join('\n'));

    const take = await recordTake(takeInput({ logPath, url: undefined }));

    expect(opener.calls).toHaveLength(1);
    expect(opener.calls[0]).toEqual(expect.objectContaining({
      appUrl: LOG_URL,
      viewport: { width: 2560, height: 1600 },
      contextOptions: { isMobile: true },
    }));
    expect(opener.calls[0].contextOptions).not.toHaveProperty('deviceScaleFactor');
    expect(opener.calls[0].ready).toBeUndefined();
    expect(doc.existingMeta.attrs.content).toBe('width=1280');
    expect(doc.created).toEqual([]);
    expect(calls.find((call) => call.method === 'waitForFunction')?.timeout).toBe(15_000);
    expect(calls.find((call) => call.method === 'showActions')?.options).toEqual({
      cursor: 'pointer',
      style: {
        point: 'width: 20px; height: 20px; border-radius: 50%; background: red',
        title: 'display: none',
      },
    });
    expect(calls.find((call) => call.method === 'screencast.start')?.options).toEqual({
      size: { width: 2560, height: 1600 },
      quality: 90,
      hasOnFrame: true,
    });
    expect(methods()).toEqual([
      'openSession',
      'evaluate',
      'waitForFunction',
      'showActions',
      'screencast.start',
      'driver',
      'screencast.stop',
      'session.close',
      'browser.close',
    ]);
    expect(state.driverCalls).toBe(1);
    expect(state.driverArg.page).toBe(page);
    expect(typeof state.driverArg.say).toBe('function');
    expect(typeof state.driverArg.hold).toBe('function');
    expect(typeof state.driverArg.runCommand).toBe('function');
    expect(typeof state.driverArg.tabs).toBe('function');
    expect(take).toEqual({
      start: EPOCH,
      end: EPOCH + 3000,
      clips: [0, 2000],
      frames: [
        { file: 'frame-0001.jpg', timestamp: EPOCH - 500 },
        { file: 'frame-0002.jpg', timestamp: EPOCH },
        { file: 'frame-0003.jpg', timestamp: EPOCH + 2000 },
      ],
    });
    expect(readTake()).toEqual(take);
    expect(readFileSync(path.join(outputDirectory, 'take.json'), 'utf8')).not.toContain('secret-token');
    expect(readFileSync(path.join(outputDirectory, 'frame-0001.jpg'), 'utf8')).toBe('jpeg-before');
    expect(readFileSync(path.join(outputDirectory, 'frame-0002.jpg'), 'utf8')).toBe('jpeg-1');
    expect(readFileSync(path.join(outputDirectory, 'frame-0003.jpg'), 'utf8')).toBe('jpeg-2');
  });

  it('records the --url take with load readiness, an added viewport meta and only page, say, hold and timelapse for the driver', async () => {
    setupFake({ existingMeta: false });
    writeDriverBody([
      '  await say(1);',
      `  await page.emitFrame('jpeg-only', ${EPOCH});`,
    ].join('\n'));

    const take = await recordTake(takeInput({
      passages: [{ clips: [{ text: 'Only.' }] }],
      clips: [{ text: 'Only.', duration: 1, fileName: 'only.mp3' }],
    }));

    expect(opener.calls[0].ready).toEqual({ load: 'load' });
    expect(doc.created).toHaveLength(1);
    expect(doc.created[0].attrs).toEqual({ name: 'viewport', content: 'width=1280' });
    expect(doc.head.children).toEqual([doc.created[0]]);
    expect(Object.keys(state.driverArg).toSorted((a, b) => a.localeCompare(b))).toEqual(['hold', 'page', 'say', 'timelapse']);
    expect(state.driverArg.runCommand).toBeUndefined();
    expect(take).toEqual({
      start: EPOCH,
      end: EPOCH + 1000,
      clips: [0],
      frames: [{ file: 'frame-0001.jpg', timestamp: EPOCH }],
    });
    expect(state.driverCalls).toBe(1);
  });

  it('keeps a frame captured before time zero on the shared clock and measures clip offsets from start', async () => {
    writeDriverBody([
      "  await page.emitFrame('before-zero', state.clock.now());",
      '  state.clock.advance(700);',
      '  await say(1);',
      "  await page.emitFrame('at-zero', state.clock.now());",
    ].join('\n'));

    const take = await recordTake(takeInput({
      passages: [{ clips: [{ text: 'Only.' }] }],
      clips: [{ text: 'Only.', duration: 2, fileName: 'only.mp3' }],
    }));

    expect(take).toEqual({
      start: EPOCH + 700,
      end: EPOCH + 2700,
      clips: [0],
      frames: [
        { file: 'frame-0001.jpg', timestamp: EPOCH },
        { file: 'frame-0002.jpg', timestamp: EPOCH + 700 },
      ],
    });
    expect(take.frames[0].timestamp).toBeLessThan(take.start);
  });

  it('expands one distinct record for a repeated segment to two timeline durations', async () => {
    writeDriverBody([
      '  await say(1);',
      `  await page.emitFrame('jpeg-1', ${EPOCH});`,
      '  await say(2);',
      `  await page.emitFrame('jpeg-2', ${EPOCH + 3000});`,
    ].join('\n'));

    const take = await recordTake(takeInput({
      passages: [{ clips: [{ text: 'Same.' }] }, { clips: [{ text: 'Same.' }] }],
      clips: [{ text: 'Same.', duration: 3, fileName: 'same.mp3' }],
    }));

    expect(take).toEqual({
      start: EPOCH,
      end: EPOCH + 6000,
      clips: [0, 3000],
      frames: [
        { file: 'frame-0001.jpg', timestamp: EPOCH },
        { file: 'frame-0002.jpg', timestamp: EPOCH + 3000 },
      ],
    });
    expect(opener.calls).toHaveLength(1);
    expect(state.driverCalls).toBe(1);
  });

  it('returns the successful take when browser.close rejects during cleanup', async () => {
    setupFake({ browserCloseError: new Error('browser close failed: connection already gone') });
    writeDriverBody([
      '  await say(1);',
      `  await page.emitFrame('jpeg-1', ${EPOCH});`,
      '  await say(2);',
      `  await page.emitFrame('jpeg-2', ${EPOCH + 2000});`,
    ].join('\n'));

    const take = await recordTake(takeInput());

    expect(take).toEqual({
      start: EPOCH,
      end: EPOCH + 3000,
      clips: [0, 2000],
      frames: [
        { file: 'frame-0001.jpg', timestamp: EPOCH },
        { file: 'frame-0002.jpg', timestamp: EPOCH + 2000 },
      ],
    });
    expect(readTake()).toEqual(take);
    expect(methods().indexOf('session.close')).toBeLessThan(methods().indexOf('browser.close'));
    expect(opener.calls).toHaveLength(1);
    expect(state.driverCalls).toBe(1);
  });
});

describe('recordTake post-screencast failures', () => {
  it('leaves the snapshot take when the driver throws after its first say', async () => {
    writeDriverBody([
      '  await say(1);',
      `  await page.emitFrame('jpeg-1', ${EPOCH});`,
      "  throw new Error('driver blew up');",
    ].join('\n'));

    await expect(recordTake(takeInput())).rejects.toThrow('driver blew up');

    expect(readTake()).toEqual({
      start: EPOCH,
      end: EPOCH,
      clips: [0],
      frames: [{ file: 'frame-0001.jpg', timestamp: EPOCH }],
      error: 'driver blew up',
    });
    expect(readFileSync(path.join(outputDirectory, 'frame-0001.jpg'), 'utf8')).toBe('jpeg-1');
    expect(methods().indexOf('screencast.stop')).toBeLessThan(methods().indexOf('session.close'));
    expect(methods().indexOf('session.close')).toBeLessThan(methods().indexOf('browser.close'));
    expect(opener.calls).toHaveLength(1);
    expect(state.driverCalls).toBe(1);
  });

  it('keeps the driver error when browser.close rejects during cleanup', async () => {
    setupFake({ browserCloseError: new Error('browser close failed: connection already gone') });
    writeDriverBody([
      '  await say(1);',
      `  await page.emitFrame('jpeg-1', ${EPOCH});`,
      "  throw new Error('driver blew up');",
    ].join('\n'));

    let error;
    try {
      await recordTake(takeInput());
    } catch (error_) {
      error = error_;
    }

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe('driver blew up');
    expect(error.takePath).toBe(path.join(outputDirectory, 'take.json'));
    expect(readTake()).toEqual({
      start: EPOCH,
      end: EPOCH,
      clips: [0],
      frames: [{ file: 'frame-0001.jpg', timestamp: EPOCH }],
      error: 'driver blew up',
    });
    expect(readFileSync(path.join(outputDirectory, 'frame-0001.jpg'), 'utf8')).toBe('jpeg-1');
    expect(methods().indexOf('screencast.stop')).toBeLessThan(methods().indexOf('session.close'));
    expect(methods().indexOf('session.close')).toBeLessThan(methods().indexOf('browser.close'));
    expect(opener.calls).toHaveLength(1);
    expect(state.driverCalls).toBe(1);
  });

  it('collapses a multi-line, multi-space driver error to one line in the take', async () => {
    writeDriverBody([
      '  await say(1);',
      `  await page.emitFrame('jpeg-1', ${EPOCH});`,
      String.raw`  throw new Error('  driver\n  blew   up\t badly  ');`,
    ].join('\n'));

    let error;
    try {
      await recordTake(takeInput());
    } catch (error_) {
      error = error_;
    }

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe('  driver\n  blew   up\t badly  ');
    expect(error.takePath).toBe(path.join(outputDirectory, 'take.json'));
    expect(readTake()).toEqual({
      start: EPOCH,
      end: EPOCH,
      clips: [0],
      frames: [{ file: 'frame-0001.jpg', timestamp: EPOCH }],
      error: 'driver blew up badly',
    });
    expect(methods().indexOf('screencast.stop')).toBeLessThan(methods().indexOf('session.close'));
    expect(opener.calls).toHaveLength(1);
    expect(state.driverCalls).toBe(1);
  });

  it('leaves a null-start snapshot take when the driver throws before any say or hold', async () => {
    writeDriverBody([
      `  await page.emitFrame('early', ${EPOCH + 50});`,
      "  throw new Error('early blowup');",
    ].join('\n'));

    await expect(recordTake(takeInput())).rejects.toThrow('early blowup');

    expect(readTake()).toEqual({
      start: null,
      end: EPOCH,
      clips: [],
      frames: [{ file: 'frame-0001.jpg', timestamp: EPOCH + 50 }],
      error: 'early blowup',
    });
    expect(opener.calls).toHaveLength(1);
    expect(state.driverCalls).toBe(1);
  });

  it('fails at timeline finalization when the driver returns having skipped a passage', async () => {
    writeDriverBody([
      '  await say(1);',
      `  await page.emitFrame('jpeg-1', ${EPOCH});`,
    ].join('\n'));

    await expect(recordTake(takeInput())).rejects.toThrow(/passage 2 is unspoken/);

    expect(readTake()).toEqual({
      start: EPOCH,
      end: EPOCH,
      clips: [0],
      frames: [{ file: 'frame-0001.jpg', timestamp: EPOCH }],
      error: 'passage 2 is unspoken',
    });
    expect(methods().indexOf('screencast.stop')).toBeLessThan(methods().indexOf('session.close'));
  });

  it('fails a successful driver that captured zero frames, with snapshot start and clips', async () => {
    writeDriverBody([
      '  await say(1);',
      '  await say(2);',
    ].join('\n'));

    await expect(recordTake(takeInput())).rejects.toThrow(/recorded take has no frames/);

    expect(readTake()).toEqual({
      start: EPOCH,
      end: EPOCH + 2000,
      clips: [0, 2000],
      frames: [],
      error: 'recorded take has no frames',
    });
  });

  it('leaves the snapshot take when a frame write fails under fire-and-forget delivery and the driver completes', async () => {
    mkdirSync(path.join(outputDirectory, 'frame-0002.jpg'));
    writeDriverBody([
      `  await page.emitFrame('jpeg-1', ${EPOCH});`,
      `  page.emitFrame('jpeg-bad', ${EPOCH + 1000});`,
      '  await new Promise((resolve) => setTimeout(resolve, 0));',
      '  await say(1);',
      '  await say(2);',
      `  page.emitFrame('jpeg-later', ${EPOCH + 2000});`,
    ].join('\n'));

    let error;
    try {
      await recordTake(takeInput());
    } catch (error_) {
      error = error_;
    }

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toContain('frame-0002.jpg');
    expect(error.takePath).toBe(path.join(outputDirectory, 'take.json'));
    const take = readTake();
    expect(take.start).toBe(EPOCH);
    expect(take.clips).toEqual([0, 2000]);
    expect(take.end).toBe(EPOCH + 2000);
    expect(take.frames).toEqual([{ file: 'frame-0001.jpg', timestamp: EPOCH }]);
    expect(take.error).toBe(error.message);
    expect(readFileSync(path.join(outputDirectory, 'frame-0001.jpg'), 'utf8')).toBe('jpeg-1');
    expect(existsSync(path.join(outputDirectory, 'frame-0003.jpg'))).toBe(false);
    expect(methods().indexOf('screencast.stop')).toBeLessThan(methods().indexOf('session.close'));
    expect(opener.calls).toHaveLength(1);
    expect(state.driverCalls).toBe(1);
  });

  it('reports the frame write error rather than the zero-frame error when the only frame write fails under fire-and-forget delivery', async () => {
    mkdirSync(path.join(outputDirectory, 'frame-0001.jpg'));
    writeDriverBody([
      `  page.emitFrame('jpeg-bad', ${EPOCH});`,
      '  await new Promise((resolve) => setTimeout(resolve, 0));',
      '  await say(1);',
      '  await say(2);',
    ].join('\n'));

    let error;
    try {
      await recordTake(takeInput());
    } catch (error_) {
      error = error_;
    }

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toContain('frame-0001.jpg');
    const take = readTake();
    expect(take.start).toBe(EPOCH);
    expect(take.clips).toEqual([0, 2000]);
    expect(take.end).toBe(EPOCH + 2000);
    expect(take.frames).toEqual([]);
    expect(take.error).toBe(error.message);
    expect(take.error).not.toBe('recorded take has no frames');
    expect(methods().indexOf('screencast.stop')).toBeLessThan(methods().indexOf('session.close'));
  });

  it('keeps the driver error when a frame write fails under fire-and-forget delivery and the driver then throws', async () => {
    mkdirSync(path.join(outputDirectory, 'frame-0002.jpg'));
    writeDriverBody([
      `  await page.emitFrame('jpeg-1', ${EPOCH});`,
      `  page.emitFrame('jpeg-bad', ${EPOCH + 1000});`,
      '  await new Promise((resolve) => setTimeout(resolve, 0));',
      '  await say(1);',
      "  throw new Error('driver blew up');",
    ].join('\n'));

    await expect(recordTake(takeInput())).rejects.toThrow('driver blew up');

    const take = readTake();
    expect(take.start).toBe(EPOCH);
    expect(take.clips).toEqual([0]);
    expect(take.end).toBe(EPOCH);
    expect(take.frames).toEqual([{ file: 'frame-0001.jpg', timestamp: EPOCH }]);
    expect(take.error).toBe('driver blew up');
  });

  it('leaves the snapshot take carrying the stop error when screencast.stop fails after the driver completes', async () => {
    setupFake({ stopError: new Error('screencast stop failed') });
    writeDriverBody([
      '  await say(1);',
      `  await page.emitFrame('jpeg-1', ${EPOCH});`,
      '  await say(2);',
      `  await page.emitFrame('jpeg-2', ${EPOCH + 2000});`,
    ].join('\n'));

    let error;
    try {
      await recordTake(takeInput());
    } catch (error_) {
      error = error_;
    }

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe('screencast stop failed');
    expect(error.takePath).toBe(path.join(outputDirectory, 'take.json'));
    expect(readTake()).toEqual({
      start: EPOCH,
      end: EPOCH + 2000,
      clips: [0, 2000],
      frames: [
        { file: 'frame-0001.jpg', timestamp: EPOCH },
        { file: 'frame-0002.jpg', timestamp: EPOCH + 2000 },
      ],
      error: 'screencast stop failed',
    });
    expect(methods().indexOf('screencast.stop')).toBeLessThan(methods().indexOf('session.close'));
    expect(opener.calls).toHaveLength(1);
    expect(state.driverCalls).toBe(1);
  });

  it('keeps the driver error when screencast.stop fails after the driver throws', async () => {
    setupFake({ stopError: new Error('screencast stop failed') });
    writeDriverBody([
      '  await say(1);',
      `  await page.emitFrame('jpeg-1', ${EPOCH});`,
      "  throw new Error('driver blew up');",
    ].join('\n'));

    await expect(recordTake(takeInput())).rejects.toThrow('driver blew up');

    expect(readTake()).toEqual({
      start: EPOCH,
      end: EPOCH,
      clips: [0],
      frames: [{ file: 'frame-0001.jpg', timestamp: EPOCH }],
      error: 'driver blew up',
    });
    expect(methods().indexOf('screencast.stop')).toBeLessThan(methods().indexOf('session.close'));
  });
});

describe('recordTake pre-screencast refusals', () => {
  it('fails before the screencast or driver when the page never reports width 1280', async () => {
    setupFake({ width: 800 });
    writeDriverBody('  await say(1);');

    await expect(recordTake(takeInput())).rejects.toThrow(/never reported an inner width of 1280/);

    expect(opener.calls).toHaveLength(1);
    expect(state.driverCalls ?? 0).toBe(0);
    expect(methods()).not.toContain('showActions');
    expect(methods()).not.toContain('screencast.start');
    expect(methods()).toContain('session.close');
    expect(existsSync(path.join(outputDirectory, 'take.json'))).toBe(false);
  });

  it('fails before the screencast when the driver has no function default export', async () => {
    writeDriver([
      "import { state } from './shared.mjs';",
      'state.moduleLoads += 1;',
      'export default {};',
      '',
    ].join('\n'));

    await expect(recordTake(takeInput())).rejects.toThrow(/has no function default export/);

    expect(state.moduleLoads).toBe(1);
    expect(methods()).not.toContain('showActions');
    expect(methods()).not.toContain('screencast.start');
    expect(methods()).toContain('session.close');
    expect(existsSync(path.join(outputDirectory, 'take.json'))).toBe(false);
  });

  it('refuses a non-loopback --url address naming only the address rule, with the opener never called', async () => {
    let error;
    try {
      await recordTake(takeInput({ url: 'https://example.com/?token=topsecret' }));
    } catch (error_) {
      error = error_;
    }

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe('record address must be on 127.0.0.1 or localhost');
    expect(error.message).not.toContain('topsecret');
    expect(error.message).not.toContain('example.com');
    expect(opener.calls).toHaveLength(0);
    expect(existsSync(path.join(outputDirectory, 'take.json'))).toBe(false);
  });

  it('refuses a non-loopback address read from the log, with its token absent from the error', async () => {
    const logPath = writeLog('http://192.168.1.5:9999/?token=topsecret');
    let error;
    try {
      await recordTake(takeInput({ logPath, url: undefined }));
    } catch (error_) {
      error = error_;
    }

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe('record address must be on 127.0.0.1 or localhost');
    expect(error.message).not.toContain('topsecret');
    expect(error.message).not.toContain('192.168.1.5');
    expect(opener.calls).toHaveLength(0);
    expect(existsSync(path.join(outputDirectory, 'take.json'))).toBe(false);
  });

  it('gives a --log driver the inspect helpers of the project being recorded', async () => {
    const logPath = writeLog(LOG_URL);
    const helpersPath = path.join(scratch, 'scripts', 'e2e', 'inspect.mjs');
    mkdirSync(path.dirname(helpersPath), { recursive: true });
    writeFileSync(helpersPath, "export const projectHelper = () => 'from the project';\n");
    writeDriverBody([
      '  await say(1);',
      '  await say(2);',
      `  await page.emitFrame('jpeg-1', ${EPOCH});`,
    ].join('\n'));

    await recordTake(takeInput({ logPath, url: undefined, projectRoot: scratch }));

    expect(state.driverArg.projectHelper()).toBe('from the project');
    expect(state.driverArg.runCommand).toBeUndefined();
  });

  it('refuses a --log take of a project without inspect helpers before opening a session', async () => {
    const logPath = writeLog(LOG_URL);

    await expect(recordTake(takeInput({ logPath, url: undefined, projectRoot: scratch }))).rejects.toThrow(
      'scripts/e2e/inspect.mjs: no such file; --log records a Janissary checkout, use --url for any other app',
    );
    expect(opener.calls).toHaveLength(0);
    expect(existsSync(path.join(outputDirectory, 'take.json'))).toBe(false);
  });

  it('refuses both address forms and neither form with the opener never called', async () => {
    const logPath = writeLog(LOG_URL);

    await expect(recordTake(takeInput({ logPath }))).rejects.toThrow(
      'record needs exactly one of --log <server log> or --url <address>',
    );
    await expect(recordTake(takeInput({ url: undefined }))).rejects.toThrow(
      'record needs exactly one of --log <server log> or --url <address>',
    );
    expect(opener.calls).toHaveLength(0);
  });

  it('refuses a distinct clip with no measured duration before opening a session, naming the clip', async () => {
    await expect(recordTake(takeInput({
      clips: [
        { text: 'First.', duration: null, fileName: 'first.mp3' },
        { text: 'Second.', duration: 1, fileName: 'second.mp3' },
      ],
    }))).rejects.toThrow(/narration clip first\.mp3 has no measured duration/);

    expect(opener.calls).toHaveLength(0);
    expect(existsSync(path.join(outputDirectory, 'take.json'))).toBe(false);
  });

  it('refuses an occurrence matching no distinct record before opening a session', async () => {
    await expect(recordTake(takeInput({
      clips: [{ text: 'Other.', duration: 1, fileName: 'other.mp3' }],
    }))).rejects.toThrow(/no narration clip for passage text: First\./);

    expect(opener.calls).toHaveLength(0);
    expect(existsSync(path.join(outputDirectory, 'take.json'))).toBe(false);
  });
});

describe('recordTake time-lapse', () => {
  it('thins the frames of a time-lapse and records its real stretch in the take', async () => {
    setupFake();
    state.clock = clock;
    writeDriverBody([
      '  await say(1);',
      '  await page.emitFrame(Buffer.from("a"), state.clock.now());',
      '  await args.timelapse(20, async () => {',
      '    for (let step = 0; step < 4; step += 1) {',
      '      state.clock.advance(100);',
      '      await page.emitFrame(Buffer.from(`b${step}`), state.clock.now());',
      '    }',
      '    state.clock.advance(599_600);',
      '  });',
      '  await say(2);',
    ].join('\n'));

    await recordTake(takeInput());

    const take = readTake();
    expect(take.lapses).toEqual([{ start: EPOCH, end: EPOCH + 600_000, durationMs: 20_000 }]);
    expect(take.frames.map((frame) => frame.timestamp - EPOCH)).toEqual([0, 100, 400]);
    expect(take.clips).toEqual([0, 20_000]);
    expect(take.end - take.start).toBe(21_000);
  });
});
