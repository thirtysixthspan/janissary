import React from 'react';
import type { PendingQuestionView } from '@shared/protocol';
import { CUSTOM_ANSWER_LABEL } from '@shared/shared/question-choice';

type Properties = {
  name: string;
  choices?: PendingQuestionView['choices'];
  selection?: string;
  customText?: string;
  legend: React.ReactNode;
  legendClassName: string;
  leading?: React.ReactNode;
  showCustom?: boolean;
  customFieldRef?: React.Ref<HTMLInputElement>;
  onSelect: (label: string) => void;
  onCustomTextChange?: (text: string) => void;
  onRadioKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
  onCustomLabelClick?: React.MouseEventHandler<HTMLLabelElement>;
  onCustomKeyUp?: React.KeyboardEventHandler<HTMLInputElement>;
};

export function ChoiceFieldset({
  name,
  choices,
  selection,
  customText,
  legend,
  legendClassName,
  leading,
  showCustom = true,
  customFieldRef,
  onSelect,
  onCustomTextChange,
  onRadioKeyDown,
  onCustomLabelClick,
  onCustomKeyUp,
}: Properties) {
  return (
    <fieldset className="choice-question-fieldset">
      <legend className={legendClassName}>{legend}</legend>
      {leading}
      {choices?.map((choice) => (
        <div className="choice-question-row" key={choice.label}>
          <label className="choice-question-label">
            <input
              type="radio"
              name={name}
              value={choice.label}
              checked={selection === choice.label}
              onChange={() => { onSelect(choice.label); }}
              onKeyDown={onRadioKeyDown}
            />
            {choice.label}
          </label>
          {choice.description && (
            <div className="choice-question-description">{choice.description}</div>
          )}
        </div>
      ))}
      {showCustom && (
        <div className="choice-question-row">
          <label className="choice-question-label" onClick={onCustomLabelClick}>
            <input
              type="radio"
              name={name}
              value={CUSTOM_ANSWER_LABEL}
              checked={selection === CUSTOM_ANSWER_LABEL}
              onChange={() => { onSelect(CUSTOM_ANSWER_LABEL); }}
              onKeyDown={onRadioKeyDown}
              onKeyUp={onCustomKeyUp}
            />
            {CUSTOM_ANSWER_LABEL}
          </label>
          <input
            ref={customFieldRef}
            className="choice-question-custom-field"
            aria-label={CUSTOM_ANSWER_LABEL}
            value={customText ?? ''}
            onChange={(event) => { onCustomTextChange?.(event.target.value); }}
          />
        </div>
      )}
    </fieldset>
  );
}
