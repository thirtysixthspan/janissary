import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { attachedBrowserFromEnv, openSession, readAppUrl } from './session.mjs';

const ENDPOINT = 'ws://127.0.0.1:41234/secret';
const CLIENT_PATH = '/app/node_modules/playwright/index.js';

let scratch = '';

beforeEach(() => { scratch = mkdtempSync(path.join(tmpdir(), 'demo-video-session-')); });
afterEach(() => {
  rmSync(scratch, { recursive: true, force: true });
  delete globalThis.__openSessionFakeCalls;
});

const logWith = (...lines) => {
  const file = path.join(scratch, 'server.log');
  writeFileSync(file, `${lines.join('\n')}\n`);
  return file;
};

describe('attachedBrowserFromEnv', () => {
  it('reads the endpoint and client path janissary published', () => {
    expect(attachedBrowserFromEnv({
      JANISSARY_BROWSER_WS_ENDPOINT: ENDPOINT,
      JANISSARY_PLAYWRIGHT: CLIENT_PATH,
    })).toEqual({ endpoint: ENDPOINT, clientPath: CLIENT_PATH });
  });

  it('refuses rather than looking for a browser of its own when either variable is missing', () => {
    expect(() => attachedBrowserFromEnv({ JANISSARY_PLAYWRIGHT: CLIENT_PATH })).toThrow(/-b/);
    expect(() => attachedBrowserFromEnv({ JANISSARY_BROWSER_WS_ENDPOINT: ENDPOINT })).toThrow(/-b/);
    expect(() => attachedBrowserFromEnv({})).toThrow(/JANISSARY_BROWSER_WS_ENDPOINT/);
  });
});

describe('readAppUrl', () => {
  it('reads the address the launcher printed', () => {
    const log = logWith('__JANUS_URL__ http://127.0.0.1:59400/?token=abc');
    expect(readAppUrl(log)).toBe('http://127.0.0.1:59400/?token=abc');
  });

  it('reads the latest line, so a restarted app is addressed rather than the instance before it', () => {
    const log = logWith(
      '__JANUS_URL__ http://127.0.0.1:59400/?token=first',
      '',
      'Janissary is running at:',
      '__JANUS_URL__ http://127.0.0.1:60243/?token=second',
    );
    expect(readAppUrl(log)).toBe('http://127.0.0.1:60243/?token=second');
  });

  it('says so when the app never printed one, rather than handing back undefined', () => {
    expect(() => readAppUrl(logWith('Janissary is running at:'))).toThrow(/is the app running\?/);
  });
});

const APP_URL = 'http://127.0.0.1:59400/?token=fake';

const FAKE_CLIENT_SOURCE = `
globalThis.__openSessionFakeCalls = [];
const calls = globalThis.__openSessionFakeCalls;
const page = {
  on(event) { calls.push({ method: 'on', event }); },
  goto: async (url, options) => { calls.push({ method: 'goto', url, options }); },
  waitForSelector: async (selector, options) => { calls.push({ method: 'waitForSelector', selector, options }); },
  waitForLoadState: async (state, options) => { calls.push({ method: 'waitForLoadState', state, options }); },
  close: async () => { calls.push({ method: 'page.close' }); },
};
const context = {
  newPage: async () => { calls.push({ method: 'newPage' }); return page; },
  close: async () => { calls.push({ method: 'context.close' }); },
};
const browser = {
  newContext: async (options) => { calls.push({ method: 'newContext', options }); return context; },
};
module.exports = {
  chromium: {
    connect: async (endpoint) => { calls.push({ method: 'connect', endpoint }); return browser; },
  },
};
`;

function fakeEnv() {
  const clientPath = path.join(scratch, 'fake-playwright.cjs');
  writeFileSync(clientPath, FAKE_CLIENT_SOURCE);
  return { JANISSARY_BROWSER_WS_ENDPOINT: ENDPOINT, JANISSARY_PLAYWRIGHT: clientPath };
}

const fakeCalls = () => globalThis.__openSessionFakeCalls ?? [];
const callsNamed = (method) => fakeCalls().filter((call) => call.method === method);

describe('openSession', () => {
  it('opens with exactly the 1280x800 default viewport, the tabstrip wait and the domcontentloaded navigation', async () => {
    const session = await openSession({
      appUrl: APP_URL, env: fakeEnv(),
    });

    expect(callsNamed('connect')).toEqual([{ method: 'connect', endpoint: ENDPOINT }]);
    expect(callsNamed('newContext')).toEqual([
      { method: 'newContext', options: { viewport: { width: 1280, height: 800 } } },
    ]);
    expect(callsNamed('goto')).toEqual([
      { method: 'goto', url: APP_URL, options: { waitUntil: 'domcontentloaded' } },
    ]);
    expect(callsNamed('waitForSelector')).toEqual([
      { method: 'waitForSelector', selector: '.tabstrip', options: { timeout: 15_000 } },
    ]);
    expect(callsNamed('waitForLoadState')).toEqual([]);

    await session.close();
    expect(callsNamed('page.close')).toEqual([{ method: 'page.close' }]);
    expect(callsNamed('context.close')).toEqual([{ method: 'context.close' }]);
  });

  it('merges contextOptions after the viewport, so its viewport wins a conflict', async () => {
    await openSession({
      appUrl: APP_URL,
      viewport: { width: 111, height: 222 },
      contextOptions: { viewport: { width: 2560, height: 1600 }, isMobile: true },
      env: fakeEnv(),
    });

    expect(callsNamed('newContext')).toEqual([
      { method: 'newContext', options: { viewport: { width: 2560, height: 1600 }, isMobile: true } },
    ]);
  });

  it('keeps the default viewport when contextOptions adds other keys', async () => {
    await openSession({
      appUrl: APP_URL,
      contextOptions: { isMobile: true },
      env: fakeEnv(),
    });

    expect(callsNamed('newContext')).toEqual([
      { method: 'newContext', options: { viewport: { width: 1280, height: 800 }, isMobile: true } },
    ]);
  });

  it('waits for a named selector at the given timeout and never for the tabstrip or a load state', async () => {
    await openSession({
      appUrl: APP_URL,
      ready: { selector: '.ready-marker', timeoutMs: 4321 },
      env: fakeEnv(),
    });

    expect(callsNamed('waitForSelector')).toEqual([
      { method: 'waitForSelector', selector: '.ready-marker', options: { timeout: 4321 } },
    ]);
    expect(callsNamed('waitForLoadState')).toEqual([]);
  });

  it('waits for the load state at the given timeout and never for a selector', async () => {
    await openSession({
      appUrl: APP_URL,
      ready: { load: 'load', timeoutMs: 9876 },
      env: fakeEnv(),
    });

    expect(callsNamed('waitForLoadState')).toEqual([
      { method: 'waitForLoadState', state: 'load', options: { timeout: 9876 } },
    ]);
    expect(callsNamed('waitForSelector')).toEqual([]);
  });

  it('defaults both replacement readiness forms to the 15_000 ms timeout', async () => {
    await openSession({
      appUrl: APP_URL,
      ready: { selector: '.ready-marker' },
      env: fakeEnv(),
    });
    expect(callsNamed('waitForSelector')).toEqual([
      { method: 'waitForSelector', selector: '.ready-marker', options: { timeout: 15_000 } },
    ]);
  });

  it('defaults a load ready with no timeout to 15_000 ms', async () => {
    await openSession({
      appUrl: APP_URL,
      ready: { load: 'load' },
      env: fakeEnv(),
    });
    expect(callsNamed('waitForLoadState')).toEqual([
      { method: 'waitForLoadState', state: 'load', options: { timeout: 15_000 } },
    ]);
  });

  it.each([
    ['both targets', { selector: '.ready-marker', load: 'load' }, /exactly one of a selector or a load state/],
    ['neither target', {}, /exactly one of a selector or a load state/],
    ['unknown load state', { load: 'banana' }, /unknown load state banana/],
    ['zero timeout', { selector: '.ready-marker', timeoutMs: 0 }, /timeoutMs must be a positive finite/],
    ['negative timeout', { load: 'load', timeoutMs: -5 }, /timeoutMs must be a positive finite/],
    ['empty selector', { selector: '' }, /ready selector must be a non-empty string/],
    ['non-string selector', { selector: 42 }, /ready selector must be a non-empty string/],
  ])('fails before connecting on %s in ready', async (_label, ready, message) => {
    await expect(openSession({
      appUrl: APP_URL,
      ready,
      env: fakeEnv(),
    })).rejects.toThrow(message);
    expect(callsNamed('connect')).toEqual([]);
    expect(callsNamed('newContext')).toEqual([]);
  });
});
