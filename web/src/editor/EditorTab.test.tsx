import React, { createRef, forwardRef, useMemo, useRef } from 'react';
import { render, screen, waitFor, fireEvent, createEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { EditorView, TabView } from '@shared/protocol';
import { contentHash, SAVE_CONFLICT_CODE, SAVE_CONFLICT_ERROR } from '@shared/editor/save-conflict';
import { EditorTab } from './EditorTab';
import { editorDropHandle } from '../shared/drop-registry';
import type { KeyLike } from './keys';
import type { useEditorPlugins, PluginReport } from './plugins/useEditorPlugins';
import { createEditorPluginHost, type EditorPluginHost } from './plugins/host';
import type { BoundBinding } from './plugins/api';

type EditorPluginsModule = { useEditorPlugins: typeof useEditorPlugins };
import type { DirtyTabHandle } from '../shared/tab/handles';
import type { JanusClient, RequestResult } from '../shared/ws/ws';

// A disabled plugin stops claiming its chords (plugins/host.ts filters them out of `bindings()`),
// which is the only way a yielded chord goes unclaimed. Flipping this flag simulates that without
// mocking the registry, which would disable the real plugins every other test here drives.
const mocks = vi.hoisted(() => ({ pluginsDisabled: { value: false } }));

vi.mock('./plugins/useEditorPlugins', async (importOriginal) => {
  const actual = await importOriginal<EditorPluginsModule>();
  return {
    ...actual,
    useEditorPlugins: (...args: Parameters<typeof actual.useEditorPlugins>) => {
      const handle = actual.useEditorPlugins(...args);
      return (event: KeyLike) => (mocks.pluginsDisabled.value ? false : handle(event));
    },
  };
});

function makeView(overrides: Partial<EditorView> = {}): EditorView {
  return { name: 'notes.txt', path: '/home/user/notes.txt', size: '12 B', url: '/open/1', ...overrides };
}

function makeTab(overrides: Partial<TabView> = {}): TabView {
  return {
    label: 'notes', number: 1, dotColor: '#fff', group: 1, groupColor: '#fff', busy: false, hasUnread: false,
    cwd: '/repo', connections: [], schedule: [], bufferLines: [], cmdHistory: [], commandQueue: [],
    view: 'editor', editor: makeView(), ...overrides,
  } as TabView;
}

function makeClient(saveResult?: RequestResult<unknown>) {
  const saveFile = vi.fn().mockResolvedValue(saveResult ?? { ok: true, value: null });
  // The editor debounces a draft sync ~500ms after an edit; under load that timer can fire before
  // the test unmounts, so the mock must acknowledge editorSync when it runs.
  const editorSync = vi.fn().mockResolvedValue({ ok: true, value: 'ok' });
  const onConnectionStatus = vi.fn(() => () => {});
  // useEditorSuggest fetches the persona list on mount and fires editorSuggest queries via the
  // same generic request(); default to no personas and no hunks so the suggestion surface is
  // inert unless a test opts in.
  const request = vi.fn().mockResolvedValue({ ok: true, value: { names: [], hunks: [] } });
  const send = vi.fn();
  // The tab's load and watched reload both go through the client now. Mirror the real method's
  // shape — fetch, throw on a non-ok response, return the body — so the cases below keep driving
  // the read by stubbing global `fetch`.
  const readFile = vi.fn(async (url: string) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.text();
  });
  const renameEditorFile = vi.fn();
  const commitEditorFile = vi.fn();
  return { client: { saveFile, editorSync, onConnectionStatus, connectionStatus: 'connected', request, send, readFile, renameEditorFile, commitEditorFile } as unknown as JanusClient, saveFile, request, send, renameEditorFile, commitEditorFile };
}

// The tab now requires its session host and report queue to be injected. Reproduce the old
// standalone fallback here so existing fixtures keep working without threading the host through
// every render; one focused case below renders EditorTab directly to prove injection is honored.
const TestEditorTab = forwardRef<
  DirtyTabHandle,
  Omit<React.ComponentPropsWithoutRef<typeof EditorTab>, 'pluginHost' | 'pluginReports'>
>(function TestEditorTab(props, ref) {
  const pluginHost = useMemo(() => createEditorPluginHost(() => {}), []);
  const pluginReports = useRef<PluginReport[]>([]).current;
  return <EditorTab {...props} ref={ref} pluginHost={pluginHost} pluginReports={pluginReports} />;
});

async function renderLoaded(client: JanusClient, view = makeView(), tab = makeTab({ editor: view })) {
  const result = render(<TestEditorTab editor={view} tab={tab} client={client} active />);
  await waitFor(() => expect(screen.getByText('line one')).toBeInTheDocument());
  return result;
}

// Every fetch in these tests loads the same text, so an ordinary save is conditional on its hash.
const LOADED_HASH = contentHash('line one\nline two');
const textarea = () => screen.getByLabelText('Edit notes.txt');

const textareaFor = (name: string) => screen.getByLabelText(`Edit ${name}`) as unknown as HTMLTextAreaElement;

async function waitForContainerChild<T extends HTMLElement>(container: HTMLElement, selector: string): Promise<T> {
  return await waitFor(() => {
    const element = container.querySelector<T>(selector);
    expect(element).not.toBeNull();
    return element!;
  });
}

const nameText = (container: HTMLElement) => container.querySelector('.editor-name')?.textContent ?? '';

// The end-of-line caret span carries a zero-width space so the browser gives it a line box height
// (render.tsx); strip it before comparing textContent against plain expected text.
const queryRowText = (container: HTMLElement) => (container.querySelector(':scope .editor-row-query .editor-content')?.textContent ?? '').replaceAll('\u{200B}', '');

const currentGutter = (container: HTMLElement) => container.querySelector(':scope .editor-row-current .editor-gutter')?.textContent;

function stubTenLines() {
  const text = Array.from({ length: 10 }, (_, index) => `row ${index + 1}`).join('\n');
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, text: () => Promise.resolve(text) } as unknown as Response));
}

const hasEnabledSaveButton =(container: HTMLElement) => !container.querySelector<HTMLButtonElement>('.editor-save-button')!.disabled;
const hasDirtyDot = hasEnabledSaveButton;

// The caret renders as an empty span sitting inline at its column (render.tsx), so where it sits in
// the buffer reads back as the text preceding it on its own row — no reaching into editor state.
function textBeforeCaret(container: HTMLElement): string {
  const caret = container.querySelector(':scope .editor-row:not(.editor-row-query) .editor-caret');
  const row = caret?.closest('.editor-content');
  if (!caret || !row) return '';
  let before = '';
  for (const node of row.childNodes) {
    if (node === caret) break;
    before += node.textContent ?? '';
  }
  return before;
}

// `Promise.withResolvers` (ES2024) predates this project's `lib` target; a small typed shim keeps
// the tests off the disallowed "extract resolver from `new Promise()`" pattern regardless.
function withResolvers<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  const state = { resolve: undefined as unknown as (value: T) => void };
  const promise = new Promise<T>((resolve) => { state.resolve = resolve; });
  return { promise, resolve: state.resolve };
}

function type(text: string) {
  const element = textarea() as HTMLTextAreaElement;
  element.value = text;
  fireEvent.input(element);
}

// A paste arrives as its own event carrying the clipboard, not as text the textarea already holds —
// which is the whole point of the handler under test. The event is returned so a case can check
// that the default (writing into the textarea) was cancelled.
function paste(text: string) {
  const event = createEvent.paste(textarea(), { clipboardData: { getData: () => text } });
  fireEvent(textarea(), event);
  return event;
}

beforeEach(() => {
  mocks.pluginsDisabled.value = false;
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: true,
    text: () => Promise.resolve('line one\nline two'),
  } as unknown as Response));
});

describe('EditorTab', () => {
  it('renders the metadata header and a numbered gutter from fetched content', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);
    expect(nameText(container)).toBe('notes.txt');
    expect(screen.getByText('12 B')).toBeInTheDocument();
    expect(screen.getByText('/home/user/notes.txt')).toBeInTheDocument();
    const gutters = [...container.querySelectorAll('.editor-gutter')].map((g) => g.textContent);
    expect(gutters).toEqual(['1', '2']);
    expect(screen.getByText('line two')).toBeInTheDocument();
  });

  it('auto-focuses the textarea once the file has loaded', async () => {
    const { client } = makeClient();
    await renderLoaded(client);
    await waitFor(() => expect(document.activeElement).toBe(textarea()));
  });

  it('a new-file tab opens its name already focused for renaming in the metadata row', async () => {
    const { client } = makeClient();
    const view = makeView({ name: 'untitled.md', path: '/home/user/untitled.md', newFile: true, size: 'unknown' });
    const { container } = render(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active />);
    const input = await waitForContainerChild<HTMLInputElement>(container, '.editor-name-input');
    expect(input).toBe(document.activeElement);
    expect(input.value).toBe('untitled.md');
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe('untitled.md'.length);
    expect(textareaFor('untitled.md')).not.toBe(document.activeElement);
  });

  it('accepting the new name in the metadata row sends renameEditorFile and returns focus to the buffer', async () => {
    const { client, renameEditorFile } = makeClient();
    const view = makeView({ name: 'untitled.md', path: '/home/user/untitled.md', newFile: true, size: 'unknown' });
    const { container } = render(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active />);
    const input = await waitForContainerChild<HTMLInputElement>(container, '.editor-name-input');
    fireEvent.change(input, { target: { value: 'plan.md' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(renameEditorFile).toHaveBeenCalledWith('/open/1', 'plan.md');
    await waitFor(() => expect(document.activeElement).toBe(textareaFor('untitled.md')));
  });

  it('accepting a new name with Return leaves the cursor on line 1 without typing a line break', async () => {
    const { client } = makeClient();
    const view = makeView({ name: 'untitled.md', path: '/home/user/untitled.md', newFile: true, size: 'unknown' });
    const { container } = render(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active />);
    const rows = () => [...container.querySelectorAll(':scope .editor-row .editor-content')].map((n) => n.textContent);
    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    const before = rows();
    const input = await waitForContainerChild<HTMLInputElement>(container, '.editor-name-input');
    fireEvent.change(input, { target: { value: 'plan.md' } });

    const notPrevented = fireEvent.keyDown(input, { key: 'Enter' });

    expect(notPrevented).toBe(false);
    await waitFor(() => expect(document.activeElement).toBe(textareaFor('untitled.md')));
    expect(rows()).toEqual(before);
    expect(container.querySelector(':scope .editor-row-current .editor-gutter')?.textContent).toBe('1');
  });

  it('escape in the metadata row keeps the default name and returns focus to the buffer', async () => {
    const { client, renameEditorFile } = makeClient();
    const view = makeView({ name: 'untitled.md', path: '/home/user/untitled.md', newFile: true, size: 'unknown' });
    const { container } = render(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active />);
    const input = await waitForContainerChild<HTMLInputElement>(container, '.editor-name-input');
    fireEvent.change(input, { target: { value: 'typed.md' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(renameEditorFile).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(textareaFor('untitled.md')));
    await waitFor(() => expect(container.querySelector('.editor-name-input')).toBeNull());
    expect(container.querySelector('.editor-name')?.textContent).toBe('untitled.md');
  });

  it('starts the cursor on the first line when opened without a target line', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);
    const current = container.querySelector(':scope .editor-row-current .editor-content');
    expect(current?.textContent).toBe('line one');
  });

  it('enables the save button after an edit and disables it on a successful save', async () => {
    const { client, saveFile } = makeClient();
    const { container } = await renderLoaded(client);
    expect(hasEnabledSaveButton(container)).toBe(false);
    type('x');
    await waitFor(() => expect(hasEnabledSaveButton(container)).toBe(true));
    fireEvent.keyDown(textarea(), { key: 's', metaKey: true });
    await waitFor(() => expect(hasEnabledSaveButton(container)).toBe(false));
    expect(saveFile).toHaveBeenCalledWith('/open/1', 'xline one\nline two', LOADED_HASH);
    expect(screen.getByText('Saved')).toBeInTheDocument();
  });

  it('saves the buffer when the dirty metadata button is clicked', async () => {
    const { client, saveFile } = makeClient();
    const { container } = await renderLoaded(client);
    type('x');
    const button = await waitFor(() => {
      const candidate = container.querySelector<HTMLButtonElement>('.editor-save-button');
      expect(candidate).toBeEnabled();
      return candidate!;
    });
    fireEvent.click(button);
    await waitFor(() => expect(saveFile).toHaveBeenCalledWith('/open/1', 'xline one\nline two', LOADED_HASH));
    await waitFor(() => expect(button).toBeDisabled());
  });

  it('preserves unsaved content and saves it to the renamed file', async () => {
    const { client, saveFile } = makeClient();
    const view = makeView();
    const { container, rerender } = await renderLoaded(client, view);
    type('draft ');
    await waitFor(() => expect(hasDirtyDot(container)).toBe(true));

    const renamed = makeView({ name: 'renamed.txt', path: '/home/user/renamed.txt', url: '/open/2' });
    rerender(<TestEditorTab editor={renamed} tab={makeTab({ editor: renamed })} client={client} active />);

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(container.querySelector('.editor-content')?.textContent).toBe('draft line one');
    expect(hasDirtyDot(container)).toBe(true);

    fireEvent.keyDown(screen.getByLabelText('Edit renamed.txt'), { key: 's', metaKey: true });
    await waitFor(() => {
      expect(saveFile).toHaveBeenCalledWith('/open/2', 'draft line one\nline two', LOADED_HASH);
      expect(hasDirtyDot(container)).toBe(false);
    });
  });

  it('shows the server error when a save fails', async () => {
    const { client } = makeClient({ ok: false, error: 'EACCES: permission denied' });
    const { container } = await renderLoaded(client);
    type('x');
    fireEvent.keyDown(textarea(), { key: 's', metaKey: true });
    await waitFor(() => expect(screen.getByText('EACCES: permission denied')).toBeInTheDocument());
    expect(hasDirtyDot(container)).toBe(true);
  });

  it('shows a load error when the fetch fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('boom')));
    const { client } = makeClient();
    render(<TestEditorTab editor={makeView()} tab={makeTab()} client={client} active />);
    await waitFor(() => expect(screen.getByText('Failed to load notes.txt')).toBeInTheDocument());
  });

  it('opens a not-yet-created file on an empty buffer instead of reporting a failed load', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404, text: () => Promise.resolve('') } as unknown as Response));
    const { client } = makeClient();
    const view = makeView({ name: 'untitled.md', path: '/repo/untitled.md', size: 'unknown', newFile: true });
    const { container } = render(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active />);

    await waitFor(() => expect(container.querySelectorAll('.editor-gutter')).toHaveLength(1));
    expect(screen.queryByText('Failed to load untitled.md')).not.toBeInTheDocument();
    expect(container.querySelector('.editor-error')).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('typing inserts at the cursor and Enter splits the line', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);
    fireEvent.keyDown(textarea(), { key: 'Enter' });
    await waitFor(() => expect(container.querySelectorAll('.editor-gutter')).toHaveLength(3));
  });

  it('scrolls the caret into view when the cursor moves', async () => {
    const { client } = makeClient();
    await renderLoaded(client);
    const scrollMock = Element.prototype.scrollIntoView as ReturnType<typeof vi.fn>;
    scrollMock.mockClear();
    type('x');
    await waitFor(() => expect(scrollMock).toHaveBeenCalledWith({ block: 'nearest' }));
  });

  it('does not re-scroll the caret into view on reactivation when the cursor has not moved', async () => {
    const { client } = makeClient();
    const view = makeView();
    const { rerender } = await renderLoaded(client, view);
    const scrollMock = Element.prototype.scrollIntoView as ReturnType<typeof vi.fn>;

    rerender(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active={false} />);
    scrollMock.mockClear();
    rerender(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active />);

    expect(scrollMock).not.toHaveBeenCalled();
  });

  // A hidden tab body has no layout, so the browser throws its scroll offset away; `hide` below is
  // that reset, which jsdom has no way to perform on its own.
  it('restores the scroll position when a hidden editor tab comes back on screen', async () => {
    const { client } = makeClient();
    const view = makeView();
    const { container, rerender } = await renderLoaded(client, view);
    const body = container.querySelector('.editor-body') as HTMLElement;
    body.scrollTop = 240;
    fireEvent.scroll(body);

    rerender(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active={false} visible={false} />);
    body.scrollTop = 0;
    rerender(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active visible />);

    expect(body.scrollTop).toBe(240);
  });

  it('leaves the caret on the line and column it had before the tab was hidden', async () => {
    const { client } = makeClient();
    const view = makeView();
    const { container, rerender } = await renderLoaded(client, view);
    fireEvent.keyDown(textarea(), { key: 'ArrowRight' });
    fireEvent.keyDown(textarea(), { key: 'ArrowRight' });

    rerender(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active={false} visible={false} />);
    rerender(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active visible />);

    expect(container.querySelector(':scope .editor-row-current .editor-content')?.textContent).toBe('line one');
    expect(textBeforeCaret(container)).toBe('li');
  });

  it('refocuses without letting the browser scroll the off-screen textarea into view', async () => {
    const { client } = makeClient();
    const view = makeView();
    const { rerender } = await renderLoaded(client, view);
    const focusSpy = vi.spyOn(textarea(), 'focus');

    rerender(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active={false} visible={false} />);
    rerender(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active visible />);

    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
    focusSpy.mockRestore();
  });

  it('places the cursor on the given (1-based) line when opened with a target line', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client, makeView({ line: 2 }));
    const gutter = container.querySelector('.editor-row-current')?.querySelector('.editor-gutter');
    expect(gutter?.textContent).toBe('2');
  });

  it('moves the cursor of an already-loaded tab when the file is opened again with a line', async () => {
    const { client } = makeClient();
    stubTenLines();
    const view = makeView({ line: 5 });
    const { container, rerender } = render(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active />);
    await waitFor(() => expect(currentGutter(container)).toBe('5'));
    fireEvent.mouseDown(container.querySelector(':scope .editor-row .editor-content')!, { clientX: 0, clientY: 0, detail: 1 });
    expect(currentGutter(container)).toBe('1');

    const scrollMock = Element.prototype.scrollIntoView as ReturnType<typeof vi.fn>;
    scrollMock.mockClear();
    const reopened = { ...view, line: 8, lineRequest: 1 };
    rerender(<TestEditorTab editor={reopened} tab={makeTab({ editor: reopened })} client={client} active />);

    await waitFor(() => expect(currentGutter(container)).toBe('8'));
    expect(container.querySelector(':scope .editor-row-current .editor-content')?.textContent).toBe('row 8');
    expect(scrollMock).toHaveBeenCalledWith({ block: 'center' });
  });

  it('moves the cursor again when the same line is requested a second time', async () => {
    const { client } = makeClient();
    stubTenLines();
    const view = makeView({ line: 8, lineRequest: 1 });
    const { container, rerender } = render(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active />);
    await waitFor(() => expect(currentGutter(container)).toBe('8'));
    fireEvent.mouseDown(container.querySelector(':scope .editor-row .editor-content')!, { clientX: 0, clientY: 0, detail: 1 });
    expect(currentGutter(container)).toBe('1');

    const reopened = { ...view, lineRequest: 2 };
    rerender(<TestEditorTab editor={reopened} tab={makeTab({ editor: reopened })} client={client} active />);

    await waitFor(() => expect(currentGutter(container)).toBe('8'));
  });

  it('leaves a reused editor\'s caret alone when it is reopened without a line', async () => {
    const { client } = makeClient();
    stubTenLines();
    const view = makeView({ line: 5 });
    const { container, rerender } = render(
      <TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active />,
    );
    await waitFor(() => expect(currentGutter(container)).toBe('5'));
    fireEvent.mouseDown(container.querySelector(':scope .editor-row .editor-content')!, { clientX: 0, clientY: 0, detail: 1 });
    expect(currentGutter(container)).toBe('1');

    const reopened = { ...view };
    rerender(<TestEditorTab editor={reopened} tab={makeTab({ editor: reopened })} client={client} active />);

    await waitFor(() => expect(currentGutter(container)).toBe('1'));
    expect(container.querySelector(':scope .editor-row-current .editor-content')?.textContent).toBe('row 1');
  });

  it('renders a caret span in the active editor', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);
    expect(container.querySelector('.editor-caret')).toBeInTheDocument();
  });

  it('renders a caret span on an empty document', async () => {
    const { client } = makeClient();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      text: () => Promise.resolve(''),
    } as unknown as Response));
    const { container } = render(<TestEditorTab editor={makeView()} tab={makeTab()} client={client} active />);
    await waitFor(() => expect(container.querySelectorAll('.editor-gutter')).toHaveLength(1));
    expect(container.querySelector('.editor-caret')).toBeInTheDocument();
  });

  it('does not render a caret span when the editor is inactive', async () => {
    const { client } = makeClient();
    const view = makeView();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      text: () => Promise.resolve('line one\nline two'),
    } as unknown as Response));
    const { container } = render(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active={false} />);
    await waitFor(() => expect(container.querySelector('.editor-caret')).toBeNull());
  });

  it('renders the caret only on the cursor line, not on other lines', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);
    const currentRow = container.querySelector('.editor-row-current');
    const otherRows = container.querySelectorAll('.editor-row:not(.editor-row-current)');
    expect(currentRow?.querySelector('.editor-caret')).toBeInTheDocument();
    for (const row of otherRows) {
      expect(row.querySelector('.editor-caret')).toBeNull();
    }
  });

  it('exposes isDirty() returning false after load and true after edit', async () => {
    const { client } = makeClient();
    const ref = createRef<DirtyTabHandle>();
    render(<TestEditorTab editor={makeView()} tab={makeTab()} client={client} active ref={ref} />);
    await waitFor(() => expect(screen.getByText('line one')).toBeInTheDocument());
    expect(ref.current?.isDirty()).toBe(false);
    type('x');
    await waitFor(() => expect(ref.current?.isDirty()).toBe(true));
  });

  it('exposes save() that calls saveFile and marks clean', async () => {
    const { client, saveFile } = makeClient();
    const ref = createRef<DirtyTabHandle>();
    render(<TestEditorTab editor={makeView()} tab={makeTab()} client={client} active ref={ref} />);
    await waitFor(() => expect(screen.getByText('line one')).toBeInTheDocument());
    type('x');
    await waitFor(() => expect(ref.current?.isDirty()).toBe(true));
    await act(async () => { await ref.current?.save(); });
    expect(saveFile).toHaveBeenCalledWith('/open/1', 'xline one\nline two', expect.any(String));
    await waitFor(() => expect(ref.current?.isDirty()).toBe(false));
  });

  it('keeps the textarea focused when clicking empty space in the editor body', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);
    const textareaEl = textarea();
    textareaEl.focus();
    expect(textareaEl).toHaveFocus();
    const body = container.querySelector('.editor-body') as HTMLElement;
    fireEvent.mouseDown(body);
    expect(textareaEl).toHaveFocus();
  });

  it('ArrowDown resolves to a visual row via DOM geometry when layout is available', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);
    const rows = container.querySelectorAll('.editor-row');
    const secondContent = rows[1].querySelector('.editor-content')!;
    const secondText = secondContent.firstChild!.firstChild!;
    const caret = container.querySelector('.editor-caret')!;

    vi.spyOn(caret, 'getBoundingClientRect').mockReturnValue(
      { top: 0, bottom: 14, left: 3, right: 3, width: 0, height: 14, x: 3, y: 0, toJSON: () => ({}) },
    );
    (document as unknown as { elementFromPoint: (x: number, y: number) => Element | null }).elementFromPoint =
      vi.fn().mockReturnValue(secondContent as Element);
    (document as unknown as { caretPositionFromPoint: (x: number, y: number) => { offsetNode: Node; offset: number } }).caretPositionFromPoint =
      vi.fn().mockReturnValue({ offsetNode: secondText, offset: 3 });

    fireEvent.keyDown(textarea(), { key: 'ArrowDown' });

    await waitFor(() => {
      const current = container.querySelector(':scope .editor-row-current .editor-content');
      expect(current?.textContent).toBe('line two');
    });

    vi.restoreAllMocks();
    delete (document as unknown as { elementFromPoint?: unknown }).elementFromPoint;
    delete (document as unknown as { caretPositionFromPoint?: unknown }).caretPositionFromPoint;
  });

  it('ArrowDown at the bottom edge scrolls one screen row instead of crossing a whole buffer line', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);
    const body = container.querySelector('.editor-body') as HTMLElement;
    const firstContent = container.querySelector(':scope .editor-row .editor-content')!;
    const firstText = firstContent.lastChild!.firstChild!;
    const caret = container.querySelector('.editor-caret')!;

    // A two-row-tall viewport with the caret on its last row, so the row it would move onto is not
    // painted until the body scrolls. The caret's box tracks scrollTop, as it does in a browser.
    vi.spyOn(body, 'getBoundingClientRect').mockReturnValue(
      { top: 0, bottom: 28, left: 0, right: 80, width: 80, height: 28, x: 0, y: 0, toJSON: () => ({}) },
    );
    vi.spyOn(caret, 'getBoundingClientRect').mockImplementation(() => (
      { top: 14 - body.scrollTop, bottom: 28 - body.scrollTop, left: 3, right: 3, width: 0, height: 14, x: 3, y: 14 - body.scrollTop, toJSON: () => ({}) }
    ));
    // The revealed row is a wrapped continuation of the same buffer line, so the visual hit stays
    // on line one — a fall back to logical movement would land on line two instead.
    (document as unknown as { elementFromPoint: (x: number, y: number) => Element | null }).elementFromPoint =
      vi.fn().mockReturnValue(firstContent as Element);
    (document as unknown as { caretPositionFromPoint: (x: number, y: number) => { offsetNode: Node; offset: number } }).caretPositionFromPoint =
      vi.fn().mockReturnValue({ offsetNode: firstText, offset: 5 });

    fireEvent.keyDown(textarea(), { key: 'ArrowDown' });

    await waitFor(() => {
      const current = container.querySelector(':scope .editor-row-current .editor-content');
      expect(current?.textContent).toBe('line one');
    });
    expect(body.scrollTop).toBe(14);

    vi.restoreAllMocks();
    delete (document as unknown as { elementFromPoint?: unknown }).elementFromPoint;
    delete (document as unknown as { caretPositionFromPoint?: unknown }).caretPositionFromPoint;
  });

  it('ArrowDown scrolls when the row below is painted only as a sliver at the bottom edge', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);
    const body = container.querySelector('.editor-body') as HTMLElement;
    const firstContent = container.querySelector(':scope .editor-row .editor-content')!;
    const firstText = firstContent.lastChild!.firstChild!;
    const caret = container.querySelector('.editor-caret')!;

    // The caret sits a row above the bottom border, so the row it would move onto is painted as an
    // eight-pixel sliver: the probe point falls inside the body but against its border, where a
    // browser resolves no row at all. The body has to scroll before the press can be resolved.
    vi.spyOn(body, 'getBoundingClientRect').mockReturnValue(
      { top: 0, bottom: 28, left: 0, right: 80, width: 80, height: 28, x: 0, y: 0, toJSON: () => ({}) },
    );
    vi.spyOn(caret, 'getBoundingClientRect').mockImplementation(() => (
      { top: 6 - body.scrollTop, bottom: 20 - body.scrollTop, left: 3, right: 3, width: 0, height: 14, x: 3, y: 6 - body.scrollTop, toJSON: () => ({}) }
    ));
    (document as unknown as { elementFromPoint: (x: number, y: number) => Element | null }).elementFromPoint =
      vi.fn().mockReturnValue(firstContent as Element);
    (document as unknown as { caretPositionFromPoint: (x: number, y: number) => { offsetNode: Node; offset: number } }).caretPositionFromPoint =
      vi.fn().mockReturnValue({ offsetNode: firstText, offset: 5 });

    fireEvent.keyDown(textarea(), { key: 'ArrowDown' });

    await waitFor(() => {
      const current = container.querySelector(':scope .editor-row-current .editor-content');
      expect(current?.textContent).toBe('line one');
    });
    expect(body.scrollTop).toBe(14);

    vi.restoreAllMocks();
    delete (document as unknown as { elementFromPoint?: unknown }).elementFromPoint;
    delete (document as unknown as { caretPositionFromPoint?: unknown }).caretPositionFromPoint;
  });

  // The geometry the editor really has, which jsdom has none of: a 40px scrollport of 24px screen
  // rows, and a caret that is a 14px inline box centred in whichever row it sits on. `elementFromPoint`
  // answers the probe and, as a browser would, the caret moves down one row once it has.
  function mockScreenRows(body: HTMLElement, caretTop: number, hit: Element) {
    const flat = { left: 0, right: 80, width: 80, toJSON: () => ({}) };
    const computed = globalThis.getComputedStyle;
    vi.spyOn(globalThis, 'getComputedStyle').mockImplementation((element, pseudo) => (
      element === body ? { lineHeight: '24px' } as CSSStyleDeclaration : computed(element, pseudo)
    ));
    const moved = { down: false };
    const top = () => caretTop - body.scrollTop + (moved.down ? 24 : 0);
    const caretRow = () => ({ top: top() - 5, bottom: top() + 19 });
    const rectFor = (element: Element): DOMRect => {
      if (element === body) return { ...flat, top: 0, bottom: 40, height: 40, x: 0, y: 0 } as DOMRect;
      if (!element.classList.contains('editor-caret')) return { ...flat, top: 0, bottom: 0, height: 0, x: 0, y: 0 } as DOMRect;
      return { ...flat, top: top(), bottom: top() + 14, height: 14, x: 0, y: top() } as DOMRect;
    };
    // Spying on the prototype rather than the caret node is what keeps the caret measurable across
    // the re-render, which replaces its span with a differently keyed one at the new column.
    // eslint-disable-next-line unicorn/no-this-outside-of-class -- the spy is only reachable as a method
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function measure(this: Element) { return rectFor(this); });
    (document as unknown as { elementFromPoint: (x: number, y: number) => Element | null }).elementFromPoint =
      vi.fn(() => { moved.down = true; return hit; });
    return caretRow;
  }

  it('keeps the whole line the caret lands on inside the view when ArrowDown scrolls the body', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);
    const body = container.querySelector('.editor-body') as HTMLElement;
    const firstContent = container.querySelector(':scope .editor-row .editor-content')!;
    const firstText = firstContent.lastChild!.firstChild!;
    // The caret's own row already hangs nine pixels below the fold, as it does whenever a scrollport
    // is not a whole number of rows tall.
    const caretRow = mockScreenRows(body, 30, firstContent);
    (document as unknown as { caretPositionFromPoint: (x: number, y: number) => { offsetNode: Node; offset: number } }).caretPositionFromPoint =
      vi.fn().mockReturnValue({ offsetNode: firstText, offset: 5 });

    fireEvent.keyDown(textarea(), { key: 'ArrowDown' });

    await waitFor(() => {
      const current = container.querySelector(':scope .editor-row-current .editor-content');
      expect(current?.textContent).toBe('line one');
    });
    // Not the caret's own box — the whole row it is on ends up inside the body.
    expect(caretRow().top).toBeGreaterThanOrEqual(0);
    expect(caretRow().bottom).toBeLessThanOrEqual(40);

    vi.restoreAllMocks();
    delete (document as unknown as { elementFromPoint?: unknown }).elementFromPoint;
    delete (document as unknown as { caretPositionFromPoint?: unknown }).caretPositionFromPoint;
  });

  it('scrolls ArrowDown at the bottom edge by a whole screen row, not by the shorter caret box', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);
    const body = container.querySelector('.editor-body') as HTMLElement;
    const firstContent = container.querySelector(':scope .editor-row .editor-content')!;
    const firstText = firstContent.lastChild!.firstChild!;
    // The caret is on the last fully painted row, its row flush against the bottom edge.
    const caretRow = mockScreenRows(body, 21, firstContent);
    (document as unknown as { caretPositionFromPoint: (x: number, y: number) => { offsetNode: Node; offset: number } }).caretPositionFromPoint =
      vi.fn().mockReturnValue({ offsetNode: firstText, offset: 5 });

    fireEvent.keyDown(textarea(), { key: 'ArrowDown' });

    await waitFor(() => {
      const current = container.querySelector(':scope .editor-row-current .editor-content');
      expect(current?.textContent).toBe('line one');
    });
    // One screen row of 24px, not the caret box's 14 — so the caret keeps its place against the
    // bottom edge and the view scrolls with it instead of falling behind by ten pixels a press.
    expect(body.scrollTop).toBe(24);
    expect(caretRow()).toEqual({ top: 16, bottom: 40 });

    vi.restoreAllMocks();
    delete (document as unknown as { elementFromPoint?: unknown }).elementFromPoint;
    delete (document as unknown as { caretPositionFromPoint?: unknown }).caretPositionFromPoint;
  });

  it('consumes Shift+ArrowLeft/Right locally instead of letting them reach the window-level tab-switch shortcut', async () => {
    const { client } = makeClient();
    await renderLoaded(client);
    const spy = vi.fn();
    globalThis.addEventListener('keydown', spy);
    fireEvent.keyDown(textarea(), { key: 'ArrowRight', shiftKey: true });
    fireEvent.keyDown(textarea(), { key: 'ArrowLeft', shiftKey: true });
    globalThis.removeEventListener('keydown', spy);
    expect(spy).not.toHaveBeenCalled();
  });

  it('Shift+ArrowRight extends the in-editor selection, like Shift+ArrowUp/Down', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);
    fireEvent.keyDown(textarea(), { key: 'ArrowRight', shiftKey: true });
    expect(container.querySelector('.editor-sel')).not.toBeNull();
    expect(container.querySelector('.editor-body')).toHaveAttribute('data-editor-selection', 'l');
  });

  it('Shift+ArrowLeft extends the in-editor selection', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);
    fireEvent.keyDown(textarea(), { key: 'ArrowRight' });
    fireEvent.keyDown(textarea(), { key: 'ArrowLeft', shiftKey: true });
    expect(container.querySelector('.editor-sel')).not.toBeNull();
  });

  it('undoes an edit with Cmd+Z', async () => {
    const { client } = makeClient();
    await renderLoaded(client);
    type('abc');
    await waitFor(() => expect(screen.getByText('abc')).toBeInTheDocument());
    fireEvent.keyDown(textarea(), { key: 'z', metaKey: true });
    await waitFor(() => expect(screen.queryByText('abc')).not.toBeInTheDocument());
  });

  it('does not cancel mouse-down on metadata text', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);
    const meta = container.querySelector('.editor-meta')!;

    expect(fireEvent.mouseDown(meta)).toBe(true);
  });

  it('renders the save and connections buttons in the same metadata row', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);
    const meta = container.querySelector('.editor-meta')!;

    expect(meta.querySelector('.editor-save-button')).not.toBeNull();
    expect(meta.querySelector('.tab-connections')).not.toBeNull();
  });

  it('uses the link icon for the metadata connections button', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);

    expect(container.querySelector(':scope .tab-connections svg')).toHaveAttribute('data-icon', 'link');
  });

  it('groups every metadata button in the right-side actions', async () => {
    const { client } = makeClient();
    const { container } = render(
      <TestEditorTab
        editor={makeView({ sync: 'synced' })}
        tab={makeTab({ editor: makeView({ sync: 'synced' }) })}
        client={client}
        active
        onSplit={() => {}}
      />,
    );
    await waitFor(() => expect(screen.getByText('line one')).toBeInTheDocument());
    const actions = container.querySelector('.editor-actions')!;

    expect(actions.querySelectorAll('button')).toHaveLength(6);
    expect(container.querySelector('.editor-meta')?.querySelectorAll(':scope > button')).toHaveLength(0);
  });

  it('renders the reveal button first in the actions group, ahead of the sync icon', async () => {
    const { client } = makeClient();
    const view = makeView({ sync: 'synced' });
    const { container } = await renderLoaded(client, view);
    const actions = container.querySelector('.editor-actions')!;
    const first = actions.querySelector('button')!;

    expect(first.className).toBe('editor-reveal-button');
    expect(first.compareDocumentPosition(actions.querySelector('.editor-sync-icon')!)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('a full press on the reveal button sends the reveal and leaves the textarea unfocused', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);
    const outside = document.createElement('button');
    document.body.append(outside);
    outside.focus();

    const button = container.querySelector('.editor-reveal-button')!;
    fireEvent.mouseDown(button);
    fireEvent.mouseUp(button);
    fireEvent.click(button);

    expect(client.send).toHaveBeenCalledWith({
      method: 'revealInFileNavigator',
      params: { label: 'notes', requestOrder: expect.any(Number) },
    });
    expect(document.activeElement).not.toBe(textarea());
    outside.remove();
  });

  it('renders a disabled reveal button for a blocked file and a full press sends nothing', async () => {
    const { client } = makeClient();
    const view = makeView({ revealBlocked: 'unsaved' });
    const { container } = await renderLoaded(client, view);
    const button = container.querySelector<HTMLButtonElement>('.editor-reveal-button')!;

    expect(button).toBeDisabled();
    fireEvent.mouseDown(button);
    fireEvent.mouseUp(button);
    fireEvent.click(button);
    expect(client.send).not.toHaveBeenCalled();
  });

  it('sends the reveal on Cmd+Shift+E, exactly as the metadata button does', async () => {
    const { client } = makeClient();
    await renderLoaded(client);

    fireEvent.keyDown(textarea(), { key: 'e', metaKey: true, shiftKey: true });

    expect(client.send).toHaveBeenCalledWith({
      method: 'revealInFileNavigator',
      params: { label: 'notes', requestOrder: expect.any(Number) },
    });
  });

  it('adds no undo step and seals no typing group on Cmd+Shift+E', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);
    const rowText = () => container.querySelector('.editor-content')?.textContent ?? '';

    type('x');
    fireEvent.keyDown(textarea(), { key: 'e', metaKey: true, shiftKey: true });
    expect(rowText()).toBe('xline one');
    type('y');
    expect(rowText()).toBe('xyline one');
    fireEvent.keyDown(textarea(), { key: 'z', metaKey: true });

    await waitFor(() => expect(screen.queryByText('xyline one')).not.toBeInTheDocument());
    expect(screen.getByText('line one')).toBeInTheDocument();
  });

  it('sends nothing on Cmd+Shift+E for a blocked file and types no e', async () => {
    const { client } = makeClient();
    const view = makeView({ revealBlocked: 'unsaved' });
    const { container } = await renderLoaded(client, view);

    fireEvent.keyDown(textarea(), { key: 'e', metaKey: true, shiftKey: true });

    expect(client.send).not.toHaveBeenCalled();
    expect(container.querySelector('.editor-content')?.textContent).toBe('line one');
  });

  it('extends the selection to the line end on Ctrl+Shift+E and sends no reveal', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);

    fireEvent.keyDown(textarea(), { key: 'e', ctrlKey: true, shiftKey: true });

    expect(container.querySelector('.editor-body')).toHaveAttribute('data-editor-selection', 'line one');
    expect(client.send).not.toHaveBeenCalled();
  });

  it('committing via the metadata icon saves first, then commits the file with a generated message', async () => {
    const { client, saveFile, commitEditorFile } = makeClient();
    const { container } = await renderLoaded(client);
    type('x');
    await waitFor(() => expect(container.querySelector('.editor-commit-button')).not.toBeNull());
    fireEvent.click(container.querySelector('.editor-commit-button')!);
    await waitFor(() => expect(commitEditorFile).toHaveBeenCalledWith('/open/1', 'sync: notes.txt'));
    expect(saveFile).toHaveBeenCalledWith('/open/1', 'xline one\nline two', expect.any(String));
  });

  it('does not render a sync status icon for an ordinary, non-synced editor tab', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);
    expect(container.querySelector('.editor-sync-icon')).toBeNull();
  });

  it('renders the provisioning sync status icon for a synced tab not yet filled in, without loading content', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { client } = makeClient();
    const view = makeView({ sync: 'provisioning' });
    const { container } = render(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active />);
    await waitFor(() => expect(container.querySelector('.editor-sync-icon--provisioning')).not.toBeNull());
    expect(container.querySelectorAll('.editor-gutter')).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('loads the real content once a provisioning synced tab transitions to synced', async () => {
    const { client } = makeClient();
    const view = makeView({ sync: 'provisioning' });
    const { container, rerender } = render(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active />);
    expect(container.querySelectorAll('.editor-gutter')).toHaveLength(0);

    const synced = { ...view, url: '/open/2', size: '12 B', sync: 'synced' as const };
    rerender(<TestEditorTab editor={synced} tab={makeTab({ editor: synced })} client={client} active />);

    await waitFor(() => expect(screen.getByText('line one')).toBeInTheDocument());
  });

  it('anchors the floating connections window below the metadata row, inside the editor body', async () => {
    const { client } = makeClient();
    const tab = makeTab({ connections: [{ text: 'reviewer (acp)', kind: 'acp' }] });
    const { container } = await renderLoaded(client, makeView(), tab);

    const body = container.querySelector('.editor-body')!;
    const meta = container.querySelector('.editor-meta')!;
    expect(body.querySelector('.status-panels')).not.toBeNull();
    expect(meta.querySelector('.status-panels')).toBeNull();
  });

  it('a plain metadata click restores focus to the textarea on mouse-up', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);
    const ta = textarea();
    ta.blur();
    const meta = container.querySelector('.editor-meta')!;

    fireEvent.mouseUp(meta);

    expect(document.activeElement).toBe(ta);
  });

  it('does not restore editor focus when metadata text is selected', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);
    const outside = document.createElement('button');
    document.body.append(outside);
    outside.focus();
    vi.spyOn(globalThis, 'getSelection').mockReturnValueOnce({
      toString: () => '/home/user/notes.txt',
    } as Selection);

    fireEvent.mouseUp(container.querySelector('.editor-meta')!);

    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it('clicking the editor body outside any line does not steal focus from the textarea', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);
    const ta = textarea();
    ta.focus();
    expect(document.activeElement).toBe(ta);
    const body = container.querySelector('.editor-body')!;
    fireEvent.mouseDown(body);
    expect(document.activeElement).toBe(ta);
  });

  it('leaves an empty-selection right-click to the shared menu, which now answers on an editor', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);
    const body = container.querySelector('.editor-body')!;
    // The editor used to cancel an empty-selection right-click outright, which meant no menu at all
    // here — not even the browser's. It no longer does: the shared menu can always offer
    // `Paste from clipboard…`, so an editor is no longer a special case.
    const emptyClick = createEvent.contextMenu(body);
    fireEvent(body, emptyClick);
    expect(emptyClick.defaultPrevented).toBe(false);

    fireEvent.keyDown(textarea(), { key: 'ArrowRight', shiftKey: true });
    const selectedClick = createEvent.contextMenu(body);
    fireEvent(body, selectedClick);
    expect(selectedClick.defaultPrevented).toBe(false);
  });

  it('a right-click on a selected line keeps the keyboard and the selection in the buffer', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);
    const body = container.querySelector<HTMLElement>('.editor-body')!;
    const line = container.querySelector('.editor-content')!;
    fireEvent.keyDown(textarea(), { key: 'ArrowRight', shiftKey: true });
    expect(body.dataset.editorSelection).toBe('l');

    const rightDown = createEvent.mouseDown(line, { button: 2 });
    fireEvent(line, rightDown);
    expect(rightDown.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(textarea());
    expect(body.dataset.editorSelection).toBe('l');

    const outside = document.createElement('input');
    document.body.append(outside);
    outside.focus();
    fireEvent.mouseDown(line, { button: 2 });
    expect(document.activeElement).toBe(textarea());
    expect(body.dataset.editorSelection).toBe('l');
    outside.remove();
  });

  it('renders hljs-* spans for a .ts file after load', async () => {
    const { client } = makeClient();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      text: () => Promise.resolve('const x = 1;'),
    } as unknown as Response));
    const view = makeView({ name: 'notes.ts' });
    const { container } = render(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active />);
    await waitFor(() => expect(container.querySelector('.hljs-keyword')).toBeInTheDocument());
  });

  it('renders no hljs-* spans for a .txt file', async () => {
    const { client } = makeClient();
    const { container } = await renderLoaded(client);
    expect(container.querySelector('[class*="hljs-"]')).toBeNull();
  });

  it('reloads clean content from disk when mtimeMs changes on an untouched buffer', async () => {
    const { client } = makeClient();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, text: () => Promise.resolve('line one\nline two') })
      .mockResolvedValueOnce({ ok: true, text: () => Promise.resolve('changed elsewhere') });
    vi.stubGlobal('fetch', fetchMock);
    const view = makeView({ mtimeMs: 1 });
    const { rerender } = await renderLoaded(client, view);

    rerender(<TestEditorTab editor={{ ...view, mtimeMs: 2 }} tab={makeTab({ editor: view })} client={client} active />);

    await waitFor(() => expect(screen.getByText('changed elsewhere')).toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('reloads content on the first mtimeMs change after a freshly-opened tab (e.g. a resync)', async () => {
    const { client } = makeClient();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, text: () => Promise.resolve('line one\nline two') })
      .mockResolvedValueOnce({ ok: true, text: () => Promise.resolve('line one') });
    vi.stubGlobal('fetch', fetchMock);
    const view = makeView({ sync: 'synced' });
    const { rerender } = await renderLoaded(client, view);

    rerender(<TestEditorTab editor={{ ...view, mtimeMs: 1 }} tab={makeTab({ editor: view })} client={client} active />);

    await waitFor(() => expect(screen.queryByText('line two')).not.toBeInTheDocument());
    expect(screen.getByText('line one')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not reload a dirty buffer when mtimeMs changes, and prompts to overwrite on save', async () => {
    const { client, saveFile } = makeClient();
    const view = makeView({ mtimeMs: 1 });
    const { container, rerender } = await renderLoaded(client, view);
    type('x');
    await waitFor(() => expect(hasDirtyDot(container)).toBe(true));

    rerender(<TestEditorTab editor={{ ...view, mtimeMs: 2 }} tab={makeTab({ editor: view })} client={client} active />);
    expect(screen.getByText('line one')).toBeInTheDocument();

    fireEvent.keyDown(textarea(), { key: 's', metaKey: true });
    await waitFor(() => expect(screen.getByText('This file changed on disk. Overwrite it with your changes?')).toBeInTheDocument());
    expect(saveFile).not.toHaveBeenCalled();
  });

  it('shows the existing prompt when a first save reports a create collision, and Cancel refocuses the dirty buffer', async () => {
    const { client } = makeClient({ ok: false, error: SAVE_CONFLICT_ERROR, code: SAVE_CONFLICT_CODE });
    const view = makeView({ newFile: true, size: 'unknown' });
    const { container } = render(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active />);
    const input = await waitForContainerChild<HTMLInputElement>(container, '.editor-name-input');
    fireEvent.keyDown(input, { key: 'Escape' });
    await waitFor(() => expect(document.activeElement).toBe(textarea()));
    type('my draft');
    await waitFor(() => expect(hasDirtyDot(container)).toBe(true));

    fireEvent.keyDown(textarea(), { key: 's', metaKey: true });

    await waitFor(() => expect(screen.getByText('This file changed on disk. Overwrite it with your changes?')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Cancel (Esc)' }));
    expect(screen.queryByText('This file changed on disk. Overwrite it with your changes?')).not.toBeInTheDocument();
    expect(hasDirtyDot(container)).toBe(true);
    expect(document.activeElement).toBe(textarea());
  });

  it('returns focus to the buffer when Cancel is clicked the moment the prompt appears', async () => {
    const { client } = makeClient({ ok: false, error: SAVE_CONFLICT_ERROR, code: SAVE_CONFLICT_CODE });
    await renderLoaded(client);
    type('x');
    fireEvent.keyDown(textarea(), { key: 's', metaKey: true });

    // `waitFor` checks again as soon as the page changes, so this click lands before any effect React
    // left for after the commit.
    await waitFor(() => { fireEvent.click(screen.getByRole('button', { name: 'Cancel (Esc)' })); });

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(textarea());
  });

  it('overwriting from the conflict dialog saves the buffer and closes the dialog', async () => {
    const { client, saveFile } = makeClient();
    const view = makeView({ mtimeMs: 1 });
    const { container, rerender } = await renderLoaded(client, view);
    type('x');
    await waitFor(() => expect(hasDirtyDot(container)).toBe(true));
    rerender(<TestEditorTab editor={{ ...view, mtimeMs: 2 }} tab={makeTab({ editor: view })} client={client} active />);
    fireEvent.keyDown(textarea(), { key: 's', metaKey: true });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Overwrite (y)' })).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Overwrite (y)' }));

    expect(saveFile).toHaveBeenCalledWith('/open/1', 'xline one\nline two', undefined);
    await waitFor(() => expect(screen.queryByText('This file changed on disk. Overwrite it with your changes?')).not.toBeInTheDocument());
  });

  it('cancelling the conflict dialog leaves the buffer untouched and unsaved', async () => {
    const { client, saveFile } = makeClient();
    const view = makeView({ mtimeMs: 1 });
    const { container, rerender } = await renderLoaded(client, view);
    type('x');
    await waitFor(() => expect(hasDirtyDot(container)).toBe(true));
    rerender(<TestEditorTab editor={{ ...view, mtimeMs: 2 }} tab={makeTab({ editor: view })} client={client} active />);
    fireEvent.keyDown(textarea(), { key: 's', metaKey: true });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel (Esc)' })).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Cancel (Esc)' }));

    expect(saveFile).not.toHaveBeenCalled();
    expect(hasDirtyDot(container)).toBe(true);
    expect(screen.queryByText('This file changed on disk. Overwrite it with your changes?')).not.toBeInTheDocument();
  });

  it('escaping the conflict dialog returns keyboard focus to the buffer', async () => {
    const { client, saveFile } = makeClient();
    const view = makeView({ mtimeMs: 1 });
    const { container, rerender } = await renderLoaded(client, view);
    type('x');
    await waitFor(() => expect(hasDirtyDot(container)).toBe(true));
    rerender(<TestEditorTab editor={{ ...view, mtimeMs: 2 }} tab={makeTab({ editor: view })} client={client} active />);
    fireEvent.keyDown(textarea(), { key: 's', metaKey: true });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel (Esc)' })).toBeInTheDocument());
    expect(document.activeElement).not.toBe(textarea());

    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });

    expect(screen.queryByText('This file changed on disk. Overwrite it with your changes?')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(textarea());
    fireEvent.keyDown(document.activeElement!, { key: 's', metaKey: true });
    await waitFor(() => expect(screen.getByText('This file changed on disk. Overwrite it with your changes?')).toBeInTheDocument());
    expect(saveFile).not.toHaveBeenCalled();
  });

  it('answering y in the conflict dialog returns keyboard focus to the buffer', async () => {
    const { client, saveFile } = makeClient();
    const view = makeView({ mtimeMs: 1 });
    const { container, rerender } = await renderLoaded(client, view);
    type('x');
    await waitFor(() => expect(hasDirtyDot(container)).toBe(true));
    rerender(<TestEditorTab editor={{ ...view, mtimeMs: 2 }} tab={makeTab({ editor: view })} client={client} active />);
    fireEvent.keyDown(textarea(), { key: 's', metaKey: true });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Overwrite (y)' })).toBeInTheDocument());

    fireEvent.keyDown(document.activeElement!, { key: 'y' });

    expect(saveFile).toHaveBeenCalledWith('/open/1', 'xline one\nline two', undefined);
    expect(screen.queryByText('This file changed on disk. Overwrite it with your changes?')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(textarea());
  });

  it('clicking the synced sync icon sends resyncEditorTab with the tab\'s url', async () => {
    const { client } = makeClient();
    const view = makeView({ sync: 'synced' });
    const { container } = await renderLoaded(client, view);

    fireEvent.click(container.querySelector('.editor-sync-icon')!);

    expect(client.send).toHaveBeenCalledWith({ method: 'resyncEditorTab', params: { url: '/open/1' } });
  });

  describe('in-editor agent query line', () => {
    function stubRequestFileContent(content: string) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, text: () => Promise.resolve(content) } as unknown as Response));
    }

    // Opens the query line on line 2 (an empty line at the end of the two-line fixture) and types
    // a full `> <persona> <prompt>` request into it via the keydown path.
    function openAndType(query: string) {
      fireEvent.keyDown(textarea(), { key: '>' });
      for (const key of query) fireEvent.keyDown(textarea(), { key });
    }

    it('opens an inline query row when > is pressed on an empty line', async () => {
      const { client } = makeClient();
      stubRequestFileContent('line one\n');
      const { container } = await renderLoaded(client, makeView({ line: 2 }));

      fireEvent.keyDown(textarea(), { key: '>' });

      expect(container.querySelector('.editor-row-query')).not.toBeNull();
      expect(queryRowText(container)).toBe('>');
    });

    it('does not insert a literal > into the buffer when it opens the query line', async () => {
      const { client } = makeClient();
      stubRequestFileContent('line one\n');
      const { container } = await renderLoaded(client, makeView({ line: 2 }));

      fireEvent.keyDown(textarea(), { key: '>' });

      const bufferTexts = [...container.querySelectorAll(':scope .editor-row:not(.editor-row-query) .editor-content')].map((n) => n.textContent);
      expect(bufferTexts).not.toContain('>');
      expect(bufferTexts).toEqual(['line one']);
    });

    it('inserts a literal > when typed on a non-empty line', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);

      fireEvent.keyDown(textarea(), { key: '>' });

      expect(container.querySelector('.editor-row-query')).toBeNull();
      expect(container.querySelector('.editor-content')?.textContent).toBe('>line one');
    });

    it('closes the query line and inserts nothing on Escape', async () => {
      const { client } = makeClient();
      stubRequestFileContent('line one\n');
      const { container } = await renderLoaded(client, makeView({ line: 2 }));
      fireEvent.keyDown(textarea(), { key: '>' });

      fireEvent.keyDown(textarea(), { key: 'Escape' });

      expect(container.querySelector('.editor-row-query')).toBeNull();
      expect(container.querySelector(':scope .editor-row .editor-content')?.textContent).not.toContain('>');
    });

    it('cancels an in-flight request on Escape so its reply never opens a pending review', async () => {
      const { client, request } = makeClient();
      request.mockReset();
      request.mockResolvedValueOnce({ ok: true, value: { names: ['summarizer'] } });
      const { promise, resolve } = withResolvers<RequestResult<{ hunks: { anchor: string; replacement: string }[] }>>();
      request.mockImplementationOnce(() => promise);
      stubRequestFileContent('line one\n');
      const { container } = await renderLoaded(client, makeView({ line: 2 }));

      openAndType(' summarizer rewrite this');
      fireEvent.keyDown(textarea(), { key: 'Enter', metaKey: true });
      await waitFor(() => expect(request).toHaveBeenCalledWith(expect.objectContaining({ method: 'editorSuggest' })));

      fireEvent.keyDown(textarea(), { key: 'Escape' });
      expect(container.querySelector('.editor-row-query')).toBeNull();

      await act(async () => { resolve({ ok: true, value: { hunks: [{ anchor: 'line one', replacement: 'LINE ONE' }] } }); });

      expect(container.querySelector('.editor-diff-controls')).toBeNull();
      expect(container.querySelector('.editor-row-query')).toBeNull();
      expect(screen.queryByText('Accept or decline each change below')).not.toBeInTheDocument();
    });

    it('lets the buffer be edited via a click while the query line stays open', async () => {
      const { client } = makeClient();
      stubRequestFileContent('line one\n');
      const { container } = await renderLoaded(client, makeView({ line: 2 }));

      fireEvent.keyDown(textarea(), { key: '>' });
      expect(container.querySelector('.editor-row-query')).not.toBeNull();

      const bufferContent = container.querySelector(':scope .editor-row:not(.editor-row-query) .editor-content') as HTMLElement;
      fireEvent.mouseDown(bufferContent, { clientX: 0, clientY: 0, detail: 1 });
      type('X');

      expect(container.querySelector(':scope .editor-row:not(.editor-row-query) .editor-content')?.textContent).toBe('Xline one');
      expect(container.querySelector('.editor-row-query')).not.toBeNull();
    });

    it('switches focus back to the query row on click without closing it, keeping both texts', async () => {
      const { client } = makeClient();
      stubRequestFileContent('line one\n');
      const { container } = await renderLoaded(client, makeView({ line: 2 }));

      openAndType(' summarizer hi');
      const bufferContent = container.querySelector(':scope .editor-row:not(.editor-row-query) .editor-content') as HTMLElement;
      fireEvent.mouseDown(bufferContent, { clientX: 0, clientY: 0, detail: 1 });
      type('X');

      const queryContent = container.querySelector(':scope .editor-row-query .editor-content') as HTMLElement;
      fireEvent.mouseDown(queryContent, { clientX: 0, clientY: 0, detail: 1 });
      fireEvent.keyDown(textarea(), { key: '!' });

      expect(queryRowText(container)).toContain('!');
      expect(container.querySelector(':scope .editor-row:not(.editor-row-query) .editor-content')?.textContent).toBe('Xline one');
      expect(container.querySelector('.editor-row-query')).not.toBeNull();
    });

    it('opening, typing, and closing the query line never dirties the buffer', async () => {
      const { client } = makeClient();
      stubRequestFileContent('line one\n');
      const { container } = await renderLoaded(client, makeView({ line: 2 }));

      openAndType(' summarizer hi');
      expect(hasEnabledSaveButton(container)).toBe(false);

      fireEvent.keyDown(textarea(), { key: 'Escape' });
      expect(hasEnabledSaveButton(container)).toBe(false);
    });

    it('leaves Cmd+Shift+E inert while the query line holds focus', async () => {
      const { client } = makeClient();
      stubRequestFileContent('line one\n');
      const { container } = await renderLoaded(client, makeView({ line: 2 }));

      openAndType(' summarizer rewrite this');
      fireEvent.keyDown(textarea(), { key: 'e', metaKey: true, shiftKey: true });

      expect(client.send).not.toHaveBeenCalled();
      expect(queryRowText(container)).toBe('> summarizer rewrite this');
    });

    it('fires an editorSuggest query on Ctrl/Cmd+Enter from the query text and previews the single hunk without the multi-change banner', async () => {
      const { client, request } = makeClient();
      request.mockReset();
      request.mockResolvedValueOnce({ ok: true, value: { names: ['summarizer'] } });
      request.mockResolvedValueOnce({ ok: true, value: { hunks: [{ anchor: 'line one', replacement: 'LINE ONE' }] } });
      stubRequestFileContent('line one\n');
      const { container } = await renderLoaded(client, makeView({ line: 2 }));

      openAndType(' summarizer rewrite this');
      fireEvent.keyDown(textarea(), { key: 'Enter', metaKey: true });

      expect(request).toHaveBeenCalledWith({
        method: 'editorSuggest',
        params: { url: '/open/1', persona: 'summarizer', content: 'line one\n', prompt: 'rewrite this' },
      });
      await waitFor(() => expect(container.querySelector('.editor-diff-controls')).not.toBeNull());
      expect(screen.queryByText('Accept or decline each change below')).not.toBeInTheDocument();
    });

    it('previews the pending hunk inline: struck-through removed line and an added line below it, with accept/decline icons', async () => {
      const { client, request } = makeClient();
      request.mockReset();
      request.mockResolvedValueOnce({ ok: true, value: { names: ['summarizer'] } });
      request.mockResolvedValueOnce({ ok: true, value: { hunks: [{ anchor: 'line one', replacement: 'LINE ONE' }] } });
      stubRequestFileContent('line one\n');
      const { container } = await renderLoaded(client, makeView({ line: 2 }));

      openAndType(' summarizer rewrite this');
      fireEvent.keyDown(textarea(), { key: 'Enter', metaKey: true });

      await waitFor(() => expect(container.querySelector('.editor-diff-remove')).not.toBeNull());
      expect(container.querySelector(':scope .editor-diff-remove .editor-content')?.textContent).toBe('line one');
      expect(container.querySelector(':scope .editor-diff-add .editor-content')?.textContent).toBe('LINE ONE');
      expect(container.querySelector(':scope .editor-diff-add .editor-gutter')?.textContent).toBe('+');
      expect(container.querySelector('.editor-diff-controls')).not.toBeNull();
    });

    it('does not fire on a plain Enter when the query is not yet runnable', async () => {
      const { client, request } = makeClient();
      request.mockReset();
      request.mockResolvedValueOnce({ ok: true, value: { names: ['summarizer'] } });
      stubRequestFileContent('line one\n');
      await renderLoaded(client, makeView({ line: 2 }));

      fireEvent.keyDown(textarea(), { key: '>' });
      fireEvent.keyDown(textarea(), { key: 'Enter' });

      expect(request).toHaveBeenCalledTimes(1); // only the persona-list fetch
    });

    it('sends via the run pill click as well as Enter', async () => {
      const { client, request } = makeClient();
      request.mockReset();
      request.mockResolvedValueOnce({ ok: true, value: { names: ['summarizer'] } });
      request.mockResolvedValueOnce({ ok: true, value: { hunks: [{ anchor: 'line one', replacement: 'LINE ONE' }] } });
      stubRequestFileContent('line one\n');
      const { container } = await renderLoaded(client, makeView({ line: 2 }));
      openAndType(' summarizer rewrite this');

      const pill = container.querySelector('.editor-suggest-pill-run')!;
      fireEvent.click(pill);

      await waitFor(() => expect(container.querySelector('.editor-diff-controls')).not.toBeNull());
    });

    it('accepts a hunk by clicking its accept icon, updates the buffer, and closes the query line', async () => {
      const { client, request } = makeClient();
      request.mockReset();
      request.mockResolvedValueOnce({ ok: true, value: { names: ['summarizer'] } });
      request.mockResolvedValueOnce({ ok: true, value: { hunks: [{ anchor: 'line one', replacement: 'LINE ONE' }] } });
      stubRequestFileContent('line one\n');
      const { container } = await renderLoaded(client, makeView({ line: 2 }));
      openAndType(' summarizer rewrite this');
      fireEvent.keyDown(textarea(), { key: 'Enter', metaKey: true });
      await waitFor(() => expect(container.querySelector('.editor-diff-controls')).not.toBeNull());

      fireEvent.click(screen.getByLabelText('Accept'));

      await waitFor(() => expect(container.querySelector('.editor-diff-controls')).toBeNull());
      expect(container.querySelector(':scope .editor-row:not(.editor-row-query) .editor-content')?.textContent).toBe('LINE ONE');
      expect(container.querySelector('.editor-row-query')).toBeNull();
    });

    it('records an accepted hunk as its own undo step, separate from the typing before it', async () => {
      const { client, request } = makeClient();
      request.mockReset();
      request.mockResolvedValueOnce({ ok: true, value: { names: ['summarizer'] } });
      request.mockResolvedValueOnce({ ok: true, value: { hunks: [{ anchor: 'line one', replacement: 'LINE ONE' }] } });
      stubRequestFileContent('line one\n');
      const { container } = await renderLoaded(client, makeView({ line: 2 }));
      const bufferText = () => [...container.querySelectorAll(':scope .editor-row:not(.editor-row-query) .editor-content')]
        .map((row) => (row.textContent ?? '').replaceAll('\u{200B}', '')).join('\n');

      type('typed');
      fireEvent.keyDown(textarea(), { key: 'Enter' });
      expect(bufferText()).toBe('line one\ntyped\n');

      openAndType(' summarizer rewrite this');
      fireEvent.keyDown(textarea(), { key: 'Enter', metaKey: true });
      await waitFor(() => expect(container.querySelector('.editor-diff-controls')).not.toBeNull());
      fireEvent.click(screen.getByLabelText('Accept'));
      await waitFor(() => expect(container.querySelector('.editor-diff-controls')).toBeNull());
      expect(bufferText()).toBe('LINE ONE\ntyped\n');

      fireEvent.keyDown(textarea(), { key: 'z', metaKey: true });
      expect(bufferText()).toBe('line one\ntyped\n');

      fireEvent.keyDown(textarea(), { key: 'z', metaKey: true });
      expect(bufferText()).toBe('line one\ntyped');
      fireEvent.keyDown(textarea(), { key: 'z', metaKey: true });
      expect(bufferText()).toBe('line one\n');
    });

    it('declines every hunk, leaving the buffer unchanged, and keeps the query line open with its text', async () => {
      const { client, request } = makeClient();
      request.mockReset();
      request.mockResolvedValueOnce({ ok: true, value: { names: ['summarizer'] } });
      request.mockResolvedValueOnce({ ok: true, value: { hunks: [{ anchor: 'line one', replacement: 'LINE ONE' }] } });
      stubRequestFileContent('line one\n');
      const { container } = await renderLoaded(client, makeView({ line: 2 }));
      openAndType(' summarizer rewrite this');
      fireEvent.keyDown(textarea(), { key: 'Enter', metaKey: true });
      await waitFor(() => expect(container.querySelector('.editor-diff-controls')).not.toBeNull());

      fireEvent.click(screen.getByLabelText('Decline'));

      await waitFor(() => expect(container.querySelector('.editor-diff-controls')).toBeNull());
      expect(queryRowText(container)).toBe('> summarizer rewrite this');
    });

    it('blocks ordinary typing while a hunk is pending', async () => {
      const { client, request } = makeClient();
      request.mockReset();
      request.mockResolvedValueOnce({ ok: true, value: { names: ['summarizer'] } });
      request.mockResolvedValueOnce({ ok: true, value: { hunks: [{ anchor: 'line one', replacement: 'LINE ONE' }] } });
      stubRequestFileContent('line one\n');
      const { container } = await renderLoaded(client, makeView({ line: 2 }));
      openAndType(' summarizer rewrite this');
      fireEvent.keyDown(textarea(), { key: 'Enter', metaKey: true });
      await waitFor(() => expect(container.querySelector('.editor-diff-controls')).not.toBeNull());

      fireEvent.keyDown(textarea(), { key: 'ArrowRight' });
      fireEvent.keyDown(textarea(), { key: 'z' });

      expect(container.querySelector('.editor-diff-controls')).not.toBeNull();
      expect(queryRowText(container)).toBe('> summarizer rewrite this');
    });

    it('previews multiple hunks simultaneously and resolves them independently', async () => {
      const { client, request } = makeClient();
      request.mockReset();
      request.mockResolvedValueOnce({ ok: true, value: { names: ['summarizer'] } });
      request.mockResolvedValueOnce({
        ok: true,
        value: {
          hunks: [
            { anchor: 'line one', replacement: 'LINE ONE' },
            { anchor: 'line two', replacement: 'LINE TWO' },
          ],
        },
      });
      stubRequestFileContent('line one\nline two\n');
      const { container } = await renderLoaded(client, makeView({ line: 3 }));
      openAndType(' summarizer rewrite this');
      fireEvent.keyDown(textarea(), { key: 'Enter', metaKey: true });

      await waitFor(() => expect(screen.getByText('2 of 2 remaining')).toBeInTheDocument());
      const addedTexts = [...container.querySelectorAll(':scope .editor-diff-add .editor-content')].map((n) => n.textContent);
      expect(addedTexts).toEqual(['LINE ONE', 'LINE TWO']);

      fireEvent.click(screen.getAllByLabelText('Accept')[0]);

      await waitFor(() => expect(screen.getByText('1 of 2 remaining')).toBeInTheDocument());
      expect(container.querySelector(':scope .editor-diff-add .editor-content')?.textContent).toBe('LINE TWO');
      expect(container.querySelector('.editor-row-query')).not.toBeNull();

      fireEvent.click(screen.getByLabelText('Accept'));

      await waitFor(() => expect(screen.queryByText('Accept or decline each change below')).not.toBeInTheDocument());
      expect(container.querySelector('.editor-row-query')).toBeNull();
    });

    it('routes a paste (via the hidden textarea) into the query text, not the buffer, while the query line is active', async () => {
      const { client } = makeClient();
      stubRequestFileContent('line one\n');
      const { container } = await renderLoaded(client, makeView({ line: 2 }));
      fireEvent.keyDown(textarea(), { key: '>' });

      type(' summarizer pasted text');

      expect(queryRowText(container)).toBe('> summarizer pasted text');
      expect(container.querySelector(':scope .editor-row:not(.editor-row-query) .editor-content')?.textContent).toBe('line one');
    });

    it('routes a real paste event into the query text, not the buffer, while the query line is active', async () => {
      const { client } = makeClient();
      stubRequestFileContent('line one\n');
      const { container } = await renderLoaded(client, makeView({ line: 2 }));
      fireEvent.keyDown(textarea(), { key: '>' });

      paste(' summarizer pasted text');

      expect(queryRowText(container)).toBe('> summarizer pasted text');
      expect(container.querySelector(':scope .editor-row:not(.editor-row-query) .editor-content')?.textContent).toBe('line one');
    });
  });

  describe('paste', () => {
    const bufferTexts = (container: HTMLElement) =>
      [...container.querySelectorAll(':scope .editor-row:not(.editor-row-query) .editor-content')].map((n) => n.textContent);

    it('drops the clipboard text at the caret and leaves the caret where it begins', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);
      paste('alpha\nbeta');
      expect(bufferTexts(container)).toEqual(['alpha', 'betaline one', 'line two']);
      expect(container.querySelector(':scope .editor-row-current .editor-content')?.textContent).toBe('alpha');
      expect(textBeforeCaret(container)).toBe('');
    });

    it('does not scroll the body, since the caret has not moved', async () => {
      const { client } = makeClient();
      await renderLoaded(client);
      await act(async () => {});
      const scrollIntoView = vi.mocked(Element.prototype.scrollIntoView);
      scrollIntoView.mockClear();
      paste('alpha\nbeta\ngamma');
      expect(scrollIntoView).not.toHaveBeenCalled();
    });

    it('cancels the browser default so the text never reaches the hidden textarea', async () => {
      const { client } = makeClient();
      await renderLoaded(client);
      expect(paste('alpha').defaultPrevented).toBe(true);
      expect((textarea() as HTMLTextAreaElement).value).toBe('');
    });

    it('takes the whole paste back in one undo', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);
      paste('alpha\nbeta');
      fireEvent.keyDown(textarea(), { key: 'z', metaKey: true });
      expect(bufferTexts(container)).toEqual(['line one', 'line two']);
    });

    it('inserts nothing when the clipboard holds no text', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);
      paste('');
      expect(bufferTexts(container)).toEqual(['line one', 'line two']);
    });
  });

  describe('find overlay', () => {
    const findInput = () => screen.getByPlaceholderText('Search buffer');
    const noFindInput = () => screen.queryByPlaceholderText('Search buffer');
    const currentLine = (container: HTMLElement) => container.querySelector(':scope .editor-row-current .editor-content')?.textContent;
    const bufferTexts = (container: HTMLElement) =>
      [...container.querySelectorAll(':scope .editor-row:not(.editor-row-query) .editor-content')].map((n) => n.textContent);

    const findRows = (container: HTMLElement) => container.querySelectorAll('.editor-find-row');

    function openFind() {
      fireEvent.keyDown(textarea(), { key: 'f', metaKey: true });
    }

    function search(text: string) {
      fireEvent.change(findInput(), { target: { value: text } });
    }

    // The overlay filters on the buffer as it renders, so a freshly typed query settles a tick later.
    async function searchForOneRow(container: HTMLElement, text: string) {
      search(text);
      await waitFor(() => expect(findRows(container)).toHaveLength(1));
    }

    it('opens on Cmd+F without typing an f into the buffer', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);

      openFind();

      expect(findInput()).toBeInTheDocument();
      expect(screen.getByText('type to search')).toBeInTheDocument();
      expect(bufferTexts(container)).toEqual(['line one', 'line two']);
    });

    it('renders the overlay inside the editor tab, not the editor body', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);

      openFind();

      expect(container.querySelector(':scope .editor-tab > .editor-find')).not.toBeNull();
      expect(container.querySelector(':scope .editor-body .editor-find')).toBeNull();
    });

    it('lists the matching buffer lines with their line numbers', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);

      openFind();
      await searchForOneRow(container, 'two');

      expect(container.querySelector('.editor-find-line')?.textContent).toBe('2');
      expect(container.querySelector('.editor-find-text')?.textContent).toBe('line two');
    });

    it('reports a query that matches no line', async () => {
      const { client } = makeClient();
      await renderLoaded(client);

      openFind();
      search('zzz');

      await waitFor(() => expect(screen.getByText('No matching lines')).toBeInTheDocument());
    });

    it('does not match line characters when they are separated', async () => {
      const { client } = makeClient();
      await renderLoaded(client);

      openFind();
      search('lne');

      await waitFor(() => expect(screen.getByText('No matching lines')).toBeInTheDocument());
    });

    it('moves the cursor to the highlighted line as the selection changes', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);
      expect(currentLine(container)).toBe('line one');

      openFind();
      await searchForOneRow(container, 'two');
      fireEvent.keyDown(findInput(), { key: 'ArrowDown' });

      await waitFor(() => expect(currentLine(container)).toBe('line two'));
    });

    describe('buffer match highlight', () => {
      const bufferMatches = (container: HTMLElement) =>
        [...container.querySelectorAll(':scope .editor-row .editor-find-match')].map((n) => ({
          line: n.closest<HTMLElement>('.editor-row')?.dataset.editorLine,
          text: n.textContent,
        }));

      it('highlights the previewed match text in the buffer without editing it', async () => {
        const { client } = makeClient();
        const { container } = await renderLoaded(client);
        openFind();
        await searchForOneRow(container, 'two');

        fireEvent.keyDown(findInput(), { key: 'ArrowDown' });

        await waitFor(() => expect(bufferMatches(container)).toEqual([{ line: '1', text: 'two' }]));
        expect(bufferTexts(container)).toEqual(['line one', 'line two']);
        expect(hasEnabledSaveButton(container)).toBe(false);
      });

      it('paints nothing for a typed match the cursor has not moved to', async () => {
        const { client } = makeClient();
        const { container } = await renderLoaded(client);
        openFind();

        await searchForOneRow(container, 'two');

        expect(currentLine(container)).toBe('line one');
        expect(bufferMatches(container)).toEqual([]);
      });

      it('moves the highlight with the highlighted row', async () => {
        const { client } = makeClient();
        const { container } = await renderLoaded(client);
        openFind();
        search('line');
        await waitFor(() => expect(findRows(container)).toHaveLength(2));

        fireEvent.keyDown(findInput(), { key: 'ArrowDown' });
        await waitFor(() => expect(bufferMatches(container)).toEqual([{ line: '1', text: 'line' }]));

        fireEvent.keyDown(findInput(), { key: 'ArrowUp' });
        await waitFor(() => expect(bufferMatches(container)).toEqual([{ line: '0', text: 'line' }]));
      });

      it('clears the highlight when the overlay closes', async () => {
        const { client } = makeClient();
        const { container } = await renderLoaded(client);
        openFind();
        await searchForOneRow(container, 'two');
        fireEvent.keyDown(findInput(), { key: 'ArrowDown' });
        await waitFor(() => expect(bufferMatches(container)).toHaveLength(1));

        fireEvent.keyDown(findInput(), { key: 'Escape' });

        expect(noFindInput()).toBeNull();
        expect(bufferMatches(container)).toEqual([]);
      });
    });

    it('positions a selected match one quarter down the editor viewport', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);
      const body = container.querySelector('.editor-body') as HTMLElement;
      Object.defineProperty(body, 'clientHeight', { value: 400 });
      vi.spyOn(body, 'getBoundingClientRect').mockReturnValue({
        top: 100, bottom: 500, left: 0, right: 100, width: 100, height: 400, x: 0, y: 100, toJSON: () => ({}),
      });
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => {
        const top = 500 - body.scrollTop;
        return { top, bottom: top + 20, left: 0, right: 0, width: 0, height: 20, x: 0, y: top, toJSON: () => ({}) };
      });

      openFind();
      await searchForOneRow(container, 'two');
      fireEvent.keyDown(findInput(), { key: 'ArrowDown' });

      await waitFor(() => expect(currentLine(container)).toBe('line two'));
      expect(body.scrollTop).toBe(310);
    });

    describe('run-out below the last line', () => {
      const runoutOf = (container: HTMLElement) => container.querySelector(':scope .editor-body > .editor-find-runout') as HTMLElement;

      // The prototype spy below would otherwise outlive the test, and an earlier test's leftover one
      // would swallow the body's own measurement.
      beforeEach(() => { vi.restoreAllMocks(); });
      afterEach(() => { vi.restoreAllMocks(); });

      // A 400px body over 600px of rows, so the largest offset the rows allow is 200, with the
      // run-out counted in the scroll height the way a browser lays it out. Every caret sits at
      // 500 on screen when the body is unscrolled, which puts the quarter mark at offset 310.
      async function renderNearTheEnd(client: JanusClient) {
        const result = await renderLoaded(client);
        const body = result.container.querySelector('.editor-body') as HTMLElement;
        const runout = runoutOf(result.container);
        Object.defineProperties(body, {
          clientHeight: { value: 400 },
          scrollHeight: { get: () => 600 + (Number(runout.style.height.replace('px', '')) || 0) },
        });
        vi.spyOn(body, 'getBoundingClientRect').mockReturnValue({
          top: 100, bottom: 500, left: 0, right: 100, width: 100, height: 400, x: 0, y: 100, toJSON: () => ({}),
        });
        vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => {
          const top = 500 - body.scrollTop;
          return { top, bottom: top + 20, left: 0, right: 0, width: 0, height: 20, x: 0, y: top, toJSON: () => ({}) };
        });
        return { ...result, body, runout };
      }

      async function previewLineTwo(container: HTMLElement) {
        openFind();
        await searchForOneRow(container, 'two');
        fireEvent.keyDown(findInput(), { key: 'ArrowDown' });
        await waitFor(() => expect(currentLine(container)).toBe('line two'));
      }

      it('makes room past the last line so a match near the end reaches the quarter mark', async () => {
        const { client } = makeClient();
        const { container, body, runout } = await renderNearTheEnd(client);

        await previewLineTwo(container);

        expect(runout.style.height).toBe('110px');
        expect(body.scrollTop).toBe(310);
      });

      it('keeps the room and the view where they are when the overlay closes', async () => {
        const { client } = makeClient();
        const { container, body, runout } = await renderNearTheEnd(client);
        await previewLineTwo(container);

        fireEvent.keyDown(findInput(), { key: 'Escape' });

        expect(noFindInput()).toBeNull();
        expect(runout.style.height).toBe('110px');
        expect(body.scrollTop).toBe(310);
      });

      it('gives the room back as the buffer scrolls up, until none is left', async () => {
        const { client } = makeClient();
        const { container, body, runout } = await renderNearTheEnd(client);
        await previewLineTwo(container);
        fireEvent.keyDown(findInput(), { key: 'Escape' });

        body.scrollTop = 250;
        fireEvent.scroll(body);
        expect(runout.style.height).toBe('50px');

        body.scrollTop = 150;
        fireEvent.scroll(body);
        expect(runout.style.height).toBe('');
      });

      it('is not a buffer line and leaves the buffer clean', async () => {
        const { client } = makeClient();
        const { container, runout } = await renderNearTheEnd(client);

        await previewLineTwo(container);

        expect(runout.dataset.editorLine).toBeUndefined();
        expect(runout.getAttribute('aria-hidden')).toBe('true');
        expect(runout.textContent).toBe('');
        expect(bufferTexts(container)).toEqual(['line one', 'line two']);
        expect(hasEnabledSaveButton(container)).toBe(false);
      });

      it('is never added by ordinary cursor movement', async () => {
        const { client } = makeClient();
        const { container, runout } = await renderNearTheEnd(client);

        fireEvent.keyDown(textarea(), { key: 'ArrowDown', metaKey: true });

        await waitFor(() => expect(currentGutter(container)).toBe('2'));
        expect(runout.style.height).toBe('');
      });
    });

    it('moves the cursor to the highlighted match and closes on Enter', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);
      openFind();
      await searchForOneRow(container, 'two');

      fireEvent.keyDown(findInput(), { key: 'Enter' });

      await waitFor(() => expect(currentLine(container)).toBe('line two'));
      expect(noFindInput()).toBeNull();
      expect(document.activeElement).toBe(textarea());
    });

    it('closes on Enter without scrolling after arrowing to a match', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);
      openFind();
      await searchForOneRow(container, 'two');
      fireEvent.keyDown(findInput(), { key: 'ArrowDown' });
      await waitFor(() => expect(currentLine(container)).toBe('line two'));
      const scrollIntoView = vi.mocked(Element.prototype.scrollIntoView);
      scrollIntoView.mockClear();
      const focusSpy = vi.spyOn(textarea(), 'focus');

      fireEvent.keyDown(findInput(), { key: 'Enter' });

      expect(noFindInput()).toBeNull();
      expect(currentLine(container)).toBe('line two');
      expect(scrollIntoView).not.toHaveBeenCalled();
      expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
      focusSpy.mockRestore();
    });

    it('closes on Enter without moving the cursor when nothing matches', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);
      openFind();
      search('zzz');
      await waitFor(() => expect(screen.getByText('No matching lines')).toBeInTheDocument());

      fireEvent.keyDown(findInput(), { key: 'Enter' });

      expect(noFindInput()).toBeNull();
      expect(currentLine(container)).toBe('line one');
    });

    it('closes on Escape and leaves the cursor on the previewed line', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);
      openFind();
      await searchForOneRow(container, 'two');
      fireEvent.keyDown(findInput(), { key: 'ArrowDown' });
      await waitFor(() => expect(currentLine(container)).toBe('line two'));

      fireEvent.keyDown(findInput(), { key: 'Escape' });

      expect(noFindInput()).toBeNull();
      expect(currentLine(container)).toBe('line two');
      expect(document.activeElement).toBe(textarea());
    });

    it('refocuses the buffer on Escape without letting the browser scroll it', async () => {
      const { client } = makeClient();
      await renderLoaded(client);
      openFind();
      const focusSpy = vi.spyOn(textarea(), 'focus');

      fireEvent.keyDown(findInput(), { key: 'Escape' });

      expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
      focusSpy.mockRestore();
    });

    it('closes on Escape pressed in the buffer after focus left the overlay', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);
      openFind();
      await searchForOneRow(container, 'two');
      fireEvent.keyDown(findInput(), { key: 'ArrowDown' });
      await waitFor(() => expect(currentLine(container)).toBe('line two'));
      textarea().focus();

      fireEvent.keyDown(textarea(), { key: 'Escape' });

      expect(noFindInput()).toBeNull();
      expect(currentLine(container)).toBe('line two');
      expect(document.activeElement).toBe(textarea());
    });

    it('spends a buffer Escape on the overlay, leaving the selection for the next one', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);
      fireEvent.keyDown(textarea(), { key: 'ArrowRight', shiftKey: true });
      openFind();
      textarea().focus();

      fireEvent.keyDown(textarea(), { key: 'Escape' });

      expect(noFindInput()).toBeNull();
      expect(container.querySelector('.editor-body')).toHaveAttribute('data-editor-selection', 'l');

      fireEvent.keyDown(textarea(), { key: 'Escape' });

      expect(container.querySelector('.editor-body')).toHaveAttribute('data-editor-selection', '');
    });

    it('closes when the tab goes inactive and reopens empty', async () => {
      const { client } = makeClient();
      const view = makeView();
      const { rerender } = await renderLoaded(client, view);
      openFind();
      search('two');
      expect(findInput()).toBeInTheDocument();

      rerender(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active={false} />);
      expect(noFindInput()).toBeNull();

      rerender(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active />);
      expect(noFindInput()).toBeNull();

      openFind();
      expect(findInput()).toHaveValue('');
    });

    it('does not let the query reach the buffer or dirty it', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);

      openFind();
      await searchForOneRow(container, 'one');

      expect(bufferTexts(container)).toEqual(['line one', 'line two']);
      expect(hasEnabledSaveButton(container)).toBe(false);
    });

    it('does not record the jump as an undo step', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);
      type('abc');
      await waitFor(() => expect(bufferTexts(container)).toEqual(['abcline one', 'line two']));

      openFind();
      await searchForOneRow(container, 'two');
      fireEvent.keyDown(findInput(), { key: 'ArrowDown' });
      await waitFor(() => expect(currentLine(container)).toBe('line two'));
      fireEvent.keyDown(findInput(), { key: 'Escape' });

      fireEvent.keyDown(textarea(), { key: 'z', metaKey: true });

      await waitFor(() => expect(bufferTexts(container)).toEqual(['line one', 'line two']));
    });

    it('stays closed while a persona suggestion is pending', async () => {
      const { client, request } = makeClient();
      request.mockReset();
      request.mockResolvedValueOnce({ ok: true, value: { names: ['summarizer'] } });
      request.mockResolvedValueOnce({ ok: true, value: { hunks: [{ anchor: 'line one', replacement: 'LINE ONE' }] } });
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, text: () => Promise.resolve('line one\n') } as unknown as Response));
      const { container } = await renderLoaded(client, makeView({ line: 2 }));
      fireEvent.keyDown(textarea(), { key: '>' });
      for (const key of ' summarizer rewrite this') fireEvent.keyDown(textarea(), { key });
      fireEvent.keyDown(textarea(), { key: 'Enter', metaKey: true });
      await waitFor(() => expect(container.querySelector('.editor-diff-controls')).not.toBeNull());

      openFind();

      expect(noFindInput()).toBeNull();
    });
  });

  describe('persona connections window', () => {
    it('shows the connections button dark/disabled with no open persona connections', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);
      expect(container.querySelector('.tab-connections')).toHaveClass('status-window-button-empty');
    });

    it('shows the connections window with a core ACP row once tab.connections is non-empty', async () => {
      const { client } = makeClient();
      const view = makeView();
      const tab = makeTab({
        editor: view,
        connections: [{
          text: 'acp:ask:opencode', kind: 'acp',
          acpRef: { scope: 'tab', label: 'notes', role: 'ask' },
        }],
      });
      const { container } = await renderLoaded(client, view, tab);
      const button = container.querySelector('.tab-connections')!;
      expect(button).not.toHaveClass('status-window-button-empty');

      fireEvent.mouseEnter(button);
      expect(container.querySelector('.panel-row.conn-acp')?.textContent).toContain('acp:ask:opencode');
    });

    it('renders no persona close control on the core ACP row', async () => {
      const { client } = makeClient();
      const view = makeView();
      const tab = makeTab({
        editor: view,
        connections: [{
          text: 'acp:ask:opencode', kind: 'acp',
          acpRef: { scope: 'tab', label: 'notes', role: 'ask' },
        }],
      });
      const { container } = await renderLoaded(client, view, tab);
      const button = container.querySelector('.tab-connections')!;
      fireEvent.mouseEnter(button);

      expect(container.querySelector('.panel-row-close')).toBeNull();
      expect(client.send).not.toHaveBeenCalledWith(
        expect.objectContaining({ method: 'closeEditorConnection' }),
      );
    });
  });

  describe('drop handle', () => {
    it('publishes insertAtCaret under its tab label while visible, inserting the dropped path at the cursor', async () => {
      const { client } = makeClient();
      const view = makeView();
      const { container } = render(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active />);
      await waitFor(() => expect(screen.getByText('line one')).toBeInTheDocument());

      expect(container.querySelector<HTMLElement>('[data-editor-drop]')?.dataset.editorDrop).toBe('notes');
      act(() => { editorDropHandle('notes')?.insertAtCaret('src/notes.txt'); });

      expect(container.querySelector(':scope .editor-row:not(.editor-row-query) .editor-content')?.textContent).toBe('src/notes.txtline one');
    });

    // The drop arrives from a file-navigator drag release, so focus is still in the file tree —
    // where the next letters typed are a type-to-select gesture rather than text. Blurring first
    // matters: an active editor tab claims focus on mount, so without it this passes either way.
    it('moves keyboard focus to the editor', async () => {
      const { client } = makeClient();
      const view = makeView();
      render(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active />);
      await waitFor(() => expect(screen.getByText('line one')).toBeInTheDocument());
      const textarea = screen.getByLabelText('Edit notes.txt');
      act(() => { (textarea as HTMLTextAreaElement).blur(); });
      expect(textarea).not.toHaveFocus();

      act(() => { editorDropHandle('notes')?.insertAtCaret('src/notes.txt'); });

      expect(textarea).toHaveFocus();
    });

    it('leaves the caret at the end of the dropped path', async () => {
      const { client } = makeClient();
      const view = makeView();
      const { container } = render(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active />);
      await waitFor(() => expect(screen.getByText('line one')).toBeInTheDocument());

      act(() => { editorDropHandle('notes')?.insertAtCaret('src/notes.txt'); });

      expect(textBeforeCaret(container)).toBe('src/notes.txt');
    });

    it('leaves the caret at the end of the last path when several are dropped at once', async () => {
      const { client } = makeClient();
      const view = makeView();
      const { container } = render(<TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active />);
      await waitFor(() => expect(screen.getByText('line one')).toBeInTheDocument());

      act(() => { editorDropHandle('notes')?.insertAtCaret('src/one.txt\nsrc/two.txt'); });

      expect(textBeforeCaret(container)).toBe('src/two.txt');
    });

    it('publishes nothing while hidden, and withdraws its handle when hidden or unmounted', async () => {
      const { client } = makeClient();
      const view = makeView();
      const tab = makeTab({ editor: view });
      const { rerender, unmount } = render(<TestEditorTab editor={view} tab={tab} client={client} active={false} visible={false} />);
      await waitFor(() => expect(screen.getByLabelText('Edit notes.txt')).toBeInTheDocument());
      expect(editorDropHandle('notes')).toBeUndefined();

      rerender(<TestEditorTab editor={view} tab={tab} client={client} active={false} visible />);
      expect(editorDropHandle('notes')).toBeDefined();

      rerender(<TestEditorTab editor={view} tab={tab} client={client} active={false} visible={false} />);
      expect(editorDropHandle('notes')).toBeUndefined();

      rerender(<TestEditorTab editor={view} tab={tab} client={client} active={false} visible />);
      unmount();
      expect(editorDropHandle('notes')).toBeUndefined();
    });

    // Split panes show two editors at once; each one visible keeps its own handle, so a drop
    // reaches the editor under the pointer rather than whichever one holds focus.
    it('keeps a separate handle for each of two visible editors', async () => {
      const { client } = makeClient();
      const view = makeView();
      const other = { ...makeView(), url: '/open/2', name: 'other.txt' };
      const { container } = render(
        <>
          <TestEditorTab editor={view} tab={makeTab({ editor: view })} client={client} active />
          <TestEditorTab editor={other} tab={makeTab({ label: 'other', editor: other })} client={client} active={false} visible />
        </>,
      );
      await waitFor(() => expect(screen.getAllByText('line one')).toHaveLength(2));

      act(() => { editorDropHandle('other')?.insertAtCaret('src/notes.txt'); });

      const bodies = container.querySelectorAll('[data-editor-drop]');
      expect(bodies[0].textContent).not.toContain('src/notes.txt');
      expect(bodies[1].textContent).toContain('src/notes.txtline one');
    });
  });

  // End-to-end through the real registry, the real lazily-imported commenting plugin, and the real
  // edit applier — the fixture's notes.txt is a `#` language.
  describe('editor plugin bindings', () => {
    const rowText = (container: HTMLElement) => [
      ...container.querySelectorAll(':scope .editor-row:not(.editor-row-query) .editor-content'),
    ].map((row) => (row.textContent ?? '').replaceAll('\u{200B}', ''));

    it('uses the injected host and drains the injected report queue', async () => {
      const { client, send } = makeClient();
      const binding: BoundBinding = {
        plugin: 'injected', command: 'do-it', chord: { key: 'j', meta: true }, needs: 'selection',
      };
      const host: EditorPluginHost = {
        bindings: vi.fn(() => [binding]),
        run: vi.fn().mockResolvedValue({ status: 'ok', result: null }),
        disable: vi.fn(),
        disabled: vi.fn(() => []),
      };
      const reports: PluginReport[] = [{ plugin: 'broken', reason: 'boom' }];
      render(<EditorTab editor={makeView()} tab={makeTab()} client={client} active pluginHost={host} pluginReports={reports} />);
      await waitFor(() => expect(screen.getByText('line one')).toBeInTheDocument());
      expect(send).toHaveBeenCalledWith({
        method: 'editorPluginFailed',
        params: { url: '/open/1', plugin: 'broken', reason: 'boom' },
      });
      expect(reports).toHaveLength(0);

      fireEvent.keyDown(textarea(), { key: 'j', metaKey: true });
      await waitFor(() => expect(host.run).toHaveBeenCalledTimes(1));
      expect(host.bindings).toHaveBeenCalledOnce();
    });

    it('comments the caret\'s line with Cmd+/', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);

      fireEvent.keyDown(textarea(), { key: '/', metaKey: true });

      await waitFor(() => expect(rowText(container)[0]).toBe('# line one'));
      expect(rowText(container)[1]).toBe('line two');
    });

    it('undoes the whole toggle in one step', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);

      fireEvent.keyDown(textarea(), { key: '/', metaKey: true });
      await waitFor(() => expect(rowText(container)[0]).toBe('# line one'));

      fireEvent.keyDown(textarea(), { key: 'z', metaKey: true });
      await waitFor(() => expect(rowText(container)[0]).toBe('line one'));
    });

    it('is a silent no-op in a file with no comment syntax', async () => {
      const { client } = makeClient();
      const view = makeView({ name: 'server.log', path: '/home/user/server.log' });
      const { container } = await renderLoaded(client, view, makeTab({ editor: view }));

      fireEvent.keyDown(screen.getByLabelText('Edit server.log'), { key: '/', metaKey: true });

      await act(async () => { await Promise.resolve(); });
      expect(rowText(container)[0]).toBe('line one');
    });

    it('leaves a chord no plugin claims alone', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);

      const handled = fireEvent.keyDown(textarea(), { key: 'j', metaKey: true });

      // fireEvent returns false only when preventDefault() ran, so an unclaimed chord staying
      // "true" is the assertion that the editor did not swallow it.
      expect(handled).toBe(true);
      await act(async () => { await Promise.resolve(); });
      expect(rowText(container)[0]).toBe('line one');
    });

    it('keeps Cmd+S saving and Cmd+Z undoing with a plugin binding registered', async () => {
      const { client, saveFile } = makeClient();
      const { container } = await renderLoaded(client);

      type('x');
      await waitFor(() => expect(hasEnabledSaveButton(container)).toBe(true));
      fireEvent.keyDown(textarea(), { key: 's', metaKey: true });
      await waitFor(() => expect(saveFile).toHaveBeenCalledWith('/open/1', 'xline one\nline two', expect.any(String)));

      fireEvent.keyDown(textarea(), { key: 'z', metaKey: true });
      await waitFor(() => expect(rowText(container)[0]).toBe('line one'));
    });

    // The indenting plugin's Cmd pair fires like any other plugin chord; its Tab pair only fires
    // where the core key table yields (keys.ts `yieldsToPlugins`), which is what these pin.
    it('indents the caret\'s line with Cmd+] and takes it back with Cmd+[', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);

      fireEvent.keyDown(textarea(), { key: ']', metaKey: true });
      await waitFor(() => expect(rowText(container)[0]).toBe('  line one'));
      expect(rowText(container)[1]).toBe('line two');

      fireEvent.keyDown(textarea(), { key: '[', metaKey: true });
      await waitFor(() => expect(rowText(container)[0]).toBe('line one'));
    });

    it('indents every line of a selection spanning two lines with Tab', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);

      fireEvent.keyDown(textarea(), { key: 'ArrowDown', shiftKey: true });
      fireEvent.keyDown(textarea(), { key: 'Tab' });

      await waitFor(() => expect(rowText(container)[0]).toBe('  line one'));
      expect(rowText(container)[1]).toBe('  line two');
    });

    it('outdents a selection spanning two lines with Shift+Tab', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);

      fireEvent.keyDown(textarea(), { key: 'ArrowDown', shiftKey: true });
      fireEvent.keyDown(textarea(), { key: 'Tab' });
      await waitFor(() => expect(rowText(container)[0]).toBe('  line one'));

      fireEvent.keyDown(textarea(), { key: 'Tab', shiftKey: true });
      await waitFor(() => expect(rowText(container)[0]).toBe('line one'));
      expect(rowText(container)[1]).toBe('line two');
    });

    it('replaces a selection inside one line with a tab character, as before', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);

      fireEvent.keyDown(textarea(), { key: 'ArrowRight', shiftKey: true });
      fireEvent.keyDown(textarea(), { key: 'Tab' });

      await act(async () => { await Promise.resolve(); });
      expect(rowText(container)[0]).toBe('\tine one');
    });

    it('still inserts a tab character on Tab with a bare caret', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);

      fireEvent.keyDown(textarea(), { key: 'Tab' });

      await act(async () => { await Promise.resolve(); });
      expect(rowText(container)[0]).toBe('\tline one');
    });

    it('outdents the caret\'s line on Shift+Tab with nothing selected', async () => {
      const { client } = makeClient();
      const { container } = await renderLoaded(client);

      fireEvent.keyDown(textarea(), { key: ']', metaKey: true });
      await waitFor(() => expect(rowText(container)[0]).toBe('  line one'));

      fireEvent.keyDown(textarea(), { key: 'Tab', shiftKey: true });
      await waitFor(() => expect(rowText(container)[0]).toBe('line one'));
    });

    it('falls back to inserting a tab when no plugin claims the yielded chord', async () => {
      const { client } = makeClient();
      mocks.pluginsDisabled.value = true;
      const { container } = await renderLoaded(client);

      fireEvent.keyDown(textarea(), { key: 'ArrowDown', shiftKey: true });
      fireEvent.keyDown(textarea(), { key: 'Tab' });

      await act(async () => { await Promise.resolve(); });
      // The selection spanned both lines, so the core insert replaces it — Tab is never dead.
      expect(rowText(container)[0]).toBe('\tline two');
    });

    it('leaves Tab to the query line, which completes rather than indents', async () => {
      const { client } = makeClient();
      // The query line only opens on an empty line, so this fixture ends with one.
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        ok: true, text: () => Promise.resolve('line one\n'),
      } as unknown as Response));
      const { container } = await renderLoaded(client, makeView({ line: 2 }));
      fireEvent.keyDown(textarea(), { key: '>' });

      fireEvent.keyDown(textarea(), { key: 'Tab' });

      await act(async () => { await Promise.resolve(); });
      expect(rowText(container)[0]).toBe('line one');
      expect(queryRowText(container)).toBe('>');
    });
  });

  // Cmd+D drives the whole path end to end: the plugin finds the occurrences, the core editor holds
  // the set, renders it, and types into every caret of it.
  describe('multiple selections', () => {
    const rowText = (container: HTMLElement) => [
      ...container.querySelectorAll(':scope .editor-row:not(.editor-row-query) .editor-content'),
    ].map((row) => (row.textContent ?? '').replaceAll('\u{200B}', ''));

    const selectedSpans = (container: HTMLElement) => [
      ...container.querySelectorAll(':scope .editor-content .editor-sel'),
    ].map((span) => span.textContent);

    async function renderFoos(client: JanusClient) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        ok: true, text: () => Promise.resolve('foo bar\nfoo baz'),
      } as unknown as Response));
      const result = render(<TestEditorTab editor={makeView()} tab={makeTab()} client={client} active />);
      await waitFor(() => expect(screen.getByText('bar', { exact: false })).toBeInTheDocument());
      return result;
    }

    // The caret starts at the top of the buffer, so the first press expands the word under it.
    const pressCmdD = () => fireEvent.keyDown(textarea(), { key: 'd', metaKey: true });

    it('selects the word under the caret, then adds the next occurrence', async () => {
      const { client } = makeClient();
      const { container } = await renderFoos(client);

      pressCmdD();
      await waitFor(() => expect(selectedSpans(container)).toEqual(['foo']));

      pressCmdD();
      await waitFor(() => expect(selectedSpans(container)).toEqual(['foo', 'foo']));
    });

    it('types into every selection at once, and undoes all of it in one step', async () => {
      const { client } = makeClient();
      const { container } = await renderFoos(client);

      pressCmdD();
      await waitFor(() => expect(selectedSpans(container)).toEqual(['foo']));
      pressCmdD();
      await waitFor(() => expect(selectedSpans(container)).toEqual(['foo', 'foo']));

      type('qux');
      await waitFor(() => expect(rowText(container)[0]).toBe('qux bar'));
      expect(rowText(container)[1]).toBe('qux baz');

      fireEvent.keyDown(textarea(), { key: 'z', metaKey: true });
      await waitFor(() => expect(rowText(container)[0]).toBe('foo bar'));
      expect(rowText(container)[1]).toBe('foo baz');
    });

    it('does nothing once every occurrence is selected', async () => {
      const { client } = makeClient();
      const { container } = await renderFoos(client);

      pressCmdD();
      await waitFor(() => expect(selectedSpans(container)).toEqual(['foo']));
      pressCmdD();
      await waitFor(() => expect(selectedSpans(container)).toEqual(['foo', 'foo']));

      pressCmdD();
      await act(async () => { await Promise.resolve(); });
      expect(selectedSpans(container)).toEqual(['foo', 'foo']);
    });

    it('steps back one selection with Cmd+U', async () => {
      const { client } = makeClient();
      const { container } = await renderFoos(client);

      pressCmdD();
      await waitFor(() => expect(selectedSpans(container)).toEqual(['foo']));
      pressCmdD();
      await waitFor(() => expect(selectedSpans(container)).toEqual(['foo', 'foo']));

      fireEvent.keyDown(textarea(), { key: 'u', metaKey: true });
      await waitFor(() => expect(selectedSpans(container)).toEqual(['foo']));
    });

    it('collapses to one caret on Escape', async () => {
      const { client } = makeClient();
      const { container } = await renderFoos(client);

      pressCmdD();
      await waitFor(() => expect(selectedSpans(container)).toEqual(['foo']));
      pressCmdD();
      await waitFor(() => expect(selectedSpans(container)).toEqual(['foo', 'foo']));

      fireEvent.keyDown(textarea(), { key: 'Escape' });
      await waitFor(() => expect(selectedSpans(container)).toEqual(['foo']));

      // A second Escape is the editor's own again: it drops the remaining selection.
      fireEvent.keyDown(textarea(), { key: 'Escape' });
      await waitFor(() => expect(selectedSpans(container)).toEqual([]));
    });

    it('collapses to one caret when the find overlay opens', async () => {
      const { client } = makeClient();
      const { container } = await renderFoos(client);

      pressCmdD();
      await waitFor(() => expect(selectedSpans(container)).toEqual(['foo']));
      pressCmdD();
      await waitFor(() => expect(selectedSpans(container)).toEqual(['foo', 'foo']));

      fireEvent.keyDown(textarea(), { key: 'f', metaKey: true });
      await waitFor(() => expect(screen.getByPlaceholderText('Search buffer')).toBeInTheDocument());
      expect(selectedSpans(container)).toEqual([]);
    });

    it('collapses to one caret on save', async () => {
      const { client, saveFile } = makeClient();
      const { container } = await renderFoos(client);

      pressCmdD();
      await waitFor(() => expect(selectedSpans(container)).toEqual(['foo']));
      pressCmdD();
      await waitFor(() => expect(selectedSpans(container)).toEqual(['foo', 'foo']));

      fireEvent.keyDown(textarea(), { key: 's', metaKey: true });
      await waitFor(() => expect(saveFile).toHaveBeenCalledWith('/open/1', 'foo bar\nfoo baz', expect.any(String)));
      expect(selectedSpans(container)).toEqual([]);
    });
  });
});
