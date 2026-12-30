import { isScriptDelimiter } from '../../markdown/referenced-paths.js';

interface ShellContext {
  wordStart: number;
  quoted: boolean;
}

const JOINING_CHARS = '"\')';
const SINGLE_QUOTED = /'[^'`]*'(?=\W)/y;
const WORD_CHARACTER = /[\p{L}\p{N}_]/u;

function singleQuotedEnd(line: string, index: number, isCode: boolean): number {
  if (!isCode && WORD_CHARACTER.test(line[index - 1] ?? '')) {
    return index + 1;
  }
  SINGLE_QUOTED.lastIndex = index;
  return SINGLE_QUOTED.test(line) ? SINGLE_QUOTED.lastIndex : index + 1;
}

function wordStartOnLine(line: string, isCode: boolean): number {
  let current: ShellContext = { wordStart: 0, quoted: false };
  let outer: ShellContext[] = [];
  let next = 0;
  for (let index = 0; index < line.length; index = next) {
    const char = line[index] ?? '';
    next = index + 1;
    if (char === '`') {
      current = { wordStart: index + 1, quoted: false };
      outer = [];
    } else if (char === '"') {
      current.quoted = !current.quoted;
    } else if (char === "'" && !current.quoted) {
      next = singleQuotedEnd(line, index, isCode);
    } else if (char === '(' && line[index - 1] === '$') {
      outer.push(current);
      current = { wordStart: index + 1, quoted: false };
    } else if (char === ')' && !current.quoted) {
      current = outer.pop() ?? current;
    } else if (!current.quoted && isScriptDelimiter(char) && !JOINING_CHARS.includes(char)) {
      current.wordStart = index + 1;
    }
  }
  return current.wordStart;
}

export function joinedPrefix(text: string, offset: number, isCode: boolean): string {
  if (offset === 0 || !JOINING_CHARS.includes(text[offset - 1] ?? '')) {
    return '';
  }
  const line = text.slice(text.lastIndexOf('\n', offset - 1) + 1, offset);
  return line.slice(wordStartOnLine(line, isCode));
}
