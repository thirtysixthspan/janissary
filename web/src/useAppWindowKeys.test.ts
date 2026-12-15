import { renderHook } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { useAppWindowKeys } from './useAppWindowKeys';
import type { StateSnapshot, Callbacks } from './window-key-dispatch';
import type { JanusClient } from './shared/ws/ws';
import { createPluginChordRegistry } from './plugins/PluginChords';

vi.mock('./useWindowKeys', () => ({
  useWindowKeys: vi.fn(),
}));

import { useWindowKeys } from './useWindowKeys';

const mockedUseWindowKeys = useWindowKeys as ReturnType<typeof vi.fn>;

function fakeChords() {
  return createPluginChordRegistry();
}

function fakeClient(): JanusClient {
  return { send: vi.fn() } as unknown as JanusClient;
}

function fakeDeps(pickerIdx: number): StateSnapshot & Callbacks {
  return { pickerOpen: true, pickerIdx } as unknown as StateSnapshot & Callbacks;
}

describe('useAppWindowKeys', () => {
  it('passes one and the same ref for both the state and the callbacks side', () => {
    mockedUseWindowKeys.mockClear();
    const deps = fakeDeps(0);
    renderHook(() => useAppWindowKeys(fakeClient(), deps, fakeChords()));

    const [, stateRef, callbacksRef] = mockedUseWindowKeys.mock.calls[0];
    expect(stateRef).toBe(callbacksRef);
    expect(stateRef.current).toBe(deps);
  });

  it('keeps the ref identity stable across a rerender while tracking the newest deps', () => {
    mockedUseWindowKeys.mockClear();
    const first = fakeDeps(0);
    const second = fakeDeps(3);
    const { rerender } = renderHook(
      ({ deps }) => useAppWindowKeys(fakeClient(), deps, fakeChords()),
      { initialProps: { deps: first } },
    );

    const stateRef = mockedUseWindowKeys.mock.calls[0][1];
    rerender({ deps: second });

    expect(mockedUseWindowKeys.mock.calls[1][1]).toBe(stateRef);
    expect(stateRef.current).toBe(second);
  });

  it('forwards the client and plugin chord registry unchanged', () => {
    mockedUseWindowKeys.mockClear();
    const client = fakeClient();
    const chords = fakeChords();
    renderHook(() => useAppWindowKeys(client, fakeDeps(0), chords));

    const call = mockedUseWindowKeys.mock.calls[0];
    expect(call[0]).toBe(client);
    expect(call[3]).toBe(chords);
  });
});
