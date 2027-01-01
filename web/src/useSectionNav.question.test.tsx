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

function makeTab(): TabView {
  return {
    label: 'build', number: 1, dotColor: '#fff', group: 1, groupColor: '#fff', busy: true, hasUnread: false,
    cwd: '/repo', connections: [], schedule: [], bufferLines: [], cmdHistory: [], commandQueue: [],
    view: undefined,
  };
}

function Harness({ question, focusCenter }: { question: PendingQuestionView; focusCenter: () => void }) {
  const keyboardCapturedRef = React.useRef(false);
  useSectionNav([makeTab()], focusCenter, keyboardCapturedRef);
  return (
    <div className="app-center">
      <textarea aria-label="Command line" />
      <QuestionPanel question={question} client={{ send: vi.fn() } as unknown as JanusClient} />
    </div>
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
});
