// A `<…>` is a redirect and not a placeholder when a space follows its `<`, or when a space or
// a file descriptor comes before its `>`, as in `x.sh<in.txt 2>err.log`.
const VALUE_AFTER = /["']?[\w.-]*(?:\$|<(?![\s/]|br\b)[^<>\n\x60]+(?<!\s)(?!(?<=\s(?:\d+|&))>[^\s\x60])>)/y;
const GLOB_AFTER = /["']?[\w.-]*(?:[?{]|\*(?!\/)|\[[^\s\x60\]]+\])/y;

function matchesAt(pattern: RegExp, text: string, offset: number): boolean {
  pattern.lastIndex = offset;
  return pattern.test(text);
}

export function runsIntoValue(text: string, end: number, isCode: boolean): boolean {
  return matchesAt(VALUE_AFTER, text, end) || (isCode && matchesAt(GLOB_AFTER, text, end));
}
