import { messageBus } from '../bus.js';
import { settleInBackground } from '../background.js';
import { deferred as createDeferred } from '../deferred.js';
import { getGitIdentity } from '../git/identity.js';
import { withoutCredentials } from '../git/repository-url.js';
import { rootRefusalMessage } from '../launch-name/messages.js';
import type { Managers } from '../managers.js';
import { notify } from '../notifications/index.js';
import type { PtySession } from '../pty.js';
import { getProjectTokens } from '../project/tokens.js';
import type { RemoteAddress } from './address.js';
import { Attach, settleEntryReady, terminateRemoteProcess, type RemoteEntry } from './attach.js';
import { RemoteChannel } from './channel/index.js';
import { deferredChannelTransport } from './channel/types.js';
import {
  cloneAnswerEcho, cloneKeyAnswer, clonePromptText, cloningLine, type CloneOfferText,
} from './clone-prompt.js';
import {
  notifyBrowserGone, notifyBrowserStarted, reportRemoteRefusal, reportRemoteWorkspaceReady, reportTruncatedReplay,
} from './manager-reports.js';
import type { RemoteLaunchHandlers } from './manager.js';
import { answerSessionState, handleAttachResult, type RemoteResume } from './resume.js';
import { createMcpRelay } from './mcp-relay.js';
import { createRemoteTranscriptSource } from './transcript-source.js';
import { restoreReadiness, storeReady } from './memory-tabs.js';

export type RemoteEntryFactoryOptions = {
  managers: Managers;
  label: string;
  address: RemoteAddress;
  cwd: string;
  handlers: RemoteLaunchHandlers;
  resume?: RemoteResume;
  nonInteractive?: boolean;
  depth?: number;
  channelClosed: (entry: RemoteEntry) => void;
  sessionsChanged: () => void;
};

// The `janus remote-serve` invocation both `remoteServeCommand` and `remoteCaptureCommand`
// build over ssh, differing only in which non-interactive `-o` flags (if any) precede `-t`.
// Kept as one builder so a fix to the path interpolation or the `$SHELL -ic` quoting cannot land
// in one variant and not the other. A saved endpoint's port joins those options before the
// destination; a saved name is preceded by `--` so a leading hyphen cannot be read as an option.
function sshRemoteCommand(address: RemoteAddress, options: string[] = []): string {
  const serve = `janus remote-serve${address.path ? ` ${address.path}` : ''}`;
  const flags = [...options];
  if (address.port !== undefined) flags.push(`-p ${address.port}`);
  const leading = flags.length > 0 ? `${flags.join(' ')} ` : '';
  const destination = address.hostName === undefined ? address.destination : `-- ${address.destination}`;
  return `ssh ${leading}-t ${destination} '$SHELL -ic "${serve}"'`;
}

export function remoteServeCommand(address: RemoteAddress): string {
  return sshRemoteCommand(address);
}

export function remoteCaptureCommand(address: RemoteAddress): string {
  return sshRemoteCommand(address, ['-o BatchMode=yes', '-o NumberOfPasswordPrompts=0', '-o ConnectTimeout=10']);
}

// The launching project's origin, credential-free, for the far side to check its root against — and
// to find that root again when an attach or a parked-capture query relays into a session there.
export function provisionOrigin(managers: Managers): { origin?: string } {
  const origin = managers.workspace?.origin();
  return origin === undefined ? {} : { origin: withoutCredentials(origin) };
}

export function createRemoteEntry({
  managers, label, address, cwd, handlers, resume, nonInteractive, depth, channelClosed, sessionsChanged,
}: RemoteEntryFactoryOptions): RemoteEntry {
  const state = { resuming: resume !== undefined };
  const transcript = createRemoteTranscriptSource();
  const { promise: ready, resolve: resolveReady, reject: rejectReady } = createDeferred<string>();
  // Readiness may reject before a consumer attaches. Consumers still await the original promise.
  settleInBackground(ready, () => {});
  const deferred: { channel?: RemoteChannel; session?: PtySession } = {};
  const restoredMcpTab = resume?.mcpPtyId === undefined
    ? undefined
    : { originalLabel: resume.workspaceLabel ?? label, label, harness: managers.tab.byLabel(label)?.harness };
  const mcpRelay = createMcpRelay(managers, (frame) => deferred.channel?.send(frame), restoredMcpTab);
  const terminal = (data: string) => messageBus.emit('pty', { type: 'data', id: deferred.session?.id ?? '', data });
  // A clone offer waiting for its y/n, answered by keystrokes typed into the placeholder.
  let offer: CloneOfferText | undefined;

  // Keys typed into the placeholder: ssh's own prompts while the channel authenticates, then only a
  // pending clone offer's answer. Anything else is dropped rather than written into the framed stream.
  const onInput = (data: string) => {
    if (channel.authenticating) { channel.write(data); return; }
    const answer = offer === undefined ? 'ignore' : cloneKeyAnswer(data);
    if (offer === undefined || answer === 'ignore') return;
    const accept = answer === 'accept';
    terminal(cloneAnswerEcho(accept));
    if (accept) terminal(cloningLine(offer));
    offer = undefined;
    channel.send({ type: 'clone-answer', accept });
  };

  const channel = new RemoteChannel(
    deferredChannelTransport(deferred),
    {
      onTerminalData: terminal,
      onAttached: () => {
        if ((entry.attach.active || state.resuming) && channel.sessionId) {
          channel.send({
            type: 'attach', session: channel.sessionId, ...(state.resuming && { restore: true }), ...provisionOrigin(managers),
            ...(resume?.terminate && { terminate: true }),
          });
        } else {
          channel.send({
            type: 'provision', label, tokens: getProjectTokens(), identity: getGitIdentity(), ...provisionOrigin(managers),
            ...(depth !== undefined && { depth }),
          });
        }
      },
      onChildFrame: (frame) => managers.remote.childFrame(entry, frame),
      onFrame: (frame) => {
        switch (frame.type) {
        case 'attach-result': {
          if (frame.accepted && frame.mcpPending !== undefined) mcpRelay.reconcile(frame.mcpPending);
          handleAttachResult(managers, entry, frame, label, resume, state,
            () => reportTruncatedReplay(managers, entry));
          break;
        }
        case 'workspace-ready': {
          settleEntryReady(entry, { workspaceDir: frame.dir, home: frame.home });
          const onReady = entry.handlers.get(label)?.onReady;
          if (frame.home === undefined) onReady?.(frame.dir, frame.notice, frame.cleaned, frame.cloned);
          else onReady?.(frame.dir, frame.notice, frame.cleaned, frame.cloned, frame.home);
          reportRemoteWorkspaceReady(managers, label, address.host, frame.dir, frame.elapsedMs);
          sessionsChanged();
          break;
        }
        case 'clone-offer': { offer = frame; terminal(clonePromptText(frame)); break; }
        case 'root-refused': {
          settleEntryReady(entry, new Error(rootRefusalMessage(label, address.host, frame.refusal)));
          entry.handlers.get(label)?.onRootRefused?.(frame.refusal);
          break;
        }
        case 'workspace-failed': {
          if (entry.settled) { reportRemoteRefusal(managers, entry, frame.message); break; }
          settleEntryReady(entry, new Error(frame.message));
          entry.handlers.get(label)?.onFailed(frame.message);
          break;
        }
        case 'name-in-use': {
          settleEntryReady(entry, new Error(`"${frame.label}" is in use on ${address.host}.`));
          entry.handlers.get(label)?.onNameRefused?.(frame);
          break;
        }
        case 'session-state-result': {
          answerSessionState(entry, frame.processes);
          managers.remote.reconcileChildren(entry, frame.processes);
          restoreReadiness(managers, entry, frame.processes);
          break;
        }
        case 'mcp-call': {
          if (channel.allowsMcpCalls()) mcpRelay.handle(frame);
          else channel.send({ type: 'mcp-result', call: frame.call, text: 'MCP is not enabled for this remote session.', isError: true });
          break;
        }
        case 'mcp-cancel': { mcpRelay.cancel(frame); break; }
        case 'browser-exited': { notifyBrowserGone(managers, frame.id, frame.message); break; }
        case 'browser-started': { notifyBrowserStarted(managers, frame.id); break; }
        default: { transcript.push(frame.blocks, frame.error); }
        }
      },
      onError: (message) => {
        if (entry.attach.active) return;
        if (message.startsWith('Remote janissary speaks protocol version ') || message.startsWith('Remote Node.js is ')) {
          notify(managers, 'launch-refused', label, message);
        }
        settleEntryReady(entry, new Error(message));
        entry.handlers.get(label)?.onFailed(message);
      },
      onClose: () => channelClosed(entry),
      onSqlFrame: (frame) => {
        if (frame.type === 'store-ready') storeReady(managers, entry, frame);
        else if (frame.type === 'sql-artifact-chunk') channel.requests.sqlArtifactChunk(frame);
      },
      onFinalClose: () => mcpRelay.clear(),
      onProcesses: sessionsChanged,
      onSessionExit: (id, owner, harness) => {
        const session = entry.channel.sessionId;
        if (session !== undefined && managers.remote && typeof managers.remote.processExited === 'function') {
          managers.remote.processExited(session, id);
        }
        terminateRemoteProcess(managers, entry, owner ?? label, harness);
        sessionsChanged();
      },
    }, resume?.mcpPtyId,
  );
  deferred.channel = channel;
  if (resume) channel.sessionId = resume.session;

  let generation = 0;
  const connect = () => {
    const current = ++generation;
    deferred.session?.kill();
    channel.replaceTransport({
      get id() { return deferred.session?.id ?? ''; },
      write: (data) => deferred.session?.write(data), kill: () => deferred.session?.kill(),
    });
    deferred.session = managers.pty.spawnTransport(entry.labels.values().next().value ?? label,
      'ssh', nonInteractive ? remoteCaptureCommand(address) : remoteServeCommand(address), resume ? process.cwd() : cwd, {
        onData: (data) => { if (current === generation) channel.receive(data); },
        onExit: () => { if (current === generation) channel.closed(); },
        onInput,
      });
  };
  const entry: RemoteEntry = {
    channel, transcript, address, labels: new Set([label]), runRefs: new Set(), handlers: new Map([[label, handlers]]),
    ready, resolveReady, rejectReady, settled: false, closed: false,
    launchLabel: label, workspaceLabel: resume?.workspaceLabel ?? label,
    attach: new Attach(connect, () => deferred.session?.kill()),
  };
  connect();
  return entry;
}
