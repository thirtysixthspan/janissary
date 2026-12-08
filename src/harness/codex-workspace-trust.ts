import { realpathSync } from 'node:fs';
import { shellQuote } from '../shell/quote.js';

export function withCodexWorkspaceTrust(command: string, workspaceDir: string): string {
  const key = JSON.stringify(realpathSync(workspaceDir)).replaceAll('\u{7F}', String.raw`\u007F`);
  const override = `projects={${key}={trust_level="trusted"}}`;
  return `${command} -c ${shellQuote(override)}`;
}
