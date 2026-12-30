const LINE_CONTINUATION = /\\\r?\n/g;
const QUOTED_PART = /"[^"]*"|(?<!\w)'[^']*'/g;
const COMMAND_BREAK = /[|&;("]|(?<!\w)'/;
const ASSIGNMENT = /^[A-Za-z_]\w*=/;
const LIST_NUMBER = /^\d+[.)]$/;
const SENTENCE_START = /^[A-Z][a-z]*$/;
const LEADING_WORDS = new Set([
  '$',
  '!',
  '{',
  'if',
  'then',
  'else',
  'while',
  'until',
  'do',
  'env',
  'exec',
  'time',
  'xargs',
  'node',
]);

function leadsIntoCommand(word: string): boolean {
  return (
    LEADING_WORDS.has(word) ||
    word.startsWith('-') ||
    word.endsWith(':') ||
    ASSIGNMENT.test(word) ||
    LIST_NUMBER.test(word)
  );
}

function logicalLineStart(text: string, offset: number): number {
  for (let index = offset - 1; index >= 0; index -= 1) {
    if (text[index] === '`') {
      return index + 1;
    }
    if (text[index] === '\n') {
      const before = text[index - 1] === '\r' ? index - 2 : index - 1;
      if (text[before] !== '\\') {
        return index + 1;
      }
    }
  }
  return 0;
}

function* substitutions(line: string) {
  const openings: { start: number; quote: string }[] = [];
  let quote = '';
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '\\' && quote !== "'") {
      index += 1;
    } else if (char === quote) {
      quote = '';
    } else if (char === '(' && line[index - 1] === '$' && quote !== "'") {
      openings.push({ start: index - 1, quote });
      quote = '';
    } else if (quote !== '') {
      continue;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === '(' && openings.length > 0) {
      openings.push({ start: index, quote });
    } else if (char === ')' && openings.length > 0) {
      const opening = openings.pop()!;
      quote = opening.quote;
      yield { start: opening.start, end: index + 1, depth: openings.length };
    }
  }
}

function collapseSubstitutions(line: string): string {
  let result = '';
  let from = 0;
  for (const { start, end, depth } of substitutions(line)) {
    if (depth === 0) {
      result += line.slice(from, start) + '_';
      from = end;
    }
  }
  return result + line.slice(from);
}

function commandWordsBefore(text: string, offset: number): string[] {
  const line = text.slice(logicalLineStart(text, offset), offset).replace(LINE_CONTINUATION, ' ');
  const command = collapseSubstitutions(line).replace(QUOTED_PART, '_').split(COMMAND_BREAK).at(-1) ?? '';
  return command.split(/\s+/).filter((word) => word !== '');
}

export function isCommandStart(text: string, offset: number): boolean {
  const words = commandWordsBefore(text, offset);
  const comment = words.lastIndexOf('#');
  if (words.slice(comment + 1).every((word) => leadsIntoCommand(word))) {
    return true;
  }
  const isSentence = comment !== -1 || SENTENCE_START.test(words[0] ?? '');
  return isSentence && words.at(-1)?.toLowerCase() === 'run';
}
