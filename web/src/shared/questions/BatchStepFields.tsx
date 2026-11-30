import React from 'react';
import type { PendingBatchQuestionView, PendingQuestionView } from '@shared/protocol';
import { CUSTOM_ANSWER_LABEL } from '@shared/shared/question-choice';
import { ChoiceFieldset } from './ChoiceFieldset';
import { PickFieldset } from './PickFieldset';
import {
  clearAllPickLabels,
  initialPickSelection,
  isPickSelectAllVisible,
  selectAllPickLabels,
  setPickCustomChecked,
  setPickCustomText,
  togglePickLabel,
  type PickSelectionState,
} from './pick-selection';

type ChooseInput = { selection: string; customText: string };

export type BatchStepInput = string | ChooseInput | PickSelectionState;

type Properties = {
  step: PendingBatchQuestionView;
  index: number;
  total: number;
  input: BatchStepInput;
  hintId?: string;
  onInputChange: (input: BatchStepInput) => void;
};

export function BatchStepFields({ step, index, total, input, hintId, onInputChange }: Properties) {
  const legend = (
    <>
      {step.header}
      <span className="pick-question-hint">Question {index + 1} of {total}</span>
    </>
  );
  const legendClassName = 'choice-question-legend';

  let controls: React.ReactNode;
  switch (step.kind) {
    case 'approve': {
      controls = (
        <ChoiceFieldset
          name={step.id}
          choices={step.options?.map((label) => ({ label }))}
          selection={typeof input === 'string' ? input : ''}
          legend={legend}
          legendClassName={legendClassName}
          showCustom={false}
          onSelect={onInputChange}
        />
      );
      break;
    }
    case 'choose': {
      const choose = typeof input !== 'string' && 'selection' in input
        ? input
        : { selection: '', customText: '' };
      controls = (
        <ChoiceFieldset
          name={step.id}
          choices={step.choices}
          selection={choose.selection}
          customText={choose.customText}
          legend={legend}
          legendClassName={legendClassName}
          onSelect={(label) => { onInputChange({ ...choose, selection: label }); }}
          onCustomTextChange={(text) => { onInputChange({ ...choose, selection: CUSTOM_ANSWER_LABEL, customText: text }); }}
        />
      );
      break;
    }
    case 'pick': {
      const pending: PendingQuestionView = { ...step, tab: '' };
      const pick = typeof input !== 'string' && 'checked' in input
        ? input
        : initialPickSelection(pending);
      controls = (
        <PickFieldset
          choices={step.choices}
          selection={pick}
          legend={legend}
          legendClassName={legendClassName}
          hintId={hintId}
          max={step.max}
          selectAllVisible={isPickSelectAllVisible(pending)}
          onToggle={(label) => { onInputChange(togglePickLabel(pick, label)); }}
          onCustomCheckedChange={(checked) => { onInputChange(setPickCustomChecked(pick, checked)); }}
          onCustomTextChange={(text) => { onInputChange(setPickCustomText(pick, text)); }}
          onSelectAll={() => { onInputChange(selectAllPickLabels(pick, pending)); }}
          onClearAll={() => { onInputChange(clearAllPickLabels(pick)); }}
        />
      );
      break;
    }
    default: {
      controls = (
        <fieldset className="choice-question-fieldset">
          <legend className={legendClassName}>{legend}</legend>
          <input
            aria-label="Answer"
            value={typeof input === 'string' ? input : ''}
            onChange={(event) => { onInputChange(event.target.value); }}
          />
        </fieldset>
      );
      break;
    }
  }

  return (
    <div className="question-panel-body">
      <div className="question-panel-text">{step.question}</div>
      {controls}
    </div>
  );
}
