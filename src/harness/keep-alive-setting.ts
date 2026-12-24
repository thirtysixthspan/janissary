// The keep-alive setting shared by the harness command, the MCP tool, and the New harness
// dialog: an interval in whole minutes and an optional limit in whole minutes. Pure data and
// pure checks with no imports, shared by the server and the client surfaces that offer it.
export type KeepAliveSetting = {
  minutes: number;
  limitMinutes?: number;
};

export type KeepAliveState = 'waiting' | 'active' | 'paused' | 'ended';

export type KeepAliveRuleFailure =
  | 'bad-interval'
  | 'bad-limit'
  | 'limit-without-interval'
  | 'limit-too-short';

function isWholeMinutes(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 1;
}

// The four keep-alive rules, checked in the order interval value, limit value, limit without
// interval, limit shorter than interval — so a bad limit alone reports 'bad-limit', never
// 'limit-without-interval'.
export function checkKeepAliveSetting(
  minutes: number | undefined,
  limitMinutes: number | undefined,
): KeepAliveRuleFailure | undefined {
  if (minutes !== undefined && !isWholeMinutes(minutes)) return 'bad-interval';
  if (limitMinutes !== undefined && !isWholeMinutes(limitMinutes)) return 'bad-limit';
  if (minutes === undefined && limitMinutes !== undefined) return 'limit-without-interval';
  if (minutes !== undefined && limitMinutes !== undefined && limitMinutes < minutes) return 'limit-too-short';
  return undefined;
}

// Read a typed minutes value: surrounding whitespace is trimmed, then decimal digits only are
// accepted, so '5m', '1e2', '+5', '-5', and '5.0' fail, as does empty text and a digit string
// past the largest safe integer. Leading zeros read as their number ('007' is 7).
export function readKeepAliveMinutes(text: string): number | undefined {
  const trimmed = text.trim();
  if (!/^[0-9]+$/.test(trimmed)) return undefined;
  const value = Number(trimmed);
  return Number.isSafeInteger(value) ? value : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// The guard for a setting read from the wire or from disk: a non-null, non-array object whose
// minutes is a whole number of minutes and whose limitMinutes is absent, undefined, or a whole
// number of minutes at least the interval. Extra keys are ignored.
export function isKeepAliveSetting(value: unknown): value is KeepAliveSetting {
  return isRecord(value)
    && typeof value.minutes === 'number' && isWholeMinutes(value.minutes)
    && (value.limitMinutes === undefined
      || (typeof value.limitMinutes === 'number' && isWholeMinutes(value.limitMinutes) && value.limitMinutes >= value.minutes));
}
