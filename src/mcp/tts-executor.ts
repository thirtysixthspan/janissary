import type { Managers } from '../managers.js';
import { errorText } from '../error-text.js';
import { withRemoteTabPort } from '../file-read/remote-tab-port.js';
import { getProjectTokens, type ProjectTokens } from '../project/tokens.js';
import type { TtsCommand } from '../tts/command.js';
import { runTts } from '../tts/run.js';
import { reportProviderDisabled } from '../web/disabled-notice.js';
import { FILE_UNAUTHORIZED } from './file-executor.js';
import { harnessFileRoot } from './file-target.js';
import type { ToolResult, TypedToolExecutor } from './tools.js';

export const TTS_CANCELLED = 'TTS call cancelled.';

async function speakRemotely(managers: Managers, label: string, command: TtsCommand): Promise<ToolResult> {
  let ok = false;
  const text = await withRemoteTabPort(managers, label, 'tts', async (port) => {
    try {
      const result = await port.pathFree().speak(command);
      ok = result.ok;
      return result.text;
    } catch (error) {
      return errorText(error);
    }
  });
  return { text, isError: !ok };
}

export function createTtsExecutor(managers: Managers): TypedToolExecutor<TtsCommand> {
  return async (_name, command, signal, identity) => {
    if (identity === undefined) return { text: FILE_UNAUTHORIZED, isError: true };
    if (signal.aborted) return { text: TTS_CANCELLED, isError: true };
    const tab = managers.tab.byLabel(identity.sourceId);
    if (tab?.remote) return speakRemotely(managers, tab.label, command);
    const root = harnessFileRoot({ workspaceDir: tab?.workspaceDir }, managers.tab.launchDir);
    try {
      const outcome = await runTts(root, command, {
        tokens: getProjectTokens(),
        fetch: globalThis.fetch,
        signal,
        reportDisabled: reportProviderDisabled(managers, identity.sourceId, 'TTS'),
      });
      return { text: outcome.text, isError: outcome.kind === 'failure' };
    } catch (error) {
      if (signal.aborted) return { text: TTS_CANCELLED, isError: true };
      throw error;
    }
  };
}

export function createFarSideTtsExecutor(workspaceDir: string, tokens: ProjectTokens): TypedToolExecutor<TtsCommand> {
  return async (_name, command, signal) => {
    if (signal.aborted) return { text: TTS_CANCELLED, isError: true };
    try {
      const outcome = await runTts(workspaceDir, command, { tokens, fetch: globalThis.fetch, signal });
      return { text: outcome.text, isError: outcome.kind === 'failure' };
    } catch (error) {
      if (signal.aborted) return { text: TTS_CANCELLED, isError: true };
      throw error;
    }
  };
}
