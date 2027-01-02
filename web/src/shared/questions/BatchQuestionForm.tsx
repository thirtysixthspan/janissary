import React, { useEffect, useRef, useState } from 'react';
import type { PendingBatchView } from '@shared/protocol';
import { BatchStepFields } from './BatchStepFields';
import {
  asPickQuestion,
  assembleBatchAnswer,
  clearAllStepInput,
  hasStepSelection,
  isStepSubmitEnabled,
  seedFormState,
  selectAllStepInput,
  withStepAnswer,
  type StepInput,
} from './batch-steps';
import { formTabStops } from './form-tab-stops';
import { PickActions } from './PickActions';
import { isPickSelectAllVisible } from './pick-selection';

type Properties = {
  batch: PendingBatchView;
  cancelRef?: React.RefObject<HTMLButtonElement | null>;
  collapseRef?: React.RefObject<HTMLButtonElement | null>;
  onDraft: (step: number, answers: Record<string, string | string[]>) => void;
  onAnswer: (answers: Record<string, string | string[]>) => void;
  onCancel: () => void;
  onStepChange?: (step: number) => void;
  onKeyDown?: React.KeyboardEventHandler<HTMLElement>;
};

export function BatchQuestionForm({ batch, cancelRef: externalCancelRef, collapseRef, onDraft, onAnswer, onCancel, onStepChange, onKeyDown }: Properties) {
  const [state, setState] = useState(() => seedFormState(batch));
  const formRef = useRef<HTMLFormElement>(null);
  const advanceRef = useRef<HTMLButtonElement>(null);
  const ownCancelRef = useRef<HTMLButtonElement>(null);
  const cancelRef = externalCancelRef ?? ownCancelRef;
  const customFieldRef = useRef<HTMLInputElement>(null);
  const focusedForRef = useRef<string | null>(null);
  const hintId = React.useId();

  const question = batch.questions[state.step];
  const input = state.inputs[state.step] ?? '';
  const enabled = question ? isStepSubmitEnabled(question, input) : false;
  const isLast = state.step === batch.questions.length - 1;
  const hasSelection = question ? hasStepSelection(question, input) : false;
  const stepKey = question ? `${batch.id}:${question.id}` : '';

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
    const answers = withStepAnswer(state.answers, question, input);
    onDraft(state.step + direction, answers);
    setState({ ...state, step: state.step + direction, answers });
    onStepChange?.(state.step + direction);
  };

  const submit = () => {
    onAnswer(assembleBatchAnswer(batch.questions, state.inputs));
  };

  const onStepKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' || !enabled || event.repeat) return;
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    if (event.target instanceof Element && event.target.closest('button')) return;
    event.preventDefault();
    if (isLast) submit();
    else advance(1);
  };

  const onFormKeyDown: React.KeyboardEventHandler<HTMLElement> = (event) => {
    onKeyDown?.(event);
    if (event.key === 'Enter' && event.repeat) event.preventDefault();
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
      (collapseRef?.current ?? last).focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      (collapseRef?.current ?? first).focus();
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
          {question.kind === 'pick' && (
            <PickActions
              selectAllVisible={isPickSelectAllVisible(asPickQuestion(question))}
              onSelectAll={() => { onInputChange(selectAllStepInput(question, input)); }}
              onClearAll={() => { onInputChange(clearAllStepInput(question, input)); }}
            />
          )}
          <button className="modal-button" type="button" disabled={state.step === 0} onClick={() => { advance(-1); }}>Back</button>
          <button className="modal-button" type="submit" disabled={!enabled} ref={advanceRef}>{isLast ? 'Submit' : 'Next'}</button>
          <button className="modal-button" type="button" ref={cancelRef} onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </form>
  );
}
