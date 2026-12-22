import { claudePermissionPromptIdentity } from './claude-permission-gate.js';
import { codexPermissionPromptIdentity } from './codex-permission-gate.js';
import { opencodePermissionPromptIdentity } from './opencode-permission-gate.js';

export function permissionPromptIdentity(text: string, harnessName: string): string {
  if (harnessName === 'claude') return claudePermissionPromptIdentity(text);
  if (harnessName === 'codex') return codexPermissionPromptIdentity(text);
  if (harnessName === 'opencode') return opencodePermissionPromptIdentity(text);
  return '';
}
