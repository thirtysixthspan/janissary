import { describe, expect, it, vi } from 'vitest';
import { parseQuestionBatchCommand } from './question-batch-command.js';
import { parseQuestionCommand, runQuestionCommand } from './question-command.js';
import type { Questions } from './questions.js';
import { QUESTION_USAGE } from './shared/question-single.js';

describe('parseQuestionBatchCommand', () => {
  it('parses the two-segment example through the command parser', () => {
    expect(parseQuestionCommand(
      'question batch --id release --header Release choose "Release?" stable beta --id notes --header Notes ask "Notes?"',
    )).toEqual({
      kind: 'batch',
      questions: [
        {
          id: 'release',
          header: 'Release',
          kind: 'choose',
          question: 'Release?',
          choices: [{ label: 'stable' }, { label: 'beta' }],
        },
        { id: 'notes', header: 'Notes', kind: 'ask', question: 'Notes?' },
      ],
    });
  });

  it('keeps an escaped --id option label inside a batch segment', () => {
    expect(parseQuestionCommand(
      'question batch --id a --header A choose "Q" --option --id stable',
    )).toEqual({
      kind: 'batch',
      questions: [{
        id: 'a', header: 'A', kind: 'choose', question: 'Q',
        choices: [{ label: '--id' }, { label: 'stable' }],
      }],
    });
  });

  it('keeps a --id description value inside a batch segment', () => {
    expect(parseQuestionCommand(
      'question batch --id a --header A choose "Q" stable --description --id',
    )).toEqual({
      kind: 'batch',
      questions: [{
        id: 'a', header: 'A', kind: 'choose', question: 'Q',
        choices: [{ label: 'stable', description: '--id' }],
      }],
    });
  });

  it('keeps a --id default label inside a batch segment', () => {
    expect(parseQuestionCommand(
      'question batch --id a --header A choose "Q" --default --id --option --id',
    )).toEqual({
      kind: 'batch',
      questions: [{
        id: 'a', header: 'A', kind: 'choose', question: 'Q',
        choices: [{ label: '--id' }],
        defaultOption: '--id',
      }],
    });
  });

  it('starts a new segment at an unescaped --id next to an escaped label', () => {
    expect(parseQuestionCommand(
      'question batch --id a --header A choose "Q" --option --id --id b --header B ask "R"',
    )).toEqual({
      kind: 'batch',
      questions: [
        { id: 'a', header: 'A', kind: 'choose', question: 'Q', choices: [{ label: '--id' }] },
        { id: 'b', header: 'B', kind: 'ask', question: 'R' },
      ],
    });
  });

  it.each(['--option', '--max', '--description', '--default'])(
    'starts the next segment after a question quoted as %s',
    (flag) => {
      expect(parseQuestionCommand(
        `question batch --id a --header A ask "${flag}" --id b --header B ask "R"`,
      )).toEqual({
        kind: 'batch',
        questions: [
          { id: 'a', header: 'A', kind: 'ask', question: flag },
          { id: 'b', header: 'B', kind: 'ask', question: 'R' },
        ],
      });
    },
  );

  it.each(['--option', '--max', '--description', '--default'])(
    'starts the next segment after an approve option labelled %s',
    (flag) => {
      expect(parseQuestionCommand(
        `question batch --id a --header A approve "Q" ${flag} --id b --header B ask "R"`,
      )).toEqual({
        kind: 'batch',
        questions: [
          { id: 'a', header: 'A', kind: 'approve', question: 'Q', options: [flag] },
          { id: 'b', header: 'B', kind: 'ask', question: 'R' },
        ],
      });
    },
  );

  it('keeps an escaped --id prefill inside an ask segment and starts the next segment', () => {
    expect(parseQuestionCommand(
      'question batch --id a --header A ask "Q" --default --id --id b --header B ask "R"',
    )).toEqual({
      kind: 'batch',
      questions: [
        { id: 'a', header: 'A', kind: 'ask', question: 'Q', defaultOption: '--id' },
        { id: 'b', header: 'B', kind: 'ask', question: 'R' },
      ],
    });
  });

  it('parses the same tokens through the pure batch parser', () => {
    expect(parseQuestionBatchCommand([
      'question', 'batch', '--id', 'a', '--header', 'A', 'ask', 'Q',
    ])).toEqual({
      kind: 'batch',
      questions: [{ id: 'a', header: 'A', kind: 'ask', question: 'Q' }],
    });
  });

  it('moves an ask --default text into the step prefill', () => {
    expect(parseQuestionCommand(
      'question batch --id notes --header Notes ask "Notes?" --default "Draft notes"',
    )).toEqual({
      kind: 'batch',
      questions: [
        { id: 'notes', header: 'Notes', kind: 'ask', question: 'Notes?', defaultOption: 'Draft notes' },
      ],
    });
  });

  it('parses a pick segment with a cap and a default', () => {
    expect(parseQuestionCommand(
      'question batch --id sections --header Sections pick "Which sections?" --max 2 --default Intro Intro Body',
    )).toEqual({
      kind: 'batch',
      questions: [{
        id: 'sections',
        header: 'Sections',
        kind: 'pick',
        question: 'Which sections?',
        choices: [{ label: 'Intro' }, { label: 'Body' }],
        defaultOptions: ['Intro'],
        max: 2,
      }],
    });
  });

  it('parses an approve segment with its options', () => {
    expect(parseQuestionCommand(
      'question batch --id deploy --header Deploy approve "Deploy now?" Staging Production',
    )).toEqual({
      kind: 'batch',
      questions: [{
        id: 'deploy',
        header: 'Deploy',
        kind: 'approve',
        question: 'Deploy now?',
        options: ['Staging', 'Production'],
      }],
    });
  });

  it('accepts a header of exactly twelve code points', () => {
    expect(parseQuestionCommand('question batch --id a --header xxxxxxxxxxxx ask "Q"')).toEqual({
      kind: 'batch',
      questions: [{ id: 'a', header: 'xxxxxxxxxxxx', kind: 'ask', question: 'Q' }],
    });
  });

  it.each([
    'question batch',
    'question batch ask "Q"',
    'question batch --option stable --id a --header A ask "Q"',
    'question batch --id a ask "Q"',
    'question batch --id a --header A',
    'question batch --id "" --header A ask "Q"',
    'question batch --id a --header A ask "Q" --id a --header B ask "R"',
    'question batch --id a --header "" ask "Q"',
    'question batch --id a --header "xxxxxxxxxxxxx" ask "Q"',
    'question batch --id a --header "😀xxxxxxxxxxxx" ask "Q"',
    'question batch --id a --header A choose "Q" ""',
    'question batch --id a --header A frobnicate "Q"',
    'question batch --id a --header A ask "Q" --default',
    'question batch --id a --header A pick "Q" --max 0 x y',
    'question batch --id a --header A ask "Q" --id b --header B choose "R" ""',
    'question batch --id a --header A ask "Q" --option --id b --header B ask "R"',
  ])('returns the shared usage text for a malformed batch: %s', (command) => {
    expect(parseQuestionCommand(command)).toEqual({ error: QUESTION_USAGE });
  });
});

describe('value-flag escape per kind', () => {
  const approveThenAsk = (flag: string) => ({
    kind: 'batch',
    questions: [
      { id: 'a', header: 'A', kind: 'approve', question: 'Q', options: [flag] },
      { id: 'b', header: 'B', kind: 'ask', question: 'R' },
    ],
  });
  const rows = [
    {
      kind: 'choose', flag: '--option', tail: 'choose "Q" --option --id --option stable',
      expected: { kind: 'batch', questions: [{ id: 'a', header: 'A', kind: 'choose', question: 'Q', choices: [{ label: '--id' }, { label: 'stable' }] }] },
    },
    {
      kind: 'choose', flag: '--description', tail: 'choose "Q" stable --description --id',
      expected: { kind: 'batch', questions: [{ id: 'a', header: 'A', kind: 'choose', question: 'Q', choices: [{ label: 'stable', description: '--id' }] }] },
    },
    {
      kind: 'choose', flag: '--default', tail: 'choose "Q" --default --id --option --id',
      expected: { kind: 'batch', questions: [{ id: 'a', header: 'A', kind: 'choose', question: 'Q', choices: [{ label: '--id' }], defaultOption: '--id' }] },
    },
    {
      kind: 'choose', flag: '--max', tail: 'choose "Q" --max --id b --header B ask "R"',
      expected: { error: QUESTION_USAGE },
    },
    {
      kind: 'pick', flag: '--option', tail: 'pick "Q" --option --id --option stable',
      expected: { kind: 'batch', questions: [{ id: 'a', header: 'A', kind: 'pick', question: 'Q', choices: [{ label: '--id' }, { label: 'stable' }] }] },
    },
    {
      kind: 'pick', flag: '--description', tail: 'pick "Q" stable --description --id',
      expected: { kind: 'batch', questions: [{ id: 'a', header: 'A', kind: 'pick', question: 'Q', choices: [{ label: 'stable', description: '--id' }] }] },
    },
    {
      kind: 'pick', flag: '--default', tail: 'pick "Q" --default --id --option --id',
      expected: { kind: 'batch', questions: [{ id: 'a', header: 'A', kind: 'pick', question: 'Q', choices: [{ label: '--id' }], defaultOptions: ['--id'] }] },
    },
    {
      kind: 'pick', flag: '--max', tail: 'pick "Q" --max --id b --header B ask "R"',
      expected: { error: QUESTION_USAGE },
    },
    {
      kind: 'ask', flag: '--default', tail: 'ask "Q" --default --id --id b --header B ask "R"',
      expected: {
        kind: 'batch',
        questions: [
          { id: 'a', header: 'A', kind: 'ask', question: 'Q', defaultOption: '--id' },
          { id: 'b', header: 'B', kind: 'ask', question: 'R' },
        ],
      },
    },
    { kind: 'ask', flag: '--option', tail: 'ask "Q" --option --id b --header B ask "R"', expected: { error: QUESTION_USAGE } },
    { kind: 'ask', flag: '--description', tail: 'ask "Q" --description --id b --header B ask "R"', expected: { error: QUESTION_USAGE } },
    { kind: 'ask', flag: '--max', tail: 'ask "Q" --max --id b --header B ask "R"', expected: { error: QUESTION_USAGE } },
    { kind: 'approve', flag: '--option', tail: 'approve "Q" --option --id b --header B ask "R"', expected: approveThenAsk('--option') },
    { kind: 'approve', flag: '--description', tail: 'approve "Q" --description --id b --header B ask "R"', expected: approveThenAsk('--description') },
    { kind: 'approve', flag: '--default', tail: 'approve "Q" --default --id b --header B ask "R"', expected: approveThenAsk('--default') },
    { kind: 'approve', flag: '--max', tail: 'approve "Q" --max --id b --header B ask "R"', expected: approveThenAsk('--max') },
  ];

  it.each(rows)('$kind $flag: an unescaped --id after the flag follows the kind grammar', ({ tail, expected }) => {
    expect(parseQuestionCommand(`question batch --id a --header A ${tail}`)).toEqual(expected);
  });
});

describe('runQuestionCommand for a batch', () => {
  it('registers one batch and formats its answer through the shared formatter', async () => {
    const register = vi.fn(async () => ({ release: 'stable', notes: 'Draft' }));
    const questions = { register } as unknown as Questions;

    await expect(runQuestionCommand(
      'question batch --id release --header Release choose "Release?" stable beta --id notes --header Notes ask "Notes?"',
      'build',
      questions,
    )).resolves.toBe('{"release":"stable","notes":"Draft"}');
    expect(register).toHaveBeenCalledWith({
      tab: 'build',
      kind: 'batch',
      questions: [
        {
          id: 'release',
          header: 'Release',
          kind: 'choose',
          question: 'Release?',
          choices: [{ label: 'stable' }, { label: 'beta' }],
        },
        { id: 'notes', header: 'Notes', kind: 'ask', question: 'Notes?' },
      ],
    });
  });

  it('returns usage without registering a malformed batch', () => {
    const register = vi.fn();
    const questions = { register } as unknown as Questions;

    expect(runQuestionCommand('question batch --id a --header A choose "Q" ""', 'build', questions)).toBe(QUESTION_USAGE);
    expect(register).not.toHaveBeenCalled();
  });
});
