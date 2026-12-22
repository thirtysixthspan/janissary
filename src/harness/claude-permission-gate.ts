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

export function claudePermissionPromptIdentity(text: string): string {
  const lines = text.split('\n').map((line) => line.trim());
  const yesIndex = lines.findLastIndex((line) => isYesDefaultLine(line));
  const noIndex = lines.findIndex((line, index) => index > yesIndex && isNoOptionLine(line));
  if (yesIndex === -1 || noIndex === -1) return '';

  const beforeMenu = lines.slice(0, yesIndex);
  const boundary = beforeMenu.findLastIndex((line) => /^[●✻]|^─+$|^Esc to cancel/u.test(line)
    || isYesDefaultLine(line) || isNoOptionLine(line) || isClaudeInputCaretLine(line));
  const question = beforeMenu.findLastIndex((line, index) => index > boundary && line.endsWith('?'));
  const header = beforeMenu.findLastIndex((line, index) => index > boundary
    && /^(?:Bash command|Tool use|Fetch|Read file|Edit file|Write file)(?:$| · )/u.test(line));
  const requestTop = boundary === -1 || /^─+$/u.test(lines[boundary]) ? boundary + 1 : undefined;
  const fallback = question === -1 ? yesIndex : question;
  const start = header === -1 ? (requestTop ?? fallback) : header + 1;
  return lines.slice(start, noIndex + 1).filter(Boolean).join('\n');
}
