import type { AcpSession, AcpPromptResult } from './types.js';
import { connectAcp } from './index.js';
import { createRemoteAcpSession, type RemoteAcpSession } from '../remote/acp-session.js';
import { acpLaunchForEntry } from './launch.js';
import type { RoleEntry } from '../plugins/roles/shared.js';
import type { Managers } from '../managers.js';
import { settleAcpPrompt } from './response.js';
import { closeSubagentSession } from './subagent-delivery.js';
import { tabRuntime } from '../tab/runtime.js';
import type { TabRuntime } from '../tab/types.js';
import { acpActivity, type AcpActivityKind } from './activity.js';
import { beginCoreRecord, closeCoreRecord, coreActivity } from './record-feed.js';
import { DEFAULT_ACP_ROLE, type AcpRole } from './role.js';
import { acpRoleRuntime, existingAcpRoleRuntime, type AcpSessionHolder } from './role-state.js';

type ConnectHooks = { onError: (message: string) => void; onConnect: () => void };
type Handshake = 'connecting' | 'idle' | 'published' | 'failed';
type Session = AcpSession | RemoteAcpSession;

export class AcpSessionManager {
  private sessionCounter = 0;
  private remoteCounter = 0;

  constructor(protected managers: Managers) {}

  has(label: string, role: AcpRole = DEFAULT_ACP_ROLE): boolean { return this.holderOf(label, role) !== undefined; }

  label(label: string, role: AcpRole = DEFAULT_ACP_ROLE): string | undefined {
    return this.holderOf(label, role)?.model;
  }

  sessionIdentity(label: string, role: AcpRole = DEFAULT_ACP_ROLE): string | undefined {
    const holder = this.holderOf(label, role);
    return holder?.closing ? undefined : holder?.identity;
  }

  providerSessionId(label: string, role: AcpRole = DEFAULT_ACP_ROLE): string | undefined {
    const holder = this.holderOf(label, role);
    if (holder?.providerId === undefined) return undefined;
    const runtime = this.managers.tab.byLabel(label)?.runtime;
    return runtime && !runtime.closing ? holder.providerId : undefined;
  }

  session(
    label: string, cwd: string, entry: RoleEntry, hooks: ConnectHooks, role: AcpRole = DEFAULT_ACP_ROLE,
  ): Session {
    const tab = this.managers.tab.byLabel(label);
    if (!tab) throw new Error('Tab not found');
    const runtime = tabRuntime(tab);
    const roleRuntime = acpRoleRuntime(runtime, role);
    const existing = roleRuntime.sessionHolder;
    if (existing?.session) return existing.session;
    const launch = acpLaunchForEntry(entry);
    if (!launch) throw new Error(`no ACP adapter for harness "${entry.harness}".`);
    const { model } = entry;
    const holder: AcpSessionHolder = { identity: `acp-${++this.sessionCounter}`, entry };
    roleRuntime.sessionHolder = holder;
    const source = {
      kind: 'acp' as const, role, model, ownerLabel: label, ownerName: tab.title ?? label,
      ...(tab.remote && { host: tab.remote.host }),
    };
    const current = () => existingAcpRoleRuntime(runtime, role)?.sessionHolder === holder
      && !runtime.closing && !holder.closing;
    const onSessionStarted = (providerId: string) => {
      if (current()) holder.providerId = providerId;
    };
    let handshake: Handshake = 'connecting';
    let failure: string | undefined;
    const publish = () => {
      if (!current() || handshake === 'failed' || handshake === 'published') return;
      handshake = 'published';
      beginCoreRecord(this.managers.acpRecords, runtime, source);
      holder.model = model;
      hooks.onConnect();
    };
    const fail = (message: string) => {
      if (handshake === 'failed') return;
      handshake = 'failed';
      hooks.onError(message);
    };
    const onError = (message: string) => {
      if (!current() || handshake === 'failed') return;
      if (handshake === 'connecting') {
        failure = message;
        return;
      }
      fail(message);
    };
    const onConnect = () => {
      if (!current() || handshake === 'failed' || handshake === 'published') return;
      const pending = failure;
      failure = undefined;
      publish();
      if (pending !== undefined) fail(pending);
    };
    const activity = (kind: AcpActivityKind, text: string) => {
      if (current()) coreActivity(this.managers.acpRecords, runtime, kind, text, role);
    };
    const channel = tab.remote ? this.managers.remote.get(label) : undefined;
    try {
      holder.session = channel
        ? createRemoteAcpSession(channel, { ...launch, id: `racp${++this.remoteCounter}`, offline: tab.offline }, {
          onError, onConnect, onSessionStarted, onActivity: activity,
          onTransportLost: () => {
            const result = { answered: false as const, error: 'Remote connection lost.' };
            onError(result.error);
            this.closeTab(label, result);
          },
        })
        : connectAcp({
          ...launch, cwd, onError, onConnect, onSessionStarted, workspaceDir: tab.workspaceDir, offline: tab.offline,
          onActivity: (update) => {
            const classified = acpActivity(update);
            if (classified) activity(classified.kind, classified.text);
          },
        });
      if (!current()) holder.session.kill();
      else if (handshake === 'connecting') {
        handshake = 'idle';
        if (failure !== undefined) {
          const pending = failure;
          failure = undefined;
          fail(pending);
        }
      }
      return holder.session;
    } catch (error) {
      this.deleteSession(runtime, role, holder);
      holder.session?.kill();
      throw error;
    }
  }

  close(
    label: string, output?: AcpPromptResult | string, role: AcpRole = DEFAULT_ACP_ROLE,
  ): boolean {
    const settled = typeof output === 'string'
      ? { answered: false as const, error: output }
      : output ?? { answered: false as const, error: 'ACP session closed.' };
    const holder = this.holderOf(label, role);
    const runtime = this.managers.tab.byLabel(label)?.runtime;
    if (holder) holder.closing = true;
    closeSubagentSession(this.managers, label, role, runtime, holder?.identity);
    settleAcpPrompt(this.managers, label, settled, () => {
      if (runtime) closeCoreRecord(this.managers.acpRecords, runtime, role);
      this.deleteSession(runtime, role, holder);
      holder?.session?.kill();
    }, role);
    return holder !== undefined;
  }

  closeTab(label: string, output?: AcpPromptResult | string): void {
    const runtime = this.managers.tab.byLabel(label)?.runtime;
    const roles = Object.entries(runtime?.acpRoles ?? {})
      .filter(([, state]) => state?.sessionHolder !== undefined)
      .map(([role]) => role);
    for (const role of roles) this.close(label, output, role);
  }

  closeAll(): void {
    for (const tab of this.managers.tab.tabs) this.closeTab(tab.label);
  }

  dispose(): void { this.closeAll(); }

  protected currentSession(label: string, role: AcpRole = DEFAULT_ACP_ROLE): Session | undefined {
    return this.holderOf(label, role)?.session;
  }

  // The role entry the tab's open session was launched from, while that session is still the tab's.
  protected entryOf(label: string, role: AcpRole = DEFAULT_ACP_ROLE): RoleEntry | undefined {
    const holder = this.holderOf(label, role);
    const current = holder?.session !== undefined && !holder.closing;
    return current ? holder.entry : undefined;
  }

  protected isCurrent(label: string, session: Session, role: AcpRole = DEFAULT_ACP_ROLE): boolean {
    const holder = this.holderOf(label, role);
    return holder?.session === session && !holder.closing;
  }

  private holderOf(label: string, role: AcpRole): AcpSessionHolder | undefined {
    const runtime = this.managers.tab.byLabel(label)?.runtime;
    return runtime ? existingAcpRoleRuntime(runtime, role)?.sessionHolder : undefined;
  }

  private deleteSession(runtime: TabRuntime | undefined, role: AcpRole, holder?: AcpSessionHolder): void {
    if (!runtime || !holder) return;
    const state = existingAcpRoleRuntime(runtime, role);
    if (state?.sessionHolder === holder) delete state.sessionHolder;
  }
}
