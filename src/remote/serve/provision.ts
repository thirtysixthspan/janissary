import { homedir } from 'node:os';
import { LocalFileSystemPort } from '../../file-navigator/filesystem-port.js';
import { getProjectTokens, type ProjectTokens } from '../../project/tokens.js';
import { setGitIdentity, type GitIdentity } from '../../git/identity.js';
import { sandboxNotice } from '../../sandbox/index.js';
import { workspaceCloneOptions } from '../../workspace/clone-depth.js';
import { workspacePath } from '../../workspace/index.js';
import type { WorkspaceManager } from '../../workspace/manager.js';
import { workspaceLabelError } from '../../workspace/label.js';
import { hasLeftoverWorkspace, isWorkspaceRunning, removeLeftoverWorkspace } from '../../launch-name/leftover.js';
import { invalidNameRefusal } from '../../launch-name/messages.js';
import { errorText } from '../../error-text.js';
import type { ModelCatalog } from '../../models/catalog-file.js';
import type { ServerFrame } from '../protocol-frames.js';
import { RemoteProcesses } from './processes/index.js';
import { RemoteAcp } from './acp/index.js';
import { RemoteFileNavigators } from './file-navigator.js';
import { githubTokenNotice, workspaceReadyNotice } from './notice.js';
import type { DetachedPeer } from './detach/index.js';
import { RemoteRunClones } from './run-clones.js';
import { RemoteDelegation } from './delegation/index.js';

// `RemoteServer.provision`, split out the way `detach/query.ts` was, to keep `index.ts` under
// the size limit: everything a `provision` frame sets in motion, from the label check through the
// clone to the workspace's process, navigator, and ACP hosts.

export type ProvisionedWorkspace = {
  dir: string;
  processes: RemoteProcesses;
  files: RemoteFileNavigators;
  acp: RemoteAcp;
  runClones: RemoteRunClones;
  delegation: RemoteDelegation;
};

export type ProvisionContext = {
  emit: (frame: ServerFrame) => void;
  workspaces: WorkspaceManager;
  peer: DetachedPeer | undefined;
  // A workspace is already provisioned here, or this server is shutting down.
  idle: () => boolean;
  stopping: () => boolean;
  provisioned: (workspace: ProvisionedWorkspace) => void;
  followTranscript?: (id: string, harness: string, dir: string, sessionId?: string) => void;
  forgetTranscript?: (id: string) => void;
};

/**
 * Check the label, then clone the project root's `origin` into `.janissary/workspace/<label>` under
 * this root, using the very same `WorkspaceManager` the local server uses for a `-w` launch.
 *
 * A label that cannot name one folder under the workspace base is answered with `workspace-failed`
 * before any path is built from it. A label with a live owner on this host is refused with `name-in-use` and nothing is provisioned. A
 * leftover folder under it with nothing running is removed first — a failed removal is refused the
 * same way, carrying the path and the reason — and a successful one is reported on `workspace-ready`.
 * The label goes into this peer's record before the clone starts, so a second provision of it on
 * this host from here on sees it running. A leftover is only removed once the clone's repository and
 * `origin` check passes; otherwise the failure is answered and the leftover kept.
 */
export async function provisionRemoteWorkspace(
  context: ProvisionContext, label: string, forwarded: ProjectTokens, identity: GitIdentity,
  cloned?: { url: string; path: string }, depth?: number, catalog: ModelCatalog = {},
): Promise<void> {
  const { emit, workspaces } = context;
  if (!context.idle()) return;
  const invalid = workspaceLabelError(label);
  if (invalid !== undefined) { emit({ type: 'workspace-failed', message: invalidNameRefusal(label, invalid) }); return; }
  if (isWorkspaceRunning(label, () => false)) { emit({ type: 'name-in-use', label }); return; }
  const leftover = hasLeftoverWorkspace(label) ? workspacePath(label) : undefined;
  const blocked = leftover === undefined ? undefined : workspaces.preflight();
  if (blocked !== undefined) { emit({ type: 'workspace-failed', message: blocked }); return; }
  const failure = removeLeftoverWorkspace(label);
  if (failure !== undefined) { emit({ type: 'name-in-use', label, path: workspacePath(label), reason: failure }); return; }
  context.peer?.setLabel(label);
  const own = getProjectTokens();
  // Per token, a forwarded value wins and this machine's own file is the fallback — spreading own
  // first and forwarded over it says exactly that, since `loadProjectTokens` omits absent
  // credentials rather than storing them as undefined.
  //
  // Only the GitHub credential gets a notice. A missing harness credential announces itself in
  // that harness's own output the moment it starts, and most remote launches have none configured
  // on either machine and are working as intended, so a mirrored notice would speak on the
  // ordinary case rather than warn about anything.
  const tokens = { ...own, ...forwarded };
  // The clone fetches with the same GitHub credential the workspace's processes will get, so a host
  // with no GitHub access of its own can still clone a private repository.
  const startedAt = performance.now();
  const result = depth === undefined
    ? workspaces.create(label, tokens.github)
    : workspaces.create(label, tokens.github, workspaceCloneOptions(depth));
  if ('error' in result) { emit({ type: 'workspace-failed', message: result.error }); return; }
  try {
    await result.ready;
  } catch (error) {
    emit({ type: 'workspace-failed', message: errorText(error) });
    return;
  }
  if (context.stopping()) { workspaces.removeAll(); return; }
  const elapsedMs = performance.now() - startedAt;
  // The identity, unlike the tokens, is replaced whole or not at all: a name from the local
  // machine paired with an email from this one belongs to nobody, so a forwarded identity either
  // stands on its own or this machine's own stays as the fallback.
  if (Object.keys(identity).length > 0) setGitIdentity(identity);
  // Built only after main readiness, from the already-merged tokens and the main label, so no
  // service is published for a failed or stopped main provisioning.
  const runClones = new RemoteRunClones(workspaces, tokens, label);
  const processes = new RemoteProcesses(emit, result.dir, label, tokens, workspacePath(''));
  const delegation = new RemoteDelegation({
    processes, runClones, send: emit, catalog,
    followTranscript: context.followTranscript, forgetTranscript: context.forgetTranscript,
  });
  processes.attachDelegation(delegation);
  context.provisioned({
    dir: result.dir,
    processes,
    files: new RemoteFileNavigators(emit, result.dir, new LocalFileSystemPort(), tokens, workspacePath('')),
    acp: new RemoteAcp(emit, result.dir, tokens, (selector) => runClones.lookup(selector)),
    runClones,
    delegation,
  });
  emit({
    type: 'workspace-ready',
    dir: result.dir,
    home: homedir(),
    notice: workspaceReadyNotice(sandboxNotice(), githubTokenNotice(forwarded.github, own.github), result.oauthNotice),
    ...(leftover !== undefined && { cleaned: leftover }),
    ...(cloned !== undefined && { cloned }),
    elapsedMs,
  });
}
