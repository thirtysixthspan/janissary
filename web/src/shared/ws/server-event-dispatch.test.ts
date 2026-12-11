import { describe, expect, it, vi } from 'vitest';
import type { ServerEvent } from '@shared/protocol';
import { dispatchServerEvent, type ServerEventClient } from './server-event-dispatch';

const SELECTIONS = [{ label: 'navigator', cursor: 'src/a.ts', anchor: 'src', selected: ['src', 'src/a.ts'] }];

function fakeClient(): ServerEventClient {
  return {
    publishState: vi.fn(),
    publishPartialState: vi.fn(),
    deliverPtyData: vi.fn(),
    ptyExited: vi.fn(),
    layoutUpdated: vi.fn(),
    fileNavigatorSelections: vi.fn().mockReturnValue(SELECTIONS),
    send: vi.fn(),
    toast: vi.fn(),
    clearToasts: vi.fn(),
    revealNotifications: vi.fn(),
    nativeNotification: vi.fn(),
    closeWindow: vi.fn(),
    settleRpcReply: vi.fn(),
  };
}

function dispatch(client: ServerEventClient, event: unknown): void {
  dispatchServerEvent(client, event as ServerEvent);
}

const stateEvent = {
  t: 'state', tabs: [], activeTab: 0, tabNameMaxLength: 20, activeTabNameMaxLength: 40,
  clipboardHistoryMaxEntries: 15, globalHistory: [], syntaxTheme: 'monokai', theme: 'dark',
  tasks: [], profiles: [], projectDir: '/tmp', version: '1.2.3', disabledApplicationCommands: [],
  harnessLaunch: { names: ['claude'], models: { claude: ['opus'] } },
  scheduleLaunch: { targets: ['agent'], active: 'agent', runscripts: [] },
};

describe('dispatchServerEvent', () => {
  it('publishes a state snapshot', () => {
    const client = fakeClient();
    dispatch(client, stateEvent);
    expect(client.publishState).toHaveBeenCalledWith(stateEvent);
  });

  it('normalizes absent launch dialogs in a state snapshot to null', () => {
    const client = fakeClient();
    dispatch(client, { ...stateEvent, harnessLaunch: undefined, scheduleLaunch: undefined });
    expect(client.publishState).toHaveBeenCalledWith({
      ...stateEvent, harnessLaunch: null, scheduleLaunch: null,
    });
  });

  it('publishes a tab-view update as a partial state update', () => {
    const client = fakeClient();
    const event = { t: 'tab-view-updated', tab: { label: 'b', busy: true } };
    dispatch(client, event);
    expect(client.publishPartialState).toHaveBeenCalledWith(event);
  });

  it('publishes an agent-run update as a partial state update', () => {
    const client = fakeClient();
    const event = {
      t: 'agent-run-updated', tab: 'monitor',
      view: { id: 'run-a', revision: 3, task: 'task.md', status: 'Running', activity: [] },
    };
    dispatch(client, event);
    expect(client.publishPartialState).toHaveBeenCalledWith(event);
  });

  it('delivers pty data to its id', () => {
    const client = fakeClient();
    dispatch(client, { t: 'pty', id: 'tab-1', data: 'hello' });
    expect(client.deliverPtyData).toHaveBeenCalledWith('tab-1', 'hello');
  });

  it('marks a pty exit with its exit code', () => {
    const client = fakeClient();
    dispatch(client, { t: 'pty-exit', id: 'tab-1', exitCode: 0 });
    expect(client.ptyExited).toHaveBeenCalledWith('tab-1', 0);
  });

  it('delivers a layout update without the wire discriminant', () => {
    const client = fakeClient();
    dispatch(client, { t: 'layout', sidebarLeft: 320, focusLeft: 'files' });
    expect(client.layoutUpdated).toHaveBeenCalledWith({ sidebarLeft: 320, focusLeft: 'files' });
  });

  it('answers collect-tree-state with the collector records under its request id', () => {
    const client = fakeClient();
    dispatch(client, { t: 'collect-tree-state', id: 9 });
    expect(client.send).toHaveBeenCalledWith({
      method: 'reportFileNavigatorSelection',
      params: { id: 9, navigators: SELECTIONS },
    });
  });

  it('delivers a toast event without its discriminant', () => {
    const client = fakeClient();
    dispatch(client, { t: 'toast', from: 'janus', message: 'one', color: '#abc' });
    expect(client.toast).toHaveBeenCalledWith({ from: 'janus', message: 'one', color: '#abc' });
  });

  it('clears toasts on a toast-clear event', () => {
    const client = fakeClient();
    dispatch(client, { t: 'toast-clear' });
    expect(client.clearToasts).toHaveBeenCalledOnce();
  });

  it('reveals notifications in the event dock', () => {
    const client = fakeClient();
    dispatch(client, { t: 'notifications-reveal', dock: 'left' });
    expect(client.revealNotifications).toHaveBeenCalledWith('left');
  });

  it('delivers a native notification event unchanged', () => {
    const client = fakeClient();
    const event = {
      t: 'native-notification', tab: 'build', from: 'Build agent', message: 'Question',
      category: 'warning', desktop: true, volume: 0.8,
    };
    dispatch(client, event);
    expect(client.nativeNotification).toHaveBeenCalledWith(event);
  });

  it('closes the window on a bye event', () => {
    const client = fakeClient();
    dispatch(client, { t: 'bye' });
    expect(client.closeWindow).toHaveBeenCalledOnce();
  });

  it('settles an rpc reply with its id, result, and error', () => {
    const client = fakeClient();
    dispatch(client, { t: 'rpc-reply', id: 3, result: 'ok' });
    expect(client.settleRpcReply).toHaveBeenCalledWith(3, 'ok', undefined);
    dispatch(client, { t: 'rpc-reply', id: 4, error: 'boom' });
    expect(client.settleRpcReply).toHaveBeenCalledWith(4, undefined, 'boom');
  });

  it('throws naming the kind on an event it does not recognize, reaching no handler', () => {
    const client = fakeClient();
    expect(() => dispatch(client, { t: 'phantom-event' })).toThrow('Unhandled server event: phantom-event');
    expect(client.publishState).not.toHaveBeenCalled();
    expect(client.send).not.toHaveBeenCalled();
    expect(client.closeWindow).not.toHaveBeenCalled();
  });
});
