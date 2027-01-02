import React, { useRef } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { PendingBatchView, PendingQuestionView, TabView } from '@shared/protocol';
import { QuestionPanel } from './shared/questions/QuestionPanel';
import type { JanusClient } from './shared/ws/ws';
import { useQuestionFocusReturn } from './useQuestionFocusReturn';

const question: PendingQuestionView = {
  id: 'question-1', tab: 'claude', kind: 'ask', question: 'What now?',
};

const batch: PendingBatchView = {
  kind: 'batch', id: 'batch-1', tab: 'claude',
  questions: [{ id: 'notes', kind: 'ask', question: 'Notes?' }],
};

function harnessTab(
  label: string,
  pendingQuestion?: PendingQuestionView | PendingBatchView,
): TabView {
  return {
    label, view: 'harness', harness: { ptyId: label },
    ...(pendingQuestion && { pendingQuestion }),
  } as unknown as TabView;
}

function tabWithPending(pending: PendingQuestionView | PendingBatchView): TabView {
  return harnessTab('claude', pending);
}

function setup(pending: PendingQuestionView | PendingBatchView = question) {
  const client = { send: vi.fn() } as unknown as JanusClient;
  const terminalRef = React.createRef<HTMLTextAreaElement>();
  const focus = vi.fn(() => terminalRef.current?.focus());
  const harnessHandles = { current: new Map([['claude', { focus }], ['other', { focus }]]) };

  function HarnessWithQuestion({ current }: { current: TabView }) {
    const currentRef = useRef<TabView | undefined>(current);
    currentRef.current = current;
    const inputReference = useRef<HTMLTextAreaElement>(null);
    const onBeforeRemove = useQuestionFocusReturn(currentRef, harnessHandles, inputReference);
    return (
      <>
        <div data-tab-label="claude">
          <textarea aria-label="Harness terminal" ref={terminalRef} />
        </div>
        <textarea aria-label="Other pane command line" ref={inputReference} />
        {current.pendingQuestion && (
          <QuestionPanel
            question={current.pendingQuestion}
            client={client}
            onBeforeRemove={onBeforeRemove}
          />
        )}
      </>
    );
  }

  const { rerender } = render(<HarnessWithQuestion current={tabWithPending(pending)} />);
  const answer = screen.getByRole('textbox', { name: 'Answer' });
  expect(answer).toHaveFocus();
  const resolve = (current = harnessTab('claude')) => {
    rerender(<HarnessWithQuestion current={current} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  };
  return { answer, focus, resolve };
}

describe('useQuestionFocusReturn', () => {
  it('focuses the same harness terminal when its focused question panel goes away', () => {
    const { focus, resolve } = setup();

    resolve();

    expect(focus).toHaveBeenCalledOnce();
    expect(screen.getByRole('textbox', { name: 'Harness terminal' })).toHaveFocus();
  });

  it('leaves focus on the body if the answer field had already blurred', () => {
    const { answer, focus, resolve } = setup();
    answer.blur();
    expect(document.body).toHaveFocus();

    resolve();

    expect(focus).not.toHaveBeenCalled();
    expect(document.body).toHaveFocus();
  });

  it('leaves focus on another control at resolution', () => {
    const { focus, resolve } = setup();
    const commandLine = screen.getByRole('textbox', { name: 'Other pane command line' });
    commandLine.focus();

    resolve();

    expect(focus).not.toHaveBeenCalled();
    expect(commandLine).toHaveFocus();
  });

  it('leaves tab switch focus to the tab switch handler', () => {
    const { focus, resolve } = setup();

    resolve(harnessTab('other'));

    expect(focus).not.toHaveBeenCalled();
  });

  it('focuses the same harness terminal when its focused collapsed bar goes away', async () => {
    const { resolve } = setup();

    await userEvent.click(screen.getByRole('button', { name: 'Roll up question' }));
    screen.getByRole('button', { name: 'Roll down question' }).focus();
    expect(screen.getByRole('button', { name: 'Roll down question' })).toHaveFocus();

    resolve();

    expect(screen.getByRole('textbox', { name: 'Harness terminal' })).toHaveFocus();
  });

  it('leaves focus in the terminal behind a collapsed panel at resolution', async () => {
    const { focus, resolve } = setup();

    await userEvent.click(screen.getByRole('button', { name: 'Roll up question' }));
    expect(screen.getByRole('textbox', { name: 'Harness terminal' })).toHaveFocus();

    resolve();

    expect(focus).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: 'Harness terminal' })).toHaveFocus();
  });

  it('focuses the same harness terminal when its focused batch panel goes away', () => {
    const { focus, resolve } = setup(batch);

    resolve();

    expect(focus).toHaveBeenCalledOnce();
    expect(screen.getByRole('textbox', { name: 'Harness terminal' })).toHaveFocus();
  });
});
