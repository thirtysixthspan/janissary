import { describe, expect, it, vi } from 'vitest';
import { captureShot } from './capture.mjs';

// Tabs stay mounted while hidden, so the page can carry more than one element with the same
// `data-doc-shot` value: a hidden shell behind the active one has a shell view and a command
// bar of its own. The fake encodes only that much of the page. A plain attribute selector
// resolves to the first match, hidden or not; `:visible` resolves to the one on screen.
const HIDDEN_BOX = { x: 0, y: 0, width: 111, height: 222 };
const VISIBLE_BOX = { x: 10, y: 20, width: 300, height: 200 };

function makeContainer(candidate) {
  return {
    waitFor: async () => {
      if (!candidate.visible) throw new Error('locator resolved to a hidden element');
    },
    boundingBox: async () => candidate.box,
    locator: () => ({ all: async () => [] }),
  };
}

function fakePage(candidates) {
  return {
    screenshot: vi.fn(async () => {}),
    locator: (selector) => ({
      first: () => {
        const pool = selector.includes(':visible') ? candidates.filter((candidate) => candidate.visible) : candidates;
        return makeContainer(pool[0]);
      },
    }),
  };
}

describe('captureShot', () => {
  it('clips to the visible match when a hidden tab carries the same target first', async () => {
    const page = fakePage([
      { visible: false, box: HIDDEN_BOX },
      { visible: true, box: VISIBLE_BOX },
    ]);
    await captureShot(page, { name: 'shell-view-shot', target: 'shell-view' }, '/out.png');
    expect(page.screenshot).toHaveBeenCalledWith({ path: '/out.png', clip: { ...VISIBLE_BOX } });
  });
});
