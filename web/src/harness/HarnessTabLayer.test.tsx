import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TabView } from '@shared/protocol';
import type { HarnessTabView } from '../shared/tab/view-guards';
import type { HarnessTabHandle } from '../shared/tab/handles';
import type { JanusClient } from '../shared/ws/ws';
import { HarnessTabLayer } from './HarnessTabLayer';

const harnessProps = vi.hoisted(() => ({ active: [] as (boolean | undefined)[], focused: 0 }));

vi.mock('./HarnessTab', () => {
  const { forwardRef, useImperativeHandle, createElement } = React;
  return {
    HarnessTab: forwardRef((props: { active?: boolean }, ref) => {
      harnessProps.active.push(props.active);
      useImperativeHandle(ref, () => ({ focus: () => { harnessProps.focused += 1; } }), []);
      return createElement('div', { 'data-testid': 'harness' });
    }),
  };
});

const schedule = [{ id: 's1', spec: 'every 5m', next: 'soon', recurring: true }];

function makeHarnessTab(label: string): HarnessTabView {
  return {
    label, view: 'harness', dotColor: '#f00', groupColor: '#ccc',
    harness: { ptyId: `pty-${label}`, name: 'claude' },
    connections: [], schedule, bufferLines: [], cmdHistory: [],
  } as unknown as HarnessTabView;
}

function makeAgentTab(label: string): TabView {
  return {
    label, dotColor: '#0f0', groupColor: '#ccc',
    connections: [], schedule: [], bufferLines: [], cmdHistory: [],
  } as unknown as TabView;
}

function layer(
  t: HarnessTabView, current: TabView, client: JanusClient = {} as JanusClient,
  { visible = true, harnessHandles = { current: new Map<string, HarnessTabHandle>() } } = {},
) {
  return (
    <HarnessTabLayer
      t={t} current={current} client={client} harnessHandles={harnessHandles} visible={visible} index={0}
    />
  );
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('HarnessTabLayer status windows', () => {
  it('auto-shows the schedule window of the current harness tab', () => {
    const harness = makeHarnessTab('claude');
    render(layer(harness, harness));
    expect(screen.getByText('schedule')).toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(5300); });
    expect(screen.queryByText('schedule')).toBeNull();
  });

  // A harness shown in the other split pane stays mounted and visible while the focused pane's tab
  // changes; its schedule window must not pop up each time that happens.
  it('does not auto-show a harness tab that is not current when the current tab changes', () => {
    const harness = makeHarnessTab('claude');
    const { rerender } = render(layer(harness, makeAgentTab('agent1')));
    expect(screen.queryByText('schedule')).toBeNull();

    rerender(layer(harness, makeAgentTab('agent2')));
    expect(screen.queryByText('schedule')).toBeNull();
  });

  it('opens an ssh harness popup record row through the client with its own label', () => {
    const send = vi.fn();
    const harness = makeHarnessTab('ssh1');
    harness.harness = { ptyId: 'pty-ssh1', name: 'ssh' } as unknown as HarnessTabView['harness'];
    harness.connections = [{ text: 'Agent: task.md', kind: 'acp', recordId: 'record-1' }];
    render(layer(harness, harness, { send } as unknown as JanusClient));

    const row = document.querySelector('.panel-row')!;
    expect(document.querySelector('.status-panels')).toHaveClass('status-panels-interactive');
    fireEvent.click(row);

    expect(send).toHaveBeenCalledWith({
      method: 'openConnectionRecord', params: { tab: 'ssh1', recordId: 'record-1' },
    });
    expect(document.querySelector('.panel-row-transcript')).toBeNull();
  });
});

describe('HarnessTabLayer background child', () => {
  it('keeps a background child hidden, inert, and unfocused until a normal tab switch focuses its terminal', () => {
    harnessProps.active.length = 0;
    harnessProps.focused = 0;
    const caller = makeHarnessTab('caller');
    const child = makeHarnessTab('child');
    const harnessHandles = { current: new Map<string, HarnessTabHandle>() };

    const { rerender } = render(layer(child, caller, undefined, { visible: false, harnessHandles }));
    const wrapper = document.querySelector<HTMLElement>('[data-tab-label="child"]')!;
    expect(wrapper).toHaveAttribute('inert');
    expect(wrapper).not.toBeVisible();
    expect(harnessProps.active.at(-1)).toBe(false);
    expect(harnessProps.focused).toBe(0);

    rerender(layer(child, child, undefined, { visible: true, harnessHandles }));
    expect(wrapper).not.toHaveAttribute('inert');
    expect(wrapper).toBeVisible();
    expect(harnessProps.active.at(-1)).toBe(true);
    expect(harnessProps.focused).toBe(0);

    harnessHandles.current.get('pty-child')?.focus();
    expect(harnessProps.focused).toBe(1);
  });
});
