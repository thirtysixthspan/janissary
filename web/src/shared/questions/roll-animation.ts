import { useLayoutEffect, useRef, type RefObject } from 'react';

const ROLL_DURATION_MS = 150;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

type RunningRollAnimation = {
  animation: Animation;
  restore: () => void;
};

const runningRollAnimations = new WeakMap<HTMLElement, RunningRollAnimation>();

export function cancelRollAnimation(panel: HTMLElement): void {
  const running = runningRollAnimations.get(panel);
  if (!running) return;
  runningRollAnimations.delete(panel);
  running.animation.cancel();
  running.restore();
}

export function animateRollHeight(
  panel: HTMLElement,
  fromHeight: number,
  toHeight: number,
  expanding: boolean,
): void {
  if (typeof panel.animate !== 'function') return;
  if (typeof globalThis.matchMedia !== 'function') return;
  if (globalThis.matchMedia(REDUCED_MOTION_QUERY).matches) return;

  cancelRollAnimation(panel);

  const hiddenContent = expanding ? formContentElements(panel) : [];
  const previousOpacities = hiddenContent.map((element) => [element, element.style.opacity] as const);
  for (const element of hiddenContent) element.style.opacity = '0';
  const previousOverflowY = panel.style.overflowY;
  panel.style.overflowY = 'hidden';

  let restored = false;
  const restore = () => {
    if (restored) return;
    restored = true;
    if (runningRollAnimations.get(panel)?.animation === animation) {
      runningRollAnimations.delete(panel);
    }
    for (const [element, opacity] of previousOpacities) element.style.opacity = opacity;
    panel.style.overflowY = previousOverflowY;
  };

  const animation = panel.animate(
    [{ height: `${fromHeight}px` }, { height: `${toHeight}px` }],
    { duration: ROLL_DURATION_MS },
  );
  animation.addEventListener('finish', restore);
  animation.addEventListener('cancel', restore);
  runningRollAnimations.set(panel, { animation, restore });
}

export function useRollAnimation(
  panelRef: RefObject<HTMLDivElement | null>,
  questionId: string | undefined,
  collapsed: boolean,
): () => void {
  const recordedRef = useRef<{ questionId: string; height: number } | null>(null);
  useLayoutEffect(() => {
    const recorded = recordedRef.current;
    recordedRef.current = null;
    const panel = panelRef.current;
    if (!recorded || !panel || !questionId || recorded.questionId !== questionId) return;
    animateRollHeight(panel, recorded.height, panel.getBoundingClientRect().height, !collapsed);
  });
  return () => {
    const panel = panelRef.current;
    if (panel && questionId) recordedRef.current = { questionId, height: panel.getBoundingClientRect().height };
  };
}

function formContentElements(panel: HTMLElement): HTMLElement[] {
  const wrapper = panel.querySelector<HTMLElement>('.question-panel-form-wrapper');
  if (!wrapper) return [];
  return [...wrapper.children].filter((child): child is HTMLElement => child instanceof HTMLElement);
}
