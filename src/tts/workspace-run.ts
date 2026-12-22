import { getProjectTokens, type ProjectTokens } from '../project/tokens.js';
import { parseTts, type TtsCommand } from './command.js';
import { runTts } from './run.js';

export type TtsWorkspaceOptions = {
  tokens?: ProjectTokens;
  fetch?: typeof fetch;
  reportDisabled?: (name: string, reason: string) => void;
};

const AGENT_PLAY_REFUSAL = 'TTS: --play is not available to agents.';

export function runWorkspaceTtsCommand(
  dir: string, line: string, signal: AbortSignal | undefined, options: TtsWorkspaceOptions,
): string | Promise<string> {
  const parsed = parseTts(line);
  if ('error' in parsed) return parsed.error;
  if (parsed.play) return AGENT_PLAY_REFUSAL;
  return runParsed(dir, parsed, signal, options);
}

async function runParsed(
  dir: string, parsed: TtsCommand, signal: AbortSignal | undefined, options: TtsWorkspaceOptions,
): Promise<string> {
  const { reportDisabled } = options;
  const outcome = await runTts(dir, parsed, {
    tokens: options.tokens ?? getProjectTokens(),
    fetch: options.fetch ?? globalThis.fetch,
    signal,
    ...(reportDisabled !== undefined && { reportDisabled }),
  });
  return outcome.text;
}
