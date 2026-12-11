import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { JanusClient } from '../ws/ws';
import { useQuestionActions } from './useQuestionActions';

function makeActions() {
  const send = vi.fn();
  const client = { send } as unknown as JanusClient;
  const { result } = renderHook(() => useQuestionActions(client));
  return { send, result };
}

describe('useQuestionActions', () => {
  it('answer sends a string value as answerQuestion', () => {
    const { send, result } = makeActions();

    result.current.answer('build', 'question-1', 'Yes');

    expect(send).toHaveBeenCalledExactlyOnceWith({
      method: 'answerQuestion',
      params: { tab: 'build', id: 'question-1', answer: 'Yes' },
    });
  });

  it('answer sends null for cancel', () => {
    const { send, result } = makeActions();

    result.current.answer('build', 'question-1', null);

    expect(send).toHaveBeenCalledExactlyOnceWith({
      method: 'answerQuestion',
      params: { tab: 'build', id: 'question-1', answer: null },
    });
  });

  it('answer sends a string list unchanged', () => {
    const { send, result } = makeActions();

    result.current.answer('build', 'question-1', ['Intro', 'Body']);

    expect(send).toHaveBeenCalledExactlyOnceWith({
      method: 'answerQuestion',
      params: { tab: 'build', id: 'question-1', answer: ['Intro', 'Body'] },
    });
  });

  it('answerBatch sends the id-keyed record as answerQuestion', () => {
    const { send, result } = makeActions();

    result.current.answerBatch('release-tab', 'batch-1', { release: 'stable', sections: ['Intro'] });

    expect(send).toHaveBeenCalledExactlyOnceWith({
      method: 'answerQuestion',
      params: { tab: 'release-tab', id: 'batch-1', answer: { release: 'stable', sections: ['Intro'] } },
    });
  });

  it('updateDraft sends updateQuestionDraft with the step and answers', () => {
    const { send, result } = makeActions();

    result.current.updateDraft('release-tab', 'batch-1', 1, { release: 'stable' });

    expect(send).toHaveBeenCalledExactlyOnceWith({
      method: 'updateQuestionDraft',
      params: { tab: 'release-tab', id: 'batch-1', step: 1, answers: { release: 'stable' } },
    });
  });
});
