import React, { useEffect, useRef, useState } from 'react';
import type { PendingBatchQuestionView, PendingBatchView } from '@shared/protocol';
import type { JanusClient } from '../ws/ws';
import { BatchStepFields } from './BatchStepFields';
import {
  assembleBatchAnswer,
  isStepSubmitEnabled,
  seedStepFromDraft,
  stepAnswer,
  type StepInput,
} from './batch-steps';
import { formTabStops } from './form-tab-stops';

type Properties = {
  batch: PendingBatchView;
  client: JanusClient;
  onCancel: () => void;
  onStepChange?: (step: number) => void;
  onKeyDown?: React.KeyboardEventHandler<HTMLElement>;
};

type FormState = {
  step: number;
  inputs: StepInput[];
  answers: Record<string, string | string[]>;
};

function seedState(batch: PendingBatchView): FormState {
  const draft = batch.draft;
  const step = Math.min(Math.max(draft?.step ?? 0, 0), Math.max(batch.questions.length - 1, 0));
  return {
    step,
    inputs: batch.questions.map((question) => seedStepFromDraft(question, draft ?? { step: 0, answers: {} })),
    answers: { ...draft?.answers },
  };
}

function hasSelectedAnswer(question: PendingBatchQuestionView, input: StepInput): boolean {
  if (question.kind === 'choose') {
    return typeof input !== 'string' && 'selection' in input && input.selection !== '';
  }
  if (question.kind === 'pick') {
    return typeof input !== 'string' && 'checked' in input
      && (input.checked.length > 0 || input.customChecked);
  }
  return false;
}

export function BatchQuestionForm({ batch, client, onCancel, onStepChange, onKeyDown }: Properties) {
  const [state, setState] = useState<FormState>(() => seedState(batch));
  const seededIdRef = useRef(batch.id);
  const formRef = useRef<HTMLFormElement>(null);
  const advanceRef = useRef<HTMLButtonElement>(null);
  const customFieldRef = useRef<HTMLInputElement>(null);
  const focusedForRef = useRef<string | null>(null);
  const hintId = React.useId();

  const question = batch.questions[state.step];
  const input = state.inputs[state.step] ?? '';
  const enabled = question ? isStepSubmitEnabled(question, input) : false;
  const isLast = state.step === batch.questions.length - 1;
  const hasSelection = question ? hasSelectedAnswer(question, input) : false;
  const stepKey = question ? `${batch.id}:${question.id}` : '';

  useEffect(() => {
    if (seededIdRef.current === batch.id) return;
    seededIdRef.current = batch.id;
    setState(seedState(batch));
  }, [batch]);

  useEffect(() => {
    if (!question || focusedForRef.current === stepKey) return;
    focusedForRef.current = stepKey;
    const form = formRef.current;
    if (!form) return;
    if (question.kind === 'ask') {
      form.querySelector<HTMLInputElement>('input[aria-label="Answer"]')?.focus();
    } else if (question.kind === 'approve') {
      form.querySelector<HTMLInputElement>('input[type="radio"]')?.focus();
    } else if (hasSelection && enabled) {
      advanceRef.current?.focus();
    } else {
      const selector = question.kind === 'pick' ? 'input[type="checkbox"]' : 'input[type="radio"]';
      form.querySelector<HTMLInputElement>(selector)?.focus();
    }
  }, [stepKey, question, hasSelection, enabled]);

  if (!question) return null;

  const onInputChange = (value: StepInput) => {
    setState((previous) => ({
      ...previous,
      inputs: previous.inputs.map((item, index) => (index === previous.step ? value : item)),
    }));
  };

  const advance = (direction: -1 | 1) => {
    const answer = enabled ? stepAnswer(question, input) : undefined;
    const answers = answer === undefined
      ? Object.fromEntries(Object.entries(state.answers).filter(([id]) => id !== question.id))
      : { ...state.answers, [question.id]: answer };
    client.send({
      method: 'updateQuestionDraft',
      params: { tab: batch.tab, id: batch.id, step: state.step + direction, answers },
    });
    setState({ ...state, step: state.step + direction, answers });
    onStepChange?.(state.step + direction);
  };

  const submit = () => {
    client.send({
      method: 'answerQuestion',
      params: {
        tab: batch.tab,
        id: batch.id,
        answer: assembleBatchAnswer(batch.questions, state.inputs),
      },
    });
  };

  const onStepKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' || !enabled) return;
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    if (event.target instanceof Element && event.target.closest('button')) return;
    event.preventDefault();
    if (isLast) submit();
    else advance(1);
  };

  const onFormKeyDown: React.KeyboardEventHandler<HTMLElement> = (event) => {
    onKeyDown?.(event);
    if (event.key !== 'Tab') return;
    const form = formRef.current;
    if (!form) return;
    const stops = formTabStops(form);
    if (stops.length === 0) return;
    const first = stops[0];
    const last = stops.at(-1);
    if (!first || !last) return;
    const active = form.ownerDocument.activeElement;
    if (event.shiftKey && (active === first || !form.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <form
      ref={formRef}
      className="question-panel-content"
      data-claims-shift-tab
      onKeyDown={onFormKeyDown}
      onSubmit={(event) => {
        event.preventDefault();
        if (!enabled) return;
        if (isLast) submit();
        else advance(1);
      }}
    >
      <div onKeyDown={onStepKeyDown}>
        <BatchStepFields
          step={question}
          index={state.step}
          total={batch.questions.length}
          input={input}
          hintId={hintId}
          customFieldRef={customFieldRef}
          onInputChange={onInputChange}
          onCustomLabelClick={(event) => { if (event.detail > 0) customFieldRef.current?.focus(); }}
          onCustomKeyUp={(event) => { if (event.key === ' ') customFieldRef.current?.focus(); }}
        />
      </div>
      <div className="question-panel-footer">
        <div className="modal-actions">
          <button className="modal-button" type="button" disabled={state.step === 0} onClick={() => { advance(-1); }}>Back</button>
          <button className="modal-button" type="submit" disabled={!enabled} ref={advanceRef}>{isLast ? 'Submit' : 'Next'}</button>
          <button className="modal-button" type="button" onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </form>
  );
}
