import React, { createRef } from 'react';
import { readFileSync } from 'node:fs';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { PendingBatchView, PendingQuestionView } from '@shared/protocol';
import { CUSTOM_ANSWER_LABEL } from '@shared/shared/question/choice';
import type { JanusClient } from '../ws/ws';
import { QuestionPanel } from './QuestionPanel';
import type { QuestionPanelHandle } from '../tab/handles';
import { useQuestionPanelFit } from './useQuestionPanelFit';

vi.mock('./useQuestionPanelFit', async (importOriginal) => {
  const actual = await importOriginal<{ useQuestionPanelFit: typeof useQuestionPanelFit }>();
  return { ...actual, useQuestionPanelFit: vi.fn(actual.useQuestionPanelFit) };
});

function lastFitKey(): string | undefined {
  return vi.mocked(useQuestionPanelFit).mock.calls.at(-1)?.[0].questionId;
}

function client() {
  const send = vi.fn();
  return { value: { send } as unknown as JanusClient, send };
}

function chooseQuestion(overrides: Partial<PendingQuestionView> = {}): PendingQuestionView {
  return {
    id: 'question-choose',
    tab: 'build',
    kind: 'choose',
    question: 'Pick one',
    choices: [
      { label: 'First', description: 'The first option' },
      { label: 'Second', description: 'The second option' },
    ],
    ...overrides,
  };
}

function pickQuestion(overrides: Partial<PendingQuestionView> = {}): PendingQuestionView {
  return {
    id: 'question-pick',
    tab: 'build',
    kind: 'pick',
    question: 'Which sections?',
    choices: [
      { label: 'Intro', description: 'The introduction' },
      { label: 'Conclusion', description: 'The conclusion' },
    ],
    ...overrides,
  };
}

function batchView(overrides: Partial<PendingBatchView> = {}): PendingBatchView {
  return {
    kind: 'batch',
    id: 'batch-1',
    tab: 'release',
    questions: [
      {
        id: 'release', kind: 'choose', question: 'Channel?',
        choices: [{ label: 'stable' }, { label: 'beta' }],
      },
      { id: 'notes', kind: 'ask', question: 'Notes?' },
    ],
    ...overrides,
  };
}

describe('QuestionPanel', () => {
  it('renders approve options and sends the chosen label', async () => {
    const { value, send } = client();
    const question: PendingQuestionView = {
      id: 'question-1',
      tab: 'build',
      kind: 'approve',
      question: 'Deploy to prod?',
      options: ['Yes', 'No'],
    };
    render(<QuestionPanel question={question} client={value} />);

    expect(screen.getByText('Deploy to prod?')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Yes' }));
    expect(send).toHaveBeenCalledWith({
      method: 'answerQuestion',
      params: { tab: 'build', id: 'question-1', answer: 'Yes' },
    });
  });

  it('renders a text input and sends the typed answer', async () => {
    const { value, send } = client();
    const question: PendingQuestionView = {
      id: 'question-2',
      tab: 'build',
      kind: 'ask',
      question: 'What port?',
    };
    render(<QuestionPanel question={question} client={value} />);

    await userEvent.type(screen.getByRole('textbox', { name: 'Answer' }), '4321');
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(send).toHaveBeenCalledWith({
      method: 'answerQuestion',
      params: { tab: 'build', id: 'question-2', answer: '4321' },
    });
  });

  it('starts an empty focused draft when one ask question replaces another', async () => {
    const user = userEvent.setup();
    const { value, send } = client();
    const onBeforeRemove = vi.fn();
    const first: PendingQuestionView = { id: 'question-first', tab: 'build', kind: 'ask', question: 'What port?' };
    const second = { ...first, id: 'question-second', question: 'What host?' };
    const { rerender } = render(<QuestionPanel question={first} client={value} onBeforeRemove={onBeforeRemove} />);
    const dialog = screen.getByRole('dialog');
    await user.type(screen.getByRole('textbox', { name: 'Answer' }), '4321');
    screen.getByRole('button', { name: 'Cancel' }).focus();

    rerender(<QuestionPanel question={second} client={value} onBeforeRemove={onBeforeRemove} />);

    const nextField = screen.getByRole('textbox', { name: 'Answer' });
    expect(screen.getByRole('dialog')).toBe(dialog);
    expect(onBeforeRemove).not.toHaveBeenCalled();
    expect(nextField).toHaveValue('');
    expect(nextField).toHaveFocus();
    expect(send).not.toHaveBeenCalled();

    await user.keyboard('localhost');
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(send).toHaveBeenCalledExactlyOnceWith({
      method: 'answerQuestion',
      params: { tab: 'build', id: 'question-second', answer: 'localhost' },
    });
  });

  it('preserves the ask draft and focus when a snapshot repeats the same question', async () => {
    const user = userEvent.setup();
    const { value } = client();
    const question: PendingQuestionView = { id: 'question-current', tab: 'build', kind: 'ask', question: 'What port?' };
    const { rerender } = render(<QuestionPanel question={question} client={value} />);
    await user.type(screen.getByRole('textbox', { name: 'Answer' }), '4321');
    screen.getByRole('button', { name: 'Cancel' }).focus();

    rerender(<QuestionPanel question={{ ...question }} client={value} />);

    expect(screen.getByRole('textbox', { name: 'Answer' })).toHaveValue('4321');
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });

  it('sends the cancel marker', async () => {
    const { value, send } = client();
    const question: PendingQuestionView = {
      id: 'question-3',
      tab: 'build',
      kind: 'ask',
      question: 'What port?',
    };
    render(<QuestionPanel question={question} client={value} />);

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(send).toHaveBeenCalledWith({
      method: 'answerQuestion',
      params: { tab: 'build', id: 'question-3', answer: null },
    });
  });

  it.each([
    {
      kind: 'ask',
      question: { id: 'question-11', tab: 'build', kind: 'ask', question: 'What port?' } as PendingQuestionView,
      role: 'textbox',
      name: 'Answer',
    },
    {
      kind: 'approve',
      question: { id: 'question-12', tab: 'build', kind: 'approve', question: 'Deploy to prod?', options: ['Yes', 'No'] } as PendingQuestionView,
      role: 'button',
      name: 'Cancel',
    },
    {
      kind: 'choose',
      question: chooseQuestion({ id: 'question-14' }),
      role: 'radio',
      name: 'First',
    },
  ])('Escape on a $kind question sends answer: null and stops propagation', ({ question, role, name }) => {
    const globalKeyDown = vi.fn();
    globalThis.addEventListener('keydown', globalKeyDown);
    try {
      const { value, send } = client();
      render(<QuestionPanel question={question} client={value} />);
      const target = screen.getByRole(role, { name });
      target.focus();
      fireEvent.keyDown(target, { key: 'Escape' });
      expect(send).toHaveBeenCalledWith({
        method: 'answerQuestion',
        params: { tab: question.tab, id: question.id, answer: null },
      });
      expect(globalKeyDown).not.toHaveBeenCalled();
    } finally {
      globalThis.removeEventListener('keydown', globalKeyDown);
    }
  });

  it.each([
    { composition: 'isComposing', eventInit: { isComposing: true } },
    { composition: 'keyCode 229', eventInit: { keyCode: 229 } },
  ])('Escape during IME composition ($composition) on the ask textbox does not answer', ({ eventInit }) => {
    const globalKeyDown = vi.fn();
    globalThis.addEventListener('keydown', globalKeyDown);
    try {
      const { value, send } = client();
      const question: PendingQuestionView = {
        id: 'question-13', tab: 'build', kind: 'ask', question: 'What port?',
      };
      render(<QuestionPanel question={question} client={value} />);
      const target = screen.getByRole('textbox', { name: 'Answer' });
      target.focus();
      fireEvent.keyDown(target, { key: 'Escape', ...eventInit });
      expect(send).not.toHaveBeenCalled();
      expect(globalKeyDown).toHaveBeenCalledOnce();
    } finally {
      globalThis.removeEventListener('keydown', globalKeyDown);
    }
  });

  it('Escape on the collapsed bar button cancels a single question exactly once', async () => {
    const { value, send } = client();
    const question: PendingQuestionView = { id: 'question-bar-escape', tab: 'build', kind: 'ask', question: 'What port?' };
    render(<QuestionPanel question={question} client={value} />);
    await userEvent.click(screen.getByRole('button', { name: 'Roll up question' }));
    const rollDown = screen.getByRole('button', { name: 'Roll down question' });
    rollDown.focus();

    fireEvent.keyDown(rollDown, { key: 'Escape' });

    expect(send).toHaveBeenCalledExactlyOnceWith({
      method: 'answerQuestion',
      params: { tab: 'build', id: 'question-bar-escape', answer: null },
    });
  });

  it('Escape on the collapsed bar button cancels the whole batch exactly once', async () => {
    const { value, send } = client();
    render(<QuestionPanel question={batchView()} client={value} />);
    await userEvent.click(screen.getByRole('button', { name: 'Roll up question' }));
    const rollDown = screen.getByRole('button', { name: 'Roll down question' });
    rollDown.focus();

    fireEvent.keyDown(rollDown, { key: 'Escape' });

    expect(send).toHaveBeenCalledExactlyOnceWith({
      method: 'answerQuestion',
      params: { tab: 'release', id: 'batch-1', answer: null },
    });
  });

  it('Escape on the expanded bar button cancels the question exactly once', () => {
    const { value, send } = client();
    const question: PendingQuestionView = { id: 'question-bar-escape-expanded', tab: 'build', kind: 'ask', question: 'What port?' };
    render(<QuestionPanel question={question} client={value} />);
    const rollUp = screen.getByRole('button', { name: 'Roll up question' });
    rollUp.focus();

    fireEvent.keyDown(rollUp, { key: 'Escape' });

    expect(send).toHaveBeenCalledExactlyOnceWith({
      method: 'answerQuestion',
      params: { tab: 'build', id: 'question-bar-escape-expanded', answer: null },
    });
  });

  it.each([
    { composition: 'isComposing', eventInit: { isComposing: true } },
    { composition: 'keyCode 229', eventInit: { keyCode: 229 } },
  ])('a composing Escape on the bar button ($composition) sends nothing', async ({ eventInit }) => {
    const { value, send } = client();
    const question: PendingQuestionView = { id: 'question-bar-escape-composing', tab: 'build', kind: 'ask', question: 'What port?' };
    render(<QuestionPanel question={question} client={value} />);
    await userEvent.click(screen.getByRole('button', { name: 'Roll up question' }));
    const rollDown = screen.getByRole('button', { name: 'Roll down question' });
    rollDown.focus();

    fireEvent.keyDown(rollDown, { key: 'Escape', ...eventInit });

    expect(send).not.toHaveBeenCalled();
  });

  it('keeps the controls reachable through a pointer-transparent layer', () => {
    const { value } = client();
    const question: PendingQuestionView = { id: 'question-fit', tab: 'build', kind: 'ask', question: 'What port?' };
    const { container } = render(<QuestionPanel question={question} client={value} />);

    expect(container.querySelector('.question-panel-layer')).toHaveStyle({ pointerEvents: 'none' });
    expect(container.querySelector('.question-panel')).toHaveStyle({ pointerEvents: 'auto' });
    expect(container.querySelector('.question-panel-body')).toContainElement(screen.getByText('What port?'));
    const footer = container.querySelector('.question-panel-footer');
    expect(footer).toContainElement(screen.getByRole('button', { name: 'Submit' }));
    expect(footer).toContainElement(screen.getByRole('button', { name: 'Cancel' }));
  });

  it('keeps the question text visible and scrollable when a tall footer fills a short layer', () => {
    const observers: ResizeObserverCallback[] = [];
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: ResizeObserverCallback) { observers.push(callback); }
      observe() {}
      disconnect() {}
    });
    try {
      const { value } = client();
      const question: PendingQuestionView = {
        id: 'question-fit-overflow', tab: 'build', kind: 'approve',
        question: 'Deploy to prod?', options: ['Yes', 'No', 'Later', 'Never'],
      };
      const { container } = render(<QuestionPanel question={question} client={value} />);
      const layer = container.querySelector<HTMLElement>('.question-panel-layer')!;
      const panel = container.querySelector<HTMLElement>('.question-panel')!;
      const footer = container.querySelector<HTMLElement>('.question-panel-footer')!;

      Object.defineProperties(layer, {
        clientWidth: { configurable: true, value: 400 },
        clientHeight: { configurable: true, value: 200 },
      });
      Object.defineProperties(footer, { offsetHeight: { configurable: true, value: 175 } });
      Object.defineProperties(panel, { scrollHeight: { configurable: true, value: 220 } });

      act(() => { observers[0]([], {} as ResizeObserver); });

      expect(panel).toHaveStyle({ width: '400px', height: '200px', overflowY: 'auto' });
      expect(panel).toHaveClass('question-panel--overflow');
      expect(container.querySelector('.question-panel-body')).toContainElement(screen.getByText('Deploy to prod?'));
      expect(footer).toContainElement(screen.getByRole('button', { name: 'Cancel' }));
      const theme = readFileSync('web/src/theme.css', 'utf8');
      expect(theme).toContain('.question-panel--overflow .question-panel-content { flex: none; }');
      expect(theme).toContain('.question-panel--overflow .question-panel-body { flex: none; }');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('scrolls the whole panel when the footer leaves too little room for the question text', () => {
    const observers: ResizeObserverCallback[] = [];
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: ResizeObserverCallback) { observers.push(callback); }
      observe() {}
      disconnect() {}
    });
    try {
      const { value } = client();
      const question: PendingQuestionView = {
        id: 'question-fit-crowded-body', tab: 'build', kind: 'approve',
        question: 'Pick?', options: Array.from({ length: 20 }, (_, i) => `option-${i + 1}`),
      };
      const { container } = render(<QuestionPanel question={question} client={value} />);
      const layer = container.querySelector<HTMLElement>('.question-panel-layer')!;
      const panel = container.querySelector<HTMLElement>('.question-panel')!;
      const content = container.querySelector<HTMLElement>('.question-panel-content')!;
      const footer = container.querySelector<HTMLElement>('.question-panel-footer')!;
      const body = container.querySelector<HTMLElement>('.question-panel-body')!;

      Object.defineProperties(layer, {
        clientWidth: { configurable: true, value: 296 },
        clientHeight: { configurable: true, value: 491 },
      });
      Object.defineProperties(content, { offsetHeight: { configurable: true, value: 404 } });
      Object.defineProperties(footer, { offsetHeight: { configurable: true, value: 375 } });
      Object.defineProperties(panel, {
        scrollHeight: { configurable: true, value: 465 },
        offsetHeight: { configurable: true, value: 467 },
      });
      Object.defineProperties(body, {
        scrollHeight: { configurable: true, value: 29 },
        clientHeight: { configurable: true, value: 4 },
      });

      act(() => { observers[0]([], {} as ResizeObserver); });

      expect(panel).toHaveStyle({ width: '296px', height: '491px', overflowY: 'auto' });
      expect(panel).toHaveClass('question-panel--overflow');
      expect(body).toHaveStyle({ overflowY: 'auto' });
      expect(body).toContainElement(screen.getByText('Pick?'));
      expect(screen.getAllByRole('button', { name: /^option-/ })).toHaveLength(20);
      expect(footer).toContainElement(screen.getByRole('button', { name: 'Cancel' }));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('grows a long question panel until its body no longer scrolls', () => {
    const observers: ResizeObserverCallback[] = [];
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: ResizeObserverCallback) { observers.push(callback); }
      observe() {}
      disconnect() {}
    });
    try {
      const { value } = client();
      const questionText = 'Pick the release channel that should receive the next build when the pipeline completes and notify the owners again and again and again and again and again';
      const question = chooseQuestion({
        id: 'question-fit-long-question',
        question: questionText,
        choices: [{ label: 'stable' }, { label: 'beta' }],
      });
      const { container } = render(<QuestionPanel question={question} client={value} />);
      const layer = container.querySelector<HTMLElement>('.question-panel-layer')!;
      const panel = container.querySelector<HTMLElement>('.question-panel')!;
      const content = container.querySelector<HTMLElement>('.question-panel-content')!;
      const footer = container.querySelector<HTMLElement>('.question-panel-footer')!;
      const body = container.querySelector<HTMLElement>('.question-panel-body')!;

      Object.defineProperties(layer, {
        clientWidth: { configurable: true, value: 296 },
        clientHeight: { configurable: true, value: 491 },
      });
      Object.defineProperties(content, { offsetHeight: { configurable: true, value: 267 } });
      Object.defineProperties(footer, { offsetHeight: { configurable: true, value: 25 } });
      Object.defineProperties(panel, {
        scrollHeight: { configurable: true, value: 343 },
        offsetHeight: { configurable: true, value: 345 },
      });
      Object.defineProperties(body, {
        scrollHeight: { configurable: true, value: 242 },
        clientHeight: { configurable: true, value: 241 },
      });

      act(() => { observers[0]([], {} as ResizeObserver); });

      expect(panel).toHaveStyle({ width: '216.08px', height: '358.43px', overflowY: 'hidden' });
      expect(panel).not.toHaveClass('question-panel--overflow');
      expect(body).toHaveStyle({ overflowY: 'hidden' });
      expect(within(body).getAllByText(questionText)).toHaveLength(2);
      expect(screen.getByRole('radio', { name: 'stable' })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: 'beta' })).toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL })).toBeInTheDocument();
      expect(footer).toContainElement(screen.getByRole('button', { name: 'Submit' }));
      expect(footer).toContainElement(screen.getByRole('button', { name: 'Cancel' }));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('scrolls the choice controls in the body and pins only the submit controls in the footer', () => {
    const observers: ResizeObserverCallback[] = [];
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: ResizeObserverCallback) { observers.push(callback); }
      observe() {}
      disconnect() {}
    });
    try {
      const { value } = client();
      const question = chooseQuestion({
        choices: [
          { label: 'First', description: 'The first option' },
          { label: 'Second', description: 'The second option' },
          { label: 'Third', description: 'The third option' },
        ],
      });
      const { container } = render(<QuestionPanel question={question} client={value} />);
      const layer = container.querySelector<HTMLElement>('.question-panel-layer')!;
      const panel = container.querySelector<HTMLElement>('.question-panel')!;
      const body = container.querySelector<HTMLElement>('.question-panel-body')!;
      const footer = container.querySelector<HTMLElement>('.question-panel-footer')!;

      Object.defineProperties(layer, {
        clientWidth: { configurable: true, value: 400 },
        clientHeight: { configurable: true, value: 200 },
      });
      Object.defineProperties(footer, { offsetHeight: { configurable: true, value: 60 } });
      Object.defineProperties(panel, { scrollHeight: { configurable: true, value: 220 } });

      act(() => { observers[0]([], {} as ResizeObserver); });

      expect(panel).toHaveStyle({ width: '400px', height: '200px', overflowY: 'auto' });
      expect(panel).toHaveClass('question-panel--overflow');
      expect(within(body).getAllByText('Pick one')).toHaveLength(2);
      expect(body).toContainElement(screen.getByRole('group', { name: 'Pick one' }));
      expect(body).toContainElement(screen.getByRole('radio', { name: 'First' }));
      expect(body).toContainElement(screen.getByRole('radio', { name: 'Second' }));
      expect(body).toContainElement(screen.getByRole('radio', { name: 'Third' }));
      expect(body).toContainElement(screen.getByRole('radio', { name: CUSTOM_ANSWER_LABEL }));
      expect(body).toContainElement(screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL }));
      expect(footer).toContainElement(screen.getByRole('button', { name: 'Submit' }));
      expect(footer).toContainElement(screen.getByRole('button', { name: 'Cancel' }));
      expect(footer.querySelector('input, fieldset')).toBeNull();
      expect(container.querySelectorAll('form')).toHaveLength(1);
      expect(container.querySelector('form')).toHaveAttribute('data-claims-shift-tab');
      const theme = readFileSync('web/src/theme.css', 'utf8');
      expect(theme).toContain('.choice-question-legend--sr-only {');
      expect(theme).toContain('clip: rect(0, 0, 0, 0)');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('keeps equal width and height percentages when the content fits', () => {
    const observers: ResizeObserverCallback[] = [];
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: ResizeObserverCallback) { observers.push(callback); }
      observe() {}
      disconnect() {}
    });
    try {
      const { value } = client();
      const question: PendingQuestionView = {
        id: 'question-fit-normal', tab: 'build', kind: 'ask', question: 'What port?',
      };
      const { container } = render(<QuestionPanel question={question} client={value} />);
      const layer = container.querySelector<HTMLElement>('.question-panel-layer')!;
      const panel = container.querySelector<HTMLElement>('.question-panel')!;
      const content = container.querySelector<HTMLElement>('.question-panel-content')!;
      const body = container.querySelector<HTMLElement>('.question-panel-body')!;

      Object.defineProperties(layer, {
        clientWidth: { configurable: true, value: 400 },
        clientHeight: { configurable: true, value: 200 },
      });
      Object.defineProperties(content, { offsetHeight: { configurable: true, value: 100 } });
      Object.defineProperties(panel, {
        scrollHeight: { configurable: true, value: 100 },
        offsetHeight: { configurable: true, value: 120 },
      });

      act(() => { observers[0]([], {} as ResizeObserver); });

      expect(panel).toHaveStyle({ width: '224px', height: '112px', overflowY: 'hidden' });
      expect(panel).not.toHaveClass('question-panel--overflow');
      expect(body).toHaveStyle({ overflowY: 'hidden' });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('grows a small fitted panel until its body no longer scrolls', () => {
    const observers: ResizeObserverCallback[] = [];
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: ResizeObserverCallback) { observers.push(callback); }
      observe() {}
      disconnect() {}
    });
    try {
      const { value } = client();
      const question: PendingQuestionView = {
        id: 'question-fit-small', tab: 'build', kind: 'ask', question: 'What port?',
      };
      const { container } = render(<QuestionPanel question={question} client={value} />);
      const layer = container.querySelector<HTMLElement>('.question-panel-layer')!;
      const panel = container.querySelector<HTMLElement>('.question-panel')!;
      const content = container.querySelector<HTMLElement>('.question-panel-content')!;
      const footer = container.querySelector<HTMLElement>('.question-panel-footer')!;
      const body = container.querySelector<HTMLElement>('.question-panel-body')!;

      Object.defineProperties(layer, {
        clientWidth: { configurable: true, value: 1000 },
        clientHeight: { configurable: true, value: 600 },
      });
      Object.defineProperties(content, { offsetHeight: { configurable: true, value: 180 } });
      Object.defineProperties(footer, { offsetHeight: { configurable: true, value: 40 } });
      Object.defineProperties(panel, {
        scrollHeight: { configurable: true, value: 240 },
        offsetHeight: { configurable: true, value: 240 },
      });
      Object.defineProperties(body, {
        scrollHeight: { configurable: true, value: 160 },
        clientHeight: { configurable: true, value: 140 },
      });

      act(() => { observers[0]([], {} as ResizeObserver); });

      expect(panel).toHaveStyle({ width: '460px', height: '276px', overflowY: 'hidden' });
      expect(panel).not.toHaveClass('question-panel--overflow');
      expect(body).toHaveStyle({ overflowY: 'hidden' });
      expect(body).toContainElement(screen.getByText('What port?'));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('leaves spacing in a fitted panel whose content exactly matches a candidate height', () => {
    const observers: ResizeObserverCallback[] = [];
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: ResizeObserverCallback) { observers.push(callback); }
      observe() {}
      disconnect() {}
    });
    try {
      const { value } = client();
      const question: PendingQuestionView = {
        id: 'question-fit-spacing', tab: 'build', kind: 'ask', question: 'What port?',
      };
      const { container } = render(<QuestionPanel question={question} client={value} />);
      const layer = container.querySelector<HTMLElement>('.question-panel-layer')!;
      const panel = container.querySelector<HTMLElement>('.question-panel')!;
      const body = container.querySelector<HTMLElement>('.question-panel-body')!;

      Object.defineProperties(layer, {
        clientWidth: { configurable: true, value: 1000 },
        clientHeight: { configurable: true, value: 600 },
      });
      Object.defineProperties(panel, { scrollHeight: { configurable: true, value: 240 } });

      act(() => { observers[0]([], {} as ResizeObserver); });

      expect(panel).toHaveStyle({ width: '420px', height: '252px', overflowY: 'hidden' });
      expect(panel).not.toHaveClass('question-panel--overflow');
      expect(body).toHaveStyle({ overflowY: 'hidden' });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('is non-modal and does not trap unrelated input', async () => {
    const behind = vi.fn();
    const { value } = client();
    const question: PendingQuestionView = {
      id: 'question-4',
      tab: 'build',
      kind: 'approve',
      question: 'Continue?',
      options: ['Yes'],
    };
    render(
      <>
        <button onClick={behind}>Other action</button>
        <QuestionPanel question={question} client={value} />
      </>,
    );

    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'false');
    await userEvent.click(screen.getByRole('button', { name: 'Other action' }));
    expect(behind).toHaveBeenCalledOnce();
  });

  it('focuses Cancel on render for an approve question', () => {
    const { value } = client();
    const question: PendingQuestionView = {
      id: 'question-5', tab: 'build', kind: 'approve', question: 'Deploy to prod?', options: ['Yes', 'No'],
    };
    render(<QuestionPanel question={question} client={value} />);

    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });

  it('focuses the text input on render for an ask question', () => {
    const { value } = client();
    const question: PendingQuestionView = { id: 'question-6', tab: 'build', kind: 'ask', question: 'What port?' };
    render(<QuestionPanel question={question} client={value} />);

    expect(screen.getByRole('textbox', { name: 'Answer' })).toHaveFocus();
  });

  it('cycles Tab from Cancel through the collapse button to the options, and wraps arrows between the answer buttons', async () => {
    const user = userEvent.setup();
    const { value } = client();
    const question: PendingQuestionView = {
      id: 'question-7', tab: 'build', kind: 'approve', question: 'Deploy to prod?', options: ['Yes', 'No'],
    };
    render(<QuestionPanel question={question} client={value} />);
    const yes = screen.getByRole('button', { name: 'Yes' });
    const no = screen.getByRole('button', { name: 'No' });
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    const rollUp = screen.getByRole('button', { name: 'Roll up question' });

    expect(cancel).toHaveFocus();
    await user.keyboard('{Tab}');
    expect(rollUp).toHaveFocus();
    await user.keyboard('{Tab}');
    expect(yes).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(no).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(cancel).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(yes).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(cancel).toHaveFocus();
  });

  it('moves from Submit to Cancel with one Tab after tabbing out of the answer field, then through the collapse button back to the field', async () => {
    const user = userEvent.setup();
    const { value } = client();
    const question: PendingQuestionView = { id: 'question-9', tab: 'build', kind: 'ask', question: 'Your name?' };
    render(<QuestionPanel question={question} client={value} />);
    const field = screen.getByRole('textbox', { name: 'Answer' });
    const submit = screen.getByRole('button', { name: 'Submit' });
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    const rollUp = screen.getByRole('button', { name: 'Roll up question' });

    expect(field).toHaveFocus();
    await user.keyboard('{Tab}');
    expect(submit).toHaveFocus();
    await user.keyboard('{Tab}');
    expect(cancel).toHaveFocus();
    await user.keyboard('{Tab}');
    expect(rollUp).toHaveFocus();
    await user.keyboard('{Tab}');
    expect(field).toHaveFocus();
    await user.keyboard('{Tab}');
    expect(submit).toHaveFocus();
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(field).toHaveFocus();
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(rollUp).toHaveFocus();
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(cancel).toHaveFocus();
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(submit).toHaveFocus();
  });

  it('continues from a clicked button rather than from where Tab last left the row', async () => {
    const user = userEvent.setup();
    const { value } = client();
    const question: PendingQuestionView = {
      id: 'question-10', tab: 'build', kind: 'approve', question: 'Deploy to prod?', options: ['Yes', 'No'],
    };
    render(<QuestionPanel question={question} client={value} />);
    const no = screen.getByRole('button', { name: 'No' });
    const cancel = screen.getByRole('button', { name: 'Cancel' });

    no.focus();
    await user.keyboard('{Tab}');
    expect(cancel).toHaveFocus();
  });

  it('exposes focusCancel via the imperative handle, regardless of question kind', () => {
    const { value } = client();
    const question: PendingQuestionView = { id: 'question-8', tab: 'build', kind: 'ask', question: 'What port?' };
    const ref = createRef<QuestionPanelHandle>();
    render(<QuestionPanel ref={ref} question={question} client={value} />);

    expect(screen.getByRole('textbox', { name: 'Answer' })).toHaveFocus();
    ref.current?.focusCancel();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });

  it('exposes focusCancel via the imperative handle for a choose question', () => {
    const { value } = client();
    const ref = createRef<QuestionPanelHandle>();
    render(<QuestionPanel ref={ref} question={chooseQuestion()} client={value} />);

    expect(screen.getByRole('radio', { name: 'First' })).toHaveFocus();
    ref.current?.focusCancel();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });

  it('exposes focusCancel via the imperative handle for a pick question', () => {
    const { value } = client();
    const ref = createRef<QuestionPanelHandle>();
    render(<QuestionPanel ref={ref} question={pickQuestion()} client={value} />);

    expect(screen.getByRole('checkbox', { name: /Intro/ })).toHaveFocus();
    ref.current?.focusCancel();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });

  it('exposes focusCancel via the imperative handle for a batch question', () => {
    const { value } = client();
    const ref = createRef<QuestionPanelHandle>();
    render(<QuestionPanel ref={ref} question={batchView()} client={value} />);

    expect(screen.getByRole('radio', { name: 'stable' })).toHaveFocus();
    ref.current?.focusCancel();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });

  it('preselects the default choice, enables Submit, and submits the listed label verbatim', async () => {
    const { value, send } = client();
    render(<QuestionPanel question={chooseQuestion({ defaultOption: 'First' })} client={value} />);

    expect(screen.getByRole('radio', { name: 'First' })).toBeChecked();
    const submit = screen.getByRole('button', { name: 'Submit' });
    expect(submit).toBeEnabled();

    await userEvent.click(submit);
    expect(send).toHaveBeenCalledWith({
      method: 'answerQuestion',
      params: { tab: 'build', id: 'question-choose', answer: 'First' },
    });
  });

  it('renders a first choice with no default and disables Submit until one is selected', () => {
    const { value } = client();
    render(<QuestionPanel question={chooseQuestion()} client={value} />);

    expect(screen.getByRole('radio', { name: 'First' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Second' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: CUSTOM_ANSWER_LABEL })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit' })).toBeDisabled();
  });

  it('shows each choice description beneath its label', () => {
    const { value } = client();
    render(<QuestionPanel question={chooseQuestion()} client={value} />);

    expect(screen.getByText('The first option')).toBeInTheDocument();
    expect(screen.getByText('The second option')).toBeInTheDocument();
  });

  it('submits the typed alternative trimmed', async () => {
    const { value, send } = client();
    render(<QuestionPanel question={chooseQuestion()} client={value} />);

    await userEvent.click(screen.getByRole('radio', { name: CUSTOM_ANSWER_LABEL }));
    await userEvent.type(screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL }), '  my answer  ');
    const submit = screen.getByRole('button', { name: 'Submit' });
    expect(submit).toBeEnabled();

    await userEvent.click(submit);
    expect(send).toHaveBeenCalledWith({
      method: 'answerQuestion',
      params: { tab: 'build', id: 'question-choose', answer: 'my answer' },
    });
  });

  it('keeps typed alternative text while switching selections', async () => {
    const { value, send } = client();
    render(<QuestionPanel question={chooseQuestion()} client={value} />);

    const custom = screen.getByRole('radio', { name: CUSTOM_ANSWER_LABEL });
    const field = screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL });
    await userEvent.click(custom);
    await userEvent.type(field, 'draft');
    await userEvent.click(screen.getByRole('radio', { name: 'First' }));
    expect(field).toHaveValue('draft');
    await userEvent.click(custom);
    expect(field).toHaveValue('draft');

    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(send).toHaveBeenCalledWith({
      method: 'answerQuestion',
      params: { tab: 'build', id: 'question-choose', answer: 'draft' },
    });
  });

  it('sends no answer while nothing valid is selected', async () => {
    const { value, send } = client();
    const { container } = render(<QuestionPanel question={chooseQuestion()} client={value} />);

    const submit = screen.getByRole('button', { name: 'Submit' });
    expect(submit).toBeDisabled();
    fireEvent.submit(container.querySelector('form')!);
    expect(send).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('radio', { name: CUSTOM_ANSWER_LABEL }));
    await userEvent.type(screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL }), ' '.repeat(3));
    expect(submit).toBeDisabled();
    fireEvent.submit(container.querySelector('form')!);
    expect(send).not.toHaveBeenCalled();
  });

  it('names the radio group after the question and the custom field after its label', () => {
    const { value } = client();
    render(<QuestionPanel question={chooseQuestion()} client={value} />);

    expect(screen.getByRole('group', { name: 'Pick one' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL })).toBeInTheDocument();
  });

  it('focuses the first choice on open when no default is selected', () => {
    const { value } = client();
    render(<QuestionPanel question={chooseQuestion()} client={value} />);

    expect(screen.getByRole('radio', { name: 'First' })).toHaveFocus();
  });

  it('focuses Submit on open when a default is selected', () => {
    const { value } = client();
    render(<QuestionPanel question={chooseQuestion({ defaultOption: 'First' })} client={value} />);

    expect(screen.getByRole('button', { name: 'Submit' })).toHaveFocus();
  });

  it('selects the custom alternative when its text field is typed into', async () => {
    const { value } = client();
    render(<QuestionPanel question={chooseQuestion()} client={value} />);

    await userEvent.type(screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL }), 'my answer');

    expect(screen.getByRole('radio', { name: CUSTOM_ANSWER_LABEL })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Submit' })).toBeEnabled();
  });

  it('wraps Tab from Cancel through the collapse button into the radio group and Shift+Tab back through the button to Cancel', async () => {
    const user = userEvent.setup();
    const { value } = client();
    render(<QuestionPanel question={chooseQuestion()} client={value} />);
    const first = screen.getByRole('radio', { name: 'First' });
    const second = screen.getByRole('radio', { name: 'Second' });
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    const rollUp = screen.getByRole('button', { name: 'Roll up question' });

    expect(first).toHaveFocus();
    cancel.focus();
    await user.keyboard('{Tab}');
    expect(rollUp).toHaveFocus();
    await user.keyboard('{Tab}');
    expect(first).toHaveFocus();

    await user.click(second);
    cancel.focus();
    await user.keyboard('{Tab}');
    expect(rollUp).toHaveFocus();
    await user.keyboard('{Tab}');
    expect(second).toHaveFocus();

    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(rollUp).toHaveFocus();
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(cancel).toHaveFocus();
  });

  it('wraps Tab from Cancel through the collapse button to the first checkbox and Shift+Tab back through the button to Cancel in a pick panel', async () => {
    const user = userEvent.setup();
    const { value } = client();
    render(<QuestionPanel question={pickQuestion()} client={value} />);
    const first = screen.getByRole('checkbox', { name: /Intro/ });
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    const rollUp = screen.getByRole('button', { name: 'Roll up question' });

    expect(first).toHaveFocus();
    cancel.focus();
    await user.keyboard('{Tab}');
    expect(rollUp).toHaveFocus();
    await user.keyboard('{Tab}');
    expect(first).toHaveFocus();
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(rollUp).toHaveFocus();
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(cancel).toHaveFocus();
  });

  it('wraps Tab from Cancel through the collapse button to the current batch step first control and Shift+Tab back through the button to Cancel', async () => {
    const user = userEvent.setup();
    const { value } = client();
    render(<QuestionPanel question={batchView()} client={value} />);
    const first = screen.getByRole('radio', { name: 'stable' });
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    const rollUp = screen.getByRole('button', { name: 'Roll up question' });

    expect(first).toHaveFocus();
    cancel.focus();
    await user.keyboard('{Tab}');
    expect(rollUp).toHaveFocus();
    await user.keyboard('{Tab}');
    expect(first).toHaveFocus();
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(rollUp).toHaveFocus();
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(cancel).toHaveFocus();
  });

  it('keeps focus in the group on arrow selection but moves it to the field on Space', async () => {
    const user = userEvent.setup();
    const { value } = client();
    render(<QuestionPanel question={chooseQuestion()} client={value} />);
    const custom = screen.getByRole('radio', { name: CUSTOM_ANSWER_LABEL });
    const field = screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL });

    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(custom).toHaveFocus();
    expect(custom).toBeChecked();
    expect(field).not.toHaveFocus();

    fireEvent.keyUp(custom, { key: ' ' });
    expect(field).toHaveFocus();
  });

  it('moves focus to the custom field on a pointer click on its radio', async () => {
    const user = userEvent.setup();
    const { value } = client();
    render(<QuestionPanel question={chooseQuestion()} client={value} />);

    await user.click(screen.getByRole('radio', { name: CUSTOM_ANSWER_LABEL }));

    expect(screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL })).toHaveFocus();
  });

  it('submits the selected choice on Enter over a radio', () => {
    const { value, send } = client();
    render(<QuestionPanel question={chooseQuestion({ defaultOption: 'First' })} client={value} />);

    fireEvent.keyDown(screen.getByRole('radio', { name: 'First' }), { key: 'Enter' });

    expect(send).toHaveBeenCalledWith({
      method: 'answerQuestion',
      params: { tab: 'build', id: 'question-choose', answer: 'First' },
    });
  });

  it('submits the typed alternative on Enter in the custom field', async () => {
    const user = userEvent.setup();
    const { value, send } = client();
    render(<QuestionPanel question={chooseQuestion()} client={value} />);

    await user.type(screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL }), 'my answer{Enter}');

    expect(send).toHaveBeenCalledWith({
      method: 'answerQuestion',
      params: { tab: 'build', id: 'question-choose', answer: 'my answer' },
    });
  });

  it('does not submit on Enter while Submit is disabled', async () => {
    const user = userEvent.setup();
    const { value, send } = client();
    render(<QuestionPanel question={chooseQuestion()} client={value} />);

    fireEvent.keyDown(screen.getByRole('radio', { name: 'First' }), { key: 'Enter' });
    const field = screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL });
    await user.type(field, '   {Enter}');

    expect(send).not.toHaveBeenCalled();
  });

  it('restores first-choice focus and clears typed text when the panel is remounted', async () => {
    const { value } = client();
    const question = chooseQuestion();
    const firstRender = render(<QuestionPanel question={question} client={value} />);
    await userEvent.type(screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL }), 'draft');
    expect(screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL })).toHaveValue('draft');

    firstRender.unmount();
    render(<QuestionPanel question={question} client={value} />);

    expect(screen.getByRole('radio', { name: 'First' })).toHaveFocus();
    expect(screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL })).toHaveValue('');
  });

  it('restores Submit focus after a remount when a default is present', () => {
    const { value } = client();
    const question = chooseQuestion({ defaultOption: 'Second' });
    const firstRender = render(<QuestionPanel question={question} client={value} />);
    expect(screen.getByRole('button', { name: 'Submit' })).toHaveFocus();

    firstRender.unmount();
    render(<QuestionPanel question={question} client={value} />);

    expect(screen.getByRole('button', { name: 'Submit' })).toHaveFocus();
    expect(screen.getByRole('radio', { name: 'Second' })).toBeChecked();
  });

  it('renders pick checkboxes with every default checked and submits the list in declaration order', async () => {
    const { value, send } = client();
    render(<QuestionPanel question={pickQuestion({ defaultOptions: ['Conclusion', 'Intro'], max: 2 })} client={value} />);

    expect(screen.getAllByText('Which sections?')).toHaveLength(2);
    expect(screen.getByRole('checkbox', { name: 'Intro' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Conclusion' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: CUSTOM_ANSWER_LABEL })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(send).toHaveBeenCalledWith({
      method: 'answerQuestion',
      params: { tab: 'build', id: 'question-pick', answer: ['Intro', 'Conclusion'] },
    });
  });

  it('submits a typed pick alternative as trimmed text rather than a list', async () => {
    const { value, send } = client();
    render(<QuestionPanel question={pickQuestion({ max: 2 })} client={value} />);

    await userEvent.click(screen.getByRole('checkbox', { name: CUSTOM_ANSWER_LABEL }));
    await userEvent.type(screen.getByRole('textbox', { name: CUSTOM_ANSWER_LABEL }), '  other  ');
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));

    expect(send).toHaveBeenCalledWith({
      method: 'answerQuestion',
      params: { tab: 'build', id: 'question-pick', answer: 'other' },
    });
  });

  it('titles a batch with the step it shows and never with the tab name', () => {
    const { value } = client();
    render(<QuestionPanel question={batchView()} client={value} />);

    expect(screen.getByText('Question 1 of 2', { selector: '.modal-title' })).toBeInTheDocument();
    expect(screen.queryByText('Question from release')).toBeNull();
    expect(screen.getByRole('radio', { name: 'stable' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Answer' })).toBeNull();
  });

  it('retitles a batch as Next and Back move between its steps', async () => {
    const { value } = client();
    render(<QuestionPanel question={batchView()} client={value} />);

    await userEvent.click(screen.getByRole('radio', { name: 'stable' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Question 2 of 2', { selector: '.modal-title' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('Question 1 of 2', { selector: '.modal-title' })).toBeInTheDocument();
  });

  it('renders a single question with no title line above its text', () => {
    const { value } = client();
    const { container } = render(
      <QuestionPanel question={{ id: 'question-untitled', tab: 'build', kind: 'approve', question: 'Deploy?', options: ['Yes'] }} client={value} />,
    );

    expect(container.querySelector('.modal-title')).toBeNull();
    expect(screen.queryByText(/Question from/)).toBeNull();
    expect(screen.getByText('Deploy?')).toBeInTheDocument();
  });

  it('renders a batch as one question-panel-content form that takes the Escape cancel', () => {
    const { value, send } = client();
    const { container } = render(<QuestionPanel question={batchView()} client={value} />);

    const contents = container.querySelectorAll('.question-panel-content');
    expect(contents).toHaveLength(1);
    expect(contents[0]).toBeInstanceOf(HTMLFormElement);

    fireEvent.keyDown(screen.getByRole('button', { name: 'Cancel' }), { key: 'Escape' });
    expect(send).toHaveBeenCalledExactlyOnceWith({
      method: 'answerQuestion',
      params: { tab: 'release', id: 'batch-1', answer: null },
    });
  });

  it('Escape sends one cancel answer addressed to the batch tab and id', () => {
    const globalKeyDown = vi.fn();
    globalThis.addEventListener('keydown', globalKeyDown);
    try {
      const { value, send } = client();
      render(<QuestionPanel question={batchView()} client={value} />);
      const target = screen.getByRole('radio', { name: 'stable' });
      target.focus();
      fireEvent.keyDown(target, { key: 'Escape' });

      expect(send).toHaveBeenCalledExactlyOnceWith({
        method: 'answerQuestion',
        params: { tab: 'release', id: 'batch-1', answer: null },
      });
      expect(globalKeyDown).not.toHaveBeenCalled();
    } finally {
      globalThis.removeEventListener('keydown', globalKeyDown);
    }
  });

  it.each([
    { composition: 'isComposing', eventInit: { isComposing: true } },
    { composition: 'keyCode 229', eventInit: { keyCode: 229 } },
  ])('a composing Escape on a batch does not cancel ($composition)', ({ eventInit }) => {
    const globalKeyDown = vi.fn();
    globalThis.addEventListener('keydown', globalKeyDown);
    try {
      const { value, send } = client();
      render(<QuestionPanel question={batchView()} client={value} />);
      const target = screen.getByRole('radio', { name: 'stable' });
      target.focus();
      fireEvent.keyDown(target, { key: 'Escape', ...eventInit });

      expect(send).not.toHaveBeenCalled();
      expect(globalKeyDown).toHaveBeenCalledOnce();
    } finally {
      globalThis.removeEventListener('keydown', globalKeyDown);
    }
  });

  it('seeds the saved step and answers when a remounted panel reads a batch snapshot', async () => {
    const { value, send } = client();
    const first = render(<QuestionPanel question={batchView()} client={value} />);
    await userEvent.click(screen.getByRole('radio', { name: 'stable' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(send).toHaveBeenCalledWith({
      method: 'updateQuestionDraft',
      params: { tab: 'release', id: 'batch-1', step: 1, answers: { release: 'stable' } },
    });
    expect(screen.getByText('Question 2 of 2')).toBeInTheDocument();
    first.unmount();

    const snapshot = batchView({ draft: { step: 1, answers: { release: 'stable' } } });
    render(<QuestionPanel question={snapshot} client={value} />);
    expect(screen.getByText('Question 2 of 2')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('radio', { name: 'stable' })).toBeChecked();
  });

  it('keeps current-step typing on a repeated snapshot but discards it on remount', async () => {
    const user = userEvent.setup();
    const questions: PendingBatchView['questions'] = [
      { id: 'notes', kind: 'ask', question: 'Notes?' },
      {
        id: 'release', kind: 'choose', question: 'Channel?',
        choices: [{ label: 'stable' }],
      },
    ];
    const { value } = client();
    const first = render(<QuestionPanel question={batchView({ questions })} client={value} />);
    await user.type(screen.getByRole('textbox', { name: 'Answer' }), 'unadvanced');

    const changedSnapshot = batchView({ questions, draft: { step: 1, answers: {} } });
    first.rerender(<QuestionPanel question={changedSnapshot} client={value} />);
    expect(screen.getByRole('textbox', { name: 'Answer' })).toHaveValue('unadvanced');

    first.unmount();
    const remountSnapshot = batchView({ questions, draft: { step: 0, answers: {} } });
    render(<QuestionPanel question={remountSnapshot} client={value} />);
    expect(screen.getByRole('textbox', { name: 'Answer' })).toHaveValue('');
  });

  it('refits the batch panel to each step as Next and Back show it, without a new snapshot', async () => {
    const { value } = client();
    render(<QuestionPanel question={batchView()} client={value} />);
    expect(lastFitKey()).toBe('batch-1:0');

    await userEvent.click(screen.getByRole('radio', { name: 'stable' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Question 2 of 2')).toBeInTheDocument();
    expect(lastFitKey()).toBe('batch-1:1');

    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();
    expect(lastFitKey()).toBe('batch-1:0');
  });

  it('fits a batch shown again from its saved draft step, not a step held before another question', async () => {
    const { value } = client();
    const between: PendingQuestionView = { id: 'question-between', tab: 'build', kind: 'ask', question: 'Between?' };
    const { rerender } = render(<QuestionPanel question={batchView()} client={value} />);
    await userEvent.click(screen.getByRole('radio', { name: 'stable' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(lastFitKey()).toBe('batch-1:1');

    rerender(<QuestionPanel question={between} client={value} />);
    rerender(<QuestionPanel question={batchView({ draft: { step: 0, answers: {} } })} client={value} />);

    expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();
    expect(lastFitKey()).toBe('batch-1:0');
  });

  it('seeds a different batch from its own draft when it replaces the one shown', async () => {
    const { value } = client();
    const { rerender } = render(<QuestionPanel question={batchView()} client={value} />);
    await userEvent.click(screen.getByRole('radio', { name: 'stable' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Question 2 of 2')).toBeInTheDocument();

    rerender(<QuestionPanel question={batchView({ id: 'batch-2', draft: { step: 0, answers: {} } })} client={value} />);

    expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'stable' })).not.toBeChecked();
    expect(lastFitKey()).toBe('batch-2:0');
  });

  it('renders a batch and a single question together without changing the single answer path', async () => {
    const { value, send } = client();
    const question: PendingQuestionView = {
      id: 'q-single', tab: 'build', kind: 'approve', question: 'Deploy?', options: ['Yes'],
    };
    render(
      <>
        <QuestionPanel question={batchView()} client={value} />
        <QuestionPanel question={question} client={value} />
      </>,
    );

    expect(screen.getByText('Question 1 of 2', { selector: '.modal-title' })).toBeInTheDocument();
    expect(screen.queryByText(/Question from/)).toBeNull();
    expect(screen.getByText('Deploy?')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Yes' }));
    expect(send).toHaveBeenCalledWith({
      method: 'answerQuestion',
      params: { tab: 'build', id: 'q-single', answer: 'Yes' },
    });
  });

  it('rolls the panel up and down with the chevron button', async () => {
    const { value } = client();
    const question: PendingQuestionView = { id: 'question-collapse', tab: 'build', kind: 'ask', question: 'What port?' };
    const { container } = render(<QuestionPanel question={question} client={value} />);
    const wrapper = container.querySelector('.question-panel-form-wrapper')!;
    const rollUp = screen.getByRole('button', { name: 'Roll up question' });

    expect(rollUp).toHaveAttribute('aria-expanded', 'true');
    expect(rollUp).toHaveAttribute('title', 'Roll up question');
    expect(rollUp.querySelector('svg')).toHaveAttribute('data-icon', 'chevron-up');
    expect(wrapper).toHaveStyle({ display: 'contents' });
    expect(screen.getByRole('textbox', { name: 'Answer' })).toBeInTheDocument();

    await userEvent.click(rollUp);

    const rollDown = screen.getByRole('button', { name: 'Roll down question' });
    expect(rollDown).toBe(rollUp);
    expect(rollDown).toHaveAttribute('aria-expanded', 'false');
    expect(rollDown).toHaveAttribute('title', 'Roll down question');
    expect(rollDown.querySelector('svg')).toHaveAttribute('data-icon', 'chevron-down');
    expect(wrapper).toHaveStyle({ display: 'none' });
    expect(screen.queryByRole('textbox', { name: 'Answer' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull();

    await userEvent.click(rollDown);

    expect(screen.getByRole('button', { name: 'Roll up question' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Roll up question' }).querySelector('svg')).toHaveAttribute('data-icon', 'chevron-up');
    expect(wrapper).toHaveStyle({ display: 'contents' });
    expect(screen.getByRole('textbox', { name: 'Answer' })).toBeInTheDocument();
  });

  it('glides from the height recorded on roll up and roll down, and does not animate on mount', async () => {
    const handlers = new Map<string, () => void>();
    const animation = {
      cancel: vi.fn(),
      addEventListener: vi.fn((type: string, handler: () => void) => { handlers.set(type, handler); }),
    };
    const animate = vi.fn(() => animation as unknown as Animation);
    const animateDescriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'animate');
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    Element.prototype.animate = animate as unknown as typeof Element.prototype.animate;
    try {
      const { value } = client();
      const question: PendingQuestionView = { id: 'question-roll-record', tab: 'build', kind: 'ask', question: 'What port?' };
      const { container } = render(<QuestionPanel question={question} client={value} />);
      const panel = container.querySelector<HTMLDivElement>('.question-panel')!;
      const wrapper = container.querySelector<HTMLElement>('.question-panel-form-wrapper')!;
      const form = container.querySelector<HTMLElement>('.question-panel-content')!;
      panel.getBoundingClientRect = () => ({ height: wrapper.style.display === 'none' ? 60 : 200 }) as DOMRect;

      expect(animate).not.toHaveBeenCalled();

      await userEvent.click(screen.getByRole('button', { name: 'Roll up question' }));

      expect(animate).toHaveBeenCalledExactlyOnceWith([{ height: '200px' }, { height: '60px' }], { duration: 150 });
      expect(form.style.opacity).toBe('');

      await userEvent.click(screen.getByRole('button', { name: 'Roll down question' }));

      expect(animate).toHaveBeenLastCalledWith([{ height: '60px' }, { height: '200px' }], { duration: 150 });
      expect(animate).toHaveBeenCalledTimes(2);
      expect(form.style.opacity).toBe('0');
      expect(panel.style.overflowY).toBe('hidden');

      handlers.get('finish')?.();

      expect(form.style.opacity).toBe('');
    } finally {
      vi.unstubAllGlobals();
      if (animateDescriptor) Object.defineProperty(Element.prototype, 'animate', animateDescriptor);
      else Reflect.deleteProperty(Element.prototype, 'animate');
    }
  });

  it('keeps a half-typed ask answer through a collapse and expand', async () => {
    const user = userEvent.setup();
    const { value } = client();
    const question: PendingQuestionView = { id: 'question-collapse-draft', tab: 'build', kind: 'ask', question: 'What port?' };
    render(<QuestionPanel question={question} client={value} />);
    await user.type(screen.getByRole('textbox', { name: 'Answer' }), '4321');

    await user.click(screen.getByRole('button', { name: 'Roll up question' }));
    expect(screen.queryByRole('textbox', { name: 'Answer' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Roll down question' }));

    expect(screen.getByRole('textbox', { name: 'Answer' })).toHaveValue('4321');
  });

  it('keeps a choose selection through a collapse and expand', async () => {
    const { value } = client();
    render(<QuestionPanel question={chooseQuestion()} client={value} />);
    await userEvent.click(screen.getByRole('radio', { name: 'First' }));

    await userEvent.click(screen.getByRole('button', { name: 'Roll up question' }));
    expect(screen.queryByRole('radio', { name: 'First' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Roll down question' }));

    expect(screen.getByRole('radio', { name: 'First' })).toBeChecked();
  });

  it('shows a replacement question full with its starting focus, and the first question full on return', async () => {
    const user = userEvent.setup();
    const { value } = client();
    const first: PendingQuestionView = { id: 'question-collapse-first', tab: 'build', kind: 'ask', question: 'What port?' };
    const second: PendingQuestionView = { ...first, id: 'question-collapse-second', question: 'What host?' };
    const { container, rerender } = render(<QuestionPanel question={first} client={value} />);
    await user.click(screen.getByRole('button', { name: 'Roll up question' }));
    expect(container.querySelector('.question-panel-form-wrapper')).toHaveStyle({ display: 'none' });

    rerender(<QuestionPanel question={second} client={value} />);

    const rollUp = screen.getByRole('button', { name: 'Roll up question' });
    const nextField = screen.getByRole('textbox', { name: 'Answer' });
    expect(rollUp).toHaveAttribute('aria-expanded', 'true');
    expect(container.querySelector('.question-panel-form-wrapper')).toHaveStyle({ display: 'contents' });
    expect(nextField).toHaveValue('');
    expect(nextField).toHaveFocus();
    expect(rollUp).not.toHaveFocus();

    rerender(<QuestionPanel question={first} client={value} />);

    expect(screen.getByRole('button', { name: 'Roll up question' })).toHaveAttribute('aria-expanded', 'true');
    expect(container.querySelector('.question-panel-form-wrapper')).toHaveStyle({ display: 'contents' });
    expect(screen.getByRole('textbox', { name: 'Answer' })).toBeInTheDocument();
  });

  it('hides a batch title inside the form wrapper while collapsed and shows it again on expand', async () => {
    const { value } = client();
    const { container } = render(<QuestionPanel question={batchView()} client={value} />);
    const wrapper = container.querySelector('.question-panel-form-wrapper')!;
    const title = screen.getByText('Question 1 of 2', { selector: '.modal-title' });

    expect(wrapper).toContainElement(title);
    expect(wrapper).toHaveStyle({ display: 'contents' });

    await userEvent.click(screen.getByRole('button', { name: 'Roll up question' }));

    expect(wrapper).toHaveStyle({ display: 'none' });
    expect(wrapper).toContainElement(title);

    await userEvent.click(screen.getByRole('button', { name: 'Roll down question' }));

    expect(wrapper).toHaveStyle({ display: 'contents' });
    expect(screen.getByText('Question 1 of 2', { selector: '.modal-title' })).toBeInTheDocument();
  });

  it('collapses a fitted panel to a bar at the same width and top, then expands at a resized layer', async () => {
    const observers: ResizeObserverCallback[] = [];
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: ResizeObserverCallback) { observers.push(callback); }
      observe() {}
      disconnect() {}
    });
    try {
      const { value } = client();
      const questionText = 'Pick the release channel that should receive the next build when the pipeline completes and notify the owners again and again and again and again and again';
      const question = chooseQuestion({
        id: 'question-collapse-fit',
        question: questionText,
        choices: [{ label: 'stable' }, { label: 'beta' }],
      });
      const { container } = render(<QuestionPanel question={question} client={value} />);
      const layer = container.querySelector<HTMLElement>('.question-panel-layer')!;
      const panel = container.querySelector<HTMLElement>('.question-panel')!;
      const content = container.querySelector<HTMLElement>('.question-panel-content')!;
      const footer = container.querySelector<HTMLElement>('.question-panel-footer')!;
      const body = container.querySelector<HTMLElement>('.question-panel-body')!;

      Object.defineProperties(layer, {
        clientWidth: { configurable: true, value: 296 },
        clientHeight: { configurable: true, value: 491 },
      });
      Object.defineProperties(content, { offsetHeight: { configurable: true, value: 267 } });
      Object.defineProperties(footer, { offsetHeight: { configurable: true, value: 25 } });
      Object.defineProperties(panel, {
        scrollHeight: { configurable: true, value: 343 },
        offsetHeight: { configurable: true, value: 345 },
      });
      Object.defineProperties(body, {
        scrollHeight: { configurable: true, value: 242 },
        clientHeight: { configurable: true, value: 241 },
      });

      act(() => { observers[0]([], {} as ResizeObserver); });

      expect(panel).toHaveStyle({ width: '216.08px', height: '358.43px', top: '66.285px', overflowY: 'hidden' });
      expect(panel).not.toHaveClass('question-panel--overflow');
      expect(container.querySelector('.question-panel-bar-text')).toBeNull();
      const observerCount = observers.length;

      await userEvent.click(screen.getByRole('button', { name: 'Roll up question' }));

      expect(panel.style.width).toBe('73%');
      expect(panel.style.top).toBe('13.5%');
      expect(panel.style.height).toBe('auto');
      expect(panel).not.toHaveClass('question-panel--overflow');
      expect(panel.style.overflowY).toBe('');
      expect(body.style.overflowY).toBe('');
      expect(observers).toHaveLength(observerCount);
      expect(container.querySelector('.question-panel-layer')).toHaveStyle({ pointerEvents: 'none' });
      expect(panel).toHaveStyle({ pointerEvents: 'auto' });
      expect(container.querySelector('.question-panel-bar-text')?.textContent).toBe(questionText);

      Object.defineProperties(layer, {
        clientWidth: { configurable: true, value: 592 },
        clientHeight: { configurable: true, value: 982 },
      });

      await userEvent.click(screen.getByRole('button', { name: 'Roll down question' }));

      expect(panel).toHaveStyle({ width: '219.04px', height: '363.34px', overflowY: 'hidden' });
      expect(Number(panel.style.top.replace(/px$/, ''))).toBeCloseTo(309.33);
      expect(panel).not.toHaveClass('question-panel--overflow');
      expect(body).toHaveStyle({ overflowY: 'hidden' });
      expect(container.querySelector('.question-panel-bar-text')).toBeNull();
      expect(observers).toHaveLength(observerCount + 1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('collapses the full-body fallback panel to a full-width bar and clears its overflow', async () => {
    const observers: ResizeObserverCallback[] = [];
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: ResizeObserverCallback) { observers.push(callback); }
      observe() {}
      disconnect() {}
    });
    try {
      const { value } = client();
      const question: PendingQuestionView = {
        id: 'question-collapse-overflow', tab: 'build', kind: 'approve',
        question: 'Deploy to prod?', options: ['Yes', 'No', 'Later', 'Never'],
      };
      const { container } = render(<QuestionPanel question={question} client={value} />);
      const layer = container.querySelector<HTMLElement>('.question-panel-layer')!;
      const panel = container.querySelector<HTMLElement>('.question-panel')!;
      const footer = container.querySelector<HTMLElement>('.question-panel-footer')!;
      const body = container.querySelector<HTMLElement>('.question-panel-body')!;

      Object.defineProperties(layer, {
        clientWidth: { configurable: true, value: 400 },
        clientHeight: { configurable: true, value: 200 },
      });
      Object.defineProperties(footer, { offsetHeight: { configurable: true, value: 175 } });
      Object.defineProperties(panel, { scrollHeight: { configurable: true, value: 220 } });

      act(() => { observers[0]([], {} as ResizeObserver); });

      expect(panel).toHaveStyle({ width: '400px', height: '200px', overflowY: 'auto' });
      expect(panel).toHaveClass('question-panel--overflow');

      await userEvent.click(screen.getByRole('button', { name: 'Roll up question' }));

      expect(panel.style.width).toBe('100%');
      expect(panel.style.top).toBe('0%');
      expect(panel.style.height).toBe('auto');
      expect(panel).not.toHaveClass('question-panel--overflow');
      expect(panel.style.overflowY).toBe('');
      expect(body.style.overflowY).toBe('');
      expect(container.querySelector('.question-panel-bar-text')?.textContent).toBe('Deploy to prod?');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('shows the seeded batch step title and question in the collapsed bar only', async () => {
    const { value } = client();
    const { container } = render(
      <QuestionPanel question={batchView({ draft: { step: 1, answers: { release: 'stable' } } })} client={value} />,
    );

    expect(container.querySelector('.question-panel-bar-text')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Roll up question' }));

    expect(container.querySelector('.question-panel-bar-text')?.textContent).toBe('Question 2 of 2 Notes?');

    await userEvent.click(screen.getByRole('button', { name: 'Roll down question' }));

    expect(container.querySelector('.question-panel-bar-text')).toBeNull();
  });

  it('shows the current batch step in the collapsed bar after advancing inside the panel', async () => {
    const { value } = client();
    const { container } = render(<QuestionPanel question={batchView()} client={value} />);

    expect(container.querySelector('.question-panel-bar-text')).toBeNull();

    await userEvent.click(screen.getByRole('radio', { name: 'stable' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await userEvent.click(screen.getByRole('button', { name: 'Roll up question' }));

    expect(container.querySelector('.question-panel-bar-text')?.textContent).toBe('Question 2 of 2 Notes?');

    await userEvent.click(screen.getByRole('button', { name: 'Roll down question' }));

    expect(container.querySelector('.question-panel-bar-text')).toBeNull();
  });

  it('styles the collapsed bar text on one line, pins the header under the overflow class, and keeps the panel relatively positioned', () => {
    const theme = readFileSync('web/src/theme.css', 'utf8');

    expect(theme).toContain('.question-panel {\n  position: relative;');
    expect(theme).toContain('.question-panel-layer {\n  display: flex; align-items: flex-start; justify-content: center;');
    expect(theme).toContain('.question-panel-bar-text {\n  flex: 1 1 auto; min-width: 0;\n  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;\n}');
    expect(theme).toContain('.question-panel-collapse-button {\n  flex-shrink: 0;');
    expect(theme).toContain('.question-panel--overflow .question-panel-header {\n  position: sticky; top: 0; z-index: 1; background: var(--bg-soft);\n}');
    expect(theme).toContain('.question-panel--overflow .question-panel-content { flex: none; }');
    expect(theme).toContain('.question-panel--overflow .question-panel-body { flex: none; }');
  });

  it('collapses by double-clicking the full header row outside the button', async () => {
    const user = userEvent.setup();
    const { value } = client();
    const question: PendingQuestionView = { id: 'question-dblclick-collapse', tab: 'build', kind: 'ask', question: 'What port?' };
    const { container } = render(<QuestionPanel question={question} client={value} />);
    const header = container.querySelector('.question-panel-header')!;

    await user.dblClick(header);

    const rollDown = screen.getByRole('button', { name: 'Roll down question' });
    expect(rollDown).toHaveAttribute('aria-expanded', 'false');
    expect(container.querySelector('.question-panel-form-wrapper')).toHaveStyle({ display: 'none' });
  });

  it('restores by double-clicking the collapsed bar text inside the header row', async () => {
    const user = userEvent.setup();
    const { value } = client();
    const question: PendingQuestionView = { id: 'question-dblclick-restore', tab: 'build', kind: 'ask', question: 'What port?' };
    const { container } = render(<QuestionPanel question={question} client={value} />);
    await user.click(screen.getByRole('button', { name: 'Roll up question' }));
    const header = container.querySelector('.question-panel-header')!;
    const barText = container.querySelector<HTMLElement>('.question-panel-bar-text')!;

    expect(header).toContainElement(barText);
    expect(barText).toHaveTextContent('What port?');
    await user.dblClick(barText);

    expect(screen.getByRole('button', { name: 'Roll up question' })).toHaveAttribute('aria-expanded', 'true');
    expect(container.querySelector('.question-panel-bar-text')).toBeNull();
  });

  it('does nothing on a single click on the full header row outside the button', async () => {
    const user = userEvent.setup();
    const { value } = client();
    const question: PendingQuestionView = { id: 'question-single-full', tab: 'build', kind: 'ask', question: 'What port?' };
    const { container } = render(<QuestionPanel question={question} client={value} />);

    await user.click(container.querySelector('.question-panel-header')!);

    expect(screen.getByRole('button', { name: 'Roll up question' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('textbox', { name: 'Answer' })).toBeInTheDocument();
  });

  it('does nothing on a single click on the collapsed bar outside the button', async () => {
    const user = userEvent.setup();
    const { value } = client();
    const question: PendingQuestionView = { id: 'question-single-collapsed', tab: 'build', kind: 'ask', question: 'What port?' };
    const { container } = render(<QuestionPanel question={question} client={value} />);
    await user.click(screen.getByRole('button', { name: 'Roll up question' }));

    await user.click(container.querySelector('.question-panel-bar-text')!);

    expect(screen.getByRole('button', { name: 'Roll down question' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('textbox', { name: 'Answer' })).toBeNull();
  });

  it('leaves the state unchanged on a double-click on the toggle button from either state', async () => {
    const user = userEvent.setup();
    const { value } = client();
    const question: PendingQuestionView = { id: 'question-dblclick-button', tab: 'build', kind: 'ask', question: 'What port?' };
    render(<QuestionPanel question={question} client={value} />);

    await user.dblClick(screen.getByRole('button', { name: 'Roll up question' }));
    expect(screen.getByRole('button', { name: 'Roll up question' })).toHaveAttribute('aria-expanded', 'true');

    await user.click(screen.getByRole('button', { name: 'Roll up question' }));
    await user.dblClick(screen.getByRole('button', { name: 'Roll down question' }));
    expect(screen.getByRole('button', { name: 'Roll down question' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('ignores a double-click event on the chevron icon inside the button', () => {
    const { value } = client();
    const question: PendingQuestionView = { id: 'question-dblclick-icon', tab: 'build', kind: 'ask', question: 'What port?' };
    render(<QuestionPanel question={question} client={value} />);
    const icon = screen.getByRole('button', { name: 'Roll up question' }).querySelector('svg')!;

    fireEvent.doubleClick(icon);

    expect(screen.getByRole('button', { name: 'Roll up question' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('prevents the default on a press on the row outside the button but not on the button or its chevron icon', async () => {
    const user = userEvent.setup();
    const { value } = client();
    const question: PendingQuestionView = { id: 'question-press-row', tab: 'build', kind: 'ask', question: 'What port?' };
    const { container } = render(<QuestionPanel question={question} client={value} />);
    const header = container.querySelector('.question-panel-header')!;
    const button = screen.getByRole('button', { name: 'Roll up question' });

    expect(fireEvent.mouseDown(header)).toBe(false);
    expect(fireEvent.mouseDown(button)).toBe(true);
    expect(fireEvent.mouseDown(button.querySelector('svg')!)).toBe(true);

    await user.click(button);
    const collapsedButton = screen.getByRole('button', { name: 'Roll down question' });
    expect(fireEvent.mouseDown(container.querySelector('.question-panel-bar-text')!)).toBe(false);
    expect(fireEvent.mouseDown(collapsedButton)).toBe(true);
    expect(fireEvent.mouseDown(collapsedButton.querySelector('svg')!)).toBe(true);
  });

  it('moves focus to the tab behind on collapse and back to the control in use on expand', async () => {
    const { value } = client();
    render(
      <>
        <div data-tab-label="build">
          <textarea aria-label="Terminal"></textarea>
        </div>
        <QuestionPanel question={chooseQuestion()} client={value} />
      </>,
    );
    const second = screen.getByRole('radio', { name: 'Second' });
    second.focus();
    expect(second).toHaveFocus();

    await userEvent.click(screen.getByRole('button', { name: 'Roll up question' }));

    expect(screen.getByRole('textbox', { name: 'Terminal' })).toHaveFocus();

    await userEvent.click(screen.getByRole('button', { name: 'Roll down question' }));

    expect(second).toHaveFocus();
  });

  it('does not restore focus again when a snapshot repeats the question after expanding', async () => {
    const { value } = client();
    const question = chooseQuestion();
    const { rerender } = render(<QuestionPanel question={question} client={value} />);
    const second = screen.getByRole('radio', { name: 'Second' });
    second.focus();

    await userEvent.click(screen.getByRole('button', { name: 'Roll up question' }));
    await userEvent.click(screen.getByRole('button', { name: 'Roll down question' }));
    expect(second).toHaveFocus();

    const rollUp = screen.getByRole('button', { name: 'Roll up question' });
    rollUp.focus();

    rerender(<QuestionPanel question={{ ...question }} client={value} />);

    expect(rollUp).toHaveFocus();
  });

  it('restores the starting focus on expand when the recorded approve control is disabled', async () => {
    const { value } = client();
    const question: PendingQuestionView = {
      id: 'question-expand-disabled-approve', tab: 'build', kind: 'approve', question: 'Deploy to prod?', options: ['Yes', 'No'],
    };
    render(<QuestionPanel question={question} client={value} />);
    const yes = screen.getByRole('button', { name: 'Yes' }) as HTMLButtonElement;
    yes.focus();
    yes.disabled = true;

    await userEvent.click(screen.getByRole('button', { name: 'Roll up question' }));
    expect(screen.getByRole('button', { name: 'Roll down question' })).toHaveFocus();

    await userEvent.click(screen.getByRole('button', { name: 'Roll down question' }));

    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });

  it('restores the starting focus on expand when the recorded choose control is disabled', async () => {
    const { value } = client();
    render(<QuestionPanel question={chooseQuestion({ defaultOption: 'First' })} client={value} />);
    const second = screen.getByRole('radio', { name: 'Second' }) as HTMLInputElement;
    second.focus();
    second.disabled = true;

    await userEvent.click(screen.getByRole('button', { name: 'Roll up question' }));
    await userEvent.click(screen.getByRole('button', { name: 'Roll down question' }));

    expect(screen.getByRole('button', { name: 'Submit' })).toHaveFocus();
  });

  it('restores the panel with Enter and Space on the focused bar button', async () => {
    const user = userEvent.setup();
    const { value } = client();
    const question: PendingQuestionView = { id: 'question-expand-keys', tab: 'build', kind: 'ask', question: 'What port?' };
    render(<QuestionPanel question={question} client={value} />);
    await user.click(screen.getByRole('button', { name: 'Roll up question' }));
    expect(screen.getByRole('button', { name: 'Roll down question' })).toHaveFocus();

    await user.keyboard('{Enter}');

    expect(screen.getByRole('button', { name: 'Roll up question' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('textbox', { name: 'Answer' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Roll up question' }));
    expect(screen.getByRole('button', { name: 'Roll down question' })).toHaveFocus();

    await user.keyboard(' ');

    expect(screen.getByRole('button', { name: 'Roll up question' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('textbox', { name: 'Answer' })).toHaveFocus();
  });

  it('does not intercept Tab or Shift+Tab on the collapsed bar button', async () => {
    const user = userEvent.setup();
    const { value } = client();
    const question: PendingQuestionView = { id: 'question-collapsed-tab', tab: 'build', kind: 'ask', question: 'What port?' };
    render(
      <>
        <button type="button">Before panel</button>
        <QuestionPanel question={question} client={value} />
        <button type="button">After panel</button>
      </>,
    );

    await user.click(screen.getByRole('button', { name: 'Roll up question' }));
    const rollDown = screen.getByRole('button', { name: 'Roll down question' });
    rollDown.focus();
    expect(rollDown).toHaveFocus();
    expect(rollDown).toHaveAttribute('aria-expanded', 'false');

    await user.keyboard('{Tab}');

    expect(screen.getByRole('button', { name: 'After panel' })).toHaveFocus();
    expect(rollDown).toHaveAttribute('aria-expanded', 'false');

    rollDown.focus();
    await user.keyboard('{Shift>}{Tab}{/Shift}');

    expect(screen.getByRole('button', { name: 'Before panel' })).toHaveFocus();
    expect(rollDown).toHaveAttribute('aria-expanded', 'false');
  });

  it('focuses the bar button via focusCancel while collapsed', async () => {
    const { value } = client();
    const question: PendingQuestionView = { id: 'question-focus-cancel-collapsed', tab: 'build', kind: 'ask', question: 'What port?' };
    const ref = createRef<QuestionPanelHandle>();
    render(<QuestionPanel ref={ref} question={question} client={value} />);

    await userEvent.click(screen.getByRole('button', { name: 'Roll up question' }));
    ref.current?.focusCancel();

    expect(screen.getByRole('button', { name: 'Roll down question' })).toHaveFocus();

    await userEvent.click(screen.getByRole('button', { name: 'Roll down question' }));
    ref.current?.focusCancel();

    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });
});
