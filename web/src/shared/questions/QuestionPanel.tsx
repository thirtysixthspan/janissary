import React, { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react';
import type { PendingBatchView, PendingQuestionView } from '@shared/protocol';
import type { JanusClient } from '../ws/ws';
import { ModalDialog } from '../ModalDialog';
import { BatchQuestionForm } from './BatchQuestionForm';
import { useAnswerButtons } from './useAnswerButtons';
import { ChoiceQuestionForm } from './ChoiceQuestionForm';
import { FreeTextQuestionForm } from './FreeTextQuestionForm';
import { PickQuestionForm } from './PickQuestionForm';
import type { QuestionPanelHandle } from '../tab/handles';
import { useQuestionPanelFit } from './useQuestionPanelFit';

export const QuestionPanel = forwardRef<QuestionPanelHandle, {
  question?: PendingQuestionView;
  batch?: PendingBatchView;
  client: JanusClient;
  onBeforeRemove?: (hadFocus: boolean) => void;
  pane?: 'right';
}>(function QuestionPanel({ question, batch, client, onBeforeRemove, pane }, ref) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const optionCount = (question?.options?.length ?? 0) + 1;
  const options = useAnswerButtons(optionCount);
  const fitKey = batch ? `${batch.id}:${batch.draft?.step ?? 0}` : question?.id ?? '';

  useQuestionPanelFit({ layerRef, panelRef: dialogRef, questionId: fitKey });

  useImperativeHandle(ref, () => ({ focusCancel: () => cancelRef.current?.focus() }), []);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !onBeforeRemove) return;
    // Layout cleanup runs before removing the focused element resets focus to the body.
    return () => { onBeforeRemove(dialog.contains(dialog.ownerDocument.activeElement)); };
  }, [onBeforeRemove]);

  useEffect(() => {
    if (question?.kind === 'approve') cancelRef.current?.focus();
  }, [question?.id, question?.kind]);

  if (!question && !batch) return null;

  const respond = (value: string | string[] | null) => {
    if (!question) return;
    client.send({
      method: 'answerQuestion',
      params: { tab: question.tab, id: question.id, answer: value },
    });
  };

  const cancelBatch = () => {
    if (!batch) return;
    client.send({
      method: 'answerQuestion',
      params: { tab: batch.tab, id: batch.id, answer: null },
    });
  };

  const onCancel = batch ? cancelBatch : () => respond(null);

  const onContentKeyDown: React.KeyboardEventHandler<HTMLElement> = (event) => {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    if (event.key !== 'Escape') return;
    onCancel();
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div
      className="question-panel-layer"
      data-doc-shot="question-panel"
      ref={layerRef}
      style={{ gridColumn: pane === 'right' ? 2 : 1, gridRow: 2, pointerEvents: 'none' }}
    >
      <ModalDialog dialogRef={dialogRef} title={`Question from ${batch?.tab ?? question?.tab ?? ''}`} modal={false} className="question-panel">
        {batch ? (
          <div className="question-panel-content" onKeyDown={onContentKeyDown}>
            <BatchQuestionForm key={batch.id} batch={batch} client={client} onCancel={cancelBatch} />
          </div>
        ) : question ? (
          question.kind === 'choose' ? (
            <ChoiceQuestionForm
              key={question.id}
              question={question}
              onSubmit={(answer) => respond(answer)}
              onCancel={() => respond(null)}
              onKeyDown={onContentKeyDown}
            />
          ) : question.kind === 'pick' ? (
            <PickQuestionForm
              key={question.id}
              question={question.question}
              choices={question.choices}
              defaultOptions={question.defaultOptions}
              max={question.max}
              onSubmit={(answer) => respond(answer)}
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
          )
        ) : null}
      </ModalDialog>
    </div>
  );
});
