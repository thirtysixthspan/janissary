// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createViewport } from './viewport-fixture.mjs';

const { document, location } = globalThis;
const ENDED = 0;
const PLAYING = 1;
const PAUSED = 2;
const SCRIPT = 'script[src="https://www.youtube.com/iframe_api"]';
const cues = [{ start: 1, end: 2, text: 'Hello.' }, { start: 3, end: 4, text: 'Bye.' }];

let startVideo;
let element;
let viewport;
let players;

class FakePlayer {
  state = -1;
  time = 0;
  playVideo = vi.fn();
  pauseVideo = vi.fn(() => this.change(PAUSED));
  destroy = vi.fn();
  getOptions = vi.fn(() => ['captions']);
  setOption = vi.fn();
  constructor(frame, { events }) {
    this.frame = frame;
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

const frame = () => element.querySelector('iframe');
const scrollTo = (ratio) => viewport.scrollTo(ratio);

function start(options = {}) {
  const callbacks = { onCaption: vi.fn(), onOver: vi.fn() };
  const stop = startVideo({
    element, youtubeId: 'abc', title: 'Demo', cues, muted: false, focus: false, ...callbacks, ...options,
  });
  return { stop, ...callbacks };
}

async function scriptLoads() {
  vi.stubGlobal('YT', { Player: FakePlayer });
  globalThis.onYouTubeIframeAPIReady();
  await vi.advanceTimersByTimeAsync(0);
}

async function startPlaying(options) {
  const started = start(options);
  if (options?.muted) scrollTo(1);
  await scriptLoads();
  players[0].events.onReady();
  players[0].change(PLAYING);
  return { ...started, player: players[0] };
}

beforeEach(async () => {
  viewport = createViewport();
  players = [];
  vi.useFakeTimers();
  vi.stubGlobal('IntersectionObserver', viewport.IntersectionObserver);
  element = document.createElement('div');
  document.body.append(element);
  // A fresh module, because the script is loaded once per page load.
  vi.resetModules();
  ({ startVideo } = await import('../documentation/.vitepress/video-player.ts'));
});

afterEach(() => {
  document.head.replaceChildren();
  document.body.replaceChildren();
  delete globalThis.onYouTubeIframeAPIReady;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('starting a video', () => {
  it('waits for half of the element before a muted start, contacting nothing until then', () => {
    start({ muted: true });
    scrollTo(0.49);
    expect(frame()).toBeNull();
    expect(document.querySelector(SCRIPT)).toBeNull();

    scrollTo(0.5);
    expect(new URL(frame().src).searchParams.get('mute')).toBe('1');
    expect(document.querySelector(SCRIPT)).not.toBeNull();
  });

  it('starts a click at once with sound, in a frame that identifies the page', () => {
    start();

    const url = new URL(frame().src);
    expect(url.origin + url.pathname).toBe('https://www.youtube-nocookie.com/embed/abc');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      autoplay: '1', playsinline: '1', enablejsapi: '1', origin: location.origin,
    });
    expect(frame().title).toBe('Demo');
    expect(frame().getAttribute('allow')).toBe('autoplay');
    expect(frame().hasAttribute('allowfullscreen')).toBe(true);
    expect(frame().getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin');
  });

  it('asks the player to play once it is ready', async () => {
    start();
    await scriptLoads();
    expect(players[0].playVideo).not.toHaveBeenCalled();

    players[0].events.onReady();
    expect(players[0].playVideo).toHaveBeenCalledTimes(1);
  });

  it('loads the player script once for several videos', async () => {
    const { stop } = await startPlaying();
    stop();
    start();
    await vi.advanceTimersByTimeAsync(0);

    expect(document.querySelectorAll(SCRIPT)).toHaveLength(1);
    expect(players).toHaveLength(2);
  });

  it('moves focus into the player only when asked', () => {
    const { stop } = start();
    expect(document.activeElement).toBe(document.body);
    stop();

    start({ focus: true });
    expect(document.activeElement).toBe(frame());
  });
});

describe('captions', () => {
  it('follow the playback time and go blank between captions', async () => {
    const { player, onCaption } = await startPlaying();
    for (const time of [1.2, 1.4, 2.5, 3]) {
      player.time = time;
      vi.advanceTimersByTime(250);
    }

    expect(onCaption.mock.calls).toEqual([['Hello.'], [''], ['Bye.']]);
  });

  it('keep the current caption while paused, until the visitor seeks', async () => {
    const { player, onCaption } = await startPlaying();
    player.time = 1;
    vi.advanceTimersByTime(250);
    player.change(PAUSED);
    vi.advanceTimersByTime(1000);
    expect(onCaption.mock.calls).toEqual([['Hello.']]);

    // YouTube reports no state change for a seek while paused.
    player.time = 3;
    vi.advanceTimersByTime(250);
    expect(onCaption.mock.calls).toEqual([['Hello.'], ['Bye.']]);
  });

  it('start for a video that was already playing when the player became ready', async () => {
    const { onCaption } = start();
    await scriptLoads();
    players[0].state = PLAYING;
    players[0].time = 1;
    players[0].events.onReady();

    expect(onCaption.mock.calls).toEqual([['Hello.']]);
  });
});

describe("YouTube's own captions", () => {
  it('are turned off once when they load with the player', async () => {
    const { player } = await startPlaying();
    vi.advanceTimersByTime(2000);
    player.events.onApiChange();
    player.events.onApiChange();

    expect(player.setOption.mock.calls).toEqual([['captions', 'track', {}]]);
  });

  it('are left on when the visitor turns them on later', async () => {
    const { player } = await startPlaying();
    vi.advanceTimersByTime(2001);
    player.events.onApiChange();

    expect(player.setOption).not.toHaveBeenCalled();
  });

  it('are still turned off when another module loads first', async () => {
    const { player } = await startPlaying();
    player.getOptions.mockReturnValueOnce([]);
    player.events.onApiChange();
    expect(player.setOption).not.toHaveBeenCalled();

    player.events.onApiChange();
    expect(player.setOption).toHaveBeenCalledTimes(1);
  });
});

describe('the end of playback', () => {
  it.each([true, false])('removes the frame and reports whether focus was in it: %s', async (focus) => {
    const { player, onOver } = await startPlaying({ focus });
    player.change(ENDED);

    expect(frame()).toBeNull();
    expect(onOver.mock.calls).toEqual([[focus]]);
  });

  it('comes at once when the browser refuses to autoplay', async () => {
    const { onOver } = start({ muted: true });
    scrollTo(1);
    await scriptLoads();
    players[0].events.onAutoplayBlocked();

    expect(frame()).toBeNull();
    expect(onOver.mock.calls).toEqual([[false]]);
  });

  it('does not come when a clicked start is refused, so a second tap can play it', async () => {
    const { onOver } = start();
    await scriptLoads();
    players[0].events.onAutoplayBlocked();

    expect(frame()).not.toBeNull();
    expect(onOver).not.toHaveBeenCalled();
  });

  it('comes at once when YouTube cannot play a video that started by itself', async () => {
    const { onOver } = start({ muted: true });
    scrollTo(1);
    await scriptLoads();
    players[0].events.onReady();
    players[0].events.onError({ data: 150 });

    expect(frame()).toBeNull();
    expect(onOver.mock.calls).toEqual([[false]]);
  });

  it('does not come when YouTube cannot play a clicked video, so its reason stays in view', async () => {
    const { onOver } = start();
    await scriptLoads();
    players[0].events.onReady();
    players[0].events.onError({ data: 150 });

    expect(frame()).not.toBeNull();
    expect(onOver).not.toHaveBeenCalled();
  });
});

describe('scrolling', () => {
  it.each([true, false])('pauses out of view and continues at half visible, muted: %s', async (muted) => {
    const { player } = await startPlaying({ muted });
    player.playVideo.mockClear();

    scrollTo(0.1);
    expect(player.pauseVideo).not.toHaveBeenCalled();
    scrollTo(0);
    expect(player.pauseVideo).toHaveBeenCalledTimes(1);
    scrollTo(0.49);
    expect(player.playVideo).not.toHaveBeenCalled();
    scrollTo(0.5);
    expect(player.playVideo).toHaveBeenCalledTimes(1);
  });

  it('leaves a video the visitor paused as it is', async () => {
    const { player } = await startPlaying();
    player.playVideo.mockClear();
    player.change(PAUSED);
    scrollTo(0);
    scrollTo(1);

    expect(player.playVideo).not.toHaveBeenCalled();
  });

  it.each([
    ['in view', 1],
    ['out of view', 0],
  ])('leaves a video the visitor paused before the player became ready %s as it is', async (_, ratio) => {
    start();
    scrollTo(ratio);
    await scriptLoads();
    players[0].state = PAUSED;
    players[0].events.onReady();
    scrollTo(0);
    scrollTo(1);

    expect(players[0].playVideo).not.toHaveBeenCalled();
  });

  it('holds a video that becomes ready out of view until it returns', async () => {
    start();
    scrollTo(0);
    await scriptLoads();
    players[0].events.onReady();
    expect(players[0].playVideo).not.toHaveBeenCalled();
    expect(players[0].pauseVideo).toHaveBeenCalledTimes(1);

    scrollTo(1);
    expect(players[0].playVideo).toHaveBeenCalledTimes(1);
  });
});

describe('two videos on one page', () => {
  async function startSecond() {
    const second = document.createElement('div');
    document.body.append(second);
    start({ element: second });
    await vi.advanceTimersByTimeAsync(0);
    players[1].events.onReady();
    players[1].change(PLAYING);
    return players[1];
  }

  it('never play together, whichever one plays last', async () => {
    const { player: first } = await startPlaying();
    const second = await startSecond();
    expect(first.pauseVideo).toHaveBeenCalledTimes(1);
    expect(second.pauseVideo).not.toHaveBeenCalled();

    first.change(PLAYING);
    expect(second.pauseVideo).toHaveBeenCalledTimes(1);
    expect(first.pauseVideo).toHaveBeenCalledTimes(1);
  });

  it('leave the first paused when it returns to view after the second took over', async () => {
    const { player: first } = await startPlaying();
    scrollTo(0);
    first.playVideo.mockClear();
    await startSecond();
    scrollTo(1);

    expect(first.playVideo).not.toHaveBeenCalled();
  });
});

describe('when the player script fails to load', () => {
  it('leaves the frame playing', async () => {
    const { onOver } = start();
    document.querySelector(SCRIPT).dispatchEvent(new Event('error'));
    await vi.advanceTimersByTimeAsync(0);

    expect(frame()).not.toBeNull();
    expect(onOver).not.toHaveBeenCalled();
  });

  it('loads it again for the next video', async () => {
    const { stop } = start();
    document.querySelector(SCRIPT).dispatchEvent(new Event('error'));
    await vi.advanceTimersByTimeAsync(0);
    stop();
    start();
    expect(document.querySelectorAll(SCRIPT)).toHaveLength(2);

    await scriptLoads();
    expect(players.map((player) => player.frame)).toEqual([frame()]);
  });
});

describe('teardown', () => {
  it('stops the timer, the observer and the player without reporting the end', async () => {
    const { stop, player, onOver } = await startPlaying();
    stop();

    expect(vi.getTimerCount()).toBe(0);
    expect(viewport.isObserving()).toBe(false);
    expect(player.destroy).toHaveBeenCalledTimes(1);
    expect(frame()).toBeNull();
    expect(onOver).not.toHaveBeenCalled();
  });

  it('cancels a muted start that is still waiting', () => {
    const { stop } = start({ muted: true });
    stop();
    scrollTo(1);

    expect(frame()).toBeNull();
  });

  it('attaches no player when it comes before the script', async () => {
    const { stop } = start();
    stop();
    await scriptLoads();

    expect(players).toHaveLength(0);
  });

  it('destroys a player that is not ready yet and ignores its late events', async () => {
    const { stop } = start();
    await scriptLoads();
    stop();
    players[0].events.onReady();
    players[0].change(PLAYING);

    expect(players[0].destroy).toHaveBeenCalledTimes(1);
    expect(players[0].playVideo).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
