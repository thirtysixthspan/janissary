const RULE = /^(\s*)╹▀/;
// A fresh session's empty composer shows a suggestion such as `Ask anything… "Fix a TODO in the
// codebase"` in its input row. It is a hint, not typed text.
const PLACEHOLDER = /^Ask anything… "[^"]*"$/;

export function openCodeComposerEmpty(lines: readonly string[]): boolean | undefined {
  for (let rule = lines.length - 1; rule >= 0; rule--) {
    const match = RULE.exec(lines[rule] ?? '');
    if (match !== null) return boxInputEmpty(lines, rule, (match[1] ?? '').length);
  }
  return undefined;
}

function boxRow(line: string | undefined, column: number): boolean {
  return line !== undefined && line.startsWith('┃', column) && line.slice(0, column).trim() === '';
}

function boxInputEmpty(lines: readonly string[], rule: number, column: number): boolean {
  if (!boxRow(lines[rule - 1], column)) return false;
  let inputRows = 0;
  for (let index = rule - 2; index >= 0 && boxRow(lines[index], column); index--) {
    const text = (lines[index] ?? '').slice(column + 1).trim();
    if (text !== '' && !PLACEHOLDER.test(text)) return false;
    inputRows++;
  }
  return inputRows > 0;
}
