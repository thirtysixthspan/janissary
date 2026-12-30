import { isScriptDelimiter } from '../../markdown/referenced-paths.js';

interface ShellContext {
  wordStart: number;
  quoted: boolean;
  outer?: ShellContext;
}

const JOINING_CHARS = '"\')';
const SINGLE_QUOTED = /'[^'`\n]*'(?=\W)/y;
const WORD_CHARACTER = /[\p{L}\p{N}_]/u;

function singleQuotedEnd(text: string, index: number, isCode: boolean): number | undefined {
  if (!isCode && WORD_CHARACTER.test(text[index - 1] ?? '')) {
    return undefined;
  }
  SINGLE_QUOTED.lastIndex = index;
  return SINGLE_QUOTED.test(text) ? SINGLE_QUOTED.lastIndex : undefined;
}

function advance(text: string, index: number, current: ShellContext): ShellContext {
  const char = text[index];
  if (char === '\n' || char === '`') {
    return { wordStart: index + 1, quoted: false };
  }
  if (char === '"') {
    return { ...current, quoted: !current.quoted };
  }
  if (char === '(' && text[index - 1] === '$') {
    return { wordStart: index + 1, quoted: false, outer: current };
  }
  if (char === ')' && !current.quoted) {
    return current.outer ?? current;
  }
  if (!current.quoted && isScriptDelimiter(char) && !JOINING_CHARS.includes(char)) {
    return { ...current, wordStart: index + 1 };
  }
  return current;
}

export function createJoinedPrefix(text: string, isCode: boolean) {
  let index = 0;
  let current: ShellContext = { wordStart: 0, quoted: false };
  let pending: { end: number; context: ShellContext } | undefined;

  return (offset: number): string => {
    if (offset === 0 || !JOINING_CHARS.includes(text[offset - 1] ?? '')) {
      return '';
    }
    for (; index < offset; index += 1) {
      // A path inside the quotes sees only its own prefix. Restore the saved
      // context once the character after the closing quote is in that prefix.
      if (pending?.end === index) {
        current = pending.context;
        pending = undefined;
      }
      if (text[index] === "'" && !current.quoted && !pending) {
        const end = singleQuotedEnd(text, index, isCode);
        if (end !== undefined) {
          pending = { end, context: current };
        }
      }
      current = advance(text, index, current);
    }
    return text.slice(current.wordStart, offset);
  };
}
