import type { Managers } from '../managers.js';
import { parseTts } from './command.js';
import type { TtsCommand } from './command.js';
import { runTts } from './run.js';
import { localReadRoot } from '../file-read/tab-read.js';
import { withRemoteTabPort } from '../file-read/remote-tab-port.js';
import { getProjectTokens } from '../project/tokens.js';
import { reportProviderDisabled } from '../web/disabled-notice.js';
import { runPlay } from '../play/run.js';
import { errorText } from '../error-text.js';

export type TtsTabOptions = { caller: 'user' | 'agent'; signal?: AbortSignal };

const AGENT_PLAY_REFUSAL = 'TTS: --play is not available to agents.';

const REMOTE_PLAY_REFUSAL = 'TTS: --play is not available in a remote tab.';

function speakRemotely(managers: Managers, label: string, parsed: TtsCommand): Promise<string> {
  return withRemoteTabPort(managers, label, 'tts', async (port) => {
    try {
      const { text } = await port.pathFree().speak(parsed);
      return text;
    } catch (error) {
      return errorText(error);
    }
  });
}

async function speakLocally(
  managers: Managers,
  label: string,
  root: string,
  parsed: TtsCommand,
  signal: AbortSignal | undefined,
): Promise<string> {
  const outcome = await runTts(root, parsed, {
    tokens: getProjectTokens(),
    fetch: globalThis.fetch,
    signal,
    reportDisabled: reportProviderDisabled(managers, label, 'TTS'),
  });
  if (outcome.kind === 'failure' || !parsed.play) return outcome.text;
  const refusal = runPlay(managers, `play ${outcome.path}`, label);
  return refusal === undefined ? outcome.text : `${outcome.text}\n${refusal}`;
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
  const root = localReadRoot(managers, label);
  if (root === undefined && parsed.play) return REMOTE_PLAY_REFUSAL;
  if (root === undefined) return speakRemotely(managers, label, parsed);
  return speakLocally(managers, label, root, parsed, options.signal);
}
