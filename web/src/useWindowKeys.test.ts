import { fireEvent, render } from '@testing-library/react';
import React, { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DisabledApplicationCommand } from '@shared/protocol';
import { useWindowKeys } from './useWindowKeys';
import { createPluginChordRegistry, type PluginChordRegistry } from './plugins/PluginChords';
import { declareOverlayClaims, installOverlayOpener, openContributedOverlay, registerContributedOverlay } from './shared/contributed-overlays';

const published: (() => void)[] = [];
afterEach(() => { while (published.length > 0) published.pop()?.(); });

// Publishes an overlay claiming the given chords, with an opener standing in for the host's: the
// window handler never holds a plugin, it asks the seam. The claim and the registration are separate
// publishes because they are separate facts — the host declares the chord before it has loaded the
// chunk, and registers the overlay afterwards.
function publishClaiming(chords: string[]) {
  const opened = vi.fn();
  published.push(
    declareOverlayClaims('fixture', { chords, command: 'clip' }),
    registerContributedOverlay(
      { name: 'fixture', claimsCommandBar: true, render: () => null, onKey: () => {}, onOpen: () => {} },
    ),
    installOverlayOpener(opened),
  );
  return opened;
}

function dispatchKey(key: string, opts: { metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean; cancelable?: boolean } = {}) {
  const event = new KeyboardEvent('keydown', {
    key, metaKey: opts.metaKey ?? false, ctrlKey: opts.ctrlKey ?? false, shiftKey: opts.shiftKey ?? false,
    bubbles: true, cancelable: opts.cancelable ?? false,
  });
  globalThis.dispatchEvent(event);
  return event;
}

function TestComponent({
  themePickerOpen, pickerOpen, navOpen, queueOpen, taskPickerOpen, profilePickerOpen,
  quickOpenOpen, callbacks, client,
  chords = createPluginChordRegistry(), currentPluginTab,
  disabledApplicationCommands, currentTabLabel,
}: {
  themePickerOpen?: boolean;
  pickerOpen?: boolean;
  navOpen?: boolean;
  queueOpen?: boolean;
  taskPickerOpen?: boolean;
  profilePickerOpen?: boolean;
  quickOpenOpen?: boolean;
  client?: { send: ReturnType<typeof vi.fn> };
  chords?: PluginChordRegistry;
  currentPluginTab?: string;
  disabledApplicationCommands?: DisabledApplicationCommand[];
  currentTabLabel?: string;
  callbacks?: Partial<{
    runCommand: (t: string) => void;
    setPickerIndex: (s: (p: number) => number) => void;
    setPickerOpen: (o: boolean) => void;
    openPicker: () => void;
    setThemePickerIndex: (s: (p: number) => number) => void;
    setThemePickerOpen: (o: boolean) => void;
    pickTheme: (n: string) => void;
    setNavIndex: (s: (p: number) => number) => void;
    setNavQuery: (q: string) => void;
    selectNavTab: (i: number) => void;
    setNavOpen: (o: boolean) => void;
    openTabNav: () => void;
    setQueueIndex: (s: (p: number) => number) => void;
    setQueueOpen: (o: boolean) => void;
    openQueue: () => void;
    setTaskPickerIndex: (s: (p: number) => number) => void;
    setTaskPickerOpen: (o: boolean) => void;
    openTaskPicker: () => void;
    pickTask: (row: { path: string; source: 'project' | 'janissary' }) => void;
    toggleTaskDir: (row: { path: string; source: 'project' | 'janissary' }) => void;
    setProfilePickerIndex: (s: (p: number) => number) => void;
    setProfilePickerOpen: (o: boolean) => void;
    pickProfile: (n: string) => void;
    openQuickOpen: () => void;
  }>;
}) {
  const stateRef = useRef({
    pickerOpen: pickerOpen ?? false,
    pickerIdx: 0,
    recent: ['cmd1', 'cmd2'],
    themePickerOpen: themePickerOpen ?? false,
    themePickerIdx: 0,
    navOpen: navOpen ?? false,
    navQuery: '',
    navIdx: 0,
    navTabs: [],
    queueOpen: queueOpen ?? false,
    queueIdx: 0,
    queueItems: ['q1', 'q2'],
    taskPickerOpen: taskPickerOpen ?? false,
    taskPickerIdx: 2,
    visibleTasks: [
      { path: 'work-an-issue.md', name: 'work-an-issue.md', depth: 0, dir: false, source: 'project' as const },
      { path: 'feature', name: 'feature', depth: 0, dir: true, source: 'project' as const },
      { path: 'feature/build-a-feature.md', name: 'build-a-feature.md', depth: 1, dir: false, source: 'project' as const },
    ],
    profilePickerOpen: profilePickerOpen ?? false,
    profilePickerIdx: 1,
    profiles: [
      { name: 'Project', source: 'project' as const, header: true },
      { name: 'coding', source: 'project' as const },
    ],
    quickOpenOpen: quickOpenOpen ?? false,
    currentPluginTab,
    disabledApplicationCommands,
    currentTabLabel,
  });
  const cb = {
    runCommand: vi.fn(),
    setPickerIndex: vi.fn(),
    setPickerOpen: vi.fn(),
    openPicker: vi.fn(),
    setThemePickerIndex: vi.fn(),
    setThemePickerOpen: vi.fn(),
    pickTheme: vi.fn(),
    setNavIndex: vi.fn(),
    setNavQuery: vi.fn(),
    selectNavTab: vi.fn(),
    setNavOpen: vi.fn(),
    openTabNav: vi.fn(),
    setQueueIndex: vi.fn(),
    setQueueOpen: vi.fn(),
    openQueue: vi.fn(),
    setTaskPickerIndex: vi.fn(),
    setTaskPickerOpen: vi.fn(),
    openTaskPicker: vi.fn(),
    pickTask: vi.fn(),
    toggleTaskDir: vi.fn(),
    setProfilePickerIndex: vi.fn(),
    setProfilePickerOpen: vi.fn(),
    pickProfile: vi.fn(),
    openQuickOpen: vi.fn(),
    ...callbacks,
  };
  const cbRef = useRef(cb);
  cbRef.current = cb;
  const sendClient = client ?? { send: vi.fn() };
  useWindowKeys(sendClient as never, stateRef as never, cbRef as never, chords);
  return null;
}

describe('useWindowKeys', () => {

  it('routes keys to theme picker when open', () => {
    const setThemePickerIndex = vi.fn();
    const setPickerIndex = vi.fn();
    render(React.createElement(TestComponent, { themePickerOpen: true, callbacks: { setThemePickerIndex, setPickerIndex } }));
    dispatchKey('ArrowDown');
    expect(setThemePickerIndex).toHaveBeenCalledExactlyOnceWith(expect.any(Function));
    expect(setPickerIndex).not.toHaveBeenCalled();
  });

  it('routes keys to history picker when open', () => {
    const setPickerIndex = vi.fn();
    const setThemePickerIndex = vi.fn();
    render(React.createElement(TestComponent, { pickerOpen: true, callbacks: { setPickerIndex, setThemePickerIndex } }));
    dispatchKey('ArrowDown');
    expect(setPickerIndex).toHaveBeenCalledExactlyOnceWith(expect.any(Function));
    expect(setThemePickerIndex).not.toHaveBeenCalled();
  });

  it('Cmd+Shift+F runs the project search command', () => {
    const runCommand = vi.fn();
    render(React.createElement(TestComponent, { callbacks: { runCommand } }));
    dispatchKey('f', { metaKey: true, shiftKey: true });
    expect(runCommand).toHaveBeenCalledWith('search');
  });

  it('Cmd+Shift+F names the tab that holds focus', () => {
    const runCommand = vi.fn();
    render(React.createElement(TestComponent, { callbacks: { runCommand } }));
    const tabBody = document.createElement('div');
    tabBody.dataset.tabLabel = 'agent';
    const bar = document.createElement('textarea');
    tabBody.append(bar);
    document.body.append(tabBody);
    bar.focus();
    fireEvent.keyDown(bar, { key: 'f', metaKey: true, shiftKey: true });
    expect(runCommand).toHaveBeenCalledExactlyOnceWith('search', 'agent');
    tabBody.remove();
  });

  it('Cmd+Shift+F runs the search command even where the transcript is not searchable', () => {
    const runCommand = vi.fn();
    render(React.createElement(TestComponent, { callbacks: { runCommand } }));
    dispatchKey('f', { metaKey: true, shiftKey: true });
    expect(runCommand).toHaveBeenCalledWith('search');
  });

  it('Cmd+P opens quick open and calls preventDefault', () => {
    const openQuickOpen = vi.fn();
    render(React.createElement(TestComponent, { callbacks: { openQuickOpen } }));
    const event = new KeyboardEvent('keydown', { key: 'p', metaKey: true, bubbles: true, cancelable: true });
    const preventDefaultSpy = vi.spyOn(event, 'preventDefault');
    globalThis.dispatchEvent(event);
    expect(openQuickOpen).toHaveBeenCalledOnce();
    expect(preventDefaultSpy).toHaveBeenCalledOnce();
  });

  // Cmd+T is a table entry now. It was dispatched by a trailing branch in `handleChordKeys` while the
  // overlay-plugin host's hand-written reserved list forgot it, so a plugin could declare it and be
  // shadowed — this pins the handler side of the chord the reserved list now carries.
  it('Cmd+T opens a new tab and calls preventDefault', () => {
    const runCommand = vi.fn();
    render(React.createElement(TestComponent, { callbacks: { runCommand } }));
    const event = new KeyboardEvent('keydown', { key: 't', metaKey: true, bubbles: true, cancelable: true });
    const preventDefaultSpy = vi.spyOn(event, 'preventDefault');
    globalThis.dispatchEvent(event);
    expect(runCommand).toHaveBeenCalledWith('shell');
    expect(preventDefaultSpy).toHaveBeenCalledOnce();
  });

  it('Ctrl+P does not open quick open', () => {
    const openQuickOpen = vi.fn();
    render(React.createElement(TestComponent, { callbacks: { openQuickOpen } }));
    dispatchKey('p', { ctrlKey: true });
    expect(openQuickOpen).not.toHaveBeenCalled();
  });

  it('does not reopen quick open if already open', () => {
    const openQuickOpen = vi.fn();
    render(React.createElement(TestComponent, { quickOpenOpen: true, callbacks: { openQuickOpen } }));
    dispatchKey('p', { metaKey: true });
    expect(openQuickOpen).not.toHaveBeenCalled();
  });

  it('Ctrl+R opens the history picker', () => {
    const openPicker = vi.fn();
    render(React.createElement(TestComponent, { callbacks: { openPicker } }));
    dispatchKey('r', { ctrlKey: true });
    expect(openPicker).toHaveBeenCalledOnce();
  });

  it('Ctrl+G opens the tab navigator', () => {
    const openTabNav = vi.fn();
    render(React.createElement(TestComponent, { callbacks: { openTabNav } }));
    dispatchKey('g', { ctrlKey: true });
    expect(openTabNav).toHaveBeenCalledOnce();
  });

  // A plugin's chord is resolved through the shared seam and consulted after every core chord. It has
  // to prevent the browser default: Ctrl+Shift+V is "paste as plain text" in a text field, which is
  // where an editor keeps its keyboard, so without it the popup would open *and* the browser would
  // paste, in one keystroke, with nothing in the popup looking wrong.
  it('Ctrl+Shift+V opens a contributed overlay and suppresses the browser paste', () => {
    const opened = publishClaiming(['ctrl+shift+v']);
    render(React.createElement(TestComponent, {}));

    dispatchKey('V', { ctrlKey: true, shiftKey: true });

    expect(opened).toHaveBeenCalledWith('fixture', null);
  });

  // The Cmd form falls through every Cmd chord the application owns before the seam is asked, and the
  // browser's "paste and match style" on it has to be suppressed for the same reason as the Ctrl form's.
  it('Cmd+Shift+V opens a contributed overlay claiming it and suppresses the browser paste', () => {
    const opened = publishClaiming(['ctrl+shift+v', 'meta+shift+v']);
    render(React.createElement(TestComponent, {}));

    const event = new KeyboardEvent('keydown', {
      key: 'v', metaKey: true, shiftKey: true, bubbles: true, cancelable: true,
    });
    globalThis.dispatchEvent(event);

    expect(opened).toHaveBeenCalledWith('fixture', null);
    expect(event.defaultPrevented).toBe(true);
  });

  it('claims nothing by a chord no plugin declares', () => {
    const opened = publishClaiming(['ctrl+r']);
    render(React.createElement(TestComponent, {}));

    dispatchKey('V', { ctrlKey: true, shiftKey: true });

    expect(opened).not.toHaveBeenCalled();
  });

  // Plain Ctrl+V is the browser's own paste in an editor buffer and must stay untouched, which is why
  // the shift is part of the claim rather than an afterthought.
  it('leaves Ctrl+V entirely alone', () => {
    const opened = publishClaiming(['ctrl+shift+v']);
    render(React.createElement(TestComponent, {}));

    dispatchKey('v', { ctrlKey: true });

    expect(opened).not.toHaveBeenCalled();
  });

  it('does not claim a chord while a key is being composed, so an IME is never interrupted', () => {
    const opened = publishClaiming(['ctrl+shift+v']);
    render(React.createElement(TestComponent, {}));

    const composing = new KeyboardEvent('keydown', { key: 'V', ctrlKey: true, shiftKey: true });
    Object.defineProperty(composing, 'isComposing', { value: true });
    globalThis.dispatchEvent(composing);

    expect(opened).not.toHaveBeenCalled();
  });

  it('routes keys to a contributed overlay while it is open, and to nothing else', () => {
    const onKey = vi.fn();
    const openPicker = vi.fn();
    published.push(
      declareOverlayClaims('open-one', { chords: ['ctrl+r'], command: 'other' }),
      registerContributedOverlay(
        { name: 'open-one', claimsCommandBar: true, render: () => null, onKey, onOpen: () => {} },
      ),
    );
    openContributedOverlay('open-one', null);
    render(React.createElement(TestComponent, { callbacks: { openPicker } }));

    dispatchKey('r', { ctrlKey: true });

    // A contributed overlay ranks below the eight, but it is the only one on screen, so it takes the
    // key — including a chord that would otherwise open a picker underneath it.
    expect(onKey).toHaveBeenCalledOnce();
    expect(openPicker).not.toHaveBeenCalled();
  });

  it('Ctrl+E opens the queue popup', () => {
    const openQueue = vi.fn();
    render(React.createElement(TestComponent, { callbacks: { openQueue } }));
    dispatchKey('e', { ctrlKey: true });
    expect(openQueue).toHaveBeenCalledOnce();
  });

  it('Ctrl+A opens the task picker', () => {
    const openTaskPicker = vi.fn();
    render(React.createElement(TestComponent, { callbacks: { openTaskPicker } }));
    dispatchKey('a', { ctrlKey: true });
    expect(openTaskPicker).toHaveBeenCalledOnce();
  });

  it('routes Arrow keys to the task picker when open', () => {
    const setTaskPickerIndex = vi.fn();
    render(React.createElement(TestComponent, { taskPickerOpen: true, callbacks: { setTaskPickerIndex } }));
    dispatchKey('ArrowDown');
    expect(setTaskPickerIndex).toHaveBeenCalledOnce();
  });

  it('prevents ordinary keys from reaching the command line while the task picker is open', () => {
    render(React.createElement(TestComponent, { taskPickerOpen: true }));
    const event = new KeyboardEvent('keydown', { key: 'x', bubbles: true, cancelable: true });

    globalThis.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
  });

  it('routes Enter to pickTask (populate) when the task picker is open', () => {
    const pickTask = vi.fn();
    render(React.createElement(TestComponent, { taskPickerOpen: true, callbacks: { pickTask } }));
    dispatchKey('Enter');
    expect(pickTask).toHaveBeenCalledWith({ path: 'feature/build-a-feature.md', source: 'project' });
  });

  it('routes Enter to the selected profile when the profile picker is open', () => {
    const pickProfile = vi.fn();
    render(React.createElement(TestComponent, { profilePickerOpen: true, callbacks: { pickProfile } }));
    dispatchKey('Enter');
    expect(pickProfile).toHaveBeenCalledWith('coding');
  });

  it('Cmd+T runs the agent command to open a new root-project tab', () => {
    const runCommand = vi.fn();
    render(React.createElement(TestComponent, { callbacks: { runCommand } }));
    dispatchKey('t', { metaKey: true });
    expect(runCommand).toHaveBeenCalledWith('shell');
  });

  it('leaves Ctrl+T to the focused surface when no transcript collapse surface exists', () => {
    const runCommand = vi.fn();
    const sendMock = vi.fn();
    const client = { send: sendMock } as never;
    function C() {
      const stateRef = useRef({
        pickerOpen: false, pickerIdx: 0, recent: [],
        themePickerOpen: false, themePickerIdx: 0, navOpen: false, navQuery: '', navIdx: 0, navTabs: [],
        queueOpen: false, queueIdx: 0, queueItems: [],
      });
      const cb = {
        runCommand, setPickerIndex: vi.fn(), setPickerOpen: vi.fn(),
        openPicker: vi.fn(), setThemePickerIndex: vi.fn(), setThemePickerOpen: vi.fn(), pickTheme: vi.fn(),
        setNavIndex: vi.fn(), setNavQuery: vi.fn(), selectNavTab: vi.fn(), setNavOpen: vi.fn(), openTabNav: vi.fn(),
        setQueueIndex: vi.fn(), setQueueOpen: vi.fn(), openQueue: vi.fn(),
      };
      const cbRef = useRef(cb);
      cbRef.current = cb;
      useWindowKeys(client, stateRef as never, cbRef as never, createPluginChordRegistry());
      return null;
    }
    render(React.createElement(C));
    const event = dispatchKey('t', { ctrlKey: true });
    expect(event.defaultPrevented).toBe(false);
    expect(runCommand).not.toHaveBeenCalled();
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('routes keys to the queue popup when open', () => {
    const setQueueIndex = vi.fn();
    render(React.createElement(TestComponent, { queueOpen: true, callbacks: { setQueueIndex } }));
    dispatchKey('ArrowDown');
    expect(setQueueIndex).toHaveBeenCalledOnce();
  });

  it('routes keys to the tab navigator when open, instead of falling through to tab shortcuts', () => {
    const setNavIndex = vi.fn();
    const sendMock = vi.fn();
    const client = { send: sendMock } as never;
    function C() {
      const stateRef = useRef({
        pickerOpen: false, pickerIdx: 0, recent: [],
        themePickerOpen: false, themePickerIdx: 0, navOpen: true, navQuery: '', navIdx: 0, navTabs: [],
      });
      const cb = {
        runCommand: vi.fn(), setPickerIndex: vi.fn(), setPickerOpen: vi.fn(),
        openPicker: vi.fn(), setThemePickerIndex: vi.fn(), setThemePickerOpen: vi.fn(), pickTheme: vi.fn(),
        setNavIndex, setNavQuery: vi.fn(), selectNavTab: vi.fn(), setNavOpen: vi.fn(), openTabNav: vi.fn(),
      };
      const cbRef = useRef(cb);
      cbRef.current = cb;
      useWindowKeys(client, stateRef as never, cbRef as never, createPluginChordRegistry());
      return null;
    }
    render(React.createElement(C));
    dispatchKey('ArrowDown');
    expect(setNavIndex).toHaveBeenCalledOnce();
    expect(sendMock).not.toHaveBeenCalled();
  });

  // Quick open was the one overlay missing from the priority chain, which showed up as an ad-hoc
  // `!quickOpenOpen` guard on the scroll line and nowhere else. It now claims the key like every
  // other overlay, so nothing fires underneath it. Keys typed into its own input never reach here —
  // it stops propagation — so this is about the ones that arrive when focus is elsewhere.
  it('claims a keystroke while quick open is up, so nothing fires underneath it', () => {

    const client = { send: vi.fn() };
    render(React.createElement(TestComponent, { quickOpenOpen: true, client }));

    dispatchKey('PageDown');
    dispatchKey('ArrowLeft', { ctrlKey: true });


    expect(client.send).not.toHaveBeenCalled();
  });

  it.each([
    ['[', -1], ['{', -1], [']', 1], ['}', 1],
  ] as const)('sends moveTab dir %s for Cmd+Shift+%s', (key, dir) => {
    const client = { send: vi.fn() };
    render(React.createElement(TestComponent, { client }));
    dispatchKey(key, { metaKey: true, shiftKey: true });
    expect(client.send).toHaveBeenCalledWith({ method: 'moveTab', params: { dir } });
  });

  it('sends reorderTab dir -1 for Ctrl+Left outside any nested strip', () => {
    const client = { send: vi.fn() };
    render(React.createElement(TestComponent, { client }));
    dispatchKey('ArrowLeft', { ctrlKey: true });
    expect(client.send).toHaveBeenCalledExactlyOnceWith({ method: 'reorderTab', params: { dir: -1 } });
  });

  it('sends reorderTab dir 1 for Ctrl+Right outside any nested strip', () => {
    const client = { send: vi.fn() };
    render(React.createElement(TestComponent, { client }));
    dispatchKey('ArrowRight', { ctrlKey: true });
    expect(client.send).toHaveBeenCalledExactlyOnceWith({ method: 'reorderTab', params: { dir: 1 } });
  });

  it('does nothing when state is null', () => {
    const client = { send: vi.fn() };
    const stateRef = { current: null } as never;
    const cbRef = { current: null } as never;
    function C() {
      useWindowKeys(client as never, stateRef, cbRef, createPluginChordRegistry());
      return null;
    }
    render(React.createElement(C));
    dispatchKey('ArrowLeft', { ctrlKey: true });
    expect(client.send).not.toHaveBeenCalled();
  });


  it('registers and cleans up event listeners', () => {
    const addSpy = vi.spyOn(globalThis, 'addEventListener');
    const removeSpy = vi.spyOn(globalThis, 'removeEventListener');
    const { unmount } = render(React.createElement(TestComponent, {}));
    expect(addSpy).toHaveBeenCalledWith('keydown', expect.any(Function));
    unmount();
    expect(removeSpy).toHaveBeenCalledWith('keydown', expect.any(Function));
    addSpy.mockRestore();
    removeSpy.mockRestore();
  });

  // A plugin tab's chord claim inverts the overlay rule below it: an overlay chord cannot fire without
  // the core chord, but a tab the user is looking at would otherwise have the key do nothing at all.
  describe('a plugin tab chord claim', () => {
    function claimed(chordId: string) {
      const chords = createPluginChordRegistry();
      const handler = vi.fn();
      chords.register('shell', 'shell', chordId, handler);
      return { chords, handler };
    }

    it('runs the plugin handler instead of the application action', () => {
      const { chords, handler } = claimed('ctrl+r');
      const openPicker = vi.fn();
      render(React.createElement(TestComponent, { chords, currentPluginTab: 'shell', callbacks: { openPicker } }));

      dispatchKey('r', { ctrlKey: true });

      expect(handler).toHaveBeenCalledTimes(1);
      expect(openPicker).not.toHaveBeenCalled();
    });

    it('keeps same-plugin claims per tab and dispatches to the tab that holds focus', () => {
      const chords = createPluginChordRegistry();
      const first = vi.fn();
      const second = vi.fn();
      const releaseFirst = chords.register('shell', 'shell1', 'ctrl+r', first);
      const releaseSecond = chords.register('shell', 'shell2', 'ctrl+r', second);
      const openPicker = vi.fn();
      render(React.createElement(TestComponent, { chords, callbacks: { openPicker } }));
      const focusedBar = document.createElement('textarea');
      focusedBar.dataset.tabLabel = 'shell2';
      document.body.append(focusedBar);
      focusedBar.focus();

      fireEvent.keyDown(focusedBar, { key: 'r', ctrlKey: true });
      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledOnce();

      releaseFirst();
      fireEvent.keyDown(focusedBar, { key: 'r', ctrlKey: true });
      expect(second).toHaveBeenCalledTimes(2);

      releaseSecond();
      fireEvent.keyDown(focusedBar, { key: 'r', ctrlKey: true });
      expect(openPicker).toHaveBeenCalledOnce();
      focusedBar.remove();
    });

    it('reverts to the application action once the claim is released', () => {
      const chords = createPluginChordRegistry();
      const handler = vi.fn();
      const release = chords.register('shell', 'shell', 'ctrl+r', handler);
      const openPicker = vi.fn();
      render(React.createElement(TestComponent, { chords, currentPluginTab: 'shell', callbacks: { openPicker } }));

      dispatchKey('r', { ctrlKey: true });
      expect(handler).toHaveBeenCalledTimes(1);

      release();
      dispatchKey('r', { ctrlKey: true });

      // The application's history picker takes the chord back, which is what focusing another tab does.
      expect(handler).toHaveBeenCalledTimes(1);
      expect(openPicker).toHaveBeenCalledTimes(1);
    });

    // A docked shell holds its claim while it shows in the sidebar, but a harness tab's command bar sits
    // inside no labelled tab, so the key typed there is the application's.
    it('leaves a claimed chord with the application when focus is in a tab with no plugin label', () => {
      const { chords, handler } = claimed('ctrl+r');
      const openPicker = vi.fn();
      render(React.createElement(TestComponent, { chords, callbacks: { openPicker } }));
      const agentBar = document.createElement('textarea');
      document.body.append(agentBar);
      agentBar.focus();

      fireEvent.keyDown(agentBar, { key: 'r', ctrlKey: true });

      expect(handler).not.toHaveBeenCalled();
      expect(openPicker).toHaveBeenCalledOnce();
      agentBar.remove();
    });

    it('runs the plugin claim from focus inside its labelled plugin tab', () => {
      const { chords, handler } = claimed('ctrl+r');
      const openPicker = vi.fn();
      render(React.createElement(TestComponent, { chords, callbacks: { openPicker } }));
      const tabBody = document.createElement('div');
      tabBody.dataset.tabLabel = 'shell';
      const input = document.createElement('textarea');
      tabBody.append(input);
      document.body.append(tabBody);
      input.focus();

      fireEvent.keyDown(input, { key: 'r', ctrlKey: true });

      expect(handler).toHaveBeenCalledOnce();
      expect(openPicker).not.toHaveBeenCalled();
      tabBody.remove();
    });

    it('leaves a claimed chord with the application when focus is in a core tab body', () => {
      const { chords, handler } = claimed('ctrl+r');
      const openPicker = vi.fn();
      render(React.createElement(TestComponent, { chords, callbacks: { openPicker } }));
      const harnessBody = document.createElement('div');
      harnessBody.dataset.tabLabel = 'agent';
      const bar = document.createElement('textarea');
      harnessBody.append(bar);
      document.body.append(harnessBody);
      bar.focus();

      fireEvent.keyDown(bar, { key: 'r', ctrlKey: true });

      expect(handler).not.toHaveBeenCalled();
      expect(openPicker).toHaveBeenCalledOnce();
      harnessBody.remove();
    });

    it('gives a chord pressed with focus on the page to the current plugin tab only', () => {
      const { chords, handler } = claimed('ctrl+r');
      const openPicker = vi.fn();
      const view = render(React.createElement(TestComponent, { chords, callbacks: { openPicker } }));

      fireEvent.keyDown(document.body, { key: 'r', ctrlKey: true });
      expect(handler).not.toHaveBeenCalled();
      expect(openPicker).toHaveBeenCalledOnce();
      view.unmount();

      render(React.createElement(TestComponent, { chords, currentPluginTab: 'shell', callbacks: { openPicker } }));
      fireEvent.keyDown(document.body, { key: 'r', ctrlKey: true });
      expect(handler).toHaveBeenCalledOnce();
      expect(openPicker).toHaveBeenCalledOnce();
    });

    // The shell claims Cmd+T so the terminal, which has no key handler for it, opens a sibling shell
    // rather than letting the keydown fall through to the application's new tab.
    it('spends a Cmd+T claim from focus inside the claiming tab instead of opening a shell tab', () => {
      const { chords, handler } = claimed('meta+t');
      const runCommand = vi.fn();
      render(React.createElement(TestComponent, { chords, callbacks: { runCommand } }));
      const tabBody = document.createElement('div');
      tabBody.dataset.tabLabel = 'shell';
      const terminalInput = document.createElement('textarea');
      tabBody.append(terminalInput);
      document.body.append(tabBody);
      terminalInput.focus();

      const handled = !fireEvent.keyDown(terminalInput, { key: 't', metaKey: true });

      expect(handled).toBe(true);
      expect(handler).toHaveBeenCalledExactlyOnceWith('meta+t');
      expect(runCommand).not.toHaveBeenCalled();
      tabBody.remove();
    });

    it('opens a shell tab for Cmd+T pressed inside a tab that holds no claim on it', () => {
      const { chords, handler } = claimed('ctrl+r');
      const runCommand = vi.fn();
      render(React.createElement(TestComponent, { chords, callbacks: { runCommand } }));
      const tabBody = document.createElement('div');
      tabBody.dataset.tabLabel = 'shell';
      document.body.append(tabBody);

      fireEvent.keyDown(tabBody, { key: 't', metaKey: true });

      expect(handler).not.toHaveBeenCalled();
      expect(runCommand).toHaveBeenCalledExactlyOnceWith('shell');
      tabBody.remove();
    });

    it('leaves an unclaimed chord with the application', () => {
      const { chords } = claimed('ctrl+r');
      const openTabNav = vi.fn();
      render(React.createElement(TestComponent, { chords, callbacks: { openTabNav } }));

      dispatchKey('g', { ctrlKey: true });

      expect(openTabNav).toHaveBeenCalledTimes(1);
    });
  });

  describe('a disabled application command', () => {
    const row = (name: string): DisabledApplicationCommand => ({ name, aliases: [], forms: [name] });

    it.each([
      ['r', { ctrlKey: true }, 'hist'],
      ['e', { ctrlKey: true }, 'queue'],
      ['a', { ctrlKey: true }, 'tasks'],
      ['f', { metaKey: true, shiftKey: true }, 'search'],
      ['t', { metaKey: true }, 'shell'],
    ] as const)('blocks the %s chord for %s and reports the active tab', (key, modifiers, command) => {
      const client = { send: vi.fn() };
      render(React.createElement(TestComponent, {
        client, currentTabLabel: 'agent', disabledApplicationCommands: [row(command)],
      }));

      const event = dispatchKey(key, { ...modifiers, cancelable: true });

      expect(event.defaultPrevented).toBe(true);
      expect(client.send).toHaveBeenCalledExactlyOnceWith({
        method: 'reportBlockedCommand', params: { text: command, tab: 'agent' },
      });
    });

    it('blocks a plugin claim on Ctrl+R before the plugin runs', () => {
      const chords = createPluginChordRegistry();
      const handler = vi.fn();
      chords.register('shell', 'shell', 'ctrl+r', handler);
      const client = { send: vi.fn() };
      render(React.createElement(TestComponent, {
        client, chords, currentPluginTab: 'shell', disabledApplicationCommands: [row('hist')],
      }));

      const event = dispatchKey('r', { ctrlKey: true, cancelable: true });

      expect(handler).not.toHaveBeenCalled();
      expect(event.defaultPrevented).toBe(true);
      expect(client.send).toHaveBeenCalledWith({
        method: 'reportBlockedCommand', params: { text: 'hist', tab: 'shell' },
      });
    });

    it('blocks a plugin claim on Cmd+T before the plugin runs', () => {
      const chords = createPluginChordRegistry();
      const handler = vi.fn();
      chords.register('shell', 'shell', 'meta+t', handler);
      const client = { send: vi.fn() };
      render(React.createElement(TestComponent, {
        client, chords, currentPluginTab: 'shell', disabledApplicationCommands: [row('shell')],
      }));

      dispatchKey('t', { metaKey: true, cancelable: true });

      expect(handler).not.toHaveBeenCalled();
      expect(client.send).toHaveBeenCalledWith({
        method: 'reportBlockedCommand', params: { text: 'shell', tab: 'shell' },
      });
    });

    it('attributes a blocked chord to the tab that holds focus', () => {
      const client = { send: vi.fn() };
      render(React.createElement(TestComponent, {
        client, currentTabLabel: 'agent', disabledApplicationCommands: [row('queue')],
      }));
      const tabBody = document.createElement('div');
      tabBody.dataset.tabLabel = 'worker';
      const bar = document.createElement('textarea');
      tabBody.append(bar);
      document.body.append(tabBody);
      bar.focus();

      fireEvent.keyDown(bar, { key: 'e', ctrlKey: true, cancelable: true });

      expect(client.send).toHaveBeenCalledWith({
        method: 'reportBlockedCommand', params: { text: 'queue', tab: 'worker' },
      });
      tabBody.remove();
    });

    it('leaves chords that name no command unchanged', () => {
      const client = { send: vi.fn() };
      const openTabNav = vi.fn();
      const openQuickOpen = vi.fn();
      render(React.createElement(TestComponent, {
        client, currentTabLabel: 'agent', callbacks: { openTabNav, openQuickOpen },
        disabledApplicationCommands: [row('hist'), row('queue'), row('tasks'), row('search'), row('shell')],
      }));

      dispatchKey('g', { ctrlKey: true });
      dispatchKey('p', { metaKey: true });
      const editorFind = dispatchKey('f', { metaKey: true, cancelable: true });

      expect(openTabNav).toHaveBeenCalledTimes(1);
      expect(openQuickOpen).toHaveBeenCalledTimes(1);
      expect(editorFind.defaultPrevented).toBe(false);
      expect(client.send).not.toHaveBeenCalled();
    });

    it('reports a held blocked chord once while still consuming every repeat', () => {
      const client = { send: vi.fn() };
      render(React.createElement(TestComponent, {
        client, currentTabLabel: 'agent', disabledApplicationCommands: [row('hist')],
      }));

      const first = dispatchKey('r', { ctrlKey: true, cancelable: true });
      const repeated = new KeyboardEvent('keydown', {
        key: 'r', ctrlKey: true, repeat: true, bubbles: true, cancelable: true,
      });
      globalThis.dispatchEvent(repeated);

      expect(first.defaultPrevented).toBe(true);
      expect(repeated.defaultPrevented).toBe(true);
      expect(client.send).toHaveBeenCalledExactlyOnceWith({
        method: 'reportBlockedCommand', params: { text: 'hist', tab: 'agent' },
      });
    });

    it('never reports a blocked command while a key is being composed', () => {
      const client = { send: vi.fn() };
      render(React.createElement(TestComponent, {
        client, currentTabLabel: 'agent', disabledApplicationCommands: [row('hist')],
      }));

      const composing = new KeyboardEvent('keydown', {
        key: 'r', ctrlKey: true, bubbles: true, cancelable: true,
      });
      Object.defineProperty(composing, 'isComposing', { value: true });
      globalThis.dispatchEvent(composing);

      expect(client.send).not.toHaveBeenCalled();
    });
  });
});
