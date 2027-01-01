import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import type { LayoutSizes, LayoutUpdate } from '@shared/protocol';
import type { JanusClient } from './shared/ws/ws';
import { useLayoutState } from './useLayoutState';
import { DEFAULT_REPORTING_PCT, DEFAULT_SIDEBAR_WIDTH_PX, DEFAULT_SPLIT_PCT } from './layout-defaults';

const initialSizes: LayoutSizes = {
  sidebarLeft: DEFAULT_SIDEBAR_WIDTH_PX,
  sidebarRight: DEFAULT_SIDEBAR_WIDTH_PX,
  tabAreaPct: 100 - DEFAULT_REPORTING_PCT,
  splitPct: DEFAULT_SPLIT_PCT,
};

function makeClient() {
  let listener: ((event: LayoutUpdate) => void) | null = null;
  let connectionListener: ((phase: 'connected' | 'reconnecting' | 'escalated') => void) | null = null;
  const reportLayout = vi.fn<JanusClient['reportLayout']>();
  const client = {
    onLayout: (l: (event: LayoutUpdate) => void) => { listener = l; return () => {}; },
    onConnectionStatus: (l: typeof connectionListener) => { connectionListener = l; return () => {}; },
    reportLayout,
  } as unknown as JanusClient;
  return {
    client,
    emitLayout: (event: LayoutUpdate) => listener?.(event),
    emitConnectionStatus: (phase: 'connected' | 'reconnecting' | 'escalated') => connectionListener?.(phase),
    reportLayout,
  };
}

describe('useLayoutState', () => {
  it('a completed sidebar-left drag reports the new sizes to the server', () => {
    const { client, reportLayout } = makeClient();
    const { result } = renderHook(() => useLayoutState(client));
    reportLayout.mockClear();

    act(() => result.current.setSidebarLeftWidth(400));

    expect(result.current.sidebarLeftWidth).toBe(400);
    expect(reportLayout).toHaveBeenCalledExactlyOnceWith({ ...initialSizes, sidebarLeft: 400 });
  });

  it('a completed sidebar-right drag reports the new sizes to the server', () => {
    const { client, reportLayout } = makeClient();
    const { result } = renderHook(() => useLayoutState(client));
    reportLayout.mockClear();

    act(() => result.current.setSidebarRightWidth(250));

    expect(reportLayout).toHaveBeenCalledExactlyOnceWith({ ...initialSizes, sidebarRight: 250 });
  });

  it('a completed reporting-height drag converts back to tabAreaPct (100 - heightPct)', () => {
    const { client, reportLayout } = makeClient();
    const { result } = renderHook(() => useLayoutState(client));
    reportLayout.mockClear();

    act(() => result.current.setReportingHeightPct(40));

    expect(reportLayout).toHaveBeenCalledExactlyOnceWith({ ...initialSizes, tabAreaPct: 60 });
  });

  it('a server-pushed layout event updates state without reporting back (no echo)', () => {
    const { client, emitLayout, reportLayout } = makeClient();
    const { result } = renderHook(() => useLayoutState(client));
    reportLayout.mockClear();

    act(() => emitLayout({ sidebarLeft: 350, splitPct: 63 }));

    expect(result.current.sidebarLeftWidth).toBe(350);
    expect(result.current.splitPct).toBe(63);
    expect(reportLayout).not.toHaveBeenCalled();
  });

  it('reports its initial layout on mount and again when the client reconnects', () => {
    const { client, emitConnectionStatus, reportLayout } = makeClient();
    renderHook(() => useLayoutState(client));

    expect(reportLayout).toHaveBeenCalledExactlyOnceWith(initialSizes);

    act(() => emitConnectionStatus('connected'));

    expect(reportLayout).toHaveBeenNthCalledWith(2, initialSizes);
  });

  it('reports the latest sizes on reconnect after a server update', () => {
    const { client, emitLayout, emitConnectionStatus, reportLayout } = makeClient();
    const { result } = renderHook(() => useLayoutState(client));
    reportLayout.mockClear();

    act(() => emitLayout({
      sidebarLeft: 340, sidebarRight: 260, tabAreaPct: 75, splitPct: 62, focusLeft: 'files',
    }));
    expect(result.current.reportingHeightPct).toBe(25);
    expect(reportLayout).not.toHaveBeenCalled();

    act(() => emitConnectionStatus('connected'));

    expect(reportLayout).toHaveBeenCalledExactlyOnceWith({
      sidebarLeft: 340, sidebarRight: 260, tabAreaPct: 75, splitPct: 62,
    });
  });

  it('reports a manual split divider drag with the other held sizes', () => {
    const { client, reportLayout } = makeClient();
    const { result } = renderHook(() => useLayoutState(client));
    reportLayout.mockClear();

    act(() => result.current.setSplitPct(62));

    expect(result.current.splitPct).toBe(62);
    expect(reportLayout).toHaveBeenCalledExactlyOnceWith({ ...initialSizes, splitPct: 62 });
  });
});
