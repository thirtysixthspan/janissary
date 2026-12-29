import { isDelimiter } from '../../markdown/referenced-paths.js';

interface ShellContext {
  wordStart: number;
  quoted: boolean;
}

const JOINING_CHARS = '"\')';

function wordStartOnLine(line: string): number {
  let current: ShellContext = { wordStart: 0, quoted: false };
  let outer: ShellContext[] = [];
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index] ?? '';
    if (char === '`') {
      current = { wordStart: index + 1, quoted: false };
      outer = [];
    } else if (char === '"') {
      current.quoted = !current.quoted;
    } else if (char === '(' && line[index - 1] === '$') {
      outer.push(current);
      current = { wordStart: index + 1, quoted: false };
    } else if (char === ')' && !current.quoted) {
      current = outer.pop() ?? current;
    } else if (!current.quoted && isDelimiter(char) && !JOINING_CHARS.includes(char)) {
      current.wordStart = index + 1;
    }
  }
  return current.wordStart;
}

export function joinedPrefix(text: string, offset: number): string {
  if (offset === 0 || !JOINING_CHARS.includes(text[offset - 1] ?? '')) {
    return '';
  }
  const line = text.slice(text.lastIndexOf('\n', offset - 1) + 1, offset);
  return line.slice(wordStartOnLine(line));
}
