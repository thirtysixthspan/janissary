import React, { useRef } from 'react';

type Drag = { pointer: number; startX: number; startWidth: number; minimum: number };

export function ColumnResizeHandle({ onResize }: { onResize(width: number): void }) {
  const drag = useRef<Drag | null>(null);

  function begin(event: React.PointerEvent<HTMLSpanElement>) {
    if (event.button !== 0 || drag.current) return;
    const handle = event.currentTarget;
    const heading = handle.parentElement;
    const label = heading?.querySelector('.models-column-label');
    if (!heading || !label) return;

    drag.current = {
      pointer: event.pointerId,
      startX: event.clientX,
      startWidth: heading.getBoundingClientRect().width,
      minimum: Math.ceil(label.getBoundingClientRect().width),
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
      className="models-column-resize"
      aria-hidden="true"
      onPointerDown={begin}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    />
  );
}
