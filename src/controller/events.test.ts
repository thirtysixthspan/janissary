import { afterEach, describe, expect, it, vi } from 'vitest';
import { wireControllerEvents } from './events.js';
import { messageBus } from '../bus.js';
import { makeTab } from '../tab/index.js';
import type { Managers } from '../managers.js';
import type { Sinks } from './types.js';
import { getClientLayout, setClientLayout } from '../client/layout.js';
import type { TabView } from '../protocol.js';

afterEach(() => messageBus.clear());

it.each([true, false])('retains an ended peer tab only when remote is %s', (remote) => {
  const tab = makeTab('work', 'red', 1, [], [], undefined, 1, 'red');
  tab.view = 'harness';
  tab.harness = { name: remote ? 'claude' : 'ssh', program: 'test', ptyId: 'pty1', status: 'exited', sessionTerminated: 'ended' };
  if (remote) tab.remote = { host: 'host', address: 'host' };
  const closeTab = vi.fn(), sendPtyExit = vi.fn();
  wireControllerEvents({ tab: { tabs: [tab], harnessTabByPtyId: () => tab, closeTab } } as unknown as Managers,
    { emitState: vi.fn(), sendPty: vi.fn(), sendPtyExit });
  messageBus.emit('pty', { type: 'exit', id: 'pty1', exitCode: 2 });
  expect(sendPtyExit).toHaveBeenCalledWith('pty1', 2);
  expect(closeTab).toHaveBeenCalledTimes(remote ? 0 : 1);
});

it('broadcasts a server PTY exit before handing its id to system-shell recovery', () => {
  const order: string[] = [];
  const tab = makeTab('system', 'red');
  const handlePtyExit = vi.fn(() => { order.push('recover'); });
  const managers = {
    tab: { tabs: [tab], harnessTabByPtyId: vi.fn() },
    systemShell: { handlePtyExit },
  } as unknown as Managers;
  const sendPtyExit = vi.fn(() => { order.push('broadcast'); });
  wireControllerEvents(managers, { emitState: vi.fn(), sendPty: vi.fn(), sendPtyExit });

  messageBus.emit('pty', { type: 'exit', id: 'system-pty', exitCode: 0 });

  expect(sendPtyExit).toHaveBeenCalledWith('system-pty', 0);
  expect(handlePtyExit).toHaveBeenCalledWith('system-pty');
  expect(order).toEqual(['broadcast', 'recover']);
});

// The subscriptions that project a bus event onto a client sink, and the two guards in front of
// them. Each of these is the only place a given event becomes something the client sees, so a
// projection that quietly drops a field is invisible everywhere else.
describe('the bus subscriptions the controller projects onto clients', () => {
  function wire(): { managers: Managers; sinks: Sinks & Record<string, ReturnType<typeof vi.fn>> } {
    const tab = makeTab('work', 'red');
    const managers = {
      tab: {
        tabs: [tab],
        harnessTabByPtyId: vi.fn(() => tab),
        closeTab: vi.fn(),
      },
      systemShell: { handlePtyExit: vi.fn() },
    } as unknown as Managers;
    const sinks = {
      emitState: vi.fn(),
      sendPty: vi.fn(),
      sendPtyExit: vi.fn(),
      exit: vi.fn(),
      sendLayout: vi.fn(),
      sendCollectTreeState: vi.fn(),
      sendToast: vi.fn(),
      sendToastClear: vi.fn(),
      sendNotificationsReveal: vi.fn(),
    } as unknown as Sinks & Record<string, ReturnType<typeof vi.fn>>;
    wireControllerEvents(managers, sinks);
    return { managers, sinks };
  }

  it('projects a layout update field for field', () => {
    const { sinks } = wire();
    const update = {
      type: 'update' as const, sidebarLeft: 200, sidebarRight: 0, tabAreaPct: 62,
      focusLeft: 'files' as const, focusRight: undefined,
    };

    messageBus.emit('layout', update);

    expect(sinks.sendLayout).toHaveBeenCalledWith({
      sidebarLeft: 200, sidebarRight: 0, tabAreaPct: 62, focusLeft: 'files', focusRight: undefined,
    });
  });

  it('passes a layout update through whole, without its bus discriminant', () => {
    const { sinks } = wire();

    messageBus.emit('layout', { type: 'update', tabAreaPct: 40, focusRight: 'notifications' });

    expect(sinks.sendLayout.mock.calls[0][0]).toStrictEqual({ tabAreaPct: 40, focusRight: 'notifications' });
  });

  it('patches the held layout before forwarding a command update', () => {
    setClientLayout({ sidebarLeft: 300, sidebarRight: 300, tabAreaPct: 80, splitPct: 50 });
    const { sinks } = wire();
    const update = { type: 'update' as const, sidebarRight: 250, splitPct: 62 };

    messageBus.emit('layout', update);

    expect(getClientLayout()).toEqual({ sidebarLeft: 300, sidebarRight: 250, tabAreaPct: 80, splitPct: 62 });
    expect(sinks.sendLayout).toHaveBeenCalledWith({ sidebarRight: 250, splitPct: 62 });
  });

  it('projects a selection-collection request as its id alone', () => {
    const { sinks } = wire();

    messageBus.emit('fileNavigator', { type: 'collect', id: 7 });

    expect(sinks.sendCollectTreeState).toHaveBeenCalledWith({ id: 7 });
  });

  // The bus keys subscriptions by channel and type, so a handler registered for one type never sees
  // another. Pinned here because it is what makes the type guards inside the handlers unreachable,
  // and because a sink reached by an event it did not ask for is the failure this rules out.
  it('reaches no sink when a channel carries a type nothing subscribed to', () => {
    const { managers, sinks } = wire();

    messageBus.emit('transcript', { type: 'entry:removed', tab: 'work' } as never);
    messageBus.emit('pty', { type: 'resize', id: 'pty1' } as never);

    expect(sinks.sendPty).not.toHaveBeenCalled();
    expect(sinks.sendPtyExit).not.toHaveBeenCalled();
    expect(managers.systemShell.handlePtyExit).not.toHaveBeenCalled();
  });

  it('exits the process on an app exit', () => {
    const { sinks } = wire();

    messageBus.emit('app', { type: 'exit' } as never);

    expect(sinks.exit).toHaveBeenCalledOnce();
  });

  const READY_STORE = 'store-1';
  const UNKNOWN_STORE = 'store-2';

  function wireMemoryTabs() {
    const matching = makeTab('work', 'red');
    matching.view = 'harness';
    matching.memory = true;
    matching.memoryStoreId = READY_STORE;
    const plain = makeTab('other', 'blue', 2);
    plain.view = 'harness';
    plain.memory = true;
    const managers = {
      tab: {
        tabs: [matching, plain],
        harnessTabByPtyId: vi.fn(() => matching),
        closeTab: vi.fn(),
      },
      systemShell: { handlePtyExit: vi.fn() },
    } as unknown as Managers;
    const tabView = vi.fn(() => ({ label: 'work' } as TabView));
    const sinks = {
      emitState: vi.fn(),
      sendTabView: vi.fn(),
      sendPty: vi.fn(),
      sendPtyExit: vi.fn(),
    } as unknown as Sinks & Record<string, ReturnType<typeof vi.fn>>;
    wireControllerEvents(managers, sinks, tabView);
    return { matching, plain, sinks, managers };
  }

  it('marks the tab carrying the ready store id as memory ready', () => {
    const { matching } = wireMemoryTabs();

    messageBus.emit('memory', { type: 'store-ready', memory: READY_STORE });

    expect(matching.memoryReady).toBe(true);
  });

  it('marks every tab sharing the ready store id from one event', () => {
    const { matching, managers, sinks } = wireMemoryTabs();
    const sibling = makeTab('sibling', 'green', 3);
    sibling.view = 'harness';
    sibling.memory = true;
    sibling.memoryStoreId = READY_STORE;
    managers.tab.tabs.push(sibling);

    messageBus.emit('memory', { type: 'store-ready', memory: READY_STORE });

    expect(matching.memoryReady).toBe(true);
    expect(sibling.memoryReady).toBe(true);
    expect(sinks.emitState).toHaveBeenCalledOnce();
  });

  it('leaves the tab with no store id alone when another store becomes ready', () => {
    const { plain } = wireMemoryTabs();

    messageBus.emit('memory', { type: 'store-ready', memory: READY_STORE });

    expect(plain.memoryReady).toBeUndefined();
  });

  it('broadcasts no state for a store id no tab carries', () => {
    const { matching, plain, sinks } = wireMemoryTabs();

    messageBus.emit('memory', { type: 'store-ready', memory: UNKNOWN_STORE });

    expect(matching.memoryReady).toBeUndefined();
    expect(plain.memoryReady).toBeUndefined();
    expect(sinks.emitState).not.toHaveBeenCalled();
  });

  it('broadcasts exactly one full state snapshot when a store becomes ready', () => {
    const { sinks } = wireMemoryTabs();

    messageBus.emit('memory', { type: 'store-ready', memory: READY_STORE });

    expect(sinks.emitState).toHaveBeenCalledOnce();
    expect(sinks.emitState).toHaveBeenCalledWith();
    expect(sinks.sendTabView).not.toHaveBeenCalled();
  });
});
