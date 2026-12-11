import { useCallback } from 'react';
import type { JanusClient } from '../ws/ws';

export function useQuestionActions(client: JanusClient) {
  const answer = useCallback((tab: string, id: string, value: string | string[] | null) => {
    client.send({
      method: 'answerQuestion',
      params: { tab, id, answer: value },
    });
  }, [client]);

  const answerBatch = useCallback((tab: string, id: string, batchAnswer: Record<string, string | string[]>) => {
    client.send({
      method: 'answerQuestion',
      params: { tab, id, answer: batchAnswer },
    });
  }, [client]);

  const updateDraft = useCallback((tab: string, id: string, step: number, answers: Record<string, string | string[]>) => {
    client.send({
      method: 'updateQuestionDraft',
      params: { tab, id, step, answers },
    });
  }, [client]);

  return { answer, answerBatch, updateDraft };
}
