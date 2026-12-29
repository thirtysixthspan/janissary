// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, createSSRApp, h, nextTick, withDirectives } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { createViewport } from './viewport-fixture.mjs';

// The real loader downloads the captions from GitHub.
vi.mock('../documentation/.vitepress/captions.data.ts', () => ({
  data: { 'work-an-issue': [{ start: 1, end: 2, text: 'Hello.' }] },
}));
vi.mock('vitepress', () => ({ withBase: (path) => `/janissary${path}` }));

const { document } = globalThis;
const ENDED = 0;
const PLAYING = 1;
const PLAY_BUTTON = 'Play video: From Backlog Item to Pull Request with a Coding Agent';

let DocVideo;
let app;
let page;
let viewport;
let players;
let reducedMotion;

class FakePlayer {
  state = -1;
  time = 0;
  playVideo = vi.fn();
  destroy = vi.fn();
  constructor(_frame, { events }) {
    this.events = events;
    players.push(this);
  }
  getPlayerState() { return this.state; }
  getCurrentTime() { return this.time; }
  change(state) {
    this.state = state;
    this.events.onStateChange({ data: state });
  }
}

const frames = () => [...page.querySelectorAll('iframe')];
const still = () => page.querySelector('.still');
const otherLink = () => document.querySelector('[href="#elsewhere"]');
const caption = () => page.querySelector('.caption').textContent;
const isMuted = (frame) => new URL(frame.src).searchParams.get('mute') === '1';
const contactsYouTube = () => document.querySelector('iframe, script[src*="youtube"]') !== null;
const scrollTo = (ratio) => viewport.scrollTo(ratio);

async function open(props = {}) {
  app = createApp(DocVideo, { name: 'work-an-issue', ...props });
  app.mount(page);
  await nextTick();
}

function leave() {
  app?.unmount();
  app = undefined;
}

async function playWithCaption() {
  vi.stubGlobal('YT', { Player: FakePlayer });
  globalThis.onYouTubeIframeAPIReady();
  await vi.advanceTimersByTimeAsync(0);
  const [player] = players;
  player.events.onReady();
  player.time = 1;
  player.change(PLAYING);
  await nextTick();
  return player;
}

beforeEach(async () => {
  viewport = createViewport();
  players = [];
  reducedMotion = false;
  vi.useFakeTimers();
  vi.stubGlobal('IntersectionObserver', viewport.IntersectionObserver);
  vi.stubGlobal('matchMedia', (query) => ({
    matches: query === '(prefers-reduced-motion: reduce)' && reducedMotion,
  }));
  // A fresh player module, because it loads YouTube's script once per page load.
  vi.resetModules();
  ({ default: DocVideo } = await import('../documentation/.vitepress/theme/DocVideo.vue'));
  page = document.createElement('div');
  document.body.append(page);
});

afterEach(() => {
  leave();
  document.head.replaceChildren();
  document.body.replaceChildren();
  delete globalThis.onYouTubeIframeAPIReady;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('a landing page video', () => {
  it('starts muted at half visible, without moving focus', async () => {
    await open({ autoplay: true });
    scrollTo(0.49);
    expect(contactsYouTube()).toBe(false);

    scrollTo(0.5);
    expect(frames().map((frame) => isMuted(frame))).toEqual([true]);
    expect(document.activeElement).toBe(document.body);
  });

  it('stays on the still image once that image has focus', async () => {
    await open({ autoplay: true });
    still().focus();
    scrollTo(1);

    expect(contactsYouTube()).toBe(false);
    expect(document.activeElement).toBe(still());
  });

  it('plays once, with sound, when clicked before it starts by itself', async () => {
    await open({ autoplay: true });
    // Safari doesn't focus a clicked button, so the click alone has to replace the waiting start.
    still().click();
    const [clicked] = frames();
    scrollTo(1);

    expect(frames()).toEqual([clicked]);
    expect(isMuted(clicked)).toBe(false);
  });
});

describe('a video that waits for a click', () => {
  it.each([
    ['with reduced motion on the landing page', { autoplay: true }, true],
    ['on any other page', {}, false],
  ])('contacts YouTube only then, %s', async (_place, props, prefersReducedMotion) => {
    reducedMotion = prefersReducedMotion;
    await open(props);
    scrollTo(1);
    expect(contactsYouTube()).toBe(false);
    expect(still().getAttribute('aria-label')).toBe(PLAY_BUTTON);

    still().click();
    expect(frames().map((frame) => isMuted(frame))).toEqual([false]);
    expect(document.activeElement).toBe(frames()[0]);
  });
});

describe('the end of a video', () => {
  it.each([
    ['returns focus to the play button from inside the player', () => frames()[0], () => still()],
    ['leaves focus alone when it is elsewhere', () => otherLink(), () => otherLink()],
  ])('clears the caption and %s', async (_focus, focusedBefore, focusedAfter) => {
    const link = document.createElement('a');
    link.href = '#elsewhere';
    document.body.append(link);
    await open();
    still().click();
    const player = await playWithCaption();
    expect(caption()).toBe('Hello.');
    focusedBefore().focus();

    player.change(ENDED);
    await nextTick();
    expect(frames()).toEqual([]);
    expect(caption()).toBe('');
    expect(document.activeElement).toBe(focusedAfter());
  });
});

describe('leaving the page', () => {
  it('stops a playing video', async () => {
    await open();
    still().click();
    const player = await playWithCaption();
    leave();

    expect(player.destroy).toHaveBeenCalledTimes(1);
  });

  it('cancels a video that is waiting to start', async () => {
    await open({ autoplay: true });
    leave();
    scrollTo(1);

    expect(contactsYouTube()).toBe(false);
  });
});

describe('before the component has mounted', () => {
  it('links the still image to the video on YouTube', async () => {
    page.innerHTML = await renderToString(createSSRApp(DocVideo, { name: 'work-an-issue' }));

    expect(still().tagName).toBe('A');
    expect(still().getAttribute('href')).toBe('https://www.youtube.com/watch?v=aIdVwNr4Yaw');
  });

  it('hands focus on that link to the play button, and does not start by itself', async () => {
    page.innerHTML = await renderToString(createSSRApp(DocVideo, { name: 'work-an-issue', autoplay: true }));
    still().focus();
    app = createSSRApp(DocVideo, { name: 'work-an-issue', autoplay: true });
    app.mount(page);
    await nextTick();
    scrollTo(1);

    expect(still().tagName).toBe('BUTTON');
    expect(document.activeElement).toBe(still());
    expect(contactsYouTube()).toBe(false);
  });

  it('leaves a click to that link', async () => {
    const onError = vi.fn();
    const clickEarly = { beforeMount: (element) => element.querySelector('.still').click() };
    app = createApp({ render: () => withDirectives(h(DocVideo, { name: 'work-an-issue' }), [[clickEarly]]) });
    app.config.errorHandler = onError;
    app.mount(page);
    await nextTick();

    expect(onError).not.toHaveBeenCalled();
    expect(contactsYouTube()).toBe(false);
  });
});
