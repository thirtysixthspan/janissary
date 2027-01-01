import React from 'react';
import type { PendingQuestionView } from '@shared/protocol';
import { ChoiceQuestionForm } from './ChoiceQuestionForm';
import { FreeTextQuestionForm } from './FreeTextQuestionForm';
import { PickQuestionForm } from './PickQuestionForm';
import type { useAnswerButtons } from './useAnswerButtons';

export function renderSingleQuestionForm(question: PendingQuestionView, { cancelRef, collapseRef, options, optionCount, respond, onContentKeyDown }: {
  cancelRef: React.RefObject<HTMLButtonElement | null>;
  collapseRef: React.RefObject<HTMLButtonElement | null>;
  options: ReturnType<typeof useAnswerButtons>;
  optionCount: number;
  respond: (value: string | string[] | null) => void;
  onContentKeyDown: React.KeyboardEventHandler<HTMLElement>;
}) {
  return question.kind === 'choose' ? (
    <ChoiceQuestionForm
      key={question.id}
      question={question}
      cancelRef={cancelRef}
      collapseRef={collapseRef}
      onSubmit={respond}
      onCancel={() => respond(null)}
      onKeyDown={onContentKeyDown}
    />
  ) : question.kind === 'pick' ? (
    <PickQuestionForm
      key={question.id}
      question={question.question}
      cancelRef={cancelRef}
      collapseRef={collapseRef}
      choices={question.choices}
      defaultOptions={question.defaultOptions}
      max={question.max}
      onSubmit={respond}
      onCancel={() => respond(null)}
      onKeyDown={onContentKeyDown}
    />
  ) : (
    <div className="question-panel-content" onKeyDown={onContentKeyDown}>
      <div className="question-panel-body">
        <div className="question-panel-text">{question.question}</div>
      </div>
      <div className="question-panel-footer">
        {question.kind === 'ask' ? (
          <FreeTextQuestionForm
            key={question.id}
            cancelRef={cancelRef}
            collapseRef={collapseRef}
            onSubmit={respond}
            onCancel={() => respond(null)}
          />
        ) : (
          <div className="question-panel-options" data-claims-shift-tab onKeyDown={options.onKeyDown}>
            {question.options?.map((option, i) => (
              <button className="modal-button" type="button" key={option} ref={options.getRef(i)} onClick={() => respond(option)}>
                {option}
              </button>
            ))}
            <button className="modal-button" type="button" ref={(el) => { options.getRef(optionCount - 1)(el); cancelRef.current = el; }} onClick={() => respond(null)}>Cancel</button>
          </div>
        )}
      </div>
    </div>
  );
}
