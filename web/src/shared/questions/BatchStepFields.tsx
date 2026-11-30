import React from 'react';
import type { PendingBatchQuestionView, PendingQuestionView } from '@shared/protocol';
import { CUSTOM_ANSWER_LABEL } from '@shared/shared/question-choice';
import { ChoiceFieldset } from './ChoiceFieldset';
import { PickFieldset } from './PickFieldset';
import type { StepInput } from './batch-steps';
import {
  clearAllPickLabels,
  initialPickSelection,
  isPickSelectAllVisible,
  selectAllPickLabels,
  setPickCustomChecked,
  setPickCustomText,
  togglePickLabel,
} from './pick-selection';

export type { BatchStepInput } from './batch-steps';

type Properties = {
  step: PendingBatchQuestionView;
  index: number;
  total: number;
  input: StepInput;
  hintId?: string;
  customFieldRef?: React.Ref<HTMLInputElement>;
  onInputChange: (input: StepInput) => void;
  onCustomLabelClick?: React.MouseEventHandler<HTMLLabelElement>;
  onCustomKeyUp?: React.KeyboardEventHandler<HTMLInputElement>;
};

export function BatchStepFields({
  step,
  index,
  total,
  input,
  hintId,
  customFieldRef,
  onInputChange,
  onCustomLabelClick,
  onCustomKeyUp,
}: Properties) {
  const legend = (
    <>
      {step.header}
      <span className="pick-question-hint">Question {index + 1} of {total}</span>
    </>
  );
  const legendClassName = 'choice-question-legend';
  const questionText = <div className="question-panel-text">{step.question}</div>;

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
          leading={questionText}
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
          leading={questionText}
          customFieldRef={customFieldRef}
          onSelect={(label) => { onInputChange({ ...choose, selection: label }); }}
          onCustomTextChange={(text) => { onInputChange({ ...choose, selection: CUSTOM_ANSWER_LABEL, customText: text }); }}
          onCustomLabelClick={onCustomLabelClick}
          onCustomKeyUp={onCustomKeyUp}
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
          leading={questionText}
          hintId={hintId}
          max={step.max}
          selectAllVisible={isPickSelectAllVisible(pending)}
          customFieldRef={customFieldRef}
          onToggle={(label) => { onInputChange(togglePickLabel(pick, label)); }}
          onCustomCheckedChange={(checked) => { onInputChange(setPickCustomChecked(pick, checked)); }}
          onCustomTextChange={(text) => { onInputChange(setPickCustomText(pick, text)); }}
          onCustomLabelClick={onCustomLabelClick}
          onCustomKeyUp={onCustomKeyUp}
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
          {questionText}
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
      {controls}
    </div>
  );
}
