import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { JanusClient, RequestResult } from '../shared/ws/ws';
import { useSelectionAction } from './useSelectionAction';

const OFFERED = { label: 'Add to playlist', action: 'queue' };

function makeClient(reply?: unknown) {
  const request = vi.fn(async () => ({ ok: true, value: reply === undefined ? OFFERED : reply }));
  const send = vi.fn();
  return { client: { request, send } as unknown as JanusClient, request, send };
}

function deferred<T>() {
  const state = { resolve: undefined as unknown as (value: T) => void };
  const promise = new Promise<T>((resolve) => { state.resolve = resolve; });
  return { promise, resolve: state.resolve };
}

describe('useSelectionAction', () => {
  it('queries for a menu opened on a row inside a multi-row selection', async () => {
    const { client, request } = makeClient();
    const { result } = renderHook(() => useSelectionAction(client, 'files'));

    await act(async () => { result.current.query(['a.mp3', 'b.mp3']); });

    expect(request).toHaveBeenCalledWith({
      method: 'fileNavigatorSelectionAction', params: { label: 'files', paths: ['a.mp3', 'b.mp3'] },
    });
    expect(result.current.entry).toEqual({ label: 'Add to playlist', action: 'queue' });
  });

  it('runs the SQL action for the file that was right-clicked', async () => {
    const { client, request, send } = makeClient({ label: 'Open in SQL tab', action: 'open' });
    const { result } = renderHook(() => useSelectionAction(client, 'files'));

    await act(async () => { result.current.query(['shop.sqlite']); });
    act(() => { result.current.run(); });

    expect(request).toHaveBeenCalledWith({
      method: 'fileNavigatorSelectionAction', params: { label: 'files', paths: ['shop.sqlite'] },
    });
    expect(send).toHaveBeenCalledWith({
      method: 'runFileNavigatorSelectionAction', params: { label: 'files', paths: ['shop.sqlite'], action: 'open' },
    });
  });

  it('clears a previous entry when the next menu resolves to nothing', async () => {
    const { client } = makeClient(null);
    const { result } = renderHook(() => useSelectionAction(client, 'files'));

    await act(async () => { result.current.query(['a.mp3', 'cover.png']); });

    expect(result.current.entry).toBeNull();
  });

  it('ignores an older reply that resolves after the current query', async () => {
    const first = deferred<RequestResult<typeof OFFERED>>();
    const second = deferred<RequestResult<typeof OFFERED>>();
    const request = vi.fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const client = { request, send: vi.fn() } as unknown as JanusClient;
    const { result } = renderHook(() => useSelectionAction(client, 'files'));

    act(() => {
      result.current.query(['first.mp3', 'second.mp3']);
      result.current.query(['third.mp3', 'fourth.mp3']);
    });
    await act(async () => { second.resolve({ ok: true, value: { label: 'Current action', action: 'current' } }); });
    await act(async () => { first.resolve({ ok: true, value: { label: 'Stale action', action: 'stale' } }); });

    expect(result.current.entry).toEqual({ label: 'Current action', action: 'current' });
  });

  it('ignores a pending reply after the menu action is cleared', async () => {
    const pending = deferred<RequestResult<typeof OFFERED>>();
    const client = { request: vi.fn(() => pending.promise), send: vi.fn() } as unknown as JanusClient;
    const { result } = renderHook(() => useSelectionAction(client, 'files'));

    act(() => {
      result.current.query(['first.mp3', 'second.mp3']);
      result.current.clear();
    });
    await act(async () => { pending.resolve({ ok: true, value: OFFERED }); });

    expect(result.current.entry).toBeNull();
  });

  it('sends back the same paths and the action the server just offered', async () => {
    const { client, send } = makeClient();
    const { result } = renderHook(() => useSelectionAction(client, 'files'));
    await act(async () => { result.current.query(['a.mp3', 'b.mp3']); });

    act(() => { result.current.run(); });

    expect(send).toHaveBeenCalledWith({
      method: 'runFileNavigatorSelectionAction',
      params: { label: 'files', paths: ['a.mp3', 'b.mp3'], action: 'queue' },
    });
  });

  it('sends nothing when no entry was offered', () => {
    const { client, send } = makeClient();
    const { result } = renderHook(() => useSelectionAction(client, 'files'));

    act(() => { result.current.run(); });

    expect(send).not.toHaveBeenCalled();
  });
});
