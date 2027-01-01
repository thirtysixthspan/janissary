import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { animateRollHeight, cancelRollAnimation, useRollAnimation } from './roll-animation';

let panel: HTMLDivElement;
let title: HTMLElement;
let form: HTMLElement;
let button: HTMLButtonElement;

beforeEach(() => {
  document.body.innerHTML = `
    <div class="question-panel">
      <div class="question-panel-header">Header</div>
      <div class="question-panel-form-wrapper">
        <div class="modal-title">Title</div>
        <form class="question-panel-content"><button type="button">Answer</button></form>
      </div>
    </div>`;
  panel = document.querySelector<HTMLDivElement>('.question-panel')!;
  title = document.querySelector<HTMLElement>('.modal-title')!;
  form = document.querySelector<HTMLElement>('.question-panel-content')!;
  button = document.querySelector<HTMLButtonElement>('button')!;
});

afterEach(() => {
  cancelRollAnimation(panel);
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

function stubAnimate(reducedMotion = false) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(prefers-reduced-motion: reduce)' && reducedMotion,
  }));
  const handlers = new Map<string, () => void>();
  const animation = {
    cancel: vi.fn(),
    addEventListener: vi.fn((type: string, handler: () => void) => { handlers.set(type, handler); }),
  };
  const animate = vi.fn(() => animation as unknown as Animation);
  panel.animate = animate as unknown as typeof panel.animate;
  return { animate, animation, handlers };
}

function stubPanelHeight(initialHeight: number) {
  let height = initialHeight;
  panel.getBoundingClientRect = () => ({ height }) as DOMRect;
  return (nextHeight: number) => { height = nextHeight; };
}

function mountRollAnimation(initialProps: { questionId: string; collapsed: boolean }) {
  return renderHook(
    ({ questionId, collapsed }) => useRollAnimation({ current: panel }, questionId, collapsed),
    { initialProps },
  );
}

describe('animateRollHeight', () => {
  it('collapsing passes the from-and-to pixel heights and the 150 ms duration to animate', () => {
    const { animate, handlers } = stubAnimate();
    panel.style.overflowY = 'auto';

    animateRollHeight(panel, 200, 60, false);

    expect(animate).toHaveBeenCalledWith([{ height: '200px' }, { height: '60px' }], { duration: 150 });
    expect(title.style.opacity).toBe('');
    expect(form.style.opacity).toBe('');
    expect(panel.style.overflowY).toBe('hidden');

    handlers.get('finish')?.();
    expect(panel.style.overflowY).toBe('auto');
  });

  it('expanding passes the from-and-to pixel heights and the 150 ms duration to animate', () => {
    const { animate } = stubAnimate();

    animateRollHeight(panel, 60, 200, true);

    expect(animate).toHaveBeenCalledWith([{ height: '60px' }, { height: '200px' }], { duration: 150 });
  });

  it('an expand hides the content by opacity and keeps panel scrolling off while it plays, and restores both when it finishes', () => {
    const { handlers } = stubAnimate();
    panel.style.overflowY = 'auto';
    title.style.opacity = '0.5';

    animateRollHeight(panel, 60, 200, true);

    expect(title.style.opacity).toBe('0');
    expect(form.style.opacity).toBe('0');
    expect(panel.style.overflowY).toBe('hidden');
    button.focus();
    expect(button).toHaveFocus();

    handlers.get('finish')?.();

    expect(title.style.opacity).toBe('0.5');
    expect(form.style.opacity).toBe('');
    expect(panel.style.overflowY).toBe('auto');
  });

  it('an expand cancelled through cancelRollAnimation restores the hidden content and the panel overflow', () => {
    const { animation } = stubAnimate();
    panel.style.overflowY = 'auto';
    title.style.opacity = '0.5';

    animateRollHeight(panel, 60, 200, true);
    cancelRollAnimation(panel);

    expect(animation.cancel).toHaveBeenCalledOnce();
    expect(title.style.opacity).toBe('0.5');
    expect(form.style.opacity).toBe('');
    expect(panel.style.overflowY).toBe('auto');
  });

  it('under reduced motion animate is never called and nothing is hidden', () => {
    const { animate } = stubAnimate(true);
    panel.style.overflowY = 'auto';

    animateRollHeight(panel, 60, 200, true);

    expect(animate).not.toHaveBeenCalled();
    expect(title.style.opacity).toBe('');
    expect(form.style.opacity).toBe('');
    expect(panel.style.overflowY).toBe('auto');
  });

  it('with neither animate nor matchMedia present, the function is a no-op that does not throw', () => {
    panel.style.overflowY = 'auto';

    expect(() => animateRollHeight(panel, 60, 200, true)).not.toThrow();
    expect(title.style.opacity).toBe('');
    expect(form.style.opacity).toBe('');
    expect(panel.style.overflowY).toBe('auto');
  });
});

describe('useRollAnimation', () => {
  it('never animates on mount or on a rerender with no recording, so refits and a replacement question stay instant', () => {
    const { animate } = stubAnimate();
    stubPanelHeight(200);

    const { rerender } = mountRollAnimation({ questionId: 'question-1', collapsed: false });
    rerender({ questionId: 'question-1', collapsed: false });
    rerender({ questionId: 'question-2', collapsed: false });

    expect(animate).not.toHaveBeenCalled();
    expect(title.style.opacity).toBe('');
    expect(form.style.opacity).toBe('');
    expect(panel.style.overflowY).toBe('');
  });

  it('animates a collapse from the height recorded on toggle to the fitted height, without hiding the content', () => {
    const { animate } = stubAnimate();
    const setPanelHeight = stubPanelHeight(200);
    const { result, rerender } = mountRollAnimation({ questionId: 'question-1', collapsed: false });

    act(() => { result.current(); });
    setPanelHeight(60);
    rerender({ questionId: 'question-1', collapsed: true });

    expect(animate).toHaveBeenCalledExactlyOnceWith([{ height: '200px' }, { height: '60px' }], { duration: 150 });
    expect(title.style.opacity).toBe('');
    expect(form.style.opacity).toBe('');
  });

  it('animates an expand from the height recorded on toggle and hides the content until the glide finishes', () => {
    const { animate, handlers } = stubAnimate();
    const setPanelHeight = stubPanelHeight(60);
    panel.style.overflowY = 'auto';
    const { result, rerender } = mountRollAnimation({ questionId: 'question-1', collapsed: true });

    act(() => { result.current(); });
    setPanelHeight(200);
    rerender({ questionId: 'question-1', collapsed: false });

    expect(animate).toHaveBeenCalledExactlyOnceWith([{ height: '60px' }, { height: '200px' }], { duration: 150 });
    expect(title.style.opacity).toBe('0');
    expect(form.style.opacity).toBe('0');
    expect(panel.style.overflowY).toBe('hidden');

    handlers.get('finish')?.();

    expect(title.style.opacity).toBe('');
    expect(form.style.opacity).toBe('');
    expect(panel.style.overflowY).toBe('auto');
  });

  it('consumes the recording once, so a later render without a toggle does not replay the stale height', () => {
    const { animate } = stubAnimate();
    const setPanelHeight = stubPanelHeight(200);
    const { result, rerender } = mountRollAnimation({ questionId: 'question-1', collapsed: false });

    act(() => { result.current(); });
    setPanelHeight(60);
    rerender({ questionId: 'question-1', collapsed: true });
    setPanelHeight(999);
    rerender({ questionId: 'question-1', collapsed: true });

    expect(animate).toHaveBeenCalledExactlyOnceWith([{ height: '200px' }, { height: '60px' }], { duration: 150 });
  });

  it('never animates a different question from a recording made for the first, and discards it instead of replaying it later', () => {
    const { animate } = stubAnimate();
    const setPanelHeight = stubPanelHeight(200);
    const { result, rerender } = mountRollAnimation({ questionId: 'question-1', collapsed: false });

    act(() => { result.current(); });
    setPanelHeight(60);
    rerender({ questionId: 'question-2', collapsed: true });

    expect(animate).not.toHaveBeenCalled();
    expect(title.style.opacity).toBe('');
    expect(form.style.opacity).toBe('');

    setPanelHeight(999);
    rerender({ questionId: 'question-1', collapsed: true });

    expect(animate).not.toHaveBeenCalled();
  });
});
