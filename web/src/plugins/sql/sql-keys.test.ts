import { describe, expect, it } from 'vitest';
import { GRID_NAVIGATION_KEYS } from './sql-keys';

describe('the navigation keys the grid claims', () => {
  it('are the vertical ones, because a run of rows has no column to move along', () => {
    expect(GRID_NAVIGATION_KEYS).toEqual(new Set(['ArrowUp', 'ArrowDown', 'Home', 'End']));
  });

  // Left and right are left to the browser rather than swallowed: a key that moves nothing should
  // not also stop the frame from scrolling the way it otherwise would.
  it('do not include the left and right arrows', () => {
    expect(GRID_NAVIGATION_KEYS.has('ArrowLeft')).toBe(false);
    expect(GRID_NAVIGATION_KEYS.has('ArrowRight')).toBe(false);
  });
});
