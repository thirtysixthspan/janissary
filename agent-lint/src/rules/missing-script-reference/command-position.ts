const LINE_CONTINUATION = /\\\r?\n/g;
const WHOLE_PART = /"[^"]*"|(?<!\w)'[^']*'|\$\([^()]*\)/g;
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

function commandWordsBefore(text: string, offset: number): string[] {
  const joined = text.slice(0, offset).replace(LINE_CONTINUATION, ' ');
  const line = joined.slice(Math.max(joined.lastIndexOf('\n'), joined.lastIndexOf('`')) + 1);
  const command = line.replace(WHOLE_PART, '_').split(COMMAND_BREAK).at(-1) ?? '';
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
