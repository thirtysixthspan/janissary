export const REFUSAL_CODES = [
  'invalid_request',
  'run_not_found',
  'request_conflict',
  'invalid_state',
] as const;

export type RefusalCode = (typeof REFUSAL_CODES)[number];

export type Refusal = Readonly<{
  error: RefusalCode;
  message: string;
  reason?: string;
}>;

// The exact default text for each code, in the documented order. A caller may show a short reason
// beside the message, never a path, a token, a label, or an internal stack.
export const REFUSAL_MESSAGES: Readonly<Record<RefusalCode, string>> = {
  invalid_request: 'Invalid harness request.',
  run_not_found: 'Harness run not found.',
  request_conflict: 'Harness launch request conflicts with an earlier request.',
  invalid_state: 'Harness action is unavailable in the current state.',
};

// Requirement 40's exact text. The remote admission hook that refuses with it is subplan 23.
export const REMOTE_CALLER_DISCONNECTED_REASON = 'Remote caller is disconnected.';

function isSingleLine(value: string): boolean {
  return [...value].every((character) => {
    const point = character.codePointAt(0) ?? 0;
    return point >= 0x20 && point !== 0x7F;
  });
}

// One refusal for every harness path: the code picks the fixed message, and the optional reason is
// short single-line text the refusing call site has already judged safe to show.
export function refusal(code: RefusalCode, reason?: string): Refusal {
  const safe = reason !== undefined && reason.trim() !== '' && isSingleLine(reason);
  return {
    error: code,
    message: REFUSAL_MESSAGES[code],
    ...(safe && { reason }),
  };
}

export function refusalText(value: Refusal): string {
  return value.reason === undefined ? value.message : `${value.message} ${value.reason}`;
}
