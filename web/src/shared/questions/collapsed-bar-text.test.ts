import { describe, expect, it } from 'vitest';
import type { PendingBatchView, PendingQuestionView } from '@shared/protocol';
import { collapsedBarText } from './collapsed-bar-text';

function batchView(stepIndexQuestion = 'Notes?'): PendingBatchView {
  return {
    kind: 'batch',
    id: 'batch-1',
    tab: 'release',
    questions: [
      {
        id: 'release', kind: 'choose', question: 'Channel?',
        choices: [{ label: 'stable' }, { label: 'beta' }],
      },
      { id: 'notes', kind: 'ask', question: stepIndexQuestion },
    ],
  };
}

describe('collapsedBarText', () => {
  it('returns the question text for a single question', () => {
    const question: PendingQuestionView = { id: 'question-1', tab: 'build', kind: 'ask', question: 'What port?' };

    expect(collapsedBarText(question)).toBe('What port?');
  });

  it('returns the step title plus that step question for a batch', () => {
    expect(collapsedBarText(batchView(), 1)).toBe('Question 2 of 2 Notes?');
    expect(collapsedBarText(batchView(), 0)).toBe('Question 1 of 2 Channel?');
  });

  it('turns each run of line breaks into a single space', () => {
    const question: PendingQuestionView = {
      id: 'question-2', tab: 'build', kind: 'ask', question: 'First line\n\nSecond\r\nThird',
    };

    expect(collapsedBarText(question)).toBe('First line Second Third');
  });

  it('returns the step title alone when the batch step does not exist', () => {
    expect(collapsedBarText(batchView(), 5)).toBe('Question 6 of 2');
  });
});
