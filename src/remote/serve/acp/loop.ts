import { driveToolLoop } from '../../../acp/drive-loop.js';
import type { AcpLoopHandlers, AcpLoopSession, AcpSession, AcpToolHost } from '../../../acp/types.js';
import { runWorkspaceCommandIn } from '../../../acp/workspace-runner.js';
import { deferred, type Deferred } from '../../../deferred.js';
import type { ProjectTokens } from '../../../project/tokens.js';
import type { ClientFrame, ServerFrame } from '../../protocol-frames.js';

type AcpRunFrame = Extract<ClientFrame, { type: 'acp-run' }>;
type AcpToolResultFrame = Extract<ClientFrame, { type: 'acp-tool-result' }>;
type PendingCall = { result: Deferred<string>; command: string; settled: boolean };

export type RemoteLoopHandle = {
  toolResult: (frame: AcpToolResultFrame) => void;
  cancel: () => Promise<void>;
  abort: () => void;
};

export function startRemoteLoop(
  session: AcpSession,
  frame: AcpRunFrame,
  workspaceDir: string,
  tokens: ProjectTokens,
  send: (frame: ServerFrame) => void,
): RemoteLoopHandle {
  const controller = new AbortController();
  const aborted = () => controller.signal.aborted;
  const id = frame.id;
  let requestNumber = 0;
  let cancellation: Promise<void> | undefined;
  const pending = new Map<number, PendingCall>();

  const abort = () => {
    if (aborted()) return;
    controller.abort();
    for (const call of pending.values()) call.result.reject(new Error('ACP: run aborted.'));
    pending.clear();
  };

  const host: AcpToolHost = {
    runWorkspace: (command) => runWorkspaceCommandIn(workspaceDir, command, controller.signal, { tokens }),
    runCaller: (command) => {
      if (aborted()) return '';
      const request = ++requestNumber;
      const result = deferred<string>();
      pending.set(request, { result, command, settled: false });
      send({ type: 'acp-tool-request', id, request, command });
      return result.promise;
    },
  };

  const events: AcpLoopHandlers = {
    startTurn: (first) => { if (!aborted()) send({ type: 'acp-turn', id, phase: 'start', first }); },
    chunk: () => {},
    endTurn: (display) => { if (!aborted()) send({ type: 'acp-turn', id, phase: 'end', display }); },
    ranCommand: (command, result, workspace, refused) => {
      if (aborted()) return;
      for (const [request, call] of pending) {
        if (call.command === command && call.settled) {
          pending.delete(request);
          return;
        }
      }
      send({
        type: 'acp-tool-step', id, command, result,
        workspace: workspace ?? false,
        ...(refused !== undefined && { refused }),
      });
    },
    finished: (reason) => { if (reason !== 'failed' && !aborted()) send({ type: 'acp-run-end', id, reason }); },
    error: (message) => { if (!aborted()) send({ type: 'acp-error', id, message, fatal: false }); },
  };

  const forwarding: AcpLoopSession = {
    prompt: (text, handlers) => {
      session.prompt(text, {
        onChunk: (delta) => {
          handlers.onChunk(delta);
          if (!aborted()) send({ type: 'acp-chunk', id, text: delta });
        },
        onEnd: (stopReason) => { handlers.onEnd(stopReason); },
        onError: (message) => { handlers.onError(message); },
      });
    },
  };

  driveToolLoop(forwarding, frame.text, frame.snapshot, host, events, controller.signal);

  return {
    toolResult: (result) => {
      const call = pending.get(result.request);
      if (call === undefined || call.settled) return;
      call.settled = true;
      if (result.output === undefined) call.result.reject(new Error(result.error));
      else call.result.resolve(result.output);
    },
    cancel: () => {
      if (aborted()) return cancellation ?? Promise.resolve();
      cancellation = (async () => {
        abort();
        await session.cancel();
        send({ type: 'acp-run-end', id, reason: 'cancelled' });
      })();
      return cancellation;
    },
    abort,
  };
}
