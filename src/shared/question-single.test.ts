import { describe, expect, it } from 'vitest';
import { parseQuestionCommand } from '../question-command.js';
import { dispatchQuestionTokens, QUESTION_USAGE } from './question-single.js';

describe('dispatchQuestionTokens', () => {
  const cases: Array<[string, string[], string]> = [
    ['ask', ['question', 'ask', 'What port?'], 'question ask "What port?"'],
    ['approve', ['question', 'approve', 'Deploy now?', 'Yes', 'No'], 'question approve "Deploy now?" Yes No'],
    ['choose', ['question', 'choose', 'Release?', 'stable', 'beta'], 'question choose "Release?" stable beta'],
    ['pick', ['question', 'pick', 'Which sections?', 'Intro', 'Body'], 'question pick "Which sections?" Intro Body'],
  ];

  it.each(cases)('dispatches a %s slice exactly as the command entry does', (_kind, tokens, command) => {
    expect(dispatchQuestionTokens(tokens)).toEqual(parseQuestionCommand(command));
  });

  it('returns the shared usage text for a malformed slice', () => {
    expect(dispatchQuestionTokens(['question', 'pick', 'Q', '--foo', 'a'])).toEqual({ error: QUESTION_USAGE });
  });
});

describe('QUESTION_USAGE', () => {
  it('is owned by this module and opens with the single-question grammar', () => {
    expect(QUESTION_USAGE.split('\n', 1)[0]).toBe('Usage: question ask "<question>"');
  });
});
