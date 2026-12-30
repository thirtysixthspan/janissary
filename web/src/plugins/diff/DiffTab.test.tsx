import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DiffFile, DiffPayload } from '@shared/plugins/diff/shared';
import type { TabPluginClientCapabilities } from '../api';
import { DiffTab } from './DiffTab';
import { CHANGE_LINE_CAP } from './size-cap';

function file(overrides: Partial<DiffFile> = {}): DiffFile {
  return {
    path: 'a.txt', additions: 1, deletions: 1,
    hunks: [{
      oldStart: 1, newStart: 1,
        lines: [
          { kind: 'context', number: 1, jump: 1, oldNumber: 1, text: 'kept' },
          { kind: 'removed', number: 2, jump: 3, oldNumber: 2, text: 'gone' },
          { kind: 'added', number: 3, jump: 3, text: 'here' },
        ],
    }],
    ...overrides,
  };
}

function wholeFile(overrides: Partial<DiffFile> = {}): DiffFile {
  return {
    path: 'a.txt', additions: 3, deletions: 3,
    hunks: [{
      oldStart: 1, newStart: 1,
      lines: [
        { kind: 'removed', number: 1, jump: 1, text: 'old' },
        { kind: 'added', number: 1, jump: 1, text: 'new' },
      ],
    }],
    ...overrides,
  };
}

function oversized(overrides: Partial<DiffFile> = {}): DiffFile {
  return {
    path: 'big.txt', additions: CHANGE_LINE_CAP + 40, deletions: 0,
    hunks: [{
      oldStart: 1, newStart: CHANGE_LINE_CAP + 41,
      lines: [
        { kind: 'context', number: 1, jump: 1, text: 'kept' },
        { kind: 'added', number: 2, jump: 2, text: 'more' },
      ],
    }],
    ...overrides,
  };
}

function payload(overrides: Partial<DiffPayload> = {}): DiffPayload {
  return {
    instanceKey: 'diff', root: '$root/', state: 'done', message: '', split: false, source: 'all', files: [file()],
    ...overrides,
  };
}

function makeCapabilities() {
  const intent = vi.fn<(name: string, payload: unknown) => Promise<unknown>>(async () => null);
  const capabilities: TabPluginClientCapabilities = {
    resourceUrl: (reference) => reference,
    intent: async <Result,>(name: string, payload: unknown) =>
      intent(name, payload) as Promise<Result>,
    copyText: vi.fn(),
    splitAction: null, active: true, dock: null,
    close: vi.fn(), reportFailure: vi.fn(),
  };
  return { capabilities, intent };
}

Element.prototype.scrollIntoView ??= () => {};
const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView');
beforeEach(() => { scrollIntoView.mockClear(); });

const renderTab = (value: DiffPayload = payload()) => {
  const { capabilities, intent } = makeCapabilities();
  const rendered = render(<DiffTab payload={value} capabilities={capabilities} />);
  return {
    ...rendered, capabilities, intent,
    update: (next: DiffPayload) => rendered.rerender(<DiffTab payload={next} capabilities={capabilities} />),
  };
};

const body = () => document.querySelector('.diff-body') as HTMLElement;

describe('DiffTab', () => {
  it.each([1, 2, 3])('places the entire removed block before %s replacement additions in unified layout', (count) => {
    const removed = ['const value = 30;', 'const extra = 1;'];
    const added = Array.from({ length: count }, (_, index) => `const value = ${60 + index};`);
    const { container } = renderTab(payload({ files: [file({ path: 'a.ts', hunks: [{
      oldStart: 1, newStart: 1, lines: [
        { kind: 'context', number: 1, oldNumber: 1, jump: 1, text: 'const kept = 0;' },
        ...removed.map((text, index) => ({ kind: 'removed' as const, number: index + 2, oldNumber: index + 2, jump: 2, text })),
        ...added.map((text, index) => ({ kind: 'added' as const, number: index + 2, jump: index + 2, text })),
      ],
    }] })] }));
    expect([...container.querySelectorAll(':scope .diff-line .diff-text')].map((node) => node.textContent))
      .toEqual(['const kept = 0;', ...removed, ...added]);
    expect(container.querySelectorAll('.diff-line.diff-context')).toHaveLength(1);
    expect(container.querySelector(':scope .diff-line.diff-removed .diff-changed')?.textContent).toBe('3');
  });

  it('renders the diffed root and one entry per changed file', () => {
    const { container } = renderTab(payload({ files: [file({ path: 'a.txt' }), file({ path: 'b.txt', hunks: [] })] }));
    expect(screen.getByText('$root/')).toBeTruthy();
    expect(screen.getByTitle('a.txt').textContent).toBe('a.txt');
    expect(screen.getByTitle('b.txt').textContent).toBe('b.txt');
    expect(container.querySelector('.diff-body')?.hasAttribute('title')).toBe(false);
  });

  it('renders remote host, root, and branch in the file navigator metadata order', () => {
    const { container } = renderTab(payload({
      root: '$workspace/demir', host: 'devbox', branch: 'feature/remote', workspace: true,
    }));
    const metadata = container.querySelector('.diff-meta-items');
    const items = metadata ? [...metadata.children] : [];

    expect(metadata).toHaveClass('files-meta');
    expect(items.map((item) => item.textContent)).toEqual([
      'devbox', '$workspace/demir', 'feature/remote',
    ]);
  });

  it('does not show a branch on the project-root diff', () => {
    const { container } = renderTab(payload({ branch: 'main' }));

    expect(container.querySelector('.diff-branch')).toBeNull();
  });

  it('says nothing about a host for a local root', () => {
    const { container } = renderTab(payload());
    expect(container.querySelector('.diff-host')).toBeNull();
  });

  // The tab closes itself when the workspace it reads is gone: the clone was deleted or the remote
  // session ended, and a workspace diff has nothing left to answer.
  it('closes itself when the workspace it reads is gone', () => {
    const { capabilities, update } = renderTab(payload({ workspace: true }));
    expect(capabilities.close).not.toHaveBeenCalled();

    update(payload({ workspace: true, state: 'not-repository' }));

    expect(capabilities.close).toHaveBeenCalledTimes(1);
  });

  it('says a non-repository directory is not one, without closing, on the project-root diff', () => {
    const { capabilities } = renderTab(payload({ state: 'not-repository' }));

    expect(capabilities.close).not.toHaveBeenCalled();
    expect(screen.getByText('This directory is not a git repository')).toBeTruthy();
  });

  it('renders a rename as its old path to its new one', () => {
    renderTab(payload({ files: [file({ oldPath: 'old.txt', path: 'new.txt' })] }));
    expect(screen.getByTitle('new.txt').textContent).toBe('old.txt → new.txt');
  });

  describe('line number gutters', () => {
    it('renders each line with its file line number and its kind', () => {
      const { container } = renderTab();
      const numbers = [...container.querySelectorAll(':scope .diff-line .diff-number')].map((node) => node.textContent);
      expect(numbers).toEqual(['1', '1', '2', '', '', '3']);
      expect([...container.querySelectorAll(':scope .diff-line')].map((node) => node.className)).toEqual([
        'diff-line diff-context', 'diff-line diff-removed', 'diff-line diff-added',
      ]);
    });

    it("renders both sides' numbers on a row, blank where the side has no position", () => {
      const { container } = renderTab(payload({ files: [file({
        hunks: [{
          oldStart: 1, newStart: 1,
          lines: [
            { kind: 'context', number: 1, jump: 1, oldNumber: 1, text: 'kept' },
            { kind: 'removed', number: 2, jump: 3, oldNumber: 2, text: 'gone' },
            { kind: 'added', number: 3, jump: 3, text: 'here' },
          ],
        }],
      })] }));
      expect([...container.querySelectorAll(':scope .diff-line .diff-number')].map((node) => node.textContent))
        .toEqual(['1', '1', '2', '', '', '3']);
    });

    it("shows the split layout's left column the original number of a context line", () => {
      const { container } = renderTab(payload({ split: true, files: [file()] }));
      const row = container.querySelector(':scope .diff-split-row') as HTMLElement;
      const [oldSide, newSide] = [...row.children];
      expect(oldSide.querySelector('.diff-number')?.textContent).toBe('1');
      expect(newSide.querySelector('.diff-number')?.textContent).toBe('1');
    });

    it("shows the split layout's left column the old side's number where the two sides have drifted", () => {
      const { container } = renderTab(payload({ split: true, files: [file({
        hunks: [{
          oldStart: 1, newStart: 1,
          lines: [
            { kind: 'context', number: 1, jump: 1, oldNumber: 5, text: 'kept' },
            { kind: 'removed', number: 2, jump: 2, oldNumber: 6, text: 'gone' },
            { kind: 'added', number: 2, jump: 2, text: 'here' },
          ],
        }],
      })] }));
      const row = container.querySelector(':scope .diff-split-row') as HTMLElement;
      const [oldSide, newSide] = [...row.children];
      expect(oldSide.querySelector('.diff-number')?.textContent).toBe('5');
      expect(newSide.querySelector('.diff-number')?.textContent).toBe('1');
    });
  });

  it('shows the add and delete counts on the file header', () => {
    renderTab(payload({ files: [file({ additions: 4, deletions: 2 })] }));
    expect(screen.getByText('+4')).toBeTruthy();
    expect(screen.getByText('−2')).toBeTruthy();
  });

  it('opens a file at its first line on a click of its header', () => {
    const { intent } = renderTab();
    fireEvent.click(screen.getByTitle('a.txt'));
    expect(intent).toHaveBeenCalledWith('open', { path: 'a.txt', line: 1 });
  });

  it('opens a deleted file\'s header as inert, because there is no file to open', () => {
    const { intent } = renderTab(payload({ files: [file({ deleted: true })] }));
    fireEvent.click(screen.getByTitle('a.txt'));
    expect(intent).not.toHaveBeenCalled();
  });

  it('opens nothing for a double-click on a line inside a deleted file', () => {
    const { intent, container } = renderTab(payload({ files: [file({ deleted: true })] }));
    fireEvent.doubleClick(container.querySelectorAll(':scope .diff-line')[1]);
    expect(intent).not.toHaveBeenCalled();
  });

  it('does not open a file on a double-click of a removed line in either layout', () => {
    for (const split of [false, true]) {
      const { intent, container, unmount } = renderTab(payload({ split }));
      const removed = container.querySelector(split ? '.diff-cell.diff-removed' : '.diff-line.diff-removed');
      fireEvent.doubleClick(removed!);
      expect(intent).not.toHaveBeenCalled();
      unmount();
    }
  });

  it.each(['context', 'added'] as const)('opens a file at a %s line on double-click', (kind) => {
    const { intent, container } = renderTab();
    fireEvent.doubleClick(container.querySelector(`.diff-line.diff-${kind}`)!);
    expect(intent).toHaveBeenCalledWith('open', { path: 'a.txt', line: kind === 'context' ? 1 : 3 });
  });

  it('opens a binary entry through the media intent rather than the editor', () => {
    const { intent } = renderTab(payload({ files: [file({ binary: true, hunks: [] })] }));
    fireEvent.click(screen.getByTitle('a.txt'));
    expect(intent).toHaveBeenCalledWith('open-media', { path: 'a.txt' });
    expect(intent).not.toHaveBeenCalledWith('open', expect.anything());
  });

  it('names the empty states', () => {
    const { unmount } = renderTab(payload({ state: 'done', files: [] }));
    expect(screen.getByText('No changes')).toBeTruthy();
    unmount();
    const repository = renderTab(payload({ state: 'not-repository', files: [] }));
    expect(screen.getByText('This directory is not a git repository')).toBeTruthy();
    repository.unmount();
    renderTab(payload({ state: 'error', message: 'git diff failed', files: [] }));
    expect(screen.getByText('git diff failed')).toBeTruthy();
  });

  it('refreshes on its interval without a manual refresh button', () => {
    vi.useFakeTimers();
    try {
      const { intent } = renderTab();
      expect(intent).not.toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: 'Refresh' })).toBeNull();
      act(() => { vi.advanceTimersByTime(1000); });
      expect(intent).toHaveBeenCalledWith('refresh', {});
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not render a whitespace filtering control', () => {
    const { intent } = renderTab();
    expect(screen.queryByTitle('Hide whitespace changes')).toBeNull();
    expect(screen.queryByText('Hide whitespace')).toBeNull();
    expect(intent).not.toHaveBeenCalled();
  });

  it('renders the split layout its payload names, where each side carries its own line numbers', () => {
    const { container } = renderTab(payload({ split: true }));
    expect(container.querySelector('.diff-split')).toBeTruthy();
    const cells = [...container.querySelectorAll(':scope .diff-cell .diff-number')].map((node) => node.textContent);
    expect(cells).toEqual(['1', '1', '2', '3']);
    expect(container.querySelectorAll(':scope .diff-cell.diff-removed').length).toBe(1);
    expect(container.querySelectorAll(':scope .diff-cell.diff-added').length).toBe(1);
  });

  it('renders the unified layout when its payload names it', () => {
    const { container } = renderTab(payload({ split: false }));
    expect(container.querySelector('.diff-split')).toBeNull();
    expect([...container.querySelectorAll(':scope .diff-line')].map((node) => node.className)).toEqual([
      'diff-line diff-context', 'diff-line diff-removed', 'diff-line diff-added',
    ]);
  });

  it.each([
    { split: false, title: 'Switch to split layout' },
    { split: true, title: 'Switch to unified layout' },
  ])('toggles from the $split layout using the plus-minus button', ({ split, title }) => {
    const { intent, container } = renderTab(payload({ split }));
    const toggle = screen.getByRole('button', { name: 'Diff layout' });
    expect(toggle.getAttribute('aria-pressed')).toBe(String(split));
    expect(toggle.getAttribute('title')).toBe(title);
    expect(container.querySelector('svg[data-icon="plus-minus"]')).not.toBeNull();
    fireEvent.click(toggle);
    expect(intent).toHaveBeenCalledWith('layout', { split: !split });
  });

  it.each([
    { source: 'all' as const, next: 'staged', icon: 'layer-group', title: 'Showing all changes. Switch to staged changes' },
    { source: 'staged' as const, next: 'commit', icon: 'list-check', title: 'Showing staged changes. Switch to last commit' },
    { source: 'commit' as const, next: 'all', icon: 'code-commit', title: 'Showing last commit. Switch to all changes' },
  ])('cycles the change source from $source to $next with the source button', ({ source, next, icon, title }) => {
    const { intent } = renderTab(payload({ source }));
    const control = screen.getByRole('button', { name: 'Change source' });
    expect(control.getAttribute('title')).toBe(title);
    expect(control.querySelector('svg')?.dataset.icon).toBe(icon);
    expect(control.closest('.plugin-actions')).not.toBeNull();
    fireEvent.click(control);
    expect(intent).toHaveBeenCalledWith('source', { source: next });
  });

  it.each(['staged', 'commit'] as const)('opens nothing from the %s view', (source) => {
    const { intent, container } = renderTab(payload({
      source, files: [file({ path: 'a.txt' }), file({ path: 'pic.png', binary: true, hunks: [] })],
    }));
    const name = screen.getByTitle('a.txt');
    expect(name).toBeDisabled();
    expect(screen.getByTitle('pic.png')).toBeDisabled();
    fireEvent.click(name);
    fireEvent.click(screen.getByTitle('pic.png'));
    fireEvent.doubleClick(container.querySelector('.diff-line.diff-added') as HTMLElement);
    fireEvent.keyDown(body(), { key: 'ArrowDown' });
    fireEvent.keyDown(body(), { key: 'Enter' });
    expect(intent.mock.calls.filter(([name_]) => name_ === 'open' || name_ === 'open-media')).toEqual([]);
    expect(body()).toHaveClass('diff-inert');
  });

  it('opens files from the all-changes view', () => {
    const { intent, container } = renderTab(payload({ source: 'all' }));
    expect(body()).not.toHaveClass('diff-inert');
    fireEvent.click(screen.getByTitle('a.txt'));
    fireEvent.doubleClick(container.querySelector('.diff-line.diff-added') as HTMLElement);
    fireEvent.keyDown(body(), { key: 'ArrowDown' });
    fireEvent.keyDown(body(), { key: 'Enter' });
    expect(intent.mock.calls.filter(([name]) => name === 'open')).toEqual([
      ['open', { path: 'a.txt', line: 1 }], ['open', { path: 'a.txt', line: 3 }], ['open', { path: 'a.txt', line: 3 }],
    ]);
  });

  it('starts every file entry over when the change source changes', () => {
    const { container, update } = renderTab(payload({ files: [wholeFile()] }));
    fireEvent.click(screen.getByRole('button', { name: 'Cycle file view' }));
    expect(container.querySelector('.diff-line')).not.toBeNull();
    update(payload({ source: 'staged', files: [wholeFile()] }));
    expect(container.querySelector('.diff-line')).toBeNull();
  });

  it('walks the changed hunks with the arrows and opens at the walked hunk on Return', () => {
    const { intent } = renderTab(payload({
      files: [file({ path: 'a.txt' }), file({ path: 'b.txt', hunks: file().hunks })],
    }));
    fireEvent.keyDown(body(), { key: 'ArrowDown' });
    fireEvent.keyDown(body(), { key: 'ArrowDown' });
    fireEvent.keyDown(body(), { key: 'Enter' });
    expect(intent).toHaveBeenCalledWith('open', { path: 'b.txt', line: 3 });
  });

  it('stops the walk at the last change rather than wrapping', () => {
    const { intent } = renderTab(payload({ files: [file()] }));
    fireEvent.keyDown(body(), { key: 'ArrowDown' });
    fireEvent.keyDown(body(), { key: 'ArrowDown' });
    fireEvent.keyDown(body(), { key: 'Enter' });
    expect(intent).toHaveBeenCalledWith('open', { path: 'a.txt', line: 3 });
  });

  it('uses Left to collapse the selected file and Right to reveal its changes then the full file', () => {
    const { intent, container } = renderTab();
    fireEvent.keyDown(body(), { key: 'ArrowLeft' });
    expect(container.querySelectorAll('.diff-line')).toHaveLength(0);
    fireEvent.keyDown(body(), { key: 'ArrowRight' });
    expect(container.querySelectorAll('.diff-line')).toHaveLength(3);
    fireEvent.keyDown(body(), { key: 'ArrowRight' });
    expect(intent).toHaveBeenCalledWith('context', { path: 'a.txt', fullFile: true });
  });

  it('targets the walked file even when the rendered entries change order', () => {
    const { intent } = renderTab(payload({ files: [file(), file({ path: 'b.txt' })] }));
    const first = screen.getByTitle('a.txt').closest('.diff-file')!;
    body().append(first);
    fireEvent.keyDown(body(), { key: 'ArrowRight' });
    expect(intent).toHaveBeenCalledExactlyOnceWith('context', { path: 'a.txt', fullFile: true });
  });

  it('keeps full context across repeated Left and reopens it locally before cycling to compact', () => {
    const { intent, update } = renderTab(payload({ files: [file({ contextLines: 1_000_000 })] }));
    const control = screen.getByRole('button', { name: 'Cycle file view' });
    fireEvent.keyDown(body(), { key: 'ArrowLeft' });
    fireEvent.keyDown(body(), { key: 'ArrowLeft' });
    expect(control).toHaveAttribute('aria-expanded', 'false');
    fireEvent.keyDown(body(), { key: 'ArrowRight' });
    expect(control).toHaveAttribute('title', 'Close file');
    expect(screen.getByText('kept')).toBeVisible();
    expect(intent).not.toHaveBeenCalled();
    fireEvent.keyDown(body(), { key: 'ArrowRight' });
    expect(control).toHaveAttribute('aria-expanded', 'false');
    expect(intent).toHaveBeenCalledExactlyOnceWith('context', { path: 'a.txt', fullFile: false });
    update(payload());
    fireEvent.keyDown(body(), { key: 'ArrowRight' });
    expect(control).toHaveAttribute('title', 'Show full file');
    expect(intent).toHaveBeenCalledTimes(1);
  });

  it('toggles a full file by double-click without changing its context', () => {
    const { intent } = renderTab(payload({ files: [file({ contextLines: 1_000_000 })] }));
    const header = screen.getByTitle('a.txt').closest('.diff-file-header')!;
    fireEvent.doubleClick(header);
    expect(screen.queryByText('kept')).toBeNull();
    fireEvent.doubleClick(header);
    expect(screen.getByText('kept')).toBeVisible();
    expect(screen.getByTitle('Close file')).toBeVisible();
    expect(intent).not.toHaveBeenCalled();
  });

  it('ignores Right while context is pending but still lets Left close the file', () => {
    const { intent } = renderTab(payload({ files: [file({ expandingContext: true })] }));
    const control = screen.getByRole('button', { name: 'Cycle file view' });
    expect(control).toBeDisabled();
    fireEvent.keyDown(body(), { key: 'ArrowRight' });
    expect(control).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(body(), { key: 'ArrowLeft' });
    fireEvent.keyDown(body(), { key: 'ArrowRight' });
    expect(control).toHaveAttribute('aria-expanded', 'false');
    expect(intent).not.toHaveBeenCalled();
  });

  it('keeps choices by path across refresh and forgets only the removed file', () => {
    const second = file({ path: 'b.txt' });
    const { update } = renderTab(payload({ files: [wholeFile(), second] }));
    const expanded = () => screen.getAllByRole('button', { name: 'Cycle file view' })
      .map((control) => control.getAttribute('aria-expanded'));
    fireEvent.keyDown(body(), { key: 'ArrowRight' });
    fireEvent.keyDown(body(), { key: 'j' });
    fireEvent.keyDown(body(), { key: 'ArrowLeft' });
    update(payload({ files: [second, wholeFile()] }));
    expect(expanded()).toEqual(['false', 'true']);
    update(payload({ files: [second] }));
    update(payload({ files: [wholeFile(), second] }));
    expect(expanded()).toEqual(['false', 'false']);
  });

  it('keeps a manual close when the default changes and resets it on a new root', () => {
    const { update } = renderTab();
    fireEvent.keyDown(body(), { key: 'ArrowLeft' });
    update(payload({ files: [wholeFile()] }));
    update(payload());
    expect(screen.queryByText('kept')).toBeNull();
    update(payload({ root: '$workspace/other' }));
    expect(screen.getByText('kept')).toBeVisible();
  });

  it('shows a refused expansion on its own header and clears it on retry', async () => {
    const { intent, update } = renderTab(payload({ files: [file(), file({ path: 'b.txt' })] }));
    intent.mockRejectedValueOnce(new Error('File changed'));
    fireEvent.keyDown(body(), { key: 'j' });
    fireEvent.keyDown(body(), { key: 'ArrowRight' });
    const header = within(screen.getByTitle('b.txt').closest<HTMLElement>('.diff-file-header')!);
    const alert = await header.findByRole('alert');
    expect(alert.textContent).toBe('Context expansion failed: File changed');
    expect(intent).toHaveBeenCalledExactlyOnceWith('context', { path: 'b.txt', fullFile: true });
    update(payload({ files: [file(), file({ path: 'b.txt', contextError: 'Read failed' })] }));
    expect(header.getByRole('alert').textContent).toBe('Context expansion failed: Read failed');
    update(payload({ files: [file(), file({ path: 'b.txt' })] }));
    fireEvent.click(header.getByRole('button', { name: 'Cycle file view' }));
    expect(header.queryByRole('alert')).toBeNull();
    expect(intent).toHaveBeenNthCalledWith(2, 'context', { path: 'b.txt', fullFile: true });
  });

  it('shows a non-Error refusal after closing and forgets it when the file leaves', async () => {
    const full = payload({ files: [file({ contextLines: 1_000_000 })] });
    const { intent, update } = renderTab(full);
    intent.mockRejectedValueOnce('Context unavailable');
    fireEvent.keyDown(body(), { key: 'ArrowRight' });
    expect(screen.queryByText('kept')).toBeNull();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Context expansion failed: Context unavailable');
    expect(intent).toHaveBeenCalledExactlyOnceWith('context', { path: 'a.txt', fullFile: false });
    update(payload({ files: [] }));
    update(full);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('kept')).toBeVisible();
  });

  it('ignores a late refusal from an earlier appearance of the same file', async () => {
    const { intent, update } = renderTab();
    intent.mockRejectedValueOnce(new Error('Stale request'));
    fireEvent.keyDown(body(), { key: 'ArrowRight' });
    update(payload({ files: [] }));
    update(payload());
    fireEvent.keyDown(body(), { key: 'ArrowRight' });
    await act(async () => { await Promise.resolve(); });
    expect(intent).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('cycles a file from closed to compact to full-file and back to closed', async () => {
    const { intent, container, update } = renderTab(payload({ files: [wholeFile()] }));
    const control = screen.getByRole('button', { name: 'Cycle file view' });
    expect(container.querySelectorAll('.diff-line')).toHaveLength(0);
    fireEvent.click(control);
    expect(container.querySelectorAll('.diff-line')).toHaveLength(2);
    fireEvent.click(control);
    expect(intent).toHaveBeenCalledWith('context', { path: 'a.txt', fullFile: true });
    update(payload({ files: [wholeFile({ contextLines: 1_000_000 })] }));
    fireEvent.click(control);
    expect(container.querySelectorAll('.diff-line')).toHaveLength(0);
  });

  it('moves the walk to a hunk clicked with the mouse', () => {
    const { intent, container } = renderTab(payload({
      files: [file({ path: 'a.txt' }), file({ path: 'b.txt', hunks: file().hunks })],
    }));
    fireEvent.mouseDown(container.querySelectorAll('.diff-hunk')[1]);
    fireEvent.keyDown(body(), { key: 'Enter' });
    expect(intent).toHaveBeenCalledWith('open', { path: 'b.txt', line: 3 });
  });

  it('marks an added line with its sign and a removed one with its own, context with none', () => {
    const { container } = renderTab();
    expect([...container.querySelectorAll(':scope .diff-line .diff-marker')].map((node) => node.textContent)).toEqual(['', '−', '+']);
  });

  it('marks each side of the split layout by its own sign, with no marker on a context line', () => {
    const { container } = renderTab(payload({ split: true }));
    expect([...container.querySelectorAll(':scope .diff-cell .diff-marker')].map((node) => node.textContent)).toEqual(['', '', '−', '+']);
  });

  it("marks the changed characters inside a replaced line in the unified layout", () => {
    const { container } = renderTab(payload({ files: [file({
      hunks: [{
        oldStart: 1, newStart: 1,
        lines: [
          { kind: 'context', number: 1, jump: 1, text: 'func main() {' },
          { kind: 'removed', number: 2, jump: 2, text: 'timeout = 30' },
          { kind: 'added', number: 2, jump: 2, text: 'timeout = 60' },
        ],
      }],
    })] }));
    const changed = [...container.querySelectorAll(':scope .diff-changed')].map((node) => node.textContent);
    expect(changed).toEqual(['3', '6']);
    expect(container.querySelector(':scope .diff-line.diff-added .diff-text')?.textContent).toBe('timeout = 60');
  });

  it("carries each side's changed characters in its own column in the split layout", () => {
    const { container } = renderTab(payload({ split: true, files: [file({
      hunks: [{
        oldStart: 1, newStart: 1,
        lines: [
          { kind: 'context', number: 1, jump: 1, text: 'func main() {' },
          { kind: 'removed', number: 2, jump: 2, text: 'timeout = 30' },
          { kind: 'added', number: 2, jump: 2, text: 'timeout = 60' },
        ],
      }],
    })] }));
    const [oldSide, newSide] = [...container.querySelectorAll(':scope .diff-split-row')].at(-1)!.children;
    expect([...oldSide.querySelectorAll('.diff-changed')].map((node) => node.textContent)).toEqual(['3']);
    expect([...newSide.querySelectorAll('.diff-changed')].map((node) => node.textContent)).toEqual(['6']);
  });

  it("introduces every hunk with the range git printed, in both layouts", () => {
    const hunks = [
      {
        oldStart: 12, newStart: 12,
        lines: [
          { kind: 'context' as const, number: 12, jump: 12, oldNumber: 12, text: 'kept' },
          { kind: 'removed' as const, number: 13, jump: 13, oldNumber: 13, text: 'gone' },
          { kind: 'added' as const, number: 13, jump: 13, text: 'here' },
        ],
      },
      {
        oldStart: 30, newStart: 30,
        lines: [{ kind: 'added' as const, number: 30, jump: 30, text: 'more' }],
      },
    ];
    const { container } = renderTab(payload({ files: [file({ hunks })] }));
    expect([...container.querySelectorAll(':scope .diff-hunk-header')].map((node) => node.textContent))
      .toEqual(['@@ -12,2 +12,2 @@', '@@ -30,0 +30,1 @@']);
  });

  it("introduces every hunk with its range header in the split layout too", () => {
    const { container } = renderTab(payload({ split: true }));
    expect([...container.querySelectorAll(':scope .diff-hunk-header')].map((node) => node.textContent))
      .toEqual(['@@ -1,2 +1,2 @@']);
  });

  it('fills the side a split row has nothing for with an empty, numberless cell', () => {
    // The requirement: an alignment row holds the half of the pair that has no lines, shaded and the
    // same height, without a fake number or a sign of its own — which is what keeps the two columns
    // aligned where a run of removals outruns the run that replaced it.
    const { container } = renderTab(payload({ split: true, files: [file({
      hunks: [{
        oldStart: 1, newStart: 1,
        lines: [
          { kind: 'context', number: 1, jump: 1, oldNumber: 1, text: 'kept' },
          { kind: 'removed', number: 2, jump: 2, oldNumber: 2, text: 'one' },
          { kind: 'removed', number: 3, jump: 3, oldNumber: 3, text: 'two' },
          { kind: 'added', number: 2, jump: 2, text: 'new' },
        ],
      }],
    })] }));
    const row = container.querySelectorAll(':scope .diff-split-row')[2];
    const [oldSide, newSide] = [...row.children];
    expect(newSide.className).toBe('diff-cell diff-new diff-empty');
    expect(newSide.querySelector('.diff-number')?.textContent).toBe('');
    expect(newSide.querySelector('.diff-marker')?.textContent).toBe('');
    expect(oldSide.querySelector('.diff-number')?.textContent).toBe('3');
  });

  it("names each entry's change status in its header, there when the entry is collapsed too", () => {
    const { container } = renderTab(payload({
      files: [
        file({ path: 'a.txt', added: true }),
        file({ path: 'old.txt', deleted: true }),
        file({ path: 'new.txt', added: true }),
      ],
    }));
    expect([...container.querySelectorAll(':scope .diff-status')].map((node) => node.textContent))
      .toEqual(['added', 'deleted', 'added']);
  });

  it('moves between files with j and k, one file at a time', () => {
    const { intent } = renderTab(payload({
      files: [file({ path: 'a.txt' }), file({ path: 'b.txt', hunks: file().hunks })],
    }));
    fireEvent.keyDown(body(), { key: 'j' });
    fireEvent.keyDown(body(), { key: 'Enter' });
    expect(intent).toHaveBeenCalledWith('open', { path: 'b.txt', line: 3 });
    fireEvent.keyDown(body(), { key: 'k' });
    fireEvent.keyDown(body(), { key: 'Enter' });
    expect(intent).toHaveBeenCalledWith('open', { path: 'a.txt', line: 3 });
  });

  it('stops j at the last file and k at the first rather than wrapping', () => {
    const { intent, container } = renderTab(payload({
      files: [file({ path: 'a.txt' }), file({ path: 'b.txt', hunks: file().hunks })],
    }));
    fireEvent.keyDown(body(), { key: 'j' });
    fireEvent.keyDown(body(), { key: 'j' });
    fireEvent.keyDown(body(), { key: 'Enter' });
    expect(intent).toHaveBeenCalledWith('open', { path: 'b.txt', line: 3 });
    fireEvent.keyDown(body(), { key: 'k' });
    fireEvent.keyDown(body(), { key: 'k' });
    fireEvent.keyDown(body(), { key: 'Enter' });
    expect(intent).toHaveBeenCalledWith('open', { path: 'a.txt', line: 3 });
    expect(container.querySelector('.diff-walked')).toBeTruthy();
  });

  it('scrolls the walked hunk into view', () => {
    const { container } = renderTab();
    fireEvent.keyDown(body(), { key: 'ArrowDown' });
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
    expect(container.querySelector('.diff-walked')).toBeTruthy();
  });

  it('keeps the walked file marked when the selected change is collapsed', () => {
    const { container } = renderTab(payload({ files: [wholeFile()] }));
    fireEvent.keyDown(body(), { key: 'ArrowDown' });
    fireEvent.keyDown(body(), { key: 'ArrowRight' });
    fireEvent.keyDown(body(), { key: 'ArrowLeft' });
    expect(container.querySelector('.diff-file-walked')).toBeTruthy();
    expect(container.querySelector('.diff-walked')).toBeNull();
  });

  describe('collapsing an entry', () => {
  it('opens a whole-file change collapsed, with the way out named', () => {
    const { container } = renderTab(payload({ files: [wholeFile()] }));
    expect(screen.getByRole('button', { name: 'Cycle file view' })).toBeTruthy();
    expect(container.querySelectorAll('.diff-line').length).toBe(0);
  });

  it('expands a whole-file change to every line on a double-click of its header', () => {
    const { intent, container } = renderTab(payload({ files: [wholeFile()] }));
    fireEvent.doubleClick(container.querySelector('.diff-file-header') as HTMLElement);
    expect([...container.querySelectorAll(':scope .diff-line .diff-text')].map((node) => node.textContent)).toEqual(['old', 'new']);
    expect(intent).not.toHaveBeenCalledWith('open', expect.anything());
  });

  it('collapses an expanded whole-file change again on a second double-click', () => {
    const { container } = renderTab(payload({ files: [wholeFile()] }));
    const header = container.querySelector('.diff-file-header') as HTMLElement;
    fireEvent.doubleClick(header);
    fireEvent.doubleClick(header);
    expect(container.querySelectorAll('.diff-line').length).toBe(0);
  });

  it('opens a deleted file\'s whole-file change collapsed and expands it on a double-click', () => {
    const { container } = renderTab(payload({
      files: [wholeFile({ deleted: true, hunks: [{
        oldStart: 1, newStart: 1,
        lines: [{ kind: 'removed', number: 1, jump: 1, text: 'old' }],
      }] })],
    }));
    expect(container.querySelectorAll('.diff-line').length).toBe(0);
    fireEvent.doubleClick(container.querySelector('.diff-file-header') as HTMLElement);
    expect([...container.querySelectorAll(':scope .diff-line .diff-text')].map((node) => node.textContent)).toEqual(['old']);
  });

  it('shows a change with surviving lines without a double-click', () => {
    const { container } = renderTab();
    expect(container.querySelectorAll('.diff-line').length).toBe(3);
  });

  it('opens a change over the cap collapsed without a line-count message', () => {
    const { container } = renderTab(payload({ files: [oversized()] }));
    expect(container.querySelector('.diff-large-file')).toBeNull();
    expect(container.querySelectorAll('.diff-line').length).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Cycle file view' }));
    expect(container.querySelectorAll('.diff-line').length).toBe(2);
  });

  it('shows a change within the cap with no note and no double-click', () => {
    const { container } = renderTab(payload({ files: [file({ additions: CHANGE_LINE_CAP, deletions: 0 })] }));
    expect(container.querySelector('.diff-large-file')).toBeNull();
    expect(container.querySelectorAll('.diff-line').length).toBe(3);
  });

  it('keeps a whole-file change over the cap closed without a message', () => {
    const { container } = renderTab(payload({
      files: [oversized({ additions: CHANGE_LINE_CAP + 40, hunks: [{
        oldStart: 1, newStart: 1,
        lines: [{ kind: 'added', number: 1, jump: 1, text: 'new' }],
      }] })],
    }));
    expect(container.querySelector('.diff-whole-file')).toBeNull();
    expect(container.querySelector('.diff-large-file')).toBeNull();
    expect(container.querySelectorAll('.diff-line').length).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Cycle file view' }));
    expect(container.querySelectorAll('.diff-line').length).toBe(1);
  });

  it("double-clicking an entry header collapses and restores its hunks", () => {
    const { container } = renderTab();
    const header = container.querySelector('.diff-file-header') as HTMLElement;
    fireEvent.doubleClick(header);
    expect(container.querySelectorAll('.diff-line').length).toBe(0);
    fireEvent.doubleClick(header);
    expect(container.querySelectorAll('.diff-line').length).toBe(3);
  });

  it("double-clicking one entry header leaves the others' rows rendered", () => {
    const { container } = renderTab(payload({ files: [file({ path: 'a.txt' }), file({ path: 'b.txt' })] }));
    const entries = [...container.querySelectorAll(':scope .diff-file')];
    fireEvent.doubleClick(entries[0].querySelector('.diff-file-header') as HTMLElement);
    expect(entries[0].querySelectorAll('.diff-line').length).toBe(0);
    expect(entries[1].querySelectorAll('.diff-line').length).toBe(3);
  });

  it("opens an entry collapsed of its own accord with the same chevron", () => {
    const { container } = renderTab(payload({ files: [wholeFile()] }));
    fireEvent.click(screen.getByRole('button', { name: 'Cycle file view' }));
    expect(container.querySelectorAll('.diff-line').length).toBe(2);
  });

  });

});
