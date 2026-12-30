import { createShellScanner } from './shell-parts.js';

export const JOINED_SHELL_CHARS = /[$=]/;
const JOINING_CHARS = '"\')';

export function createJoinedPrefix(text: string, isCode: boolean) {
  const scanner = createShellScanner(text, isCode);

  return (offset: number): string => {
    if (offset === 0 || !JOINING_CHARS.includes(text[offset - 1] ?? '')) {
      return '';
    }
    return text.slice(scanner.partAt(offset).wordStart, offset);
  };
}
