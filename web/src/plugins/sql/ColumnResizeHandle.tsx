import React, { useRef } from 'react';

type Drag = { pointer: number; startX: number; startWidth: number; minimum: number };

export function ColumnResizeHandle({ onResize }: { onResize(width: number): void }) {
  const drag = useRef<Drag | null>(null);

  function begin(event: React.PointerEvent<HTMLSpanElement>) {
    if (event.button !== 0 || drag.current) return;
    const handle = event.currentTarget;
    const header = handle.closest('th');
    const controls = header?.querySelector('.sql-head');
    if (!header || !controls) return;

    const style = getComputedStyle(header);
    const padding = [style.paddingLeft, style.paddingRight]
      .reduce((sum, side) => sum + (Number(side.replace(/px$/, '')) || 0), 0);
    drag.current = {
      pointer: event.pointerId,
      startX: event.clientX,
      startWidth: header.getBoundingClientRect().width,
      minimum: Math.ceil(controls.getBoundingClientRect().width + padding),
    };
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    handle.dataset.resizing = '';
  }

  function move(event: React.PointerEvent<HTMLSpanElement>) {
    const current = drag.current;
    if (current?.pointer !== event.pointerId) return;
    const width = Math.round(current.startWidth + event.clientX - current.startX);
    onResize(Math.max(current.minimum, width));
  }

  function end(event: React.PointerEvent<HTMLSpanElement>) {
    if (drag.current?.pointer !== event.pointerId) return;
    drag.current = null;
    delete event.currentTarget.dataset.resizing;
  }

  return (
    <span
      className="sql-column-resize"
      aria-hidden="true"
      onPointerDown={begin}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    />
  );
}
