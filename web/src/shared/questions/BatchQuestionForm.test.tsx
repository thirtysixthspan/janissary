import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { PendingBatchDraft, PendingBatchQuestionView, PendingBatchView } from '@shared/protocol';
import { CUSTOM_ANSWER_LABEL } from '@shared/shared/question/choice';
import { BatchQuestionForm } from './BatchQuestionForm';

function makeStep(
  id: string,
  kind: PendingBatchQuestionView['kind'],
  overrides: Partial<PendingBatchQuestionView> = {},
): PendingBatchQuestionView {
  return { id, kind, question: `Question ${id}?`, ...overrides };
}

function makeBatch(questions: PendingBatchQuestionView[], draft?: PendingBatchDraft): PendingBatchView {
  const view: PendingBatchView = { kind: 'batch', id: 'batch-1', tab: 'build', questions };
  if (draft !== undefined) view.draft = draft;
  return view;
}

function renderForm(view: PendingBatchView, onCancel = vi.fn()) {
  const onDraft = vi.fn();
  const onAnswer = vi.fn();
  const rendered = render(<BatchQuestionForm batch={view} onDraft={onDraft} onAnswer={onAnswer} onCancel={onCancel} />);
  return { ...rendered, onDraft, onAnswer, onCancel };
}

describe('BatchQuestionForm rendering', () => {
  it('presents one step at a time with its question', async () => {
    const user = userEvent.setup();
    renderForm(makeBatch([
      makeStep('a', 'approve', { options: ['Yes', 'No'] }),
      makeStep('b', 'ask'),
    ]));

    expect(screen.queryByText('Header a')).toBeNull();
    expect(screen.getByText('Question a?', { selector: '.question-panel-text' })).toBeInTheDocument();
    expect(screen.queryByText('Question b?', { selector: '.question-panel-text' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Yes' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));

    expect(screen.getByText('Question b?', { selector: '.question-panel-text' })).toBeInTheDocument();
    expect(screen.queryByText('Question a?', { selector: '.question-panel-text' })).not.toBeInTheDocument();
  });

  it('disables Back on the first step and Next until the step is valid', async () => {
    const user = userEvent.setup();
    renderForm(makeBatch([
      makeStep('a', 'approve', { options: ['Yes', 'No'] }),
      makeStep('b', 'ask'),
    ]));

    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();

    await user.click(screen.getByRole('radio', { name: 'Yes' }));
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
  });

  it('keeps earlier answers when going Back', async () => {
    const user = userEvent.setup();
    renderForm(makeBatch([
      makeStep('a', 'approve', { options: ['Yes', 'No'] }),
      makeStep('b', 'approve', { options: ['Redo', 'Undo'] }),
    ]));

    await user.click(screen.getByRole('radio', { name: 'Yes' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('radio', { name: 'Redo' }));
    await user.click(screen.getByRole('button', { name: 'Back' }));

    expect(screen.getByRole('radio', { name: 'Yes' })).toBeChecked();
    expect(screen.getByText('Question a?', { selector: '.question-panel-text' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('radio', { name: 'Redo' })).toBeChecked();
  });

  it('seeds the step and answers from the draft on mount and ignores later snapshots', async () => {
    const view = makeBatch(
      [makeStep('a', 'approve', { options: ['Yes', 'No'] }), makeStep('b', 'ask')],
      { step: 1, answers: { a: 'Yes' } },
    );
    const { onDraft, onAnswer, onCancel, rerender } = renderForm(view);

    expect(screen.getByText('Question b?', { selector: '.question-panel-text' })).toBeInTheDocument();

    rerender(<BatchQuestionForm batch={makeBatch(view.questions, { step: 0, answers: {} })} onDraft={onDraft} onAnswer={onAnswer} onCancel={onCancel} />);
    expect(screen.getByText('Question b?', { selector: '.question-panel-text' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Answer' })).toBeInTheDocument();
  });

  it('calls Cancel without sending an answer or a draft', async () => {
    const user = userEvent.setup();
    const { onDraft, onAnswer, onCancel } = renderForm(makeBatch([makeStep('a', 'ask')]));

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onDraft).not.toHaveBeenCalled();
    expect(onAnswer).not.toHaveBeenCalled();
  });
});

describe('BatchQuestionForm drafts', () => {
  it('sends one draft on Next and one on Back, none while typing', async () => {
    const user = userEvent.setup();
    const { onDraft, onAnswer } = renderForm(makeBatch([makeStep('a', 'ask'), makeStep('b', 'ask')]));

    await user.type(screen.getByRole('textbox', { name: 'Answer' }), 'hello');
    expect(onDraft).not.toHaveBeenCalled();
    expect(onAnswer).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(onDraft).toHaveBeenCalledExactlyOnceWith(1, { a: 'hello' });

    await user.type(screen.getByRole('textbox', { name: 'Answer' }), 'world');
    expect(onDraft).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(onDraft).toHaveBeenCalledTimes(2);
    expect(onDraft).toHaveBeenLastCalledWith(0, { a: 'hello', b: 'world' });
  });

  it('reports each step it moves to through onStepChange on Next and Back, not while typing', async () => {
    const user = userEvent.setup();
    const onStepChange = vi.fn();
    render(
      <BatchQuestionForm
        batch={makeBatch([makeStep('a', 'ask'), makeStep('b', 'ask')])}
        onDraft={vi.fn()}
        onAnswer={vi.fn()}
        onCancel={vi.fn()}
        onStepChange={onStepChange}
      />,
    );

    await user.type(screen.getByRole('textbox', { name: 'Answer' }), 'hello');
    expect(onStepChange).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(onStepChange).toHaveBeenCalledExactlyOnceWith(1);

    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(onStepChange).toHaveBeenCalledTimes(2);
    expect(onStepChange).toHaveBeenLastCalledWith(0);
  });

  it('saves a blank ask as an empty string in the draft', async () => {
    const user = userEvent.setup();
    const { onDraft } = renderForm(makeBatch([
      makeStep('a', 'ask'),
      makeStep('b', 'choose', { choices: [{ label: 'One' }, { label: 'Two' }] }),
    ]));

    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(onDraft).toHaveBeenLastCalledWith(0, { a: '' });
  });

  it('omits a choose step whose custom answer was cleared from the draft', async () => {
    const user = userEvent.setup();
    const { onDraft } = renderForm(makeBatch(
      [
        makeStep('x', 'ask'),
        makeStep('c', 'choose', { choices: [{ label: 'One' }, { label: 'Two' }] }),
        makeStep('d', 'ask'),
      ],
      { step: 1, answers: { x: 'hi', c: 'custom text' } },
    ));

    await user.clear(screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL }));
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(onDraft).toHaveBeenLastCalledWith(0, { x: 'hi' });
  });

  it('omits an approve step with no label from the draft', async () => {
    const user = userEvent.setup();
    const { onDraft } = renderForm(makeBatch(
      [
        makeStep('x', 'ask'),
        makeStep('a', 'approve', { options: ['Yes', 'No'] }),
        makeStep('d', 'ask'),
      ],
      { step: 1, answers: { x: 'hi', a: '' } },
    ));

    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(onDraft).toHaveBeenLastCalledWith(0, { x: 'hi' });
  });

  it('omits a pick step over its cap from the draft on Back', async () => {
    const user = userEvent.setup();
    const { onDraft } = renderForm(makeBatch(
      [
        makeStep('x', 'ask'),
        makeStep('p', 'pick', { choices: [{ label: 'One' }, { label: 'Two' }], max: 1 }),
        makeStep('d', 'ask'),
      ],
      { step: 1, answers: { x: 'hi' } },
    ));

    await user.click(screen.getByRole('checkbox', { name: 'One' }));
    await user.click(screen.getByRole('checkbox', { name: 'Two' }));
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(onDraft).toHaveBeenLastCalledWith(0, { x: 'hi' });
  });

  it('sends a pick step at its cap in the draft on Back', async () => {
    const user = userEvent.setup();
    const { onDraft } = renderForm(makeBatch(
      [
        makeStep('x', 'ask'),
        makeStep('p', 'pick', { choices: [{ label: 'One' }, { label: 'Two' }], max: 1 }),
        makeStep('d', 'ask'),
      ],
      { step: 1, answers: { x: 'hi' } },
    ));

    await user.click(screen.getByRole('checkbox', { name: 'One' }));
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(onDraft).toHaveBeenLastCalledWith(0, { x: 'hi', p: ['One'] });
  });

  it('sends an unchecked pick step as an empty list in the draft', async () => {
    const user = userEvent.setup();
    const { onDraft } = renderForm(makeBatch([
      makeStep('x', 'ask'),
      makeStep('p', 'pick', { choices: [{ label: 'One' }, { label: 'Two' }], max: 1 }),
      makeStep('d', 'ask'),
    ]));

    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(onDraft).toHaveBeenLastCalledWith(2, { x: '', p: [] });
  });
});

describe('BatchQuestionForm submit', () => {
  it('sends one answerQuestion with the full id-keyed record', async () => {
    const user = userEvent.setup();
    const { onAnswer } = renderForm(makeBatch([
      makeStep('release', 'approve', { options: ['Stable', 'Beta'] }),
      makeStep('sections', 'pick', { choices: [{ label: 'Intro' }, { label: 'Body' }] }),
      makeStep('notes', 'ask'),
    ]));

    await user.click(screen.getByRole('radio', { name: 'Stable' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('checkbox', { name: 'Intro' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.type(screen.getByRole('textbox', { name: 'Answer' }), 'ship it');
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(onAnswer).toHaveBeenCalledExactlyOnceWith({ release: 'Stable', sections: ['Intro'], notes: 'ship it' });
  });

  it('keeps a blank ask and an empty pick list in the record', async () => {
    const user = userEvent.setup();
    const { onAnswer } = renderForm(makeBatch([
      makeStep('notes', 'ask'),
      makeStep('sections', 'pick', { choices: [{ label: 'Intro' }] }),
    ]));

    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onAnswer).toHaveBeenCalledExactlyOnceWith({ notes: '', sections: [] });
  });
});

describe('BatchQuestionForm keyboard and focus', () => {
  it('advances on Enter only while Next is enabled', async () => {
    const user = userEvent.setup();
    const { onDraft, onAnswer } = renderForm(makeBatch([
      makeStep('a', 'choose', { choices: [{ label: 'One' }, { label: 'Two' }] }),
      makeStep('b', 'ask'),
    ]));
    const first = screen.getByRole('radio', { name: 'One' });

    fireEvent.keyDown(first, { key: 'Enter' });
    expect(onDraft).not.toHaveBeenCalled();
    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.getByText('Question a?', { selector: '.question-panel-text' })).toBeInTheDocument();

    await user.click(first);
    fireEvent.keyDown(first, { key: 'Enter' });
    expect(onDraft).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Question b?', { selector: '.question-panel-text' })).toBeInTheDocument();
  });

  it('submits on Enter on the last step only while Submit is enabled', async () => {
    const user = userEvent.setup();
    const { onAnswer } = renderForm(makeBatch([
      makeStep('a', 'approve', { options: ['Yes'] }),
      makeStep('b', 'choose', { choices: [{ label: 'One' }] }),
    ]));

    await user.click(screen.getByRole('radio', { name: 'Yes' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    const choice = screen.getByRole('radio', { name: 'One' });
    fireEvent.keyDown(choice, { key: 'Enter' });
    expect(onAnswer).not.toHaveBeenCalled();

    await user.click(choice);
    fireEvent.keyDown(choice, { key: 'Enter' });
    expect(onAnswer).toHaveBeenCalledExactlyOnceWith({ a: 'Yes', b: 'One' });
  });

  it.each([
    { composition: 'isComposing', init: { isComposing: true } },
    { composition: 'keyCode 229', init: { keyCode: 229 } },
  ])('does not advance on a composing Enter in the ask field ($composition)', async ({ init }) => {
    const user = userEvent.setup();
    const { onDraft, onAnswer } = renderForm(makeBatch([makeStep('a', 'ask'), makeStep('b', 'ask')]));
    const answer = screen.getByRole('textbox', { name: 'Answer' });

    await user.type(answer, 'Mauve');
    fireEvent.keyDown(answer, { key: 'Enter', ...init });
    expect(onDraft).not.toHaveBeenCalled();
    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.getByText('Question a?', { selector: '.question-panel-text' })).toBeInTheDocument();
  });

  it.each([
    { composition: 'isComposing', init: { isComposing: true } },
    { composition: 'keyCode 229', init: { keyCode: 229 } },
  ])('does not advance on a composing Enter in the typed-answer field ($composition)', async ({ init }) => {
    const user = userEvent.setup();
    const { onDraft, onAnswer } = renderForm(makeBatch([
      makeStep('a', 'choose', { choices: [{ label: 'One' }] }),
      makeStep('b', 'ask'),
    ]));

    await user.click(screen.getByRole('radio', { name: CUSTOM_ANSWER_LABEL }));
    const field = screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL });
    await user.type(field, 'Mauve');
    fireEvent.keyDown(field, { key: 'Enter', ...init });
    expect(onDraft).not.toHaveBeenCalled();
    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.getByText('Question a?', { selector: '.question-panel-text' })).toBeInTheDocument();
  });

  it.each([
    { composition: 'isComposing', init: { isComposing: true } },
    { composition: 'keyCode 229', init: { keyCode: 229 } },
  ])('does not submit on a composing Enter on the last step ($composition)', async ({ init }) => {
    const user = userEvent.setup();
    const { onAnswer } = renderForm(makeBatch([makeStep('a', 'ask')]));
    const answer = screen.getByRole('textbox', { name: 'Answer' });

    await user.type(answer, 'Mauve');
    fireEvent.keyDown(answer, { key: 'Enter', ...init });
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it('does not advance on a repeated Enter in the ask field', () => {
    const { onDraft, onAnswer } = renderForm(makeBatch([makeStep('a', 'ask'), makeStep('b', 'ask'), makeStep('c', 'ask')]));

    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Answer' }), { key: 'Enter', repeat: true });
    expect(onDraft).not.toHaveBeenCalled();
    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.getByText('Question a?', { selector: '.question-panel-text' })).toBeInTheDocument();
  });

  it('advances once on a held Enter and not again on its repeats', () => {
    const { onDraft } = renderForm(makeBatch([makeStep('a', 'ask'), makeStep('b', 'ask'), makeStep('c', 'ask')]));

    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Answer' }), { key: 'Enter' });
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Answer' }), { key: 'Enter', repeat: true });
    expect(onDraft).toHaveBeenCalledExactlyOnceWith(1, { a: '' });
    expect(screen.getByText('Question b?', { selector: '.question-panel-text' })).toBeInTheDocument();
  });

  it('does not submit on a repeated Enter on the last step', () => {
    const { onAnswer } = renderForm(makeBatch([makeStep('a', 'ask')]));

    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Answer' }), { key: 'Enter', repeat: true });
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it.each([
    { button: 'Next', questions: [makeStep('a', 'ask'), makeStep('b', 'ask')] },
    { button: 'Submit', questions: [makeStep('a', 'ask')] },
  ])('prevents the default of a repeated Enter on $button and sends nothing', ({ button, questions }) => {
    const { onDraft, onAnswer } = renderForm(makeBatch(questions));

    expect(fireEvent.keyDown(screen.getByRole('button', { name: button }), { key: 'Enter', repeat: true })).toBe(false);
    expect(onDraft).not.toHaveBeenCalled();
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it('leaves the default of a first-press Enter on Next alone', () => {
    renderForm(makeBatch([makeStep('a', 'ask'), makeStep('b', 'ask')]));

    expect(fireEvent.keyDown(screen.getByRole('button', { name: 'Next' }), { key: 'Enter' })).toBe(true);
  });

  it('passes each keydown inside the form to onKeyDown, Escape included', () => {
    const onKeyDown = vi.fn();
    render(
      <BatchQuestionForm
        batch={makeBatch([makeStep('a', 'approve', { options: ['Yes', 'No'] })])}
        onDraft={vi.fn()}
        onAnswer={vi.fn()}
        onCancel={vi.fn()}
        onKeyDown={onKeyDown}
      />,
    );

    fireEvent.keyDown(screen.getByRole('radio', { name: 'Yes' }), { key: 'Escape' });

    expect(onKeyDown).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ key: 'Escape' }));
  });

  it('wraps Tab and Shift+Tab through the step and the enabled footer controls', async () => {
    const user = userEvent.setup();
    renderForm(makeBatch([makeStep('a', 'ask'), makeStep('b', 'ask')]));
    const field = screen.getByRole('textbox', { name: 'Answer' });
    const next = screen.getByRole('button', { name: 'Next' });
    const cancel = screen.getByRole('button', { name: 'Cancel' });

    expect(field).toHaveFocus();
    await user.tab();
    expect(next).toHaveFocus();
    await user.tab();
    expect(cancel).toHaveFocus();
    await user.tab();
    expect(field).toHaveFocus();
    await user.tab({ shift: true });
    expect(cancel).toHaveFocus();
  });

  it('sends Tab from Cancel and Shift+Tab from the first stop to an external collapse button outside the form when collapseRef is given', async () => {
    const user = userEvent.setup();
    const collapseRef = { current: null as HTMLButtonElement | null };
    const { container } = render(
      <>
        <button type="button" ref={(el) => { collapseRef.current = el; }}>Collapse</button>
        <BatchQuestionForm
          batch={makeBatch([makeStep('a', 'ask'), makeStep('b', 'ask')])}
          collapseRef={collapseRef}
          onDraft={vi.fn()}
          onAnswer={vi.fn()}
          onCancel={vi.fn()}
        />
      </>,
    );
    const collapse = screen.getByRole('button', { name: 'Collapse' });
    const field = screen.getByRole('textbox', { name: 'Answer' });
    const cancel = screen.getByRole('button', { name: 'Cancel' });

    expect(container.querySelector('form')).not.toContainElement(collapse);

    cancel.focus();
    await user.tab();
    expect(collapse).toHaveFocus();

    field.focus();
    await user.tab({ shift: true });
    expect(collapse).toHaveFocus();
  });

  it('wraps through Back once it is enabled on a later step', async () => {
    const user = userEvent.setup();
    renderForm(makeBatch([makeStep('a', 'ask'), makeStep('b', 'ask')]));

    await user.click(screen.getByRole('button', { name: 'Next' }));
    const field = screen.getByRole('textbox', { name: 'Answer' });
    const back = screen.getByRole('button', { name: 'Back' });
    const submit = screen.getByRole('button', { name: 'Submit' });
    const cancel = screen.getByRole('button', { name: 'Cancel' });

    expect(field).toHaveFocus();
    await user.tab();
    expect(back).toHaveFocus();
    await user.tab();
    expect(submit).toHaveFocus();
    await user.tab();
    expect(cancel).toHaveFocus();
    await user.tab();
    expect(field).toHaveFocus();
  });

  it.each([
    { kind: 'ask' as const, role: 'textbox', name: 'Answer', overrides: {} },
    { kind: 'approve' as const, role: 'radio', name: 'Yes', overrides: { options: ['Yes'] } },
    { kind: 'choose' as const, role: 'radio', name: 'One', overrides: { choices: [{ label: 'One' }] } },
    { kind: 'pick' as const, role: 'checkbox', name: 'Intro', overrides: { choices: [{ label: 'Intro' }] } },
  ])('focuses the first control of a $kind step on mount', ({ kind, role, name, overrides }) => {
    renderForm(makeBatch([makeStep('a', kind, overrides), makeStep('b', 'ask')]));
    expect(screen.getByRole(role, { name })).toHaveFocus();
  });

  it.each([
    { kind: 'choose' as const, overrides: { choices: [{ label: 'One' }], defaultOption: 'One' }, role: 'radio', name: 'One' },
    { kind: 'pick' as const, overrides: { choices: [{ label: 'Intro' }], defaultOptions: ['Intro'] }, role: 'checkbox', name: 'Intro' },
  ])('focuses the advance control of a $kind step with a default', ({ kind, overrides, role, name }) => {
    renderForm(makeBatch([makeStep('a', kind, overrides), makeStep('b', 'ask')]));
    expect(screen.getByRole(role, { name })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();
  });

  it('focuses the first radio when a choose step arrives with an empty custom answer', async () => {
    const user = userEvent.setup();
    renderForm(makeBatch([
      makeStep('a', 'ask'),
      makeStep('b', 'choose', { choices: [{ label: 'One' }, { label: 'Two' }] }),
    ]));

    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('radio', { name: CUSTOM_ANSWER_LABEL }));
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));

    expect(screen.getByRole('button', { name: 'Submit' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'One' })).toHaveFocus();
  });

  it('focuses the first checkbox when a pick step arrives over its cap', async () => {
    const user = userEvent.setup();
    renderForm(makeBatch([
      makeStep('a', 'ask'),
      makeStep('b', 'pick', { choices: [{ label: 'One' }, { label: 'Two' }], max: 1 }),
    ]));

    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('checkbox', { name: 'One' }));
    await user.click(screen.getByRole('checkbox', { name: 'Two' }));
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));

    expect(screen.getByRole('button', { name: 'Submit' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'One' })).toHaveFocus();
  });

  it('focuses the first radio when a choose step has no selection', () => {
    renderForm(makeBatch([
      makeStep('a', 'choose', { choices: [{ label: 'One' }, { label: 'Two' }] }),
      makeStep('b', 'ask'),
    ]));

    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'One' })).toHaveFocus();
  });

  it('focuses Submit on arrival when a pick step has a checked label', () => {
    renderForm(makeBatch([
      makeStep('a', 'pick', { choices: [{ label: 'One' }, { label: 'Two' }], defaultOptions: ['One'] }),
    ]));

    expect(screen.getByRole('button', { name: 'Submit' })).toHaveFocus();
  });

  it('follows the next step kind on Next and Back but not while typing', async () => {
    const user = userEvent.setup();
    renderForm(makeBatch([
      makeStep('a', 'approve', { options: ['Yes'] }),
      makeStep('b', 'choose', { choices: [{ label: 'One' }], defaultOption: 'One' }),
      makeStep('c', 'ask'),
    ]));

    expect(screen.getByRole('radio', { name: 'Yes' })).toHaveFocus();
    await user.click(screen.getByRole('radio', { name: 'Yes' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    const field = screen.getByRole('textbox', { name: 'Answer' });
    expect(field).toHaveFocus();
    await user.type(field, 'notes');
    expect(field).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();
  });

  it.each([
    { kind: 'choose' as const, role: 'radio', choices: [{ label: 'One' }] },
    { kind: 'pick' as const, role: 'checkbox', choices: [{ label: 'One' }] },
  ])('moves focus to the custom field on a pointer click in a $kind step', async ({ kind, role, choices }) => {
    const user = userEvent.setup();
    renderForm(makeBatch([makeStep('a', kind, { choices }), makeStep('b', 'ask')]));

    await user.click(screen.getByRole(role, { name: CUSTOM_ANSWER_LABEL }));
    expect(screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL })).toHaveFocus();
  });

  it.each([
    { kind: 'choose' as const, role: 'radio', choices: [{ label: 'One' }] },
    { kind: 'pick' as const, role: 'checkbox', choices: [{ label: 'One' }] },
  ])('moves focus to the custom field on Space in a $kind step', ({ kind, role, choices }) => {
    renderForm(makeBatch([makeStep('a', kind, { choices }), makeStep('b', 'ask')]));
    const custom = screen.getByRole(role, { name: CUSTOM_ANSWER_LABEL });

    custom.focus();
    fireEvent.keyUp(custom, { key: ' ' });
    expect(screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL })).toHaveFocus();
  });
});

describe('BatchQuestionForm pick bulk actions', () => {
  const pickChoices = [{ label: 'Intro' }, { label: 'Body' }];

  function footerOf(container: HTMLElement): HTMLElement {
    return container.querySelector<HTMLElement>('.question-panel-footer')!;
  }

  it('places Select all and Clear all in the footer, left of Back, Next, and Cancel', () => {
    const { container } = renderForm(makeBatch([
      makeStep('a', 'pick', { choices: pickChoices }),
      makeStep('b', 'ask'),
    ]));
    const footer = footerOf(container);
    const buttons = [...footer.querySelectorAll('button')].map((button) => button.textContent);

    expect(buttons).toEqual(['Select all', 'Clear all', 'Back', 'Next', 'Cancel']);
    expect(container.querySelector('.question-panel-body')!.querySelector('button')).toBeNull();
  });

  it('shows neither bulk button on ask, approve, or choose steps', () => {
    const { container, unmount } = renderForm(makeBatch([makeStep('a', 'ask'), makeStep('b', 'ask')]));
    expect(screen.queryByRole('button', { name: 'Select all' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear all' })).not.toBeInTheDocument();
    expect(footerOf(container).querySelectorAll('button')).toHaveLength(3);
    unmount();

    renderForm(makeBatch([makeStep('a', 'choose', { choices: pickChoices }), makeStep('b', 'ask')]));
    expect(screen.queryByRole('button', { name: 'Clear all' })).not.toBeInTheDocument();
  });

  it('hides Select all over a cap below the option count and keeps Clear all', () => {
    renderForm(makeBatch([
      makeStep('a', 'pick', { choices: pickChoices, max: 1 }),
      makeStep('b', 'ask'),
    ]));

    expect(screen.queryByRole('button', { name: 'Select all' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeInTheDocument();
  });

  it('checks every label on Select all and unchecks every label on Clear all', async () => {
    const user = userEvent.setup();
    renderForm(makeBatch([
      makeStep('a', 'pick', { choices: pickChoices, defaultOptions: ['Intro'] }),
      makeStep('b', 'ask'),
    ]));
    const intro = screen.getByRole('checkbox', { name: 'Intro' });
    const body = screen.getByRole('checkbox', { name: 'Body' });

    await user.click(screen.getByRole('button', { name: 'Select all' }));
    expect(intro).toBeChecked();
    expect(body).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(intro).not.toBeChecked();
    expect(body).not.toBeChecked();
  });
});
