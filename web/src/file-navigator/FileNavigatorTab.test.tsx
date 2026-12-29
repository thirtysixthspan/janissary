import React from 'react';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import type { FileNavigatorRestoreHint, FileNavigatorView, TabView } from '@shared/protocol';
import type { JanusClient, RequestResult } from '../shared/ws/ws';
import { FileNavigatorTab } from './FileNavigatorTab';
import { Sidebar } from '../Sidebar';
import { multiOpenablePaths } from '../multi-open';
import type { CommandInputDropHandle } from '../shared/drop-handles';
import { nextInteractionOrder } from '../shared/interaction-order';
import { clearClipboard, getClipboardSnapshot, setClipboard } from './file/navigator-clipboard';

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

function makeFiles(overrides: Partial<FileNavigatorView> = {}): FileNavigatorView {
  return {
    root: '/home/user/project',
    absoluteRoot: '/home/user/project',
    rows: [
      { path: 'src', name: 'src', depth: 0, dir: true, expanded: true },
      { path: 'src/index.ts', name: 'index.ts', depth: 1, dir: false },
      { path: 'README.md', name: 'README.md', depth: 0, dir: false },
    ],
    ...overrides,
  };
}

// jsdom gives `navigator` no async clipboard at all, so it is defined rather than spied on.
function stubSystemClipboard() {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  return writeText;
}

describe('FileNavigatorTab', () => {
  it('renders rows with indentation, chevrons on dirs, aria-expanded/aria-selected', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    const srcRow = screen.getByText('src').closest('[role="treeitem"]') as HTMLElement;
    expect(srcRow.getAttribute('aria-expanded')).toBe('true');
    expect(srcRow.style.paddingLeft).toBe('12px');
    const fileRow = screen.getByText('index.ts').closest('[role="treeitem"]') as HTMLElement;
    expect(fileRow.style.paddingLeft).toBe('28px');
    expect(container.querySelectorAll('[role="treeitem"]')).toHaveLength(3);
    expect(screen.getByText('README.md').closest('[role="treeitem"]')!.getAttribute('aria-expanded')).toBeNull();
  });

  it('applies a cursor-only restore without replacing selection and only once per revision', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { rerender } = render(
      <FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />,
    );
    fireEvent.mouseDown(screen.getByText('src'), { button: 0 });
    fireEvent.mouseDown(screen.getByText('README.md'), { button: 0, metaKey: true });

    rerender(<FileNavigatorTab
      files={makeFiles({ restore: { revision: 1, cursor: 'src/index.ts' } })}
      client={client}
      index={0}
      label="files"
    />);

    expect(screen.getByText('src').closest('[role="treeitem"]')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('README.md').closest('[role="treeitem"]')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('index.ts').closest('[role="treeitem"]')).toHaveAttribute('aria-selected', 'false');

    fireEvent.mouseDown(screen.getByText('index.ts'), { button: 0 });
    rerender(<FileNavigatorTab
      files={makeFiles({ restore: { revision: 1, cursor: 'src/index.ts' } })}
      client={client}
      index={0}
      label="files"
    />);

    expect(screen.getByText('index.ts').closest('[role="treeitem"]')).toHaveAttribute('aria-selected', 'true');
  });

  it('uses a command cursor as the anchor when the same update collapses its previous anchor', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const expandedRows = [
      { path: 'src', name: 'src', depth: 0, dir: true, expanded: true },
      { path: 'src/nested', name: 'nested', depth: 1, dir: true, expanded: true },
      { path: 'src/nested/a.ts', name: 'a.ts', depth: 2, dir: false },
      { path: 'src/nested/b.ts', name: 'b.ts', depth: 2, dir: false },
      { path: 'README.md', name: 'README.md', depth: 0, dir: false },
    ];
    const { container, rerender } = render(
      <FileNavigatorTab files={makeFiles({ rows: expandedRows })} client={client} index={0} label="files" />,
    );
    fireEvent.mouseDown(screen.getByText('a.ts'), { button: 0 });
    fireEvent.mouseDown(screen.getByText('b.ts'), { button: 0, shiftKey: true });

    rerender(<FileNavigatorTab
      files={makeFiles({
        rows: [
          { path: 'src', name: 'src', depth: 0, dir: true, expanded: true },
          { path: 'src/nested', name: 'nested', depth: 1, dir: true, expanded: false },
          { path: 'README.md', name: 'README.md', depth: 0, dir: false },
        ],
        restore: { revision: 1, cursor: 'README.md' },
      })}
      client={client}
      index={0}
      label="files"
    />);

    expect(container.querySelectorAll('[aria-selected="true"]')).toHaveLength(0);
    expect(screen.getByText('README.md').closest<HTMLElement>('[role="treeitem"]')?.dataset.cursor).toBe('true');

    fireEvent.keyDown(container.querySelector('[role="tree"]')!, { key: 'ArrowUp', shiftKey: true });

    const selectedPaths = [...container.querySelectorAll<HTMLElement>('[aria-selected="true"]')]
      .map((row) => row.dataset.path);
    expect(selectedPaths).toEqual(['src/nested', 'README.md']);
  });

  it('renders a git-changed row with the files-name--changed class and leaves clean rows without it', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const files = makeFiles({
      rows: [
        { path: 'src', name: 'src', depth: 0, dir: true, expanded: true, gitStatus: 'changed' },
        { path: 'src/index.ts', name: 'index.ts', depth: 1, dir: false, gitStatus: 'changed' },
        { path: 'README.md', name: 'README.md', depth: 0, dir: false },
      ],
    });
    render(<FileNavigatorTab files={files} client={client} index={0} label="files" />);
    expect(screen.getByText('index.ts').className).toContain('files-name--changed');
    expect(screen.getByText('src').className).toContain('files-name--changed');
    expect(screen.getByText('README.md').className).not.toContain('files-name--changed');
  });

  it('renders staged rows green and conflicted rows red', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const files = makeFiles({
      rows: [
        { path: 'staged.txt', name: 'staged.txt', depth: 0, dir: false, gitStatus: 'staged' },
        { path: 'conflict.txt', name: 'conflict.txt', depth: 0, dir: false, gitStatus: 'conflict' },
      ],
    });
    render(<FileNavigatorTab files={files} client={client} index={0} label="files" />);
    expect(screen.getByText('staged.txt').className).toContain('files-name--staged');
    expect(screen.getByText('conflict.txt').className).toContain('files-name--conflict');
  });

  it('renders the branch name in .files-branch when present', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { container } = render(<FileNavigatorTab files={makeFiles({ branch: 'main' })} client={client} index={0} label="files" />);
    const branchEl = container.querySelector('.files-branch');
    expect(branchEl).not.toBeNull();
    expect(branchEl!.textContent).toBe('main');
  });

  it('renders no .files-branch element when branch is undefined', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    expect(container.querySelector('.files-branch')).toBeNull();
  });

  it('renders a .files-github button when githubUrl is present', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { container } = render(
      <FileNavigatorTab files={makeFiles({ githubUrl: 'https://github.com/owner/repo/commits/main/' })} client={client} index={0} label="files" />,
    );
    expect(container.querySelector('.files-github')).not.toBeNull();
  });

  it('renders no .files-github element when githubUrl is undefined', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    expect(container.querySelector('.files-github')).toBeNull();
  });

  it('renders a .files-pull button when branch is present and clicking it sends fileNavigatorPull', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { container } = render(<FileNavigatorTab files={makeFiles({ branch: 'main' })} client={client} index={0} label="files" />);
    const pull = container.querySelector('.files-pull');
    expect(pull).not.toBeNull();
    fireEvent.click(pull!);
    expect(client.send).toHaveBeenCalledWith({ method: 'fileNavigatorPull', params: { label: 'files' } });
  });

  it('signals the pull status the tree payload carries on its pull button', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { container } = render(
      <FileNavigatorTab files={makeFiles({ branch: 'main', pull: 'pulling' })} client={client} index={0} label="files" />,
    );
    expect(container.querySelector('.files-pull--pulling')).not.toBeNull();
  });

  it('renders no .files-pull element when branch is undefined', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    expect(container.querySelector('.files-pull')).toBeNull();
  });

  it('opens the commit-message field rather than sending anything when the commit button is clicked', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { container } = render(
      <FileNavigatorTab files={makeFiles({ branch: 'main' })} client={client} index={0} label="files" />,
    );
    const commit = container.querySelector('.files-commit');
    expect(commit).not.toBeNull();

    fireEvent.click(commit!);

    expect(client.send).not.toHaveBeenCalled();
    expect((screen.getByLabelText('Commit message') as HTMLInputElement).value).toBe('sync: 0 files');
  });

  it('a tree with no changes reports nothing to commit instead of opening the message field', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { container } = render(
      <FileNavigatorTab files={makeFiles({ branch: 'main', changedCount: 0 })} client={client} index={0} label="files" />,
    );

    fireEvent.click(container.querySelector('.files-commit')!);

    expect(client.send).toHaveBeenCalledWith({
      method: 'fileNavigatorNothingToCommit', params: { label: 'files' },
    });
    expect(client.send).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'fileNavigatorCommit' }));
    expect(screen.queryByLabelText('Commit message')).not.toBeInTheDocument();
  });

  it('sends the commit the message field produced, naming no paths for the whole tree', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const files = makeFiles({
      branch: 'main',
      changedCount: 1,
      rows: [{ path: 'README.md', name: 'README.md', depth: 0, dir: false, gitStatus: 'changed' }],
    });
    const { container } = render(<FileNavigatorTab files={files} client={client} index={0} label="files" />);

    fireEvent.click(container.querySelector('.files-commit')!);
    const input = screen.getByLabelText('Commit message') as HTMLInputElement;
    expect(input.value).toBe('sync: 1 file');
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(client.send).toHaveBeenCalledWith({
      method: 'fileNavigatorCommit', params: { label: 'files', message: 'sync: 1 file', paths: [] },
    });
  });

  it('names the default message after every change under the root, not only the visible rows', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const files = makeFiles({
      branch: 'main',
      changedCount: 3,
      rows: [{ path: 'src', name: 'src', depth: 0, dir: true, gitStatus: 'changed' }],
    });
    const { container } = render(<FileNavigatorTab files={files} client={client} index={0} label="files" />);

    fireEvent.click(container.querySelector('.files-commit')!);

    expect((screen.getByLabelText('Commit message') as HTMLInputElement).value).toBe('sync: 3 files');
    expect(screen.getByText('Commit message (3 files)')).toBeInTheDocument();
  });

  it('re-primes the field with the whole-tree default when a row-menu commit is followed by a header commit click', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const files = makeFiles({
      branch: 'main',
      changedCount: 3,
      rows: [{ path: 'README.md', name: 'README.md', depth: 0, dir: false, gitStatus: 'changed' }],
    });
    const { container } = render(<FileNavigatorTab files={files} client={client} index={0} label="files" />);

    fireEvent.contextMenu(screen.getByText('README.md'));
    fireEvent.click(screen.getByText('Commit to origin'));
    expect((screen.getByLabelText('Commit message') as HTMLInputElement).value).toBe('sync: README.md');
    expect(screen.getByText('Commit message')).toBeInTheDocument();

    fireEvent.click(container.querySelector('.files-commit')!);
    expect((screen.getByLabelText('Commit message') as HTMLInputElement).value).toBe('sync: 3 files');
  });

  it('serves the right-clicked folder while leaving another row selected', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const files = makeFiles({ remote: { address: 'alice@devbox', host: 'devbox' } });
    render(<FileNavigatorTab files={files} client={client} index={0} label="files" />);

    fireEvent.mouseDown(screen.getByText('README.md'), { button: 0 });
    fireEvent.contextMenu(screen.getByText('src'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Serve this directory' }));

    expect(client.send).toHaveBeenCalledExactlyOnceWith({
      method: 'fileNavigatorServeDirectory',
      params: { label: 'files', root: files.absoluteRoot, relPath: 'src', address: 'alice@devbox' },
    });
    expect(screen.getByText('README.md').closest('[role="treeitem"]')).toHaveAttribute('aria-selected', 'true');
  });

  it('dismisses the directory menu when the navigator moves to another root', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { rerender } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    fireEvent.contextMenu(screen.getByText('src'));
    expect(screen.getByRole('menuitem', { name: 'Serve this directory' })).toBeVisible();

    rerender(<FileNavigatorTab files={makeFiles({ absoluteRoot: '/other' })} client={client} index={0} label="files" />);
    expect(screen.queryByRole('menuitem', { name: 'Serve this directory' })).toBeNull();
  });

  it('the row menu still opens the message field for its named selection even on a clean tree', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const files = makeFiles({ branch: 'main', changedCount: 0 });
    render(<FileNavigatorTab files={files} client={client} index={0} label="files" />);

    fireEvent.contextMenu(screen.getByText('README.md'));
    fireEvent.click(screen.getByText('Commit to origin'));

    expect(client.send).not.toHaveBeenCalled();
    expect(screen.getByText('Commit message')).toBeInTheDocument();
  });

  it('closes the commit-message field when the search pop-up opens', () => {
    const client = {
      send: vi.fn(),
      request: vi.fn().mockResolvedValue({ ok: true, value: { paths: [] } }),
    } as unknown as JanusClient;
    const { container } = render(
      <FileNavigatorTab files={makeFiles({ branch: 'main' })} client={client} index={0} label="files" />,
    );
    fireEvent.click(container.querySelector('.files-commit')!);
    expect(screen.getByLabelText('Commit message')).toBeInTheDocument();

    fireEvent.click(container.querySelector('.files-search')!);

    expect(screen.queryByLabelText('Commit message')).not.toBeInTheDocument();
  });

  it('signals the commit status the tree payload carries on its commit button', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { container } = render(
      <FileNavigatorTab files={makeFiles({ branch: 'main', commit: 'committing' })} client={client} index={0} label="files" />,
    );
    expect(container.querySelector('.files-commit--committing')).not.toBeNull();
  });

  it('renders no .files-commit element when branch is undefined', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    expect(container.querySelector('.files-commit')).toBeNull();
  });

  it('renders a "Looking for" banner and no rows while waitingFor is set', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { container } = render(
      <FileNavigatorTab files={makeFiles({ rows: [], waitingFor: '/home/user/project/not-yet-there' })} client={client} index={0} label="files" />,
    );
    const banner = container.querySelector('.files-waiting');
    expect(banner).not.toBeNull();
    expect(banner!.textContent).toContain('/home/user/project/not-yet-there');
    expect(container.querySelectorAll('[role="treeitem"]')).toHaveLength(0);
  });

  it('renders no .files-waiting banner when waitingFor is undefined', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    expect(container.querySelector('.files-waiting')).toBeNull();
  });

  it('renders no detail values when the view carries no details mode', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const files = makeFiles({
      rows: [{ path: 'README.md', name: 'README.md', depth: 0, dir: false, size: 22 }],
    });
    const { container } = render(<FileNavigatorTab files={files} client={client} index={0} label="files" />);
    expect(container.querySelector('.files-detail')).toBeNull();
  });

  it('renders the value each detail mode asks for', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const row = {
      path: 'README.md', name: 'README.md', depth: 0, dir: false,
      size: 22, modified: new Date(2024, 6, 13, 23, 29).getTime(), mode: 0o10_0644,
    };

    const sized = render(<FileNavigatorTab files={makeFiles({ rows: [row], details: 'size' })} client={client} index={0} label="files" />);
    expect(sized.container.querySelector('.files-detail')!.textContent).toBe('22b');
    sized.unmount();

    const modified = render(<FileNavigatorTab files={makeFiles({ rows: [row], details: 'modified' })} client={client} index={0} label="files" />);
    expect(modified.container.querySelector('.files-detail')!.textContent).toBe('Jul 13 23:29');
    modified.unmount();

    const permissions = render(<FileNavigatorTab files={makeFiles({ rows: [row], details: 'permissions' })} client={client} index={0} label="files" />);
    expect(permissions.container.querySelector('.files-detail')!.textContent).toBe('-rw-r--r--');
  });

  it('leaves directory rows, the .. row, and a row missing its value blank in size mode', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const files = makeFiles({
      details: 'size',
      rows: [
        { path: '..', name: '..', depth: 0, dir: true },
        { path: 'src', name: 'src', depth: 0, dir: true, expanded: false },
        { path: 'README.md', name: 'README.md', depth: 0, dir: false },
      ],
    });
    const { container } = render(<FileNavigatorTab files={files} client={client} index={0} label="files" />);
    expect(container.querySelectorAll('.files-detail')).toHaveLength(0);
  });

  it('detail button names the next mode and sends fileNavigatorSetDetail for it', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    const { container } = render(<FileNavigatorTab files={makeFiles({ details: 'size' })} client={client} index={2} label="files" />);

    const button = container.querySelector('.files-detail-cycle') as HTMLElement;
    expect(button.getAttribute('title')).toBe('Show modified');
    fireEvent.click(button);
    expect(send).toHaveBeenCalledWith({ method: 'fileNavigatorSetDetail', params: { label: 'files', details: 'modified' } });
  });

  it('detail button offers size first for a tree with no details mode', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    expect(container.querySelector('.files-detail-cycle')!.getAttribute('title')).toBe('Show size');
  });

  it('click on a directory row selects but does not toggle', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    render(<FileNavigatorTab files={makeFiles()} client={client} index={2} label="files" />);
    fireEvent.click(screen.getByText('src'));
    expect(send).not.toHaveBeenCalled();
  });

  it('double-click on a directory row sends fileNavigatorToggle', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    render(<FileNavigatorTab files={makeFiles()} client={client} index={2} label="files" />);
    fireEvent.dblClick(screen.getByText('src'));
    expect(send).toHaveBeenCalledWith({ method: 'fileNavigatorToggle', params: { label: 'files', path: 'src' } });
  });

  it('single click on a file row selects but does not open', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    fireEvent.click(screen.getByText('README.md'));
    expect(send).not.toHaveBeenCalled();
  });

  it('supports range and toggle selection with separate cursor accessibility state', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    const tree = container.querySelector('[role="tree"]')!;
    fireEvent.mouseDown(screen.getByText('src'), { button: 0 });
    fireEvent.mouseDown(screen.getByText('README.md'), { button: 0, shiftKey: true });

    expect(tree).toHaveAttribute('aria-multiselectable', 'true');
    expect(container.querySelectorAll('[aria-selected="true"]')).toHaveLength(3);
    expect(tree.getAttribute('aria-activedescendant')).toBe(
      screen.getByText('README.md').closest('[role="treeitem"]')!.id,
    );

    fireEvent.mouseDown(screen.getByText('index.ts'), { button: 0, metaKey: true });
    const indexRow = screen.getByText('index.ts').closest('[role="treeitem"]')!;
    expect(indexRow).toHaveAttribute('aria-selected', 'false');
    expect(indexRow).toHaveClass('cursor');
  });

  it('modified parent-row presses collapse selection to the parent row', () => {
    const files = makeFiles({ rows: [{ path: '..', name: '..', depth: 0, dir: true }, ...makeFiles().rows] });
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { container } = render(<FileNavigatorTab files={files} client={client} index={0} label="files" />);
    fireEvent.mouseDown(screen.getByText('src'), { button: 0 });
    fireEvent.mouseDown(screen.getByText('README.md'), { button: 0, metaKey: true });
    fireEvent.mouseDown(screen.getByText('..'), { button: 0, shiftKey: true });
    expect(container.querySelectorAll('[aria-selected="true"]')).toHaveLength(1);
    expect(screen.getByText('..').closest('[role="treeitem"]')).toHaveAttribute('aria-selected', 'true');
  });

  it('Escape clears every selected row and the cursor', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    const tree = container.querySelector('[role="tree"]')!;
    fireEvent.mouseDown(screen.getByText('src'), { button: 0 });
    fireEvent.mouseDown(screen.getByText('README.md'), { button: 0, shiftKey: true });
    expect(container.querySelectorAll('[aria-selected="true"]').length).toBeGreaterThan(1);

    fireEvent.keyDown(tree, { key: 'Escape' });
    expect(container.querySelectorAll('[aria-selected="true"]')).toHaveLength(0);
    expect(container.querySelectorAll('.files-row.cursor')).toHaveLength(0);
    expect(tree.getAttribute('aria-activedescendant')).toBeNull();
  });

  it('Escape with nothing selected and nothing on the clipboard is left to the window bindings', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    const tree = container.querySelector('[role="tree"]')!;
    const handled = fireEvent.keyDown(tree, { key: 'Escape' });
    expect(handled).toBe(true); // not preventDefault-ed by the tree
  });

  it('Escape disarms a pending copy: the mark clears and a later paste sends nothing', () => {
    const request = vi.fn().mockResolvedValue({ ok: true, value: { total: 1, failedPaths: [] } });
    const client = { send: vi.fn(), request } as unknown as JanusClient;
    const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    const tree = container.querySelector('[role="tree"]')!;
    fireEvent.mouseDown(screen.getByText('README.md'), { button: 0 });
    fireEvent.keyDown(tree, { key: 'c', ctrlKey: true });
    expect(screen.getByText('README.md').closest('.files-row')).toHaveClass('copied');

    fireEvent.keyDown(tree, { key: 'Escape' });
    expect(screen.getByText('README.md').closest('.files-row')).not.toHaveClass('copied');
    fireEvent.mouseDown(screen.getByText('src'), { button: 0 });
    fireEvent.keyDown(tree, { key: 'v', ctrlKey: true });
    expect(request).not.toHaveBeenCalled();
  });

  it('Escape disarms a pending cut, clearing its dimming', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    const tree = container.querySelector('[role="tree"]')!;
    fireEvent.mouseDown(screen.getByText('README.md'), { button: 0 });
    fireEvent.keyDown(tree, { key: 'x', ctrlKey: true });
    fireEvent.keyDown(tree, { key: 'Escape' }); // clears selection and clipboard together
    expect(screen.getByText('README.md').closest('.files-row')).not.toHaveClass('cut');
  });

  // The armed-clipboard half of the Escape guard on its own: a navigator with nothing selected
  // still takes Escape when another navigator armed the app-wide clipboard.
  it('Escape claims the key for a clipboard armed elsewhere, with no selection of its own', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    const tree = container.querySelector('[role="tree"]')!;
    act(() => { setClipboard('copy', ['/elsewhere/notes.md']); });
    const handled = fireEvent.keyDown(tree, { key: 'Escape' });
    expect(handled).toBe(false); // prevent-defaulted by the tree
    expect(getClipboardSnapshot()).toBeNull();
  });

  it('double-click on a file row opens it via the navigator-scoped RPC', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    fireEvent.dblClick(screen.getByText('index.ts'));
    expect(send).toHaveBeenCalledWith({ method: 'fileNavigatorOpen', params: { label: 'files', relPath: 'src/index.ts', command: 'open' } });
  });

  it('Shift+double-click on a file row edits it via the navigator-scoped RPC', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    fireEvent.dblClick(screen.getByText('index.ts'), { shiftKey: true });
    expect(send).toHaveBeenCalledWith({ method: 'fileNavigatorOpen', params: { label: 'files', relPath: 'src/index.ts', command: 'edit' } });
  });

  it('double-click on a markdown file row edits it via the navigator-scoped RPC', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    fireEvent.dblClick(screen.getByText('README.md'));
    expect(send).toHaveBeenCalledWith({ method: 'fileNavigatorOpen', params: { label: 'files', relPath: 'README.md', command: 'edit' } });
  });

  it('Shift+double-click on a markdown file row opens it via the navigator-scoped RPC', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    fireEvent.dblClick(screen.getByText('README.md'), { shiftKey: true });
    expect(send).toHaveBeenCalledWith({ method: 'fileNavigatorOpen', params: { label: 'files', relPath: 'README.md', command: 'open' } });
  });

  it('double-click sends tree-relative paths, never the display-abbreviated root or a command message', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    const files = makeFiles({ root: '~/project', absoluteRoot: '/Users/derrick/project' });
    render(<FileNavigatorTab files={files} client={client} index={0} label="files" />);
    fireEvent.dblClick(screen.getByText('index.ts'));
    expect(send).toHaveBeenCalledWith({ method: 'fileNavigatorOpen', params: { label: 'files', relPath: 'src/index.ts', command: 'open' } });
    expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'command' }));
  });

  it('shows opener choices for an unsupported file and edits it when chosen', async () => {
    const send = vi.fn();
    const request = vi.fn().mockResolvedValue({ ok: true, value: { choices: [
      { label: 'Edit as text', command: 'edit text' },
      { label: 'Open externally', command: 'open external' },
    ] } });
    const client = { send, request } as unknown as JanusClient;
    const files = makeFiles({ rows: [{ path: 'data.xyz', name: 'data.xyz', depth: 0, dir: false }] });
    render(<FileNavigatorTab files={files} client={client} index={3} label="files" />);
    fireEvent.dblClick(screen.getByText('data.xyz'));
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Open data.xyz' })).toBeInTheDocument());
    fireEvent.click(screen.getByText('Edit as text'));
    expect(send).toHaveBeenCalledWith({ method: 'fileNavigatorOpen', params: { label: 'files', relPath: 'data.xyz', command: 'edit text' } });
  });

  it('collapse-all button sends fileNavigatorCollapseAll', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    render(<FileNavigatorTab files={makeFiles()} client={client} index={1} label="files" />);
    fireEvent.click(screen.getByTitle('Collapse all'));
    expect(send).toHaveBeenCalledWith({ method: 'fileNavigatorCollapseAll', params: { label: 'files' } });
  });

  it('double-click on ".." row sends fileNavigatorReroot', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    render(<FileNavigatorTab files={makeFiles({ rows: [{ path: '..', name: '..', depth: 0, dir: true }, ...makeFiles().rows] })} client={client} index={0} label="files" />);
    fireEvent.dblClick(screen.getByText('..'));
    expect(send).toHaveBeenCalledWith({ method: 'fileNavigatorReroot', params: { label: 'files' } });
  });

  it('ArrowDown moves selection and Enter opens the selected file', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    const tree = container.querySelector('[role="tree"]')!;
    fireEvent.keyDown(tree, { key: 'ArrowDown' }); // no selection yet -> defaults to src (index 0), moves to src/index.ts
    fireEvent.keyDown(tree, { key: 'Enter' });
    expect(send).toHaveBeenCalledWith({ method: 'fileNavigatorOpen', params: { label: 'files', relPath: 'src/index.ts', command: 'open' } });
  });

  it('ArrowRight on a collapsed dir sends fileNavigatorToggle', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    const files = makeFiles({ rows: [{ path: 'src', name: 'src', depth: 0, dir: true }] });
    const { container } = render(<FileNavigatorTab files={files} client={client} index={0} label="files" />);
    const tree = container.querySelector('[role="tree"]')!;
    fireEvent.keyDown(tree, { key: 'ArrowDown' });
    fireEvent.keyDown(tree, { key: 'ArrowRight' });
    expect(send).toHaveBeenCalledWith({ method: 'fileNavigatorToggle', params: { label: 'files', path: 'src' } });
  });

  it('Enter on ".." row sends fileNavigatorReroot', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    const files = makeFiles({ rows: [{ path: '..', name: '..', depth: 0, dir: true }] });
    const { container } = render(<FileNavigatorTab files={files} client={client} index={0} label="files" />);
    const tree = container.querySelector('[role="tree"]')!;
    fireEvent.keyDown(tree, { key: 'ArrowDown' });
    fireEvent.keyDown(tree, { key: 'Enter' });
    expect(send).toHaveBeenCalledWith({ method: 'fileNavigatorReroot', params: { label: 'files' } });
  });

  it('Shift+Enter on a source file row edits it via the navigator-scoped RPC', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    const tree = container.querySelector('[role="tree"]')!;
    fireEvent.keyDown(tree, { key: 'ArrowDown' });
    fireEvent.keyDown(tree, { key: 'Enter', shiftKey: true });
    expect(send).toHaveBeenCalledWith({ method: 'fileNavigatorOpen', params: { label: 'files', relPath: 'src/index.ts', command: 'edit' } });
  });

  it('Shift+Enter on a markdown file row opens it, mirroring Shift+double-click', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    const tree = container.querySelector('[role="tree"]')!;
    fireEvent.keyDown(tree, { key: 'ArrowDown' });
    fireEvent.keyDown(tree, { key: 'ArrowDown' });
    fireEvent.keyDown(tree, { key: 'Enter', shiftKey: true });
    expect(send).toHaveBeenCalledWith({ method: 'fileNavigatorOpen', params: { label: 'files', relPath: 'README.md', command: 'open' } });
  });

  it('Enter on a markdown file row edits it, mirroring double-click', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    const tree = container.querySelector('[role="tree"]')!;
    fireEvent.keyDown(tree, { key: 'ArrowDown' });
    fireEvent.keyDown(tree, { key: 'ArrowDown' });
    fireEvent.keyDown(tree, { key: 'Enter' });
    expect(send).toHaveBeenCalledWith({ method: 'fileNavigatorOpen', params: { label: 'files', relPath: 'README.md', command: 'edit' } });
  });

  // The gesture an opener declares rather than a name core recognizes: only a client that answers
  // `fileNavigatorOpeners` can reach it, since a send-only client takes the fallback branch that
  // never consults the registry.
  it('Shift+Enter asks the opener registry, so a declared edit gesture wins over the plain command', async () => {
    const send = vi.fn();
    const request = vi.fn().mockResolvedValue({ ok: true, value: { command: 'open external', choices: [] } });
    const client = { send, request } as unknown as JanusClient;
    const files = makeFiles({ rows: [{ path: 'clip.mp4', name: 'clip.mp4', depth: 0, dir: false }] });
    const { container } = render(<FileNavigatorTab files={files} client={client} index={2} label="files" />);
    const tree = container.querySelector('[role="tree"]')!;
    await act(async () => { fireEvent.keyDown(tree, { key: 'Enter', shiftKey: true }); });
    expect(request).toHaveBeenCalledWith({
      method: 'fileNavigatorOpeners',
      params: { label: 'files', relPath: 'clip.mp4', edit: true },
    });
    expect(send).toHaveBeenCalledWith({ method: 'fileNavigatorOpen', params: { label: 'files', relPath: 'clip.mp4', command: 'open external' } });
  });

  it('activating a file never injects a command into any tab: every gesture stays on the navigator RPC', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    const tree = container.querySelector('[role="tree"]')!;
    fireEvent.dblClick(screen.getByText('index.ts'));
    fireEvent.dblClick(screen.getByText('README.md'), { shiftKey: true });
    fireEvent.keyDown(tree, { key: 'ArrowDown' });
    fireEvent.keyDown(tree, { key: 'Enter' });
    expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'command' }));
    expect(send).toHaveBeenCalledTimes(3);
  });

  it('type-ahead jumps to a matching row', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    const tree = container.querySelector('[role="tree"]')!;
    fireEvent.keyDown(tree, { key: 'r' });
    expect(screen.getByText('README.md').closest('[role="treeitem"]')!.getAttribute('aria-selected')).toBe('true');
  });

  it('resets selected to first row when selected row disappears', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    const { rerender } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    const files1 = makeFiles();
    rerender(<FileNavigatorTab files={files1} client={client} index={0} label="files" />);
    fireEvent.mouseDown(screen.getByText('src'), { button: 0 });
    expect(screen.getByText('src').closest('[role="treeitem"]')).toHaveAttribute('data-cursor', 'true');
    const files2 = makeFiles({ rows: files1.rows.slice(1) });
    rerender(<FileNavigatorTab files={files2} client={client} index={0} label="files" />);
    expect(screen.getByText('index.ts').closest('[role="treeitem"]')).toHaveAttribute('data-cursor', 'true');
  });

  it('location button in a center tab sends setDock to right', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    expect(container.querySelectorAll('.files-dock-cycle')).toHaveLength(1);
    fireEvent.click(screen.getByTitle('Move to right sidebar'));
    expect(send).toHaveBeenCalledWith({ method: 'setDock', params: { index: 0, dock: 'right' } });
  });

  it('location button from left sends the tree back to the center tab strip', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" dock="left" />);
    fireEvent.click(screen.getByTitle('Move to center tab strip'));
    expect(send).toHaveBeenCalledWith({ method: 'setDock', params: { index: 0, dock: null } });
  });

  it('location button from right sends setDock to left', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" dock="right" />);
    fireEvent.click(screen.getByTitle('Move to left sidebar'));
    expect(send).toHaveBeenCalledWith({ method: 'setDock', params: { index: 0, dock: 'left' } });
  });

  it('autoFocus defaults to true (center mount) and can be suppressed for sidebar mounts', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus');
    focusSpy.mockClear();
    render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" autoFocus={false} />);
    expect(focusSpy).not.toHaveBeenCalled();
    render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
    expect(focusSpy).toHaveBeenCalledOnce();
    focusSpy.mockRestore();
  });

  describe('reveal focus', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    const revealAcknowledgements = (send: ReturnType<typeof vi.fn>) => send.mock.calls
      .map(([call]) => call as { method: string; params: { label: string; revision: number } })
      .filter((call) => call.method === 'fileNavigatorRevealApplied')
      .map((call) => call.params);

    it('focuses a sidebar-mounted tree and acknowledges the reveal once', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus');
      render(<FileNavigatorTab
        files={makeFiles({
          restore: { revision: 101, focus: true, cursor: 'src/index.ts', anchor: 'src/index.ts', selected: ['src/index.ts'] },
        })}
        client={client}
        index={0}
        label="reveal-mount"
        autoFocus={false}
      />);

      expect(focusSpy).toHaveBeenCalledOnce();
      expect(revealAcknowledgements(send)).toEqual([{ label: 'reveal-mount', revision: 101 }]);
    });

    it('focuses before the revealed row arrives and acknowledges only once it lands', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus');
      const restore: FileNavigatorRestoreHint = {
        revision: 102, focus: true, cursor: 'later.ts', anchor: 'later.ts', selected: ['later.ts'],
      };
      const { rerender } = render(<FileNavigatorTab
        files={makeFiles({ restore })}
        client={client}
        index={0}
        label="reveal-pending"
        autoFocus={false}
      />);

      expect(focusSpy).toHaveBeenCalledOnce();
      const focusCallsBeforeRow = focusSpy.mock.calls.length;
      expect(revealAcknowledgements(send)).toEqual([]);

      rerender(<FileNavigatorTab
        files={makeFiles({
          rows: [...makeFiles().rows, { path: 'later.ts', name: 'later.ts', depth: 0, dir: false }],
          restore,
        })}
        client={client}
        index={0}
        label="reveal-pending"
        autoFocus={false}
      />);

      expect(focusSpy).toHaveBeenCalledTimes(focusCallsBeforeRow);
      expect(revealAcknowledgements(send)).toEqual([{ label: 'reveal-pending', revision: 102 }]);
    });

    it('does not focus or acknowledge an ordinary restore hint', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus');
      render(<FileNavigatorTab
        files={makeFiles({ restore: { revision: 103, cursor: 'src/index.ts' } })}
        client={client}
        index={0}
        label="reveal-ordinary"
        autoFocus={false}
      />);

      expect(focusSpy).not.toHaveBeenCalled();
      expect(revealAcknowledgements(send)).toEqual([]);
    });

    it('does not refocus or acknowledge an already-acknowledged revision after a remount', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus');
      const files = makeFiles({
        restore: { revision: 104, focus: true, cursor: 'README.md', anchor: 'README.md', selected: ['README.md'] },
      });
      const first = render(
        <FileNavigatorTab files={files} client={client} index={0} label="reveal-remount" autoFocus={false} />,
      );
      expect(revealAcknowledgements(send)).toEqual([{ label: 'reveal-remount', revision: 104 }]);

      focusSpy.mockClear();
      first.unmount();
      render(<FileNavigatorTab files={files} client={client} index={0} label="reveal-remount" autoFocus={false} />);

      expect(focusSpy).not.toHaveBeenCalled();
      expect(revealAcknowledgements(send)).toEqual([{ label: 'reveal-remount', revision: 104 }]);
    });

    it('focuses and acknowledges a later reveal whose revision is higher', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus');
      const { rerender } = render(<FileNavigatorTab
        files={makeFiles({
          restore: { revision: 105, focus: true, cursor: 'README.md', anchor: 'README.md', selected: ['README.md'] },
        })}
        client={client}
        index={0}
        label="reveal-newer"
        autoFocus={false}
      />);
      expect(revealAcknowledgements(send)).toEqual([{ label: 'reveal-newer', revision: 105 }]);

      focusSpy.mockClear();
      rerender(<FileNavigatorTab
        files={makeFiles({
          restore: { revision: 106, focus: true, cursor: 'src/index.ts', anchor: 'src/index.ts', selected: ['src/index.ts'] },
        })}
        client={client}
        index={0}
        label="reveal-newer"
        autoFocus={false}
      />);

      expect(focusSpy).toHaveBeenCalledTimes(1);
      expect(revealAcknowledgements(send)).toEqual([
        { label: 'reveal-newer', revision: 105 },
        { label: 'reveal-newer', revision: 106 },
      ]);
    });

    it('acknowledges a hint the user drops before its row arrives and keeps the user selection', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const { rerender } = render(<FileNavigatorTab
        files={makeFiles({
          restore: { revision: 107, focus: true, cursor: 'later.ts', anchor: 'later.ts', selected: ['later.ts'] },
        })}
        client={client}
        index={0}
        label="reveal-dropped"
        autoFocus={false}
      />);

      fireEvent.mouseDown(screen.getByText('README.md'), { button: 0 });

      expect(revealAcknowledgements(send)).toEqual([{ label: 'reveal-dropped', revision: 107 }]);

      rerender(<FileNavigatorTab
        files={makeFiles({
          rows: [...makeFiles().rows, { path: 'later.ts', name: 'later.ts', depth: 0, dir: false }],
          restore: { revision: 107, focus: true, cursor: 'later.ts', anchor: 'later.ts', selected: ['later.ts'] },
        })}
        client={client}
        index={0}
        label="reveal-dropped"
        autoFocus={false}
      />);

      expect(revealAcknowledgements(send)).toEqual([{ label: 'reveal-dropped', revision: 107 }]);
      expect(screen.getByText('README.md').closest('[role="treeitem"]')).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByText('later.ts').closest('[role="treeitem"]')).toHaveAttribute('aria-selected', 'false');
    });

    it('drops a pending hint when the user clicks the already-selected row', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const restore: FileNavigatorRestoreHint = {
        revision: 110, focus: true, cursor: 'later.ts', anchor: 'later.ts', selected: ['later.ts'],
      };
      const { rerender } = render(<FileNavigatorTab
        files={makeFiles()}
        client={client}
        index={0}
        label="reveal-selected"
        autoFocus={false}
      />);

      fireEvent.mouseDown(screen.getByText('README.md'), { button: 0 });
      expect(screen.getByText('README.md').closest('[role="treeitem"]')).toHaveAttribute('aria-selected', 'true');

      rerender(<FileNavigatorTab
        files={makeFiles({ restore })}
        client={client}
        index={0}
        label="reveal-selected"
        autoFocus={false}
      />);

      expect(revealAcknowledgements(send)).toEqual([]);

      fireEvent.mouseDown(screen.getByText('README.md'), { button: 0 });

      rerender(<FileNavigatorTab
        files={makeFiles({
          rows: [...makeFiles().rows, { path: 'later.ts', name: 'later.ts', depth: 0, dir: false }],
          restore,
        })}
        client={client}
        index={0}
        label="reveal-selected"
        autoFocus={false}
      />);

      expect(revealAcknowledgements(send)).toEqual([{ label: 'reveal-selected', revision: 110 }]);
      expect(screen.getByText('README.md').closest('[role="treeitem"]')).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByText('later.ts').closest('[role="treeitem"]')).toHaveAttribute('aria-selected', 'false');
    });

    it('keeps a press on an already-selected row made before the reveal hint arrives', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus');
      const { rerender } = render(<FileNavigatorTab
        files={makeFiles()}
        client={client}
        index={0}
        label="reveal-overtaken"
        autoFocus={false}
      />);

      fireEvent.mouseDown(screen.getByText('README.md'), { button: 0 });
      const requestOrder = nextInteractionOrder();
      fireEvent.mouseDown(screen.getByText('README.md'), { button: 0 });
      expect(screen.getByText('README.md').closest('[role="treeitem"]')).toHaveAttribute('aria-selected', 'true');
      const focusCallsBeforeHint = focusSpy.mock.calls.length;

      rerender(<FileNavigatorTab
        files={makeFiles({
          rows: [...makeFiles().rows, { path: 'later.ts', name: 'later.ts', depth: 0, dir: false }],
          restore: {
            revision: 111, focus: true, requestOrder, cursor: 'later.ts', anchor: 'later.ts', selected: ['later.ts'],
          },
        })}
        client={client}
        index={0}
        label="reveal-overtaken"
        autoFocus={false}
      />);

      expect(screen.getByText('README.md').closest('[role="treeitem"]')).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByText('README.md').closest('[role="treeitem"]')).toHaveAttribute('data-cursor', 'true');
      expect(screen.getByText('later.ts').closest('[role="treeitem"]')).toHaveAttribute('aria-selected', 'false');
      expect(screen.getByText('later.ts').closest('[role="treeitem"]')).not.toHaveAttribute('data-cursor');
      expect(focusSpy).toHaveBeenCalledTimes(focusCallsBeforeHint);
      expect(revealAcknowledgements(send)).toEqual([{ label: 'reveal-overtaken', revision: 111 }]);
    });

    it('applies a reveal requested after the press on an already-selected row', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus');
      const { rerender } = render(<FileNavigatorTab
        files={makeFiles()}
        client={client}
        index={0}
        label="reveal-after-press"
        autoFocus={false}
      />);

      fireEvent.mouseDown(screen.getByText('README.md'), { button: 0 });
      const requestOrder = nextInteractionOrder();
      const focusCallsBeforeHint = focusSpy.mock.calls.length;

      rerender(<FileNavigatorTab
        files={makeFiles({
          rows: [...makeFiles().rows, { path: 'later.ts', name: 'later.ts', depth: 0, dir: false }],
          restore: {
            revision: 112, focus: true, requestOrder, cursor: 'later.ts', anchor: 'later.ts', selected: ['later.ts'],
          },
        })}
        client={client}
        index={0}
        label="reveal-after-press"
        autoFocus={false}
      />);

      expect(screen.getByText('later.ts').closest('[role="treeitem"]')).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByText('later.ts').closest('[role="treeitem"]')).toHaveAttribute('data-cursor', 'true');
      expect(screen.getByText('README.md').closest('[role="treeitem"]')).toHaveAttribute('aria-selected', 'false');
      expect(focusSpy).toHaveBeenCalledTimes(focusCallsBeforeHint + 1);
      expect(revealAcknowledgements(send)).toEqual([{ label: 'reveal-after-press', revision: 112 }]);
    });

    it('acknowledges two navigators with different labels independently', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus');
      const restore = (revision: number): FileNavigatorRestoreHint => ({
        revision, focus: true, cursor: 'README.md', anchor: 'README.md', selected: ['README.md'],
      });

      render(
        <>
          <FileNavigatorTab
            files={makeFiles({ restore: restore(108) })} client={client} index={0} label="reveal-first" autoFocus={false}
          />
          <FileNavigatorTab
            files={makeFiles({ restore: restore(109) })} client={client} index={1} label="reveal-second" autoFocus={false}
          />
        </>,
      );

      expect(focusSpy).toHaveBeenCalledTimes(2);
      expect(revealAcknowledgements(send)).toEqual([
        { label: 'reveal-first', revision: 108 },
        { label: 'reveal-second', revision: 109 },
      ]);
    });

    it('keeps the acknowledged floor when a restarted server sends a lower revision', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus');
      const restore = (revision: number): FileNavigatorRestoreHint => ({
        revision, focus: true, cursor: 'README.md', anchor: 'README.md', selected: ['README.md'],
      });
      const restartedAt = 1_700_000_000_000;
      const { rerender } = render(<FileNavigatorTab
        files={makeFiles({ restore: restore(restartedAt) })}
        client={client}
        index={0}
        label="reveal-server-restart"
        autoFocus={false}
      />);
      expect(revealAcknowledgements(send)).toEqual([{ label: 'reveal-server-restart', revision: restartedAt }]);

      focusSpy.mockClear();
      rerender(<FileNavigatorTab
        files={makeFiles({ restore: restore(restartedAt - 1) })}
        client={client}
        index={0}
        label="reveal-server-restart"
        autoFocus={false}
      />);

      expect(focusSpy).not.toHaveBeenCalled();
      expect(revealAcknowledgements(send)).toEqual([{ label: 'reveal-server-restart', revision: restartedAt }]);

      rerender(<FileNavigatorTab
        files={makeFiles({ restore: restore(restartedAt + 1) })}
        client={client}
        index={0}
        label="reveal-server-restart"
        autoFocus={false}
      />);

      expect(focusSpy).toHaveBeenCalledTimes(1);
      expect(revealAcknowledgements(send)).toEqual([
        { label: 'reveal-server-restart', revision: restartedAt },
        { label: 'reveal-server-restart', revision: restartedAt + 1 },
      ]);
    });
  });

  describe('delete', () => {
    it('Backspace with a row selected opens the delete dialog with that row\'s name', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      fireEvent.keyDown(tree, { key: 'r' });
      fireEvent.keyDown(tree, { key: 'Backspace' });
      expect(screen.getByText('Delete "README.md"?')).toBeInTheDocument();
    });

    it('Delete key opens the delete dialog the same way', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      fireEvent.keyDown(tree, { key: 'r' });
      fireEvent.keyDown(tree, { key: 'Delete' });
      expect(screen.getByText('Delete "README.md"?')).toBeInTheDocument();
    });

    it('Backspace/Delete with the ".." row selected does nothing', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      const files = makeFiles({ rows: [{ path: '..', name: '..', depth: 0, dir: true }] });
      const { container } = render(<FileNavigatorTab files={files} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      fireEvent.keyDown(tree, { key: 'ArrowDown' });
      fireEvent.keyDown(tree, { key: 'Backspace' });
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });

    it('Backspace/Delete with no row selected does nothing', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      fireEvent.keyDown(tree, { key: 'Backspace' });
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });

    it('confirming the dialog sends deleteFileNavigatorItem with the selected path and closes the dialog', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={3} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      fireEvent.keyDown(tree, { key: 'r' });
      fireEvent.keyDown(tree, { key: 'Backspace' });
      fireEvent.click(screen.getByRole('button', { name: /delete/i }));
      expect(send).toHaveBeenCalledWith({ method: 'deleteFileNavigatorItem', params: { label: 'files', relPath: 'README.md' } });
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });

    it('cancelling the dialog sends nothing and closes the dialog', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      fireEvent.keyDown(tree, { key: 'r' });
      fireEvent.keyDown(tree, { key: 'Backspace' });
      fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
      expect(send).not.toHaveBeenCalled();
      expect(screen.queryByRole('alertdialog')).toBeNull();
      const selected = [...container.querySelectorAll('[aria-selected="true"]')].map((row) => row.textContent);
      expect(selected).toEqual(['README.md']);
    });

    it('confirming clears the selection and scrolls nowhere once the deleted row drops out', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      const files = makeFiles();
      const { container, rerender } = render(<FileNavigatorTab files={files} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      fireEvent.mouseDown(screen.getByText('README.md'), { button: 0 });
      fireEvent.keyDown(tree, { key: 'Backspace' });
      vi.mocked(Element.prototype.scrollIntoView).mockClear();
      fireEvent.click(screen.getByRole('button', { name: /delete/i }));
      expect(container.querySelectorAll('[aria-selected="true"]')).toHaveLength(0);
      expect(container.querySelector('[data-cursor]')).toBeNull();

      const remaining = files.rows.filter((row) => row.path !== 'README.md');
      rerender(<FileNavigatorTab files={makeFiles({ rows: remaining })} client={client} index={0} label="files" />);
      expect(screen.queryByText('README.md')).toBeNull();
      expect(container.querySelectorAll('[aria-selected="true"]')).toHaveLength(0);
      expect(container.querySelector('[data-cursor]')).toBeNull();
      expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
    });

    it('confirming a multi-row delete clears the whole selection', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={3} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      fireEvent.mouseDown(screen.getByText('index.ts'), { button: 0 });
      fireEvent.mouseDown(screen.getByText('README.md'), { button: 0, metaKey: true });
      fireEvent.keyDown(tree, { key: 'Delete' });
      fireEvent.click(screen.getByRole('button', { name: /delete/i }));
      expect(container.querySelectorAll('[aria-selected="true"]')).toHaveLength(0);
      expect(container.querySelector('[data-cursor]')).toBeNull();
    });

    it('confirms one normalized batch as a single send, with no failure dialog', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={3} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      fireEvent.mouseDown(screen.getByText('src'), { button: 0 });
      fireEvent.mouseDown(screen.getByText('README.md'), { button: 0, metaKey: true });
      fireEvent.keyDown(tree, { key: 'Delete' });
      expect(screen.getByText('Delete 2 items?')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /delete/i }));
      expect(send).toHaveBeenCalledWith({
        method: 'deleteFileNavigatorItems',
        params: { label: 'files', paths: ['src', 'README.md'] },
      });
    });
  });

  describe('copy, cut, and paste', () => {
    afterEach(() => {
      clearClipboard();
      Reflect.deleteProperty(navigator, 'clipboard');
    });

    it('Ctrl+C then Ctrl+V on a directory row sends the RPC with the expected params', () => {
      const request = vi.fn().mockResolvedValue({ ok: true, value: { total: 1, failedPaths: [] } });
      const client = { send: vi.fn(), request } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={3} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      fireEvent.mouseDown(screen.getByText('README.md'), { button: 0 });
      fireEvent.keyDown(tree, { key: 'c', ctrlKey: true });
      fireEvent.mouseDown(screen.getByText('src'), { button: 0 });
      fireEvent.keyDown(tree, { key: 'v', ctrlKey: true });
      expect(request).toHaveBeenCalledWith({
        method: 'pasteFileNavigatorItems',
        params: {
          label: 'files',
          sources: ['/home/user/project/README.md'],
          destinationPath: 'src',
          mode: 'copy',
          policy: undefined,
        },
      });
    });

    it('Ctrl+X dims the cut rows', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      fireEvent.mouseDown(screen.getByText('README.md'), { button: 0 });
      fireEvent.keyDown(tree, { key: 'x', ctrlKey: true });
      expect(screen.getByText('README.md').closest('.files-row')).toHaveClass('cut');
    });

    it('Ctrl+C marks the copied rows without dimming them', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      fireEvent.mouseDown(screen.getByText('README.md'), { button: 0 });
      fireEvent.keyDown(tree, { key: 'c', ctrlKey: true });
      const row = screen.getByText('README.md').closest('.files-row');
      expect(row).toHaveClass('copied');
      expect(row).not.toHaveClass('cut');
      expect(screen.getByText('src').closest('.files-row')).not.toHaveClass('copied');
    });

    // The system clipboard is what an editor tab's own paste reads, so a copy in the tree has to
    // reach it too — the file clipboard alone would leave `Cmd+V` in a buffer pasting stale text.
    it('Ctrl+C over a multi-row selection also writes the paths to the system clipboard', () => {
      const writeText = stubSystemClipboard();
      const client = { send: vi.fn() } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      fireEvent.mouseDown(screen.getByText('src'), { button: 0 });
      fireEvent.mouseDown(screen.getByText('README.md'), { button: 0, metaKey: true });
      fireEvent.keyDown(tree, { key: 'c', ctrlKey: true });
      expect(writeText).toHaveBeenCalledWith('src\nREADME.md');
    });

    it('a later Ctrl+X replaces the copy mark with the cut mark', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      fireEvent.mouseDown(screen.getByText('README.md'), { button: 0 });
      fireEvent.keyDown(tree, { key: 'c', ctrlKey: true });
      fireEvent.mouseDown(screen.getByText('src'), { button: 0 });
      fireEvent.keyDown(tree, { key: 'x', ctrlKey: true });
      expect(screen.getByText('README.md').closest('.files-row')).not.toHaveClass('copied');
      expect(screen.getByText('src').closest('.files-row')).toHaveClass('cut');
    });
  });

  describe('rename', () => {
    const selectReadme = (tree: Element) => {
      fireEvent.keyDown(tree, { key: 'r' }); // type-ahead selects README.md
    };

    it('Cmd+R on a selected file opens an editable field pre-filled with its name', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      selectReadme(tree);
      fireEvent.keyDown(tree, { key: 'r', metaKey: true });
      const input = screen.getByRole('textbox') as HTMLInputElement;
      expect(input.value).toBe('README.md');
    });

    it('Ctrl+R works the same as Cmd+R', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      selectReadme(tree);
      fireEvent.keyDown(tree, { key: 'r', ctrlKey: true });
      expect(screen.getByRole('textbox')).toBeInTheDocument();
    });

    it('Enter with a changed name sends renameFileNavigatorItem and closes the field', async () => {
      const request = vi.fn().mockResolvedValue({ ok: true, value: { total: 1, failedPaths: [] } });
      const client = { send: vi.fn(), request } as unknown as JanusClient;
      const { container, rerender } = render(<FileNavigatorTab files={makeFiles()} client={client} index={2} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      selectReadme(tree);
      fireEvent.keyDown(tree, { key: 'r', metaKey: true });
      const input = screen.getByRole('textbox');
      await userEvent.clear(input);
      await userEvent.type(input, 'renamed.md{Enter}');
      expect(request).toHaveBeenCalledWith({ method: 'renameFileNavigatorItem', params: { label: 'files', relPath: 'README.md', newName: 'renamed.md' } });
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      const renamedFiles = makeFiles({ rows: makeFiles().rows.map((row) => row.path === 'README.md' ? { ...row, path: 'renamed.md', name: 'renamed.md' } : row) });
      rerender(<FileNavigatorTab files={renamedFiles} client={client} index={2} label="files" />);
      expect(screen.getByText('renamed.md').closest('[role="treeitem"]')).toHaveAttribute('aria-selected', 'true');
      expect(document.activeElement).toBe(tree);
    });

    it('Enter with no change sends nothing', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      selectReadme(tree);
      fireEvent.keyDown(tree, { key: 'r', metaKey: true });
      const input = screen.getByRole('textbox');
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(send).not.toHaveBeenCalled();
    });

    it('Escape cancels without sending', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      selectReadme(tree);
      fireEvent.keyDown(tree, { key: 'r', metaKey: true });
      const input = screen.getByRole('textbox');
      fireEvent.keyDown(input, { key: 'Escape' });
      expect(send).not.toHaveBeenCalled();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    });

    it('blur cancels without sending', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      selectReadme(tree);
      fireEvent.keyDown(tree, { key: 'r', metaKey: true });
      const input = screen.getByRole('textbox');
      fireEvent.blur(input);
      expect(send).not.toHaveBeenCalled();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    });

    it('the chord on the ".." row does nothing', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      const files = makeFiles({ rows: [{ path: '..', name: '..', depth: 0, dir: true }] });
      const { container } = render(<FileNavigatorTab files={files} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      fireEvent.keyDown(tree, { key: 'ArrowDown' });
      fireEvent.keyDown(tree, { key: 'r', metaKey: true });
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    });

    it('the chord with no row selected does nothing', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      fireEvent.keyDown(tree, { key: 'r', metaKey: true });
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    });

    it('committing a name colliding with a visible sibling opens MoveConflictDialog', async () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      selectReadme(tree);
      fireEvent.keyDown(tree, { key: 'r', metaKey: true });
      const input = screen.getByRole('textbox');
      await userEvent.clear(input);
      await userEvent.type(input, 'src{Enter}');
      expect(send).not.toHaveBeenCalled();
      expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    });

    it('Overwrite on the rename conflict dialog sends the RPC', async () => {
      const request = vi.fn().mockResolvedValue({ ok: true, value: { total: 1, failedPaths: [] } });
      const client = { send: vi.fn(), request } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={4} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      selectReadme(tree);
      fireEvent.keyDown(tree, { key: 'r', metaKey: true });
      const input = screen.getByRole('textbox');
      await userEvent.clear(input);
      await userEvent.type(input, 'src{Enter}');
      fireEvent.click(screen.getByRole('button', { name: /overwrite/i }));
      expect(request).toHaveBeenCalledWith({
        method: 'renameFileNavigatorItem', params: { label: 'files', relPath: 'README.md', newName: 'src', overwrite: true },
      });
    });

    it('opens the overwrite dialog when the server finds a hidden destination conflict', async () => {
      const request = vi.fn().mockResolvedValueOnce({ ok: true, value: { conflict: true } })
        .mockResolvedValueOnce({ ok: true, value: { total: 1, failedPaths: [] } });
      const client = { send: vi.fn(), request } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={4} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      selectReadme(tree);
      fireEvent.keyDown(tree, { key: 'r', metaKey: true });
      const input = screen.getByRole('textbox');
      await userEvent.clear(input);
      await userEvent.type(input, 'hidden.md{Enter}');
      await waitFor(() => expect(screen.getByRole('alertdialog')).toBeInTheDocument());
      fireEvent.click(screen.getByRole('button', { name: /overwrite/i }));
      await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
      expect(request.mock.calls[1][0]).toMatchObject({
        method: 'renameFileNavigatorItem', params: { relPath: 'README.md', newName: 'hidden.md', overwrite: true },
      });
    });

    it('keeps the original selection when the server refuses a rename', async () => {
      const request = vi.fn().mockResolvedValue({ ok: true, value: { total: 1, failedPaths: ['README.md'] } });
      const client = { send: vi.fn(), request } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={4} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      selectReadme(tree);
      fireEvent.keyDown(tree, { key: 'r', metaKey: true });
      const input = screen.getByRole('textbox');
      await userEvent.clear(input);
      await userEvent.type(input, 'renamed.md{Enter}');
      await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
      expect(screen.getByText('README.md').closest('[role="treeitem"]')).toHaveAttribute('aria-selected', 'true');
    });

    it('Cancel on the rename conflict dialog reopens the edit field', async () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      selectReadme(tree);
      fireEvent.keyDown(tree, { key: 'r', metaKey: true });
      const input = screen.getByRole('textbox');
      await userEvent.clear(input);
      await userEvent.type(input, 'src{Enter}');
      fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(screen.getByRole('textbox')).toBeInTheDocument();
    });
  });

  describe('drag to move', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('dragging a file over a directory row highlights it as the drop target', () => {
      const client = { send: vi.fn(), request: vi.fn().mockResolvedValue({ ok: true, value: { total: 1, failedPaths: [] } }) } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const srcRow = screen.getByText('src').closest('[role="treeitem"]') as HTMLElement;
      document.elementFromPoint = vi.fn().mockReturnValue(srcRow);

      fireEvent.mouseDown(screen.getByText('README.md'), { clientX: 0, clientY: 0 });
      act(() => { globalThis.dispatchEvent(new MouseEvent('mousemove', { clientX: 20, clientY: 20 })); });

      expect(srcRow.className).toContain('drop-target');
      act(() => { globalThis.dispatchEvent(new MouseEvent('mouseup')); });
    });

    it('dragging a file over another file row highlights that file\'s parent directory instead', () => {
      const client = { send: vi.fn(), request: vi.fn().mockResolvedValue({ ok: true, value: { total: 1, failedPaths: [] } }) } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const indexRow = screen.getByText('index.ts').closest('[role="treeitem"]') as HTMLElement;
      const srcRow = screen.getByText('src').closest('[role="treeitem"]') as HTMLElement;
      document.elementFromPoint = vi.fn().mockReturnValue(indexRow);

      fireEvent.mouseDown(screen.getByText('README.md'), { clientX: 0, clientY: 0 });
      act(() => { globalThis.dispatchEvent(new MouseEvent('mousemove', { clientX: 20, clientY: 20 })); });

      expect(indexRow.className).not.toContain('drop-target');
      expect(srcRow.className).toContain('drop-target');
      act(() => { globalThis.dispatchEvent(new MouseEvent('mouseup')); });
    });

    it('drop released over a file row moves the dragged item into that file\'s parent directory', () => {
      const request = vi.fn().mockResolvedValue({ ok: true, value: { total: 1, failedPaths: [] } });
      const client = { send: vi.fn(), request } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={2} label="files" />);
      const indexRow = screen.getByText('index.ts').closest('[role="treeitem"]') as HTMLElement;
      document.elementFromPoint = vi.fn().mockReturnValue(indexRow);

      fireEvent.mouseDown(screen.getByText('README.md'), { clientX: 0, clientY: 0 });
      act(() => { globalThis.dispatchEvent(new MouseEvent('mousemove', { clientX: 20, clientY: 20 })); });
      act(() => { globalThis.dispatchEvent(new MouseEvent('mouseup')); });

      expect(request).toHaveBeenCalledWith({ method: 'moveFileNavigatorItem', params: { label: 'files', fromRelPath: 'README.md', toRelPath: 'src' } });
    });

    it('dragging a file renders a ghost label with its name that follows the cursor', () => {
      const client = { send: vi.fn(), request: vi.fn().mockResolvedValue({ ok: true, value: { total: 1, failedPaths: [] } }) } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const srcRow = screen.getByText('src').closest('[role="treeitem"]') as HTMLElement;
      document.elementFromPoint = vi.fn().mockReturnValue(srcRow);

      fireEvent.mouseDown(screen.getByText('README.md'), { clientX: 0, clientY: 0 });
      act(() => { globalThis.dispatchEvent(new MouseEvent('mousemove', { clientX: 20, clientY: 20 })); });

      expect(screen.getByText('README.md', { selector: '.files-drag-ghost' })).toBeInTheDocument();

      act(() => { globalThis.dispatchEvent(new MouseEvent('mouseup')); });

      expect(screen.queryByText('README.md', { selector: '.files-drag-ghost' })).toBeNull();
    });

    it('drop on a valid directory sends moveFileNavigatorItem with the right paths', () => {
      const request = vi.fn().mockResolvedValue({ ok: true, value: { total: 1, failedPaths: [] } });
      const client = { send: vi.fn(), request } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={2} label="files" />);
      const srcRow = screen.getByText('src').closest('[role="treeitem"]') as HTMLElement;
      document.elementFromPoint = vi.fn().mockReturnValue(srcRow);

      fireEvent.mouseDown(screen.getByText('README.md'), { clientX: 0, clientY: 0 });
      act(() => { globalThis.dispatchEvent(new MouseEvent('mousemove', { clientX: 20, clientY: 20 })); });
      act(() => { globalThis.dispatchEvent(new MouseEvent('mouseup')); });

      expect(request).toHaveBeenCalledWith({ method: 'moveFileNavigatorItem', params: { label: 'files', fromRelPath: 'README.md', toRelPath: 'src' } });
    });

    it('shows no drop target when a remote row is dragged over a local tree', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const { container } = render(<>
        <FileNavigatorTab
          files={makeFiles({ remote: { host: 'devbox', address: 'devbox' } })}
          client={client}
          index={0}
          label="files"
        />
        <FileNavigatorTab files={makeFiles()} client={client} index={1} label="files-2" />
      </>);
      const trees = container.querySelectorAll('.files-tab');
      const dragged = trees[0].querySelector('[data-path="README.md"]') as HTMLElement;
      const destination = trees[1].querySelector('[data-path="src"]') as HTMLElement;
      document.elementFromPoint = vi.fn().mockReturnValue(destination);

      fireEvent.mouseDown(dragged, { clientX: 0, clientY: 0 });
      act(() => { globalThis.dispatchEvent(new MouseEvent('mousemove', { clientX: 20, clientY: 20 })); });

      expect(trees[0].querySelector('.drop-target')).toBeNull();
      act(() => { globalThis.dispatchEvent(new MouseEvent('mouseup')); });
      expect(send).not.toHaveBeenCalled();
    });

    it('drop on a conflicting name renders MoveConflictDialog instead of sending immediately', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const files = makeFiles({
        rows: [
          { path: 'src', name: 'src', depth: 0, dir: true, expanded: true },
          { path: 'src/index.ts', name: 'index.ts', depth: 1, dir: false },
          { path: 'dest', name: 'dest', depth: 0, dir: true, expanded: true },
          { path: 'dest/index.ts', name: 'index.ts', depth: 1, dir: false },
        ],
      });
      const { container } = render(<FileNavigatorTab files={files} client={client} index={0} label="files" />);
      const destRow = screen.getByText('dest').closest('[role="treeitem"]') as HTMLElement;
      const draggedRow = container.querySelector('[data-path="src/index.ts"]') as HTMLElement;
      document.elementFromPoint = vi.fn().mockReturnValue(destRow);

      fireEvent.mouseDown(draggedRow, { clientX: 0, clientY: 0 });
      act(() => { globalThis.dispatchEvent(new MouseEvent('mousemove', { clientX: 20, clientY: 20 })); });
      act(() => { globalThis.dispatchEvent(new MouseEvent('mouseup')); });

      expect(send).not.toHaveBeenCalled();
      expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    });

    it('dragging over a sibling command bar (docked sidebar mount) highlights it via dropRef instead of a tree row', () => {
      const client = { send: vi.fn(), request: vi.fn().mockResolvedValue({ ok: true, value: { total: 1, failedPaths: [] } }) } as unknown as JanusClient;
      const dropHandle: CommandInputDropHandle = { insertAtCaret: vi.fn(), setDropHighlighted: vi.fn() };
      const dropRef = { current: dropHandle };
      const tab: TabView = {
        label: 'files', number: 1, dotColor: '#5b9cff', group: 1, groupColor: '#5b9cff',
        busy: false, hasUnread: false, cwd: '/tmp', connections: [], schedule: [],
        bufferLines: [], cmdHistory: [], commandQueue: [],
        view: 'files', dock: 'left', files: makeFiles(),
      };
      const { container } = render(
        <Sidebar dirtyPluginTabs={new Set()} side="left" tabs={[tab]} client={client} dropRef={dropRef} />,
      );
      const bar = document.createElement('div');
      bar.dataset.commandBar = '';
      document.body.append(bar);
      document.elementFromPoint = vi.fn().mockReturnValue(bar);

      const readmeRow = [...container.querySelectorAll('[role="treeitem"]')].find((el) => el.textContent === 'README.md')!;
      fireEvent.mouseDown(readmeRow, { clientX: 0, clientY: 0 });
      act(() => { globalThis.dispatchEvent(new MouseEvent('mousemove', { clientX: 20, clientY: 20 })); });

      expect(dropHandle.setDropHighlighted).toHaveBeenCalledWith(true);
      expect(container.querySelectorAll('.drop-target')).toHaveLength(0);

      act(() => { globalThis.dispatchEvent(new MouseEvent('mouseup')); });
      expect(dropHandle.insertAtCaret).toHaveBeenCalledWith('README.md');
      bar.remove();
    });
  });

  describe('new file', () => {
    it('New file button renders with the tooltip', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      expect(screen.getByTitle('New file')).toBeInTheDocument();
    });

    it('clicking New file with a directory row selected creates it inside that directory', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      fireEvent.click(screen.getByText('src'));
      fireEvent.click(screen.getByTitle('New file'));
      expect(send).toHaveBeenCalledWith({ method: 'fileNavigatorCreateFile', params: { label: 'files', destination: 'src' } });
    });

    it('clicking New file with a file row selected creates it in its containing directory', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      fireEvent.click(screen.getByText('index.ts'));
      fireEvent.click(screen.getByTitle('New file'));
      expect(send).toHaveBeenCalledWith({ method: 'fileNavigatorCreateFile', params: { label: 'files', destination: 'src' } });
    });

    it('clicking New file with no row selected creates it at the tree root', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      fireEvent.click(screen.getByTitle('New file'));
      expect(send).toHaveBeenCalledWith({ method: 'fileNavigatorCreateFile', params: { label: 'files', destination: '' } });
    });

    it('creates under the tree root when the navigator is rooted somewhere else', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const files = makeFiles({ root: '/Users/ash/dev/bctci', absoluteRoot: '/Users/ash/dev/bctci' });
      render(<FileNavigatorTab files={files} client={client} index={0} label="files" />);
      fireEvent.click(screen.getByText('src'));
      fireEvent.click(screen.getByTitle('New file'));
      expect(send).toHaveBeenCalledWith({ method: 'fileNavigatorCreateFile', params: { label: 'files', destination: 'src' } });
    });

    it('Cmd+N while focused creates the same new file', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      fireEvent.keyDown(tree, { key: 'n', metaKey: true });
      expect(send).toHaveBeenCalledWith({ method: 'fileNavigatorCreateFile', params: { label: 'files', destination: '' } });
    });

    it('Ctrl+N while focused creates the same new file', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      fireEvent.keyDown(tree, { key: 'n', ctrlKey: true });
      expect(send).toHaveBeenCalledWith({ method: 'fileNavigatorCreateFile', params: { label: 'files', destination: '' } });
    });

    it('sends no command message when creating a file locally', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      fireEvent.click(screen.getByTitle('New file'));
      expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'command' }));
    });

    it('Cmd+N does not fall through to the window handler', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      const nativeEvent = fireEvent.keyDown(tree, { key: 'n', metaKey: true });
      expect(nativeEvent).toBe(false); // preventDefault() was called
    });
  });

  describe('new directory', () => {
    it('New directory button renders with the tooltip', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      expect(screen.getByTitle('New directory')).toBeInTheDocument();
    });

    // A client whose create request replies with the path the server created.
    function directoryClient(created: string | undefined) {
      const send = vi.fn();
      const request = vi.fn().mockResolvedValue({ ok: true, value: created });
      return { send, request, client: { send, request } as unknown as JanusClient };
    }

    it('creates inside a selected directory', async () => {
      const { request, client } = directoryClient('src/untitled');
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      fireEvent.click(screen.getByText('src'));
      await act(async () => { fireEvent.click(screen.getByTitle('New directory')); });
      expect(request).toHaveBeenCalledWith({ method: 'fileNavigatorCreateDirectory', params: { label: 'files', destination: 'src' } });
    });

    it("creates in a selected file's containing directory", async () => {
      const { request, client } = directoryClient('src/untitled');
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      fireEvent.click(screen.getByText('index.ts'));
      await act(async () => { fireEvent.click(screen.getByTitle('New directory')); });
      expect(request).toHaveBeenCalledWith({ method: 'fileNavigatorCreateDirectory', params: { label: 'files', destination: 'src' } });
    });

    it('creates at the tree root when nothing is selected', async () => {
      const { request, client } = directoryClient('untitled');
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      await act(async () => { fireEvent.click(screen.getByTitle('New directory')); });
      expect(request).toHaveBeenCalledWith({ method: 'fileNavigatorCreateDirectory', params: { label: 'files', destination: '' } });
    });

    it('creates under the tree root when the navigator is rooted somewhere else', async () => {
      const { request, client } = directoryClient('untitled');
      const files = makeFiles({ root: '/Users/ash/dev/bctci', absoluteRoot: '/Users/ash/dev/bctci' });
      render(<FileNavigatorTab files={files} client={client} index={0} label="files" />);
      await act(async () => { fireEvent.click(screen.getByTitle('New directory')); });
      expect(request).toHaveBeenCalledWith({ method: 'fileNavigatorCreateDirectory', params: { label: 'files', destination: '' } });
    });

    it('sends no command message when creating a directory locally', async () => {
      const { send, client } = directoryClient('untitled');
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      await act(async () => { fireEvent.click(screen.getByTitle('New directory')); });
      expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'command' }));
    });

    it('selects and opens the rename field once the created directory appears in files.rows', async () => {
      const { client } = directoryClient('untitled');
      const { rerender } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      await act(async () => { fireEvent.click(screen.getByTitle('New directory')); });
      const withNewDir = makeFiles({
        rows: [...makeFiles().rows, { path: 'untitled', name: 'untitled', depth: 0, dir: true }],
      });
      rerender(<FileNavigatorTab files={withNewDir} client={client} index={0} label="files" />);
      const input = screen.getByRole('textbox') as HTMLInputElement;
      expect(input.value).toBe('untitled');
    });

    it('opens the rename field when the created row appeared before the reply did', async () => {
      let reply: (result: RequestResult<string>) => void = () => {};
      // eslint-disable-next-line unicorn/prefer-promise-with-resolvers -- the web target excludes ES2024.
      const request = vi.fn(() => new Promise<RequestResult<string>>((resolve) => { reply = resolve; }));
      const client = { send: vi.fn(), request } as unknown as JanusClient;
      const { rerender } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      fireEvent.click(screen.getByTitle('New directory'));
      const withNewDir = makeFiles({
        rows: [...makeFiles().rows, { path: 'untitled', name: 'untitled', depth: 0, dir: true }],
      });
      rerender(<FileNavigatorTab files={withNewDir} client={client} index={0} label="files" />);
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      await act(async () => { reply({ ok: true, value: 'untitled' }); });
      expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('untitled');
    });

    it('does nothing when an unrelated row appears instead', async () => {
      const { client } = directoryClient('untitled');
      const { rerender } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      await act(async () => { fireEvent.click(screen.getByTitle('New directory')); });
      const withOtherFile = makeFiles({
        rows: [...makeFiles().rows, { path: 'other.txt', name: 'other.txt', depth: 0, dir: false }],
      });
      rerender(<FileNavigatorTab files={withOtherFile} client={client} index={0} label="files" />);
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    });

    it('does nothing when a collision gave the created directory another name', async () => {
      const { client } = directoryClient('untitled-2');
      const { rerender } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      await act(async () => { fireEvent.click(screen.getByTitle('New directory')); });
      const withRenamedDir = makeFiles({
        rows: [...makeFiles().rows, { path: 'untitled-2', name: 'untitled-2', depth: 0, dir: true }],
      });
      rerender(<FileNavigatorTab files={withRenamedDir} client={client} index={0} label="files" />);
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    });

    it('does nothing when the create fails', async () => {
      const { client } = directoryClient(undefined);
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      await act(async () => { fireEvent.click(screen.getByTitle('New directory')); });
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    });

    it('leaves an existing untitled directory alone when the server creates untitled-2 beside it', async () => {
      const { client } = directoryClient('untitled-2');
      const existing ={ path: 'untitled', name: 'untitled', depth: 0, dir: true };
      const withExisting = makeFiles({ rows: [...makeFiles().rows, existing] });
      const { rerender } = render(<FileNavigatorTab files={withExisting} client={client} index={0} label="files" />);
      await act(async () => { fireEvent.click(screen.getByTitle('New directory')); });
      const withCreated = makeFiles({
        rows: [...withExisting.rows, { path: 'untitled-2', name: 'untitled-2', depth: 0, dir: true }],
      });
      rerender(<FileNavigatorTab files={withCreated} client={client} index={0} label="files" />);
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      const existingRow = screen.getByText('untitled').closest('[role="treeitem"]') as HTMLElement;
      expect(existingRow.getAttribute('aria-selected')).toBe('false');
    });
  });

  describe('undo/redo', () => {
    it('Cmd+Z sends undoFileNavigatorItem', async () => {
      const request = vi.fn().mockResolvedValue({ ok: true, value: {} });
      const client = { send: vi.fn(), request } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={2} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      await act(async () => { fireEvent.keyDown(tree, { key: 'z', metaKey: true }); });
      expect(request).toHaveBeenCalledWith({ method: 'undoFileNavigatorItem', params: { label: 'files' } });
    });

    it('Ctrl+Z sends undoFileNavigatorItem', async () => {
      const request = vi.fn().mockResolvedValue({ ok: true, value: {} });
      const client = { send: vi.fn(), request } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      await act(async () => { fireEvent.keyDown(tree, { key: 'z', ctrlKey: true }); });
      expect(request).toHaveBeenCalledWith({ method: 'undoFileNavigatorItem', params: { label: 'files' } });
    });

    it('Cmd+Shift+Z sends redoFileNavigatorItem', async () => {
      const request = vi.fn().mockResolvedValue({ ok: true, value: {} });
      const client = { send: vi.fn(), request } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={1} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      await act(async () => { fireEvent.keyDown(tree, { key: 'z', metaKey: true, shiftKey: true }); });
      expect(request).toHaveBeenCalledWith({ method: 'redoFileNavigatorItem', params: { label: 'files' } });
    });

    it('Ctrl+Shift+Z sends redoFileNavigatorItem', async () => {
      const request = vi.fn().mockResolvedValue({ ok: true, value: {} });
      const client = { send: vi.fn(), request } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      await act(async () => { fireEvent.keyDown(tree, { key: 'z', ctrlKey: true, shiftKey: true }); });
      expect(request).toHaveBeenCalledWith({ method: 'redoFileNavigatorItem', params: { label: 'files' } });
    });

    it('a conflict response from undo opens MoveConflictDialog', async () => {
      const request = vi.fn().mockResolvedValue({ ok: true, value: { conflict: { fromRelPath: 'dest/README.md', toRelPath: '' } } });
      const client = { send: vi.fn(), request } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      await act(async () => { fireEvent.keyDown(tree, { key: 'z', metaKey: true }); });
      expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    });

    it('confirming an undo conflict retries undoFileNavigatorItem with overwrite', async () => {
      const request = vi.fn().mockResolvedValue({ ok: true, value: { conflict: { fromRelPath: 'dest/README.md', toRelPath: '' } } });
      const send = vi.fn();
      const client = { send, request } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={4} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      await act(async () => { fireEvent.keyDown(tree, { key: 'z', metaKey: true }); });

      fireEvent.click(screen.getByRole('button', { name: /overwrite/i }));

      expect(send).toHaveBeenCalledWith({ method: 'undoFileNavigatorItem', params: { label: 'files', overwrite: true } });
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });

    it('confirming a redo conflict retries redoFileNavigatorItem with overwrite', async () => {
      const request = vi.fn().mockResolvedValue({ ok: true, value: { conflict: { fromRelPath: 'README.md', toRelPath: 'dest' } } });
      const send = vi.fn();
      const client = { send, request } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={5} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      await act(async () => { fireEvent.keyDown(tree, { key: 'z', metaKey: true, shiftKey: true }); });

      fireEvent.click(screen.getByRole('button', { name: /overwrite/i }));

      expect(send).toHaveBeenCalledWith({ method: 'redoFileNavigatorItem', params: { label: 'files', overwrite: true } });
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });

    it('cancelling a conflict leaves it unmoved and closes the dialog without sending anything', async () => {
      const request = vi.fn().mockResolvedValue({ ok: true, value: { conflict: { fromRelPath: 'dest/README.md', toRelPath: '' } } });
      const send = vi.fn();
      const client = { send, request } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      await act(async () => { fireEvent.keyDown(tree, { key: 'z', metaKey: true }); });

      fireEvent.click(screen.getByRole('button', { name: /cancel/i }));

      expect(send).not.toHaveBeenCalled();
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });

    it('all four undo/redo chords are intercepted while other Cmd/Ctrl chords still fall through', () => {
      const send = vi.fn();
      const request = vi.fn().mockResolvedValue({ ok: true, value: {} });
      const client = { send, request } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;

      for (const event of [
        { key: 'z', metaKey: true },
        { key: 'z', ctrlKey: true },
        { key: 'z', metaKey: true, shiftKey: true },
        { key: 'z', ctrlKey: true, shiftKey: true },
      ]) {
        const nativeEvent = fireEvent.keyDown(tree, event);
        expect(nativeEvent).toBe(false); // preventDefault() was called
      }

      // A different Cmd chord (tab-management) is not intercepted: no undo/redo RPC fires for it.
      fireEvent.keyDown(tree, { key: 'w', metaKey: true });
      expect(request).toHaveBeenCalledTimes(4);
    });
  });

  describe('search', () => {
    it('the Search files button renders with its tooltip', () => {
      const client = { send: vi.fn(), request: vi.fn(() => new Promise(() => { /* never resolves */ })) } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      expect(screen.getByTitle('Search files')).toBeInTheDocument();
    });

    it('clicking Search files opens the pop-up showing Searching… before the list resolves, then matches after', async () => {
      const { promise, resolve } = withResolvers<RequestResult<{ paths: string[] }>>();
      const client = { send: vi.fn(), request: vi.fn(() => promise) } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      fireEvent.click(screen.getByTitle('Search files'));
      expect(screen.getByText('Searching…')).toBeInTheDocument();
      await act(async () => { resolve({ ok: true, value: { paths: ['src/index.ts', 'README.md'] } }); await promise; });
      fireEvent.change(screen.getByPlaceholderText('Find file…'), { target: { value: 'index' } });
      expect(screen.getByText('> src/index.ts')).toBeInTheDocument();
    });

    it('shows (no matching files) for a non-matching query and Enter is a no-op', async () => {
      const client = { send: vi.fn(), request: vi.fn(() => Promise.resolve({ ok: true, value: { paths: ['README.md'] } })) } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      fireEvent.click(screen.getByTitle('Search files'));
      await act(async () => { await Promise.resolve(); });
      const input = screen.getByPlaceholderText('Find file…');
      fireEvent.change(input, { target: { value: 'zzz' } });
      expect(screen.getByText('(no matching files)')).toBeInTheDocument();
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(screen.getByPlaceholderText('Find file…')).toBeInTheDocument();
    });

    it('Escape closes the pop-up and returns focus to the tree', async () => {
      const client = { send: vi.fn(), request: vi.fn(() => Promise.resolve({ ok: true, value: { paths: ['README.md'] } })) } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      fireEvent.click(screen.getByTitle('Search files'));
      await act(async () => { await Promise.resolve(); });
      fireEvent.keyDown(screen.getByPlaceholderText('Find file…'), { key: 'Escape' });
      expect(screen.queryByPlaceholderText('Find file…')).not.toBeInTheDocument();
      expect(container.querySelector('[role="tree"]')).toHaveFocus();
    });

    it('Tab accepts the ghost completion into the input without closing the pop-up', async () => {
      const client = { send: vi.fn(), request: vi.fn(() => Promise.resolve({ ok: true, value: { paths: ['src/index.ts'] } })) } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      fireEvent.click(screen.getByTitle('Search files'));
      await act(async () => { await Promise.resolve(); });
      const input = screen.getByPlaceholderText('Find file…');
      fireEvent.change(input, { target: { value: 'index' } });
      fireEvent.keyDown(input, { key: 'Tab' });
      expect(screen.getByPlaceholderText('Find file…')).toHaveValue('index.ts');
      expect(screen.getByPlaceholderText('Find file…')).toBeInTheDocument();
    });

    it('selecting a match sends revealFileNavigatorItem and selects the row once it appears', async () => {
      const send = vi.fn();
      const client = { send, request: vi.fn(() => Promise.resolve({ ok: true, value: { paths: ['src/index.ts'] } })) } as unknown as JanusClient;
      const { rerender } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      fireEvent.click(screen.getByTitle('Search files'));
      await act(async () => { await Promise.resolve(); });
      fireEvent.change(screen.getByPlaceholderText('Find file…'), { target: { value: 'index' } });
      fireEvent.keyDown(screen.getByPlaceholderText('Find file…'), { key: 'Enter' });
      expect(send).toHaveBeenCalledWith({ method: 'revealFileNavigatorItem', params: { label: 'files', relPath: 'src/index.ts' } });
      expect(screen.queryByPlaceholderText('Find file…')).not.toBeInTheDocument();
      rerender(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      expect(screen.getByText('index.ts').closest('[role="treeitem"]')).toHaveAttribute('aria-selected', 'true');
    });

    it('a reply that arrives after the pop-up is closed does not reopen or repopulate it', async () => {
      const { promise, resolve } = withResolvers<RequestResult<{ paths: string[] }>>();
      const client = { send: vi.fn(), request: vi.fn(() => promise) } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      fireEvent.click(screen.getByTitle('Search files'));
      fireEvent.keyDown(screen.getByPlaceholderText('Find file…'), { key: 'Escape' });
      expect(screen.queryByPlaceholderText('Find file…')).not.toBeInTheDocument();
      await act(async () => { resolve({ ok: true, value: { paths: ['README.md'] } }); await promise; });
      expect(screen.queryByPlaceholderText('Find file…')).not.toBeInTheDocument();
    });
  });

  describe('multi-row keyboard selection', () => {
    it('Shift+ArrowDown extends the selection and Shift+ArrowUp shrinks it back', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      fireEvent.mouseDown(screen.getByText('src'), { button: 0 });
      fireEvent.keyDown(tree, { key: 'ArrowDown', shiftKey: true });
      expect(container.querySelectorAll('[aria-selected="true"]')).toHaveLength(2);
      fireEvent.keyDown(tree, { key: 'ArrowDown', shiftKey: true });
      expect(container.querySelectorAll('[aria-selected="true"]')).toHaveLength(3);
      fireEvent.keyDown(tree, { key: 'ArrowUp', shiftKey: true });
      expect(container.querySelectorAll('[aria-selected="true"]')).toHaveLength(2);
    });

    it('Shift+ArrowUp at the top row changes nothing', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      fireEvent.mouseDown(screen.getByText('src'), { button: 0 });
      fireEvent.keyDown(tree, { key: 'ArrowUp', shiftKey: true });
      expect(container.querySelectorAll('[aria-selected="true"]')).toHaveLength(1);
      expect(screen.getByText('src').closest('[role="treeitem"]')!.getAttribute('aria-selected')).toBe('true');
    });

    it('Cmd+A selects the cursor row\'s siblings without the expanded subtree', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      fireEvent.mouseDown(screen.getByText('README.md'), { button: 0 });
      fireEvent.keyDown(tree, { key: 'a', metaKey: true });
      const selected = [...container.querySelectorAll('[aria-selected="true"]')].map((row) => row.textContent);
      expect(selected).toEqual(['src', 'README.md']);
    });

    it('Cmd+A with no cursor selects nothing', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      const tree = container.querySelector('[role="tree"]')!;
      fireEvent.keyDown(tree, { key: 'a', metaKey: true });
      expect(container.querySelectorAll('[aria-selected="true"]')).toHaveLength(0);
    });
  });

  describe('row context menu', () => {
    afterEach(() => {
      clearClipboard();
    });

    it('opens for the right-clicked row and leaves the selection untouched', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      fireEvent.mouseDown(screen.getByText('src'), { button: 0 });
      fireEvent.contextMenu(screen.getByText('README.md'));
      expect(screen.getByRole('menu')).toBeInTheDocument();
      const selected = [...container.querySelectorAll('[aria-selected="true"]')].map((row) => row.textContent);
      expect(selected).toEqual(['src']);
    });

    it('treats a Ctrl+left-click as a selection toggle and opens no menu', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      fireEvent.mouseDown(screen.getByText('src'), { button: 0 });
      fireEvent.mouseDown(screen.getByText('README.md'), { button: 0, ctrlKey: true });
      const notPrevented = fireEvent.contextMenu(screen.getByText('README.md'), { button: 0, ctrlKey: true });
      expect(notPrevented).toBe(false);
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      const selected = [...container.querySelectorAll('[aria-selected="true"]')].map((row) => row.textContent);
      expect(selected).toEqual(['src', 'README.md']);
    });

    it('asks for no selection action on a Ctrl+left-click inside a multi-row selection', () => {
      const request = vi.fn().mockResolvedValue({ ok: true, value: null });
      const client = { send: vi.fn(), request } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      fireEvent.mouseDown(screen.getByText('README.md'), { button: 0 });
      fireEvent.mouseDown(screen.getByText('index.ts'), { button: 0, ctrlKey: true });
      fireEvent.contextMenu(screen.getByText('index.ts'), { button: 0, ctrlKey: true });
      expect(request).not.toHaveBeenCalledWith(
        expect.objectContaining({ method: 'fileNavigatorSelectionAction' }),
      );
    });

    it('still opens the menu for a secondary-button right-click made while Ctrl is held', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      fireEvent.contextMenu(screen.getByText('README.md'), { button: 2, ctrlKey: true });
      expect(screen.getByRole('menu')).toBeInTheDocument();
    });

    it('updates Paste in an open menu when the clipboard changes', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      fireEvent.contextMenu(screen.getByText('README.md'));
      expect(screen.queryByText('Paste')).not.toBeInTheDocument();
      act(() => { setClipboard('copy', ['/home/user/project/README.md']); });
      expect(screen.getByText('Paste')).toBeInTheDocument();
      act(() => { clearClipboard(); });
      expect(screen.queryByText('Paste')).not.toBeInTheDocument();
    });

    it('omits Open, Edit, Open with, and Rename on the ".." row', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      const files = makeFiles({ rows: [{ path: '..', name: '..', depth: 0, dir: true }] });
      render(<FileNavigatorTab files={files} client={client} index={0} label="files" />);
      fireEvent.contextMenu(screen.getByText('..'));
      expect(screen.queryByText('Open')).not.toBeInTheDocument();
      expect(screen.queryByText('Edit')).not.toBeInTheDocument();
      expect(screen.queryByText('Open with')).not.toBeInTheDocument();
      expect(screen.queryByText('Rename')).not.toBeInTheDocument();
      expect(screen.getByText('Delete')).toBeInTheDocument();
    });

    it('omits Edit on a directory row', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      const files = makeFiles({ rows: [{ path: 'src', name: 'src', depth: 0, dir: true }] });
      render(<FileNavigatorTab files={files} client={client} index={0} label="files" />);
      fireEvent.contextMenu(screen.getByText('src'));
      expect(screen.queryByText('Edit')).not.toBeInTheDocument();
    });

    it.each(['notes.txt', 'photo.png'])('choosing Edit for %s edits it via the navigator-scoped RPC', (name) => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const files = makeFiles({ rows: [{ path: name, name, depth: 0, dir: false }] });
      render(<FileNavigatorTab files={files} client={client} index={0} label="files" />);
      fireEvent.contextMenu(screen.getByText(name));
      fireEvent.click(screen.getByText('Edit'));
      expect(send).toHaveBeenCalledWith({
        method: 'fileNavigatorOpen', params: { label: 'files', relPath: name, command: 'edit' },
      });
    });

    it('opens every selected image from a selected image row', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const files = makeFiles({ rows: [
        { path: 'first.png', name: 'first.png', depth: 0, dir: false },
        { path: 'second.jpg', name: 'second.jpg', depth: 0, dir: false },
      ] });
      render(<FileNavigatorTab files={files} client={client} index={0} label="files" multiOpen={multiOpenablePaths} />);
      fireEvent.mouseDown(screen.getByText('first.png'), { button: 0 });
      fireEvent.mouseDown(screen.getByText('second.jpg'), { button: 0, metaKey: true });
      fireEvent.contextMenu(screen.getByText('second.jpg'));
      fireEvent.click(screen.getByText('Open'));
      expect(send).toHaveBeenNthCalledWith(1, { method: 'fileNavigatorOpen', params: { label: 'files', relPath: 'first.png', command: 'open' } });
      expect(send).toHaveBeenNthCalledWith(2, { method: 'fileNavigatorOpen', params: { label: 'files', relPath: 'second.jpg', command: 'open' } });
    });

    it('edits every selected image from a selected image row', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      const files = makeFiles({ rows: [
        { path: 'first.png', name: 'first.png', depth: 0, dir: false },
        { path: 'second.jpg', name: 'second.jpg', depth: 0, dir: false },
      ] });
      render(<FileNavigatorTab files={files} client={client} index={0} label="files" multiOpen={multiOpenablePaths} />);
      fireEvent.mouseDown(screen.getByText('first.png'), { button: 0 });
      fireEvent.mouseDown(screen.getByText('second.jpg'), { button: 0, metaKey: true });
      fireEvent.contextMenu(screen.getByText('second.jpg'));
      fireEvent.click(screen.getByText('Edit'));
      expect(send).toHaveBeenNthCalledWith(1, { method: 'fileNavigatorOpen', params: { label: 'files', relPath: 'first.png', command: 'edit' } });
      expect(send).toHaveBeenNthCalledWith(2, { method: 'fileNavigatorOpen', params: { label: 'files', relPath: 'second.jpg', command: 'edit' } });
    });

    it('choosing Delete opens the ordinary delete confirmation', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      fireEvent.contextMenu(screen.getByText('README.md'));
      fireEvent.click(screen.getByText('Delete'));
      expect(screen.getByText('Delete "README.md"?')).toBeInTheDocument();
    });

    it('confirming a Delete chosen from the menu clears the selection', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      fireEvent.mouseDown(screen.getByText('src'), { button: 0 });
      fireEvent.contextMenu(screen.getByText('README.md'));
      fireEvent.click(screen.getByText('Delete'));
      fireEvent.click(screen.getByRole('button', { name: /delete/i }));
      expect(container.querySelectorAll('[aria-selected="true"]')).toHaveLength(0);
      expect(container.querySelector('[data-cursor]')).toBeNull();
    });

    it('choosing Delete on a row inside a multi-selection deletes the whole selection', () => {
      const send = vi.fn();
      const client = { send } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={3} label="files" />);
      fireEvent.mouseDown(screen.getByText('src'), { button: 0 });
      fireEvent.mouseDown(screen.getByText('README.md'), { button: 0, metaKey: true });
      fireEvent.contextMenu(screen.getByText('README.md'));
      fireEvent.click(screen.getByText('Delete'));
      expect(screen.getByText('Delete 2 items?')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /delete/i }));
      expect(send).toHaveBeenCalledWith({
        method: 'deleteFileNavigatorItems',
        params: { label: 'files', paths: ['src', 'README.md'] },
      });
    });

    it('choosing Copy arms the clipboard with the clicked row', () => {
      const writeText = stubSystemClipboard();
      const client = { send: vi.fn() } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      fireEvent.contextMenu(screen.getByText('README.md'));
      fireEvent.click(screen.getByText('Copy'));
      expect(getClipboardSnapshot()).toEqual({ mode: 'copy', paths: ['/home/user/project/README.md'] });
      expect(writeText).toHaveBeenCalledWith('README.md');
      Reflect.deleteProperty(navigator, 'clipboard');
    });

    it('choosing Copy file path writes navigator-relative paths, newline-separated, without arming the file clipboard', () => {
      const writeText = stubSystemClipboard();
      const client = { send: vi.fn() } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={3} label="files" />);
      fireEvent.mouseDown(screen.getByText('src'), { button: 0 });
      fireEvent.mouseDown(screen.getByText('README.md'), { button: 0, metaKey: true });
      fireEvent.contextMenu(screen.getByText('README.md'));
      fireEvent.click(screen.getByText('Copy file path'));
      expect(writeText).toHaveBeenCalledWith('src\nREADME.md');
      expect(getClipboardSnapshot()).toBeNull();
      Reflect.deleteProperty(navigator, 'clipboard');
    });

    it('choosing Duplicate copies the clicked row into its own directory', () => {
      const request = vi.fn().mockResolvedValue({ ok: true, value: { total: 1, failedPaths: [] } });
      const client = { send: vi.fn(), request } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={3} label="files" />);
      fireEvent.contextMenu(screen.getByText('index.ts'));
      fireEvent.click(screen.getByText('Duplicate'));
      expect(request).toHaveBeenCalledWith({
        method: 'pasteFileNavigatorItems',
        params: {
          label: 'files',
          sources: ['/home/user/project/src/index.ts'],
          destinationPath: 'src',
          mode: 'copy',
          policy: undefined,
        },
      });
      expect(getClipboardSnapshot()).toBeNull();
    });

    it('choosing Open with shows the chooser for a file a registered opener claims', async () => {
      const request = vi.fn().mockResolvedValue({
        ok: true,
        value: {
          choices: [
            { label: 'Open as markdown', command: 'open' },
            { label: 'Edit as text', command: 'edit text' },
            { label: 'Open externally', command: 'open external' },
          ],
        },
      });
      const client = { send: vi.fn(), request } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      fireEvent.contextMenu(screen.getByText('README.md'));
      await act(async () => { fireEvent.click(screen.getByText('Open with')); });
      expect(request).toHaveBeenCalledWith({
        method: 'fileNavigatorOpeners',
        params: { label: 'files', relPath: 'README.md', edit: false, all: true },
      });
      expect(screen.getByText('Open README.md with')).toBeInTheDocument();
      expect(screen.getByText('Open as markdown')).toBeInTheDocument();
    });

    it('edits every selected file when choosing Edit as text', async () => {
      const send = vi.fn();
      const request = vi.fn().mockResolvedValue({
        ok: true,
        value: {
          choices: [
            { label: 'Open as markdown', command: 'open' },
            { label: 'Edit as text', command: 'edit text' },
            { label: 'Open externally', command: 'open external' },
          ],
        },
      });
      const client = { send, request } as unknown as JanusClient;
      render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      fireEvent.mouseDown(screen.getByText('src'), { button: 0 });
      fireEvent.mouseDown(screen.getByText('README.md'), { button: 0, metaKey: true });
      fireEvent.contextMenu(screen.getByText('README.md'));
      await act(async () => { fireEvent.click(screen.getByText('Open with')); });
      fireEvent.click(screen.getByText('Edit as text'));
      expect(send).toHaveBeenNthCalledWith(1, {
        method: 'fileNavigatorOpen', params: { label: 'files', relPath: 'src', command: 'edit text' },
      });
      expect(send).toHaveBeenNthCalledWith(2, {
        method: 'fileNavigatorOpen', params: { label: 'files', relPath: 'README.md', command: 'edit text' },
      });
    });

    it('returns keyboard focus to the tree when it closes', () => {
      const client = { send: vi.fn() } as unknown as JanusClient;
      const { container } = render(<FileNavigatorTab files={makeFiles()} client={client} index={0} label="files" />);
      fireEvent.contextMenu(screen.getByText('README.md'));
      expect(document.activeElement).toBe(screen.getByRole('menu'));
      fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      expect(document.activeElement).toBe(container.querySelector('[role="tree"]'));
    });
  });
});

// `Promise.withResolvers` (ES2024) predates this project's `lib` target; a small typed shim keeps
// the tests off the disallowed "extract resolver from `new Promise()`" pattern regardless.
function withResolvers<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  const state = { resolve: undefined as unknown as (value: T) => void };
  const promise = new Promise<T>((resolve) => { state.resolve = resolve; });
  return { promise, resolve: state.resolve };
}
