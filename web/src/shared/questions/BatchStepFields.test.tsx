import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PendingBatchQuestionView } from '@shared/protocol';
import { CUSTOM_ANSWER_LABEL } from '@shared/shared/question-choice';
import { BatchStepFields, type BatchStepInput } from './BatchStepFields';
import { stepAnswer } from './batch-steps';

type RenderOptions = {
  input?: BatchStepInput;
  index?: number;
  total?: number;
  hintId?: string;
};

function makeStep(
  kind: PendingBatchQuestionView['kind'],
  overrides: Partial<PendingBatchQuestionView> = {},
): PendingBatchQuestionView {
  return { id: 'step-1', header: 'Deploy', kind, question: 'Which channel?', ...overrides };
}

function renderFields(step: PendingBatchQuestionView, options: RenderOptions = {}) {
  const onInputChange = vi.fn();
  render(
    <BatchStepFields
      step={step}
      index={options.index ?? 0}
      total={options.total ?? 1}
      input={options.input ?? ''}
      hintId={options.hintId}
      onInputChange={onInputChange}
    />,
  );
  return onInputChange;
}

describe('BatchStepFields', () => {
  it('renders one radio per approve option and no typed-answer row', () => {
    renderFields(makeStep('approve', { options: ['Approve', 'Reject'] }));

    const group = screen.getByRole('group', { name: /Deploy/ });
    expect(within(group).getAllByRole('radio')).toHaveLength(2);
    expect(screen.getByRole('radio', { name: 'Approve' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Reject' })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: CUSTOM_ANSWER_LABEL })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: CUSTOM_ANSWER_LABEL })).not.toBeInTheDocument();
  });

  it('shows the step header and progress in a visible legend followed by the question', () => {
    renderFields(makeStep('ask', { header: 'Deployment' }), { index: 1, total: 3 });

    const group = screen.getByRole('group', { name: /Deployment/ });
    const legend = group.closest('fieldset')?.querySelector('legend');
    expect(legend).toHaveClass('choice-question-legend');
    expect(legend).not.toHaveClass('choice-question-legend--sr-only');
    expect(legend).toHaveTextContent('Deployment');
    const progress = screen.getByText('Question 2 of 3');
    expect(progress).toHaveClass('pick-question-hint');
    expect(legend).toContainElement(progress);
    const question = screen.getByText('Which channel?');
    expect(legend?.compareDocumentPosition(question)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(question.compareDocumentPosition(screen.getByRole('textbox', { name: 'Answer' }))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it.each<[PendingBatchQuestionView['kind'], Partial<PendingBatchQuestionView>, string, string]>([
    ['approve', { options: ['Approve', 'Reject'] }, 'radio', 'Approve'],
    ['choose', { choices: [{ label: 'Stable' }, { label: 'Beta' }] }, 'radio', 'Stable'],
    ['pick', { choices: [{ label: 'Intro' }, { label: 'Body' }], max: 2 }, 'checkbox', 'Intro'],
  ])('places the question text before the first control of a %s step', (kind, overrides, role, name) => {
    renderFields(makeStep(kind, overrides));

    const question = screen.getByText('Which channel?');
    expect(question.compareDocumentPosition(screen.getByRole(role, { name }))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('prefills an ask field from the seeded input and forwards typing', () => {
    const onInputChange = renderFields(makeStep('ask'), { input: 'first answer' });

    const field = screen.getByRole('textbox', { name: 'Answer' });
    expect(field).toHaveValue('first answer');
    fireEvent.change(field, { target: { value: 'second answer' } });
    expect(onInputChange).toHaveBeenCalledExactlyOnceWith('second answer');
  });

  it('renders a choose step with descriptions and the typed-answer row', () => {
    renderFields(makeStep('choose', {
      choices: [{ label: 'Stable', description: 'The stable channel' }, { label: 'Beta' }],
    }), { input: { selection: 'Stable', customText: '' } });

    expect(screen.getByRole('radio', { name: 'Stable' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Beta' })).toBeInTheDocument();
    expect(screen.getByText('The stable channel')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: CUSTOM_ANSWER_LABEL })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL })).toBeInTheDocument();
  });

  it('renders a pick step with the cap hint and both bulk buttons', () => {
    renderFields(makeStep('pick', {
      choices: [{ label: 'Intro' }, { label: 'Body' }, { label: 'Conclusion' }],
      max: 3,
    }), {
      input: { checked: ['Intro'], customText: '', customChecked: false },
      hintId: 'pick-hint',
    });

    expect(screen.getAllByRole('checkbox')).toHaveLength(4);
    expect(screen.getByRole('checkbox', { name: 'Intro' })).toBeChecked();
    const hint = screen.getByText('Choose up to 3.');
    expect(hint).toHaveAttribute('id', 'pick-hint');
    expect(screen.getByRole('group', { name: /Deploy/ })).toHaveAttribute('aria-describedby', 'pick-hint');
    expect(screen.getByRole('button', { name: 'Select all' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeInTheDocument();
  });

  it('sends the chosen approve label through the parent callback', () => {
    const onInputChange = renderFields(makeStep('approve', { options: ['Approve', 'Reject'] }));

    fireEvent.click(screen.getByRole('radio', { name: 'Reject' }));
    expect(onInputChange).toHaveBeenCalledExactlyOnceWith('Reject');
  });

  it('selects the custom radio and submits typed text when the custom field changes', () => {
    const step = makeStep('choose', { choices: [{ label: 'Stable' }, { label: 'Beta' }] });
    const onInputChange = renderFields(step, { input: { selection: 'Stable', customText: '' } });

    fireEvent.change(screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL }), {
      target: { value: 'my own channel' },
    });

    expect(onInputChange).toHaveBeenCalledExactlyOnceWith({
      selection: CUSTOM_ANSWER_LABEL,
      customText: 'my own channel',
    });
    expect(stepAnswer(step, { selection: CUSTOM_ANSWER_LABEL, customText: 'my own channel' })).toBe('my own channel');
  });
});
