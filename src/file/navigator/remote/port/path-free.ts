import type { WebFetchCommand } from '../../../../web/fetch/command.js';
import type { WebSearchCommand } from '../../../../web/search/command.js';
import type { TtsCommand } from '../../../../tts/command.js';
import type { RemoteFilesystemOperationResult } from '../../../../remote/filesystem/operations.js';
import type { RemoteRequest } from './git.js';
import { remoteWebFetch, remoteWebSearch } from './reads.js';

export type TtsSpeakResult = RemoteFilesystemOperationResult<'tts'>;

// `RemoteFileSystemPort`'s requests that carry no workspace path, extracted like `port-git.ts` so
// the port stays under the size limit. They take the port's bound request sender and nothing else.
export type RemotePathFreeRequests = {
  webSearch(args: WebSearchCommand): Promise<string>;
  webFetch(args: WebFetchCommand): Promise<string>;
  speak(command: TtsCommand): Promise<TtsSpeakResult>;
};

async function remoteSpeak(request: RemoteRequest, command: TtsCommand): Promise<TtsSpeakResult> {
  const source = command.kind === 'text'
    ? { kind: command.kind, text: command.text }
    : { kind: command.kind, path: command.path };
  const result = await request('tts', {
    ...source,
    provider: command.provider,
    ...(command.model !== undefined && { model: command.model }),
    ...(command.voice !== undefined && { voice: 'id' in command.voice ? { id: command.voice.id } : { name: command.voice.name } }),
    ...(command.format !== undefined && { format: command.format }),
    ...(command.output !== undefined && { output: command.output }),
    play: false,
  });
  return { text: result.text, ok: result.ok };
}

export function createPathFreeRequests(request: RemoteRequest): RemotePathFreeRequests {
  return {
    webSearch: (args) => remoteWebSearch(request, args),
    webFetch: (args) => remoteWebFetch(request, args),
    speak: (command) => remoteSpeak(request, command),
  };
}
