import { useLayoutEffect, useRef } from 'react';
import type React from 'react';
import { fitPanelPercent } from './panel-fit';
import { cancelRollAnimation } from './roll-animation';

const FIT_SPACING = 12;

// Sizes a question panel to the smallest equal percentage of its layer whose fitted height holds the
// content plus a small spacing allowance, up to 90%. The search counts the body's own overflow at
// candidate widths and keeps that allowance, so a fitted panel shows no scroll bar; only content that
// cannot fit at that size sends the whole panel to fill the layer and scroll, keeping the text reachable.
export function useQuestionPanelFit({
  layerRef,
  panelRef,
  questionId,
  collapsed,
}: {
  layerRef: React.RefObject<HTMLDivElement | null>;
  panelRef: React.RefObject<HTMLDivElement | null>;
  questionId: string;
  collapsed: boolean;
}) {
  const appliedPercentRef = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    const layer = layerRef.current;
    const panel = panelRef.current;
    if (!layer || !panel) return;
    panel.style.pointerEvents = 'auto';

    if (collapsed) {
      cancelRollAnimation(panel);
      panel.style.height = 'auto';
      panel.classList.remove('question-panel--overflow');
      panel.style.overflowY = '';
      const body = panel.querySelector<HTMLElement>('.question-panel-body');
      if (body) body.style.overflowY = '';
      const appliedPercent = appliedPercentRef.current;
      if (appliedPercent !== undefined) {
        panel.style.width = `${appliedPercent}%`;
        panel.style.top = `${(100 - appliedPercent) / 2}%`;
      }
      return;
    }

    let fittedLayerWidth = 0;
    let fittedLayerHeight = 0;
    const measure = () => {
      cancelRollAnimation(panel);
      const layerWidth = layer.clientWidth;
      const layerHeight = layer.clientHeight;
      if (layerWidth === 0 || layerHeight === 0) return;
      fittedLayerWidth = layerWidth;
      fittedLayerHeight = layerHeight;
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
      appliedPercentRef.current = appliedPercent;
      const appliedHeight = layerHeight * appliedPercent / 100;
      panel.style.width = `${layerWidth * appliedPercent / 100}px`;
      panel.style.height = `${appliedHeight}px`;
      panel.style.top = `${(layerHeight - appliedHeight) / 2}px`;
      panel.style.overflowY = overflow ? 'auto' : 'hidden';
      if (body) body.style.overflowY = overflow ? 'auto' : 'hidden';
      panel.classList.toggle('question-panel--overflow', overflow);
    };

    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (layer.clientWidth === fittedLayerWidth && layer.clientHeight === fittedLayerHeight) return;
      measure();
    });
    observer.observe(layer);
    return () => { observer.disconnect(); };
  }, [layerRef, panelRef, questionId, collapsed]);
}
