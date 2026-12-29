import type { AcpOptions, AcpSession } from '../acp/types.js';
import { acpActivity, type AcpActivityKind } from '../acp/activity.js';
import type { AcpLaunch } from '../acp/launch.js';
import { connectAcp } from '../acp/index.js';
import { createRemoteAcpSession, type RemoteAcpSession } from '../remote/acp-session.js';
import type { RemoteChannel } from '../remote/channel/index.js';
import { deferred } from '../deferred.js';
import { sandboxWillConfine } from '../sandbox/confinement.js';
import { notify } from '../notifications/index.js';
import type { Managers } from '../managers.js';
import type { AgentRun } from './run.js';

export function createConfinementReporter(managers: Managers, run: AgentRun): (sandboxed: boolean) => void {
  let reported = false;
  return (sandboxed) => {
    if (sandboxed || reported) return;
    reported = true;
    notify(managers, 'manual', run.caller.label, 'Agent: sandboxing is disabled.');
  };
}

export type AgentSessionLease = Readonly<{
  session: AcpSession | RemoteAcpSession;
  dispose: () => Promise<void>;
}>;

export type AgentSessionOptions = Readonly<{
  launch: AcpLaunch;
  executionDir: string;
  offline?: boolean;
  autonomous?: true;
  effort?: AcpOptions['effort'];
  installedSkillDirs?: string[];
  remote?: { channel: RemoteChannel; id: string; workspace?: string };
  onDispose?: (dispose: () => Promise<void>) => void;
  onError: (message: string) => void;
  onSessionStarted?: (id: string) => void;
  onActivity: (kind: AcpActivityKind, text: string) => void;
  onTransportLost: () => void;
  onConfinement: (sandboxed: boolean) => void;
  onTerminated?: () => void;
  active: () => boolean;
  adoptSession?: (lease: AgentSessionLease) => void;
}>;

export function openAgentSession(options: AgentSessionOptions): AgentSessionLease {
  const observations: (() => void)[] = [];
  let buffering = true;
  let valid = true;
  let handle: AcpSession | RemoteAcpSession | undefined;
  let closed: Promise<void> | undefined;
  const construction = deferred<void>();

  const emit = (fn: () => void): void => {
    if (buffering) observations.push(fn);
    else if (valid && options.active()) fn();
  };

  const dispose = (): Promise<void> => {
    closed ??= (async () => {
      await construction.promise;
      valid = false;
      options.onTerminated?.();
      await handle?.shutdown();
    })();
    return closed;
  };
  options.onDispose?.(dispose);

  const hooks = {
    onError: (message: string) => emit(() => options.onError(message)),
    onSessionStarted: (id: string) => emit(() => options.onSessionStarted?.(id)),
  };

  function build(): AcpSession | RemoteAcpSession {
    const { launch, executionDir, offline, remote, autonomous, effort, installedSkillDirs } = options;
    const shared = {
      command: launch.command,
      args: launch.args,
      env: launch.env,
      ...(launch.sessionMeta !== undefined && { sessionMeta: launch.sessionMeta }),
      ...(offline !== undefined && { offline }),
      ...(autonomous !== undefined && { autonomous }),
      ...(effort !== undefined && { effort }),
    };
    if (remote) {
      return createRemoteAcpSession(remote.channel, {
        ...shared, id: remote.id, workspace: remote.workspace,
      }, {
        ...hooks,
        onConnect: (sandboxed) => emit(() => options.onConfinement(sandboxed)),
        onActivity: (kind, text) => emit(() => options.onActivity(kind, text)),
        onTransportLost: () => emit(options.onTransportLost),
      });
    }
    const local = connectAcp({
      ...shared, cwd: executionDir, workspaceDir: executionDir, ...hooks,
      ...(installedSkillDirs !== undefined && { installedSkillDirs }),
      onActivity: (update) => emit(() => {
        const activity = acpActivity(update);
        if (activity) options.onActivity(activity.kind, activity.text);
      }),
    });
    emit(() => options.onConfinement(sandboxWillConfine(executionDir)));
    return local;
  }

  let buildError: unknown;
  let buildFailed = false;
  try { handle = build(); }
  catch (error) { buildError = error; buildFailed = true; }
  finally { construction.resolve(); }

  let lease: AgentSessionLease | undefined;
  if (handle !== undefined) {
    lease = { session: handle, dispose };
    try { options.adoptSession?.(lease); }
    catch (error) { void dispose(); buildError = error; buildFailed = true; }
  }

  buffering = false;
  for (const observation of observations) {
    if (!valid || !options.active()) break;
    observation();
  }
  if (buildFailed) throw buildError;
  return lease!;
}
