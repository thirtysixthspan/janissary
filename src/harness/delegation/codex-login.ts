export const CODEX_SIGN_IN_REQUIRED = 'Codex requires sign-in on the host running this harness.';

const SIGN_IN_OPTION = /\b\d+\. (?:sign in with (?:chatgpt|device code)|sign in another way|(?:provide your own|use an openai) api key)\b/;
const CONFIRM_HINT = /\bpress \S{1,24} to continue\b/;

export function isCodexSignInScreen(text: string | undefined): boolean {
  if (text === undefined) return false;
  const screen = text.replaceAll(/\s+/g, ' ').toLowerCase();
  return screen.includes('welcome to codex') && SIGN_IN_OPTION.test(screen) && CONFIRM_HINT.test(screen);
}
