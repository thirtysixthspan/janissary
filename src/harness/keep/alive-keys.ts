// The pure keystroke rule for keep-alive drafts: whether the user has unsent text in a
// harness composer. It only advances draft state over one input chunk; it never writes.
export type KeepAliveDraftState = Readonly<{
  hasDraft: boolean;
  inPaste: boolean;
  pendingEscape: string;
}>;

export type KeepAliveDraftAdvance = {
  state: KeepAliveDraftState;
  enterOccurred: boolean;
  contentBeforeEnter: boolean;
};

type EscapeParse =
  | { next: number; paste?: 'start' | 'end' }
  | { pending: string };

function parseCsi(text: string, start: number): EscapeParse {
  let end = start + 2;
  while (end < text.length) {
    const code = text.codePointAt(end) ?? 0;
    if (code < 0x20 || code > 0x3f) break;
    end += 1;
  }
  if (end >= text.length) return { pending: text.slice(start) };
  const params = text.slice(start + 2, end);
  const finalCharacter = text[end] ?? '';
  const paste = finalCharacter === '~' && params === '200'
    ? 'start'
    : finalCharacter === '~' && params === '201' ? 'end' : undefined;
  return { next: end + 1, ...(paste !== undefined && { paste }) };
}

function parseStringEscape(text: string, start: number): EscapeParse {
  let end = start + 2;
  while (end < text.length) {
    const character = text[end] ?? '';
    if (character === '\u{7}') return { next: end + 1 };
    if (character !== '\u{1B}') {
      end += 1;
      continue;
    }
    if (end + 1 >= text.length) return { pending: text.slice(start) };
    return text[end + 1] === '\\' ? { next: end + 2 } : { next: end };
  }
  return { pending: text.slice(start) };
}

function parseEscape(text: string, start: number): EscapeParse {
  if (start + 1 >= text.length) return { pending: text.slice(start) };
  const second = text[start + 1] ?? '';
  if (second === '[') return parseCsi(text, start);
  if (second === 'O') {
    if (start + 2 >= text.length) return { pending: text.slice(start) };
    return { next: start + 3 };
  }
  if ('PX^_'.includes(second)) return parseStringEscape(text, start);
  return { next: start + 2 };
}

type DraftProgress = {
  hasDraft: boolean;
  inPaste: boolean;
  enterOccurred: boolean;
  contentBeforeEnter: boolean;
};

function advancePlainCharacter(progress: DraftProgress, text: string, index: number): number {
  if (progress.inPaste) {
    progress.hasDraft = true;
    return index + 1;
  }
  const character = text[index] ?? '';
  if (character === '\r' || character === '\n') {
    if (!progress.enterOccurred) {
      progress.enterOccurred = true;
      progress.contentBeforeEnter = progress.hasDraft;
    }
    progress.hasDraft = false;
    const next = index + 1;
    return character === '\r' && text[next] === '\n' ? next + 1 : next;
  }
  if (character === '\t') progress.hasDraft = true;
  else if (character === '\b' || character === '\u{7F}') {
    // Backspace neither starts a draft nor clears one already started.
  } else if ((character.codePointAt(0) ?? 0) >= 0x20) progress.hasDraft = true;
  return index + 1;
}

export function advanceKeepAliveDraft(
  previous: KeepAliveDraftState,
  data: string,
  atPermissionPrompt: boolean,
): KeepAliveDraftAdvance {
  if (atPermissionPrompt) {
    return { state: { ...previous }, enterOccurred: false, contentBeforeEnter: false };
  }
  const text = previous.pendingEscape + data;
  const progress: DraftProgress = {
    hasDraft: previous.hasDraft,
    inPaste: previous.inPaste,
    enterOccurred: false,
    contentBeforeEnter: false,
  };
  let pendingEscape = '';
  let index = 0;
  while (index < text.length) {
    if ((text[index] ?? '') === '\u{1B}') {
      const parsed = parseEscape(text, index);
      if ('pending' in parsed) {
        pendingEscape = parsed.pending;
        break;
      }
      if (parsed.paste === 'start') progress.inPaste = true;
      else if (parsed.paste === 'end') progress.inPaste = false;
      index = parsed.next;
      continue;
    }
    index = advancePlainCharacter(progress, text, index);
  }
  return {
    state: {
      hasDraft: progress.hasDraft,
      inPaste: progress.inPaste,
      pendingEscape,
    },
    enterOccurred: progress.enterOccurred,
    contentBeforeEnter: progress.contentBeforeEnter,
  };
}
