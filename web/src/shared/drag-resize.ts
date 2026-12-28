import type { MouseEvent as ReactMouseEvent } from 'react';

// Mouseup removes both listeners before calling onEnd. The returned cleanup
// lets a caller abandon the drag early without reporting a drop.
export function startDrag(onMove: (e: MouseEvent) => void, onEnd?: (e: MouseEvent) => void): () => void {
  const cleanup = () => {
    globalThis.removeEventListener('mousemove', onMove);
    globalThis.removeEventListener('mouseup', onUp);
  };
  const onUp = (event: MouseEvent) => {
    cleanup();
    onEnd?.(event);
  };
  globalThis.addEventListener('mousemove', onMove);
  globalThis.addEventListener('mouseup', onUp);
  return cleanup;
}

// Shared `mousedown` entry point for every resize affordance (the gutter button and the
// border divider it sits alongside): both drive the same `(down, move)` callback shape,
// so a sidebar or reporting section only needs one resize handler regardless of which
// affordance the user grabs.
export function beginResizeDrag(
  down: ReactMouseEvent,
  onResize: (down: ReactMouseEvent, move: MouseEvent) => void,
): void {
  down.preventDefault();
  down.stopPropagation();
  startDrag((move) => onResize(down, move));
}
