import { findLastCommandLine } from './acp/command-line.js';
import { commandExample } from './acp/command-example.js';
import type { ParsedBatchQuestion } from './question-batch-command.js';
import { parseQuestionBatchCommand } from './question-batch-command.js';
import type { QuestionChoice } from './protocol/tab.js';
import type { QuestionKind } from './protocol.js';
import type { Questions } from './questions.js';
import { formatQuestionAnswer, validateChoiceRequest, validatePickRequest } from './shared/question-choice.js';

export const QUESTION_USAGE = [
  'Usage: question ask "<question>"',
  '       question approve "<question>" <option> [<option> …]',
  '       question choose "<question>" [--default <label>] <option> [--description <text>] ...',
  '       question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...',
  '       question batch --id <id> --header <text> <kind> "<question>" ... [--id <id> ...]',
].join('\n');

type ParsedQuestion = {
  kind: QuestionKind;
  question: string;
  options?: string[];
};

type ParsedChooseQuestion = {
  kind: 'choose';
  question: string;
  choices: QuestionChoice[];
  defaultOption?: string;
};

type ParsedPickQuestion = {
  kind: 'pick';
  question: string;
  choices: QuestionChoice[];
  defaultOptions?: string[];
  max?: number;
};

export type ParsedSingleQuestion = ParsedQuestion | ParsedChooseQuestion | ParsedPickQuestion;

type ParsedQuestionCommand = ParsedSingleQuestion | ParsedBatchQuestion;

function words(input: string): string[] | undefined {
  const tokens: string[] = [];
  const pattern = /"((?:\\.|[^"\\])*)"|'([^']*)'|([^\s"']+)/g;
  let end = 0;
  for (const match of input.matchAll(pattern)) {
    if (input.slice(end, match.index).trim()) return undefined;
    tokens.push(match[1]?.replaceAll(String.raw`\"`, '"').replaceAll(String.raw`\\`, '\\') ?? match[2] ?? match[3]);
    end = match.index + match[0].length;
  }
  return input.slice(end).trim() ? undefined : tokens;
}

function parseOptionTail(tokens: string[], start: number): QuestionChoice[] | undefined {
  const choices: QuestionChoice[] = [];
  for (let index = start; index < tokens.length; index++) {
    const token = tokens[index];
    if (token.toLowerCase() === '--option') {
      const label = tokens[++index];
      if (label === undefined) return undefined;
      choices.push({ label });
      continue;
    }
    if (token.toLowerCase() === '--description') {
      const description = tokens[++index];
      const last = choices.at(-1);
      if (description === undefined || last === undefined || last.description !== undefined) {
        return undefined;
      }
      last.description = description;
      continue;
    }
    if (token.startsWith('--')) return undefined;
    choices.push({ label: token });
  }
  return choices;
}

function parseChooseCommand(tokens: string[]): ParsedChooseQuestion | { error: string } {
  const question = tokens[2];
  if (question === undefined) return { error: QUESTION_USAGE };
  let defaultOption: string | undefined;
  let index = 3;
  if (tokens[index]?.toLowerCase() === '--default') {
    defaultOption = tokens[index + 1];
    if (defaultOption === undefined) return { error: QUESTION_USAGE };
    index += 2;
  }
  const choices = parseOptionTail(tokens, index);
  if (choices === undefined) return { error: QUESTION_USAGE };
  const result = validateChoiceRequest(question, choices, defaultOption);
  if (!result) return { error: QUESTION_USAGE };
  return { kind: 'choose', ...result };
}

function parsePickCommand(tokens: string[]): ParsedPickQuestion | { error: string } {
  const question = tokens[2];
  if (question === undefined) return { error: QUESTION_USAGE };
  const defaultOptions: string[] = [];
  let max: number | undefined;
  let index = 3;
  for (; index < tokens.length; index++) {
    const flag = tokens[index].toLowerCase();
    if (flag === '--max') {
      if (max !== undefined) return { error: QUESTION_USAGE };
      const value = tokens[++index];
      if (value === undefined) return { error: QUESTION_USAGE };
      max = Number(value);
      continue;
    }
    if (flag === '--default') {
      const label = tokens[++index];
      if (label === undefined) return { error: QUESTION_USAGE };
      defaultOptions.push(label);
      continue;
    }
    break;
  }
  const choices = parseOptionTail(tokens, index);
  if (choices === undefined) return { error: QUESTION_USAGE };
  const result = validatePickRequest(question, choices, defaultOptions, max);
  if (!result) return { error: QUESTION_USAGE };
  return { kind: 'pick', ...result };
}

export function dispatchQuestionTokens(tokens: string[]): ParsedSingleQuestion | { error: string } {
  const kind = tokens[1]?.toLowerCase();
  if (kind === 'choose') return parseChooseCommand(tokens);
  if (kind === 'pick') return parsePickCommand(tokens);
  const question = tokens[2];
  if (kind === 'ask' && tokens.length === 3 && question) return { kind, question };
  if (kind === 'approve' && tokens.length >= 4 && question && tokens.slice(3).every(Boolean)) {
    return { kind, question, options: tokens.slice(3) };
  }
  return { error: QUESTION_USAGE };
}

export function parseQuestionCommand(input: string): ParsedQuestionCommand | { error: string } {
  const tokens = words(input.trim());
  if (!tokens || tokens[0]?.toLowerCase() !== 'question') return { error: QUESTION_USAGE };
  if (tokens[1]?.toLowerCase() === 'batch') return parseQuestionBatchCommand(tokens);
  return dispatchQuestionTokens(tokens);
}

export function isQuestionCommandLine(line: string): boolean {
  return /^question\s+(ask|approve|choose|pick|batch)\b/i.test(line);
}

export function extractQuestionCommand(text: string): string | null {
  return findLastCommandLine(text, isQuestionCommandLine);
}

async function registerQuestion(
  parsed: ParsedQuestionCommand,
  tab: string,
  questions: Questions,
  signal?: AbortSignal,
): Promise<string> {
  const registered = signal ? questions.register({ tab, ...parsed }, signal) : questions.register({ tab, ...parsed });
  return formatQuestionAnswer(await registered);
}

export function runQuestionCommand(input: string, tab: string, questions: Questions, signal?: AbortSignal): string | Promise<string> {
  const parsed = parseQuestionCommand(input);
  if ('error' in parsed) return parsed.error;
  return registerQuestion(parsed, tab, questions, signal);
}

export const QUESTION_PRIMER = [
  'This host can ask the human a question through `question` commands. Syntax:',
  '  question ask "<question>"',
  '  question approve "<question>" <option> [<option> ...]',
  '  question choose "<question>" [--default <label>] <option> [--description <text>] ...',
  '  question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...',
  '  question batch --id <id> --header <text> <kind> "<question>" ... [--id <id> ...]',
  'Quote the question and any option containing spaces. To ask the human, put exactly one',
  '`question` command inside a final fenced block whose info string is exactly `janissary`,',
  'without a `janissary` prefix; prose may follow the block. The host waits for the human and',
  'returns the answer to you. A `pick` answer that is a JSON list is the checked labels.',
  'A batch asks several questions one after another in one panel; its answer is a JSON object keyed by each --id.',
  'A cancelled question returns `Question cancelled.`. When the task is done,',
  'reply with the final answer and NO trailing command.',
  'Examples:',
  commandExample('question ask "Is the build green?"'),
  commandExample('question approve "Deploy to production?" yes no'),
  commandExample('question choose "Release?" --default stable stable --description "Stable release" beta'),
  commandExample('question pick "Which sections?" --max 2 --default Intro Intro Body --description "Main text" Conclusion'),
  commandExample('question batch --id env --header Env choose "Deploy where?" staging prod --id notes --header Notes ask "Release notes?"'),
].join('\n');
