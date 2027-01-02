import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { PendingQuestionView } from '@shared/protocol';
import { CUSTOM_ANSWER_LABEL } from '@shared/shared/question/choice';
import { PickQuestionForm } from './PickQuestionForm';

const choices: NonNullable<PendingQuestionView['choices']> = [
  { label: 'Intro', description: 'The opening section' },
  { label: 'Body', description: 'The middle section' },
  { label: 'Conclusion', description: 'The closing section' },
];

type FormProperties = React.ComponentProps<typeof PickQuestionForm>;

function panelKeyDown(onCancel: () => void): React.KeyboardEventHandler<HTMLElement> {
  return (event) => {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    if (event.key !== 'Escape') return;
    onCancel();
  };
}

function renderForm(overrides: Partial<FormProperties> = {}) {
  const onSubmit = vi.fn();
  const onCancel = vi.fn();
  const onKeyDown = vi.fn();
  const properties: FormProperties = {
    question: 'Which sections?',
    choices,
    onSubmit,
    onCancel,
    onKeyDown,
    ...overrides,
  };
  const rendered = render(<PickQuestionForm {...properties} />);
  return { ...rendered, onSubmit, onCancel, onKeyDown };
}

describe('PickQuestionForm rendering', () => {
  it('renders one checkbox per declared label plus the custom alternative', () => {
    renderForm();

    expect(screen.getAllByRole('checkbox')).toHaveLength(4);
    expect(screen.getByRole('checkbox', { name: 'Intro' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Body' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Conclusion' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: CUSTOM_ANSWER_LABEL })).toBeInTheDocument();
  });

  it('shows each choice description beneath its own checkbox row', () => {
    renderForm();

    for (const [label, description] of [
      ['Intro', 'The opening section'],
      ['Body', 'The middle section'],
      ['Conclusion', 'The closing section'],
    ]) {
      const row = screen.getByRole('checkbox', { name: label }).closest('.choice-question-row');
      expect(row).toHaveTextContent(description);
    }
  });

  it('names the custom checkbox and its text field after the reserved label', () => {
    renderForm();

    expect(screen.getByRole('checkbox', { name: CUSTOM_ANSWER_LABEL })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL })).toBeInTheDocument();
  });

  it('offers Select all and Clear all in the footer, outside the scrolling body', () => {
    const { container } = renderForm();
    const body = container.querySelector<HTMLElement>('.question-panel-body')!;
    const footer = container.querySelector<HTMLElement>('.question-panel-footer')!;

    expect(within(footer).getByRole('button', { name: 'Select all' })).toBeInTheDocument();
    expect(within(footer).getByRole('button', { name: 'Clear all' })).toBeInTheDocument();
    expect(within(body).queryByRole('button')).toBeNull();
  });

  it('pins Select all, Clear all, Submit, and Cancel in the footer with no checkbox or fieldset', () => {
    const { container } = renderForm();
    const footer = container.querySelector<HTMLElement>('.question-panel-footer')!;
    const buttons = [...footer.querySelectorAll('button')].map((button) => button.textContent);

    expect(buttons).toEqual(['Select all', 'Clear all', 'Submit', 'Cancel']);
    expect(footer.querySelector('input, fieldset')).toBeNull();
  });

  it('claims Shift+Tab from the app-wide section listener', () => {
    const { container } = renderForm();

    expect(container.querySelector('form')).toHaveAttribute('data-claims-shift-tab');
  });

  it('checks every labelled default and leaves the alternative unset', () => {
    renderForm({ defaultOptions: ['Conclusion', 'Intro'] });

    expect(screen.getByRole('checkbox', { name: 'Intro' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Conclusion' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Body' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: CUSTOM_ANSWER_LABEL })).not.toBeChecked();
  });

  it('shows the cap hint only when a cap is passed', () => {
    const first = renderForm();
    expect(screen.queryByText(/Choose up to/)).not.toBeInTheDocument();

    first.unmount();
    renderForm({ max: 4 });
    expect(screen.getByText('Choose up to 4.')).toBeInTheDocument();
  });
});

describe('PickQuestionForm focus and keyboard behavior', () => {
  it('focuses the first checkbox with no defaults and Submit with a default', () => {
    const first = renderForm();
    expect(screen.getByRole('checkbox', { name: 'Intro' })).toHaveFocus();

    first.unmount();
    renderForm({ defaultOptions: ['Body'] });
    expect(screen.getByRole('button', { name: 'Submit' })).toHaveFocus();
  });

  it('walks every control with Tab and wraps from Cancel to the first checkbox', async () => {
    const user = userEvent.setup();
    renderForm();
    const stops = [
      screen.getByRole('checkbox', { name: 'Intro' }),
      screen.getByRole('checkbox', { name: 'Body' }),
      screen.getByRole('checkbox', { name: 'Conclusion' }),
      screen.getByRole('checkbox', { name: CUSTOM_ANSWER_LABEL }),
      screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL }),
      screen.getByRole('button', { name: 'Select all' }),
      screen.getByRole('button', { name: 'Clear all' }),
      screen.getByRole('button', { name: 'Submit' }),
      screen.getByRole('button', { name: 'Cancel' }),
    ];

    expect(stops[0]).toHaveFocus();
    for (const stop of stops.slice(1)) {
      await user.tab();
      expect(stop).toHaveFocus();
    }
    await user.tab();
    expect(stops[0]).toHaveFocus();
  });

  it('wraps Shift+Tab from the first checkbox to Cancel', async () => {
    const user = userEvent.setup();
    renderForm();
    const first = screen.getByRole('checkbox', { name: 'Intro' });

    expect(first).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });

  it('sends Tab from Cancel and Shift+Tab from the first checkbox to an external collapse button when collapseRef is given', async () => {
    const user = userEvent.setup();
    const collapseRef = { current: null as HTMLButtonElement | null };
    render(
      <>
        <button type="button" ref={(el) => { collapseRef.current = el; }}>Collapse</button>
        <PickQuestionForm question="Which sections?" choices={choices} collapseRef={collapseRef} onSubmit={vi.fn()} onCancel={vi.fn()} onKeyDown={vi.fn()} />
      </>,
    );
    const collapse = screen.getByRole('button', { name: 'Collapse' });
    const first = screen.getByRole('checkbox', { name: 'Intro' });
    const cancel = screen.getByRole('button', { name: 'Cancel' });

    cancel.focus();
    await user.tab();
    expect(collapse).toHaveFocus();

    first.focus();
    await user.tab({ shift: true });
    expect(collapse).toHaveFocus();
  });

  it('toggles a checkbox with Space', async () => {
    const user = userEvent.setup();
    renderForm();
    const intro = screen.getByRole('checkbox', { name: 'Intro' });

    expect(intro).toHaveFocus();
    await user.keyboard(' ');
    expect(intro).toBeChecked();
    await user.keyboard(' ');
    expect(intro).not.toBeChecked();
  });

  it('adds no arrow-key behavior to the checkboxes', async () => {
    const user = userEvent.setup();
    renderForm();
    const intro = screen.getByRole('checkbox', { name: 'Intro' });

    await user.keyboard('{ArrowRight}{ArrowDown}');
    expect(intro).toHaveFocus();
    expect(intro).not.toBeChecked();
  });

  it('submits on Enter from a checkbox only while Submit is enabled', () => {
    const { onSubmit } = renderForm({ defaultOptions: ['Intro'] });

    fireEvent.keyDown(screen.getByRole('checkbox', { name: 'Intro' }), { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(['Intro']);
  });

  it('does not submit on Enter or a direct form submit while Submit is disabled', () => {
    const { container, onSubmit } = renderForm({ max: 1, defaultOptions: ['Intro', 'Body'] });

    expect(screen.getByRole('button', { name: 'Submit' })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('checkbox', { name: 'Intro' }), { key: 'Enter' });
    fireEvent.submit(container.querySelector('form')!);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('forwards Escape to the panel handler outside a composition', () => {
    const onCancel = vi.fn();
    renderForm({ onKeyDown: panelKeyDown(onCancel) });

    fireEvent.keyDown(screen.getByRole('checkbox', { name: 'Intro' }), { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it.each([
    { composition: 'isComposing', init: { isComposing: true } },
    { composition: 'keyCode 229', init: { keyCode: 229 } },
  ])('does not cancel on Escape during $composition', ({ init }) => {
    const onCancel = vi.fn();
    renderForm({ onKeyDown: panelKeyDown(onCancel) });

    fireEvent.keyDown(screen.getByRole('checkbox', { name: 'Intro' }), { key: 'Escape', ...init });
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('moves focus to the custom field on Space over the custom checkbox', () => {
    renderForm();
    const custom = screen.getByRole('checkbox', { name: CUSTOM_ANSWER_LABEL });

    custom.focus();
    fireEvent.keyUp(custom, { key: ' ' });
    expect(screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL })).toHaveFocus();
  });

  it('moves focus to the custom field on a pointer click on its checkbox', async () => {
    const user = userEvent.setup();
    renderForm();

    await user.click(screen.getByRole('checkbox', { name: CUSTOM_ANSWER_LABEL }));
    expect(screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL })).toHaveFocus();
  });

  it('clears every checked label when the alternative is checked or typed into', async () => {
    const user = userEvent.setup();
    renderForm();
    const intro = screen.getByRole('checkbox', { name: 'Intro' });
    const custom = screen.getByRole('checkbox', { name: CUSTOM_ANSWER_LABEL });
    const field = screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL });

    await user.click(intro);
    expect(intro).toBeChecked();
    await user.click(custom);
    expect(intro).not.toBeChecked();
    expect(custom).toBeChecked();

    await user.click(intro);
    expect(intro).toBeChecked();
    await user.type(field, 'mine');
    expect(intro).not.toBeChecked();
    expect(custom).toBeChecked();
  });

  it('clears the alternative while keeping typed text when a label is checked', async () => {
    const user = userEvent.setup();
    renderForm();
    const custom = screen.getByRole('checkbox', { name: CUSTOM_ANSWER_LABEL });
    const field = screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL });
    const intro = screen.getByRole('checkbox', { name: 'Intro' });

    await user.click(custom);
    await user.type(field, 'draft');
    await user.click(intro);

    expect(custom).not.toBeChecked();
    expect(intro).toBeChecked();
    expect(field).toHaveValue('draft');
  });
});

describe('PickQuestionForm cap behavior', () => {
  it('keeps the hint as plain linked text and disables only Submit over the cap', async () => {
    const user = userEvent.setup();
    renderForm({ max: 2 });
    const hint = screen.getByText('Choose up to 2.');
    const group = screen.getByRole('group', { name: 'Which sections?' });

    expect(group).toHaveAttribute('aria-describedby', hint.id);
    expect(hint).not.toHaveAttribute('role');
    expect(hint).not.toHaveAttribute('aria-live');
    const hintClass = hint.className;
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeEnabled();

    await user.click(screen.getByRole('checkbox', { name: 'Intro' }));
    await user.click(screen.getByRole('checkbox', { name: 'Body' }));
    await user.click(screen.getByRole('checkbox', { name: 'Conclusion' }));

    expect(screen.getByRole('button', { name: 'Submit' })).toBeDisabled();
    expect(hint.className).toBe(hintClass);
    expect(hint).not.toHaveAttribute('role');
    expect(hint).not.toHaveAttribute('aria-live');
    expect(group).toHaveAttribute('aria-describedby', hint.id);
  });

  it('hides Select all when the cap is below the option count', () => {
    const first = renderForm({ max: 2 });
    expect(screen.queryByRole('button', { name: 'Select all' })).not.toBeInTheDocument();

    first.unmount();
    renderForm({ max: 3 });
    expect(screen.getByRole('button', { name: 'Select all' })).toBeInTheDocument();
  });
});
