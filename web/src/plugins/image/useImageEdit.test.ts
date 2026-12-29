import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TabDirtyHandle, TabPluginClientCapabilities } from '../api';
import { PluginTabStateStore } from '../tab-state-store';
import type { ImageOperation } from './edit-model';
import { useImageEdit } from './useImageEdit';

const ROTATE: ImageOperation = { kind: 'rotate', direction: 'right' };
const FLIP: ImageOperation = { kind: 'flip', axis: 'horizontal' };

// A save that settles after its body unmounted still starts the confirmation timer, so fake timers
// keep that timer from outliving the test.
beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockImplementation(() => ({
      drawImage: vi.fn(), translate: vi.fn(), rotate: vi.fn(), setTransform: vi.fn(),
    }) as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(() => 'data:image/png;base64,AAAA');
});

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

function makeSource(): HTMLImageElement {
  const source = document.createElement('img');
  Object.defineProperties(source, { naturalWidth: { value: 400 }, naturalHeight: { value: 300 } });
  return source;
}

// One open image tab, backed by the host's own tab state. Docking the tab remounts its body, which
// here is an unmount followed by another `mount`.
function openImageTab() {
  const requests: { resolve: (result: unknown) => void; reject: (error: Error) => void }[] = [];
  const registerDirtyHandle = vi.fn<(handle: TabDirtyHandle | null) => void>();
  const capabilities: TabPluginClientCapabilities = {
    resourceUrl: (reference) => reference,
    intent: <Result,>() => new Promise<Result>((resolve, reject) => {
      requests.push({ resolve: (result) => { resolve(result as Result); }, reject });
    }),
    copyText: vi.fn(),
    splitAction: null,
    active: true,
    dock: null,
    close: vi.fn(),
    registerDirtyHandle,
    reportFailure: vi.fn(),
    tabState: new PluginTabStateStore().forTab('image'),
  };
  const mount = () => {
    const body = renderHook(() => useImageEdit(capabilities));
    body.result.current.sourceRef.current = makeSource();
    return body;
  };
  const mountLoaded = () => {
    const body = mount();
    act(() => { body.result.current.onSourceLoad(makeSource()); });
    return body;
  };
  return { mount, mountLoaded, registerDirtyHandle, requests };
}

type ImageTab = ReturnType<typeof openImageTab>;

function startSave(body: ReturnType<ImageTab['mount']>): Promise<void> {
  let saving!: Promise<void>;
  act(() => { saving = body.result.current.save(); });
  return saving;
}

async function finishSave(tab: ImageTab, saving: Promise<void>) {
  await act(async () => {
    tab.requests[0].resolve({ name: 'photo.png' });
    await saving;
  });
}

describe('useImageEdit restoring edits when the body is mounted again', () => {
  it('starts with no edits when the tab holds none', () => {
    const { result } = openImageTab().mount();

    expect(result.current.model).toEqual({ operations: [], cursor: 0 });
    expect(result.current.dimensions).toBeNull();
    expect(result.current.dirty).toBe(false);
  });

  it('restores the operations, the undo position and the image size as unsaved work', () => {
    const tab = openImageTab();
    const first = tab.mountLoaded();
    act(() => {
      first.result.current.apply(ROTATE);
      first.result.current.apply(FLIP);
      first.result.current.undo();
    });
    first.unmount();

    const { result } = tab.mount();

    expect(result.current.model).toEqual({ operations: [ROTATE, FLIP], cursor: 1 });
    expect(result.current.dimensions).toEqual({ width: 300, height: 400 });
    expect(result.current.dirty).toBe(true);
    expect(tab.registerDirtyHandle.mock.lastCall![0]!.isDirty()).toBe(true);
  });

  it('continues the restored list instead of starting a new one', () => {
    const tab = openImageTab();
    const first = tab.mountLoaded();
    act(() => { first.result.current.apply(ROTATE); });
    first.unmount();

    const { result } = tab.mount();
    act(() => { result.current.apply(FLIP); });

    expect(result.current.model).toEqual({ operations: [ROTATE, FLIP], cursor: 2 });
  });

  it('restores what was last saved, so only edits away from it are unsaved', async () => {
    const tab = openImageTab();
    const first = tab.mountLoaded();
    act(() => { first.result.current.apply(ROTATE); });
    await finishSave(tab, startSave(first));
    first.unmount();

    const { result } = tab.mount();
    expect(result.current.dirty).toBe(false);

    act(() => { result.current.undo(); });
    expect(result.current.dirty).toBe(true);
  });
});

describe('useImageEdit when a save outlives the body that started it', () => {
  function remountDuringSave() {
    const tab = openImageTab();
    const first = tab.mountLoaded();
    act(() => { first.result.current.apply(ROTATE); });
    const saving = startSave(first);
    first.unmount();
    return { tab, saving, second: tab.mount() };
  }

  it('marks the new body saved when the save succeeds', async () => {
    const { tab, saving, second } = remountDuringSave();
    expect(second.result.current.dirty).toBe(true);

    await finishSave(tab, saving);

    expect(second.result.current.dirty).toBe(false);
    expect(tab.registerDirtyHandle.mock.lastCall![0]!.isDirty()).toBe(false);
  });

  it('leaves the new body unsaved when the save fails', async () => {
    const { tab, saving, second } = remountDuringSave();

    await act(async () => {
      tab.requests[0].reject(new Error('write failed'));
      await expect(saving).rejects.toThrow('write failed');
    });

    expect(second.result.current.dirty).toBe(true);
  });

  it('counts only the edits the request carried as saved', async () => {
    const { tab, saving, second } = remountDuringSave();
    act(() => { second.result.current.apply(FLIP); });

    await finishSave(tab, saving);

    expect(second.result.current.dirty).toBe(true);
    act(() => { second.result.current.undo(); });
    expect(second.result.current.dirty).toBe(false);
  });

  it('keeps an edit made in the new body when the old body records its save', async () => {
    const { tab, saving, second } = remountDuringSave();
    act(() => { second.result.current.apply(FLIP); });
    await finishSave(tab, saving);
    second.unmount();

    const { result } = tab.mount();

    expect(result.current.model).toEqual({ operations: [ROTATE, FLIP], cursor: 2 });
    expect(result.current.dirty).toBe(true);
  });
});
