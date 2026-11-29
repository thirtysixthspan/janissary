import { describe, expect, it, vi } from 'vitest';
import {
  extractQuestionCommand,
  parseQuestionCommand,
  QUESTION_PRIMER,
  QUESTION_USAGE,
  runQuestionCommand,
} from './question-command.js';
import type { Questions } from './questions.js';

describe('parseQuestionCommand', () => {
  it('parses a quoted free-text question', () => {
    expect(parseQuestionCommand('question ask "What port should I use?"')).toEqual({
      kind: 'ask',
      question: 'What port should I use?',
    });
  });

  it('parses approval options and preserves labels containing spaces', () => {
    expect(parseQuestionCommand('question approve "Deploy now?" Yes No "Not yet"')).toEqual({
      kind: 'approve',
      question: 'Deploy now?',
      options: ['Yes', 'No', 'Not yet'],
    });
  });

  it.each([
    'question',
    'question ask',
    'question ask Too many words',
    'question approve "Deploy now?"',
    'question approve "unterminated Yes No',
  ])('rejects malformed command: %s', (command) => {
    expect(parseQuestionCommand(command)).toEqual({ error: QUESTION_USAGE });
  });
});

describe('question choose parsing', () => {
  it('parses a choose question with and without a default', () => {
    expect(parseQuestionCommand('question choose "Release?" stable beta')).toEqual({
      kind: 'choose',
      question: 'Release?',
      choices: [{ label: 'stable' }, { label: 'beta' }],
    });
    expect(parseQuestionCommand('question choose "Release?" --default stable stable beta')).toEqual({
      kind: 'choose',
      question: 'Release?',
      choices: [{ label: 'stable' }, { label: 'beta' }],
      defaultOption: 'stable',
    });
  });

  it('attaches a description to the option immediately before it', () => {
    expect(parseQuestionCommand('question choose "Release?" stable --description "Stable release" beta')).toEqual({
      kind: 'choose',
      question: 'Release?',
      choices: [{ label: 'stable', description: 'Stable release' }, { label: 'beta' }],
    });
  });

  it('takes a literal label after --option even when it looks like a flag', () => {
    expect(parseQuestionCommand('question choose "Release?" --option --default beta')).toEqual({
      kind: 'choose',
      question: 'Release?',
      choices: [{ label: '--default' }, { label: 'beta' }],
    });
  });

  it('treats a quoted flag as the flag rather than a label', () => {
    expect(parseQuestionCommand('question choose "Release?" "--default" stable stable')).toEqual({
      kind: 'choose',
      question: 'Release?',
      choices: [{ label: 'stable' }],
      defaultOption: 'stable',
    });
  });

  it('rejects an unknown flag with usage', () => {
    expect(parseQuestionCommand('question choose "Release?" --foo stable')).toEqual({ error: QUESTION_USAGE });
  });

  it.each([
    'question choose',
    'question choose "Release?"',
    'question choose "" stable',
    'question choose "Release?" --default',
    'question choose "Release?" stable --default stable',
    'question choose "Release?" --default stable --default stable stable',
    'question choose "Release?" --description "Release text" stable',
    'question choose "Release?" stable --description',
    'question choose "Release?" stable --description one --description two',
    'question choose "Release?" stable --description ""',
    'question choose "Release?" --option',
    'question choose "Release?" stable stable',
    'question choose "Release?" --default --option stable',
  ])('rejects malformed choose command: %s', (command) => {
    expect(parseQuestionCommand(command)).toEqual({ error: QUESTION_USAGE });
  });

  it('retains labels that differ only in case or whitespace', () => {
    expect(parseQuestionCommand('question choose "Release?" Stable stable " stable "')).toEqual({
      kind: 'choose',
      question: 'Release?',
      choices: [{ label: 'Stable' }, { label: 'stable' }, { label: ' stable ' }],
    });
  });

  it('publishes the choose grammar in the usage text', () => {
    expect(QUESTION_USAGE).toContain('       question choose "<question>" [--default <label>] <option> [--description <text>] ...');
  });
});

describe('extractQuestionCommand', () => {
  it('extracts a question command from the final agent reply line', () => {
    expect(extractQuestionCommand([
      'I need the deployment target.',
      'question approve "Where should I deploy?" Staging Production',
    ].join('\n'))).toBe('question approve "Where should I deploy?" Staging Production');
  });

  it('extracts a choose command from the final agent reply line', () => {
    expect(extractQuestionCommand([
      'I need the release channel.',
      'question choose "Release?" --default stable stable beta',
    ].join('\n'))).toBe('question choose "Release?" --default stable stable beta');
  });

  it('ignores question-shaped prose', () => {
    expect(extractQuestionCommand('I have a question about which port to use.')).toBeNull();
  });
});

describe('QUESTION_PRIMER', () => {
  it('teaches the labelled block rule and keeps the no-trailing-command rule', () => {
    expect(QUESTION_PRIMER).toContain('inside a final fenced block whose info string is exactly `janissary`');
    expect(QUESTION_PRIMER).toContain('NO trailing command.');
    expect(QUESTION_PRIMER).not.toContain('own final line');
    expect(QUESTION_PRIMER.split('\n').filter((line) => line === '```janissary')).toHaveLength(3);
    expect(QUESTION_PRIMER).toContain('```janissary\nquestion ask "Is the build green?"\n```');
    expect(QUESTION_PRIMER).toContain('```janissary\nquestion approve "Deploy to production?" yes no\n```');
    expect(QUESTION_PRIMER).toContain('```janissary\nquestion choose "Release?" --default stable stable --description "Stable release" beta\n```');
    expect(QUESTION_PRIMER).toContain('  question choose "<question>" [--default <label>] <option> [--description <text>] ...');
  });
});

describe('runQuestionCommand', () => {
  it('registers a valid command for the issuing tab', async () => {
    const register = vi.fn(async () => 'Production');
    const questions = { register } as unknown as Questions;

    await expect(runQuestionCommand(
      'question approve "Deploy?" Staging Production',
      'build',
      questions,
    )).resolves.toBe('Production');
    expect(register).toHaveBeenCalledWith({
      tab: 'build',
      kind: 'approve',
      question: 'Deploy?',
      options: ['Staging', 'Production'],
    });
  });

  it('returns usage without registering a malformed command', () => {
    const register = vi.fn();
    const questions = { register } as unknown as Questions;

    expect(runQuestionCommand('question approve "Deploy?"', 'build', questions)).toBe(QUESTION_USAGE);
    expect(register).not.toHaveBeenCalled();
  });

  it('registers a parsed choose question with its choices and default', async () => {
    const register = vi.fn(async () => 'stable');
    const questions = { register } as unknown as Questions;

    await expect(runQuestionCommand(
      'question choose "Release?" --default stable stable --description "Stable release" beta',
      'build',
      questions,
    )).resolves.toBe('stable');
    expect(register).toHaveBeenCalledWith({
      tab: 'build',
      kind: 'choose',
      question: 'Release?',
      choices: [{ label: 'stable', description: 'Stable release' }, { label: 'beta' }],
      defaultOption: 'stable',
    });
  });

  it('serializes a list answer from register as compact JSON text', async () => {
    const register = vi.fn(async () => ['Staging', 'Production']);
    const questions = { register } as unknown as Questions;

    await expect(runQuestionCommand(
      'question approve "Deploy?" Staging Production',
      'build',
      questions,
    )).resolves.toBe('["Staging","Production"]');
  });
});
