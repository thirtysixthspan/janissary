// The ready-feed count for a real turn submitted while the harness was not committed
// busy, which may end before any capture is classified busy. Starting is for a content
// or automated submission; a busy flip clears the record because that stretch's ready
// edge ends the turn, while gate, parked, or usage-limit facts only reset the count.
export type UnobservedTurnTracker = {
  start: () => void;
  reset: () => void;
  clear: () => void;
  countReadyFeed: (clean: boolean) => boolean;
};

export function createUnobservedTurnTracker(): UnobservedTurnTracker {
  let readyFeeds: number | undefined;
  return {
    start: () => {
      readyFeeds = 0;
    },
    reset: () => {
      if (readyFeeds !== undefined) readyFeeds = 0;
    },
    clear: () => {
      readyFeeds = undefined;
    },
    countReadyFeed: (clean) => {
      if (readyFeeds === undefined || !clean) return false;
      readyFeeds += 1;
      if (readyFeeds < 2) return false;
      readyFeeds = undefined;
      return true;
    },
  };
}
