import React, { useEffect, useRef, useState } from 'react';
import type { PendingQuestionView } from '@shared/protocol';
import { CUSTOM_ANSWER_LABEL } from '@shared/shared/question/choice';
import { ChoiceFieldset } from './ChoiceFieldset';

type Properties = {
  question: PendingQuestionView;
  cancelRef?: React.RefObject<HTMLButtonElement | null>;
  collapseRef?: React.RefObject<HTMLButtonElement | null>;
  onSubmit: (answer: string) => void;
  onCancel: () => void;
  onKeyDown: React.KeyboardEventHandler<HTMLElement>;
};

export function ChoiceQuestionForm({ question, cancelRef: externalCancelRef, collapseRef, onSubmit, onCancel, onKeyDown }: Properties) {
  const [selection, setSelection] = useState(question.defaultOption);
  const [customText, setCustomText] = useState('');
  const formRef = useRef<HTMLFormElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const ownCancelRef = useRef<HTMLButtonElement>(null);
  const cancelRef = externalCancelRef ?? ownCancelRef;
  const customFieldRef = useRef<HTMLInputElement>(null);
  const focusedForRef = useRef<string | null>(null);

  const answer = selection === CUSTOM_ANSWER_LABEL ? customText.trim() : selection;

  useEffect(() => {
    if (focusedForRef.current === question.id) return;
    focusedForRef.current = question.id;
    if (answer) submitRef.current?.focus();
    else formRef.current?.querySelector<HTMLInputElement>('input[type="radio"]')?.focus();
  }, [question.id, answer]);

  const onRadioKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Tab' && event.shiftKey) {
      event.preventDefault();
      (collapseRef?.current ?? cancelRef.current)?.focus();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  };

  const onCancelKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'Tab' || event.shiftKey) return;
    event.preventDefault();
    if (collapseRef?.current) {
      collapseRef.current.focus();
      return;
    }
    const radios = formRef.current?.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    const checked = formRef.current?.querySelector<HTMLInputElement>('input[type="radio"]:checked');
    (checked ?? radios?.[0])?.focus();
  };

  return (
    <form
      ref={formRef}
      className="question-panel-content choice-question-form"
      data-claims-shift-tab
      onKeyDown={onKeyDown}
      onSubmit={(event) => {
        event.preventDefault();
        if (answer) onSubmit(answer);
      }}
    >
      <div className="question-panel-body">
        <div className="question-panel-text">{question.question}</div>
        <ChoiceFieldset
          name={question.id}
          choices={question.choices}
          selection={selection}
          customText={customText}
          legend={question.question}
          legendClassName="choice-question-legend choice-question-legend--sr-only"
          customFieldRef={customFieldRef}
          onSelect={setSelection}
          onCustomTextChange={(text) => {
            setCustomText(text);
            setSelection(CUSTOM_ANSWER_LABEL);
          }}
          onRadioKeyDown={onRadioKeyDown}
          onCustomLabelClick={(event) => { if (event.detail > 0) customFieldRef.current?.focus(); }}
          onCustomKeyUp={(event) => { if (event.key === ' ') customFieldRef.current?.focus(); }}
        />
      </div>
      <div className="question-panel-footer">
        <div className="modal-actions">
          <button className="modal-button" type="submit" disabled={!answer} ref={submitRef}>Submit</button>
          <button className="modal-button" type="button" ref={cancelRef} onClick={onCancel} onKeyDown={onCancelKeyDown}>Cancel</button>
        </div>
      </div>
    </form>
  );
}
