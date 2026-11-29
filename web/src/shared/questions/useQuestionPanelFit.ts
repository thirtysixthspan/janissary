import { useLayoutEffect } from 'react';
import type React from 'react';
import { fitPanelPercent } from './panel-fit';

const FIT_SPACING = 12;

// Sizes a question panel to the smallest equal percentage of its layer whose fitted height holds the
// content plus a small spacing allowance, up to 90%. The search counts the body's own overflow at
// candidate widths and keeps that allowance, so a fitted panel shows no scroll bar; only content that
// cannot fit at that size sends the whole panel to fill the layer and scroll, keeping the text reachable.
export function useQuestionPanelFit({
  layerRef,
  panelRef,
  questionId,
}: {
  layerRef: React.RefObject<HTMLDivElement | null>;
  panelRef: React.RefObject<HTMLDivElement | null>;
  questionId: string;
}) {
  useLayoutEffect(() => {
    const layer = layerRef.current;
    const panel = panelRef.current;
    if (!layer || !panel) return;
    panel.style.pointerEvents = 'auto';

    const measure = () => {
      const layerWidth = layer.clientWidth;
      const layerHeight = layer.clientHeight;
      if (layerWidth === 0 || layerHeight === 0) return;
      const body = panel.querySelector<HTMLElement>('.question-panel-body');

      const contentHeightAtWidth = (width: number) => {
        panel.style.height = 'auto';
        panel.style.width = `${width}px`;
        const bodyOverflow = Math.max(0, (body?.scrollHeight ?? 0) - (body?.clientHeight ?? 0));
        return panel.scrollHeight + bodyOverflow + FIT_SPACING;
      };
      const percent = fitPanelPercent(layerWidth, layerHeight, contentHeightAtWidth);
      const width = layerWidth * percent / 100;
      const fittedHeight = layerHeight * percent / 100;
      const contentHeight = contentHeightAtWidth(width);
      const overflow = contentHeight > fittedHeight;

      const appliedPercent = overflow ? 100 : percent;
      panel.style.width = `${layerWidth * appliedPercent / 100}px`;
      panel.style.height = `${layerHeight * appliedPercent / 100}px`;
      panel.style.overflowY = overflow ? 'auto' : 'hidden';
      if (body) body.style.overflowY = overflow ? 'auto' : 'hidden';
      panel.classList.toggle('question-panel--overflow', overflow);
    };

    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(layer);
    return () => { observer.disconnect(); };
  }, [layerRef, panelRef, questionId]);
}
