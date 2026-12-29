export function isSpaceOrTab(char: string): boolean {
  return char === ' ' || char === '\t';
}

export function isSpaceTabOrReturn(char: string): boolean {
  return isSpaceOrTab(char) || char === '\r';
}

export function skipSpacesAndTabs(text: string, start: number): number {
  let index = start;
  while (index < text.length && isSpaceOrTab(text[index] ?? '')) {
    index += 1;
  }
  return index;
}
