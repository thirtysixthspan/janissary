import type { Managers } from '../managers.js';
import { parseTts } from './command.js';
import type { TtsCommand } from './command.js';
import { runTts } from './run.js';
import type { ProviderTabRoute } from '../web/tab-route.js';
import { routeProviderCommandInTab } from '../web/tab-route.js';
import { runPlay } from '../play/run.js';

export type TtsTabOptions = { caller: 'user' | 'agent'; signal?: AbortSignal };

const AGENT_PLAY_REFUSAL = 'TTS: --play is not available to agents.';

const REMOTE_PLAY_REFUSAL = 'TTS: --play is not available in a remote tab.';

function ttsRoute(managers: Managers, label: string): ProviderTabRoute<TtsCommand> {
  return {
    subject: 'TTS',
    remoteOperation: 'tts',
    remoteRefusal: (parsed) => (parsed.play ? REMOTE_PLAY_REFUSAL : undefined),
    remote: async (port, parsed) => {
      const { text } = await port.pathFree().speak(parsed);
      return text;
    },
    local: async (root, parsed, deps) => {
      const outcome = await runTts(root, parsed, deps);
      if (outcome.kind === 'failure' || !parsed.play) return outcome.text;
      const refusal = runPlay(managers, `play ${outcome.path}`, label);
      return refusal === undefined ? outcome.text : `${outcome.text}\n${refusal}`;
    },
  };
}

export async function runTtsInTab(
  managers: Managers,
  label: string,
  input: string,
  options: TtsTabOptions,
): Promise<string> {
  const parsed = parseTts(input);
  if ('error' in parsed) return parsed.error;
  if (options.caller !== 'user' && parsed.play) return AGENT_PLAY_REFUSAL;
  return routeProviderCommandInTab(managers, label, parsed, options.signal, ttsRoute(managers, label));
}
