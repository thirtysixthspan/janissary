import React, { useEffect, useRef, useState } from 'react';
import type { PendingQuestionView } from '@shared/protocol';
import { CUSTOM_ANSWER_LABEL } from '@shared/shared/question-choice';
import {
  clearAllPickLabels,
  initialPickSelection,
  isPickSelectAllVisible,
  isPickSubmitEnabled,
  pickAnswer,
  selectAllPickLabels,
  setPickCustomChecked,
  setPickCustomText,
  togglePickLabel,
} from './pick-selection';

type Properties = {
  question: string;
  choices?: PendingQuestionView['choices'];
  defaultOptions?: string[];
  max?: number;
  onSubmit: (answer: string | string[]) => void;
  onCancel: () => void;
  onKeyDown: React.KeyboardEventHandler<HTMLElement>;
};

export function PickQuestionForm({
  question,
  choices,
  defaultOptions,
  max,
  onSubmit,
  onCancel,
  onKeyDown,
}: Properties) {
  const pending: PendingQuestionView = { id: question, tab: '', kind: 'pick', question, choices, defaultOptions, max };
  const [selection, setSelection] = useState(() => initialPickSelection(pending));
  const formRef = useRef<HTMLFormElement>(null);
  const customFieldRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const focusedForRef = useRef<string | null>(null);
  const hintId = React.useId();
  const submitEnabled = isPickSubmitEnabled(selection, pending);
  const selectAllVisible = isPickSelectAllVisible(pending);
  const hasChecked = selection.checked.length > 0;

  useEffect(() => {
    if (focusedForRef.current === question) return;
    focusedForRef.current = question;
    if (hasChecked) submitRef.current?.focus();
    else formRef.current?.querySelector<HTMLInputElement>('input[type="checkbox"]')?.focus();
  }, [question, hasChecked]);

  const onOptionKeyDown = (event: React.KeyboardEvent<HTMLInputElement>, first: boolean) => {
    if (first && event.key === 'Tab' && event.shiftKey) {
      event.preventDefault();
      cancelRef.current?.focus();
      return;
    }
    if (event.key === 'Enter' && submitEnabled) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  };

  const onCancelKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'Tab' || event.shiftKey) return;
    event.preventDefault();
    formRef.current?.querySelector<HTMLInputElement>('input[type="checkbox"]')?.focus();
  };

  return (
    <form
      ref={formRef}
      className="question-panel-content choice-question-form"
      data-claims-shift-tab
      onKeyDown={onKeyDown}
      onSubmit={(event) => {
        event.preventDefault();
        if (submitEnabled) onSubmit(pickAnswer(selection, pending));
      }}
    >
      <div className="question-panel-body">
        <div className="question-panel-text">{question}</div>
        <fieldset
          className="choice-question-fieldset"
          aria-describedby={max === undefined ? undefined : hintId}
        >
          <legend className="choice-question-legend choice-question-legend--sr-only">{question}</legend>
          {choices?.map((choice, index) => (
            <div className="choice-question-row" key={choice.label}>
              <label className="choice-question-label">
                <input
                  type="checkbox"
                  checked={selection.checked.includes(choice.label)}
                  onChange={() => { setSelection((previous) => togglePickLabel(previous, choice.label)); }}
                  onKeyDown={(event) => { onOptionKeyDown(event, index === 0); }}
                />
                {choice.label}
              </label>
              {choice.description && (
                <div className="choice-question-description">{choice.description}</div>
              )}
            </div>
          ))}
          <div className="choice-question-row">
            <label
              className="choice-question-label"
              onClick={(event) => { if (event.detail > 0) customFieldRef.current?.focus(); }}
            >
              <input
                type="checkbox"
                checked={selection.customChecked}
                onChange={(event) => { setSelection((previous) => setPickCustomChecked(previous, event.target.checked)); }}
                onKeyDown={(event) => { onOptionKeyDown(event, false); }}
                onKeyUp={(event) => { if (event.key === ' ') customFieldRef.current?.focus(); }}
              />
              {CUSTOM_ANSWER_LABEL}
            </label>
            <input
              ref={customFieldRef}
              className="choice-question-custom-field"
              aria-label={CUSTOM_ANSWER_LABEL}
              value={selection.customText}
              onChange={(event) => { setSelection((previous) => setPickCustomText(previous, event.target.value)); }}
            />
          </div>
          {max !== undefined && (
            <div id={hintId} className="pick-question-hint">Choose up to {max}.</div>
          )}
        </fieldset>
        <div className="modal-actions">
          {selectAllVisible && (
            <button
              className="modal-button"
              type="button"
              onClick={() => { setSelection((previous) => selectAllPickLabels(previous, pending)); }}
            >Select all</button>
          )}
          <button
            className="modal-button"
            type="button"
            onClick={() => { setSelection((previous) => clearAllPickLabels(previous)); }}
          >Clear all</button>
        </div>
      </div>
      <div className="question-panel-footer">
        <div className="modal-actions">
          <button className="modal-button" type="submit" disabled={!submitEnabled} ref={submitRef}>Submit</button>
          <button className="modal-button" type="button" ref={cancelRef} onClick={onCancel} onKeyDown={onCancelKeyDown}>Cancel</button>
        </div>
      </div>
    </form>
  );
}
