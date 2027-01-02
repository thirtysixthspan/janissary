import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import type { PendingQuestionView, TabView } from '@shared/protocol';
import { CUSTOM_ANSWER_LABEL } from '@shared/shared/question/choice';
import { QuestionPanel } from './shared/questions/QuestionPanel';
import { useSectionNav } from './useSectionNav';
import type { JanusClient } from './shared/ws/ws';

// The section-nav chord is registered app-wide in the capture phase, so a question panel rendered on
// its own never meets it. These cases mount both, the way App does, to pin who gets Shift+Tab.

function makeTab(overrides: Partial<TabView> = {}): TabView {
  return {
    label: 'build', number: 1, dotColor: '#fff', group: 1, groupColor: '#fff', busy: true, hasUnread: false,
    cwd: '/repo', connections: [], schedule: [], bufferLines: [], cmdHistory: [], commandQueue: [],
    view: undefined,
    ...overrides,
  } as TabView;
}

function Harness({ question, focusCenter, tabs, sidebar = false, panelInSidebar = false, otherPane = false, nonClaimingTerminal = false }: {
  question: PendingQuestionView;
  focusCenter: () => void;
  tabs?: TabView[];
  sidebar?: boolean;
  panelInSidebar?: boolean;
  otherPane?: boolean;
  nonClaimingTerminal?: boolean;
}) {
  const keyboardCapturedRef = React.useRef(false);
  useSectionNav(tabs ?? [makeTab()], focusCenter, keyboardCapturedRef);
  const panel = <QuestionPanel question={question} client={{ send: vi.fn() } as unknown as JanusClient} />;
  return (
    <>
      {sidebar && (
        <div className="sidebar-left">
          <div tabIndex={0}>Sidebar stop</div>
          {panelInSidebar && panel}
        </div>
      )}
      <div className="app-center">
        <textarea aria-label="Command line" />
        {nonClaimingTerminal && (
          <div data-tab-label="build">
            <textarea aria-label="Harness terminal" className="xterm-helper-textarea" />
          </div>
        )}
        {!panelInSidebar && panel}
      </div>
      {otherPane && (
        <div data-tab-label="other" data-claims-shift-tab="">
          <div data-command-bar>
            <textarea aria-label="Other command line" />
          </div>
        </div>
      )}
    </>
  );
}

const approve: PendingQuestionView = {
  id: 'question-1', tab: 'build', kind: 'approve', question: 'Ship it?', options: ['yes', 'no'],
};

const ask: PendingQuestionView = { id: 'question-2', tab: 'build', kind: 'ask', question: 'Your name?' };

const choose: PendingQuestionView = {
  id: 'question-3', tab: 'build', kind: 'choose', question: 'Pick one',
  choices: [{ label: 'First' }, { label: 'Second' }],
};

function inPanel(): boolean {
  return screen.getByRole('dialog').contains(document.activeElement);
}

async function rollUp(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: 'Roll up question' }));
  return screen.getByRole('button', { name: 'Roll down question' });
}

describe('Shift+Tab in a pending question panel', () => {
  it('moves from Cancel to the last option instead of cycling sections', async () => {
    const user = userEvent.setup();
    const focusCenter = vi.fn();
    render(<Harness question={approve} focusCenter={focusCenter} />);
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();

    await user.keyboard('{Shift>}{Tab}{/Shift}');

    expect(screen.getByRole('button', { name: 'no' })).toHaveFocus();
    expect(inPanel()).toBe(true);
    expect(focusCenter).not.toHaveBeenCalled();
  });

  it('wraps from the first option through the collapse button back to Cancel', async () => {
    const user = userEvent.setup();
    const focusCenter = vi.fn();
    render(<Harness question={approve} focusCenter={focusCenter} />);

    await user.keyboard('{Tab}');
    expect(screen.getByRole('button', { name: 'Roll up question' })).toHaveFocus();
    await user.keyboard('{Tab}');
    expect(screen.getByRole('button', { name: 'yes' })).toHaveFocus();
    await user.keyboard('{Shift>}{Tab}{/Shift}');

    expect(screen.getByRole('button', { name: 'Roll up question' })).toHaveFocus();
    expect(focusCenter).not.toHaveBeenCalled();
    await user.keyboard('{Shift>}{Tab}{/Shift}');

    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    expect(focusCenter).not.toHaveBeenCalled();
  });

  it('moves from Cancel to Submit in a free-text panel', async () => {
    const user = userEvent.setup();
    const focusCenter = vi.fn();
    render(<Harness question={ask} focusCenter={focusCenter} />);
    screen.getByRole('button', { name: 'Cancel' }).focus();

    await user.keyboard('{Shift>}{Tab}{/Shift}');

    expect(screen.getByRole('button', { name: 'Submit' })).toHaveFocus();
    expect(focusCenter).not.toHaveBeenCalled();
  });

  it('moves from the Answer field through the collapse button to Cancel, staying inside the panel', async () => {
    const user = userEvent.setup();
    const focusCenter = vi.fn();
    render(<Harness question={ask} focusCenter={focusCenter} />);
    expect(screen.getByRole('textbox', { name: 'Answer' })).toHaveFocus();

    await user.keyboard('{Shift>}{Tab}{/Shift}');

    expect(screen.getByRole('button', { name: 'Roll up question' })).toHaveFocus();
    expect(inPanel()).toBe(true);
    expect(focusCenter).not.toHaveBeenCalled();
    await user.keyboard('{Shift>}{Tab}{/Shift}');

    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    expect(inPanel()).toBe(true);
    expect(focusCenter).not.toHaveBeenCalled();
  });

  it('keeps Shift+Tab on a choice radio inside the panel instead of cycling sections', async () => {
    const user = userEvent.setup();
    const focusCenter = vi.fn();
    render(<Harness question={choose} focusCenter={focusCenter} />);
    screen.getByRole('radio', { name: CUSTOM_ANSWER_LABEL }).focus();

    await user.keyboard('{Shift>}{Tab}{/Shift}');

    expect(screen.getByRole('button', { name: 'Roll up question' })).toHaveFocus();
    expect(inPanel()).toBe(true);
    expect(focusCenter).not.toHaveBeenCalled();
    await user.keyboard('{Shift>}{Tab}{/Shift}');

    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    expect(inPanel()).toBe(true);
    expect(focusCenter).not.toHaveBeenCalled();
  });

  it('cycles sections on Shift+Tab from the collapsed bar button instead of staying in the panel', async () => {
    const user = userEvent.setup();
    const focusCenter = vi.fn();
    render(<Harness question={approve} focusCenter={focusCenter} />);
    const yes = screen.getByRole('button', { name: 'yes' });

    await user.click(screen.getByRole('button', { name: 'Roll up question' }));
    const rollDown = screen.getByRole('button', { name: 'Roll down question' });
    rollDown.focus();
    expect(rollDown).toHaveFocus();

    await user.keyboard('{Shift>}{Tab}{/Shift}');

    expect(focusCenter).toHaveBeenCalledTimes(1);
    expect(yes).not.toHaveFocus();
    expect(rollDown).toHaveAttribute('aria-expanded', 'false');
  });

  it('does not intercept Tab on the collapsed bar button', async () => {
    const user = userEvent.setup();
    const focusCenter = vi.fn();
    render(<Harness question={ask} focusCenter={focusCenter} />);
    const field = screen.getByRole('textbox', { name: 'Answer' });

    await user.click(screen.getByRole('button', { name: 'Roll up question' }));
    const rollDown = screen.getByRole('button', { name: 'Roll down question' });
    rollDown.focus();
    expect(rollDown).toHaveFocus();

    await user.keyboard('{Tab}');

    expect(field).not.toHaveFocus();
    expect(rollDown).not.toHaveFocus();
    expect(rollDown).toHaveAttribute('aria-expanded', 'false');
    expect(focusCenter).not.toHaveBeenCalled();
  });

  it('still cycles sections from the command line while a panel is pending', async () => {
    const user = userEvent.setup();
    const focusCenter = vi.fn();
    render(<Harness question={approve} focusCenter={focusCenter} />);
    screen.getByRole('textbox', { name: 'Command line' }).focus();

    await user.keyboard('{Shift>}{Tab}{/Shift}');

    expect(focusCenter).toHaveBeenCalledTimes(1);
  });

  it('stops on the collapsed bar right after the centre stop, then wraps to the sidebar', async () => {
    const user = userEvent.setup();
    const focusCenter = vi.fn();
    const tabs = [makeTab(), makeTab({ label: 'files', dock: 'left' })];
    render(<Harness question={approve} focusCenter={focusCenter} tabs={tabs} sidebar />);
    const sidebarStop = screen.getByText('Sidebar stop');
    const commandLine = screen.getByRole('textbox', { name: 'Command line' });
    const rollDown = await rollUp(user);

    sidebarStop.focus();
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(focusCenter).toHaveBeenCalledTimes(1);

    // The harness focusCenter mock records the centre move without moving focus, so refocus the
    // command line by hand to make the next press start from centre.
    commandLine.focus();
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(rollDown).toHaveFocus();
    expect(focusCenter).toHaveBeenCalledTimes(1);

    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(sidebarStop).toHaveFocus();
    expect(focusCenter).toHaveBeenCalledTimes(1);
  });

  it('passes over a non-claiming terminal in the labelled body from the collapsed bar to the sidebar stop', async () => {
    const user = userEvent.setup();
    const focusCenter = vi.fn();
    const tabs = [makeTab(), makeTab({ label: 'files', dock: 'left' })];
    render(<Harness question={approve} focusCenter={focusCenter} tabs={tabs} sidebar nonClaimingTerminal />);
    const sidebarStop = screen.getByText('Sidebar stop');
    const terminal = screen.getByRole('textbox', { name: 'Harness terminal' });
    const rollDown = await rollUp(user);
    rollDown.focus();
    expect(rollDown).toHaveFocus();

    await user.keyboard('{Shift>}{Tab}{/Shift}');

    expect(sidebarStop).toHaveFocus();
    expect(terminal).not.toHaveFocus();
    expect(focusCenter).not.toHaveBeenCalled();
  });

  it('stops on the collapsed bar right after the sidebar stop when the panel is in the sidebar', async () => {
    const user = userEvent.setup();
    const focusCenter = vi.fn();
    const tabs = [makeTab(), makeTab({ label: 'files', dock: 'left' })];
    render(<Harness question={approve} focusCenter={focusCenter} tabs={tabs} sidebar panelInSidebar />);
    const sidebarStop = screen.getByText('Sidebar stop');
    const rollDown = await rollUp(user);

    screen.getByRole('textbox', { name: 'Command line' }).focus();
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(sidebarStop).toHaveFocus();
    expect(rollDown).not.toHaveFocus();
    expect(focusCenter).not.toHaveBeenCalled();

    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(rollDown).toHaveFocus();
    expect(focusCenter).not.toHaveBeenCalled();

    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(focusCenter).toHaveBeenCalledTimes(1);
  });

  it('adds no bar stop while expanded and wraps from the command line to the sole centre bar and back', async () => {
    const user = userEvent.setup();
    const focusCenter = vi.fn();
    render(<Harness question={approve} focusCenter={focusCenter} />);
    const header = document.querySelector('.question-panel-header');
    const commandLine = screen.getByRole('textbox', { name: 'Command line' });

    expect(header).not.toHaveAttribute('data-collapsed-question');
    commandLine.focus();
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(focusCenter).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Roll up question' })).not.toHaveFocus();

    const rollDown = await rollUp(user);
    expect(header).toHaveAttribute('data-collapsed-question', 'build');
    focusCenter.mockClear();

    commandLine.focus();
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(rollDown).toHaveFocus();
    expect(focusCenter).not.toHaveBeenCalled();

    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(focusCenter).toHaveBeenCalledTimes(1);
  });

  it('does not route Shift+Tab from the other split pane to this tab collapsed bar', async () => {
    const user = userEvent.setup();
    const focusCenter = vi.fn();
    render(<Harness question={approve} focusCenter={focusCenter} otherPane />);
    const rollDown = await rollUp(user);
    const otherCommand = screen.getByRole('textbox', { name: 'Other command line' });
    otherCommand.focus();

    const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
    otherCommand.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(focusCenter).not.toHaveBeenCalled();
    expect(rollDown).not.toHaveFocus();
    expect(otherCommand).toHaveFocus();
  });
});
