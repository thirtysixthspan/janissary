const IDENTIFIER_RUN = /[\p{L}\p{M}\p{N}_]+/gu;
const NAME_CHARACTER = /[\p{L}_]/u;
const LETTER = /\p{L}/u;
const UPPER_LETTER = /\p{Lu}/u;
const LOWER_LETTER = /\p{Ll}/u;
const DECIMAL_DIGIT = /\p{Nd}/u;

export function splitIdentifiers(text: string): string {
  const words = new Set<string>();
  const runs = text.match(IDENTIFIER_RUN) ?? [];
  for (const run of runs) {
    if (!NAME_CHARACTER.test(run)) continue;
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

/**
 * A capital starts a part after any letter that is not uppercase, namely a lowercase,
 * titlecase, or caseless letter such as Han, so a Latin camelCase part after a non-Latin
 * word still splits. It also starts a part after a digit, and after an acronym's last
 * capital when a lowercase letter follows that capital.
 */
function startsPart(chars: string[], index: number): boolean {
  if (!isUpper(chars[index] ?? '')) return false;
  const before = chars[index - 1] ?? '';
  const after = chars[index + 1] ?? '';
  return isNotUpperLetter(before) || isDigit(before) || (isUpper(before) && isLower(after));
}

function isNotUpperLetter(char: string): boolean {
  return LETTER.test(char) && !isUpper(char);
}

function isUpper(char: string): boolean {
  return UPPER_LETTER.test(char);
}

function isLower(char: string): boolean {
  return LOWER_LETTER.test(char);
}

function isDigit(char: string): boolean {
  return DECIMAL_DIGIT.test(char);
}
