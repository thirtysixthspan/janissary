import { readToken } from '../../command/quoted-token.js';

export function parseTargetText(body: string): { label: string; text: string } | undefined {
  if (!body) return undefined;
  const target = readToken(body, 0);
  if (!target) return undefined;
  const text = body.slice(target.end).trim().replaceAll(/\s+/g, ' ');
  return { label: target.value, text };
}
