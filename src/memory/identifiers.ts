const IDENTIFIER_RUN = /\d*[A-Za-z_]\w*/g;

export function splitIdentifiers(text: string): string {
  const words = new Set<string>();
  const runs = text.match(IDENTIFIER_RUN) ?? [];
  for (const run of runs) {
    words.add(run.toLowerCase());
    for (const part of splitRun(run)) words.add(part);
  }
  return [...words].join(' ');
}

function splitRun(run: string): string[] {
  const chars = [...run];
  const parts: string[] = [];
  let current = '';
  for (let index = 0; index < chars.length; index += 1) {
    const char = chars[index] ?? '';
    if (char === '_' || (current !== '' && startsPart(chars, index))) {
      if (current !== '') parts.push(current.toLowerCase());
      current = '';
    }
    if (char !== '_') current += char;
  }
  if (current !== '') parts.push(current.toLowerCase());
  return parts;
}

function startsPart(chars: string[], index: number): boolean {
  if (!isUpper(chars[index] ?? '')) return false;
  const before = chars[index - 1] ?? '';
  const after = chars[index + 1] ?? '';
  return isLower(before) || isDigit(before) || (isUpper(before) && isLower(after));
}

function isUpper(char: string): boolean {
  return char >= 'A' && char <= 'Z';
}

function isLower(char: string): boolean {
  return char >= 'a' && char <= 'z';
}

function isDigit(char: string): boolean {
  return char >= '0' && char <= '9';
}
