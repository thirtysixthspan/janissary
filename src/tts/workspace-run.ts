import { providerWorkspaceDeps, type ProviderWorkspaceOptions } from '../web/workspace-deps.js';
import { parseTts, TTS_AGENT_PLAY_REFUSAL, type TtsCommand } from './command.js';
import { runTts } from './run.js';

export function runWorkspaceTtsCommand(
  dir: string, line: string, signal: AbortSignal | undefined, options: ProviderWorkspaceOptions,
): string | Promise<string> {
  const parsed = parseTts(line);
  if ('error' in parsed) return parsed.error;
  if (parsed.play) return TTS_AGENT_PLAY_REFUSAL;
  return runParsed(dir, parsed, signal, options);
}

async function runParsed(
  dir: string, parsed: TtsCommand, signal: AbortSignal | undefined, options: ProviderWorkspaceOptions,
): Promise<string> {
  const outcome = await runTts(dir, parsed, providerWorkspaceDeps(signal, options));
  return outcome.text;
}
