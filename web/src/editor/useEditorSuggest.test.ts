import { describe, it, expect, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import type { EditorState } from './model';
import type { JanusClient, RequestResult } from '../shared/ws/ws';
import { useEditorSuggest } from './useEditorSuggest';

function makeState(text: string, cursorLine = 0): EditorState {
  return { lines: text.split('\n'), cursor: { line: cursorLine, col: 0 }, anchor: null };
}

// `Promise.withResolvers` (ES2024) predates this project's `lib` target; a small typed shim keeps
// the tests off the disallowed "extract resolver from `new Promise()`" pattern regardless.
function withResolvers<T>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (reason?: unknown) => void } {
  const state = {
    resolve: undefined as unknown as (value: T) => void,
    reject: undefined as unknown as (reason?: unknown) => void,
  };
  const promise = new Promise<T>((resolve, reject) => { state.resolve = resolve; state.reject = reject; });
  return { promise, resolve: state.resolve, reject: state.reject };
}

function makeClient(personas: string[] = ['summarizer'], hunksQueue: { hunks: { anchor: string; replacement: string }[] }[] = []) {
  const request = vi.fn();
  request.mockResolvedValueOnce({ ok: true, value: { names: personas } });
  for (const reply of hunksQueue) request.mockResolvedValueOnce({ ok: true, value: reply });
  return { client: { request } as unknown as JanusClient, request };
}

// Types the query text (after the leading `>` seeded by openQueryLine) via setQueryLineState.
function typeQuery(result: { current: ReturnType<typeof useEditorSuggest> }, text: string) {
  act(() => { result.current.openQueryLine(0); });
  act(() => {
    result.current.setQueryLineState({ lines: [`>${text}`], cursor: { line: 0, col: text.length + 1 }, anchor: null });
  });
}

describe('useEditorSuggest', () => {
  it('fetches the persona list on mount', async () => {
    const { client } = makeClient(['summarizer', 'reviewer']);
    const { result } = renderHook(() => useEditorSuggest(client, '/open/1', vi.fn(), vi.fn()));
    await waitFor(() => expect(result.current.personas).toEqual(['summarizer', 'reviewer']));
  });

  it('opens the query line seeded with a leading > and closes it', async () => {
    const { client } = makeClient();
    const { result } = renderHook(() => useEditorSuggest(client, '/open/1', vi.fn(), vi.fn()));
    await waitFor(() => expect(result.current.personas).toEqual(['summarizer']));

    act(() => { result.current.openQueryLine(2); });
    expect(result.current.queryLine).toEqual({ anchorLine: 2, state: { lines: ['>'], cursor: { line: 0, col: 1 }, anchor: null } });
    expect(result.current.focusTarget).toBe('query');

    act(() => { result.current.closeQueryLine(); });
    expect(result.current.queryLine).toBeNull();
    expect(result.current.focusTarget).toBe('buffer');
  });

  it('fires an editorSuggest request from the query text and opens the pending set', async () => {
    const { client, request } = makeClient(['summarizer'], [{ hunks: [{ anchor: 'old', replacement: 'new' }] }]);
    const setState = vi.fn();
    const { result } = renderHook(() => useEditorSuggest(client, '/open/1', setState, vi.fn()));
    await waitFor(() => expect(result.current.personas).toEqual(['summarizer']));
    typeQuery(result, ' summarizer rewrite this');

    const bufferState = makeState('old');
    act(() => { result.current.fireOnLine(bufferState); });
    expect(result.current.firingLine).toBe('> summarizer rewrite this');

    expect(request).toHaveBeenCalledWith({
      method: 'editorSuggest',
      params: { url: '/open/1', persona: 'summarizer', content: 'old', prompt: 'rewrite this' },
    });
    await waitFor(() => expect(result.current.pending).not.toBeNull());
    expect(result.current.pending?.hunks).toEqual([{ hunk: { anchor: 'old', replacement: 'new' }, resolved: false }]);
    expect(result.current.firingLine).toBeNull();
  });

  it('discards the reply and does not reopen the pending set when closed while a request is in flight', async () => {
    const { client, request } = makeClient(['summarizer']);
    const { promise, resolve } = withResolvers<RequestResult<{ hunks: { anchor: string; replacement: string }[] }>>();
    request.mockImplementationOnce(() => promise);
    const { result } = renderHook(() => useEditorSuggest(client, '/open/1', vi.fn(), vi.fn()));
    await waitFor(() => expect(result.current.personas).toEqual(['summarizer']));
    typeQuery(result, ' summarizer rewrite this');

    act(() => { result.current.fireOnLine(makeState('old')); });
    expect(result.current.firingLine).toBe('> summarizer rewrite this');

    act(() => { result.current.closeQueryLine(); });
    expect(result.current.queryLine).toBeNull();

    await act(async () => { resolve({ ok: true, value: { hunks: [{ anchor: 'old', replacement: 'new' }] } }); });

    expect(result.current.pending).toBeNull();
    expect(result.current.noSuggestionLine).toBeNull();
    expect(result.current.firingLine).toBeNull();
    expect(result.current.queryLine).toBeNull();
  });

  it('clears the in-flight guard and shows a failure line when the editorSuggest request rejects', async () => {
    const { client, request } = makeClient(['summarizer']);
    const { promise, reject } = withResolvers<RequestResult<{ hunks: { anchor: string; replacement: string }[] }>>();
    request.mockImplementationOnce(() => promise);
    const { result } = renderHook(() => useEditorSuggest(client, '/open/1', vi.fn(), vi.fn()));
    await waitFor(() => expect(result.current.personas).toEqual(['summarizer']));
    typeQuery(result, ' summarizer rewrite this');

    act(() => { result.current.fireOnLine(makeState('old')); });
    expect(result.current.firingLine).toBe('> summarizer rewrite this');

    await act(async () => { reject(new Error('connection lost')); });

    expect(result.current.firingLine).toBeNull();
    expect(result.current.noSuggestionLine).toBe('> summarizer rewrite this');
    expect(result.current.pending).toBeNull();

    request.mockResolvedValueOnce({ ok: true, value: { hunks: [] } });
    act(() => { result.current.fireOnLine(makeState('old')); });
    expect(request).toHaveBeenCalledTimes(3); // persona list + rejected query + the retry
  });

  it('shows no failure line when a cancelled in-flight request rejects', async () => {
    const { client, request } = makeClient(['summarizer']);
    const { promise, reject } = withResolvers<RequestResult<{ hunks: { anchor: string; replacement: string }[] }>>();
    request.mockImplementationOnce(() => promise);
    const { result } = renderHook(() => useEditorSuggest(client, '/open/1', vi.fn(), vi.fn()));
    await waitFor(() => expect(result.current.personas).toEqual(['summarizer']));
    typeQuery(result, ' summarizer rewrite this');

    act(() => { result.current.fireOnLine(makeState('old')); });
    act(() => { result.current.closeQueryLine(); });
    await act(async () => { reject(new Error('connection lost')); });

    expect(result.current.noSuggestionLine).toBeNull();
    expect(result.current.firingLine).toBeNull();
    expect(result.current.queryLine).toBeNull();
    expect(result.current.pending).toBeNull();
  });

  it('leaves the persona list empty when persona discovery rejects', async () => {
    const { promise, reject } = withResolvers<RequestResult<{ names: string[] }>>();
    const request = vi.fn().mockImplementationOnce(() => promise);
    const client = { request } as unknown as JanusClient;
    const { result } = renderHook(() => useEditorSuggest(client, '/open/1', vi.fn(), vi.fn()));

    expect(result.current.personas).toEqual([]);
    await act(async () => { reject(new Error('discovery failed')); });

    expect(result.current.personas).toEqual([]);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('records the query as having no suggestion when the reply has no hunks', async () => {
    const { client } = makeClient(['summarizer'], [{ hunks: [] }]);
    const { result } = renderHook(() => useEditorSuggest(client, '/open/1', vi.fn(), vi.fn()));
    await waitFor(() => expect(result.current.personas).toEqual(['summarizer']));
    typeQuery(result, ' summarizer rewrite this');

    await act(async () => { result.current.fireOnLine(makeState('old')); });

    await waitFor(() => expect(result.current.noSuggestionLine).toBe('> summarizer rewrite this'));
    expect(result.current.pending).toBeNull();
    expect(result.current.firingLine).toBeNull();
    expect(result.current.queryLine).not.toBeNull();
  });

  it('does not fire for a query that is not a valid request', async () => {
    const { client, request } = makeClient(['summarizer']);
    const { result } = renderHook(() => useEditorSuggest(client, '/open/1', vi.fn(), vi.fn()));
    await waitFor(() => expect(result.current.personas).toEqual(['summarizer']));
    typeQuery(result, ' just some text');

    result.current.fireOnLine(makeState('old'));

    expect(request).toHaveBeenCalledTimes(1); // only the initial persona-list fetch
  });

  it('does not fire when no query line is open', async () => {
    const { client, request } = makeClient(['summarizer']);
    const { result } = renderHook(() => useEditorSuggest(client, '/open/1', vi.fn(), vi.fn()));
    await waitFor(() => expect(result.current.personas).toEqual(['summarizer']));

    result.current.fireOnLine(makeState('old'));

    expect(request).toHaveBeenCalledTimes(1);
  });

  it('ignores a second request while one is already pending', async () => {
    const { client, request } = makeClient(['summarizer'], [{ hunks: [{ anchor: 'a', replacement: 'b' }] }]);
    const { result } = renderHook(() => useEditorSuggest(client, '/open/1', vi.fn(), vi.fn()));
    await waitFor(() => expect(result.current.personas).toEqual(['summarizer']));
    typeQuery(result, ' summarizer do it');

    const bufferState = makeState('a');
    await act(async () => { result.current.fireOnLine(bufferState); });
    await waitFor(() => expect(result.current.pending).not.toBeNull());

    result.current.fireOnLine(bufferState);
    expect(request).toHaveBeenCalledTimes(2); // persona list + the one query, never a second query
  });

  it('accepts a hunk through the undo-recording replace, applies it, and closes the query line once all hunks resolve', async () => {
    const { client } = makeClient(['summarizer'], [{ hunks: [{ anchor: 'old text', replacement: 'new text' }] }]);
    let latest: EditorState | undefined;
    const setState = vi.fn();
    const replace = vi.fn((s: EditorState) => { latest = s; });
    const { result } = renderHook(() => useEditorSuggest(client, '/open/1', setState, replace));
    await waitFor(() => expect(result.current.personas).toEqual(['summarizer']));
    typeQuery(result, ' summarizer rewrite');

    const bufferState = makeState('old text');
    await act(async () => { result.current.fireOnLine(bufferState); });
    await waitFor(() => expect(result.current.pending).not.toBeNull());

    act(() => { result.current.acceptHunk(bufferState, 0); });

    expect(replace).toHaveBeenCalledTimes(1);
    expect(latest?.lines).toEqual(['new text']);
    expect(setState).not.toHaveBeenCalled();
    expect(result.current.pending).toBeNull();
    expect(result.current.queryLine).toBeNull();
  });

  it('writes nothing to the buffer when an accepted hunk no longer matches, and keeps the query line open', async () => {
    const { client } = makeClient(['summarizer'], [{ hunks: [{ anchor: 'old text', replacement: 'new text' }] }]);
    const setState = vi.fn();
    const replace = vi.fn();
    const { result } = renderHook(() => useEditorSuggest(client, '/open/1', setState, replace));
    await waitFor(() => expect(result.current.personas).toEqual(['summarizer']));
    typeQuery(result, ' summarizer rewrite');

    await act(async () => { result.current.fireOnLine(makeState('old text')); });
    await waitFor(() => expect(result.current.pending).not.toBeNull());

    act(() => { result.current.acceptHunk(makeState('edited since'), 0); });

    expect(replace).not.toHaveBeenCalled();
    expect(setState).not.toHaveBeenCalled();
    expect(result.current.pending).toBeNull();
    expect(result.current.queryLine?.state.lines).toEqual(['> summarizer rewrite']);
  });

  it('declines every hunk, leaves the buffer unchanged, and keeps the query line open with its text', async () => {
    const { client } = makeClient(['summarizer'], [{ hunks: [{ anchor: 'old text', replacement: 'new text' }] }]);
    const setState = vi.fn();
    const replace = vi.fn();
    const { result } = renderHook(() => useEditorSuggest(client, '/open/1', setState, replace));
    await waitFor(() => expect(result.current.personas).toEqual(['summarizer']));
    typeQuery(result, ' summarizer rewrite');

    const bufferState = makeState('old text');
    await act(async () => { result.current.fireOnLine(bufferState); });
    await waitFor(() => expect(result.current.pending).not.toBeNull());

    act(() => { result.current.declineHunk(bufferState, 0); });

    expect(setState).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
    expect(result.current.pending).toBeNull();
    expect(result.current.queryLine?.state.lines).toEqual(['> summarizer rewrite']);
  });

  it('marks a hunk resolved without finalizing the set when more remain', async () => {
    const { client } = makeClient(['summarizer'], [{
      hunks: [{ anchor: 'a', replacement: '1' }, { anchor: 'b', replacement: '2' }],
    }]);
    const { result } = renderHook(() => useEditorSuggest(client, '/open/1', vi.fn(), vi.fn()));
    await waitFor(() => expect(result.current.personas).toEqual(['summarizer']));
    typeQuery(result, ' summarizer rewrite');

    const bufferState = makeState('a\nb');
    await act(async () => { result.current.fireOnLine(bufferState); });
    await waitFor(() => expect(result.current.pending?.hunks.length).toBe(2));

    act(() => { result.current.declineHunk(bufferState, 1); });

    expect(result.current.pending?.hunks.map((entry) => entry.resolved)).toEqual([false, true]);
  });

  it('resolves hunks out of order and only finalizes once every slot is resolved', async () => {
    const { client } = makeClient(['summarizer'], [{
      hunks: [{ anchor: 'a', replacement: '1' }, { anchor: 'b', replacement: '2' }],
    }]);
    let latest: EditorState | undefined;
    const replace = vi.fn((s: EditorState) => { latest = s; });
    const { result } = renderHook(() => useEditorSuggest(client, '/open/1', vi.fn(), replace));
    await waitFor(() => expect(result.current.personas).toEqual(['summarizer']));
    typeQuery(result, ' summarizer rewrite');

    const bufferState = makeState('a\nb');
    await act(async () => { result.current.fireOnLine(bufferState); });
    await waitFor(() => expect(result.current.pending?.hunks.length).toBe(2));

    act(() => { result.current.acceptHunk(bufferState, 1); });
    expect(result.current.pending?.hunks.map((entry) => entry.resolved)).toEqual([false, true]);
    expect(result.current.pending).not.toBeNull();

    act(() => { result.current.acceptHunk(latest ?? bufferState, 0); });
    expect(result.current.pending).toBeNull();
    expect(latest?.lines).toEqual(['1', '2']);
  });

  it('exits the query into the buffer at the anchor line ± direction, at the given column', async () => {
    const { client } = makeClient();
    const setState = vi.fn();
    const { result } = renderHook(() => useEditorSuggest(client, '/open/1', setState, vi.fn()));
    await waitFor(() => expect(result.current.personas).toEqual(['summarizer']));

    act(() => { result.current.openQueryLine(2); });
    const bufferState: EditorState = { lines: ['one', '', 'two'], cursor: { line: 2, col: 0 }, anchor: null };

    act(() => { result.current.exitQueryToBuffer(-1, 1, bufferState); });

    expect(result.current.focusTarget).toBe('buffer');
    expect(setState).toHaveBeenCalledWith({ ...bufferState, cursor: { line: 1, col: 0 }, anchor: null, goalCol: undefined });
  });

  it('does not exit the query when there is no buffer line in that direction', async () => {
    const { client } = makeClient();
    const setState = vi.fn();
    const { result } = renderHook(() => useEditorSuggest(client, '/open/1', setState, vi.fn()));
    await waitFor(() => expect(result.current.personas).toEqual(['summarizer']));

    act(() => { result.current.openQueryLine(0); });
    const bufferState: EditorState = { lines: [''], cursor: { line: 0, col: 0 }, anchor: null };

    act(() => { result.current.exitQueryToBuffer(-1, 0, bufferState); });

    expect(setState).not.toHaveBeenCalled();
    expect(result.current.focusTarget).toBe('query');
  });

  it('enters the query from the buffer at its first line when moving down, last line when moving up', async () => {
    const { client } = makeClient();
    const { result } = renderHook(() => useEditorSuggest(client, '/open/1', vi.fn(), vi.fn()));
    await waitFor(() => expect(result.current.personas).toEqual(['summarizer']));

    act(() => { result.current.openQueryLine(1); });
    act(() => {
      result.current.setQueryLineState({ lines: ['> summarizer', 'more text'], cursor: { line: 0, col: 0 }, anchor: null });
    });

    act(() => { result.current.enterQueryFromBuffer(1, 3); });
    expect(result.current.focusTarget).toBe('query');
    expect(result.current.queryLine?.state.cursor).toEqual({ line: 0, col: 3 });

    act(() => { result.current.enterQueryFromBuffer(-1, 3); });
    expect(result.current.queryLine?.state.cursor).toEqual({ line: 1, col: 3 });
  });

  it('applyQueryAction saves via the onSave passed in, and edits the query line text', async () => {
    const { client } = makeClient();
    const onSave = vi.fn();
    const { result } = renderHook(() => useEditorSuggest(client, '/open/1', vi.fn(), vi.fn(), onSave));
    await waitFor(() => expect(result.current.personas).toEqual(['summarizer']));

    act(() => { result.current.openQueryLine(0); });
    act(() => { result.current.applyQueryAction({ kind: 'save' }, 20); });
    expect(onSave).toHaveBeenCalledOnce();

    act(() => { result.current.applyQueryAction({ kind: 'insert', text: 'x' }, 20); });
    expect(result.current.queryLine?.state.lines).toEqual(['>x']);
  });

  it('does not carry undo history from a previous query session into a freshly opened one', async () => {
    const { client } = makeClient();
    const { result } = renderHook(() => useEditorSuggest(client, '/open/1', vi.fn(), vi.fn()));
    await waitFor(() => expect(result.current.personas).toEqual(['summarizer']));

    act(() => { result.current.openQueryLine(0); });
    act(() => { result.current.applyQueryAction({ kind: 'insert', text: 'x' }, 20); });
    act(() => { result.current.closeQueryLine(); });

    act(() => { result.current.openQueryLine(0); });
    act(() => { result.current.applyQueryAction({ kind: 'undo' }, 20); });
    expect(result.current.queryLine?.state.lines).toEqual(['>']);
  });

  it('is a no-op resolving an already-resolved hunk', async () => {
    const { client } = makeClient(['summarizer'], [{
      hunks: [{ anchor: 'a', replacement: '1' }, { anchor: 'b', replacement: '2' }],
    }]);
    const { result } = renderHook(() => useEditorSuggest(client, '/open/1', vi.fn(), vi.fn()));
    await waitFor(() => expect(result.current.personas).toEqual(['summarizer']));
    typeQuery(result, ' summarizer rewrite');

    const bufferState = makeState('a\nb');
    await act(async () => { result.current.fireOnLine(bufferState); });
    await waitFor(() => expect(result.current.pending?.hunks.length).toBe(2));

    act(() => { result.current.declineHunk(bufferState, 0); });
    act(() => { result.current.declineHunk(bufferState, 0); });

    expect(result.current.pending?.hunks.map((entry) => entry.resolved)).toEqual([true, false]);
  });

  it('ignores accept and decline calls whose index is no longer in the pending set', async () => {
    const { client } = makeClient(['summarizer'], [{ hunks: [{ anchor: 'old text', replacement: 'new text' }] }]);
    const setState = vi.fn();
    const replace = vi.fn();
    const { result } = renderHook(() => useEditorSuggest(client, '/open/1', setState, replace));
    await waitFor(() => expect(result.current.personas).toEqual(['summarizer']));
    typeQuery(result, ' summarizer rewrite');

    const bufferState = makeState('old text');
    await act(async () => { result.current.fireOnLine(bufferState); });
    await waitFor(() => expect(result.current.pending?.hunks.length).toBe(1));
    const pending = result.current.pending;

    expect(() => {
      act(() => {
        result.current.acceptHunk(bufferState, 1);
        result.current.acceptHunk(bufferState, -1);
        result.current.declineHunk(bufferState, 1);
        result.current.declineHunk(bufferState, -1);
      });
    }).not.toThrow();
    expect(replace).not.toHaveBeenCalled();
    expect(setState).not.toHaveBeenCalled();
    expect(result.current.pending).toBe(pending);
    expect(result.current.queryLine).not.toBeNull();
  });
});
