import { describe, it, expect, expectTypeOf, vi, beforeEach, afterEach } from 'vitest';
import { JanusClient } from './ws';
import type { RequestResult } from './rpc-exchange';
import type { StateEvent } from '@shared/protocol';

describe('JanusClient', () => {
  let messageHandler: ((event: { data: string }) => void) | undefined;
  // The socket ending is an event the client has to hear, so the fake records that handler too and
  // the tests below fire it. `close()` on a real socket only requests the close; the event follows.
  let closeHandler: (() => void) | undefined;
  const wsMockProps = () => ({
    readyState: 1,
    send: vi.fn(),
    addEventListener: vi.fn((_event: string, handler: (...args: unknown[]) => void) => {
      switch (_event) {
      case 'open': { /* stored but unused in tests */ break; }
      case 'message': { messageHandler = handler as (event: { data: string }) => void; break; }
      case 'close': { closeHandler = handler as () => void; break; }
      // No default
      }
    }),
    close: vi.fn(),
  });
  let inst: ReturnType<typeof wsMockProps>;

  beforeEach(() => {
    vi.useFakeTimers();
    messageHandler = undefined;
    closeHandler = undefined;
    inst = wsMockProps();
    const wsCtor = function () { return inst; } as unknown as typeof WebSocket;
    (wsCtor as unknown as Record<string, number>).OPEN = 1;
    (wsCtor as unknown as Record<string, number>).CONNECTING = 0;
    (wsCtor as unknown as Record<string, number>).CLOSING = 2;
    (wsCtor as unknown as Record<string, number>).CLOSED = 3;
    vi.stubGlobal('WebSocket', wsCtor);
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('constructor registers message and open handlers on the socket', () => {
    const client = new JanusClient();
    expect(inst.addEventListener).toHaveBeenCalledWith('message', expect.any(Function));
    expect(inst.addEventListener).toHaveBeenCalledWith('open', expect.any(Function));
    expect(client).toBeInstanceOf(JanusClient);
  });

  it('delivers and unsubscribes one-shot native notification events', () => {
    const client = new JanusClient();
    const listener = vi.fn();
    const unsubscribe = client.onNativeNotification(listener);
    const event = {
      t: 'native-notification', tab: 'build', from: 'Build agent', message: 'Question',
      category: 'warning', desktop: true, volume: 0.8,
    };
    const { t, ...params } = event;
    const frame = JSON.stringify({ jsonrpc: '2.0', method: t, params });
    messageHandler!({ data: frame });
    expect(listener).toHaveBeenCalledExactlyOnceWith(event);
    unsubscribe();
    messageHandler!({ data: frame });
    expect(listener).toHaveBeenCalledOnce();
    client.dispose();
  });

  it('send writes JSON to the socket when open', () => {
    const client = new JanusClient();
    client.send({ method: 'closeHarnessLaunch', params: {} });
    expect(inst.send).toHaveBeenCalledWith(
      expect.stringContaining('"method":"closeHarnessLaunch"'),
    );
  });

  it('send is silent when the socket is not open', () => {
    inst.readyState = 3;
    const client = new JanusClient();
    client.send({ method: 'closeHarnessLaunch', params: {} });
    expect(inst.send).not.toHaveBeenCalled();
  });

  it('request resolves with the server reply via a JSON-RPC response', async () => {
    const client = new JanusClient();
    const promise = client.request<string>({ method: 'closeHarnessLaunch', params: {} });
    expect(JSON.parse(inst.send.mock.calls.at(-1)![0])).toEqual({
      jsonrpc: '2.0', id: 1, method: 'closeHarnessLaunch', params: {},
    });
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', id: 1, result: 'bar' }) });
    await expect(promise).resolves.toEqual({ ok: true, value: 'bar' });
  });

  it('send writes a notification without an id and request numbering ignores notifications', async () => {
    const client = new JanusClient();
    client.send({ method: 'closeHarnessLaunch', params: {} });
    expect(JSON.parse(inst.send.mock.calls.at(-1)![0])).toEqual({
      jsonrpc: '2.0', method: 'closeHarnessLaunch', params: {},
    });
    const promise = client.request<string>({ method: 'closeHarnessLaunch', params: {} });
    expect(JSON.parse(inst.send.mock.calls.at(-1)![0])).toEqual({
      jsonrpc: '2.0', id: 1, method: 'closeHarnessLaunch', params: {},
    });
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', id: 1, result: 'bar' }) });
    await expect(promise).resolves.toEqual({ ok: true, value: 'bar' });
  });

  it('request resolves a server error with its code', async () => {
    const client = new JanusClient();
    const promise = client.request<string>({ method: 'closeHarnessLaunch', params: {} });
    messageHandler!({
      data: JSON.stringify({ jsonrpc: '2.0', id: 1, error: { code: 1001, message: 'stale buffer' } }),
    });
    await expect(promise).resolves.toEqual({ ok: false, error: 'stale buffer', code: 1001 });
  });

  it('does not dispatch a frame carrying only the old t discriminant as an event', () => {
    const client = new JanusClient();
    const listener = vi.fn();
    client.onToast(listener);
    expect(() => messageHandler!({
      data: JSON.stringify({ t: 'toast', from: 'janus', message: 'one' }),
    })).not.toThrow();
    expect(listener).not.toHaveBeenCalled();
  });

  it('drops malformed and non-record frames without throwing', () => {
    new JanusClient();
    expect(() => messageHandler!({ data: '{not json' })).not.toThrow();
    expect(() => messageHandler!({ data: '123' })).not.toThrow();
    expect(() => messageHandler!({ data: 'null' })).not.toThrow();
    expect(() => messageHandler!({ data: '"frame"' })).not.toThrow();
    expect(() => messageHandler!({ data: '[]' })).not.toThrow();
  });

  it('routes a method notification frame to its server-event handler', () => {
    const client = new JanusClient();
    const listener = vi.fn();
    client.onToast(listener);
    messageHandler!({
      data: JSON.stringify({
        jsonrpc: '2.0', method: 'toast',
        params: { from: 'janus', message: 'one', color: '#abc' },
      }),
    });
    expect(listener).toHaveBeenCalledExactlyOnceWith({ from: 'janus', message: 'one', color: '#abc' });
  });

  it('throws naming the kind on a method frame it does not recognize', () => {
    new JanusClient();
    expect(() => messageHandler!({
      data: JSON.stringify({ jsonrpc: '2.0', method: 'phantom-event', params: {} }),
    })).toThrow('Unhandled server event: phantom-event');
  });

  it('throws naming the method on a frame whose params.t names a known kind', () => {
    const client = new JanusClient();
    const listener = vi.fn();
    client.onToast(listener);
    expect(() => messageHandler!({
      data: JSON.stringify({
        jsonrpc: '2.0', method: 'phantom-event',
        params: { t: 'toast', from: 'janus', message: 'one' },
      }),
    })).toThrow('Unhandled server event: phantom-event');
    expect(listener).not.toHaveBeenCalled();
  });

  it('dispatches by the method on a frame whose params.t names another kind', () => {
    const client = new JanusClient();
    const listener = vi.fn();
    const clearListener = vi.fn();
    client.onToast(listener);
    client.onToastClear(clearListener);
    messageHandler!({
      data: JSON.stringify({
        jsonrpc: '2.0', method: 'toast',
        params: { t: 'toast-clear', from: 'janus', message: 'one', color: '#abc' },
      }),
    });
    expect(listener).toHaveBeenCalledExactlyOnceWith({ from: 'janus', message: 'one', color: '#abc' });
    expect(clearListener).not.toHaveBeenCalled();
  });

  it('infers a mapped method reply from RpcResults without a generic argument', async () => {
    const client = new JanusClient();
    const promise = client.request({ method: 'remoteSession', params: { action: 'detach', label: 'work' } });
    expectTypeOf(promise).toEqualTypeOf<Promise<RequestResult<boolean>>>();
    // @ts-expect-error A remoteSession reply is boolean, not the project file list.
    const wrongReply: Promise<RequestResult<{ root: string; paths: string[] }>> = promise;
    void wrongReply;
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', id: 1, result: true }) });
    await expect(promise).resolves.toEqual({ ok: true, value: true });
  });

  it('keeps the caller-supplied result type for pluginIntent', async () => {
    const client = new JanusClient();
    const promise = client.request<{ done: boolean }>({
      method: 'pluginIntent', params: { tab: 'video', intent: 'capture-frame', payload: {} },
    });
    expectTypeOf(promise).toEqualTypeOf<Promise<RequestResult<{ done: boolean }>>>();
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', id: 1, result: { done: true } }) });
    await expect(promise).resolves.toEqual({ ok: true, value: { done: true } });
  });

  it.each([
    { deadline: 'with a deadline', options: { timeoutMs: 100 } },
    { deadline: 'without a deadline', options: undefined },
  ])('rejects a circular plugin payload $deadline without sending or retaining work', async ({ options }) => {
    const client = new JanusClient();
    const timersBeforeRequest = vi.getTimerCount();
    const payload: { self?: unknown } = {};
    payload.self = payload;

    const promise = client.request({
      method: 'pluginIntent', params: { tab: 'video', intent: 'capture-frame', payload },
    }, options);

    await expect(promise).rejects.toMatchObject({ name: 'TypeError', message: expect.stringMatching(/circular/i) });
    expect(inst.send).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(timersBeforeRequest);
  });

  it('settles a plugin request when the reply arrives synchronously during send', async () => {
    const client = new JanusClient();
    const timersBeforeRequest = vi.getTimerCount();
    inst.send.mockImplementationOnce((data: string) => {
      const { id } = JSON.parse(data) as { id: number };
      messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', id, result: { done: true } }) });
    });

    const promise = client.request({
      method: 'pluginIntent', params: { tab: 'video', intent: 'capture-frame', payload: {} },
    }, { timeoutMs: 100 });

    await expect(promise).resolves.toEqual({ ok: true, value: { done: true } });
    expect(vi.getTimerCount()).toBe(timersBeforeRequest);
  });

  it('settles a silent request at its deadline and ignores a late reply', async () => {
    const client = new JanusClient();
    const timersBeforeRequest = vi.getTimerCount();
    const promise = client.request<string>({ method: 'closeHarnessLaunch', params: {} }, { timeoutMs: 100 });

    await vi.advanceTimersByTimeAsync(100);

    await expect(promise).resolves.toEqual({ ok: false, error: 'request timed out' });
    expect(() => messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', id: 1, result: 'late' }) })).not.toThrow();
    expect(vi.getTimerCount()).toBe(timersBeforeRequest);
  });

  it('clears a request deadline when its reply arrives first', async () => {
    const client = new JanusClient();
    const timersBeforeRequest = vi.getTimerCount();
    const promise = client.request<string>({ method: 'closeHarnessLaunch', params: {} }, { timeoutMs: 100 });

    await vi.advanceTimersByTimeAsync(99);

    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', id: 1, result: 'bar' }) });
    await vi.advanceTimersByTimeAsync(1);

    await expect(promise).resolves.toEqual({ ok: true, value: 'bar' });
    expect(vi.getTimerCount()).toBe(timersBeforeRequest);
  });

  it('clears a request deadline when the connection ends first', async () => {
    const client = new JanusClient();
    const timersBeforeRequest = vi.getTimerCount();
    const promise = client.request<string>({ method: 'closeHarnessLaunch', params: {} }, { timeoutMs: 100 });

    closeHandler!();

    await expect(promise).resolves.toEqual({ ok: false, error: 'connection closed' });
    expect(vi.getTimerCount()).toBe(timersBeforeRequest);
  });

  it('request resolves with a failed result and no error when socket is closed', async () => {
    inst.readyState = 3;
    const client = new JanusClient();
    await expect(client.request({ method: 'closeHarnessLaunch', params: {} })).resolves.toEqual({ ok: false });
  });

  it('onState listener is called when a state event arrives', () => {
    const client = new JanusClient();
    const listener = vi.fn();
    client.onState(listener);
    messageHandler!({
      data: JSON.stringify({
        jsonrpc: '2.0', method: 'state', params: {
          tabs: [], activeTab: 0, secondaryTab: 2, tabNameMaxLength: 20,
          activeTabNameMaxLength: 40, clipboardHistoryMaxEntries: 15,
          globalHistory: [], syntaxTheme: 'monokai', theme: 'dark', tasks: [],
          profiles: [], projectDir: '/tmp', version: '1.2.3',
          disabledApplicationCommands: [],
          harnessLaunch: { names: ['claude'], models: { claude: ['opus'] } },
        },
      }),
    });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({
      t: 'state', tabs: [], activeTab: 0, secondaryTab: 2,
      tabNameMaxLength: 20, activeTabNameMaxLength: 40, clipboardHistoryMaxEntries: 15, globalHistory: [],
      syntaxTheme: 'monokai', theme: 'dark', tasks: [],
      profiles: [], projectDir: '/tmp', version: '1.2.3',
      disabledApplicationCommands: [],
      harnessLaunch: { names: ['claude'], models: { claude: ['opus'] } }, scheduleLaunch: null,
    });
  });

  it('forwards every field of a complete snapshot to each subscriber', () => {
    const client = new JanusClient();
    const first = vi.fn();
    const second = vi.fn();
    client.onState(first);
    client.onState(second);
    const snapshot: StateEvent = {
      t: 'state', tabs: [], activeTab: 1, secondaryTab: 3,
      tabNameMaxLength: 23, activeTabNameMaxLength: 71, clipboardHistoryMaxEntries: 15, globalHistory: ['history'],
      syntaxTheme: 'monokai', theme: 'light', tasks: [],
      profiles: [], projectDir: '/project', version: '7.8.9',
      disabledApplicationCommands: [{ name: 'theme', aliases: [], forms: ['theme'] }],
      harnessLaunch: { names: ['claude'], models: { claude: ['opus'] }, autoApprove: ['claude'], autoResume: [], roleEntries: [], launchableRoleNames: [] },
      scheduleLaunch: { targets: ['agent'], active: 'agent', runscripts: [] },
    };
    const { t, ...params } = snapshot;
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: t, params }) });
    expect(first).toHaveBeenCalledExactlyOnceWith(snapshot);
    expect(second).toHaveBeenCalledExactlyOnceWith(snapshot);
  });

  it.each([undefined, null])('normalizes %s dialog fields to null', (missing) => {
    const client = new JanusClient();
    const listener = vi.fn();
    client.onState(listener);
    messageHandler!({ data: JSON.stringify({
      jsonrpc: '2.0', method: 'state', params: {
        tabs: [], activeTab: 0, harnessLaunch: missing, scheduleLaunch: missing,
        tabNameMaxLength: 16, activeTabNameMaxLength: 50, globalHistory: [], syntaxTheme: 'monokai',
        theme: 'dark', tasks: [], profiles: [], projectDir: '/project', version: '1.2.3',
        disabledApplicationCommands: [],
      },
    }) });
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ harnessLaunch: null, scheduleLaunch: null, activeTabNameMaxLength: 50,
    }));
  });

  it('hands a listener that subscribes after a snapshot arrived the latest snapshot at once', () => {
    const client = new JanusClient();
    const snapshot = (activeTab: number) => ({
      t: 'state', tabs: [], activeTab, tabNameMaxLength: 20, activeTabNameMaxLength: 40,
      globalHistory: [], syntaxTheme: 'monokai', theme: 'dark', tasks: [],
      profiles: [], projectDir: '/tmp', version: '1.2.3', harnessLaunch: null, scheduleLaunch: null,
      disabledApplicationCommands: [],
    });
    const frameOf = (event: ReturnType<typeof snapshot>) => {
      const { t, ...params } = event;
      return JSON.stringify({ jsonrpc: '2.0', method: t, params });
    };
    messageHandler!({ data: frameOf(snapshot(0)) });
    messageHandler!({ data: frameOf(snapshot(1)) });
    const late = vi.fn();
    client.onState(late);
    expect(late).toHaveBeenCalledExactlyOnceWith(snapshot(1));

    client.dispose();
    const afterDispose = vi.fn();
    client.onState(afterDispose);
    expect(afterDispose).not.toHaveBeenCalled();
  });

  it('onState unsubscribe stops the listener from being called', () => {
    const client = new JanusClient();
    const listener = vi.fn();
    const unsub = client.onState(listener);
    unsub();
    messageHandler!({
      data: JSON.stringify({
        jsonrpc: '2.0', method: 'state', params: {
          tabs: [], activeTab: 0, tabNameMaxLength: 20,
          globalHistory: [], syntaxTheme: 'monokai', theme: 'dark', tasks: [],
          profiles: [], projectDir: '/tmp', version: '1.2.3', disabledApplicationCommands: [],
        },
      }),
    });
    expect(listener).not.toHaveBeenCalled();
  });

  it('onPtyExit listener is called on pty-exit event', () => {
    const client = new JanusClient();
    const listener = vi.fn();
    client.onPtyExit(listener);
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'pty-exit', params: { id: 'tab-1', exitCode: 0 } }) });
    expect(listener).toHaveBeenCalledWith('tab-1', 0);
  });

  it('attachPty flushes buffered data then routes live', () => {
    const client = new JanusClient();
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'pty', params: { id: 'tab-1', data: 'hello' } }) });
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'pty', params: { id: 'tab-1', data: ' world' } }) });
    const handler = vi.fn();
    client.attachPty('tab-1', handler);
    expect(handler).toHaveBeenCalledWith('hello');
    expect(handler).toHaveBeenCalledWith(' world');
    handler.mockClear();
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'pty', params: { id: 'tab-1', data: 'live' } }) });
    expect(handler).toHaveBeenCalledWith('live');
  });

  it('a superseded attachment can detach without silencing its replacement', () => {
    const client = new JanusClient();
    const original = vi.fn();
    const detachOriginal = client.attachPty('tab-1', original);
    const replacement = vi.fn();
    client.attachPty('tab-1', replacement);

    detachOriginal();
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'pty', params: { id: 'tab-1', data: 'live' } }) });

    expect(original).not.toHaveBeenCalled();
    expect(replacement).toHaveBeenCalledExactlyOnceWith('live');
  });

  it('saveFile resolves with the request result on success', async () => {
    const client = new JanusClient();
    const promise = client.saveFile('/file.txt', 'content');
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', id: 1, result: null }) });
    await expect(promise).resolves.toEqual({ ok: true, value: null });
  });

  it('saveFile passes a server error and its code through unchanged', async () => {
    const client = new JanusClient();
    const promise = client.saveFile('/file.txt', 'content');
    messageHandler!({
      data: JSON.stringify({
        jsonrpc: '2.0', id: 1,
        error: { code: 1001, message: 'This file changed on disk since it was loaded' },
      }),
    });
    await expect(promise).resolves.toEqual({
      ok: false, error: 'This file changed on disk since it was loaded', code: 1001,
    });
  });

  it('saveFile resolves with "not connected" when socket is closed', async () => {
    inst.readyState = 3;
    const client = new JanusClient();
    await expect(client.saveFile('/file.txt', 'content'))
      .resolves.toEqual({ ok: false, error: 'not connected' });
  });

  it('resourceUrl appends the page\'s session token, percent-encoded', () => {
    history.replaceState(null, '', '/?token=s3cr3t%2Ftoken');
    expect(new JanusClient().resourceUrl('/open/abc')).toBe('/open/abc?token=s3cr3t%2Ftoken');
  });

  it('resourceUrl sends an empty token when the page has none, rather than omitting the parameter', () => {
    history.replaceState(null, '', '/');
    expect(new JanusClient().resourceUrl('/open/abc')).toBe('/open/abc?token=');
  });

  it('readFile resolves with the body text, fetching the URL resourceUrl builds', async () => {
    history.replaceState(null, '', '/?token=abc');
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, text: () => Promise.resolve('line one\n') });
    vi.stubGlobal('fetch', fetchMock);
    const client = new JanusClient();

    await expect(client.readFile('/open/1')).resolves.toBe('line one\n');
    expect(fetchMock).toHaveBeenCalledWith('/open/1?token=abc');
  });

  it('readFile throws with the status when the response is not ok', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404, text: () => Promise.resolve('') }));
    const client = new JanusClient();
    await expect(client.readFile('/open/missing')).rejects.toThrow('HTTP 404');
  });

  it('bye event closes the window', () => {
    const closeSpy = vi.spyOn(globalThis, 'close').mockImplementation(() => {});
    new JanusClient();
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'bye', params: {} }) });
    expect(closeSpy).toHaveBeenCalledOnce();
    closeSpy.mockRestore();
  });

  it('renameTab sends a renameTab RPC', () => {
    const client = new JanusClient();
    client.renameTab(0, 'new name');
    expect(inst.send).toHaveBeenCalledWith(
      expect.stringContaining('"method":"renameTab"'),
    );
  });

  it('editorSync sends an editorSync RPC', () => {
    const client = new JanusClient();
    client.editorSync('/file.txt', 'content');
    expect(inst.send).toHaveBeenCalledWith(
      expect.stringContaining('"method":"editorSync"'),
    );
  });

  it('editorSync waits for its acknowledgement', async () => {
    const client = new JanusClient();
    let finished = false;
    const sync = async () => {
      const result = await client.editorSync('/open/1', 'draft');
      finished = true;
      return result;
    };
    const pending = sync();
    await Promise.resolve();
    expect(finished).toBe(false);
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', id: 1, result: 'ok' }) });
    await expect(pending).resolves.toEqual({ ok: true, value: 'ok' });
  });

  it('editorSync reports an interrupted acknowledgement as failure', async () => {
    const client = new JanusClient();
    const pending = client.editorSync('/open/1', 'draft');
    closeHandler!();
    await expect(pending).resolves.toEqual({ ok: false, error: 'connection closed' });
  });

  it('editorSync times out while the socket remains open', async () => {
    const client = new JanusClient();
    const pending = client.editorSync('/open/1', 'draft');

    await vi.advanceTimersByTimeAsync(10_000);

    await expect(pending).resolves.toEqual({ ok: false, error: 'request timed out' });
  });

  it('saveFile times out without treating a possibly completed write as successful', async () => {
    const client = new JanusClient();
    const pending = client.saveFile('/file.txt', 'content');

    await vi.advanceTimersByTimeAsync(30_000);

    await expect(pending).resolves.toEqual({ ok: false, error: 'request timed out' });
    expect(() => messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', id: 1, result: 'late' }) })).not.toThrow();
  });

  it('editorSync reports a closed socket as unacknowledged', async () => {
    inst.readyState = 3;
    const client = new JanusClient();
    await expect(client.editorSync('/open/1', 'draft')).resolves.toEqual({ ok: false });
    expect(inst.send).not.toHaveBeenCalled();
  });

  it('collect-tree-state answers with the registered collector records as a notification', () => {
    const client = new JanusClient();
    client.registerStateCollector('fileNavigatorSelections', () => [
      { label: 'navigator', cursor: 'src/a.ts', anchor: 'src', selected: ['src', 'src/a.ts'] },
    ]);

    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'collect-tree-state', params: { id: 9 } }) });

    expect(inst.send).toHaveBeenCalledWith(JSON.stringify({
      jsonrpc: '2.0', method: 'reportFileNavigatorSelection',
      params: { id: 9, navigators: [{ label: 'navigator', cursor: 'src/a.ts', anchor: 'src', selected: ['src', 'src/a.ts'] }] },
    }));
  });

  it('collect-tree-state replies with no records when no collector is registered', () => {
    new JanusClient();

    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'collect-tree-state', params: { id: 4 } }) });

    expect(inst.send).toHaveBeenCalledWith(
      expect.stringContaining('"params":{"id":4,"navigators":[]}'),
    );
  });

  it('registerStateCollector returns an unregister that stops the collector being consulted', () => {
    const client = new JanusClient();
    const collect = vi.fn().mockReturnValue([{ label: 'files', selected: ['src'] }]);
    const unregister = client.registerStateCollector('fileNavigatorSelections', collect);

    unregister();
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'collect-tree-state', params: { id: 7 } }) });

    expect(collect).not.toHaveBeenCalled();
    expect(inst.send).toHaveBeenCalledWith(
      expect.stringContaining('"params":{"id":7,"navigators":[]}'),
    );
  });

  it('dispose closes the socket', () => {
    const client = new JanusClient();
    client.dispose();
    expect(inst.close).toHaveBeenCalledOnce();
  });

  it('dispose stops state listeners being called for a later state event', () => {
    const client = new JanusClient();
    const listener = vi.fn();
    client.onState(listener);

    client.dispose();
    messageHandler!({
      data: JSON.stringify({
        jsonrpc: '2.0', method: 'state', params: {
          tabs: [], activeTab: 0, tabNameMaxLength: 20,
          globalHistory: [], syntaxTheme: 'monokai', theme: 'dark', tasks: [],
          profiles: [], projectDir: '/tmp', version: '1.2.3', disabledApplicationCommands: [],
        },
      }),
    });

    expect(listener).not.toHaveBeenCalled();
  });

  it('delivers a toast event to registered listeners', () => {
    const client = new JanusClient();
    const listener = vi.fn();
    client.onToast(listener);

    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'toast', params: { from: 'janus', message: 'one', color: '#abc' } }) });

    expect(listener).toHaveBeenCalledWith({ from: 'janus', message: 'one', color: '#abc' });
  });

  it('applies only newer run updates bound to the matching monitor tab', () => {
    const client = new JanusClient();
    const listener = vi.fn<(snapshot: StateEvent) => void>();
    const second = vi.fn();
    client.onState(listener);
    client.onState(second);
    const tab = {
      label: 'monitor', plugin: { id: 'agent-monitor', schemaVersion: 1, payload: { runId: 'run-a' } },
    };
    const other = { label: 'other', plugin: { ...tab.plugin, id: 'other' } };
    messageHandler!({ data: JSON.stringify({
      jsonrpc: '2.0', method: 'state', params: {
        tabs: [other, tab], activeTab: 1, tabNameMaxLength: 20, globalHistory: [],
        syntaxTheme: 'monokai', theme: 'dark', tasks: [], profiles: [], projectDir: '/tmp', version: '1.2.3',
        disabledApplicationCommands: [],
      },
    }) });
    const projection = { id: 'run-a', revision: 3, task: 'task.md', status: 'Running', activity: [] };
    const update = (view: typeof projection, label = 'monitor') =>
      messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'agent-run-updated', params: { tab: label, view } }) });

    update(projection);
    expect(listener).toHaveBeenCalledTimes(2);
    const initial = listener.mock.calls[0][0];
    const accepted = listener.mock.calls[1][0];
    expect(accepted.tabs).not.toBe(initial.tabs);
    expect(accepted.tabs[0]).toBe(initial.tabs[0]);
    expect(accepted.tabs[1]).not.toBe(initial.tabs[1]);
    expect(accepted.tabs[1].agentRun).toEqual(projection);

    update({ ...projection, revision: 2, task: 'stale.md' });
    expect(listener).toHaveBeenCalledTimes(2);
    update(projection);
    expect(listener).toHaveBeenCalledTimes(2);
    update({ ...projection, id: 'run-b', revision: 9 });
    expect(listener).toHaveBeenCalledTimes(2);
    update({ ...projection, revision: 4 }, 'missing');
    expect(listener).toHaveBeenCalledTimes(2);
    update({ ...projection, revision: 4 }, 'other');
    expect(listener).toHaveBeenCalledTimes(2);

    const late = vi.fn();
    client.onState(late);
    expect(late).toHaveBeenCalledOnce();
    expect(late.mock.calls[0][0]).toBe(accepted);
    expect(late.mock.calls[0][0].tabs[1].agentRun).toEqual(projection);

    update({ ...projection, revision: 4 });
    expect(listener).toHaveBeenCalledTimes(3);
    expect(second).toHaveBeenCalledTimes(3);
    expect(listener.mock.calls[2][0].tabs[1].agentRun?.revision).toBe(4);
    client.dispose();
  });

  it('ignores run updates when the monitor payload fails the shared guard', () => {
    const client = new JanusClient();
    const listener = vi.fn();
    client.onState(listener);
    messageHandler!({ data: JSON.stringify({
      jsonrpc: '2.0', method: 'state', params: {
        tabs: [{
          label: 'monitor', plugin: { id: 'agent-monitor', schemaVersion: 1, payload: { runId: '' } },
        }],
        activeTab: 0, tabNameMaxLength: 20, globalHistory: [], syntaxTheme: 'monokai', theme: 'dark',
        tasks: [], profiles: [], projectDir: '/tmp', version: '1.2.3', disabledApplicationCommands: [],
      },
    }) });

    const view = { id: 'run-a', revision: 3, task: 'task.md', status: 'Running', activity: [] };
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'agent-run-updated', params: { tab: 'monitor', view } }) });
    expect(listener).toHaveBeenCalledOnce();
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'agent-run-updated', params: { tab: 'monitor', view: { ...view, id: '' } } }) });
    expect(listener).toHaveBeenCalledOnce();
    expect(listener.mock.calls.at(-1)?.[0].tabs[0]?.agentRun).toBeUndefined();
    client.dispose();
  });

  it('merges a tab-view update into the retained snapshot for current and late subscribers', () => {
    const client = new JanusClient();
    const listener = vi.fn();
    client.onState(listener);
    messageHandler!({ data: JSON.stringify({
      jsonrpc: '2.0', method: 'state', params: {
        tabs: [{ label: 'a', busy: false }, { label: 'b', busy: false }], activeTab: 1,
        tabNameMaxLength: 20, globalHistory: [], syntaxTheme: 'monokai', theme: 'dark', tasks: [], profiles: [],
        projectDir: '/tmp', version: '1.2.3', disabledApplicationCommands: [],
      },
    }) });

    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'tab-view-updated', params: { tab: { label: 'b', busy: true } } }) });
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'tab-view-updated', params: { tab: { label: 'zzz', busy: true } } }) });

    const late = vi.fn();
    client.onState(late);
    expect(listener.mock.calls.at(-1)?.[0].tabs).toEqual([{ label: 'a', busy: false }, { label: 'b', busy: true }]);
    expect(late.mock.calls.at(-1)?.[0].tabs[1]).toEqual({ label: 'b', busy: true });
    expect(late.mock.calls.at(-1)?.[0].activeTab).toBe(1);
    client.dispose();
  });

  it('delivers a toast-clear event to registered listeners', () => {
    const client = new JanusClient();
    const listener = vi.fn();
    client.onToastClear(listener);

    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'toast-clear', params: {} }) });

    expect(listener).toHaveBeenCalledOnce();
  });

  it('delivers a notifications reveal event with its sidebar', () => {
    const client = new JanusClient();
    const listener = vi.fn();
    client.onNotificationsReveal(listener);

    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'notifications-reveal', params: { dock: 'left' } }) });

    expect(listener).toHaveBeenCalledWith('left');
  });

  it('unsubscribes a toast listener cleanly', () => {
    const client = new JanusClient();
    const listener = vi.fn();
    client.onToast(listener)();

    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'toast', params: { from: 'janus', message: 'one' } }) });

    expect(listener).not.toHaveBeenCalled();
  });

  it('dispose stops toast listeners being called for a later toast event', () => {
    const client = new JanusClient();
    const toast = vi.fn();
    const clear = vi.fn();
    client.onToast(toast);
    client.onToastClear(clear);

    client.dispose();
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'toast', params: { from: 'janus', message: 'one' } }) });
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'toast-clear', params: {} }) });

    expect(toast).not.toHaveBeenCalled();
    expect(clear).not.toHaveBeenCalled();
  });

  it('sends the four layout measurements by name in a single RPC', () => {
    const client = new JanusClient();
    client.reportLayout({ sidebarLeft: 340, sidebarRight: 260, tabAreaPct: 75, splitPct: 62 });

    expect(inst.send).toHaveBeenCalledOnce();
    expect(JSON.parse(inst.send.mock.calls[0][0])).toEqual({
      jsonrpc: '2.0', method: 'reportLayout',
      params: { sidebarLeft: 340, sidebarRight: 260, tabAreaPct: 75, splitPct: 62 },
    });
    client.dispose();
  });

  it('delivers a layout event to its listeners as the update alone, without the wire discriminant', () => {
    const client = new JanusClient();
    const listener = vi.fn();
    client.onLayout(listener);

    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'layout', params: { sidebarRight: 280, focusLeft: 'files' } }) });

    expect(listener.mock.calls[0][0]).toStrictEqual({ sidebarRight: 280, focusLeft: 'files' });
  });

  it('dispose stops layout listeners being called for a later layout event', () => {
    const client = new JanusClient();
    const listener = vi.fn();
    client.onLayout(listener);

    client.dispose();
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'layout', params: { sidebarLeft: 320 } }) });

    expect(listener).not.toHaveBeenCalled();
  });

  it('dispose stops pty-exit listeners being called for a later exit event', () => {
    const client = new JanusClient();
    const listener = vi.fn();
    client.onPtyExit(listener);

    client.dispose();
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'pty-exit', params: { id: 'tab-1', exitCode: 0 } }) });

    expect(listener).not.toHaveBeenCalled();
  });

  it('dispose stops routing pty output to an attached handler', () => {
    const client = new JanusClient();
    const handler = vi.fn();
    client.attachPty('tab-1', handler);

    client.dispose();
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'pty', params: { id: 'tab-1', data: 'live' } }) });

    expect(handler).not.toHaveBeenCalled();
  });

  it('dispose drops buffered early output, so a handler attached afterwards is flushed nothing', () => {
    const client = new JanusClient();
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'pty', params: { id: 'tab-1', data: 'hello' } }) });

    client.dispose();
    const handler = vi.fn();
    client.attachPty('tab-1', handler);

    expect(handler).not.toHaveBeenCalled();
  });

  // The retention policy lives in pty-output-buffer.ts; these cases pin the client's routing
  // through it — exit marking, expiration, aggregate pressure, and disposal.

  it('replays output buffered before an exit to a handler attaching within the grace period', () => {
    vi.useFakeTimers();
    try {
      const client = new JanusClient({ exitedTtlMs: 30_000 });
      messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'pty', params: { id: 'tab-1', data: 'hello' } }) });
      messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'pty-exit', params: { id: 'tab-1', exitCode: 0 } }) });

      const handler = vi.fn();
      client.attachPty('tab-1', handler);

      expect(handler).toHaveBeenCalledWith('hello');
    } finally {
      vi.useRealTimers();
    }
  });

  it('expires the output of a stream that exited and never acquired a renderer', () => {
    vi.useFakeTimers();
    try {
      const client = new JanusClient({ exitedTtlMs: 30_000 });
      messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'pty', params: { id: 'tab-1', data: 'hello' } }) });
      messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'pty-exit', params: { id: 'tab-1', exitCode: 0 } }) });

      vi.advanceTimersByTime(30_000);

      const handler = vi.fn();
      client.attachPty('tab-1', handler);
      expect(handler).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('buffers output again after a handler detaches, and replays it on reattach', () => {
    const client = new JanusClient();
    const handler = vi.fn();
    const detach = client.attachPty('tab-1', handler);
    detach();
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'pty', params: { id: 'tab-1', data: 'while detached' } }) });

    const reattached = vi.fn();
    client.attachPty('tab-1', reattached);
    expect(reattached).toHaveBeenCalledWith('while detached');
  });

  it('evicts the oldest unclaimed streams under aggregate pressure', () => {
    const client = new JanusClient({ maxTotalBytes: 20 });
    for (const id of ['a', 'b', 'c']) {
      messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'pty', params: { id, data: '1234567890' } }) });
    }

    const evicted = vi.fn();
    client.attachPty('a', evicted);
    expect(evicted).not.toHaveBeenCalled();

    const kept = vi.fn();
    client.attachPty('c', kept);
    expect(kept).toHaveBeenCalledWith('1234567890');
  });

  it('trims a stream past the per-stream limit and shows the truncation marker on attach', () => {
    const client = new JanusClient({ maxStreamBytes: 15 });
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'pty', params: { id: 'tab-1', data: 'aaaaaaaaaa' } }) });
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'pty', params: { id: 'tab-1', data: 'bbbbbbbbbb' } }) });
    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'pty', params: { id: 'tab-1', data: 'cc' } }) });

    const seen: string[] = [];
    client.attachPty('tab-1', (data) => { seen.push(data); });

    expect(seen[0]).toContain('[earlier output trimmed]');
    expect(seen).toContain('cc');
  });

  it('dispose cancels pending expirations, so advancing time afterwards does nothing', () => {
    vi.useFakeTimers();
    try {
      const client = new JanusClient({ exitedTtlMs: 30_000 });
      messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'pty', params: { id: 'tab-1', data: 'hello' } }) });
      messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'pty-exit', params: { id: 'tab-1', exitCode: 0 } }) });

      client.dispose();
      vi.advanceTimersByTime(60_000);

      const handler = vi.fn();
      client.attachPty('tab-1', handler);
      expect(handler).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  // A reply is the only thing that used to remove a pending request, so a connection ending with one
  // outstanding left its promise pending for the life of the page — and whatever was waiting on it
  // waiting with it.
  describe('requests outstanding when the connection ends', () => {
    it('settles every pending request when the socket closes', async () => {
      const client = new JanusClient();
      const completion = client.request<string>({ method: 'closeHarnessLaunch', params: {} });
      const save = client.saveFile('/file.txt', 'content');

      closeHandler!();

      await expect(completion).resolves.toEqual({ ok: false, error: 'connection closed' });
      await expect(save).resolves.toEqual({ ok: false, error: 'connection closed' });
    });

    it('drops a reply that arrives after the connection ended', async () => {
      const client = new JanusClient();
      const completion = client.request<string>({ method: 'closeHarnessLaunch', params: {} });
      closeHandler!();
      await expect(completion).resolves.toEqual({ ok: false, error: 'connection closed' });

      expect(() => {
        messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', id: 1, result: 'late' }) });
      }).not.toThrow();
    });

    it('is idempotent across a second close and a following dispose', async () => {
      const client = new JanusClient();
      const save = client.saveFile('/file.txt', 'content');

      closeHandler!();
      closeHandler!();
      client.dispose();

      await expect(save).resolves.toEqual({ ok: false, error: 'connection closed' });
    });

    it('settles a request outstanding at dispose rather than abandoning it', async () => {
      const client = new JanusClient();
      const completion = client.request<string>({ method: 'closeHarnessLaunch', params: {} });
      const save = client.saveFile('/file.txt', 'content');

      client.dispose();

      await expect(completion).resolves.toEqual({ ok: false, error: 'connection closed' });
      await expect(save).resolves.toEqual({ ok: false, error: 'connection closed' });
    });

    it('settles a request whose send throws instead of retaining its callback', async () => {
      const client = new JanusClient();
      inst.send.mockImplementation(() => { throw new Error('InvalidStateError'); });

      const save = client.saveFile('/file.txt', 'content');

      await expect(save).resolves.toEqual({ ok: false, error: 'connection closed' });
      expect(() => {
        messageHandler!({
          data: JSON.stringify({ jsonrpc: '2.0', id: 1, error: { code: -32_603, message: 'late' } }),
        });
      }).not.toThrow();
    });
  });

  it('registering the same collector name again replaces the previous collector', () => {
    const client = new JanusClient();
    const first = vi.fn().mockReturnValue([{ label: 'first', selected: ['first'] }]);
    client.registerStateCollector('fileNavigatorSelections', first);
    client.registerStateCollector('fileNavigatorSelections', () => [{ label: 'second', selected: ['second'] }]);

    messageHandler!({ data: JSON.stringify({ jsonrpc: '2.0', method: 'collect-tree-state', params: { id: 8 } }) });

    expect(first).not.toHaveBeenCalled();
    expect(inst.send).toHaveBeenCalledWith(
      expect.stringContaining('"navigators":[{"label":"second","selected":["second"]}]'),
    );
  });
});

describe('JanusClient reconnection', () => {
  afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); });

  function setup() {
    vi.useFakeTimers();
    const sockets: FakeSocket[] = [];
    class FakeSocket extends EventTarget {
      static OPEN = 1;
      static CONNECTING = 0;
      readyState = 0;
      send = vi.fn();
      constructor() { super(); sockets.push(this); }
      open() { this.readyState = 1; this.dispatchEvent(new Event('open')); }
      close() { this.readyState = 3; this.dispatchEvent(new Event('close')); }
      message(data: unknown) { this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(data) })); }
    }
    vi.stubGlobal('WebSocket', FakeSocket);
    const client = new JanusClient();
    sockets[0].open();
    return { client, sockets };
  }

  it('resyncs without replay and preserves state, layout, exit, and terminal listeners', async () => {
    const { client, sockets } = setup();
    const state = vi.fn(), layout = vi.fn(), exit = vi.fn(), output = vi.fn(), status = vi.fn();
    client.onState(state); client.onLayout(layout); client.onPtyExit(exit); client.attachPty('p', output);
    const unsubscribe = client.onConnectionStatus(status);
    const request = client.request({ method: 'closeHarnessLaunch', params: {} });
    const save = client.saveFile('/file', 'contents');
    sockets[0].close();
    await expect(request).resolves.toEqual({ ok: false, error: 'connection closed' });
    await expect(save).resolves.toEqual({ ok: false, error: 'connection closed' });
    client.send({ method: 'closeHarnessLaunch', params: {} });
    vi.advanceTimersByTime(250);
    expect(sockets).toHaveLength(2);
    sockets[1].open();
    expect(sockets[1].send).toHaveBeenCalledOnce();
    expect(JSON.parse(sockets[1].send.mock.calls[0][0]).method).toBe('init');
    sockets[1].message({ jsonrpc: '2.0', method: 'state', params: { tabs: [] } });
    sockets[1].message({ jsonrpc: '2.0', method: 'layout', params: { sidebarLeft: 100 } });
    sockets[1].message({ jsonrpc: '2.0', method: 'pty', params: { id: 'p', data: 'after wake' } });
    sockets[1].message({ jsonrpc: '2.0', method: 'pty-exit', params: { id: 'p', exitCode: 0 } });
    expect(state).toHaveBeenCalledOnce(); expect(layout).toHaveBeenCalledOnce();
    expect(output).toHaveBeenCalledWith('after wake'); expect(exit).toHaveBeenCalledWith('p', 0);
    expect(status.mock.calls.flat()).toEqual(['reconnecting', 'connected']);
    unsubscribe(); client.dispose(); vi.advanceTimersByTime(60_000);
    expect(sockets).toHaveLength(2); expect(status).toHaveBeenCalledTimes(2);
  });

  it('retries immediately on wake only when down and ignores events from an old socket', () => {
    const { client, sockets } = setup();
    client.reconnect(); expect(sockets).toHaveLength(1);
    sockets[0].close(); client.reconnect(); expect(sockets).toHaveLength(2);
    sockets[1].open();
    const state = vi.fn(); client.onState(state);
    sockets[0].message({ jsonrpc: '2.0', method: 'state', params: { tabs: [] } }); sockets[0].close();
    vi.advanceTimersByTime(5000);
    expect(sockets).toHaveLength(2); expect(state).not.toHaveBeenCalled();
    client.dispose();
  });

  it('probes an OPEN socket on wake and terminates it if nothing answers', () => {
    const { client, sockets } = setup();
    client.reconnect();
    expect(sockets).toHaveLength(1);
    const call = JSON.parse(sockets[0].send.mock.calls.at(-1)![0]);
    expect(call.method).toBe('init');
    vi.advanceTimersByTime(3999);
    expect(sockets).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(sockets[0].readyState).toBe(3);
    vi.advanceTimersByTime(250);
    expect(sockets).toHaveLength(2);
    client.dispose();
  });

  it('does not reconnect an OPEN socket that answers the wake probe in time', async () => {
    const { client, sockets } = setup();
    client.reconnect();
    const call = JSON.parse(sockets[0].send.mock.calls.at(-1)![0]);
    sockets[0].message({ jsonrpc: '2.0', id: call.id, result: 'ok' });
    await vi.advanceTimersByTimeAsync(0);
    vi.advanceTimersByTime(5000);
    expect(sockets).toHaveLength(1);
    client.dispose();
  });

  it('settles outstanding work when wake replaces a closing socket before its close event', async () => {
    const { client, sockets } = setup();
    const pending = client.saveFile('/file', 'text');
    sockets[0].readyState = 2;
    client.reconnect();
    await expect(pending).resolves.toEqual({ ok: false, error: 'connection closed' });
    sockets[1].open();
    expect(sockets[1].send).toHaveBeenCalledOnce();
    client.dispose();
  });

  it('escalates repeated failures and cancels a pending retry when disposed', () => {
    const { client, sockets } = setup();
    for (let attempt = 0; attempt < 8; attempt++) {
      sockets.at(-1)!.close(); vi.advanceTimersByTime(5000);
    }
    expect(client.connectionStatus).toBe('escalated');
    sockets.at(-1)!.close();
    const count = sockets.length;
    client.dispose(); vi.advanceTimersByTime(60_000);
    expect(sockets).toHaveLength(count);
  });
});
