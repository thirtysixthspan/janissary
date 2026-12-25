// The browser session a take is recorded in. A task module's script may import only its own files, so
// this holds the module's own copy of the few connection steps it shares with `scripts/e2e/session.mjs`.

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const URL_MARKER = '__JANUS_URL__ ';
const CONNECT_RETRY_MS = 1000;
const APP_READY = '.tabstrip';
const READY_TIMEOUT_MS = 15_000;
const DEFAULT_VIEWPORT = { width: 1280, height: 800 };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function attachedBrowserFromEnv(env) {
  const endpoint = env.JANISSARY_BROWSER_WS_ENDPOINT;
  const clientPath = env.JANISSARY_PLAYWRIGHT;
  if (!endpoint || !clientPath) {
    throw new Error(
      'no attached browser: JANISSARY_BROWSER_WS_ENDPOINT and JANISSARY_PLAYWRIGHT must both be set. '
      + 'Relaunch this tab with -b (harness <name> -b, or E2E browser in the New harness dialog).',
    );
  }
  return { endpoint, clientPath };
}

// The address carries the session token, so it is read from the app's own log and never written down.
export function readAppUrl(serverLogPath) {
  const line = readFileSync(serverLogPath, 'utf8')
    .split('\n')
    .findLast((candidate) => candidate.startsWith(URL_MARKER));
  if (line === undefined) {
    throw new Error(`no ${URL_MARKER.trim()} line in ${serverLogPath} — is the app running?`);
  }
  return line.slice(URL_MARKER.length).trim();
}

// The first connect can race Chromium coming up, so one failure is retried.
async function connect(client, endpoint) {
  try {
    return await client.connect(endpoint);
  } catch {
    await sleep(CONNECT_RETRY_MS);
    return await client.connect(endpoint);
  }
}

async function ignoringFailure(what) {
  try {
    await what();
  } catch {
    // The connection can already be gone, which is no reason to fail a take that is already written.
  }
}

function resolveReady(ready) {
  if (ready === undefined) {
    return { kind: 'selector', selector: APP_READY, timeoutMs: READY_TIMEOUT_MS };
  }
  if (ready === null || typeof ready !== 'object' || Array.isArray(ready)) {
    throw new TypeError('ready needs exactly one of a selector or a load state');
  }
  const hasSelector = ready.selector !== undefined;
  const hasLoad = ready.load !== undefined;
  if (hasSelector === hasLoad) {
    throw new Error('ready needs exactly one of a selector or a load state');
  }
  const timeoutMs = ready.timeoutMs ?? READY_TIMEOUT_MS;
  if (typeof timeoutMs !== 'number' || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new Error('ready timeoutMs must be a positive finite number');
  }
  if (hasSelector) {
    if (typeof ready.selector !== 'string' || ready.selector === '') {
      throw new TypeError('ready selector must be a non-empty string');
    }
    return { kind: 'selector', selector: ready.selector, timeoutMs };
  }
  if (ready.load !== 'load') {
    throw new Error(`unknown load state ${String(ready.load)} in ready`);
  }
  return { kind: 'load', loadState: ready.load, timeoutMs };
}

export async function openSession({
  appUrl, viewport = DEFAULT_VIEWPORT, env = process.env, contextOptions, ready,
} = {}) {
  if (!appUrl) throw new Error('openSession needs the app address (see readAppUrl)');
  const readiness = resolveReady(ready);
  const { endpoint, clientPath } = attachedBrowserFromEnv(env);
  const chromium = createRequire(import.meta.url)(clientPath).chromium;
  const browser = await connect(chromium, endpoint);
  const context = await browser.newContext({ viewport, ...contextOptions });
  const page = await context.newPage();
  await page.goto(appUrl, { waitUntil: 'domcontentloaded' });
  if (readiness.kind === 'selector') {
    await page.waitForSelector(readiness.selector, { timeout: readiness.timeoutMs });
  } else {
    await page.waitForLoadState(readiness.loadState, { timeout: readiness.timeoutMs });
  }
  return {
    browser,
    page,
    close: async () => {
      await ignoringFailure(() => page.close());
      await ignoringFailure(() => context.close());
    },
  };
}
