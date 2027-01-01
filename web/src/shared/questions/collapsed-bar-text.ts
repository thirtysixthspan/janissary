import type { PendingBatchView, PendingQuestionView } from '@shared/protocol';

export function collapsedBarText(
  question: PendingQuestionView | PendingBatchView,
  stepIndex?: number,
): string {
  if (question.kind !== 'batch') return question.question.replaceAll(/[\r\n]+/g, ' ');
  const title = `Question ${(stepIndex ?? 0) + 1} of ${question.questions.length}`;
  const step = question.questions[stepIndex ?? 0];
  return step ? `${title} ${step.question.replaceAll(/[\r\n]+/g, ' ')}` : title;
}
