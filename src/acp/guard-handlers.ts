import type { AcpLoopHandlers, AcpLoopSession, AcpSession } from './types.js';

// Late callbacks from a reset or closed session must not rewrite its successor's response.
export function guardAcpHandlers(handlers: AcpLoopHandlers, active: () => boolean): AcpLoopHandlers {
  return {
    startTurn: (first) => { if (active()) handlers.startTurn(first); },
    chunk: (text) => { if (active()) handlers.chunk(text); },
    endTurn: (text) => { if (active()) handlers.endTurn(text); },
    startCommand: (command, workspace) => { if (active()) handlers.startCommand?.(command, workspace); },
    ranCommand: (command, result, workspace, refused) => { if (active()) handlers.ranCommand(command, result, workspace, refused); },
    finished: (reason, steps) => { if (active()) handlers.finished(reason, steps); },
    error: (message) => { if (active()) handlers.error(message); },
  };
}

export function guardAcpSession(session: AcpSession, active: () => boolean): AcpLoopSession {
  return {
    prompt: (text, handlers) => {
      if (!active()) return;
      session.prompt(text, {
        onChunk: (chunk) => { if (active()) handlers.onChunk(chunk); },
        onEnd: (reason) => { if (active()) handlers.onEnd(reason); },
        onError: (message) => { if (active()) handlers.onError(message); },
      });
    },
  };
}

type NativeDispatchResult = {
  dispatched: boolean;
  output: string;
  coreResponse?: boolean;
  result?: unknown;
};

export function mapNativeToolResult(result: NativeDispatchResult, command: string): string {
  if (!result.dispatched) throw new Error(`No ACP tool matched command: ${command}`);
  if (typeof result.result === 'string') return result.result;
  if (result.coreResponse) return result.output;
  if (result.result === undefined) return result.output;
  return JSON.stringify(result.result) ?? String(result.result);
}
