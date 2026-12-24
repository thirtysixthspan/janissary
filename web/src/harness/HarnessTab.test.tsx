import React from 'react';
import { act, createEvent, fireEvent, render } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Terminal } from '@xterm/xterm';
import type { HarnessView, RemoteTargetView } from '@shared/protocol';
import type { JanusClient } from '../shared/ws/ws';
import { HarnessTab } from './HarnessTab';
import { harnessDropHandle } from '../shared/drop-registry';
import { terminalSelectionText } from '../shared/terminal/terminal/selection';

// ---- xterm stubs -----------------------------------------------------------
// xterm relies on canvas/WebGL which jsdom doesn't support. We mock both
// modules and capture the customKeyEventHandler to test key routing logic.

vi.mock('@xterm/xterm', () => {
  const Terminal = vi.fn();
  return { Terminal };
});

vi.mock('@xterm/addon-fit', () => {
  function FitAddon() { return { fit: vi.fn() }; }
  return { FitAddon };
});

// jsdom doesn't include ResizeObserver — stub it via Vitest so no global mutation. The stub keeps
// the last callback so tests can replay a container resize on demand.
const lastResizeCallback: { current: (() => void) | null } = { current: null };
vi.stubGlobal('ResizeObserver', class {
  constructor(callback: () => void) { lastResizeCallback.current = callback; }
  observe() {}
  unobserve() {}
  disconnect() {}
});

// Fires the live terminal's own resize observer — a held selection must not survive it.
function replayResize(): void {
  lastResizeCallback.current?.();
}

// ---- ws stub ---------------------------------------------------------------
const mockClient = {
  send: vi.fn(),
  attachPty: vi.fn(() => () => {}),
  request: vi.fn(),
} as unknown as JanusClient;

// ---- helpers ---------------------------------------------------------------

function makeHarness(overrides: Partial<HarnessView> = {}): HarnessView {
  // The server sends this fact only for a tab retaining a store. The button cases below all carry
  // one; a harness resumed without it leaves the field out so the row draws the flag as a picture.
  return { name: 'claude', program: 'claude', ptyId: 'pty-1', status: 'running', memoryOpenable: true, ...overrides };
}

function makeKeyEvent(overrides: Partial<KeyboardEvent>): KeyboardEvent {
  return { type: 'keydown', shiftKey: false, ctrlKey: false, key: 'a', ...overrides } as KeyboardEvent;
}

// The selection gesture over a surface whose container rect the tests provide, since jsdom lays
// nothing out: Shift+pointerdown, a window-level move, and a release.
function shiftDrag(host: Element, fromX: number, fromY: number, toX: number, toY: number): void {
  vi.spyOn(host as HTMLElement, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: 0, left: 0, top: 0, right: 800, bottom: 480, width: 800, height: 480, toJSON: () => {},
  } as DOMRect);
  fireEvent.pointerDown(host, { clientX: fromX, clientY: fromY, button: 0, shiftKey: true });
  fireEvent.pointerMove(host, { clientX: toX, clientY: toY, button: 0, shiftKey: true });
  fireEvent.pointerUp(host, { clientX: toX, clientY: toY, button: 0, shiftKey: true });
}

// ---- tests -----------------------------------------------------------------

describe('HarnessTab', () => {
  let capturedKeyHandler: ((e: KeyboardEvent) => boolean) | null;
  let capturedFocus: ReturnType<typeof vi.fn>;
  let capturedOptions: Record<string, unknown>;
  let capturedOscHandlers: Map<number, (data: string) => boolean>;
  let screenLines: string[];
  let selection: string;
  let writeText: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    capturedKeyHandler = null;
    capturedFocus = vi.fn();
    capturedOptions = {};
    capturedOscHandlers = new Map();
    screenLines = [];
    selection = '';
    writeText = vi.fn(() => Promise.resolve());
    // Defined on the real navigator rather than stubbed wholesale: jsdom ships no clipboard, but
    // `platform` must survive for isMacPlatform and for the tests that spy on it.
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const { Terminal: TerminalMock } = await import('@xterm/xterm');
    vi.mocked(TerminalMock).mockImplementation(function(options: Record<string, unknown>) {
      capturedOptions = options;
      return {
        loadAddon: vi.fn(),
        open: vi.fn(),
        write: vi.fn(),
        onData: vi.fn(() => ({ dispose: vi.fn() })),
        attachCustomKeyEventHandler: vi.fn(function(fn: (e: KeyboardEvent) => boolean) {
          capturedKeyHandler = fn;
        }),
        hasSelection: vi.fn(() => selection.length > 0),
        getSelection: vi.fn(() => selection),
        buffer: {
          active: {
            viewportY: 0,
            getLine: (index: number) => (screenLines[index] === undefined ? null : {
              translateToString: (trim: boolean) => (trim ? screenLines[index].trimEnd() : screenLines[index]),
            }),
          },
        },
        cols: 80,
        rows: 24,
        parser: {
          registerOscHandler: vi.fn((identifier: number, handler: (data: string) => boolean) => {
            capturedOscHandlers.set(identifier, handler);
            return { dispose: vi.fn() };
          }),
        },
        focus: capturedFocus,
        dispose: vi.fn(),
      };
    } as unknown as typeof Terminal);
  });

  it('renders without crashing', () => {
    const { container } = render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
    expect(container.querySelector('.harness-tab')).toBeInTheDocument();
  });

  it('renders the nested strip immediately above the metadata bar', () => {
    const { container } = render(
      <HarnessTab
        harness={makeHarness()} client={mockClient} label="claude"
        nestedStrip={<div data-testid="nested-strip">related harnesses</div>}
      />,
    );
    const harnessTab = container.querySelector('.harness-tab')!;
    const strip = container.querySelector('[data-testid="nested-strip"]')!;
    const meta = harnessTab.querySelector(':scope > .tab-meta')!;
    expect(harnessTab.firstElementChild).toBe(strip);
    expect(meta.previousElementSibling).toBe(strip);
    expect(container.querySelector('[data-testid="nested-strip"]')).toBeInTheDocument();
  });

  it('attaches to the PTY stream on mount', () => {
    render(<HarnessTab harness={makeHarness({ ptyId: 'pty-42' })} client={mockClient} label="claude" />);
    expect(vi.mocked(mockClient.attachPty as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith(
      'pty-42',
      expect.any(Function),
    );
  });

  it('key handler returns false (bubble) for Shift+ArrowLeft', () => {
    render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
    expect(capturedKeyHandler).not.toBeNull();
    expect(capturedKeyHandler!(makeKeyEvent({ shiftKey: true, key: 'ArrowLeft' }))).toBe(false);
  });

  it('key handler returns false (bubble) for Shift+ArrowRight', () => {
    render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
    expect(capturedKeyHandler!(makeKeyEvent({ shiftKey: true, key: 'ArrowRight' }))).toBe(false);
  });

  it.each(['[', '{', ']', '}'])('key handler returns false (bubble) for Cmd+Shift+%s', (key) => {
    render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
    expect(capturedKeyHandler!(makeKeyEvent({ metaKey: true, shiftKey: true, key }))).toBe(false);
  });

  it.each(['[', ']'])('key handler returns true (send to PTY) for plain Cmd+%s', (key) => {
    render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
    expect(capturedKeyHandler!(makeKeyEvent({ metaKey: true, key }))).toBe(true);
  });

  it('key handler returns true (send to PTY) for Ctrl+C', () => {
    render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
    expect(capturedKeyHandler!(makeKeyEvent({ ctrlKey: true, key: 'c' }))).toBe(true);
  });

  it('key handler returns false (bubble) for Ctrl+A', () => {
    render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
    expect(capturedKeyHandler!(makeKeyEvent({ ctrlKey: true, key: 'a' }))).toBe(false);
  });

  it('key handler returns true (send to PTY) for Ctrl+Shift+A', () => {
    render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
    expect(capturedKeyHandler!(makeKeyEvent({ ctrlKey: true, shiftKey: true, key: 'a' }))).toBe(true);
  });

  it('key handler returns false (bubble) for Ctrl+G', () => {
    render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
    expect(capturedKeyHandler!(makeKeyEvent({ ctrlKey: true, key: 'g' }))).toBe(false);
  });

  it('key handler returns true (send to PTY) for Ctrl+Shift+G', () => {
    render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
    expect(capturedKeyHandler!(makeKeyEvent({ ctrlKey: true, shiftKey: true, key: 'g' }))).toBe(true);
  });

  it('key handler returns false (bubble) for a regular key when navOpen is true', () => {
    render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" navOpen />);
    expect(capturedKeyHandler!(makeKeyEvent({ key: 'a' }))).toBe(false);
  });

  it('key handler returns true (send to PTY) for a regular key when navOpen is false', () => {
    render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" navOpen={false} />);
    expect(capturedKeyHandler!(makeKeyEvent({ key: 'a' }))).toBe(true);
  });

  it('key handler returns true for regular keys', () => {
    render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
    expect(capturedKeyHandler!(makeKeyEvent({ key: 'Enter' }))).toBe(true);
  });

  it.each(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape'])(
    'key handler returns false (bubble) for %s when taskPickerOpen is true',
    (key) => {
      render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" taskPickerOpen />);
      expect(capturedKeyHandler!(makeKeyEvent({ key }))).toBe(false);
    },
  );

  it('key handler returns true (send to PTY) for a regular key when taskPickerOpen is false', () => {
    render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" taskPickerOpen={false} />);
    expect(capturedKeyHandler!(makeKeyEvent({ key: 'ArrowUp' }))).toBe(true);
  });

  it('sends ESC + CR to the PTY for Shift+Enter instead of passing it to the terminal', () => {
    render(<HarnessTab harness={makeHarness({ ptyId: 'pty-7' })} client={mockClient} label="claude" />);
    vi.mocked(mockClient.send as ReturnType<typeof vi.fn>).mockClear();
    expect(capturedKeyHandler!(makeKeyEvent({ key: 'Enter', shiftKey: true }))).toBe(false);
    expect(vi.mocked(mockClient.send as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith({
      method: 'ptyInput',
      params: { id: 'pty-7', data: '\u{1B}\r' },
    });
  });

  it('sends the word-motion sequence to the PTY for Alt+ArrowLeft', () => {
    const platform = vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Linux x86_64');
    render(<HarnessTab harness={makeHarness({ ptyId: 'pty-7' })} client={mockClient} label="claude" />);
    vi.mocked(mockClient.send as ReturnType<typeof vi.fn>).mockClear();
    expect(capturedKeyHandler!(makeKeyEvent({ key: 'ArrowLeft', altKey: true }))).toBe(false);
    expect(vi.mocked(mockClient.send as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith({
      method: 'ptyInput',
      params: { id: 'pty-7', data: '\u{1B}[1;5D' },
    });
    platform.mockRestore();
  });

  it('bubbles Alt+ArrowLeft without sending to the PTY while a picker is open', () => {
    render(<HarnessTab harness={makeHarness({ ptyId: 'pty-7' })} client={mockClient} label="claude" taskPickerOpen />);
    vi.mocked(mockClient.send as ReturnType<typeof vi.fn>).mockClear();
    expect(capturedKeyHandler!(makeKeyEvent({ key: 'ArrowLeft', altKey: true }))).toBe(false);
    expect(vi.mocked(mockClient.send as ReturnType<typeof vi.fn>)).not.toHaveBeenCalled();
  });

  it('shows an exited banner when status is exited', () => {
    const { getByText } = render(
      <HarnessTab harness={makeHarness({ status: 'exited', exitCode: 1 })} client={mockClient} label="claude" />,
    );
    expect(getByText(/exited \(1\)/)).toBeInTheDocument();
  });

  it('shows the remote session explanation while keeping the terminal mounted', () => {
    const sessionTerminated = "Remote harness 'claude' on host ended — start a new agent or shell to continue.";
    const { getByText, container } = render(
      <HarnessTab harness={makeHarness({ status: 'exited', sessionTerminated })} client={mockClient} label="claude" />,
    );
    expect(getByText(sessionTerminated)).toBeInTheDocument();
    expect(container.querySelector('.harness-body')).toBeInTheDocument();
  });

  // The wiring assertion. `HarnessTabMeta.test.tsx` pins what the control does when it is *handed*
  // the reconnecting state, which is why a control no call site could ever reach that state read as
  // covered. This drives it from the tab view, the way the running application does.
  it('offers attach on a tab whose remote target reports reconnecting', () => {
    const { getByLabelText } = render(
      <HarnessTab
        harness={makeHarness({ status: 'running' })} client={mockClient} label="claude"
        remote={{ address: 'devbox', host: 'devbox', reconnecting: true }}
      />,
    );
    expect(getByLabelText('Attach session on devbox')).toBeInTheDocument();
  });

  it('offers detach on a tab whose remote target is healthy', () => {
    const { getByLabelText } = render(
      <HarnessTab
        harness={makeHarness({ status: 'running' })} client={mockClient} label="claude"
        remote={{ address: 'devbox', host: 'devbox' }}
      />,
    );
    expect(getByLabelText('Detach session on devbox')).toBeInTheDocument();
  });

  it('shows no remote session button on a remote tab that has a parent, but keeps its plug', () => {
    const { container, queryByLabelText } = render(
      <HarnessTab
        harness={makeHarness({ status: 'running' })} client={mockClient} label="claude" hasParent
        remote={{ address: 'devbox', host: 'devbox' }}
      />,
    );
    expect(queryByLabelText('Detach session on devbox')).toBeNull();
    expect(queryByLabelText('Attach session on devbox')).toBeNull();
    expect(container.querySelector('.connection-plug')).not.toBeNull();
  });

  it('does not show an exited banner while running', () => {
    const { queryByText } = render(
      <HarnessTab harness={makeHarness({ status: 'running' })} client={mockClient} label="claude" />,
    );
    expect(queryByText(/exited/)).not.toBeInTheDocument();
  });

  it('renders no terminal content or banner while provisioning', () => {
    const { queryByText } = render(
      <HarnessTab harness={makeHarness({ status: 'provisioning', ptyId: '' })} client={mockClient} label="claude" />,
    );
    expect(queryByText(/exited/)).not.toBeInTheDocument();
  });

  it('attaches to no real PTY while provisioning (empty ptyId)', () => {
    render(<HarnessTab harness={makeHarness({ status: 'provisioning', ptyId: '' })} client={mockClient} label="claude" />);
    expect(vi.mocked(mockClient.attachPty as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith('', expect.any(Function));
  });

  it('shows the provision-error banner in place of the exited banner', () => {
    const { getByText } = render(
      <HarnessTab
        harness={makeHarness({ status: 'provisioning', ptyId: '', provisionError: 'Failed to create workspace: no origin remote' })}
        client={mockClient}
        label="claude"
      />,
    );
    expect(getByText('Failed to create workspace: no origin remote')).toBeInTheDocument();
  });

  it('does not show a browser-gone band above the terminal, even if a view still carries one', () => {
    const harness = { ...makeHarness(), browserError: 'e2e browser exited\nlaunch failed' } as unknown as HarnessView;
    const { container } = render(
      <HarnessTab harness={harness} client={mockClient} label="claude" />,
    );
    expect(container.querySelector('.harness-browser-gone')).not.toBeInTheDocument();
    expect(container.querySelector('.harness-body')).toBeInTheDocument();
  });

  it('shows the given cwd in the metadata row', () => {
    const { getByText } = render(
      <HarnessTab harness={makeHarness()} client={mockClient} label="claude" cwd="~/project" />,
    );
    expect(getByText('~/project')).toBeInTheDocument();
  });

  it('shows the workspace symbol instead of the raw cwd via cwdDisplay', () => {
    const { getByText } = render(
      <HarnessTab
        harness={makeHarness()} client={mockClient} label="claude"
        cwd="~/project/.janissary/workspace/bekir" cwdDisplay="$workspace"
      />,
    );
    expect(getByText('$workspace')).toBeInTheDocument();
  });

  it('names the workspace on the workspaced icon instead of showing it in the bar via a named cwdDisplay', () => {
    const { container, getByRole, queryByText } = render(
      <HarnessTab
        harness={makeHarness()} client={mockClient} label="claude"
        cwd="~/project/.janissary/workspace/bekir" cwdDisplay="$workspace/bekir" flags={['workspaced']}
      />,
    );
    const flag = getByRole('img', { name: 'Workspace: bekir' });
    expect(flag).toHaveAttribute('title', 'Workspace: bekir');
    expect(queryByText('$workspace/bekir')).toBeNull();
    expect(container.querySelector('.tab-cwd')).toBeNull();
  });

  it('places a remote connection plug in the flags group after the working directory', () => {
    const { container } = render(
      <HarnessTab
        harness={makeHarness()}
        client={mockClient}
        label="claude"
        cwd="/srv/project"
        flags={['workspaced']}
        remote={{ address: 'admin@devbox:/srv/project', host: 'devbox' }}
      />,
    );

    const cwd = container.querySelector('.tab-cwd')!;
    const flags = container.querySelector('.tab-flags')!;
    const plug = container.querySelector('.connection-plug')!;
    expect(plug.parentElement).toBe(flags);
    expect(cwd.compareDocumentPosition(plug) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(plug.compareDocumentPosition(flags.querySelector('.tab-recording')!) & Node.DOCUMENT_POSITION_FOLLOWING)
      .toBeTruthy();
  });

  // `HarnessTabMeta.test.tsx` pins the flag once it is handed the fact. This drives it from the view,
  // so a harness tab opened under logEnabled false can't lose it on the way to the row.
  it('draws the not-recording flag for a harness view carrying recordingOff', () => {
    const { getByTitle, queryByRole, queryByTitle } = render(
      <HarnessTab harness={makeHarness({ recordingOff: true })} client={mockClient} label="claude" />,
    );
    const flag = getByTitle('not recording');
    expect(flag).toHaveAttribute('aria-label', 'not recording');
    expect(queryByRole('button', { name: 'recording' })).toBeNull();
    expect(queryByTitle('recording')).toBeNull();
  });

  // `HarnessTabMeta.test.tsx` pins the flag once it is handed the field. This drives it from the
  // view, so a dropped forward from `HarnessTab` to `HarnessTabMeta` fails a test.
  it('draws the composed keep-alive tooltip for a harness view carrying a keepAlive field', () => {
    const { getByRole } = render(
      <HarnessTab
        harness={makeHarness({ keepAlive: { setting: { minutes: 50, limitMinutes: 240 }, state: 'active' } })}
        client={mockClient}
        label="claude"
        flags={['keepAliveActive']}
      />,
    );
    const label = 'Keep-alive: every 50 min, limit 240 min';
    const flag = getByRole('img', { name: label });
    expect(flag).toHaveAttribute('title', label);
    expect(flag).toHaveAttribute('aria-label', label);
    expect(flag).toHaveClass('tab-flag--active');
  });

  it('keeps the recording flag for a harness view without recordingOff', () => {
    const { getByTitle, queryByTitle } = render(
      <HarnessTab harness={makeHarness()} client={mockClient} label="claude" />,
    );
    expect(getByTitle('recording')).toHaveAttribute('aria-label', 'recording');
    expect(queryByTitle('not recording')).toBeNull();
  });

  it('sends a label-only openMemoryFor intent from the memory flag of a local harness', () => {
    const { container, getByRole } = render(
      <HarnessTab harness={makeHarness()} client={mockClient} label="claude" flags={['memory']} />,
    );
    vi.mocked(mockClient.send as ReturnType<typeof vi.fn>).mockClear();

    fireEvent.doubleClick(getByRole('button', { name: 'Open memory store' }));

    expect(mockClient.send).toHaveBeenCalledTimes(1);
    expect(mockClient.send).toHaveBeenCalledWith({ method: 'openMemoryFor', params: { label: 'claude' } });
    expect(container.querySelector('.harness-exited')).toBeNull();
    expect(container.querySelector('[role="alertdialog"]')).toBeNull();
  });

  it('sends a label-only openMemoryFor intent from the memory flag of a remote harness with a live store', () => {
    const remote: RemoteTargetView = { address: 'devbox', host: 'devbox' };
    const { container, getByRole } = render(
      <HarnessTab harness={makeHarness()} client={mockClient} label="claude" flags={['memory']} remote={remote} />,
    );
    vi.mocked(mockClient.send as ReturnType<typeof vi.fn>).mockClear();

    fireEvent.doubleClick(getByRole('button', { name: 'Open memory store' }));

    expect(mockClient.send).toHaveBeenCalledTimes(1);
    expect(mockClient.send).toHaveBeenCalledWith({ method: 'openMemoryFor', params: { label: 'claude' } });
    expect(container.querySelector('.harness-exited')).toBeNull();
  });

  // A resumed harness retains no store id, so its view carries no openable fact even though the flag
  // still lights. The same green picture must not offer an open the server would silently refuse.
  it('renders a resumed harness Memory flag as a plain lit picture that sends no intent', () => {
    const { container, getByRole, queryByRole } = render(
      <HarnessTab
        harness={makeHarness({ memoryOpenable: undefined })}
        client={mockClient}
        label="claude"
        flags={['memory']}
      />,
    );
    vi.mocked(mockClient.send as ReturnType<typeof vi.fn>).mockClear();

    expect(queryByRole('button', { name: 'Open memory store' })).toBeNull();
    const flag = getByRole('img', { name: 'Memory' });
    expect(flag).toHaveClass('tab-flag', 'tab-flag--active');
    fireEvent.doubleClick(flag);

    expect(mockClient.send).not.toHaveBeenCalled();
    expect(container.querySelector('.harness-exited')).toBeNull();
  });

  it.each([['memoryAbsent', 'Memory store has not been created yet.'], ['memoryDisconnected', 'Connect to the harness to open its memory store.']])('sends no open-memory intent from a remote harness whose flag is %s', (flag, label) => {
    const remote: RemoteTargetView = { address: 'devbox', host: 'devbox' };
    const { container, getByRole } = render(
      <HarnessTab harness={makeHarness()} client={mockClient} label="claude" flags={[flag]} remote={remote} />,
    );
    vi.mocked(mockClient.send as ReturnType<typeof vi.fn>).mockClear();

    expect(container.querySelector('button[aria-label="Open memory store"]')).toBeNull();
    fireEvent.doubleClick(getByRole('img', { name: label }));

    expect(mockClient.send).not.toHaveBeenCalled();
  });

  it('sends no open-memory intent while the local store is absent', () => {
    const { container, getByRole } = render(
      <HarnessTab harness={makeHarness()} client={mockClient} label="claude" flags={['memoryAbsent']} />,
    );
    vi.mocked(mockClient.send as ReturnType<typeof vi.fn>).mockClear();

    expect(container.querySelector('button[aria-label="Open memory store"]')).toBeNull();
    fireEvent.doubleClick(getByRole('img', { name: 'Memory store has not been created yet.' }));

    expect(mockClient.send).not.toHaveBeenCalled();
  });

  it('renders the workspaced emoji with a tooltip when flags includes workspaced', () => {
    const { getByRole } = render(
      <HarnessTab harness={makeHarness()} client={mockClient} label="claude" flags={['workspaced']} />,
    );
    const badge = getByRole('img', { name: 'Workspaced' });
    expect(badge).toBeInTheDocument();
    expect(badge.querySelector('svg[data-icon="box"]')).not.toBeNull();
    expect(badge).toHaveAttribute('title', 'Workspaced');
  });

  it('renders no flag emoji when flags is empty', () => {
    const { container } = render(
      <HarnessTab harness={makeHarness()} client={mockClient} label="claude" flags={[]} />,
    );
    // Every harness tab carries the recording flag whether or not any other is active, so this asks
    // about the flags the view carries rather than about the cluster as a whole.
    expect(container.querySelectorAll('.tab-flag:not(.tab-recording)').length).toBe(0);
  });

  it('renders both flag emoji when both are present', () => {
    const { getByRole } = render(
      <HarnessTab harness={makeHarness()} client={mockClient} label="claude" flags={['workspaced', 'autoApprove']} />,
    );
    expect(getByRole('img', { name: 'Workspaced' })).toBeInTheDocument();
    expect(getByRole('img', { name: 'Auto-permitting' })).toBeInTheDocument();
  });

  it('renders model and effort chips in order between the cwd and the flags', () => {
    const { container } = render(
      <HarnessTab
        harness={makeHarness({ model: 'opus', effort: 'high' })}
        client={mockClient}
        label="claude"
        cwd="~/project"
        flags={['workspaced']}
      />,
    );
    const meta = container.querySelector('.tab-meta')!;
    const order = [...meta.children].map((el) => el.className);
    expect(order).toEqual(['tab-cwd', 'tab-meta-chip', 'tab-meta-chip', 'tab-flags', 'tab-meta-actions']);
    expect([...meta.querySelector('.tab-meta-actions')!.children].map((el) => el.className))
      .toEqual(['tab-open-files', 'tab-launch-shell', 'tab-open-diff', 'tab-open-transcript']);
    const chips = meta.querySelectorAll('.tab-meta-chip');
    expect(chips[0]).toHaveTextContent('opus');
    expect(chips[0]).toHaveAttribute('title', 'Model: opus');
    expect(chips[1]).toHaveTextContent('high');
    expect(chips[1]).toHaveAttribute('title', 'Effort: high');
  });

  it('renders the role chip before the model and effort chips for a role-launched harness', () => {
    const { container } = render(
      <HarnessTab
        harness={makeHarness({ role: 'planning', model: 'opus', effort: 'high' })}
        client={mockClient}
        label="claude"
        cwd="~/project"
        flags={[]}
      />,
    );
    const chips = container.querySelectorAll('.tab-meta-chip');
    expect([...chips].map((chip) => chip.getAttribute('title'))).toEqual([
      'Role: planning', 'Model: opus', 'Effort: high',
    ]);
  });

  it('renders only the model chip when effort is unset', () => {
    const { container } = render(
      <HarnessTab harness={makeHarness({ model: 'opus' })} client={mockClient} label="claude" />,
    );
    const chips = container.querySelectorAll('.tab-meta-chip');
    expect(chips.length).toBe(1);
    expect(chips[0]).toHaveAttribute('title', 'Model: opus');
  });

  it('renders only the effort chip when model is unset', () => {
    const { container } = render(
      <HarnessTab harness={makeHarness({ effort: 'high' })} client={mockClient} label="claude" />,
    );
    const chips = container.querySelectorAll('.tab-meta-chip');
    expect(chips.length).toBe(1);
    expect(chips[0]).toHaveAttribute('title', 'Effort: high');
  });

  it('renders no chips when neither model nor effort is set', () => {
    const { container } = render(
      <HarnessTab harness={makeHarness()} client={mockClient} label="claude" />,
    );
    expect(container.querySelectorAll('.tab-meta-chip').length).toBe(0);
  });

  it('dispatches openFileNavigatorFor with the tab label when the metadata button is clicked', () => {
    const { getByTitle } = render(
      <HarnessTab harness={makeHarness()} client={mockClient} label="claude" />,
    );
    vi.mocked(mockClient.send as ReturnType<typeof vi.fn>).mockClear();
    getByTitle('Open file navigator here').click();
    expect(vi.mocked(mockClient.send as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith({
      method: 'openFileNavigatorFor',
      params: { label: 'claude' },
    });
  });

  it('dispatches launchShellFor with the tab label when the launch-agent button is clicked', () => {
    const { getByTitle } = render(
      <HarnessTab harness={makeHarness()} client={mockClient} label="claude" cwd="~/project" />,
    );
    vi.mocked(mockClient.send as ReturnType<typeof vi.fn>).mockClear();
    getByTitle('New shell here').click();
    expect(vi.mocked(mockClient.send as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith({
      method: 'launchShellFor',
      params: { label: 'claude' },
    });
  });

  it('launches a shell from a remote harness with the remote workspace title', () => {
    const remote: RemoteTargetView = { address: 'devbox', host: 'devbox' };
    const { getByTitle } = render(
      <HarnessTab harness={makeHarness()} client={mockClient} label="claude" remote={remote} />,
    );
    vi.mocked(mockClient.send as ReturnType<typeof vi.fn>).mockClear();

    getByTitle('New shell in this workspace').click();

    expect(mockClient.send).toHaveBeenCalledWith({ method: 'launchShellFor', params: { label: 'claude' } });
  });

  it('disables the remote harness shell action while its workspace provisions', () => {
    const remote: RemoteTargetView = { address: 'devbox', host: 'devbox', provisioning: true };
    const { getByTitle } = render(
      <HarnessTab harness={makeHarness()} client={mockClient} label="claude" remote={remote} />,
    );

    expect(getByTitle('Waiting for the workspace')).toBeDisabled();
    expect(mockClient.send).not.toHaveBeenCalledWith({ method: 'launchShellFor', params: { label: 'claude' } });
  });

  it('dispatches openTranscriptFileFor with the tab label when the transcript button is clicked', () => {
    const { getByTitle } = render(
      <HarnessTab harness={makeHarness()} client={mockClient} label="claude" />,
    );
    vi.mocked(mockClient.send as ReturnType<typeof vi.fn>).mockClear();
    getByTitle('Open transcript').click();
    expect(vi.mocked(mockClient.send as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith({
      method: 'openTranscriptFileFor',
      params: { label: 'claude' },
    });
  });

  it('renders no launch-agent button when the tab has no known cwd', () => {
    const { queryByTitle } = render(
      <HarnessTab harness={makeHarness()} client={mockClient} label="claude" />,
    );
    expect(queryByTitle('New shell here')).not.toBeInTheDocument();
  });

  // A harness like claude turns on mouse reporting the moment it starts. The Shift+drag selection
  // layer is what picks its output now — xterm's own Emulator-forcing drag is off, so the gesture
  // means one thing on every surface while the harness keeps the mouse it asked for.
  describe('selecting and copying terminal text', () => {
    it('creates the terminal without the emulator modifier-drag that would select too', () => {
      render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
      expect(capturedOptions.macOptionClickForcesSelection).toBeUndefined();
    });

    it('constructs the terminal with the two colours the theme stylesheet defines', () => {
      render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
      // jsdom defines no stylesheet values, so these are the hook's literal fallbacks — the
      // same values theme.css carries in every palette's --terminal-bg / --terminal-fg.
      expect(capturedOptions.theme).toEqual({ background: '#17181b', foreground: '#e4e5e7' });
    });

    it('reads the terminal font size through its px unit instead of discarding it to the fallback', () => {
      const computed = globalThis.getComputedStyle;
      const spy = vi.spyOn(globalThis, 'getComputedStyle').mockImplementation((element, pseudo) => (
        element === document.documentElement
          ? { getPropertyValue: (name: string) => (name === '--terminal-font-size' ? '20px' : '') } as CSSStyleDeclaration
          : computed(element, pseudo)
      ));
      try {
        render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
        expect(capturedOptions.fontSize).toBe(20);
      } finally {
        spy.mockRestore();
      }
    });

    it('copies the terminal selection on Cmd+C instead of passing it to the harness', () => {
      const platform = vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
      render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
      selection = 'selected harness output';
      expect(capturedKeyHandler!(makeKeyEvent({ metaKey: true, key: 'c' }))).toBe(false);
      expect(writeText).toHaveBeenCalledWith('selected harness output');
      platform.mockRestore();
    });

    it('copies the terminal selection on Ctrl+Shift+C', () => {
      render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
      selection = 'selected harness output';
      expect(capturedKeyHandler!(makeKeyEvent({ ctrlKey: true, shiftKey: true, key: 'C' }))).toBe(false);
      expect(writeText).toHaveBeenCalledWith('selected harness output');
    });

    it('leaves Ctrl+C alone so it still interrupts the harness', () => {
      render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
      selection = 'selected harness output';
      expect(capturedKeyHandler!(makeKeyEvent({ ctrlKey: true, key: 'c' }))).toBe(true);
      expect(writeText).not.toHaveBeenCalled();
    });

    it('passes the copy chord to the harness when nothing is selected', () => {
      const platform = vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
      render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
      expect(capturedKeyHandler!(makeKeyEvent({ metaKey: true, key: 'c' }))).toBe(true);
      expect(writeText).not.toHaveBeenCalled();
      platform.mockRestore();
    });

    // The other half of copying: the harness's own copy command. Running on another machine it
    // cannot reach the user's clipboard directly, so it asks the terminal to do it with OSC 52 —
    // which is why copying out of a remote harness tab depends on this handler existing.
    it('puts a harness OSC 52 clipboard write on the system clipboard', () => {
      render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
      const handled = capturedOscHandlers.get(52)?.(`c;${btoa('copied from a remote harness')}`);
      expect(handled).toBe(true);
      expect(writeText).toHaveBeenCalledWith('copied from a remote harness');
    });

    it('answers an OSC 52 clipboard read request with nothing', () => {
      render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
      expect(capturedOscHandlers.get(52)?.('c;?')).toBe(true);
      expect(writeText).not.toHaveBeenCalled();
    });

    it('leaves the copy chord to an open picker rather than claiming it', () => {
      render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" taskPickerOpen />);
      selection = 'selected harness output';
      expect(capturedKeyHandler!(makeKeyEvent({ ctrlKey: true, shiftKey: true, key: 'C' }))).toBe(false);
      expect(writeText).not.toHaveBeenCalled();
    });

    describe('the Shift+drag selection layer', () => {
      function holdSelection(host: Element, screen: string[] = ['aa bb', 'cc dd']): void {
        screenLines = [...screen];
        shiftDrag(host, 5, 10, 45, 90);
      }

      it('freezes the screen and paints the picked run over it', () => {
        const { container } = render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
        expect(container.querySelector('.terminal-selection-overlay')).toBeNull();
        screenLines = ['aa bb', 'cc dd'];
        shiftDrag(container.querySelector('.harness-body')!, 5, 10, 45, 90);
        const overlay = container.querySelector('.terminal-selection-overlay');
        expect(overlay).not.toBeNull();
        expect(overlay!.querySelectorAll('.editor-sel').length).toBeGreaterThan(0);
      });

      it('copies the layer selection on the copy chord and releases it', () => {
        const { container } = render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
        holdSelection(container.querySelector('.harness-body')!);
        act(() => {
          expect(capturedKeyHandler!(makeKeyEvent({ ctrlKey: true, shiftKey: true, key: 'C' }))).toBe(false);
        });
        expect(writeText).toHaveBeenCalledWith('aa bb\ncc dd');
        expect(container.querySelector('.terminal-selection-overlay')).toBeNull();
      });

      it('lets the copy chord reach the harness after a drag through the blank region', () => {
        const { container } = render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
        const host = container.querySelector('.harness-body')!;
        screenLines = ['aa bb', 'cc dd'];
        // Rows 15 to 17 of the hand-laid grid lie in the popped/trailing blank area, so the pick
        // resolves to no text and the chord stays out of the layer's hands.
        shiftDrag(host, 300, 300, 400, 340);
        expect(capturedKeyHandler!(makeKeyEvent({ ctrlKey: true, shiftKey: true, key: 'C' }))).toBe(true);
        expect(writeText).not.toHaveBeenCalled();
      });

      it('keeps the harness answered by the layer on a right-click that lands on the overlay', () => {
        const domSelection = vi.spyOn(globalThis, 'getSelection').mockReturnValue(null);
        const { container } = render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
        try {
          const host = container.querySelector('.harness-body')!;
          holdSelection(host);
          const overlay = container.querySelector('.terminal-selection-overlay')!;
          expect(terminalSelectionText(overlay)).toBe('aa bb\ncc dd');
        } finally {
          domSelection.mockRestore();
        }
      });

      it('lets Escape reach the harness when nothing is selected', () => {
        render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
        expect(capturedKeyHandler!(makeKeyEvent({ key: 'Escape' }))).toBe(true);
      });

      it('lets typing reach the harness while a selection is held', () => {
        const { container } = render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
        holdSelection(container.querySelector('.harness-body')!);
        expect(capturedKeyHandler!(makeKeyEvent({ key: 'x' }))).toBe(true);
      });

      it('keeps the held pick exactly what it was when the harness keeps drawing', () => {
        const { container } = render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
        holdSelection(container.querySelector('.harness-body')!);
        screenLines = ['totally different output', 'now'];
        expect(capturedKeyHandler!(makeKeyEvent({ ctrlKey: true, shiftKey: true, key: 'C' }))).toBe(false);
        expect(writeText).toHaveBeenCalledWith('aa bb\ncc dd');
      });

      it('copies a pick made through the live layer after a re-render of the surface', () => {
        // A re-render rebuilds the hook's return and the effect closure holds the first render's
        // object; reading the current selection through a ref is what keeps this pick reachable.
        const { container, rerender } = render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
        rerender(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
        holdSelection(container.querySelector('.harness-body')!);
        expect(capturedKeyHandler!(makeKeyEvent({ ctrlKey: true, shiftKey: true, key: 'C' }))).toBe(false);
        expect(writeText).toHaveBeenCalledWith('aa bb\ncc dd');
      });

      it('is consumed when a plain click clears it, so the harness sees no click', () => {
        const { container } = render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
        holdSelection(container.querySelector('.harness-body')!);
        const down = createEvent.pointerDown(container.querySelector('.harness-body')!, { clientX: 10, clientY: 10 });
        const preventDefault = vi.spyOn(down, 'preventDefault');
        const stopPropagation = vi.spyOn(down, 'stopPropagation');
        fireEvent(container.querySelector('.harness-body')!, down);
        expect(preventDefault).toHaveBeenCalledOnce();
        expect(stopPropagation).toHaveBeenCalledOnce();
        expect(container.querySelector('.terminal-selection-overlay')).toBeNull();
      });

      it('clears when the harness exits', () => {
        const { container, rerender } = render(
          <HarnessTab harness={makeHarness()} client={mockClient} label="claude" />,
        );
        holdSelection(container.querySelector('.harness-body')!);
        rerender(<HarnessTab harness={makeHarness({ status: 'exited' })} client={mockClient} label="claude" />);
        expect(container.querySelector('.terminal-selection-overlay')).toBeNull();
      });

      it('clears when the surface goes inactive', () => {
        const { container, rerender } = render(
          <HarnessTab harness={makeHarness()} client={mockClient} label="claude" active />,
        );
        holdSelection(container.querySelector('.harness-body')!);
        rerender(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" active={false} />);
        expect(container.querySelector('.terminal-selection-overlay')).toBeNull();
      });

      it('clears on a container resize', () => {
        const { container } = render(<HarnessTab harness={makeHarness()} client={mockClient} label="claude" />);
        holdSelection(container.querySelector('.harness-body')!);
        expect(container.querySelector('.terminal-selection-overlay')).not.toBeNull();
        act(() => { replayResize(); });
        expect(container.querySelector('.terminal-selection-overlay')).toBeNull();
      });
    });
  });

  describe('as a file-navigator drop target', () => {
    it('marks the terminal body with its own PTY id', () => {
      const { container } = render(
        <HarnessTab harness={makeHarness({ ptyId: 'pty-drop' })} client={mockClient} label="claude" />,
      );
      expect(container.querySelector('.harness-body')).toHaveAttribute('data-harness-drop', 'pty-drop');
    });

    it('registers a drop handle under its PTY id', () => {
      render(<HarnessTab harness={makeHarness({ ptyId: 'pty-drop' })} client={mockClient} label="claude" />);
      expect(harnessDropHandle('pty-drop')).toBeDefined();
    });

    it('types a dropped path into the PTY and focuses the terminal', () => {
      render(<HarnessTab harness={makeHarness({ ptyId: 'pty-drop' })} client={mockClient} label="claude" />);
      vi.mocked(mockClient.send as ReturnType<typeof vi.fn>).mockClear();
      capturedFocus.mockClear();

      harnessDropHandle('pty-drop')!.insertAtCaret('src/index.ts docs/notes.md');

      expect(vi.mocked(mockClient.send as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith({
        method: 'ptyInput',
        params: { id: 'pty-drop', data: 'src/index.ts docs/notes.md' },
      });
      expect(capturedFocus).toHaveBeenCalledOnce();
    });

    it('unregisters its handle when the tab unmounts', () => {
      const { unmount } = render(
        <HarnessTab harness={makeHarness({ ptyId: 'pty-gone' })} client={mockClient} label="claude" />,
      );

      unmount();

      expect(harnessDropHandle('pty-gone')).toBeUndefined();
    });

    it('marks nothing and registers nothing while provisioning, with no PTY to write to', () => {
      const { container } = render(
        <HarnessTab harness={makeHarness({ status: 'provisioning', ptyId: '' })} client={mockClient} label="claude" />,
      );
      expect(container.querySelector('.harness-body')).not.toHaveAttribute('data-harness-drop');
      expect(harnessDropHandle('')).toBeUndefined();
    });
  });
});
