import React, { useRef, useState } from 'react';
import { useAnswerButtons } from './useAnswerButtons';

type Properties = {
  cancelRef: React.RefObject<HTMLButtonElement | null>;
  collapseRef?: React.RefObject<HTMLButtonElement | null>;
  onSubmit: (answer: string) => void;
  onCancel: () => void;
};

export function FreeTextQuestionForm({ cancelRef, collapseRef, onSubmit, onCancel }: Properties) {
  const [answer, setAnswer] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const buttons = useAnswerButtons(2, { collapseRef, beforeFirstRef: inputRef });

  return (
    <form
      className="question-panel-form"
      data-claims-shift-tab
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(answer);
      }}
    >
      <input
        ref={inputRef}
        aria-label="Answer"
        value={answer}
        onChange={(event) => setAnswer(event.target.value)}
        onKeyDown={buttons.onFieldKeyDown}
        autoFocus
      />
      <div className="modal-actions" onKeyDown={buttons.onKeyDown}>
        <button className="modal-button" type="submit" ref={buttons.getRef(0)}>Submit</button>
        <button
          className="modal-button"
          type="button"
          ref={(element) => {
            buttons.getRef(1)(element);
            cancelRef.current = element;
          }}
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
