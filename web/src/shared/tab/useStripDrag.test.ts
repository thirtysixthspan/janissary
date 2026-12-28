import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { fireEvent } from '@testing-library/react';
import { useStripDrag, type StripDrag } from './useStripDrag';

function mockRect(element: HTMLElement, left: number): void {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({
    x: left,
    y: 0,
    left,
    top: 0,
    right: left + 80,
    bottom: 30,
    width: 80,
    height: 30,
    toJSON: vi.fn(),
  });
}

function mouseDown(clientX: number): ReactMouseEvent {
  return { button: 0, clientX, clientY: 15 } as ReactMouseEvent;
}

function setup() {
  const strip = document.createElement('div');
  const stripRef: React.RefObject<HTMLElement | null> = { current: strip };
  for (const index of [0, 1, 2]) {
    const item = document.createElement('div');
    item.className = 'tab';
    mockRect(item, index * 100);
    strip.append(item);
  }
  document.body.append(strip);
  let live = ['a', 'b', 'c'];
  const matches = (drag: StripDrag<string>): boolean =>
    live.length === drag.rects.length && live[drag.from] === drag.snapshot;
  const commits: { from: number; to: number }[] = [];
  const onCancel = vi.fn();
  const onEnd = vi.fn((drag: StripDrag<string>) => {
    if (drag.started && !drag.cancelled && matches(drag) && drag.to !== drag.from) {
      commits.push({ from: drag.from, to: drag.to });
    }
  });
  const hook = renderHook(() => useStripDrag<string>({
    stripRef,
    snapshot: (from) => live[from],
    matches,
    range: () => [0, live.length - 1],
    onEnd,
    onCancel,
  }));
  return {
    ...hook,
    onCancel,
    onEnd,
    commits,
    setLive: (next: string[]) => {
      live = next;
    },
  };
}

describe('useStripDrag', () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  it('publishes no transform and commits nothing below the drag threshold', () => {
    const { result, onEnd, commits } = setup();

    act(() => { result.current.begin(0, mouseDown(40)); });
    fireEvent.mouseMove(document, { clientX: 43, clientY: 15 });

    expect(result.current.transformFor(0)).toBeUndefined();
    fireEvent.mouseUp(document);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(onEnd.mock.calls[0]?.[0].started).toBe(false);
    expect(commits).toEqual([]);
  });

  it('publishes the dragged and shifted transforms past the threshold and ends at the tracked slot', () => {
    const { result, commits } = setup();

    act(() => { result.current.begin(0, mouseDown(40)); });
    fireEvent.mouseMove(document, { clientX: 240, clientY: 15 });

    expect(result.current.transformFor(0)).toEqual({ x: 200, y: 0, dragged: true });
    expect(result.current.transformFor(1)).toEqual({ x: -100, y: 0, dragged: false });
    expect(result.current.transformFor(2)).toEqual({ x: -100, y: 0, dragged: false });

    fireEvent.mouseUp(document);
    expect(commits).toEqual([{ from: 0, to: 2 }]);
  });

  it('cancels on Escape, clears the transforms, and commits nothing on release', () => {
    const { result, onCancel, commits } = setup();

    act(() => { result.current.begin(0, mouseDown(40)); });
    fireEvent.mouseMove(document, { clientX: 240, clientY: 15 });
    expect(result.current.transformFor(0)).toEqual({ x: 200, y: 0, dragged: true });

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(result.current.transformFor(0)).toBeUndefined();
    fireEvent.mouseUp(document);
    expect(commits).toEqual([]);
  });

  it('publishes no new transform and commits nothing after the live list stops matching', () => {
    const { result, rerender, setLive, commits } = setup();

    act(() => { result.current.begin(0, mouseDown(40)); });
    fireEvent.mouseMove(document, { clientX: 240, clientY: 15 });
    expect(result.current.transformFor(0)).toEqual({ x: 200, y: 0, dragged: true });

    setLive(['a', 'b']);
    rerender();

    expect(result.current.transformFor(0)).toBeUndefined();
    fireEvent.mouseMove(document, { clientX: 140, clientY: 15 });
    expect(result.current.transformFor(0)).toBeUndefined();

    fireEvent.mouseUp(document);
    expect(commits).toEqual([]);
  });

  it('removes the Escape listener on unmount', () => {
    const { result, unmount, onCancel } = setup();

    act(() => { result.current.begin(0, mouseDown(40)); });
    fireEvent.mouseMove(document, { clientX: 240, clientY: 15 });
    unmount();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('ignores movement and release after unmount below the drag threshold', () => {
    const { result, unmount, onEnd } = setup();

    act(() => { result.current.begin(0, mouseDown(40)); });
    fireEvent.mouseMove(document, { clientX: 43, clientY: 15 });
    expect(result.current.transformFor(0)).toBeUndefined();
    unmount();

    expect(fireEvent.mouseMove(document, { clientX: 240, clientY: 15 })).toBe(true);
    fireEvent.mouseUp(document);
    expect(onEnd).not.toHaveBeenCalled();
  });

  it('abandons the preview and ignores release after unmount during a drag', () => {
    const { result, unmount, onEnd, commits } = setup();

    act(() => { result.current.begin(0, mouseDown(40)); });
    fireEvent.mouseMove(document, { clientX: 240, clientY: 15 });
    expect(result.current.transformFor(0)).toEqual({ x: 200, y: 0, dragged: true });
    unmount();

    expect(fireEvent.mouseMove(document, { clientX: 140, clientY: 15 })).toBe(true);
    fireEvent.mouseUp(document);
    expect(onEnd).not.toHaveBeenCalled();
    expect(commits).toEqual([]);
  });
});
