import React, { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import type { PendingBatchView, PendingQuestionView } from '@shared/protocol';
import type { JanusClient } from '../ws/ws';
import { ModalDialog } from '../ModalDialog';
import { BatchQuestionForm } from './BatchQuestionForm';
import { seedStepIndex } from './batch-steps';
import { useAnswerButtons } from './useAnswerButtons';
import { renderSingleQuestionForm } from './single-question-form';
import type { QuestionPanelHandle } from '../tab/handles';
import { useQuestionActions } from './useQuestionActions';
import { collapsedBarText } from './collapsed-bar-text';
import { QuestionPanelHeader } from './QuestionPanelHeader';
import { useCollapsedQuestion } from './useCollapsedQuestion';
import { useQuestionPanelFit } from './useQuestionPanelFit';
import { useRollAnimation } from './roll-animation';
import {
  collapseQuestionPanel,
  focusQuestionPanelCancel,
  recordFocusedQuestionControl,
  restoreQuestionFocusAfterExpand,
} from './focus-question-tab';

export const QuestionPanel = forwardRef<QuestionPanelHandle, {
  question?: PendingQuestionView | PendingBatchView;
  client: JanusClient;
  onBeforeRemove?: (hadFocus: boolean) => void;
  pane?: 'right';
}>(function QuestionPanel({ question, client, onBeforeRemove, pane }, ref) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const collapseButtonRef = useRef<HTMLButtonElement>(null);
  const { collapsed, collapse, expand } = useCollapsedQuestion(question?.id);
  const dialogRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const formWrapperRef = useRef<HTMLDivElement>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);
  const expandRestoreForRef = useRef<string | null>(null);
  const optionCount = (question && question.kind !== 'batch' ? question.options?.length ?? 0 : 0) + 1;
  const options = useAnswerButtons(optionCount, { collapseRef: collapseButtonRef });
  const { answer, answerBatch, updateDraft } = useQuestionActions(client);
  const [reportedStep, setReportedStep] = useState<{ batchId: string; step: number } | null>(null);
  const reportedBatchStep = question?.kind === 'batch' && reportedStep?.batchId === question.id ? reportedStep.step : undefined;
  const fitKey = question?.kind === 'batch' ? `${question.id}:${reportedBatchStep ?? question.draft?.step ?? 0}` : question?.id ?? '';
  const panelTitle = question?.kind === 'batch'
    ? `Question ${(reportedBatchStep ?? seedStepIndex(question)) + 1} of ${question.questions.length}`
    : undefined;
  useQuestionPanelFit({ layerRef, panelRef: dialogRef, questionId: fitKey, collapsed });
  const recordRollHeight = useRollAnimation(dialogRef, question?.id, collapsed);

  useImperativeHandle(ref, () => ({
    focusCancel: () => focusQuestionPanelCancel(collapsed, cancelRef.current, collapseButtonRef.current),
  }), [collapsed]);

  useLayoutEffect(() => {
    restoreQuestionFocusAfterExpand(
      collapsed,
      expandRestoreForRef,
      formWrapperRef.current,
      lastFocusedRef.current,
      question,
      reportedBatchStep,
      cancelRef.current,
      collapseButtonRef.current,
    );
  }, [collapsed, question, reportedBatchStep]);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !onBeforeRemove) return;
    // Layout cleanup runs before removing the focused element resets focus to the body.
    return () => { onBeforeRemove(dialog.contains(dialog.ownerDocument.activeElement)); };
  }, [onBeforeRemove]);

  useEffect(() => {
    if (question?.kind === 'approve') cancelRef.current?.focus();
  }, [question?.id, question?.kind]);

  useEffect(() => {
    if (question?.kind !== 'batch') setReportedStep(null);
  }, [question?.kind]);

  if (!question) return null;

  const respond = (value: string | string[] | null) => {
    if (!question || question.kind === 'batch') return;
    answer(question.tab, question.id, value);
  };

  const cancelBatch = () => {
    if (question?.kind !== 'batch') return;
    answer(question.tab, question.id, null);
  };

  const onCancel = question.kind === 'batch' ? cancelBatch : () => respond(null);

  const collapsePanel = () => {
    recordRollHeight();
    collapseQuestionPanel(question.tab, collapseButtonRef.current, collapse);
  };

  const expandPanel = () => {
    recordRollHeight();
    expandRestoreForRef.current = question.id;
    expand();
  };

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
      <ModalDialog dialogRef={dialogRef} modal={false} className="question-panel">
        <QuestionPanelHeader
          collapsed={collapsed}
          barText={collapsedBarText(question, question.kind === 'batch' ? (reportedBatchStep ?? seedStepIndex(question)) : undefined)}
          tabLabel={question.tab}
          onToggle={collapsed ? expandPanel : collapsePanel}
          buttonRef={collapseButtonRef}
          cancelRef={cancelRef}
          formWrapperRef={formWrapperRef}
          onContentKeyDown={onContentKeyDown}
        />
        <div
          className="question-panel-form-wrapper"
          ref={formWrapperRef}
          style={{ display: collapsed ? 'none' : 'contents' }}
          onFocus={(event) => recordFocusedQuestionControl(event.target, lastFocusedRef)}
        >
          {panelTitle !== undefined && <div className="modal-title">{panelTitle}</div>}
          {/* The key remounts the batch form for each batch id, so a different batch starts from its own saved draft. */}
          {question.kind === 'batch' ? (
            <BatchQuestionForm
              key={question.id}
              batch={question}
              cancelRef={cancelRef}
              collapseRef={collapseButtonRef}
              onDraft={(step, answers) => updateDraft(question.tab, question.id, step, answers)}
              onAnswer={(answers) => answerBatch(question.tab, question.id, answers)}
              onCancel={cancelBatch}
              onStepChange={(step) => setReportedStep({ batchId: question.id, step })}
              onKeyDown={onContentKeyDown}
            />
          ) : (
            renderSingleQuestionForm(question, { cancelRef, collapseRef: collapseButtonRef, options, optionCount, respond, onContentKeyDown })
          )}
        </div>
      </ModalDialog>
    </div>
  );
});
