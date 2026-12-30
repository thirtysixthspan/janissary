const VALUE_AFTER = /^["']?[\w.-]*(?:\$|<(?!\/|br\b)[^<>\n]+>)/;
const GLOB_AFTER = /^["']?[\w.-]*(?:[?{]|\*(?!\/)|\[[^\s\x60\]]+\])/;

export function runsIntoValue(text: string, end: number, isCode: boolean): boolean {
  const newline = text.indexOf('\n', end);
  const rest = text.slice(end, newline === -1 ? text.length : newline);
  return VALUE_AFTER.test(rest) || (isCode && GLOB_AFTER.test(rest));
}
