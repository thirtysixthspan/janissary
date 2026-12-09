import React from 'react';
import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ModelsPayload } from '@shared/plugins/models/shared';
import type { TabPluginClientCapabilities } from '../api';
import { ModelsTab } from './ModelsTab';

const capabilities: TabPluginClientCapabilities = {
  resourceUrl: (reference) => reference,
  intent: async <Result,>() => null as Result,
  copyText: vi.fn(),
  splitAction: null,
  active: true,
  dock: null,
  close: vi.fn(),
  reportFailure: vi.fn(),
};

function payload(refreshing = false): ModelsPayload {
  return {
    groups: [{ label: 'Google', rows: [{ harness: 'opencode', id: 'google/gemini', name: 'Gemini', disabled: false }] }],
    refreshing,
  };
}

function renderTab() {
  const view = render(<ModelsTab payload={payload()} capabilities={capabilities} />);
  const tab = view.container.querySelector<HTMLElement>('.models-tab');
  if (!tab) throw new Error('No models tab');
  return { ...view, tab };
}

function resizeHandle(container: HTMLElement, heading: string) {
  const head = [...container.querySelectorAll<HTMLElement>('.models-column-head')]
    .find((node) => node.textContent === heading);
  const handle = head?.querySelector<HTMLElement>('.models-column-resize');
  const label = head?.querySelector<HTMLElement>('.models-column-label');
  if (!head || !handle || !label) throw new Error(`No resize handle for ${heading}`);

  const capture = vi.fn();
  Object.defineProperty(handle, 'setPointerCapture', { value: capture, configurable: true });
  head.getBoundingClientRect = () => ({ width: 150 }) as DOMRect;
  label.getBoundingClientRect = () => ({ width: 40.2 }) as DOMRect;

  return {
    handle, capture,
    start: () => fireEvent.pointerDown(handle, { pointerId: 1, clientX: 200, button: 0 }),
    move: (clientX: number) => fireEvent.pointerMove(handle, { pointerId: 1, clientX }),
    end: () => fireEvent.pointerUp(handle, { pointerId: 1 }),
  };
}

const template = (tab: HTMLElement) => tab.style.getPropertyValue('--models-columns');

describe('Models tab column resizing', () => {
  it('widens the Model column for the headings and rows during a drag and keeps it on release', () => {
    const { container, tab } = renderTab();
    const resize = resizeHandle(container, 'Model');
    resize.start();
    expect(resize.capture).toHaveBeenCalledWith(1);
    expect(resize.handle.dataset.resizing).toBe('');
    resize.move(300);
    expect(template(tab)).toBe('250px minmax(0, 1.2fr) 7em 3.5em');
    expect(tab.style.getPropertyValue('--models-tracks-width')).toBe('calc(250px + 0px + 7em + 3.5em)');

    resize.end();
    resize.move(400);
    expect(resize.handle.dataset.resizing).toBeUndefined();
    expect(template(tab)).toBe('250px minmax(0, 1.2fr) 7em 3.5em');
  });

  it('stops at the heading label when dragging left', () => {
    const { container, tab } = renderTab();
    const resize = resizeHandle(container, 'Harness');
    resize.start();
    resize.move(0);
    expect(template(tab)).toBe('minmax(0, 1.4fr) minmax(0, 1.2fr) 41px 3.5em');
  });

  it.each([fireEvent.pointerCancel, fireEvent.lostPointerCapture])('clears an interrupted drag (%#)', (interrupt) => {
    const { container, tab } = renderTab();
    const resize = resizeHandle(container, 'Name');
    resize.start();
    resize.move(225);
    interrupt(resize.handle, { pointerId: 1 });
    resize.move(300);
    expect(resize.handle.dataset.resizing).toBeUndefined();
    expect(template(tab)).toBe('minmax(0, 1.4fr) 175px 7em 3.5em');
  });

  it('keeps resized widths when the catalog repaints', () => {
    const { container, tab, rerender } = renderTab();
    const resize = resizeHandle(container, 'Name');
    resize.start();
    resize.move(260);
    resize.end();
    rerender(<ModelsTab payload={payload(true)} capabilities={capabilities} />);
    expect(template(tab)).toBe('minmax(0, 1.4fr) 210px 7em 3.5em');
  });

  it('offers no handle on the actions heading', () => {
    const { container } = renderTab();
    expect(container.querySelectorAll('.models-column-resize')).toHaveLength(3);
    expect(container.querySelector(':scope .models-columns > span:last-child .models-column-resize')).toBeNull();
  });
});
