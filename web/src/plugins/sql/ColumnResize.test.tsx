import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { grid, makeCapabilities, payload, TestDataGrid } from './fixture';

function resizeHandle(column = 'status') {
  const header = screen.getByRole('columnheader', { name: new RegExp(column) });
  const handle = header.querySelector<HTMLElement>('.sql-column-resize');
  const controls = header.querySelector<HTMLElement>('.sql-head');
  if (!handle || !controls) throw new Error(`No resize handle for ${column}`);

  const capture = vi.fn();
  Object.defineProperty(handle, 'setPointerCapture', { value: capture, configurable: true });
  header.getBoundingClientRect = () => ({ width: 150 }) as DOMRect;
  controls.getBoundingClientRect = () => ({ width: 55 }) as DOMRect;

  return {
    header, handle, capture,
    start: () => fireEvent.pointerDown(handle, { pointerId: 1, clientX: 200, button: 0 }),
    move: (clientX: number) => fireEvent.pointerMove(handle, { pointerId: 1, clientX }),
    end: () => fireEvent.pointerUp(handle, { pointerId: 1 }),
  };
}

describe('SQL grid column resizing', () => {
  it('widens the header and its cells during a drag and keeps the width on release', () => {
    const { capabilities, intent } = makeCapabilities();
    render(<TestDataGrid payload={payload()} capabilities={capabilities} />);
    const resize = resizeHandle();
    expect(screen.getByRole('table').querySelector(':scope .sql-gutter .sql-column-resize')).toBeNull();
    resize.start();
    expect(resize.capture).toHaveBeenCalledWith(1);
    expect(resize.handle.dataset.resizing).toBe('');
    resize.move(290);
    expect(resize.header.style.width).toBe('240px');
    expect(screen.getByText('paid').closest('td')?.style.maxWidth).toBe('240px');
    expect(screen.getByRole('columnheader', { name: /id/ }).style.width).toBe('');

    resize.end();
    resize.move(320);
    expect(resize.handle.dataset.resizing).toBeUndefined();
    expect(resize.header.style.width).toBe('240px');
    expect(intent).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTitle('Order by status'));
    expect(intent).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Filter status' }));
    expect(screen.getByRole('button', { name: 'Apply' })).toBeTruthy();
  });

  it('stops at the header controls when dragging left', () => {
    const { capabilities } = makeCapabilities();
    render(<TestDataGrid payload={payload()} capabilities={capabilities} />);
    const resize = resizeHandle();
    resize.header.style.padding = '3px 8px';
    resize.start();
    resize.move(0);
    expect(resize.header.style.minWidth).toBe('71px');
  });

  it.each([fireEvent.pointerCancel, fireEvent.lostPointerCapture])('clears an interrupted drag (%#)', (interrupt) => {
    const { capabilities } = makeCapabilities();
    render(<TestDataGrid payload={payload()} capabilities={capabilities} />);
    const resize = resizeHandle();
    resize.start();
    resize.move(225);
    interrupt(resize.handle, { pointerId: 1 });
    resize.move(300);
    expect(resize.handle.dataset.resizing).toBeUndefined();
    expect(resize.header.style.width).toBe('175px');
  });

  it('keeps the width through a page change and a hide and restore', () => {
    const { capabilities } = makeCapabilities();
    const { rerender } = render(<TestDataGrid payload={payload()} capabilities={capabilities} />);
    const resize = resizeHandle();
    resize.start();
    resize.move(240);
    resize.end();

    const next = grid({ offset: 100 });
    rerender(<TestDataGrid payload={payload({ grid: next })} capabilities={capabilities} />);
    expect(resize.header.style.width).toBe('190px');
    rerender(<TestDataGrid payload={payload({ grid: next, hidden: ['status'] })} capabilities={capabilities} />);
    expect(screen.queryByTitle('Order by status')).toBeNull();
    rerender(<TestDataGrid payload={payload({ grid: next })} capabilities={capabilities} />);
    expect(resizeHandle().header.style.width).toBe('190px');
  });

  it('returns to automatic widths on another object with the same columns', () => {
    const { capabilities } = makeCapabilities();
    const { rerender } = render(<TestDataGrid payload={payload()} capabilities={capabilities} />);
    const resize = resizeHandle();
    resize.start();
    resize.move(230);
    resize.end();

    rerender(<TestDataGrid payload={payload({ object: 'another' })} capabilities={capabilities} />);
    expect(resizeHandle().header.style.width).toBe('');
    rerender(<TestDataGrid payload={payload()} capabilities={capabilities} />);
    expect(resizeHandle().header.style.width).toBe('');
  });
});
