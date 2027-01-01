import React, { useEffect, useRef, useState } from 'react';
import type { PendingQuestionView } from '@shared/protocol';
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
import { PickActions } from './PickActions';
import { PickFieldset } from './PickFieldset';

type Properties = {
  question: string;
  choices?: PendingQuestionView['choices'];
  defaultOptions?: string[];
  max?: number;
  cancelRef?: React.RefObject<HTMLButtonElement | null>;
  collapseRef?: React.RefObject<HTMLButtonElement | null>;
  onSubmit: (answer: string | string[]) => void;
  onCancel: () => void;
  onKeyDown: React.KeyboardEventHandler<HTMLElement>;
};

export function PickQuestionForm({
  question,
  choices,
  defaultOptions,
  max,
  cancelRef: externalCancelRef,
  collapseRef,
  onSubmit,
  onCancel,
  onKeyDown,
}: Properties) {
  const pending: PendingQuestionView = { id: question, tab: '', kind: 'pick', question, choices, defaultOptions, max };
  const [selection, setSelection] = useState(() => initialPickSelection(pending));
  const formRef = useRef<HTMLFormElement>(null);
  const customFieldRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const ownCancelRef = useRef<HTMLButtonElement>(null);
  const cancelRef = externalCancelRef ?? ownCancelRef;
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
      (collapseRef?.current ?? cancelRef.current)?.focus();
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
    if (collapseRef?.current) {
      collapseRef.current.focus();
      return;
    }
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
        <PickFieldset
          choices={choices}
          selection={selection}
          legend={question}
          legendClassName="choice-question-legend choice-question-legend--sr-only"
          hintId={hintId}
          max={max}
          customFieldRef={customFieldRef}
          onToggle={(label) => { setSelection((previous) => togglePickLabel(previous, label)); }}
          onCustomCheckedChange={(checked) => { setSelection((previous) => setPickCustomChecked(previous, checked)); }}
          onCustomTextChange={(text) => { setSelection((previous) => setPickCustomText(previous, text)); }}
          onOptionKeyDown={onOptionKeyDown}
          onCustomLabelClick={(event) => { if (event.detail > 0) customFieldRef.current?.focus(); }}
          onCustomKeyUp={(event) => { if (event.key === ' ') customFieldRef.current?.focus(); }}
        />
      </div>
      <div className="question-panel-footer">
        <div className="modal-actions">
          <PickActions
            selectAllVisible={selectAllVisible}
            onSelectAll={() => { setSelection((previous) => selectAllPickLabels(previous, pending)); }}
            onClearAll={() => { setSelection((previous) => clearAllPickLabels(previous)); }}
          />
          <button className="modal-button" type="submit" disabled={!submitEnabled} ref={submitRef}>Submit</button>
          <button className="modal-button" type="button" ref={cancelRef} onClick={onCancel} onKeyDown={onCancelKeyDown}>Cancel</button>
        </div>
      </div>
    </form>
  );
}
