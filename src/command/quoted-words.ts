export function quotedWords(input: string): string[] | undefined {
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
