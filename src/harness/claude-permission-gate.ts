function afterClaudeCaret(line: string): string | undefined {
  const trimmed = line.trim();
  return trimmed.startsWith('❯') ? trimmed.slice('❯'.length).trimStart() : undefined;
}

// Claude's live input box uses the same caret as the highlighted default option of its permission
// menu. An active gate replaces the input box, so a live caret beneath the menu means it has gone.
export function isClaudeInputCaretLine(line: string): boolean {
  const afterCaret = afterClaudeCaret(line);
  return afterCaret !== undefined && !afterCaret.startsWith('1.');
}

// A gate always defaults to the highlighted first Yes option.
function isYesDefaultLine(line: string): boolean {
  const afterCaret = afterClaudeCaret(line);
  if (!afterCaret?.startsWith('1.')) return false;
  return afterCaret.slice('1.'.length).trimStart().startsWith('Yes');
}

// A No option can be numbered 2 through 9 and may omit the space after the number.
function isNoOptionLine(line: string): boolean {
  const trimmed = line.trim();
  const number = trimmed.charAt(0);
  if (number < '2' || number > '9' || trimmed.charAt(1) !== '.') return false;
  return trimmed.slice('2.'.length).trimStart().startsWith('No');
}

// The lowest highlighted Yes anchors the live menu. Passive chrome can sit below its options,
// but a live caret below them means the menu is scrollback.
export function detectClaudePermissionGate(text: string): boolean {
  const lines = text.split('\n');
  const yesIndex = lines.findLastIndex((line) => isYesDefaultLine(line));
  if (yesIndex === -1) return false;
  const noIndex = lines.findIndex((line, index) => index > yesIndex && isNoOptionLine(line));
  if (noIndex === -1) return false;
  return lines.slice(noIndex + 1).every((line) => !isClaudeInputCaretLine(line));
}
