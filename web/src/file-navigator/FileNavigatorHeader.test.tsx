import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FileNavigatorHeader } from './FileNavigatorHeader';

const callbacks = {
  onOpenGithub: vi.fn(), onSetDetail: vi.fn(), onCollapseAll: vi.fn(),
  onSearch: vi.fn(), onNewFile: vi.fn(), onNewDirectory: vi.fn(),
};

describe('FileNavigatorHeader', () => {
  it('renders the remote host as ordinary location text ahead of the root', () => {
    const { container } = render(
      <FileNavigatorHeader
        root="/remote/ws"
        branch="main"
        remote={{ host: 'devbox', address: 'alice@devbox:/srv/project' }}
        {...callbacks}
      />,
    );
    expect(screen.getByTitle('Remote: alice@devbox:/srv/project')).toHaveTextContent('devbox');
    const children = container.querySelector('.files-meta')?.children;
    expect(children?.[0]).toHaveClass('files-loc');
    expect(children?.[0]).not.toHaveClass('tab-remote-chip');
    expect(children?.[1]).toHaveTextContent('/remote/ws');
    expect(children?.[1]).toHaveClass('files-loc');
    expect(children?.[2]).toHaveTextContent('main');
    expect(children?.[3]).toHaveClass('files-flags');
    expect(children?.[3].querySelector('.connection-plug')).toHaveAttribute('aria-label', 'Connected');
  });

  it('shows the saved host name when the launch resolved from one, keeping the full destination as its title', () => {
    render(
      <FileNavigatorHeader
        root="/remote/ws"
        remote={{ host: '10.27.1.94', address: 'anonymouscoward@10.27.1.94:/srv/project', hostName: 'thecandykingdom' }}
        {...callbacks}
      />,
    );
    expect(screen.getByTitle('Remote: anonymouscoward@10.27.1.94:/srv/project')).toHaveTextContent('thecandykingdom');
  });

  it('renders no remote chip for a local tree', () => {
    render(<FileNavigatorHeader root="/local/ws" {...callbacks} />);
    expect(screen.queryByLabelText('Remote')).toBeNull();
    expect(screen.queryByLabelText('Connected')).toBeNull();
  });

  it.each([
    ['reconnecting', 'Reconnecting'],
    ['provisioning', 'Provisioning'],
  ] as const)('shows %s connection status for a remote tree', (status, label) => {
    render(
      <FileNavigatorHeader
        root="$workspace/bekir" remote={{ host: 'devbox', address: 'devbox', [status]: true }}
        {...callbacks}
      />,
    );
    expect(screen.getByLabelText(label)).toBeInTheDocument();
  });

  it('keeps the centre-strip header on one line', () => {
    const { container } = render(<FileNavigatorHeader root="/local/ws" {...callbacks} />);
    expect(container.querySelector('.files-header')).not.toHaveClass('files-header--docked');
  });

  it('passes the branch through to the commit button tooltip', () => {
    const { container } = render(
      <FileNavigatorHeader root="/local/ws" branch="main" onCommit={vi.fn()} {...callbacks} />,
    );
    const commit = container.querySelector('.files-commit')!;
    expect(commit.getAttribute('title')).toBe('Commit changes to origin (branch main)');
  });

  it('stacks the header onto two lines while docked', () => {
    const { container } = render(
      <FileNavigatorHeader root="/local/ws" dock="left" branch="master" {...callbacks} />,
    );
    const header = container.querySelector('.files-header');

    expect(header).toHaveClass('files-header--docked');
    expect(header?.children).toHaveLength(2);
    expect(header?.children[0]).toHaveClass('files-meta');
    expect(header?.children[1]).toHaveClass('files-actions');
  });

  it('offers the docked header the same actions apart from the split control', () => {
    const { container } = render(
      <FileNavigatorHeader
        root="/local/ws" dock="left" onSplit={vi.fn()} onPull={vi.fn()} onCommit={vi.fn()} {...callbacks}
      />,
    );
    const actions = container.querySelector('.files-actions');

    expect(actions?.querySelector('.tab-split')).toBeNull();
    for (const action of ['.files-pull', '.files-commit', '.files-search', '.files-new-file', '.files-new-directory', '.files-dock-cycle', '.files-detail-cycle', '.files-collapse-all']) {
      expect(actions?.querySelector(action), `header action ${action}`).not.toBeNull();
    }
  });

  it('renders the pull button when onPull is provided and places it after the GitHub button', () => {
    const { container } = render(<FileNavigatorHeader root="/local/ws" onPull={vi.fn()} githubUrl="https://github.com/owner/repo/commits/main/" {...callbacks} />);
    const actions = [...(container.querySelector('.files-actions')!.children)];
    const pull = actions.find((child) => child.className === 'files-pull');
    expect(pull).toBeDefined();
    expect(actions.indexOf(pull!)).toBeGreaterThan(actions.findIndex((child) => child.className === 'files-github'));
  });

  it('renders no pull button without onPull', () => {
    const { container } = render(<FileNavigatorHeader root="/local/ws" {...callbacks} />);
    expect(container.querySelector('.files-pull')).toBeNull();
  });

  it('hands the GitHub button the url the tree reported, not the one it was given', () => {
    const onOpenGithub = vi.fn();
    const { container } = render(
      <FileNavigatorHeader root="/local/ws" githubUrl="https://github.com/owner/repo/commits/main/" {...callbacks} onOpenGithub={onOpenGithub} />,
    );
    const button = container.querySelector('.files-github');
    expect(button).not.toBeNull();

    fireEvent.click(button!);

    expect(onOpenGithub).toHaveBeenCalledWith('https://github.com/owner/repo/commits/main/');
  });

  it('offers no GitHub button for a tree with no remote', () => {
    const { container } = render(<FileNavigatorHeader root="/local/ws" {...callbacks} />);
    expect(container.querySelector('.files-github')).toBeNull();
  });

  it('passes the pull status through to the button', () => {
    const { container } = render(<FileNavigatorHeader root="/local/ws" onPull={vi.fn()} pull="pulling" {...callbacks} />);
    expect(container.querySelector('.files-pull--pulling')).not.toBeNull();
  });

  it('renders the commit button immediately after the pull button', () => {
    const { container } = render(
      <FileNavigatorHeader root="/local/ws" onPull={vi.fn()} onCommit={vi.fn()} {...callbacks} />,
    );
    const actions = [...(container.querySelector('.files-actions')!.children)];
    const pull = actions.findIndex((child) => child.className === 'files-pull');
    const commit = actions.findIndex((child) => child.className === 'files-commit');
    expect(commit).toBe(pull + 1);
  });

  it('renders no commit button without onCommit', () => {
    const { container } = render(<FileNavigatorHeader root="/local/ws" onPull={vi.fn()} {...callbacks} />);
    expect(container.querySelector('.files-commit')).toBeNull();
  });

  it('passes the commit status through to the button', () => {
    const { container } = render(
      <FileNavigatorHeader root="/local/ws" onCommit={vi.fn()} commit="committing" {...callbacks} />,
    );
    expect(container.querySelector('.files-commit--committing')).not.toBeNull();
  });
});
