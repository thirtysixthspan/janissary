import React, { type ReactNode } from 'react';
import { readFileSync } from 'node:fs';
import { act, cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import type { ShellPayload } from '@shared/plugins/shell/shared';
import type { BackgroundReplyView, PendingAcpReplyNameView, PendingQuestionView, TabView } from '@shared/protocol';
import type { PluginTerminal, TabPluginClientCapabilities } from '../api';
import { disabledApplicationCommand } from '../../shared/command-availability';
import { PluginChordProvider, createPluginChordRegistry, type PluginChordRegistry } from '../PluginChords';
import { AppCommandBarProvider, AppCommandBarTabScope, useAppCommandLine } from '../../shared/command-bar/AppCommandBar';
import {
  registerCommandLineInsertion, registerCommandLineReplacement,
  type CommandLineInsertion, type CommandLineReplacement,
} from '../../shared/command-bar/app-command-bar-scope';
import { ShellTab } from './ShellTab';
import { QuestionPanel } from '../../shared/questions/QuestionPanel';
import type { JanusClient } from '../../shared/ws/ws';
import { useSectionNav } from '../../useSectionNav';
import { terminalSelectionText } from '../../shared/terminal/terminal/selection';

// The emulator and its fit addon are stubbed so the tab's own logic — routing, focus, the chord claim —
// is what is under test rather than xterm.js's renderer, which jsdom cannot run. The stub records what
// it was handed, so a resize or a teardown assertion still has something to look at.
const terminals: FakeTerminal[] = [];
const commandStateHandlers: { id: number; handle: (data: string) => boolean }[] = [];

interface FakeTerminal {
  written: string[];
  disposed: boolean;
  options: Record<string, unknown>;
  resizes: { cols: number; rows: number }[];
  focusCalls: number;
  selection: string;
  selectionClearCalls: number;
  scrollCalls: number[];
  bottomCalls: number;
  // What the screen holds, one entry per buffer row, for the transcript find to read.
  lines: string[];
  scrolledTo: number[];
  selectedLines: [number, number][];
}

// The active buffer the stub reports: the prompt rows the tab reads, and the screen's rows as the
// transcript find reads them.
function fakeActiveBuffer(lines: () => string[]) {
  return {
    baseY: 0, cursorY: 0, type: 'normal',
    get length() { return lines().length; },
    getLine: (row: number) => {
      const text = lines()[row];
      return text === undefined ? undefined : { isWrapped: false, translateToString: () => text };
    },
  };
}

vi.mock('@xterm/xterm', () => ({
  Terminal: class {
    written: string[] = [];
    disposed = false;
    resizes: { cols: number; rows: number }[] = [];
    focusCalls = 0;
    selection = '';
    selectionClearCalls = 0;
    scrollCalls: number[] = [];
    bottomCalls = 0;
    lines: string[] = [];
    scrolledTo: number[] = [];
    selectedLines: [number, number][] = [];
    private readonly decorationDisposers: (() => void)[] = [];
    options: Record<string, unknown>;

    constructor(options: Record<string, unknown>) {
      this.options = options;
      terminals.push(this as unknown as FakeTerminal);
    }

    loadAddon() {}
    open() {}
    dispose() {
      this.disposed = true;
      for (const disposeDecoration of this.decorationDisposers) disposeDecoration();
    }
    write(data: string, callback?: () => void) { this.written.push(data); callback?.(); }
    hasSelection() { return this.selection !== ''; }
    getSelection() { return this.selection; }
    clearSelection() { this.selectionClearCalls += 1; }
    attachCustomKeyEventHandler() {}
    textarea = undefined;
    buffer = { active: fakeActiveBuffer(() => this.lines) };
    onCursorMove() { return { dispose: () => {} }; }
    onWriteParsed() { return { dispose: () => {} }; }
    registerMarker() { return { line: 0, dispose: () => {} }; }
    registerDecoration() {
      const element = document.createElement('div');
      const dispose = () => { element.remove(); };
      this.decorationDisposers.push(dispose);
      return {
        onRender: (render: (element: HTMLElement) => void) => {
          document.body.append(element);
          render(element);
          return { dispose: () => {} };
        },
        dispose,
      };
    }
    onData() { return { dispose: () => {} }; }
    parser = {
      registerOscHandler: (id: number, handler: (data: string) => boolean) => {
        commandStateHandlers.push({ id, handle: handler });
        return { dispose: () => {} };
      },
    };
    focus() { this.focusCalls += 1; }
    scrollLines(amount: number) { this.scrollCalls.push(amount); }
    scrollToBottom() { this.bottomCalls += 1; }
    scrollToLine(line: number) { this.scrolledTo.push(line); }
    selectLines(start: number, end: number) { this.selectedLines.push([start, end]); }
    get cols() { return 100; }
    get rows() { return 30; }
  },
}));

vi.mock('@xterm/addon-fit', () => ({
  FitAddon: class { fit() {} activate() {} dispose() {} },
}));

// The payload's nonce, so the markers these tests feed are signed exactly as the installed hooks would
// sign them. `useShellTerminal.test.ts` covers the markers that lack it.
const NONCE = 'c'.repeat(32);

// jsdom has no ResizeObserver, and the terminal registers one. Stubbed rather than installed globally
// so nothing else in the suite can see it.
vi.stubGlobal('ResizeObserver', class {
  observe() {}
  unobserve() {}
  disconnect() {}
});

// jsdom does not lay anything out, so the completion picker's scroll to its selected row is a stub.
Element.prototype.scrollIntoView = vi.fn();

const PAYLOAD: ShellPayload = {
  instanceKey: 'shell-1', ptyId: 'pty7', cwd: '/repo', root: '/repo', workspace: false, cols: 80, rows: 24,
  connections: [], schedule: [], hookNonce: NONCE,
};

// A shell whose workspace clone is still landing: no terminal yet.
const PROVISIONING: ShellPayload = {
  instanceKey: 'shell-1', provisioning: true, cwd: '/repo/.janissary/workspace/kemal', root: '/repo',
  workspaceDir: '/repo/.janissary/workspace/kemal', workspace: true, connections: [], schedule: [], hookNonce: NONCE,
};

type Written = string[];

// `Promise.withResolvers` (ES2024) predates this project's `lib` target; a small typed shim keeps
// the tests off the disallowed "extract resolver from `new Promise()`" pattern regardless.
function withResolvers<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  const state = { resolve: undefined as unknown as (value: T) => void };
  const promise = new Promise<T>((resolve) => { state.resolve = resolve; });
  return { promise, resolve: state.resolve };
}

function makeCapabilities(overrides: {
  active?: boolean;
  dispatched?: boolean;
  output?: string;
  coreResponse?: boolean;
  result?: unknown;
  resultFactory?: () => unknown;
  completions?: { matches: string[]; newInput: string; newCursor: number };
  complete?: (request: { line: string; cursor: number }) => { matches: string[]; newInput: string; newCursor: number } | undefined;
  status?: { ptyId: string; running: boolean };
  claimedChords?: readonly string[];
  label?: string;
  dotColor?: string;
  recording?: string;
  onBackgroundReply?: TabPluginClientCapabilities['onBackgroundReply'];
  onPendingAcpReplyName?: TabPluginClientCapabilities['onPendingAcpReplyName'];
} = {}) {
  const written: Written = [];
  const resized: { cols: number; rows: number }[] = [];
  const closed: number[] = [];
  const handle: PluginTerminal = {
    write: (data) => {
      if (!data.startsWith("export PROMPT='%B>%b '")) written.push(data);
    },
    resize: (cols, rows) => { resized.push({ cols, rows }); },
    onExit: vi.fn(),
    detach: vi.fn(),
  };
  const attachTerminal = vi.fn((_ptyId: string, _onData: (data: string) => void) => handle);
  // The dispatch answer is held until the test releases it, so an assertion can be made *after* the
  // line has been dealt with rather than in the same tick the request was made — asserting an array
  // that starts empty inside `waitFor` passes whether or not the code ever writes to it.
  const { promise: answered, resolve: answerDispatch } = withResolvers<void>();
  const openConnection = vi.fn();
  const capabilities = {
    resourceUrl: (reference: string) => reference,
    intent: vi.fn(async (name: string, _payload?: unknown) => {
      if (name === 'terminal-status') return overrides.status ?? { ptyId: PAYLOAD.ptyId, running: true };
      if (name === 'dispatch-command' && typeof _payload === 'object' && _payload !== null && 'discard' in _payload) return null;
      if (name === 'dispatch' || name === 'dispatch-command') {
        await answered;
        const result = overrides.resultFactory ? overrides.resultFactory() : overrides.result;
        return {
          dispatched: overrides.dispatched ?? false,
          output: overrides.output ?? '',
          coreResponse: overrides.coreResponse,
          ...(result !== undefined && { result }),
        };
      }
      if (name === 'complete') {
        return overrides.complete?.(_payload as { line: string; cursor: number })
          ?? overrides.completions ?? { matches: [], newInput: '', newCursor: 0 };
      }
      return {};
    }) as TabPluginClientCapabilities['intent'],
    copyText: vi.fn(),
    splitAction: null,
    active: overrides.active ?? true,
    dock: null,
    close: vi.fn(() => { closed.push(1); }),
    attachTerminal,
    openConnection,
    openFileNavigator: vi.fn(),
    launchAgentHere: vi.fn(),
    reportFailure: vi.fn(),
    // What the host accepted at activation and put on this tab's view — the shell manifest claims
    // `ctrl+r`, `meta+t`, and `meta+f`, so that is the default here too.
    claimedChords: overrides.claimedChords ?? ['ctrl+r', 'meta+t', 'meta+f'],
    dotColor: overrides.dotColor,
    label: overrides.label ?? 'shell1',
    // Present only once the recorder has opened a file, and the flag's pressability is read from it.
    ...(overrides.recording !== undefined && {
      recording: overrides.recording,
      openRecording: vi.fn(),
    }),
    ...(overrides.onBackgroundReply !== undefined && { onBackgroundReply: overrides.onBackgroundReply }),
    ...(overrides.onPendingAcpReplyName !== undefined && { onPendingAcpReplyName: overrides.onPendingAcpReplyName }),
  } as unknown as TabPluginClientCapabilities;
  return {
    capabilities, closed, handle, openConnection, resized, written,
    releaseDispatch: () => { answerDispatch(); },
  };
}

function shellReceipt(replyId: string, role: 'ask' | 'tell' = 'ask') {
  return { replyId, role, name: `acp:${role}:shell1` };
}

function recordReceipt(replyId: string, recordId: string, name: string) {
  return { replyId, kind: 'record' as const, recordId, name };
}

function backgroundReplies() {
  let receive: (reply: BackgroundReplyView) => void = () => {};
  const subscribe = vi.fn((callback: (reply: BackgroundReplyView) => void) => {
    receive = callback;
    return () => {};
  });
  return { subscribe, send: (reply: BackgroundReplyView) => { receive(reply); } };
}

function pendingNames() {
  let receive: (update: PendingAcpReplyNameView) => void = () => {};
  const subscribe = vi.fn((callback: (update: PendingAcpReplyNameView) => void) => {
    receive = callback;
    return () => {};
  });
  return { subscribe, send: (update: PendingAcpReplyNameView) => { receive(update); } };
}

// The application state a plugin tab's bar reaches in the running application: the interception every
// command bar runs, plus the chord registry. Built here through the same hook `App.tsx` uses, so the
// cases below exercise the real classification rather than a stand-in that always answers "not
// intercepted" and would pass whatever the tab did.
type AppBarOptions = {
  tabs?: TabView[];
  activeTab?: number;
  guard?: (index: number) => boolean;
  ghostHistory?: string[];
  blockingOverlayOpen?: boolean;
  overlayOwnsCommandBar?: boolean;
  queueTab?: string;
  queueOpen?: boolean;
  queueIndex?: number;
  queueItems?: string[];
  onEditQueued?: (text: string) => void;
  onDeleteQueued?: () => void;
  queuedLines?: Record<string, string[]>;
  insertions?: Map<string, CommandLineInsertion>;
  replacements?: Map<string, CommandLineReplacement>;
  onFocusTab?: (label: string | undefined) => void;
  disabledApplicationCommand?: (line: string) => boolean;
};

type AppBarOpeners = Record<
  'openPicker' | 'openThemePicker' | 'openAppThemePicker' | 'openQueue' | 'openTaskPicker' | 'openProfilePicker'
  | 'openTabNavWithQuery',
  () => void
>;

function tab(label: string): TabView {
  return { label, number: 1, group: 0, busy: false, hasUnread: false } as unknown as TabView;
}

function disabledBy(...names: string[]): (line: string) => boolean {
  const rows = names.map((name) => ({ name, aliases: [], forms: [name] }));
  return (line) => disabledApplicationCommand(line, rows) !== undefined;
}

function AppBar({ chords, label, options, openQuitConfirm, openers, children }: {
  chords: PluginChordRegistry;
  label: string;
  options: AppBarOptions;
  openQuitConfirm: () => void;
  openers: AppBarOpeners;
  children: ReactNode;
}) {
  const intercept = useAppCommandLine({
    ...openers,
    navOpen: false, setNavOpen: () => {},
    tabs: options.tabs ?? [tab('shell1')],
    activeTab: options.activeTab ?? 0,
    openQuitConfirm,
    guardRef: { current: options.guard ?? null },
    disabledApplicationCommand: options.disabledApplicationCommand,
  });
  return (
    <PluginChordProvider registry={chords}>
      <AppCommandBarProvider bar={{
        intercept,
        ghostHistory: options.ghostHistory ?? [],
        blockingOverlayOpen: options.blockingOverlayOpen,
        overlayOwnsCommandBar: options.overlayOwnsCommandBar,
        onFocusTab: options.onFocusTab,
        queueTab: options.queueTab ?? 'shell1',
        queueOpen: options.queueOpen,
        queueIndex: options.queueIndex,
        queueItems: options.queueItems,
        onEditQueued: options.onEditQueued,
        onDeleteQueued: options.onDeleteQueued,
        queuedLinesOf: (tabLabel) => options.queuedLines?.[tabLabel],
        registerCommandLineInsertion: (tabLabel, handler) =>
          registerCommandLineInsertion(options.insertions ?? new Map(), tabLabel, handler),
        registerCommandLineReplacement: (tabLabel, handler) =>
          registerCommandLineReplacement(options.replacements ?? new Map(), tabLabel, handler),
        disabledApplicationCommand: options.disabledApplicationCommand,
      }}>
        <AppCommandBarTabScope label={label}>{children}</AppCommandBarTabScope>
      </AppCommandBarProvider>
    </PluginChordProvider>
  );
}

function mountShell(
  payload: ShellPayload,
  capabilities: TabPluginClientCapabilities,
  options: AppBarOptions = {},
) {
  const chords = createPluginChordRegistry();
  const openQuitConfirm = vi.fn();
  // Spies rather than no-ops, so a case can tell which overlay a bare word opened rather than only that
  // the line was intercepted.
  const openers: AppBarOpeners = {
    openPicker: vi.fn(), openThemePicker: vi.fn(), openAppThemePicker: vi.fn(),
    openQueue: vi.fn(), openTaskPicker: vi.fn(), openProfilePicker: vi.fn(), openTabNavWithQuery: vi.fn(),
  };
  const renderShell = (nextPayload = payload, nextCapabilities = capabilities, nextOptions = options) => (
    <AppBar
      chords={chords} label={nextCapabilities.label ?? 'shell1'} options={nextOptions}
      openQuitConfirm={openQuitConfirm} openers={openers}
    >
      <ShellTab payload={nextPayload} capabilities={nextCapabilities} />
    </AppBar>
  );
  const view = render(renderShell());
  return {
    chords, openQuitConfirm, openers, ...view,
    rerenderShell: (nextPayload = payload, nextCapabilities = capabilities, nextOptions = options) => {
      view.rerender(renderShell(nextPayload, nextCapabilities, nextOptions));
    },
  };
}

function renderTab(options: Parameters<typeof makeCapabilities>[0] & AppBarOptions = {}) {
  const made = makeCapabilities(options);
  const view = mountShell(PAYLOAD, made.capabilities, options);
  return { ...made, ...view, terminal: terminals.at(-1)! };
}

// What the shell behind the tab prints: the callback the tab handed its terminal attachment.
function shellOutput(capabilities: TabPluginClientCapabilities): (data: string) => void {
  return vi.mocked(capabilities.attachTerminal!).mock.calls.at(-1)![1];
}

function bar(): HTMLTextAreaElement {
  return screen.getByLabelText('Shell command') as HTMLTextAreaElement;
}

function completionPicker(): HTMLElement | null {
  return document.querySelector<HTMLElement>('.picker.shell-completions');
}

function completionRows(): string[] {
  return [...document.querySelectorAll('.shell-completions .picker-row')].map((row) => row.textContent);
}

function selectedCompletion(): string | null | undefined {
  return completionPicker()?.querySelector('.picker-row.selected')?.textContent;
}

function dragOverReply(text: string): HTMLElement {
  const reply = document.createElement('div');
  reply.className = 'shell-output-block';
  reply.textContent = text;
  const body = document.querySelector<HTMLElement>('.shell-body')!;
  body.append(reply);
  const area = { left: 0, top: 0, right: 400, bottom: 40, x: 0, y: 0, width: 400, height: 40, toJSON: () => ({}) };
  body.getBoundingClientRect = () => area;
  reply.getBoundingClientRect = () => area;
  Object.defineProperty(document, 'caretPositionFromPoint', {
    configurable: true,
    value: (x: number) => ({ offsetNode: reply.firstChild, offset: Math.min(Math.round(x / 10), text.length) }),
  });
  fireEvent.mouseDown(reply, { button: 0, clientX: 0, clientY: 20 });
  fireEvent.mouseMove(document, { clientX: text.length * 10, clientY: 20 });
  fireEvent.mouseUp(document, { button: 0, clientX: text.length * 10, clientY: 20 });
  Reflect.deleteProperty(document, 'caretPositionFromPoint');
  return reply;
}

describe('ShellTab', () => {
  it('replaces its draft, focuses the bar, unregisters, and does not submit', () => {
    const replacements = new Map<string, CommandLineReplacement>();
    const { capabilities, unmount } = renderTab({ replacements });
    const replacement = replacements.get('shell1');
    expect(replacement).toBeDefined();

    act(() => replacement?.('profile launch writing'));

    expect(bar().value).toBe('profile launch writing');
    expect(document.activeElement).toBe(bar());
    expect(capabilities.intent).not.toHaveBeenCalledWith('dispatch', 'profile launch writing');

    unmount();
    expect(replacements.has('shell1')).toBe(false);
  });

  it('reports its focused command bar to the application', () => {
    const onFocusTab = vi.fn();
    renderTab({ onFocusTab });
    fireEvent.focus(bar());
    expect(onFocusTab).toHaveBeenCalledWith('shell1');
    fireEvent.blur(bar());
    expect(onFocusTab).toHaveBeenLastCalledWith(undefined);
  });

  it('seats clipboard and shell history on top of the command bar at its measured height', () => {
    const styles = readFileSync('web/src/plugins/shell/shell.css', 'utf8');
    expect(styles).toContain('.shell-tab .picker.clipboard-history { bottom: var(--command-bar-height, 0); max-height: 50%; }');
    expect(styles).toContain('.shell-tab .picker.shell-history { bottom: var(--command-bar-height, 0); max-height: 50%; }');
  });

  it('lights the terminal focus line in the tab colour, falling back to the shell default', () => {
    renderTab({ dotColor: '#ff8800' });
    expect(document.querySelector<HTMLElement>('.shell-body')!.style.getPropertyValue('--shell-focus-color')).toBe('#ff8800');
    cleanup();
    renderTab();
    expect(document.querySelector<HTMLElement>('.shell-body')!.style.getPropertyValue('--shell-focus-color')).toBe('#7ee787');
  });

  it('dims the terminal focus line until the terminal holds the keyboard, and pads the text clear of it', () => {
    const styles = readFileSync('web/src/plugins/shell/shell.css', 'utf8');
    expect(styles).toMatch(/\.shell-body::before \{[^}]*background: var\(--border\);/);
    expect(styles).toContain('.shell-body:focus-within::before { background: var(--shell-focus-color, var(--accent)); }');
    expect(styles).toContain('.shell-body .xterm { padding-left: 12px; }');
  });

  it('disables shell input while Quick Open is visible', () => {
    renderTab({ blockingOverlayOpen: true });
    expect(bar()).toBeDisabled();
  });

  it('leaves application overlay keys to the window handler', () => {
    const { capabilities } = renderTab({ overlayOwnsCommandBar: true });
    fireEvent.keyDown(bar(), { key: 'Tab' });
    expect(capabilities.intent).not.toHaveBeenCalledWith('complete', expect.anything());
  });

  it('moves focus between the command bar and terminal with Shift+Tab', () => {
    renderTab();
    const terminal = terminals.at(-1)!;

    expect(fireEvent.keyDown(bar(), { key: 'Tab', shiftKey: true })).toBe(false);
    expect(terminal.focusCalls).toBe(1);

    expect(fireEvent.keyDown(document.querySelector('.shell-body')!, { key: 'Tab', shiftKey: true })).toBe(false);
    expect(document.activeElement).toBe(bar());
  });

  it('keeps Shift+Tab from the application\'s section cycling, which listens ahead of it', () => {
    const focusCenter = vi.fn();
    function SectionNav() {
      const keyboardCapturedRef = React.useRef(false);
      useSectionNav([tab('shell1')], focusCenter, keyboardCapturedRef);
      return null;
    }
    render(<SectionNav />);
    renderTab();
    const terminal = terminals.at(-1)!;

    fireEvent.keyDown(bar(), { key: 'Tab', shiftKey: true });
    expect(terminal.focusCalls).toBe(1);

    fireEvent.keyDown(document.querySelector('.shell-body')!, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(bar());
    expect(focusCenter).not.toHaveBeenCalled();
  });

  it('cycles Shift+Tab from the command bar to a collapsed question bar and back to the terminal', () => {
    const focusCenter = vi.fn();
    function SectionNav() {
      const keyboardCapturedRef = React.useRef(false);
      useSectionNav([tab('shell1')], focusCenter, keyboardCapturedRef);
      return null;
    }
    render(<SectionNav />);
    const { container } = renderTab();
    container.classList.add('app-center');
    container.dataset.tabLabel = 'shell1';
    const shellBody = document.querySelector('.shell-body')!;
    const terminalTextArea = document.createElement('textarea');
    terminalTextArea.className = 'xterm-helper-textarea';
    shellBody.append(terminalTextArea);
    const question: PendingQuestionView = {
      id: 'question-shell', tab: 'shell1', kind: 'approve', question: 'Ship it?', options: ['yes', 'no'],
    };
    render(<QuestionPanel question={question} client={{ send: vi.fn() } as unknown as JanusClient} />);
    fireEvent.click(screen.getByRole('button', { name: 'Roll up question' }));
    const rollDown = screen.getByRole('button', { name: 'Roll down question' });
    const terminal = terminals.at(-1)!;
    const focusCalls = terminal.focusCalls;

    fireEvent.keyDown(bar(), { key: 'Tab', shiftKey: true });
    expect(rollDown).toHaveFocus();
    expect(terminal.focusCalls).toBe(focusCalls);
    expect(focusCenter).not.toHaveBeenCalled();

    fireEvent.keyDown(rollDown, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(terminalTextArea);
    expect(focusCenter).not.toHaveBeenCalled();

    fireEvent.keyDown(shellBody, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(bar());
    expect(focusCenter).not.toHaveBeenCalled();
  });

  it('loads the selected queued command into its own bar and edits that queue entry', () => {
    const onEditQueued = vi.fn();
    renderTab({ queueOpen: true, queueItems: ['next command', 'later command'], onEditQueued });

    expect(bar()).toHaveValue('next command');
    fireEvent.change(bar(), { target: { value: 'edited command' } });

    expect(onEditQueued).toHaveBeenCalledWith('edited command');
  });

  it('deletes the selected queue entry when Backspace is pressed on an empty line', () => {
    const onDeleteQueued = vi.fn();
    renderTab({ queueOpen: true, queueItems: ['next command'], onDeleteQueued });

    fireEvent.change(bar(), { target: { value: '' } });
    fireEvent.keyDown(bar(), { key: 'Backspace' });

    expect(onDeleteQueued).toHaveBeenCalledOnce();
    expect(bar()).toHaveValue('');
  });

  it('does not submit the selected queue line when Return is pressed', () => {
    const { written } = renderTab({ queueOpen: true, queueItems: ['next command'] });

    fireEvent.keyDown(bar(), { key: 'Enter' });

    expect(written).toEqual([]);
  });

  it('registers task insertion at its own caret without submitting to the shell', () => {
    const insertions = new Map<string, CommandLineInsertion>();
    const { written } = renderTab({ insertions });
    fireEvent.change(bar(), { target: { value: 'echo done' } });
    bar().setSelectionRange(5, 5);

    act(() => { insertions.get('shell1')?.('execute ./ai/tasks/build.md'); });

    expect(bar()).toHaveValue('echo execute ./ai/tasks/build.mddone');
    expect(written).toEqual([]);
  });

  it('leaves its draft and focus alone while the queue popup opens and closes over another tab', () => {
    const onEditQueued = vi.fn();
    const popup = (queueOpen: boolean) => ({ queueTab: 'agent', queueOpen, queueItems: ['agent command'], onEditQueued });
    const { capabilities, rerenderShell } = renderTab(popup(false));
    fireEvent.change(bar(), { target: { value: 'unsent draft' } });
    const elsewhere = document.createElement('button');
    document.body.append(elsewhere);
    elsewhere.focus();

    rerenderShell(PAYLOAD, capabilities, popup(true));
    expect(bar()).toHaveValue('unsent draft');
    expect(document.activeElement).toBe(elsewhere);
    fireEvent.change(bar(), { target: { value: 'unsent draft!' } });
    expect(onEditQueued).not.toHaveBeenCalled();

    rerenderShell(PAYLOAD, capabilities, popup(false));
    expect(bar()).toHaveValue('unsent draft!');
    elsewhere.remove();
  });

  it('drains a line another tab queued for it while zsh is idle', async () => {
    const queued = ['!ls'];
    const { capabilities, rerenderShell, written } = renderTab({ active: false });
    const intent = capabilities.intent as unknown as {
      getMockImplementation: () => (name: string, payload: unknown) => unknown;
      mockImplementation: (fn: (name: string, payload: unknown) => unknown) => void;
    };
    const answer = intent.getMockImplementation();
    intent.mockImplementation(async (name, payload) => {
      if (name === 'dequeue-command') {
        const line = queued.shift();
        return line === undefined ? null : { line, receipt: `receipt-${line}` };
      }
      return answer(name, payload);
    });

    rerenderShell(PAYLOAD, capabilities, { queuedLines: { shell1: ['!ls'] } });

    await waitFor(() => { expect(written).toEqual(['ls\n']); });
    expect(queued).toEqual([]);
  });

  it('waits for terminal attachment before draining queued shell lines', async () => {
    const { promise: attachment, resolve: resolveAttachment } = withResolvers<PluginTerminal>();
    const made = makeCapabilities();
    const attachTerminal = made.capabilities.attachTerminal as unknown as {
      mockImplementation: (attach: () => Promise<PluginTerminal>) => void;
    };
    attachTerminal.mockImplementation(() => attachment);
    const queued = ['!first', '!second'];
    const intent = made.capabilities.intent as unknown as {
      getMockImplementation: () => (name: string, payload: unknown) => unknown;
      mockImplementation: (fn: (name: string, payload: unknown) => unknown) => void;
    };
    const answer = intent.getMockImplementation();
    intent.mockImplementation(async (name, payload) => {
      if (name === 'dequeue-command') {
        const line = queued.shift();
        return line === undefined ? null : { line, receipt: `receipt-${line}` };
      }
      return answer(name, payload);
    });
    const { rerenderShell } = mountShell(PAYLOAD, made.capabilities);

    rerenderShell(PAYLOAD, made.capabilities, { queuedLines: { shell1: ['!first', '!second'] } });
    await act(async () => {});
    expect(made.capabilities.intent).not.toHaveBeenCalledWith('dequeue-command', null);
    expect(made.written).toEqual([]);
    expect(queued).toEqual(['!first', '!second']);

    await act(async () => { resolveAttachment(made.handle); });
    await waitFor(() => { expect(made.written).toEqual(['first\n']); });
    expect(made.capabilities.intent).toHaveBeenCalledWith('dequeue-command', null);
    expect((made.capabilities.intent as unknown as { mock: { calls: unknown[][] } }).mock.calls
      .filter(([name]) => name === 'dequeue-command')).toHaveLength(1);

    await act(async () => { commandStateHandlers.findLast(({ id }) => id === 133)?.handle(`D;${NONCE}`); });
    await waitFor(() => { expect(made.written).toEqual(['first\n', 'second\n']); });
    expect((made.capabilities.intent as unknown as { mock: { calls: unknown[][] } }).mock.calls
      .filter(([name]) => name === 'dequeue-command')).toHaveLength(2);
  });

  it('discards the receipt for a queued shell-first line', async () => {
    const { capabilities, rerenderShell, written } = renderTab();
    const intent = capabilities.intent as unknown as {
      getMockImplementation: () => (name: string, payload: unknown) => unknown;
      mockImplementation: (fn: (name: string, payload: unknown) => unknown) => void;
    };
    const answer = intent.getMockImplementation();
    let available = true;
    intent.mockImplementation(async (name, payload) => {
      if (name === 'dequeue-command') {
        if (!available) return null;
        available = false;
        return { line: '!pwd', receipt: 'shell-first' };
      }
      return answer(name, payload);
    });

    rerenderShell(PAYLOAD, capabilities, { queuedLines: { shell1: ['!pwd'] } });

    await waitFor(() => { expect(written).toEqual(['pwd\n']); });
    expect(capabilities.intent).toHaveBeenCalledWith('dispatch-command', { receipt: 'shell-first', discard: true });
    expect(capabilities.intent).not.toHaveBeenCalledWith('dispatch-command', { receipt: 'shell-first' });
  });

  it('dispatches a queued application line by receipt and does not discard its consumed receipt', async () => {
    const { capabilities, releaseDispatch, rerenderShell, written } = renderTab({ dispatched: true });
    const intent = capabilities.intent as unknown as {
      getMockImplementation: () => (name: string, payload: unknown) => unknown;
      mockImplementation: (fn: (name: string, payload: unknown) => unknown) => void;
    };
    const answer = intent.getMockImplementation();
    let available = true;
    intent.mockImplementation(async (name, payload) => {
      if (name === 'dequeue-command') {
        if (!available) return null;
        available = false;
        return { line: 'help', receipt: 'application' };
      }
      return answer(name, payload);
    });

    rerenderShell(PAYLOAD, capabilities, { queuedLines: { shell1: ['help'] } });
    await waitFor(() => { expect(capabilities.intent).toHaveBeenCalledWith('dispatch-command', { receipt: 'application' }); });
    await act(async () => { releaseDispatch(); });

    expect(written).toEqual([]);
    expect(capabilities.intent).not.toHaveBeenCalledWith('dispatch-command', { receipt: 'application', discard: true });
  });

  it('does not ask for its next line when a line is queued for another tab', async () => {
    const { capabilities, rerenderShell } = renderTab();

    rerenderShell(PAYLOAD, capabilities, { queuedLines: { agent: ['ls'] } });
    await act(async () => {});

    expect(capabilities.intent).not.toHaveBeenCalledWith('dequeue-command', null);
  });

  it('uses the tab dot color for the command bar dot', () => {
    const { container } = renderTab({ dotColor: 'rgb(12, 34, 56)' });
    expect(container.querySelector(':scope .command-area .dot')).toHaveStyle({ color: 'rgb(12, 34, 56)' });
  });

  it('blinks the command bar dot while zsh is executing a command', () => {
    const { capabilities } = renderTab();
    act(() => { commandStateHandlers.findLast(({ id }) => id === 133)?.handle(`C;${NONCE}`); });

    expect(document.querySelector('.command-area .dot')).toHaveClass('busy');
    expect(capabilities.intent).toHaveBeenCalledWith('command-state', { running: true });
  });

  it('reads queue on its command line while zsh is executing a command', () => {
    renderTab();
    expect(document.querySelector('.command-area .command')).not.toHaveTextContent('queue');

    act(() => { commandStateHandlers.findLast(({ id }) => id === 133)?.handle(`C;${NONCE}`); });

    expect(document.querySelector('.command-area .command')).toHaveTextContent('queue');
  });

  it('queues a line submitted while zsh is busy and runs it when zsh returns to its prompt', async () => {
    const queued: string[] = [];
    const { capabilities, releaseDispatch, written } = renderTab({ dispatched: false });
    const intent = capabilities.intent as unknown as {
      getMockImplementation: () => (name: string, payload: unknown) => unknown;
      mockImplementation: (fn: (name: string, payload: unknown) => unknown) => void;
    };
    const answer = intent.getMockImplementation();
    intent.mockImplementation(async (name, payload) => {
      if (name === 'queue') { queued.push(payload as string); return { queued: true }; }
      if (name === 'dequeue-command') {
        const line = queued.shift();
        return line === undefined ? null : { line, receipt: `receipt-${line}` };
      }
      return answer(name, payload);
    });
    act(() => { commandStateHandlers.findLast(({ id }) => id === 133)?.handle(`C;${NONCE}`); });

    fireEvent.change(bar(), { target: { value: '!ls -la' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });

    await waitFor(() => { expect(queued).toEqual(['!ls -la']); });
    expect(written).toEqual([]);
    expect(bar().value).toBe('');

    await act(async () => { commandStateHandlers.findLast(({ id }) => id === 133)?.handle(`D;${NONCE}`); });
    releaseDispatch();

    await waitFor(() => { expect(written).toEqual(['ls -la\n']); });
    expect(queued).toEqual([]);
    fireEvent.keyDown(bar(), { key: 'ArrowUp' });
    expect(bar().value).toBe('!ls -la');
  });

  it('queues a second line submitted before zsh reports the first one as running', async () => {
    const queued: string[] = [];
    const { capabilities, written } = renderTab();
    const intent = capabilities.intent as unknown as {
      getMockImplementation: () => (name: string, payload: unknown) => unknown;
      mockImplementation: (fn: (name: string, payload: unknown) => unknown) => void;
    };
    const answer = intent.getMockImplementation();
    intent.mockImplementation(async (name, payload) => {
      if (name === 'queue') { queued.push(payload as string); return { queued: true }; }
      if (name === 'dequeue-command') {
        const line = queued.shift();
        return line === undefined ? null : { line, receipt: `receipt-${line}` };
      }
      return answer(name, payload);
    });

    fireEvent.change(bar(), { target: { value: '!ssh host' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    fireEvent.change(bar(), { target: { value: '!ls' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });

    await waitFor(() => { expect(queued).toEqual(['!ls']); });
    expect(written).toEqual(['ssh host\n']);

    act(() => { commandStateHandlers.findLast(({ id }) => id === 133)?.handle(`C;${NONCE}`); });
    await act(async () => { commandStateHandlers.findLast(({ id }) => id === 133)?.handle(`D;${NONCE}`); });

    await waitFor(() => { expect(written).toEqual(['ssh host\n', 'ls\n']); });
    expect(queued).toEqual([]);
  });

  it('sends the current directory from zsh to the plugin intent', () => {
    const { capabilities } = renderTab();

    act(() => { commandStateHandlers.findLast(({ id }) => id === 7)?.handle(`${NONCE};${btoa('/work/child dir')}`); });

    expect(capabilities.intent).toHaveBeenCalledWith('cwd', '/work/child dir');
  });
  it('opens a sibling shell when the host spends its Cmd+T claim, without opening its history', () => {
    const { capabilities, chords, written } = renderTab();

    expect(chords.run('meta+t', 'shell1')).toBe(true);

    expect(capabilities.intent).toHaveBeenCalledWith('sibling', null);
    expect(capabilities.intent).not.toHaveBeenCalledWith('dispatch', 'zsh');
    expect(document.querySelector('.shell-history')).toBeNull();
    expect(written).toEqual([]);
  });

  // The bar answering Cmd+T itself was a second path that only worked with the bar focused. Leaving
  // the key alone is what lets the window handler spend the claim from the terminal and the bar alike.
  it('leaves Cmd+T in the command bar to the window handler and its claim', () => {
    const { capabilities } = renderTab();

    const handled = !fireEvent.keyDown(bar(), { key: 't', metaKey: true });

    expect(handled).toBe(false);
    expect(capabilities.intent).not.toHaveBeenCalledWith('sibling', null);
  });

  it('renders the working directory in the metadata row', () => {
    renderTab();

    expect(screen.getByText('$root/')).toBeInTheDocument();
  });

  it('renders a workspace cwd with its workspace shortcut', () => {
    mountShell({
      ...PAYLOAD,
      cwd: '/repo/.janissary/workspace/alex/src',
      workspace: true,
      workspaceDir: '/repo/.janissary/workspace/alex',
    }, makeCapabilities().capabilities);

    expect(screen.getByText('$workspace/alex/src')).toBeInTheDocument();
  });

  it('scrolls the active xterm terminal with transcript navigation keys', () => {
    renderTab();

    fireEvent.keyDown(document.body, { key: 'PageUp' });
    fireEvent.keyDown(document.body, { key: 'ArrowDown', ctrlKey: true });
    fireEvent.keyDown(document.body, { key: 'Escape' });

    expect(terminals.at(-1)?.scrollCalls).toEqual([-15, 1]);
    expect(terminals.at(-1)?.bottomCalls).toBe(1);
  });

  it('clears a nonempty command line on Escape without scrolling or submitting', () => {
    const { capabilities, terminal } = renderTab();
    fireEvent.change(bar(), { target: { value: 'git status' } });

    fireEvent.keyDown(bar(), { key: 'Escape' });

    expect(bar()).toHaveValue('');
    expect(capabilities.intent).not.toHaveBeenCalledWith('dispatch', 'git status');
    expect(terminal.bottomCalls).toBe(0);
  });

  it('leaves scroll keys alone while inactive or while an application overlay owns input', () => {
    renderTab({ active: false });
    fireEvent.keyDown(document.body, { key: 'PageDown' });
    expect(terminals.at(-1)?.scrollCalls).toEqual([]);
    cleanup();

    renderTab({ overlayOwnsCommandBar: true });
    fireEvent.keyDown(document.body, { key: 'PageDown' });
    expect(terminals.at(-1)?.scrollCalls).toEqual([]);
  });

  it('marks the row as workspaced only when the shell started in a workspace', () => {
    const { unmount } = renderTab();
    expect(screen.queryByLabelText('Workspaced')).not.toBeInTheDocument();
    unmount();

    mountShell({ ...PAYLOAD, workspace: true }, makeCapabilities().capabilities);
    expect(screen.getByLabelText('Workspaced')).toBeInTheDocument();
  });

  it('opens a file navigator and sibling shell from its own row buttons', async () => {
    const { capabilities } = renderTab();

    fireEvent.click(screen.getByTitle('Open file navigator here'));
    fireEvent.click(screen.getByTitle('New shell here'));

    expect(capabilities.openFileNavigator).toHaveBeenCalledTimes(1);
    expect(capabilities.intent).toHaveBeenCalledWith('sibling', null);
    expect(capabilities.intent).not.toHaveBeenCalledWith('dispatch', 'zsh');
    await act(async () => { await Promise.resolve(); });
    expect(capabilities.reportFailure).not.toHaveBeenCalled();
  });

  it('shows the provisioning flag and a dimmed sibling button while its workspace is still landing', () => {
    const { capabilities } = makeCapabilities();
    mountShell(PROVISIONING, capabilities);

    expect(screen.getByLabelText('Provisioning workspace')).toHaveClass('tab-flag', 'tab-flag--provisioning');
    expect(screen.queryByLabelText('Workspaced')).not.toBeInTheDocument();
    const sibling = screen.getByTitle('Waiting for the workspace');
    expect(sibling).toBeDisabled();
    fireEvent.click(sibling);
    expect(capabilities.intent).not.toHaveBeenCalledWith('sibling', null);
    expect(readFileSync('web/src/plugins/shell/shell.css', 'utf8'))
      .toContain('.shell-tab-header .tab-launch-agent:disabled { color: var(--muted); cursor: default; opacity: 0.45; }');
  });

  it('ignores Cmd+T while its workspace is still landing', () => {
    const { capabilities } = makeCapabilities();
    const { chords } = mountShell(PROVISIONING, capabilities);

    chords.run('meta+t', 'shell1');

    expect(capabilities.intent).not.toHaveBeenCalledWith('sibling', null);
    expect(document.querySelector('.shell-history')).toBeNull();
  });

  it('queues bar lines while provisioning and runs them from zsh\'s first prompt once it starts', async () => {
    const queued: string[] = [];
    const made = makeCapabilities();
    const intent = made.capabilities.intent as unknown as {
      getMockImplementation: () => (name: string, payload: unknown) => unknown;
      mockImplementation: (fn: (name: string, payload: unknown) => unknown) => void;
    };
    const answer = intent.getMockImplementation();
    intent.mockImplementation(async (name, payload) => {
      if (name === 'queue') { queued.push(payload as string); return { queued: true }; }
      if (name === 'dequeue-command') {
        const line = queued.shift();
        return line === undefined ? null : { line, receipt: `receipt-${line}` };
      }
      return answer(name, payload);
    });
    const { rerenderShell } = mountShell(PROVISIONING, made.capabilities);

    expect(made.capabilities.attachTerminal).not.toHaveBeenCalled();
    expect(made.capabilities.intent).not.toHaveBeenCalledWith('dequeue-command', null);
    expect(document.querySelector('.command-area .command')).toHaveTextContent('queue');
    fireEvent.change(bar(), { target: { value: '!pwd' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await waitFor(() => { expect(queued).toEqual(['!pwd']); });
    expect(made.written).toEqual([]);

    rerenderShell({ ...PAYLOAD, workspace: true, workspaceDir: PROVISIONING.workspaceDir, cwd: PROVISIONING.cwd });
    expect(made.capabilities.attachTerminal).toHaveBeenCalledWith('pty7', expect.any(Function));
    await act(async () => { commandStateHandlers.findLast(({ id }) => id === 133)?.handle(`D;${NONCE}`); });
    await waitFor(() => {
      expect(made.capabilities.intent).toHaveBeenCalledWith('dequeue-command', null);
    });
    made.releaseDispatch();

    await waitFor(() => { expect(made.written).toEqual(['pwd\n']); });
    expect(queued).toEqual([]);
  });

  it('gives each of its own row buttons a glyph, so the control has a size and can be pressed', () => {
    renderTab();

    // A `{ prefix, iconName }` descriptor carries no path data, so `FontAwesomeIcon` resolves it
    // against a library the plugin cannot add to — and an unregistered name renders nothing at all.
    // The button then collapses to its own padding: present, zero-height, and impossible to click.
    for (const selector of ['.tab-open-files', '.tab-launch-agent']) {
      const button = document.querySelector(`.shell-tab ${selector}`);
      expect(button, `${selector} is missing`).not.toBeNull();
      expect(button?.querySelector('svg'), `${selector} has no glyph`).not.toBeNull();
    }
  });

  it('renders no transcript control while the host has supplied no transcript', () => {
    renderTab();

    expect(document.querySelector('.tab-open-transcript')).toBeNull();
  });

  it('offers the two status-window buttons, without which the windows it renders are unreachable', () => {
    mountShell({ ...PAYLOAD, connections: [{ text: 'zsh', kind: 'terminal' }] }, makeCapabilities().capabilities);

    // The host pushes connection and schedule rows into this payload on every change. Rendering the
    // panels without the controls that open them computes rows nothing can ever show.
    expect(document.querySelector('.tab-meta .tab-connections')).not.toBeNull();
    expect(document.querySelector('.tab-meta .tab-schedule')).not.toBeNull();
    // The connections button has a row to show, so it offers its window; the schedule button has none
    // and says so, which is the same pair of states a harness tab's row is in.
    expect(screen.getByTitle('connections')).toBeInTheDocument();
    expect(screen.getByTitle('no active schedules')).toBeInTheDocument();
  });

  // The row draws the host's own recording flag rather than one of its own, so the only thing this
  // plugin decides is which capability it hands over. Both states are here because the flag being
  // pressable or not is the whole of what this plugin's side contributes.
  it('draws the recording flag pressable once the shell has produced a recording', () => {
    mountShell(
      { ...PAYLOAD },
      makeCapabilities({ recording: '/tmp/.janissary/recordings/shell1-2026.cast' }).capabilities,
    );

    const flag = document.querySelector('.shell-tab-header .tab-recording');
    expect(flag?.tagName).toBe('BUTTON');
    expect(flag).toHaveClass('tab-flag--active');
    expect(flag).toHaveAttribute('title', 'recording');
  });

  it('draws the recording flag inert before the shell has produced one', () => {
    mountShell({ ...PAYLOAD }, makeCapabilities().capabilities);

    const flag = document.querySelector('.shell-tab-header .tab-recording');
    expect(flag?.tagName).toBe('SPAN');
    expect(flag).not.toHaveClass('tab-flag--active');
  });

  it('says the connections window is empty when the tab has no connections yet', () => {
    renderTab();

    expect(screen.getByTitle('no active connections')).toBeInTheDocument();
  });

  it('renders the host\'s own connections window from the pushed rows', () => {
    mountShell({ ...PAYLOAD, connections: [{ text: 'zsh', kind: 'terminal' }] }, makeCapabilities().capabilities);

    // The panel auto-shows for five seconds on activation, which is the host's own behavior rather
    // than anything this plugin does with it.
    expect(screen.getByText('connections')).toBeInTheDocument();
    expect(screen.getByText('zsh')).toBeInTheDocument();
    expect(document.querySelector('.shell-tab-header .tab-meta')).not.toBeNull();
    expect(document.querySelector('.shell-tab-header .status-panels')).not.toBeNull();
    const styles = readFileSync('web/src/plugins/shell/shell.css', 'utf8');
    expect(styles).toContain('.shell-tab-header .status-panels { top: 100%; right: 10px; }');
  });

  it('sends a line the host does not claim to the shell', async () => {
    const { releaseDispatch, written } = renderTab({ dispatched: false });

    fireEvent.change(bar(), { target: { value: 'ls -la' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    releaseDispatch();

    await waitFor(() => { expect(written).toEqual(['ls -la\n']); });
  });

  it('sends a multi-line bar command as one bracketed paste to the shell', async () => {
    const { written } = renderTab();
    const command = '!for f in *; do\n  echo "$f"\ndone';

    fireEvent.change(bar(), { target: { value: command } });
    fireEvent.keyDown(bar(), { key: 'Enter' });

    await waitFor(() => {
      expect(written).toEqual(['\u{1B}[200~for f in *; do\n  echo "$f"\ndone\u{1B}[201~\r']);
    });
  });

  it('sends clear directly to the shell terminal', async () => {
    const { capabilities, written } = renderTab();
    fireEvent.change(bar(), { target: { value: 'clear' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await waitFor(() => { expect(written).toEqual([`clear${String.fromCodePoint(10)}`]); });
    expect(capabilities.intent).not.toHaveBeenCalledWith('dispatch', 'clear');
  });

  it('asks the host about a line as the bare string its own guard accepts', async () => {
    const { capabilities, releaseDispatch } = renderTab({ dispatched: false });

    fireEvent.change(bar(), { target: { value: 'ls -la' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    releaseDispatch();

    await waitFor(() => {
      expect(capabilities.intent).toHaveBeenCalledWith('dispatch', 'ls -la');
    });
  });

  it('strips hash comments before dispatching and recording a shell-bar line', async () => {
    const { capabilities, releaseDispatch } = renderTab({ dispatched: true });

    fireEvent.change(bar(), { target: { value: '## note ## notify stripped-test' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });

    expect(capabilities.intent).toHaveBeenCalledWith('dispatch', 'notify stripped-test');
    expect(capabilities.intent).toHaveBeenCalledWith('remember', 'notify stripped-test');
  });

  it('drops a comment-only line without dispatching or running it', async () => {
    const { capabilities, releaseDispatch, written } = renderTab({ dispatched: false });

    fireEvent.change(bar(), { target: { value: '## only comment ##' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });

    expect(capabilities.intent).not.toHaveBeenCalledWith('dispatch', expect.anything());
    expect(written).toEqual([]);
  });

  it('does not put a line the application claimed into the shell', async () => {
    const { releaseDispatch, written } = renderTab({ dispatched: true });

    fireEvent.change(bar(), { target: { value: 'theme' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    // Flushed through `act` so the whole promise chain has run before the assertion: before the fix
    // this assertion was already true on the first tick, so it passed whether or not the line was
    // written to the terminal.
    await act(async () => { releaseDispatch(); });

    expect(written).toEqual([]);
  });

  it('displays a claimed application command and its reply without sending either to zsh', async () => {
    const { releaseDispatch, terminal, written } = renderTab({ dispatched: true, output: 'first line\nsecond line' });

    fireEvent.change(bar(), { target: { value: 'help' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });

    expect(written).toEqual([]);
    expect(terminal.written).toContain('\r\u{1B}[2K\u{1B}[1m> help\u{1B}[22m\r\nfirst line\r\nsecond line\r\n\u{1B}[1m>\u{1B}[22m ');
  });

  it('displays an agent run\'s status reply beneath its line', async () => {
    const { releaseDispatch, terminal, written } = renderTab({
      dispatched: true, output: 'Status: failed\nAgent: missing task after execute.',
    });

    fireEvent.change(bar(), { target: { value: 'agent execute' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });

    expect(written).toEqual([]);
    expect(terminal.written.at(-1)).toContain('> agent execute');
    expect(terminal.written.at(-1)).toContain('Status: failed');
    expect(terminal.written.at(-1)).toContain('Agent: missing task after execute.');
  });

  it('renders a claimed command\'s markdown reply as styled terminal text rather than raw markup', async () => {
    const escape = String.fromCodePoint(0x1B);
    const { releaseDispatch, terminal } = renderTab({ dispatched: true, output: '## Usage\n\nRun **zsh**' });

    fireEvent.change(bar(), { target: { value: 'help' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });

    const shown = terminal.written.at(-1) ?? '';
    expect(shown).toContain(`${escape}[1mUsage${escape}[22m`);
    expect(shown).toContain(`Run ${escape}[1mzsh${escape}[22m`);
    expect(shown).not.toContain('**');
    expect(shown).not.toContain('##');
  });

  it('echoes an ACP line at once, keeps the bar usable, and repeats the line with its settled reply after other output', async () => {
    let receive: (reply: { id: string; output: string; line?: string }) => void = () => {};
    const onBackgroundReply = vi.fn((callback: typeof receive) => { receive = callback; return () => {}; });
    const { terminal, releaseDispatch, capabilities } = renderTab({ onBackgroundReply, dispatched: true, coreResponse: true });
    fireEvent.change(bar(), { target: { value: 'acp summarize this' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });
    expect(capabilities.intent).toHaveBeenCalledWith('dispatch', 'acp summarize this');
    expect(terminal.written.at(-1)).toBe('\r\u{1B}[2K\u{1B}[1m> acp summarize this\u{1B}[22m\r\n\u{1B}[1m>\u{1B}[22m ');
    expect(screen.queryByRole('region', { name: 'ACP responses' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reset ACP' })).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    fireEvent.change(bar(), { target: { value: 'ls' } });
    expect(bar()).toHaveValue('ls');
    act(() => { shellOutput(capabilities)('ordinary output\r\n'); });

    act(() => receive({ id: 'acp-1', output: '## Answer\n\nDone', line: 'acp summarize this' }));
    act(() => receive({ id: 'acp-1', output: '## Answer\n\nDone', line: 'acp summarize this' }));

    const shown = terminal.written.at(-1) ?? '';
    expect(shown).toContain('> acp summarize this');
    expect(shown).toContain('Answer');
    expect(shown).not.toContain('##');
    expect(terminal.written.filter((text) => text.includes('> acp summarize this'))).toHaveLength(2);
    expect(terminal.written.at(-2)).toBe('ordinary output\r\n');
  });

  it('writes an ACP reply straight beneath its echo when nothing else reached the terminal', async () => {
    let receive: (reply: { id: string; output: string; line?: string }) => void = () => {};
    const onBackgroundReply = vi.fn((callback: typeof receive) => { receive = callback; return () => {}; });
    const { terminal, releaseDispatch } = renderTab({ onBackgroundReply, dispatched: true, coreResponse: true });
    fireEvent.change(bar(), { target: { value: 'acp summarize this' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });

    act(() => receive({ id: 'acp-1', output: 'Done', line: 'acp summarize this' }));

    expect(terminal.written.at(-1)).toBe('\r\u{1B}[2KDone\r\n\u{1B}[1m>\u{1B}[22m ');
    expect(terminal.written.filter((text) => text.includes('> acp summarize this'))).toHaveLength(1);
  });

  it('writes a command-line question answer once beneath its echoed line', async () => {
    const replies = backgroundReplies();
    const line = 'question pick "Which sections?" Intro Body Conclusion';
    const answer = '["Body","Conclusion"]';
    const { terminal, releaseDispatch } = renderTab({
      onBackgroundReply: replies.subscribe,
      dispatched: true,
      output: '',
      result: { replyId: 'question-1', kind: 'question' },
    });

    fireEvent.change(bar(), { target: { value: line } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });

    expect(terminal.written.filter((text) => text.includes(line))).toHaveLength(1);

    act(() => replies.send({ id: 'question-1', line, output: answer }));
    act(() => replies.send({ id: 'question-1', line, output: answer }));

    expect(terminal.written.at(-1)).toContain(answer);
    expect(terminal.written.filter((text) => text.includes(answer))).toHaveLength(1);
    expect(terminal.written.filter((text) => text.includes(line))).toHaveLength(1);
  });

  it('writes no late echo for an ACP reply that arrived before its dispatch answer', async () => {
    let receive: (reply: { id: string; output: string; line?: string }) => void = () => {};
    const onBackgroundReply = vi.fn((callback: typeof receive) => { receive = callback; return () => {}; });
    const { terminal, releaseDispatch } = renderTab({ onBackgroundReply, dispatched: true, coreResponse: true });
    fireEvent.change(bar(), { target: { value: 'acp reset' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });

    act(() => receive({ id: 'reset-1', output: 'No active ACP session to reset.', line: 'acp reset' }));
    await act(async () => { releaseDispatch(); });

    expect(terminal.written.at(-1)).toContain('No active ACP session to reset.');
    expect(terminal.written.filter((text) => text.includes('> acp reset'))).toHaveLength(1);
  });

  it('echoes and settles an accepted ask without an inline marker', async () => {
    const replies = backgroundReplies();
    const { terminal, releaseDispatch } = renderTab({
      onBackgroundReply: replies.subscribe, dispatched: true, coreResponse: true, result: shellReceipt('ask-1'),
    });
    fireEvent.change(bar(), { target: { value: 'ask summarize this' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });

    expect(terminal.written.at(-1)).toContain('> ask summarize this');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();

    act(() => replies.send({
      id: 'ask-1', line: 'ask summarize this', output: '## Answer',
      record: { id: 'record-ask-1', name: 'acp:ask:shell1' },
    }));
    expect(terminal.written.at(-1)).toContain('Answer');
    expect(terminal.written.filter((text) => text.includes('> ask summarize this'))).toHaveLength(1);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('renders a delivered ACP echo and its reply without dispatching or adding a marker', () => {
    const replies = backgroundReplies();
    const pending = pendingNames();
    const echo = 'tell ← subagent:research completed';
    const callerName = 'acp:tell:shell1';
    const { capabilities, terminal } = renderTab({
      onBackgroundReply: replies.subscribe, onPendingAcpReplyName: pending.subscribe,
    });

    act(() => { pending.send({ id: 'delivered-1', name: callerName, role: 'tell', echo }); });

    expect(terminal.written.some((text) => text.includes(echo))).toBe(true);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(vi.mocked(capabilities.intent).mock.calls.filter(
      ([name]) => name === 'dispatch' || name === 'dispatch-command',
    )).toEqual([]);

    act(() => replies.send({
      id: 'delivered-1', line: echo, output: '## Answer',
      record: { id: 'record-tell-caller', name: callerName },
    }));
    expect(terminal.written.at(-1)).toContain('Answer');
    expect(terminal.written.filter((text) => text.includes(echo))).toHaveLength(1);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('marks a subagent dispatch by its durable record, ignores a fresh-id start, then links on completion', async () => {
    const replies = backgroundReplies();
    const { openConnection, releaseDispatch, terminal } = renderTab({
      onBackgroundReply: replies.subscribe, dispatched: true, coreResponse: true,
      result: recordReceipt('sub-1', 'record-sub', 'subagent:research'),
    });
    fireEvent.change(bar(), { target: { value: 'subagent --role research --task task.md' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });

    const marker = screen.getByRole('link', { name: 'Open subagent:research' });
    expect(marker).toHaveTextContent('Thinking');
    fireEvent.click(marker);
    expect(openConnection).toHaveBeenLastCalledWith({
      text: 'subagent:research', kind: 'acp', recordId: 'record-sub',
    });
    expect(openConnection.mock.calls.at(-1)?.[0]).not.toHaveProperty('acpRef');

    act(() => replies.send({
      id: 'start-1', line: 'subagent --role research --task task.md', output: 'Started',
    }));
    expect(marker).toHaveTextContent('Thinking');

    act(() => replies.send({
      id: 'sub-1', line: 'subagent --role research --task task.md', output: '## Answer',
      record: { id: 'record-sub', name: 'subagent:research' },
    }));
    expect(marker).toHaveTextContent('see thought process');
    expect(marker).toHaveAttribute('aria-label', 'Open subagent:research');
    expect(marker).toHaveAttribute('title', 'Open subagent:research');
    const links = screen.getAllByRole('link', { name: 'Open subagent:research' });
    for (const link of links) {
      fireEvent.click(link);
      expect(openConnection).toHaveBeenLastCalledWith({
        text: 'subagent:research', kind: 'acp', recordId: 'record-sub',
      });
    }
    expect(terminal.written.filter((text) => text.includes('> subagent --role research --task task.md'))).toHaveLength(2);
  });

  it('shows an ask refusal and the running prompt’s eventual answer without markers', async () => {
    const replies = backgroundReplies();
    let dispatch = 0;
    const { releaseDispatch, terminal } = renderTab({
      onBackgroundReply: replies.subscribe, dispatched: true, coreResponse: true,
      resultFactory: () => shellReceipt(dispatch++ === 0 ? 'running-ask' : 'refused-ask'),
    });
    fireEvent.change(bar(), { target: { value: 'ask repeat this' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });
    fireEvent.change(bar(), { target: { value: 'ask repeat this' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => {});

    act(() => replies.send({ id: 'refused-ask', line: 'ask repeat this', output: 'ACP: a prompt is already running.' }));
    expect(terminal.written.at(-1)).toContain('ACP: a prompt is already running.');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();

    act(() => replies.send({
      id: 'running-ask', line: 'ask repeat this', output: 'Answer',
      record: { id: 'record-running', name: 'acp:ask:shell1' },
    }));
    expect(terminal.written.at(-1)).toContain('> ask repeat this');
    expect(terminal.written.at(-1)).toContain('Answer');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('displays concurrent ask and tell replies independently without markers', async () => {
    const replies = backgroundReplies();
    let dispatch = 0;
    const { releaseDispatch, terminal } = renderTab({
      onBackgroundReply: replies.subscribe, dispatched: true, coreResponse: true,
      resultFactory: () => {
        const role = dispatch++ === 0 ? 'ask' : 'tell';
        return shellReceipt(`${role}-1`, role);
      },
    });
    fireEvent.change(bar(), { target: { value: 'ask first prompt' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });
    fireEvent.change(bar(), { target: { value: 'tell second prompt' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => {});

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    act(() => replies.send({
      id: 'tell-1', line: 'tell second prompt', output: 'Tell answer',
      record: { id: 'record-tell', name: 'acp:tell:shell1' },
    }));
    expect(terminal.written.at(-1)).toContain('Tell answer');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();

    act(() => replies.send({
      id: 'ask-1', line: 'ask first prompt', output: 'Ask answer',
      record: { id: 'record-ask', name: 'acp:ask:shell1' },
    }));
    expect(terminal.written.at(-1)).toContain('> ask first prompt');
    expect(terminal.written.at(-1)).toContain('Ask answer');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('repeats a tell echo without markers when its reply follows other terminal output', async () => {
    const replies = backgroundReplies();
    const { capabilities, releaseDispatch, terminal } = renderTab({
      onBackgroundReply: replies.subscribe, dispatched: true, coreResponse: true, result: shellReceipt('tell-1', 'tell'),
    });
    fireEvent.change(bar(), { target: { value: 'tell list the files' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });
    act(() => { shellOutput(capabilities)('ordinary output\r\n'); });
    act(() => replies.send({
      id: 'tell-1', line: 'tell list the files', output: 'There is one file.',
      record: { id: 'record-tell', name: 'acp:tell:shell1' },
    }));

    expect(terminal.written.at(-2)).toBe('ordinary output\r\n');
    expect(terminal.written.at(-1)).toContain('> tell list the files');
    expect(terminal.written.at(-1)).toContain('There is one file.');
    expect(terminal.written.filter((text) => text.includes('> tell list the files'))).toHaveLength(2);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('leaves ask and tell reset echoes unmarked and places each reply beneath its line', async () => {
    const replies = backgroundReplies();
    const { releaseDispatch, terminal } = renderTab({ onBackgroundReply: replies.subscribe, dispatched: true, coreResponse: true });
    fireEvent.change(bar(), { target: { value: 'ask reset' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });
    act(() => replies.send({ id: 'ask-reset', line: 'ask reset', output: 'Ask reset complete.' }));
    fireEvent.change(bar(), { target: { value: 'tell reset' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => {});
    act(() => replies.send({ id: 'tell-reset', line: 'tell reset', output: 'Tell reset complete.' }));

    expect(screen.queryAllByRole('link')).toHaveLength(0);
    const askEcho = terminal.written.findIndex((text) => text.includes('> ask reset'));
    const askReply = terminal.written.findIndex((text) => text.includes('Ask reset complete.'));
    const tellEcho = terminal.written.findIndex((text) => text.includes('> tell reset'));
    const tellReply = terminal.written.findIndex((text) => text.includes('Tell reset complete.'));
    expect(askReply).toBeGreaterThan(askEcho);
    expect(tellReply).toBeGreaterThan(tellEcho);
  });

  it('does not create a marker when the reply reaches the shell before its receipt', async () => {
    const replies = backgroundReplies();
    const { releaseDispatch, terminal } = renderTab({
      onBackgroundReply: replies.subscribe, dispatched: true, coreResponse: true, result: shellReceipt('early-1'),
    });
    fireEvent.change(bar(), { target: { value: 'ask early reply' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    act(() => replies.send({
      id: 'early-1', line: 'ask early reply', output: 'Answer',
      record: { id: 'record-early', name: 'acp:ask:shell1' },
    }));
    await act(async () => { releaseDispatch(); });

    expect(screen.queryAllByRole('link')).toHaveLength(0);
    expect(terminal.written.filter((text) => text.includes('> ask early reply'))).toHaveLength(1);
  });

  it.each([
    { label: 'missing', result: undefined },
    { label: 'malformed', result: { replyId: 'bad', role: '', name: 'acp:ask:shell1' } },
    { label: 'malformed record', result: { replyId: 'bad', kind: 'record', name: 'subagent:research' } },
  ])('does not mark a core response with a $label receipt', async ({ result }) => {
    const { releaseDispatch } = renderTab({ dispatched: true, coreResponse: true, result });
    fireEvent.change(bar(), { target: { value: 'ask no marker' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });

    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  it('echoes a queued ACP line drained through dispatch-command without a marker', async () => {
    const { capabilities, releaseDispatch, rerenderShell, terminal } = renderTab({
      dispatched: true, coreResponse: true, result: shellReceipt('queued-ask'),
    });
    const intent = capabilities.intent as unknown as {
      getMockImplementation: () => (name: string, payload: unknown) => unknown;
      mockImplementation: (fn: (name: string, payload: unknown) => unknown) => void;
    };
    const answer = intent.getMockImplementation();
    let available = true;
    intent.mockImplementation(async (name, payload) => {
      if (name === 'dequeue-command') {
        if (!available) return null;
        available = false;
        return { line: 'ask queued prompt', receipt: 'queued-command' };
      }
      return answer(name, payload);
    });

    rerenderShell(PAYLOAD, capabilities, { queuedLines: { shell1: ['ask queued prompt'] } });
    await waitFor(() => {
      expect(capabilities.intent).toHaveBeenCalledWith('dispatch-command', { receipt: 'queued-command' });
    });
    await act(async () => { releaseDispatch(); });

    expect(terminal.written.at(-1)).toContain('> ask queued prompt');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it.each([
    'layout window 0 900',
    'layout split 100',
    'layout reporting 101',
    'layout sidebar center 300',
  ])('shows the complete layout usage reply after submitting %s', async (command) => {
    const output = String.raw`Usage: layout window \<width\> \<height\> | sidebar left|right \<width\> | split \<percent\> | reporting \<percent\> | show.`;
    const visibleUsage = 'Usage: layout window <width> <height> | sidebar left|right <width> | split <percent> | reporting <percent> | show.';
    const { releaseDispatch, terminal } = renderTab({ dispatched: true, output });

    fireEvent.change(bar(), { target: { value: command } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });

    expect(terminal.written.at(-1)).toContain(visibleUsage);
  });

  it('records an intercepted application command in shell history', async () => {
    const { releaseDispatch, written } = renderTab({ dispatched: true });

    fireEvent.change(bar(), { target: { value: 'theme' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });
    expect(written).toEqual([]);

    // Up recalls handled application commands even though none of them reached the terminal.
    fireEvent.keyDown(bar(), { key: 'ArrowUp' });
    expect(bar().value).toBe('theme');
  });

  it('records a dispatched application command in shell history', async () => {
    const { releaseDispatch, written } = renderTab({ dispatched: true });

    fireEvent.change(bar(), { target: { value: 'help' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });

    expect(written).toEqual([]);
    fireEvent.keyDown(bar(), { key: 'ArrowUp' });
    expect(bar().value).toBe('help');
  });

  it('records a line the shell was sent as recallable history', async () => {
    const { releaseDispatch, written } = renderTab({ dispatched: false });

    fireEvent.change(bar(), { target: { value: 'ls -la' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });
    expect(written).toEqual(['ls -la\n']);

    fireEvent.keyDown(bar(), { key: 'ArrowUp' });
    expect(bar().value).toBe('ls -la');
  });

  it('records a command typed into the terminal as recallable history', () => {
    renderTab();

    act(() => { commandStateHandlers.findLast(({ id }) => id === 133)?.handle(`C;${NONCE};${btoa('git status')}`); });

    fireEvent.keyDown(bar(), { key: 'ArrowUp' });
    expect(bar().value).toBe('git status');
  });

  it('keeps a whitespace-only terminal command out of history and trims a padded one', () => {
    renderTab();

    act(() => { commandStateHandlers.findLast(({ id }) => id === 133)?.handle(`C;${NONCE};${btoa('  pwd  ')}`); });
    act(() => { commandStateHandlers.findLast(({ id }) => id === 133)?.handle(`C;${NONCE};${btoa(' \t ')}`); });

    fireEvent.keyDown(bar(), { key: 'ArrowUp' });
    expect(bar().value).toBe('pwd');
    fireEvent.keyDown(bar(), { key: 'ArrowUp' });
    expect(bar().value).toBe('pwd');
  });

  it('records a line the bar sent once, even after zsh reports running it', async () => {
    const { releaseDispatch, written } = renderTab({ dispatched: false });
    fireEvent.change(bar(), { target: { value: 'ls -la' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });
    expect(written).toEqual(['ls -la\n']);

    act(() => { commandStateHandlers.findLast(({ id }) => id === 133)?.handle(`C;${NONCE};${btoa('ls -la')}`); });
    await act(async () => { commandStateHandlers.findLast(({ id }) => id === 133)?.handle(`D;${NONCE}`); });
    fireEvent.change(bar(), { target: { value: 'hist' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });

    await waitFor(() => { expect(document.querySelector('.picker.shell-history')).not.toBeNull(); });
    const rows = [...document.querySelectorAll('.shell-history .picker-row')].map((row) => row.textContent);
    expect(rows).toEqual(['ls -la']);
  });

  it('sends a marker-prefixed line to the shell whatever the application would claim', async () => {
    const { capabilities, written } = renderTab({ dispatched: true });

    fireEvent.change(bar(), { target: { value: '!theme' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });

    await waitFor(() => { expect(written).toEqual(['theme\n']); });
    expect(capabilities.intent).not.toHaveBeenCalledWith('dispatch', expect.anything());
  });

  it('clears the bar after submitting', async () => {
    const { releaseDispatch } = renderTab();

    fireEvent.change(bar(), { target: { value: 'ls' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });

    expect(bar().value).toBe('');
  });

  it('sends Ctrl+C to the shell when the bar holds no selection', async () => {
    const { written } = renderTab();

    fireEvent.keyDown(bar(), { key: 'c', ctrlKey: true });

    await waitFor(() => { expect(written).toEqual([String.fromCodePoint(3)]); });
  });

  it('copies the bar\'s own selection instead of interrupting when there is one', async () => {
    const { capabilities, written } = renderTab();
    const input = bar();
    fireEvent.change(input, { target: { value: 'hello' } });
    input.setSelectionRange(0, 5);

    fireEvent.keyDown(input, { key: 'c', ctrlKey: true });

    expect(written).toEqual([]);
    expect(capabilities.copyText).toHaveBeenCalledWith('hello');
  });

  it('sends Ctrl+D and Ctrl+Z to the shell whatever the bar holds', async () => {
    const { written } = renderTab();

    fireEvent.keyDown(bar(), { key: 'd', ctrlKey: true });
    fireEvent.keyDown(bar(), { key: 'z', ctrlKey: true });

    await waitFor(() => {
      expect(written).toEqual([String.fromCodePoint(4), String.fromCodePoint(26)]);
    });
  });

  it('leaves the application\'s own chords alone', () => {
    const { written } = renderTab();

    fireEvent.keyDown(bar(), { key: 'a', ctrlKey: true });
    fireEvent.keyDown(bar(), { key: 'g', ctrlKey: true });

    // Neither reaches the shell and neither is swallowed here: `Ctrl+A` and `Ctrl+G` belong to the
    // application in every tab, and this bar has no business taking them.
    expect(written).toEqual([]);
  });

  it('completes from the application and shows a picker when there is a choice', async () => {
    renderTab({ completions: { matches: ['ls', 'lsof'], newInput: 'ls', newCursor: 2 } });

    fireEvent.change(bar(), { target: { value: 'l' } });
    fireEvent.keyDown(bar(), { key: 'Tab' });

    await waitFor(() => { expect(completionRows()).toEqual(['ls', 'lsof']); });
    expect(completionPicker()?.querySelector('.picker-title')?.textContent).toBe('completions');
    expect(selectedCompletion()).toBe('ls');
    expect(bar().value).toBe('ls');
    expect(document.activeElement).toBe(bar());
  });

  it('fills in the common prefix of several matches and still shows the picker', async () => {
    renderTab({ completions: { matches: ['docs/', 'dotfiles/'], newInput: 'ls do', newCursor: 5 } });

    fireEvent.change(bar(), { target: { value: 'ls d' } });
    fireEvent.keyDown(bar(), { key: 'Tab' });

    await waitFor(() => { expect(bar().value).toBe('ls do'); });
    expect(completionRows()).toEqual(['docs/', 'dotfiles/']);
  });

  it('keeps the typed line when several matches diverge right away', async () => {
    renderTab({ completions: { matches: ['alpha', 'beta'], newInput: 'ls ', newCursor: 3 } });

    fireEvent.change(bar(), { target: { value: 'ls ' } });
    fireEvent.keyDown(bar(), { key: 'Tab' });

    await waitFor(() => { expect(completionPicker()).not.toBeNull(); });
    expect(bar().value).toBe('ls ');
  });

  it('dismisses completion choices on Escape without changing the command line', async () => {
    renderTab({ completions: { matches: ['ls', 'lsof'], newInput: 'ls', newCursor: 2 } });

    fireEvent.change(bar(), { target: { value: 'l' } });
    fireEvent.keyDown(bar(), { key: 'Tab' });
    await waitFor(() => { expect(completionPicker()).not.toBeNull(); });
    expect(bar().value).toBe('ls');

    fireEvent.keyDown(bar(), { key: 'Escape' });

    expect(completionPicker()).toBeNull();
    expect(bar().value).toBe('ls');
  });

  it('accepts a single completion without showing a picker', async () => {
    renderTab({ completions: { matches: ['ls'], newInput: 'ls', newCursor: 2 } });

    fireEvent.change(bar(), { target: { value: 'l' } });
    fireEvent.keyDown(bar(), { key: 'Tab' });

    await waitFor(() => { expect(bar().value).toBe('ls'); });
    expect(completionPicker()).toBeNull();
  });

  it('moves through the completion picker with the arrows and accepts on Return without running', async () => {
    const { capabilities } = renderTab({ completions: { matches: ['docs/', 'dotfiles/', 'downloads/'], newInput: 'ls do', newCursor: 5 } });

    fireEvent.change(bar(), { target: { value: 'ls d' } });
    fireEvent.keyDown(bar(), { key: 'Tab' });
    await waitFor(() => { expect(completionPicker()).not.toBeNull(); });

    fireEvent.keyDown(bar(), { key: 'ArrowUp' });
    expect(selectedCompletion()).toBe('docs/');
    fireEvent.keyDown(bar(), { key: 'ArrowDown' });
    fireEvent.keyDown(bar(), { key: 'ArrowDown' });
    fireEvent.keyDown(bar(), { key: 'ArrowDown' });
    expect(selectedCompletion()).toBe('downloads/');
    expect(bar().value).toBe('ls do');
    fireEvent.keyDown(bar(), { key: 'ArrowUp' });
    fireEvent.keyDown(bar(), { key: 'Enter' });

    expect(bar().value).toBe('ls dotfiles/');
    expect(completionPicker()).toBeNull();
    const intents = vi.mocked(capabilities.intent).mock.calls.map(([name]) => name);
    expect(intents).not.toContain('dispatch');
    expect(intents).not.toContain('dispatch-command');
  });

  it('accepts a clicked completion and keeps the keyboard on the command bar', async () => {
    renderTab({ completions: { matches: ['docs/', 'dotfiles/'], newInput: 'ls do', newCursor: 5 } });

    fireEvent.change(bar(), { target: { value: 'ls d' } });
    fireEvent.keyDown(bar(), { key: 'Tab' });
    await waitFor(() => { expect(completionPicker()).not.toBeNull(); });

    const row = screen.getByText('dotfiles/');
    expect(fireEvent.mouseDown(row)).toBe(false);
    fireEvent.click(row);

    expect(bar().value).toBe('ls dotfiles/');
    expect(completionPicker()).toBeNull();
    expect(document.activeElement).toBe(bar());
  });

  it('completes an accepted candidate the way a sole match completes', async () => {
    const { capabilities } = renderTab({
      complete: ({ line }) => (line === 'cat src/foo.test.ts'
        ? { matches: ['foo.test.ts'], newInput: 'cat src/foo.test.ts ', newCursor: 20 }
        : { matches: ['foo.test.ts', 'foo.ts'], newInput: 'cat src/foo.', newCursor: 12 }),
    });

    fireEvent.change(bar(), { target: { value: 'cat src/f' } });
    fireEvent.keyDown(bar(), { key: 'Tab' });
    await waitFor(() => { expect(completionPicker()).not.toBeNull(); });
    fireEvent.keyDown(bar(), { key: 'Enter' });

    await waitFor(() => { expect(bar().value).toBe('cat src/foo.test.ts '); });
    expect(capabilities.intent).toHaveBeenCalledWith('complete', { line: 'cat src/foo.test.ts', cursor: 19 });
  });

  it('keeps an accepted candidate as it is when completing it again still offers a choice', async () => {
    const { capabilities } = renderTab({ completions: { matches: ['foo', 'foo.ts'], newInput: 'cat foo', newCursor: 7 } });

    fireEvent.change(bar(), { target: { value: 'cat f' } });
    fireEvent.keyDown(bar(), { key: 'Tab' });
    await waitFor(() => { expect(completionPicker()).not.toBeNull(); });
    await act(async () => { fireEvent.keyDown(bar(), { key: 'Enter' }); });

    expect(capabilities.intent).toHaveBeenLastCalledWith('complete', { line: 'cat foo', cursor: 7 });
    expect(bar().value).toBe('cat foo');
    expect(completionPicker()).toBeNull();
  });

  it('does not complete an accepted directory candidate again', async () => {
    const { capabilities } = renderTab({ completions: { matches: ['docs/', 'dotfiles/'], newInput: 'ls do', newCursor: 5 } });

    fireEvent.change(bar(), { target: { value: 'ls d' } });
    fireEvent.keyDown(bar(), { key: 'Tab' });
    await waitFor(() => { expect(completionPicker()).not.toBeNull(); });
    fireEvent.keyDown(bar(), { key: 'Enter' });

    expect(bar().value).toBe('ls docs/');
    const completeCalls = vi.mocked(capabilities.intent).mock.calls.filter(([name]) => name === 'complete');
    expect(completeCalls).toHaveLength(1);
  });

  it('closes the completion picker when the line is edited', async () => {
    renderTab({ completions: { matches: ['ls', 'lsof'], newInput: 'ls', newCursor: 2 } });

    fireEvent.change(bar(), { target: { value: 'l' } });
    fireEvent.keyDown(bar(), { key: 'Tab' });
    await waitFor(() => { expect(completionPicker()).not.toBeNull(); });

    fireEvent.change(bar(), { target: { value: 'lso' } });

    expect(completionPicker()).toBeNull();
    expect(bar().value).toBe('lso');
  });

  it('recalls the lines it has sent on Up, newest first', async () => {
    const { releaseDispatch, written } = renderTab();

    fireEvent.change(bar(), { target: { value: 'first' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });
    expect(written).toEqual(['first\n']);
    act(() => { commandStateHandlers.findLast(({ id }) => id === 133)?.handle(`C;${NONCE}`); });
    await act(async () => { commandStateHandlers.findLast(({ id }) => id === 133)?.handle(`D;${NONCE}`); });
    fireEvent.change(bar(), { target: { value: 'second' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });
    expect(written).toHaveLength(2);

    fireEvent.keyDown(bar(), { key: 'ArrowUp' });
    expect(bar().value).toBe('second');
    fireEvent.keyDown(bar(), { key: 'ArrowUp' });
    expect(bar().value).toBe('first');
    fireEvent.keyDown(bar(), { key: 'ArrowDown' });
    expect(bar().value).toBe('second');
  });

  it('shows and accepts a ghost suggestion from the application global history', () => {
    const { written } = renderTab({ ghostHistory: ['git status'] });
    const input = bar();

    fireEvent.change(input, { target: { value: 'git' } });

    expect(document.querySelector('.ghost')?.textContent).toBe('git status');
    input.setSelectionRange(3, 3);
    fireEvent.keyDown(input, { key: 'ArrowRight' });

    expect(input.value).toBe('git status');
    expect(written).toEqual([]);
  });

  it('leaves a paste in the bar rather than running it', () => {
    const { written } = renderTab();

    fireEvent.change(bar(), { target: { value: 'rm -rf build\nrm -rf dist' } });

    expect(bar().value).toBe('rm -rf build\nrm -rf dist');
    expect(written).toEqual([]);
  });

  it('asks once on mount whether the shell behind it is still running', async () => {
    const { capabilities } = renderTab();

    await waitFor(() => {
      expect(capabilities.intent).toHaveBeenCalledWith('terminal-status', { ptyId: PAYLOAD.ptyId });
    });
  });

  it('asks with a payload that survives the wire', async () => {
    const { capabilities } = renderTab();

    await waitFor(() => { expect(capabilities.intent).toHaveBeenCalledWith('terminal-status', { ptyId: PAYLOAD.ptyId }); });
    const call = (capabilities.intent as unknown as { mock: { calls: unknown[][] } }).mock.calls
      .find((entry) => entry[0] === 'terminal-status');
    expect(call).toBeDefined();
    // The shape the client actually puts on the wire, not the shape it holds in memory: the request
    // params are serialized, and a key whose value is `undefined` does not survive that step.
    const params = { tab: 'shell1', intent: 'terminal-status', payload: call![1] };
    const wire = JSON.stringify(params);
    expect(JSON.parse(wire)).toHaveProperty('payload');
  });

  it('reports a refused status question rather than leaving it unhandled', async () => {
    const { capabilities } = renderTab();
    const intent = capabilities.intent as unknown as { mockImplementation: (fn: () => unknown) => void };
    intent.mockImplementation(() => Promise.reject(new Error('Plugin intent "terminal-status" failed')));

    mountShell(PAYLOAD, capabilities);

    await waitFor(() => { expect(capabilities.reportFailure).toHaveBeenCalledWith('shell terminal-status intent failed'); });
  });

  it('closes a tab whose shell exited while no browser was attached', async () => {
    const { capabilities, closed } = renderTab({ status: { ptyId: PAYLOAD.ptyId, running: false } });

    await waitFor(() => { expect(closed).toHaveLength(1); });
    expect(capabilities.close).toHaveBeenCalledWith({ terminalExited: PAYLOAD.ptyId });
  });

  it('ignores a status response for a replaced terminal generation', async () => {
    const { capabilities, closed } = renderTab({ status: { ptyId: 'replacement-pty', running: false } });

    await waitFor(() => { expect(capabilities.intent).toHaveBeenCalledWith('terminal-status', { ptyId: PAYLOAD.ptyId }); });
    expect(closed).toEqual([]);
  });

  it('leaves a tab whose shell is still running alone', async () => {
    const { closed } = renderTab({ status: { ptyId: PAYLOAD.ptyId, running: true } });

    await waitFor(() => { expect(screen.getByLabelText('Shell command')).toBeInTheDocument(); });
    expect(closed).toEqual([]);
  });

  it('types nothing into a new shell and asks for no hook install, since zsh\'s startup installed them', async () => {
    const made = makeCapabilities();
    const writes = vi.spyOn(made.handle, 'write');

    mountShell(PAYLOAD, made.capabilities);

    await waitFor(() => {
      expect(made.capabilities.intent).toHaveBeenCalledWith('terminal-status', { ptyId: PAYLOAD.ptyId });
    });
    expect(made.capabilities.intent).not.toHaveBeenCalledWith('install-hooks', expect.anything());
    expect(writes).not.toHaveBeenCalled();
  });

  it('holds focus in the command bar rather than the terminal', async () => {
    renderTab();

    // A tab that has just become visible starts with the command bar focused.
    await waitFor(() => { expect(document.activeElement).toBe(bar()); });
  });

  it('does not autofocus the command bar while the shell tab is inactive', () => {
    renderTab({ active: false });

    expect(document.activeElement).not.toBe(bar());
  });

  it('returns focus to the command bar when the terminal is clicked once', () => {
    renderTab();
    const body = document.querySelector('.shell-body')!;

    fireEvent.click(body);

    expect(document.activeElement).toBe(bar());
    expect(terminals.at(-1)?.focusCalls).toBe(0);
  });

  it('clears terminal selection and focuses the terminal when it is double-clicked', () => {
    renderTab();
    const body = document.querySelector('.shell-body')!;

    fireEvent.doubleClick(body);

    expect(terminals.at(-1)?.focusCalls).toBe(1);
    expect(terminals.at(-1)?.selectionClearCalls).toBe(1);
  });

  it('holds a dragged reply selection, returns the keyboard to the bar, and copies it from there', () => {
    const { capabilities, terminal } = renderTab();
    const reply = dragOverReply('selected reply');

    expect(document.activeElement).toBe(bar());
    expect(terminal.selectionClearCalls).toBe(1);
    expect(terminalSelectionText(reply)).toBe('selected reply');
    fireEvent.keyDown(bar(), { key: 'C', ctrlKey: true, shiftKey: true });

    expect(capabilities.copyText).toHaveBeenCalledWith('selected reply');
  });

  it('prefers a held reply selection to the terminal\'s and drops it on the next press in the terminal', () => {
    const { capabilities, terminal } = renderTab();
    dragOverReply('selected reply');
    terminal.selection = 'SELECTME-12345';

    fireEvent.keyDown(bar(), { key: 'C', ctrlKey: true, shiftKey: true });
    fireEvent.mouseDown(document.querySelector('.shell-body')!, { button: 0 });
    fireEvent.keyDown(bar(), { key: 'C', ctrlKey: true, shiftKey: true });

    expect(vi.mocked(capabilities.copyText).mock.calls).toEqual([['selected reply'], ['SELECTME-12345']]);
  });

  it('copies a dragged terminal selection on Ctrl+Shift+C after the click returns the keyboard to the bar', () => {
    const { capabilities, terminal, written } = renderTab();
    terminal.selection = 'SELECTME-12345';
    fireEvent.click(document.querySelector('.shell-body')!);
    expect(document.activeElement).toBe(bar());

    expect(fireEvent.keyDown(bar(), { key: 'C', ctrlKey: true, shiftKey: true })).toBe(false);

    expect(capabilities.copyText).toHaveBeenCalledWith('SELECTME-12345');
    expect(written).toEqual([]);
  });

  it('copies a dragged terminal selection on Cmd+C from the bar on macOS', () => {
    const platform = vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
    const { capabilities, terminal } = renderTab();
    terminal.selection = 'SELECTME-12345';
    fireEvent.click(document.querySelector('.shell-body')!);

    fireEvent.keyDown(bar(), { key: 'c', metaKey: true });

    expect(capabilities.copyText).toHaveBeenCalledWith('SELECTME-12345');
    platform.mockRestore();
  });

  it('leaves the copy chord to the bar when the bar holds a selection of its own', () => {
    const platform = vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
    const { capabilities, terminal } = renderTab();
    terminal.selection = 'SELECTME-12345';
    const input = bar();
    fireEvent.change(input, { target: { value: 'hello' } });
    input.setSelectionRange(0, 5);

    expect(fireEvent.keyDown(input, { key: 'c', metaKey: true })).toBe(true);

    expect(capabilities.copyText).not.toHaveBeenCalled();
    platform.mockRestore();
  });

  it('leaves the copy chord alone when the terminal holds no selection', () => {
    const { capabilities, written } = renderTab();

    expect(fireEvent.keyDown(bar(), { key: 'C', ctrlKey: true, shiftKey: true })).toBe(true);

    expect(capabilities.copyText).not.toHaveBeenCalled();
    expect(written).toEqual([]);
  });

  it('claims Ctrl+R while its tab is visible, and the host spends the claim on it', async () => {
    const { chords } = renderTab();

    expect(document.querySelector('.shell-history')).toBeNull();
    // What the window key handler does on the application's behalf: consult the registry first.
    chords.run('ctrl+r', 'shell1');

    await waitFor(() => { expect(document.querySelector('.picker.shell-history')).not.toBeNull(); });
    expect(document.querySelector('.shell-history .picker-title')?.textContent).toBe('history');
    expect(screen.getByText('No commands sent yet')).toBeInTheDocument();
  });

  it('opens the fuzzy tab navigator for nav, on the query typed after it, without reaching zsh', async () => {
    const { capabilities, openers, written } = renderTab();

    fireEvent.change(bar(), { target: { value: 'nav docs' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });

    await waitFor(() => { expect(openers.openTabNavWithQuery).toHaveBeenCalledWith('docs'); });
    expect(capabilities.intent).not.toHaveBeenCalledWith('dispatch', 'nav docs');
    expect(written).toEqual([]);
  });

  it('opens the same history for hist as for Ctrl+R, listing the lines the bar sent', async () => {
    const { capabilities, openers, written } = renderTab();
    fireEvent.change(bar(), { target: { value: '!ls -la' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await waitFor(() => { expect(written).toEqual(['ls -la\n']); });
    act(() => { commandStateHandlers.findLast(({ id }) => id === 133)?.handle(`C;${NONCE}`); });
    await act(async () => { commandStateHandlers.findLast(({ id }) => id === 133)?.handle(`D;${NONCE}`); });

    fireEvent.change(bar(), { target: { value: 'hist' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });

    await waitFor(() => { expect(document.querySelector('.picker.shell-history')).not.toBeNull(); });
    const rows = [...document.querySelectorAll('.shell-history .picker-row')].map((row) => row.textContent);
    expect(rows).toEqual(['!ls -la']);
    expect(openers.openPicker).not.toHaveBeenCalled();
    expect(capabilities.intent).not.toHaveBeenCalledWith('dispatch', 'hist');
    expect(written).toEqual(['ls -la\n']);
  });

  it('claims nothing at all while its tab is hidden, so the application keeps the chord', () => {
    const { chords } = renderTab({ active: false });

    expect(chords.run('ctrl+r', 'shell1')).toBe(false);
    expect(document.querySelector('.shell-history')).toBeNull();
  });

  it('claims no chord the declaration does not name', () => {
    const { chords } = renderTab();

    expect(chords.run('ctrl+g', 'shell1')).toBe(false);
  });

  it('claims whatever chord the host sent, rather than one written out beside it', async () => {
    // `ctrl+t` is not in the shell manifest; if the body honoured its own copy of the claim this
    // would still be `ctrl+r` and the case below would pass for the wrong reason.
    const { chords } = renderTab({ claimedChords: ['ctrl+t'] });

    expect(chords.run('ctrl+r', 'shell1')).toBe(false);
    chords.run('ctrl+t', 'shell1');

    await waitFor(() => { expect(document.querySelector('.shell-history')).not.toBeNull(); });
  });

  it('opens an empty transcript find on the claimed Cmd+F', async () => {
    const { chords } = renderTab();

    expect(chords.run('meta+f', 'shell1')).toBe(true);

    const input = await screen.findByPlaceholderText('Search transcript');
    expect((input as HTMLInputElement).value).toBe('');
    expect(document.activeElement).toBe(input);
    expect(document.querySelector('.shell-history')).toBeNull();
  });

  it('opens the transcript find on search transcript, with the pattern, without dispatching it', async () => {
    const { capabilities, terminal, written } = renderTab();
    terminal.lines = ['> ls', 'alpha.txt  beta.txt', '> echo beta', 'beta'];

    fireEvent.change(bar(), { target: { value: 'search transcript beta' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });

    const input = await screen.findByPlaceholderText('Search transcript');
    expect((input as HTMLInputElement).value).toBe('beta');
    const rows = [...document.querySelectorAll('.editor-find-row')].map((row) => row.querySelector('.editor-find-line')?.textContent);
    expect(rows.toSorted((a, b) => Number(a) - Number(b))).toEqual(['2', '3', '4']);
    expect(capabilities.intent).not.toHaveBeenCalledWith('dispatch', 'search transcript beta');
    expect(written).toEqual([]);
  });

  it('scrolls the terminal to the highlighted line and selects it', async () => {
    const { terminal } = renderTab();
    terminal.lines = Array.from({ length: 40 }, (_, row) => (row === 20 ? 'needle here' : `line ${row}`));

    fireEvent.change(bar(), { target: { value: 'search transcript needle' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    const input = await screen.findByPlaceholderText('Search transcript');
    fireEvent.keyDown(input, { key: 'Enter' });

    // A quarter of the way down the 30-row screen, as the editor's find places its caret.
    expect(terminal.scrolledTo).toEqual([13]);
    expect(terminal.selectedLines).toEqual([[20, 20]]);
  });

  it('closes the transcript find on Escape and hands the keyboard back to the bar', async () => {
    renderTab();
    fireEvent.change(bar(), { target: { value: 'search transcript x' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    const input = await screen.findByPlaceholderText('Search transcript');

    fireEvent.keyDown(input, { key: 'Escape' });

    expect(screen.queryByPlaceholderText('Search transcript')).toBeNull();
    expect(document.activeElement).toBe(bar());
  });

  it('sends a disabled hist to the server instead of opening the shell history', async () => {
    const { capabilities, releaseDispatch } = renderTab({
      dispatched: true, disabledApplicationCommand: disabledBy('hist'),
    });

    fireEvent.change(bar(), { target: { value: 'hist' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });

    expect(capabilities.intent).toHaveBeenCalledWith('dispatch', 'hist');
    expect(document.querySelector('.shell-history')).toBeNull();
  });

  it('sends a disabled search transcript line to the server instead of opening the find', async () => {
    const { capabilities, releaseDispatch } = renderTab({
      dispatched: true, disabledApplicationCommand: disabledBy('search'),
    });

    fireEvent.change(bar(), { target: { value: 'search transcript beta' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });

    expect(capabilities.intent).toHaveBeenCalledWith('dispatch', 'search transcript beta');
    expect(screen.queryByPlaceholderText('Search transcript')).toBeNull();
  });

  it.each(['!hist', '!search transcript', 'clear'])(
    'keeps %s on its shell route when the command is disabled',
    async (line) => {
      const { capabilities, written } = renderTab({
        dispatched: true, disabledApplicationCommand: disabledBy('hist', 'search', 'clear'),
      });

      fireEvent.change(bar(), { target: { value: line } });
      fireEvent.keyDown(bar(), { key: 'Enter' });

      await waitFor(() => {
        expect(written).toEqual([`${line.startsWith('!') ? line.slice(1) : line}\n`]);
      });
      expect(capabilities.intent).not.toHaveBeenCalledWith('dispatch', line);
    },
  );

  it('gives each shell tab its own status-window identity', () => {
    // Two tabs, two labels: the hook re-arms its auto-show when this changes, so a constant would
    // leave the second tab's windows armed only once at mount.
    const rows = [{ text: 'zsh', kind: 'terminal' as const }];
    const first = mountShell({ ...PAYLOAD, connections: rows }, makeCapabilities({ label: 'shell' }).capabilities);
    expect(screen.getByText('connections')).toBeInTheDocument();
    first.unmount();

    mountShell({ ...PAYLOAD, connections: rows }, makeCapabilities({ label: 'shell2' }).capabilities);
    expect(screen.getByText('connections')).toBeInTheDocument();
  });

  it('re-arms status windows when the shell tab becomes active again', () => {
    vi.useFakeTimers();
    const rows = [{ text: 'zsh', kind: 'terminal' as const }];
    const { capabilities } = makeCapabilities();
    const view = mountShell({ ...PAYLOAD, connections: rows }, capabilities);
    try {
      expect(screen.getByText('zsh')).toBeInTheDocument();
      act(() => { vi.advanceTimersByTime(5300); });
      expect(screen.queryByText('zsh')).not.toBeInTheDocument();

      capabilities.active = false;
      act(() => { view.rerenderShell(); });
      expect(screen.queryByText('zsh')).not.toBeInTheDocument();

      capabilities.active = true;
      act(() => { view.rerenderShell(); });
      expect(screen.getByText('zsh')).toBeInTheDocument();
    } finally {
      view.unmount();
      vi.useRealTimers();
    }
  });

  it('keeps the keyboard in the command bar while its history popup is open', async () => {
    const { chords } = renderTab();
    await waitFor(() => { expect(document.activeElement).toBe(bar()); });

    chords.run('ctrl+r', 'shell1');

    // The popup took focus on mount and nothing handed it back, so after Escape or a pick the focused
    // element was removed from the document and the keyboard landed on the body.
    await waitFor(() => { expect(document.querySelector('.shell-history')).not.toBeNull(); });
    expect(document.activeElement).toBe(bar());
  });

  it('puts the second-newest line in the bar on Up then Return', async () => {
    const { chords, releaseDispatch } = renderTab({ dispatched: false });
    for (const line of ['first', 'second']) {
      fireEvent.change(bar(), { target: { value: line } });
      fireEvent.keyDown(bar(), { key: 'Enter' });
      await act(async () => { releaseDispatch(); });
    }

    act(() => { chords.run('ctrl+r', 'shell1'); });
    await waitFor(() => { expect(document.querySelector('.shell-history')).not.toBeNull(); });
    // The popup puts the newest line at the bottom, like the application picker, so Up moves older.
    fireEvent.keyDown(bar(), { key: 'ArrowUp' });
    await waitFor(() => {
      expect(document.querySelector('.shell-history .picker-row.selected')?.textContent).toBe('first');
    });
    fireEvent.keyDown(bar(), { key: 'ArrowDown' });
    await waitFor(() => {
      expect(document.querySelector('.shell-history .picker-row.selected')?.textContent).toBe('second');
    });
    fireEvent.keyDown(bar(), { key: 'ArrowUp' });
    await waitFor(() => {
      expect(document.querySelector('.shell-history .picker-row.selected')?.textContent).toBe('first');
    });
    fireEvent.keyDown(bar(), { key: 'Enter' });

    await waitFor(() => { expect(bar().value).toBe('first'); });
    expect(document.querySelector('.shell-history')).toBeNull();
  });

  it('closes the history popup on Escape and gives the keyboard back to the bar', async () => {
    const { chords } = renderTab();
    // Opening the popup commits its Escape listener in an effect; act() flushes that effect before the
    // key is dispatched, so a loaded runner cannot deliver Escape to a popup whose listener is pending.
    act(() => { chords.run('ctrl+r', 'shell1'); });
    await waitFor(() => { expect(document.querySelector('.shell-history')).not.toBeNull(); });

    fireEvent.keyDown(bar(), { key: 'Escape' });

    await waitFor(() => { expect(document.querySelector('.shell-history')).toBeNull(); });
    expect(document.activeElement).toBe(bar());
  });

  it('gives the keyboard back to the bar when a history row is clicked', async () => {
    const { chords, releaseDispatch } = renderTab({ dispatched: false });
    fireEvent.change(bar(), { target: { value: 'only' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });

    chords.run('ctrl+r', 'shell1');
    await waitFor(() => { expect(document.querySelector('.shell-history')).not.toBeNull(); });
    fireEvent.click(screen.getByText('only'));

    await waitFor(() => { expect(document.querySelector('.shell-history')).toBeNull(); });
    expect(bar().value).toBe('only');
    expect(document.activeElement).toBe(bar());
  });

  it('claims nothing when the tab carries no claim at all', () => {
    const { chords } = renderTab({ claimedChords: [] });

    expect(chords.run('ctrl+r', 'shell1')).toBe(false);
    expect(document.querySelector('.shell-history')).toBeNull();
  });

  it('opens a bare word\'s own picker rather than offering the word to the server', async () => {
    const { capabilities, openers, releaseDispatch, written } = renderTab({ dispatched: true });

    fireEvent.change(bar(), { target: { value: 'theme' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });

    // `product/specs/shell-tab.md` says `theme` opens the theme picker in a shell tab, so the bar runs
    // the application's own interception rather than asking the dispatcher and showing nothing.
    expect(openers.openAppThemePicker).toHaveBeenCalledTimes(1);
    expect(capabilities.intent).not.toHaveBeenCalledWith('dispatch', expect.anything());
    expect(written).toEqual([]);
  });

  it('runs a claimed word carrying an argument, because the bare word is what opens the overlay', async () => {
    const { capabilities, releaseDispatch, written } = renderTab({ dispatched: true });

    fireEvent.change(bar(), { target: { value: 'theme dark' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });

    expect(capabilities.intent).toHaveBeenCalledWith('dispatch', 'theme dark');
    expect(written).toEqual([]);
  });

  it('asks before quitting the application, and offers the line to nobody', () => {
    const { capabilities, openQuitConfirm, releaseDispatch } = renderTab();

    fireEvent.change(bar(), { target: { value: 'quit' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    releaseDispatch();

    // `src/commands/quit.ts` is a bare exit emit with nothing asked anywhere on the path, so a shell
    // tab offering this line unguarded tore down every tab, shell, terminal and browser in the window.
    expect(openQuitConfirm).toHaveBeenCalledTimes(1);
    expect(capabilities.intent).not.toHaveBeenCalledWith('dispatch', expect.anything());
  });

  it('asks before slash-prefixed quit and last-tab close commands without dispatching them', () => {
    for (const line of ['/quit', '/close', '/exit']) {
      const made = renderTab();
      fireEvent.change(bar(), { target: { value: line } });
      fireEvent.keyDown(bar(), { key: 'Enter' });

      expect(made.openQuitConfirm, `quit prompt for "${line}"`).toHaveBeenCalledTimes(1);
      expect(made.capabilities.intent, `dispatch for "${line}"`).not.toHaveBeenCalledWith('dispatch', expect.anything());
      made.unmount();
    }
  });

  it('puts a slash-prefixed named close through the save guard instead of dispatching it', () => {
    const guard = vi.fn(() => true);
    const { capabilities } = renderTab({ tabs: [tab('shell1'), tab('other')], guard });

    fireEvent.change(bar(), { target: { value: '/close other' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });

    expect(guard).toHaveBeenCalledWith(1);
    expect(capabilities.intent).not.toHaveBeenCalledWith('dispatch', expect.anything());
  });

  it('asks before a close that would take the last tab with it, by either spelling', () => {
    for (const line of ['close', 'exit', 'close shell1']) {
      const made = renderTab();
      fireEvent.change(bar(), { target: { value: line } });
      fireEvent.keyDown(bar(), { key: 'Enter' });

      expect(made.openQuitConfirm, `quit prompt for "${line}"`).toHaveBeenCalledTimes(1);
      made.unmount();
    }
  });

  it('closes another tab directly, which is what a close that would not quit has always done here', async () => {
    const { capabilities, openQuitConfirm, releaseDispatch } = renderTab({
      tabs: [tab('shell1'), tab('other')],
    });

    fireEvent.change(bar(), { target: { value: 'close other' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });

    expect(openQuitConfirm).not.toHaveBeenCalled();
    expect(capabilities.intent).toHaveBeenCalledWith('dispatch', 'close other');
  });

  it('runs a close the application claims through the same interception it uses everywhere', async () => {
    const { capabilities, releaseDispatch } = renderTab({ tabs: [tab('shell1'), tab('other')] });

    fireEvent.change(bar(), { target: { value: 'exit' } });
    fireEvent.keyDown(bar(), { key: 'Enter' });
    await act(async () => { releaseDispatch(); });

    expect(capabilities.intent).toHaveBeenCalledWith('dispatch', 'exit');
  });
});
