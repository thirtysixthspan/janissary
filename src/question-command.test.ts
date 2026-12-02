import { describe, expect, it, vi } from 'vitest';
import {
  extractQuestionCommand,
  isQuestionCommandLine,
  parseQuestionCommand,
  QUESTION_PRIMER,
  runQuestionCommand,
} from './question-command.js';
import type { Questions } from './questions.js';
import { QUESTION_USAGE } from './shared/question-single.js';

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

  it('unescapes quotes and backslashes inside a double-quoted question', () => {
    expect(parseQuestionCommand(String.raw`question ask "say \"hi\" and \\ bye"`)).toEqual({
      kind: 'ask',
      question: String.raw`say "hi" and \ bye`,
    });
  });

  it('refuses a question whose quote is never closed', () => {
    expect(parseQuestionCommand('question ask "unclosed')).toEqual({ error: QUESTION_USAGE });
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

describe('question pick parsing', () => {
  it('parses a pick question with no flags', () => {
    expect(parseQuestionCommand('question pick "Which sections?" Intro Body')).toEqual({
      kind: 'pick',
      question: 'Which sections?',
      choices: [{ label: 'Intro' }, { label: 'Body' }],
    });
  });

  it('parses a cap, repeated defaults, and descriptions in declaration order', () => {
    expect(parseQuestionCommand(
      'question pick "Which sections?" --max 2 --default Intro --default Body Intro --description "Opening text" Body Conclusion',
    )).toEqual({
      kind: 'pick',
      question: 'Which sections?',
      choices: [{ label: 'Intro', description: 'Opening text' }, { label: 'Body' }, { label: 'Conclusion' }],
      defaultOptions: ['Intro', 'Body'],
      max: 2,
    });
  });

  it('accepts a cap above the option count', () => {
    expect(parseQuestionCommand('question pick "Q" --max 5 a b')).toEqual({
      kind: 'pick',
      question: 'Q',
      choices: [{ label: 'a' }, { label: 'b' }],
      max: 5,
    });
  });

  it('takes a literal label after --option even when it looks like a flag', () => {
    expect(parseQuestionCommand('question pick "Flags?" --option --verbose fast')).toEqual({
      kind: 'pick',
      question: 'Flags?',
      choices: [{ label: '--verbose' }, { label: 'fast' }],
    });
  });

  it('matches leading flags case-insensitively', () => {
    expect(parseQuestionCommand('question pick "Q" --MAX 2 --DEFAULT a a b')).toEqual({
      kind: 'pick',
      question: 'Q',
      choices: [{ label: 'a' }, { label: 'b' }],
      defaultOptions: ['a'],
      max: 2,
    });
  });

  it.each([
    'question pick',
    'question pick "" a',
    'question pick "Q"',
    'question pick "Q" ""',
    'question pick "Q" a a',
    'question pick "Q" "Type your own answer" a',
    'question pick "Q" --foo a',
    'question pick "Q" a --max 2',
    'question pick "Q" a --default a',
    'question pick "Q" --max 1.5 a b',
    'question pick "Q" --max 0 a b',
    'question pick "Q" --max 2 --max 3 a b',
    'question pick "Q" --default z a b',
    'question pick "Q" --default a --default a a b',
    'question pick "Q" --max 1 --default a --default b a b',
    'question pick "Q" --max',
    'question pick "Q" --default',
    'question pick "Q" a --description',
    'question pick "Q" --option',
    'question pick "Q" --description "Opening text" a',
    'question pick "Q" a --description one --description two',
  ])('rejects malformed pick command: %s', (command) => {
    expect(parseQuestionCommand(command)).toEqual({ error: QUESTION_USAGE });
  });

  it('publishes the pick grammar in the usage text', () => {
    expect(QUESTION_USAGE).toContain('       question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...');
  });
});

describe('shared option-tail parsing', () => {
  it('parses the same option tail identically for choose and pick', () => {
    const tail = '--option --default --description "Flag label" stable --description "Stable release" beta';
    const choices = [
      { label: '--default', description: 'Flag label' },
      { label: 'stable', description: 'Stable release' },
      { label: 'beta' },
    ];

    expect(parseQuestionCommand(`question choose "Release?" ${tail}`)).toEqual({
      kind: 'choose',
      question: 'Release?',
      choices,
    });
    expect(parseQuestionCommand(`question pick "Release?" ${tail}`)).toEqual({
      kind: 'pick',
      question: 'Release?',
      choices,
    });
  });
});

describe('extractQuestionCommand', () => {
  it('extracts a question batch command from the final agent reply line', () => {
    const line = 'question batch --id env choose "Deploy where?" staging prod';
    expect(extractQuestionCommand([
      'I need two decisions.',
      line,
    ].join('\n'))).toBe(line);
  });

  it('recognizes a question batch line as a command line', () => {
    expect(isQuestionCommandLine('question batch --id a ask "Q"')).toBe(true);
    expect(isQuestionCommandLine('QUESTION BATCH --id a ask "Q"')).toBe(true);
    expect(isQuestionCommandLine('question batching --id a')).toBe(false);
  });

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

  it('extracts a pick command from the final agent reply line', () => {
    expect(extractQuestionCommand([
      'I need the section names.',
      'question pick "Which sections?" Intro Body',
    ].join('\n'))).toBe('question pick "Which sections?" Intro Body');
  });

  it('ignores question-shaped prose', () => {
    expect(extractQuestionCommand('I have a question about which port to use.')).toBeNull();
  });
});

describe('QUESTION_PRIMER', () => {
  it('tells callers not to duplicate the built-in custom answer option', () => {
    expect(QUESTION_PRIMER).toContain(
      'For choose and pick, a "Type your own answer" option is added automatically; do not add your own "Other" or "Type your own answer" option.',
    );
  });

  it('teaches the labelled block rule and keeps the no-trailing-command rule', () => {
    expect(QUESTION_PRIMER).toContain('inside a final fenced block whose info string is exactly `janissary`');
    expect(QUESTION_PRIMER).toContain('NO trailing command.');
    expect(QUESTION_PRIMER).not.toContain('own final line');
    expect(QUESTION_PRIMER.split('\n').filter((line) => line === '```janissary')).toHaveLength(5);
    expect(QUESTION_PRIMER).toContain('```janissary\nquestion ask "Is the build green?"\n```');
    expect(QUESTION_PRIMER).toContain('```janissary\nquestion approve "Deploy to production?" yes no\n```');
    expect(QUESTION_PRIMER).toContain('```janissary\nquestion choose "Release?" --default stable stable --description "Stable release" beta\n```');
    expect(QUESTION_PRIMER).toContain('```janissary\nquestion pick "Which sections?" --max 2 --default Intro Intro Body --description "Main text" Conclusion\n```');
    expect(QUESTION_PRIMER).toContain('  question choose "<question>" [--default <label>] <option> [--description <text>] ...');
    expect(QUESTION_PRIMER).toContain('  question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...');
    expect(QUESTION_PRIMER).toContain('A `pick` answer that is a JSON list is the checked labels.');
  });

  it('teaches the batch syntax, sentence, and example at their stated positions', () => {
    const syntax = '  question batch --id <id> <kind> "<question>" ... [--id <id> ...]';
    const sentence = 'A batch asks several questions one after another in one panel; its answer is a JSON object keyed by each --id.';
    const example = '```janissary\nquestion batch --id env choose "Deploy where?" staging prod --id notes ask "Release notes?"\n```';
    expect(QUESTION_PRIMER).toContain(syntax);
    expect(QUESTION_PRIMER).toContain(sentence);
    expect(QUESTION_PRIMER).toContain(example);
    const lines = QUESTION_PRIMER.split('\n');
    expect(lines.indexOf(syntax)).toBe(lines.indexOf('  question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...') + 1);
    expect(QUESTION_PRIMER.indexOf(example)).toBeGreaterThan(QUESTION_PRIMER.indexOf('```janissary\nquestion pick "Which sections?"'));
  });
});

describe('QUESTION_USAGE', () => {
  it('ends with the batch line', () => {
    expect(QUESTION_USAGE.split('\n').at(-1)).toBe('       question batch --id <id> <kind> "<question>" ... [--id <id> ...]');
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

  it('registers a parsed pick question with its defaults and cap', async () => {
    const register = vi.fn(async () => ['Intro', 'Body']);
    const questions = { register } as unknown as Questions;

    await expect(runQuestionCommand(
      'question pick "Which sections?" --max 2 --default Intro Intro Body',
      'build',
      questions,
    )).resolves.toBe('["Intro","Body"]');
    expect(register).toHaveBeenCalledWith({
      tab: 'build',
      kind: 'pick',
      question: 'Which sections?',
      choices: [{ label: 'Intro' }, { label: 'Body' }],
      defaultOptions: ['Intro'],
      max: 2,
    });
  });

  it('returns usage without registering a malformed pick', () => {
    const register = vi.fn();
    const questions = { register } as unknown as Questions;

    expect(runQuestionCommand('question pick "Q" a --max 1', 'build', questions)).toBe(QUESTION_USAGE);
    expect(register).not.toHaveBeenCalled();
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
