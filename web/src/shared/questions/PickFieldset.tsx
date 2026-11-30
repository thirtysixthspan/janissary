import React from 'react';
import type { PendingQuestionView } from '@shared/protocol';
import { CUSTOM_ANSWER_LABEL } from '@shared/shared/question-choice';
import type { PickSelectionState } from './pick-selection';

type Properties = {
  choices?: PendingQuestionView['choices'];
  selection: PickSelectionState;
  legend: React.ReactNode;
  legendClassName: string;
  leading?: React.ReactNode;
  hintId?: string;
  max?: number;
  selectAllVisible: boolean;
  customFieldRef?: React.Ref<HTMLInputElement>;
  onToggle: (label: string) => void;
  onCustomCheckedChange: (checked: boolean) => void;
  onCustomTextChange: (text: string) => void;
  onSelectAll: () => void;
  onClearAll: () => void;
  onOptionKeyDown?: (event: React.KeyboardEvent<HTMLInputElement>, first: boolean) => void;
  onCustomLabelClick?: React.MouseEventHandler<HTMLLabelElement>;
  onCustomKeyUp?: React.KeyboardEventHandler<HTMLInputElement>;
};

export function PickFieldset({
  choices,
  selection,
  legend,
  legendClassName,
  leading,
  hintId,
  max,
  selectAllVisible,
  customFieldRef,
  onToggle,
  onCustomCheckedChange,
  onCustomTextChange,
  onSelectAll,
  onClearAll,
  onOptionKeyDown,
  onCustomLabelClick,
  onCustomKeyUp,
}: Properties) {
  return (
    <>
      <fieldset
        className="choice-question-fieldset"
        aria-describedby={max === undefined || hintId === undefined ? undefined : hintId}
      >
        <legend className={legendClassName}>{legend}</legend>
        {leading}
        {choices?.map((choice, index) => (
          <div className="choice-question-row" key={choice.label}>
            <label className="choice-question-label">
              <input
                type="checkbox"
                checked={selection.checked.includes(choice.label)}
                onChange={() => { onToggle(choice.label); }}
                onKeyDown={(event) => { onOptionKeyDown?.(event, index === 0); }}
              />
              {choice.label}
            </label>
            {choice.description && (
              <div className="choice-question-description">{choice.description}</div>
            )}
          </div>
        ))}
        <div className="choice-question-row">
          <label className="choice-question-label" onClick={onCustomLabelClick}>
            <input
              type="checkbox"
              checked={selection.customChecked}
              onChange={(event) => { onCustomCheckedChange(event.target.checked); }}
              onKeyDown={(event) => { onOptionKeyDown?.(event, false); }}
              onKeyUp={onCustomKeyUp}
            />
            {CUSTOM_ANSWER_LABEL}
          </label>
          <input
            ref={customFieldRef}
            className="choice-question-custom-field"
            aria-label={CUSTOM_ANSWER_LABEL}
            value={selection.customText}
            onChange={(event) => { onCustomTextChange(event.target.value); }}
          />
        </div>
        {max !== undefined && (
          <div id={hintId} className="pick-question-hint">Choose up to {max}.</div>
        )}
      </fieldset>
      <div className="modal-actions">
        {selectAllVisible && (
          <button className="modal-button" type="button" onClick={onSelectAll}>Select all</button>
        )}
        <button className="modal-button" type="button" onClick={onClearAll}>Clear all</button>
      </div>
    </>
  );
}
