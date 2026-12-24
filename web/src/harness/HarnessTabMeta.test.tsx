import React from 'react';
import { render, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { HarnessTabMeta } from './HarnessTabMeta';

describe('HarnessTabMeta', () => {
  it('renders the recording flag as a pressable button once the tab has a recording', () => {
    const onOpenRecording = vi.fn();
    const { container } = render(<HarnessTabMeta cwd="~/project" hasRecorder onOpenRecording={onOpenRecording} />);

    const flag = screen.getByRole('button', { name: 'recording' });
    fireEvent.click(flag);

    expect(flag).toHaveClass('tab-flag--active');
    expect(onOpenRecording).toHaveBeenCalledOnce();
    // The class the stylesheet resets the button's chrome with. Nothing reads it, so a rename would
    // silently drop the styling and render the flag raised and bordered among flat controls.
    expect(container.querySelector('.tab-recording')).toBe(flag);
  });

  // The two facts are separate on purpose: a `-w` harness tab still provisioning has a recorder but
  // no file, and the row has to say "recording" about a tab that will record rather than show nothing.
  it('renders the flag plain and unpressable before the tab has produced a recording', () => {
    render(<HarnessTabMeta cwd="~/project" hasRecorder />);

    const flag = screen.getByTitle('recording');
    expect(screen.queryByRole('button', { name: 'recording' })).toBeNull();
    expect(flag).not.toHaveClass('tab-flag--active');
    // A disabled button is still focusable, so an inert flag is a span and the row is not one
    // anybody tabs through.
    expect(flag.tagName).toBe('SPAN');
  });

  it('labels the flag the same in both states, because it is a recording either way', () => {
    const { rerender } = render(<HarnessTabMeta cwd="~/project" hasRecorder />);
    expect(screen.getByTitle('recording')).toHaveAttribute('aria-label', 'recording');
    rerender(<HarnessTabMeta cwd="~/project" hasRecorder onOpenRecording={() => {}} />);
    expect(screen.getByTitle('recording')).toHaveAttribute('aria-label', 'recording');
  });

  it('draws the not-recording flag when the tab is not recording', () => {
    render(<HarnessTabMeta cwd="~/project" hasRecorder recordingOff onOpenRecording={() => {}} />);

    const flag = screen.getByTitle('not recording');
    expect(flag.tagName).toBe('SPAN');
    expect(flag).toHaveAttribute('aria-label', 'not recording');
    expect(flag).not.toHaveClass('tab-flag--active');
    expect(screen.queryByRole('button', { name: 'recording' })).toBeNull();
  });

  it('renders no recording flag at all for a tab kind that never records', () => {
    render(<HarnessTabMeta cwd="~/project" />);
    expect(screen.queryByTitle('recording')).toBeNull();
  });

  it('renders the display form of the cwd when cwdDisplay is given', () => {
    const { container } = render(
      <HarnessTabMeta cwd="$root/workspace/bekir" cwdDisplay="$workspace" />,
    );
    expect(container.querySelector('.tab-cwd')).toHaveTextContent('$workspace');
  });

  it('falls back to the plain cwd when cwdDisplay is absent', () => {
    const { container } = render(<HarnessTabMeta cwd="~/project" />);
    expect(container.querySelector('.tab-cwd')).toHaveTextContent('~/project');
  });

  it('renders the exact Split control only when enabled', () => {
    const onSplit = vi.fn();
    const { rerender } = render(<HarnessTabMeta cwd="~/project" onSplit={onSplit} />);
    const button = screen.getByRole('button', { name: 'Split' });
    expect(button).toHaveAttribute('title', 'Split');
    fireEvent.click(button);
    expect(onSplit).toHaveBeenCalledOnce();
    rerender(<HarnessTabMeta cwd="~/project" />);
    expect(screen.queryByRole('button', { name: 'Split' })).toBeNull();
  });

  it('renders the file-navigator button only when onOpenFileNavigator is provided', () => {
    const { getByTitle } = render(<HarnessTabMeta cwd="~/project" onOpenFileNavigator={() => {}} />);
    expect(getByTitle('Open file navigator here')).toBeInTheDocument();
  });

  it('does not render the file-navigator button when onOpenFileNavigator is omitted', () => {
    const { queryByTitle } = render(<HarnessTabMeta cwd="~/project" />);
    expect(queryByTitle('Open file navigator here')).not.toBeInTheDocument();
  });

  it('invokes the callback when the file-navigator button is clicked', () => {
    const onOpen = vi.fn();
    const { getByTitle } = render(<HarnessTabMeta cwd="~/project" onOpenFileNavigator={onOpen} />);
    getByTitle('Open file navigator here').click();
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('renders the launch-agent button only when onLaunchShellHere is provided', () => {
    const { getByTitle } = render(<HarnessTabMeta cwd="~/project" onLaunchShellHere={() => {}} />);
    expect(getByTitle('New shell here')).toBeInTheDocument();
  });

  it('does not render the launch-agent button when onLaunchShellHere is omitted', () => {
    const { queryByTitle } = render(<HarnessTabMeta cwd="~/project" />);
    expect(queryByTitle('New shell here')).not.toBeInTheDocument();
  });

  it('invokes the callback when the launch-agent button is clicked', () => {
    const onLaunch = vi.fn();
    const { getByTitle } = render(<HarnessTabMeta cwd="~/project" onLaunchShellHere={onLaunch} />);
    getByTitle('New shell here').click();
    expect(onLaunch).toHaveBeenCalledTimes(1);
  });

  it('names the workspace in both action tooltips for a workspaced tab', () => {
    const { getByTitle } = render(
      <HarnessTabMeta
        cwd="~/project"
        flags={['workspaced']}
        onOpenFileNavigator={() => {}}
        onLaunchShellHere={() => {}}
      />,
    );
    expect(getByTitle('Open file navigator in this workspace')).toBeInTheDocument();
    expect(getByTitle('New shell in this workspace')).toBeInTheDocument();
  });

  it('names the workspace in both action tooltips while the workspace is provisioning', () => {
    const { getByTitle } = render(
      <HarnessTabMeta cwd="~/project" flags={['provisioning']} onOpenFileNavigator={() => {}} onLaunchShellHere={() => {}} />,
    );
    expect(getByTitle('Open file navigator in this workspace')).toBeInTheDocument();
    expect(getByTitle('New shell in this workspace')).toBeInTheDocument();
  });

  it('keeps both here tooltips for a plain tab', () => {
    const { getByTitle } = render(
      <HarnessTabMeta cwd="~/project" onOpenFileNavigator={() => {}} onLaunchShellHere={() => {}} />,
    );
    expect(getByTitle('Open file navigator here')).toBeInTheDocument();
    expect(getByTitle('New shell here')).toBeInTheDocument();
  });

  it('uses a caller-supplied launch title and disabled state', () => {
    const { getByTitle } = render(
      <HarnessTabMeta
        cwd="~/project"
        onLaunchShellHere={() => {}}
        launchTitle="Waiting for the workspace"
        launchDisabled
      />,
    );
    expect(getByTitle('Waiting for the workspace')).toBeDisabled();
  });

  it('renders the transcript button only when onOpenTranscript is provided', () => {
    const { getByTitle } = render(<HarnessTabMeta cwd="~/project" onOpenTranscript={() => {}} />);
    expect(getByTitle('Open transcript')).toBeInTheDocument();
  });

  it('does not render the transcript button when onOpenTranscript is omitted', () => {
    const { queryByTitle } = render(<HarnessTabMeta cwd="~/project" />);
    expect(queryByTitle('Open transcript')).not.toBeInTheDocument();
  });

  it('invokes the callback when the transcript button is clicked', () => {
    const onOpen = vi.fn();
    const { getByTitle } = render(<HarnessTabMeta cwd="~/project" onOpenTranscript={onOpen} />);
    getByTitle('Open transcript').click();
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('groups every optional metadata button in the right-side actions', () => {
    const status = { hasContent: true, onEnter: () => {}, onLeave: () => {}, onClick: () => {} };
    const { container } = render(
      <HarnessTabMeta
        cwd="~/project"
        onOpenFileNavigator={() => {}}
        onLaunchShellHere={() => {}}
        onOpenTranscript={() => {}}
        connectionsButton={status}
        scheduleButton={status}
        onSplit={() => {}}
      />,
    );
    const actions = container.querySelector('.tab-meta-actions')!;

    expect(actions.querySelectorAll('button')).toHaveLength(6);
    expect(container.querySelector('.tab-meta')?.querySelectorAll(':scope > button')).toHaveLength(0);
  });

  it('renders no model/effort chips when those props are omitted', () => {
    const { container } = render(<HarnessTabMeta cwd="~/project" flags={['workspaced']} />);
    expect(container.querySelectorAll('.tab-meta-chip').length).toBe(0);
  });

  it('renders the role chip ahead of the model and effort chips', () => {
    const { container, getByLabelText } = render(
      <HarnessTabMeta cwd="~/project" role="planning" model="opus" effort="high" />,
    );
    const chips = [...container.querySelectorAll('.tab-meta-chip')];
    expect(chips.map((chip) => chip.getAttribute('title'))).toEqual([
      'Role: planning', 'Model: opus', 'Effort: high',
    ]);
    expect(getByLabelText('Role')).toHaveTextContent('planning');
  });

  it('renders no role chip when the role prop is omitted', () => {
    const { container, queryByLabelText } = render(
      <HarnessTabMeta cwd="~/project" model="opus" effort="high" />,
    );
    expect(queryByLabelText('Role')).toBeNull();
    expect(container.querySelectorAll('.tab-meta-chip').length).toBe(2);
  });

  it.each([
    ['kilo/deepseek/deepseek-v4.1-flash-1017', 'deepseek-v4.1-flash-1017'],
    ['opencode-go/deepseek-v4.1-flash', 'deepseek-v4.1-flash'],
    ['opus', 'opus'],
  ])('shows only the last segment of the model id %s, keeping the full id in its tooltip', (model, display) => {
    const { getByLabelText } = render(<HarnessTabMeta cwd="~/project" model={model} />);
    const chip = getByLabelText('Model');
    expect(chip.textContent).toBe(display);
    expect(chip).toHaveAttribute('title', `Model: ${model}`);
  });

  it('renders the workspaced flag as a box icon with its accessible label', () => {
    const { getByRole } = render(<HarnessTabMeta cwd="~/project" flags={['workspaced']} />);
    const flag = getByRole('img', { name: 'Workspaced' });
    expect(flag).toHaveAttribute('title', 'Workspaced');
    expect(flag.querySelector('svg[data-icon="box"]')).not.toBeNull();
    expect(flag).toHaveClass('tab-flag', 'tab-flag--active');
  });

  it('names the workspace on the workspaced icon instead of showing it in the bar at the workspace root', () => {
    const { container, getByRole, queryByText } = render(
      <HarnessTabMeta cwd="~/project/.janissary/workspace/opencode" cwdDisplay="$workspace/opencode" flags={['workspaced']} />,
    );
    const flag = getByRole('img', { name: 'Workspace: opencode' });
    expect(flag).toHaveAttribute('title', 'Workspace: opencode');
    expect(flag.querySelector('svg[data-icon="box"]')).not.toBeNull();
    expect(flag).toHaveClass('tab-flag', 'tab-flag--active');
    expect(container.querySelector('.tab-cwd')).toBeNull();
    expect(queryByText('$workspace/opencode')).toBeNull();
  });

  it('keeps only the part below the workspace in the bar for a tab inside its workspace', () => {
    const { container, getByRole } = render(
      <HarnessTabMeta cwd="~/project/.janissary/workspace/opencode/src/nested" cwdDisplay="$workspace/opencode/src/nested" flags={['workspaced']} />,
    );
    expect(container.querySelector('.tab-cwd')).toHaveTextContent('src/nested');
    expect(getByRole('img', { name: 'Workspace: opencode' })).toHaveAttribute('title', 'Workspace: opencode');
  });

  it('names a remote tab workspace on its icon with the host chip still leading the row', () => {
    const { container, getByLabelText, getByRole } = render(
      <HarnessTabMeta
        cwd="/srv/proj/.janissary/workspace/0123456789ab"
        cwdDisplay="$workspace/0123456789ab"
        flags={['workspaced']}
        remote={{ address: 'admin@devbox:/srv/proj', host: 'devbox' }}
      />,
    );
    expect(getByLabelText('Remote')).toHaveTextContent('devbox');
    expect(container.querySelector('.tab-cwd')).toBeNull();
    expect(getByRole('img', { name: 'Workspace: 0123456789ab' })).toHaveAttribute('title', 'Workspace: 0123456789ab');
  });

  it('keeps the symbol text and the plain Workspaced label when the display form names no workspace', () => {
    const { container, getByRole } = render(
      <HarnessTabMeta cwd="~/project/.janissary/workspace/bekir" cwdDisplay="$workspace" flags={['workspaced']} />,
    );
    expect(container.querySelector('.tab-cwd')).toHaveTextContent('$workspace');
    expect(getByRole('img', { name: 'Workspaced' })).toHaveAttribute('title', 'Workspaced');
  });

  it('renders the memory flag as a lit brain icon that is a picture, not a control', () => {
    const { getByRole } = render(<HarnessTabMeta cwd="~/project" flags={['memory']} />);
    const flag = getByRole('img', { name: 'Memory' });
    expect(flag).toHaveAttribute('title', 'Memory');
    expect(flag).toHaveClass('tab-flag', 'tab-flag--active');
    expect(flag.querySelector('svg[data-icon="brain"]')).not.toBeNull();
    expect(flag.tagName).toBe('SPAN');
    expect(flag).not.toHaveAttribute('tabindex');
  });

  it('draws the memory flag after the MCP flag in document order', () => {
    const { getAllByRole } = render(<HarnessTabMeta cwd="~/project" flags={['mcpInUse', 'memory']} />);
    expect(getAllByRole('img').map((flag) => flag.getAttribute('aria-label'))).toEqual(['MCP server in use', 'Memory']);
  });

  describe('the local memory control', () => {
    function control() {
      const onOpenMemory = vi.fn();
      const view = render(
        <HarnessTabMeta cwd="~/project" flags={['memory']} onOpenMemory={onOpenMemory} />,
      );
      return { onOpenMemory, ...view };
    }

    it('sends one open action on a pointer double-click', async () => {
      const user = userEvent.setup();
      const { onOpenMemory, getByRole } = control();

      await user.dblClick(getByRole('button', { name: 'Open memory store' }));

      expect(onOpenMemory).toHaveBeenCalledTimes(1);
    });

    it('only focuses the icon on a single pointer click', async () => {
      const user = userEvent.setup();
      const { onOpenMemory, getByRole } = control();
      const flag = getByRole('button', { name: 'Open memory store' });

      await user.click(flag);

      expect(onOpenMemory).not.toHaveBeenCalled();
      expect(flag).toHaveFocus();
    });

    it('sends one open action for each double-click', () => {
      const { onOpenMemory, getByRole } = control();
      const flag = getByRole('button', { name: 'Open memory store' });

      fireEvent.doubleClick(flag);
      fireEvent.doubleClick(flag);

      expect(onOpenMemory).toHaveBeenCalledTimes(2);
    });

    it.each([
      ['Enter', '{Enter}'],
      ['Space', '[Space]'],
    ])('sends one open action on %s', async (_key, keys) => {
      const user = userEvent.setup();
      const { onOpenMemory, getByRole } = control();
      getByRole('button', { name: 'Open memory store' }).focus();

      await user.keyboard(keys);

      expect(onOpenMemory).toHaveBeenCalledTimes(1);
    });

    it('sends one open action on an assistive detail-0 click', () => {
      const { onOpenMemory, getByRole } = control();

      fireEvent.click(getByRole('button', { name: 'Open memory store' }), { detail: 0 });

      expect(onOpenMemory).toHaveBeenCalledTimes(1);
    });

    it('names and tooltips the enabled button, keeping the lit glyph and row wrapping', () => {
      const { getByRole } = control();
      const flag = getByRole('button', { name: 'Open memory store' });

      expect(flag).toHaveAttribute('title', 'Open memory store');
      expect(flag).toHaveClass('tab-flag', 'tab-flag--active', 'tab-memory');
      expect(flag.querySelector('svg[data-icon="brain"]')).not.toBeNull();
      expect(flag.closest('.tab-flags')).not.toBeNull();
    });

    it('keeps the memory button directly after MCP in the flags row', () => {
      const { container } = render(
        <HarnessTabMeta cwd="~/project" flags={['mcpInUse', 'memory']} onOpenMemory={() => {}} />,
      );
      const flags = [...container.querySelectorAll('.tab-flag')];

      expect(flags.map((flag) => flag.getAttribute('aria-label'))).toEqual(['MCP server in use', 'Open memory store']);
    });

    it('puts the enabled button in the Tab order', async () => {
      const user = userEvent.setup();
      const { getByRole } = control();

      await user.tab();

      expect(getByRole('button', { name: 'Open memory store' })).toHaveFocus();
    });

    it.each([
      ['memoryAbsent', 'Memory store has not been created yet.'],
      ['memoryDisconnected', 'Connect to the harness to open its memory store.'],
    ])('draws %s as a muted, inert span with its exact tooltip', async (state, tooltip) => {
      const user = userEvent.setup();
      const onOpenMemory = vi.fn();
      const { getByRole, queryByRole } = render(
        <HarnessTabMeta cwd="~/project" flags={[state]} onOpenMemory={onOpenMemory} />,
      );
      const flag = getByRole('img', { name: tooltip });

      expect(flag).toHaveAttribute('title', tooltip);
      expect(flag.tagName).toBe('SPAN');
      expect(flag).not.toHaveAttribute('tabindex');
      expect(flag).not.toHaveClass('tab-flag--active');
      expect(flag).toHaveClass('tab-flag');
      expect(flag).not.toHaveClass('tab-memory');
      expect(flag.querySelector('svg[data-icon="brain"]')).not.toBeNull();
      expect(queryByRole('button', { name: 'Open memory store' })).toBeNull();
      await user.tab();
      expect(flag).not.toHaveFocus();
      fireEvent.click(flag);
      expect(onOpenMemory).not.toHaveBeenCalled();
    });

    it('renders no memory flag when the server projects none', () => {
      const { container } = render(
        <HarnessTabMeta cwd="~/project" onOpenMemory={() => {}} />,
      );
      expect(container.querySelector('.tab-flag[aria-label="Memory"], .tab-flag[aria-label="Open memory store"]')).toBeNull();
    });
  });

  it('renders the auto-permit flag as a bolt icon with its accessible label', () => {
    const { getByRole } = render(<HarnessTabMeta cwd="~/project" flags={['autoApprove']} />);
    const flag = getByRole('img', { name: 'Auto-permitting' });
    expect(flag).toHaveAttribute('title', 'Auto-permitting');
    expect(flag.querySelector('svg[data-icon="bolt"]')).not.toBeNull();
    expect(flag).not.toHaveClass('tab-flag--active');
  });

  it('renders the auto-approved flag as the same bolt, marked active for its green highlight', () => {
    const { getByRole } = render(<HarnessTabMeta cwd="~/project" flags={['autoApproved']} />);
    const flag = getByRole('img', { name: 'Auto-approval' });
    expect(flag).toHaveAttribute('title', 'Auto-approval');
    expect(flag).toHaveClass('tab-flag', 'tab-flag--active');
    expect(flag.querySelector('svg[data-icon="bolt"]')).not.toBeNull();
  });

  it('renders the armed auto-resume flag as its own glyph, unhighlighted', () => {
    const { getByRole } = render(<HarnessTabMeta cwd="~/project" flags={['autoResume']} />);
    const flag = getByRole('img', { name: 'Auto-resume' });
    expect(flag).toHaveAttribute('title', 'Auto-resume');
    expect(flag).not.toHaveClass('tab-flag--active');
    expect(flag.querySelector('svg[data-icon="stopwatch"]')).not.toBeNull();
  });

  it('renders the waiting auto-resume flag as that same glyph, marked active for its green highlight', () => {
    const { getByRole } = render(<HarnessTabMeta cwd="~/project" flags={['autoResuming']} />);
    const flag = getByRole('img', { name: 'Auto-resuming' });
    expect(flag).toHaveClass('tab-flag', 'tab-flag--active');
    expect(flag.querySelector('svg[data-icon="stopwatch"]')).not.toBeNull();
  });

  it('renders the waiting keep-alive flag as a heart-pulse glyph, unhighlighted, with its composed label', () => {
    const { getByRole } = render(
      <HarnessTabMeta
        cwd="~/project"
        flags={['keepAlive']}
        keepAlive={{ setting: { minutes: 50, limitMinutes: 240 }, state: 'waiting' }}
      />,
    );
    const label = 'Keep-alive (waiting for first turn): every 50 min, limit 240 min';
    const flag = getByRole('img', { name: label });
    expect(flag).toHaveAttribute('title', label);
    expect(flag).toHaveAttribute('aria-label', label);
    expect(flag.querySelector('svg[data-icon="heart-pulse"]')).not.toBeNull();
    expect(flag).not.toHaveClass('tab-flag--active');
  });

  it('renders the active keep-alive flag as that same glyph, marked active for its green highlight', () => {
    const { getByRole } = render(
      <HarnessTabMeta
        cwd="~/project"
        flags={['keepAliveActive']}
        keepAlive={{ setting: { minutes: 50, limitMinutes: 240 }, state: 'active' }}
      />,
    );
    const label = 'Keep-alive: every 50 min, limit 240 min';
    const flag = getByRole('img', { name: label });
    expect(flag).toHaveAttribute('title', label);
    expect(flag).toHaveAttribute('aria-label', label);
    expect(flag.querySelector('svg[data-icon="heart-pulse"]')).not.toBeNull();
    expect(flag).toHaveClass('tab-flag', 'tab-flag--active');
  });

  it('renders a keep-alive flag handed no keep-alive field with the fallback label', () => {
    const { getByRole } = render(<HarnessTabMeta cwd="~/project" flags={['keepAlive']} />);
    const flag = getByRole('img', { name: 'Keep-alive' });
    expect(flag).toHaveAttribute('title', 'Keep-alive');
    expect(flag).toHaveAttribute('aria-label', 'Keep-alive');
    expect(flag.querySelector('svg[data-icon="heart-pulse"]')).not.toBeNull();
    expect(flag).not.toHaveClass('tab-flag--active');
  });

  it('never draws the auto-approve bolt for an auto-resume flag, since both can show at once', () => {
    const { getAllByRole } = render(<HarnessTabMeta cwd="~/project" flags={['autoApprove', 'autoResume']} />);
    const resume = getAllByRole('img', { name: 'Auto-resume' })[0];
    expect(resume.querySelector('svg[data-icon="bolt"]')).toBeNull();
  });

  it('renders the browser flag as a globe icon with its accessible label', () => {
    const { getByRole } = render(<HarnessTabMeta cwd="~/project" flags={['browser']} />);
    const flag = getByRole('img', { name: 'E2E browser' });
    expect(flag).toHaveAttribute('title', 'E2E browser');
    expect(flag.querySelector('svg[data-icon="globe"]')).not.toBeNull();
    expect(flag).toHaveClass('tab-flag');
    expect(flag).not.toHaveClass('tab-flag--active');
  });

  it('renders the browser-in-use flag as the same globe, marked active for its green highlight', () => {
    const { getByRole } = render(<HarnessTabMeta cwd="~/project" flags={['browserInUse']} />);
    const flag = getByRole('img', { name: 'E2E browser in use' });
    expect(flag).toHaveAttribute('title', 'E2E browser in use');
    expect(flag).toHaveClass('tab-flag', 'tab-flag--active');
    expect(flag.querySelector('svg[data-icon="globe"]')).not.toBeNull();
  });

  it('renders the MCP flag as a server glyph with its accessible label', () => {
    const { getByRole } = render(<HarnessTabMeta cwd="~/project" flags={['mcp']} />);
    const flag = getByRole('img', { name: 'MCP server' });
    expect(flag).toHaveAttribute('title', 'MCP server');
    expect(flag.querySelector('svg[data-icon="server"]')).not.toBeNull();
    expect(flag).toHaveClass('tab-flag');
    expect(flag).not.toHaveClass('tab-flag--active');
  });

  it('renders the MCP-in-use flag as the same server, marked active for its green highlight', () => {
    const { getByRole } = render(<HarnessTabMeta cwd="~/project" flags={['mcpInUse']} />);
    const flag = getByRole('img', { name: 'MCP server in use' });
    expect(flag).toHaveAttribute('title', 'MCP server in use');
    expect(flag).toHaveClass('tab-flag', 'tab-flag--active');
    expect(flag.querySelector('svg[data-icon="server"]')).not.toBeNull();
  });

  it('renders all three flag icons together in the order the server sent them', () => {
    const { container } = render(
      <HarnessTabMeta cwd="~/project" flags={['workspaced', 'autoApprove', 'browser']} />,
    );
    const icons = [...container.querySelectorAll<SVGElement>(':scope .tab-flag svg')].map((svg) => svg.dataset.icon);
    expect(icons).toEqual(['box', 'bolt', 'globe']);
  });

  it('renders the provisioning flag as a spinning arrows icon with its accessible label', () => {
    const { getByRole } = render(<HarnessTabMeta cwd="~/project" flags={['provisioning']} />);
    const flag = getByRole('img', { name: 'Provisioning workspace' });
    expect(flag).toHaveAttribute('title', 'Provisioning workspace');
    expect(flag).toHaveClass('tab-flag', 'tab-flag--provisioning');
    expect(flag.querySelector('svg[data-icon="arrows-rotate"]')).not.toBeNull();
  });

  it('swaps the provisioning flag for the workspaced flag once the server sends it', () => {
    const { rerender, queryByRole } = render(<HarnessTabMeta cwd="~/project" flags={['provisioning']} />);
    expect(queryByRole('img', { name: 'Workspaced' })).toBeNull();
    rerender(<HarnessTabMeta cwd="~/project" flags={['workspaced']} />);
    expect(queryByRole('img', { name: 'Provisioning workspace' })).toBeNull();
    expect(queryByRole('img', { name: 'Workspaced' })).not.toBeNull();
  });

  it('renders an active connections button with hover and click handlers wired', () => {
    const onEnter = vi.fn();
    const onLeave = vi.fn();
    const onClick = vi.fn();
    const { getByTitle } = render(
      <HarnessTabMeta cwd="~/project" connectionsButton={{ hasContent: true, onEnter, onLeave, onClick }} />,
    );
    const button = getByTitle('connections');
    expect(button).not.toBeDisabled();
    fireEvent.mouseEnter(button);
    expect(onEnter).toHaveBeenCalledTimes(1);
    fireEvent.mouseLeave(button);
    expect(onLeave).toHaveBeenCalledTimes(1);
    button.click();
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('uses the link icon for the metadata connections button', () => {
    const { container } = render(
      <HarnessTabMeta cwd="~/project" connectionsButton={{ hasContent: true, onEnter: () => {}, onLeave: () => {}, onClick: () => {} }} />,
    );

    expect(container.querySelector(':scope .tab-connections svg')).toHaveAttribute('data-icon', 'link');
  });

  it('renders an empty connections button as dark and inert with its tooltip', () => {
    const onEnter = vi.fn();
    const onClick = vi.fn();
    const { getByTitle } = render(
      <HarnessTabMeta cwd="~/project" connectionsButton={{ hasContent: false, onEnter, onLeave: () => {}, onClick }} />,
    );
    const button = getByTitle('no active connections');
    expect(button).toBeDisabled();
    fireEvent.mouseEnter(button);
    expect(onEnter).not.toHaveBeenCalled();
    button.click();
    expect(onClick).not.toHaveBeenCalled();
  });

  it('does not render the connections button when its props are omitted', () => {
    const { queryByTitle } = render(<HarnessTabMeta cwd="~/project" />);
    expect(queryByTitle('connections')).not.toBeInTheDocument();
    expect(queryByTitle('no active connections')).not.toBeInTheDocument();
  });

  it('renders an active schedule button with its tooltip', () => {
    const { getByTitle } = render(
      <HarnessTabMeta cwd="~/project" scheduleButton={{ hasContent: true, onEnter: () => {}, onLeave: () => {}, onClick: () => {} }} />,
    );
    expect(getByTitle('schedule')).not.toBeDisabled();
  });

  it('renders an empty schedule button as dark and inert with its tooltip', () => {
    const { getByTitle } = render(
      <HarnessTabMeta cwd="~/project" scheduleButton={{ hasContent: false, onEnter: () => {}, onLeave: () => {}, onClick: () => {} }} />,
    );
    expect(getByTitle('no active schedules')).toBeDisabled();
  });

  describe('remote host chip', () => {
    const remote = { address: 'admin@devbox:/srv/proj', host: 'devbox' };

    it('shows the bare host, with the full destination as its tooltip', () => {
      const { getByLabelText } = render(<HarnessTabMeta cwd="/srv/proj" remote={remote} />);
      const chip = getByLabelText('Remote');
      expect(chip).toHaveTextContent('devbox');
      expect(chip).toHaveAttribute('title', 'Remote: admin@devbox:/srv/proj');
    });

    it('shows the saved host name when the launch resolved from one, keeping the full destination as its tooltip', () => {
      const { getByLabelText } = render(
        <HarnessTabMeta
          cwd="/srv/proj"
          remote={{ address: 'anonymouscoward@10.27.1.94:/srv/proj', host: '10.27.1.94', hostName: 'thecandykingdom' }}
        />,
      );
      const chip = getByLabelText('Remote');
      expect(chip).toHaveTextContent('thecandykingdom');
      expect(chip).toHaveAttribute('title', 'Remote: anonymouscoward@10.27.1.94:/srv/proj');
    });

    it('reuses the metadata chip styling', () => {
      const { getByLabelText } = render(<HarnessTabMeta cwd="/srv/proj" remote={remote} />);
      expect(getByLabelText('Remote')).toHaveClass('tab-meta-chip');
    });

    // The row reads "where, then what path there".
    it('places the chip before the working directory', () => {
      const { container, getByLabelText } = render(<HarnessTabMeta cwd="/srv/proj" remote={remote} />);
      const cwd = container.querySelector('.tab-cwd')!;
      const position = getByLabelText('Remote').compareDocumentPosition(cwd);
      expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('renders the row exactly as before for a tab with no remote', () => {
      const { queryByLabelText, container } = render(<HarnessTabMeta cwd="~/project" />);
      expect(queryByLabelText('Remote')).toBeNull();
      expect(container.querySelector('.tab-cwd')).toHaveTextContent('~/project');
    });

    it('sits alongside the model and effort chips', () => {
      const { getByLabelText } = render(
        <HarnessTabMeta cwd="/srv/proj" remote={remote} model="opus" effort="high" />,
      );
      expect(getByLabelText('Remote')).toHaveTextContent('devbox');
      expect(getByLabelText('Model')).toHaveTextContent('opus');
      expect(getByLabelText('Effort')).toHaveTextContent('high');
    });
  });

  // One placement covers every remote tab, because this is the one metadata row agent, shell, and
  // harness tabs all render.
  describe('the remote session control', () => {
    const remote = { address: 'devbox:/srv/proj', host: 'devbox' };

    // The action answers whether it ran, and the control spins until it does. The default answer is
    // a promise that never settles, so every case below that does not care about the outcome sees
    // the action genuinely in flight rather than already finished.
    const pending = () => new Promise<boolean>(() => {});

    function control(
      state: 'provisioning' | 'active' | 'reconnecting' = 'active',
      answer: () => Promise<boolean> = pending,
    ) {
      const onAction = vi.fn(answer);
      const view = render(
        <HarnessTabMeta cwd="/srv/proj" remote={remote} remoteSession={{ state, onAction }} />,
      );
      return { onAction, ...view };
    }

    it('renders only for a remote tab', () => {
      const onAction = vi.fn();
      render(<HarnessTabMeta cwd="~/project" remoteSession={{ state: 'active', onAction }} />);
      expect(screen.queryByLabelText('Detach session on devbox')).toBeNull();
    });

    it('renders nothing for a remote tab that was given no control', () => {
      render(<HarnessTabMeta cwd="/srv/proj" remote={remote} />);
      expect(screen.queryByLabelText('Detach session on devbox')).toBeNull();
    });

    it('shows no detach button on a tab that has a parent, but keeps the connection plug', () => {
      const onAction = vi.fn();
      const { container } = render(
        <HarnessTabMeta cwd="/srv/proj" remote={remote} hasParent remoteSession={{ state: 'active', onAction }} />,
      );
      expect(screen.queryByLabelText('Detach session on devbox')).toBeNull();
      expect(container.querySelector('.connection-plug')).not.toBeNull();
      expect(onAction).not.toHaveBeenCalled();
    });

    it('shows no attach button on a reconnecting tab that has a parent', () => {
      render(
        <HarnessTabMeta cwd="/srv/proj" remote={remote} hasParent remoteSession={{ state: 'reconnecting', onAction: vi.fn() }} />,
      );
      expect(screen.queryByLabelText('Attach session on devbox')).toBeNull();
    });

    it('sits at the right end of the row, among the other buttons', () => {
      const { getByLabelText } = control();
      const chip = getByLabelText('Remote');
      const button = getByLabelText('Detach session on devbox');
      expect(button.closest('.tab-meta-actions')).not.toBeNull();
      expect(chip.closest('.tab-meta-actions')).toBeNull();
      expect(chip.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    // The row states the connection's status rather than leaving it to be inferred from which verb
    // the button happens to be offering.
    it('leads the row with a plug carrying the channel state', () => {
      const { container, getByLabelText } = control('reconnecting');
      const plug = container.querySelector('.connection-plug');

      expect(plug).toHaveAttribute('data-state', 'reconnecting');
      expect(plug).not.toBeNull();
      expect(plug!.compareDocumentPosition(getByLabelText('Remote')) & Node.DOCUMENT_POSITION_FOLLOWING)
        .toBeTruthy();
    });

    it('shows no plug on a tab that is not remote', () => {
      const onAction = vi.fn();
      const { container } = render(
        <HarnessTabMeta cwd="~/project" remoteSession={{ state: 'active', onAction }} />,
      );
      expect(container.querySelector('.connection-plug')).toBeNull();
    });

    it('shows no plug on a remote tab that was given no control', () => {
      const { container } = render(<HarnessTabMeta cwd="/srv/proj" remote={remote} />);
      expect(container.querySelector('.connection-plug')).toBeNull();
    });

    // One plug family for the whole vocabulary: the status glyph, and each verb as that plug with
    // the sign of what it does to the connection.
    it('draws each verb with its own plug glyph', () => {
      const { container, rerender } = control();
      expect(container.querySelector(':scope .tab-remote-session svg'))
        .toHaveAttribute('data-icon', 'plug-circle-minus');

      rerender(
        <HarnessTabMeta
          cwd="/srv/proj"
          remote={remote}
          remoteSession={{ state: 'reconnecting', onAction: vi.fn() }}
        />,
      );
      expect(container.querySelector(':scope .tab-remote-session svg'))
        .toHaveAttribute('data-icon', 'plug-circle-plus');
    });

    // There is nothing to come back to until the workspace clone has landed.
    it('is disabled while the tab is provisioning', () => {
      const { getByLabelText } = control('provisioning');
      expect(getByLabelText('Detach session on devbox')).toBeDisabled();
    });

    it('asks before detaching, naming what will go', () => {
      const { onAction, getByLabelText } = control();
      fireEvent.click(getByLabelText('Detach session on devbox'));

      expect(screen.getByRole('alertdialog')).toHaveTextContent('Detach this session on devbox?');
      expect(onAction).not.toHaveBeenCalled();

      fireEvent.click(screen.getByText('Detach', { selector: '.modal-button' }));
      expect(onAction).toHaveBeenCalledWith('detach');
    });

    it('raises nothing when the confirmation is cancelled', () => {
      const { onAction, getByLabelText } = control();
      fireEvent.click(getByLabelText('Detach session on devbox'));
      fireEvent.click(screen.getByText('Cancel', { selector: '.modal-button' }));

      expect(onAction).not.toHaveBeenCalled();
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });

    // The contract the plugin lists' shared ConfirmDialog implements: Escape cancels, y or
    // arrow-toggled Enter confirms, and the focus lands inside the dialog so a keyboard user is
    // never stranded outside the question it opened.
    it('cancels on Escape', () => {
      const { onAction, getByLabelText } = control();
      fireEvent.click(getByLabelText('Detach session on devbox'));

      fireEvent.keyDown(document, { key: 'Escape' });
      expect(onAction).not.toHaveBeenCalled();
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });

    it('confirms with y and cancels with n', () => {
      const { onAction, getByLabelText } = control();
      fireEvent.click(getByLabelText('Detach session on devbox'));

      fireEvent.keyDown(document, { key: 'y' });
      expect(onAction).toHaveBeenCalledWith('detach');

      fireEvent.click(getByLabelText('Detach session on devbox'));
      fireEvent.keyDown(document, { key: 'n' });
      expect(onAction).toHaveBeenCalledTimes(1);
    });

    it('moves the selection with the arrow keys and takes it with Enter', () => {
      const { onAction, getByLabelText } = control();
      fireEvent.click(getByLabelText('Detach session on devbox'));

      // Cancel is selected first, so a reflexive Enter does nothing.
      fireEvent.keyDown(document, { key: 'Enter' });
      expect(onAction).not.toHaveBeenCalled();
      expect(screen.queryByRole('alertdialog')).toBeNull();

      fireEvent.click(getByLabelText('Detach session on devbox'));
      fireEvent.keyDown(document, { key: 'ArrowRight' });
      expect(screen.getByText('Detach', { selector: '.modal-button' })).toHaveClass('selected');
      fireEvent.keyDown(document, { key: 'Enter' });
      expect(onAction).toHaveBeenCalledTimes(1);
    });

    it('focuses the dialog when it opens', () => {
      const { getByLabelText } = control();
      fireEvent.click(getByLabelText('Detach session on devbox'));

      expect(screen.getByRole('alertdialog')).toHaveFocus();
    });

    // A detach has to reach the far side, which is not instant.
    it('spins and refuses a second press once an action is in flight', () => {
      const { onAction, getByLabelText } = control();
      fireEvent.click(getByLabelText('Detach session on devbox'));
      fireEvent.click(screen.getByText('Detach', { selector: '.modal-button' }));

      const button = getByLabelText('Detach session on devbox');
      expect(button).toBeDisabled();
      fireEvent.click(button);
      expect(onAction).toHaveBeenCalledTimes(1);
    });

    // On a live tab whose transport is gone, attach means "try now" — it collapses the backoff
    // rather than opening a connection of its own, so it needs no confirmation.
    it('offers attach without a dialog while the transport is reconnecting', () => {
      const { onAction, getByLabelText } = control('reconnecting');
      fireEvent.click(getByLabelText('Attach session on devbox'));

      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(onAction).toHaveBeenCalledWith('attach');
    });

    // A detach the server refuses — one whose session could not be recorded, say — leaves the tab
    // open, so nothing unmounts to clear the spinner. Without an answer to settle on, the control
    // stayed disabled for the life of the tab with no message anywhere explaining it.
    it('returns to its pressable state when an action is refused', async () => {
      const { getByLabelText } = control('active', () => Promise.resolve(false));
      fireEvent.click(getByLabelText('Detach session on devbox'));
      fireEvent.click(screen.getByText('Detach', { selector: '.modal-button' }));

      await waitFor(() => { expect(getByLabelText('Detach session on devbox')).toBeEnabled(); });
    });

    // Attach never takes its tab with it, so it has to un-spin on its own answer.
    it('clears the spinner on an attach without the tab unmounting', async () => {
      const { getByLabelText } = control('reconnecting', () => Promise.resolve(true));
      fireEvent.click(getByLabelText('Attach session on devbox'));

      await waitFor(() => { expect(getByLabelText('Attach session on devbox')).toBeEnabled(); });
    });
  });

  describe('the diff button', () => {
    it('offers the workspace diff on a workspaced tab and sends it', () => {
      const onOpenDiffHere = vi.fn();
      render(<HarnessTabMeta cwd="~/project" flags={['workspaced']} onOpenDiffHere={onOpenDiffHere} />);
      const button = screen.getByRole('button', { name: 'Show diff in the workspace' });
      expect(button).toHaveAttribute('title', 'Show diff in the workspace');
      fireEvent.click(button);
      expect(onOpenDiffHere).toHaveBeenCalledTimes(1);
    });

    it('offers no diff button on a tab with no workspace', () => {
      render(<HarnessTabMeta cwd="~/project" />);
      expect(screen.queryByRole('button', { name: 'Show diff in the workspace' })).not.toBeInTheDocument();
    });

    it('offers the workspace diff on a remote workspaced tab, its host chip beside it', () => {
      const onOpenDiffHere = vi.fn();
      render(<HarnessTabMeta
        cwd="~/project"
        flags={['workspaced']}
        remote={{ address: 'ssh://devbox', host: 'devbox' }}
        onOpenDiffHere={onOpenDiffHere}
      />);
      const button = screen.getByRole('button', { name: 'Show diff in the workspace' });
      expect(button).toBeInTheDocument();
      expect(screen.getByText('devbox')).toBeInTheDocument();
      fireEvent.click(button);
      expect(onOpenDiffHere).toHaveBeenCalledTimes(1);
    });
  });
});
