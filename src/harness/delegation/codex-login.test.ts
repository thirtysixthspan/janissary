import { describe, expect, it } from 'vitest';
import { isCodexSignInScreen } from './codex-login.js';

describe('Codex sign-in screen', () => {
  it('recognizes the current sign-in menu with a wrapped option', () => {
    const screen = [
      "  Welcome to Codex, OpenAI's command-line coding",
      '  agent',
      '',
      '  Choose how you want to use Codex.',
      '',
      '> 1. Sign in with',
      '  ChatGPT',
      '  2. Sign in with Device Code',
      '  3. Sign in another way',
      '  Press enter to continue',
    ].join('\n');
    expect(isCodexSignInScreen(screen)).toBe(true);
  });

  it('recognizes the older API key option', () => {
    expect(isCodexSignInScreen(
      'Welcome to Codex\n> 1. Provide your own API key\nPress Enter to continue',
    )).toBe(true);
  });

  it.each([
    'Welcome to Codex\n> 1. Update now\nPress enter to continue',
    'Welcome to Codex\n> 1. Yes, proceed\nPress enter to continue',
    undefined,
  ])('ignores screens without a sign-in menu', (screen) => {
    expect(isCodexSignInScreen(screen)).toBe(false);
  });
});
