// A stand-in for a page that shows YouTube videos: a visible area, YouTube's player and a fake clock.
// Call `close` after each test to put back everything `openVideoPage` changed.

import { vi } from 'vitest';
import { createViewport } from './viewport-fixture.mjs';

const { document } = globalThis;

export const UNSTARTED = -1;
export const ENDED = 0;
export const PLAYING = 1;
export const PAUSED = 2;
export const BUFFERING = 3;

export function openVideoPage() {
  const viewport = createViewport();
  const players = [];

  class FakePlayer {
    state = UNSTARTED;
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

  vi.useFakeTimers();
  vi.stubGlobal('IntersectionObserver', viewport.IntersectionObserver);
  // Fresh modules, because the player module loads YouTube's script once per page load.
  vi.resetModules();

  return {
    // In the order they were attached.
    players,
    scrollTo: viewport.scrollTo,
    isObserving: viewport.isObserving,
    async scriptLoads() {
      vi.stubGlobal('YT', { Player: FakePlayer });
      globalThis.onYouTubeIframeAPIReady();
      await vi.advanceTimersByTimeAsync(0);
    },
    play(player) {
      player.events.onReady();
      player.change(PLAYING);
    },
    close() {
      document.head.replaceChildren();
      document.body.replaceChildren();
      delete globalThis.onYouTubeIframeAPIReady;
      vi.unstubAllGlobals();
      vi.useRealTimers();
    },
  };
}
