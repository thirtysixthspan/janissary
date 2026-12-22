export function opencodeBanner(limitName: string, duration: string): string {
  const name = limitName === '' ? 'Usage limit' : `${limitName} usage limit`;
  return `${name} reached. It will reset in ${duration}. To continue using this model now, enable usage from your available balance - https://opencode.ai/workspace/wrk_01K6XGM22R6FM8JVABE9XDQXGH/go`;
}

export function opencodeFooter(limitName: string, duration: string): string {
  const message = opencodeBanner(limitName, duration);
  return `${message.length > 80 ? `${message.slice(0, 80)}…` : message} (click to expand) [retrying in ~2 hours attempt #1]`;
}

export const UNSCHEDULED_LIMITS = [
  ['codex', '■ You’ve hit your usage limit. Try again later.'],
  ['opencode', opencodeFooter('monthly', '10 days 19 hours')],
] as const;
