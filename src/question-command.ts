import { findLastCommandLine } from './acp/command-line.js';
import { commandExample } from './acp/command-example.js';
import type { ParsedBatchQuestion } from './question-batch-command.js';
import { parseQuestionBatchCommand } from './question-batch-command.js';
import type { Questions } from './questions.js';
import { formatQuestionAnswer } from './shared/question-choice.js';
import {
  dispatchQuestionTokens as dispatchSingleQuestionTokens,
  QUESTION_USAGE as singleQuestionUsage,
  type ParsedSingleQuestion as SingleParsedQuestion,
} from './shared/question-single.js';

// eslint-disable-next-line unicorn/prefer-export-from -- no-restricted-syntax forbids re-exports here; keep the existing import path by assignment
export const QUESTION_USAGE = singleQuestionUsage;
// eslint-disable-next-line unicorn/prefer-export-from -- no-restricted-syntax forbids re-exports here; keep the existing import path by assignment
export const dispatchQuestionTokens = dispatchSingleQuestionTokens;
export type ParsedSingleQuestion = SingleParsedQuestion;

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
  '  question approve "<question>" <option> [<option> …]',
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
