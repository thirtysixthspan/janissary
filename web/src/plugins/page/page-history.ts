// The marker the bundled extension's content script obeys a back or forward request under — must
// match `chrome-extension/content-script.js`'s `HISTORY_SOURCE` constant.
const HISTORY_SOURCE = 'janissary-page-history';

// A real site is cross-origin, so reading its frame's `history` throws; a posted message crosses.
export function stepPageHistory(
  frameWindow: Window | null | undefined,
  direction: 'back' | 'forward',
): void {
  frameWindow?.postMessage({ source: HISTORY_SOURCE, step: direction }, '*');
}
