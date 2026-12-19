import { poolCandidates, suffixCandidates } from '../launch-name/check.js';
import { resolveLocalLaunchName } from '../launch-name/local.js';
import { notify } from '../notifications/index.js';
import { isInsideRoot } from './files.js';
import { TabPluginRejection } from './api-capabilities.js';
import type { TabPluginLaunchFactory, TabPluginLaunchRequest, TabPluginLaunchResult } from './api-launch.js';
import type { LaunchInput } from './launch-tab.js';
import { launchLabelCandidates } from './launch-tab-label.js';

export function* poolThenPrefix(prefix: string): Generator<string> {
  yield* poolCandidates();
  yield* suffixCandidates(prefix);
}

export function adoptRemotePluginTab(
  input: LaunchInput, instanceKey: string, request: TabPluginLaunchRequest, factory: TabPluginLaunchFactory,
): TabPluginLaunchResult | undefined {
  const { managers, origin, declaration } = input;
  if (!input.adoptPtyId) throw new TabPluginRejection('Remote process adoption is only available during reattach.');
  const adopt = request.remote && 'adopt' in request.remote ? request.remote.adopt : undefined;
  const source = managers.tab.byLabel(origin.label);
  if (!adopt || !source?.remote) throw new TabPluginRejection('A remote process can only be adopted from its resumed channel.');
  if (adopt.ptyId !== input.adoptPtyId) throw new TabPluginRejection('Remote process adoption must match the reattach record.');
  const label = request.name?.trim() ?? '';
  if (!label) throw new TabPluginRejection('An adopted remote process needs its recorded tab label.');
  if (!managers.remote.attach(label, origin.label)) return undefined;
  try {
    managers.tab.openPluginTab(
      declaration.id, declaration.tabLabelPrefix, instanceKey, declaration.payloadSchemaVersion, origin.label,
      (resources) => {
        const payload = factory(resources, {
          label, cwd: adopt.cwd, workspaceDir: adopt.workspaceDir, host: adopt.host,
        });
        input.validate(payload);
        return payload;
      },
      { label, cwd: adopt.cwd, remote: source.remote,
        workspace: { dir: adopt.workspaceDir, offline: adopt.offline }, recordedPtyId: adopt.ptyId,
        ...(request.group !== undefined && { group: request.group }) },
    );
  } catch (error) {
    managers.remote.release(label);
    throw error;
  }
  return managers.tab.pluginTabByInstanceKey(declaration.id, instanceKey)?.label === label ? { label } : undefined;
}

export function launchJoinedRemotePluginTab(
  input: LaunchInput, instanceKey: string, request: TabPluginLaunchRequest, factory: TabPluginLaunchFactory,
): TabPluginLaunchResult | undefined {
  const { managers, origin, declaration } = input;
  // The tab whose channel is joined: the one the request named, or the tab the call came from. A
  // join naming a third tab is how a command reaches a workspace belonging to a tab it was not typed
  // in; the tab it names must be the one riding a channel, since that is where the workspace lives.
  const join = request.remote && 'join' in request.remote ? request.remote : undefined;
  const sourceLabel = join?.label ?? origin.label;
  const source = managers.tab.byLabel(sourceLabel);
  if (!source?.remote) throw new TabPluginRejection('A remote workspace can only be joined from a remote tab.');
  const workspaceDir = managers.remote.workspaceOf(sourceLabel);
  if (workspaceDir === undefined) throw new TabPluginRejection('The remote workspace is not ready yet.');
  const unavailable = () => notify(managers, 'manual', sourceLabel, 'The remote workspace is no longer available.');
  if (managers.remote.reconnectingOf(sourceLabel)) { unavailable(); return undefined; }

  const name = request.name?.trim() ?? '';
  const explicit = name !== '';
  const label = resolveLocalLaunchName(managers, {
    creator: sourceLabel, name, explicit, workspace: false,
    ...(!explicit && { candidates: launchLabelCandidates(declaration) }),
  });
  if (label === undefined) return undefined;
  if (!managers.remote.attach(label, sourceLabel)) { unavailable(); return undefined; }

  // A projected child's run clone is a sibling of the entry workspace under the same far-side
  // workspace base, never inside it — but it is the source tab's own place, so a tab joined
  // from a nested child shown in its metadatabar starts in the child's clone, in the child's
  // workspace, rather than at the caller's root in the caller's workspace. Until the child's
  // directory is known the entry workspace is both, exactly as before.
  const childDir = managers.remote.projectedChildOf?.(sourceLabel)?.directory;
  const startWorkspaceDir = childDir ?? workspaceDir;
  const sourceCwd = managers.tab.cwdOf(sourceLabel) ?? startWorkspaceDir;
  const cwd = isInsideRoot(startWorkspaceDir, sourceCwd) ? sourceCwd : startWorkspaceDir;
  try {
    managers.tab.openPluginTab(
      declaration.id, declaration.tabLabelPrefix, instanceKey, declaration.payloadSchemaVersion, sourceLabel,
      (resources) => {
        const payload = factory(resources, { label, cwd, workspaceDir: startWorkspaceDir, host: source.remote?.host });
        input.validate(payload);
        return payload;
      },
      { label, cwd, remote: source.remote, ...(request.group !== undefined && { group: request.group }) },
    );
  } catch (error) {
    managers.remote.release(label);
    throw error;
  }
  const opened = managers.tab.pluginTabByInstanceKey(declaration.id, instanceKey)?.label === label;
  if (!opened) {
    managers.remote.release(label);
    return undefined;
  }
  return { label };
}
