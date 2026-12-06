import type { Managers } from '../managers.js';
import { notify } from '../notifications/index.js';
import { workspaceLabelError } from '../workspace/label.js';
import { checkLaunchName, sameLaunchName } from './check.js';
import { hasLeftoverWorkspace, isWorkspaceRunning, removeLeftoverWorkspace } from './leftover.js';
import { cleanedNotice, invalidNameRefusal, localRunningRefusal, removalFailedRefusal } from './messages.js';
import { isReservedTabLabel, RESERVED_SYSTEM_LABEL_REFUSAL } from '../tab/reserved-label.js';

// The local half of the launch-name check: read the open tabs and the sessions rows, run the pure
// check, and — for a `-w` launch — clear a leftover workspace folder before the clone would land on
// it. Every refusal and cleanup goes to the notifications feed, attributed to `creator`, the tab the
// command was typed in. Nothing reaches a transcript.

export type LocalLaunchName = {
  creator: string;
  name: string;
  explicit: boolean;
  // A local `-w` launch: the name also has to be free of a live workspace owner, and a leftover
  // folder under it is removed. A launch without `-w` creates no workspace and skips both.
  workspace: boolean;
  candidates?: Iterable<string>;
  skip?: readonly string[];
  suffixOnClash?: boolean;
  // Called with the refusal line when the launch is refused, so a caller that must settle a run
  // can report the same reason the notifications feed shows. The notification is posted either way.
  onRefused?: (message: string) => void;
};

// The refusal for an explicit `-w` name that cannot become one workspace folder, checked before
// anything reads or removes a path built from it. A default name is drawn from a fixed set of safe
// names, and a launch without `-w` builds no path, so either keeps any label it likes.
function invalidWorkspaceName(request: LocalLaunchName): string | undefined {
  if (!request.workspace || (!request.explicit && !request.suffixOnClash)) return undefined;
  const reason = workspaceLabelError(request.name);
  return reason === undefined ? undefined : invalidNameRefusal(request.name, reason);
}

function runningCheck(managers: Managers, workspace: boolean): ((name: string) => string | undefined) | undefined {
  if (!workspace) return undefined;
  const tabUses = (dir: string) => managers.tab.tabs.some((tab) => tab.workspaceDir !== undefined
    && sameLaunchName(tab.workspaceDir, dir));
  return (name) => (isWorkspaceRunning(name, tabUses) ? localRunningRefusal(name) : undefined);
}

/**
 * The name a local launch goes ahead under, or undefined once it has been refused (and the refusal
 * posted). A `-w` launch's leftover folder is removed and announced here, before the caller clones.
 */
export function resolveLocalLaunchName(managers: Managers, request: LocalLaunchName): string | undefined {
  if (request.suffixOnClash && isReservedTabLabel(request.name)) {
    refuse(managers, request, RESERVED_SYSTEM_LABEL_REFUSAL);
    return undefined;
  }
  const invalid = invalidWorkspaceName(request);
  if (invalid !== undefined) {
    refuse(managers, request, invalid);
    return undefined;
  }
  const result = checkLaunchName({
    name: request.name,
    explicit: request.explicit,
    tabs: managers.tab.allLabels(),
    rows: managers.sessions.view(),
    candidates: request.candidates,
    skip: request.skip,
    running: runningCheck(managers, request.workspace),
  });
  if (!result.accepted) {
    refuse(managers, request, result.message);
    return undefined;
  }
  if (request.workspace && !clearLeftover(managers, request, result.name)) return undefined;
  return result.name;
}

// Post the refusal and hand the same line to an interested caller. A delegated run settles on the
// line it would otherwise only find in the feed.
function refuse(managers: Managers, request: LocalLaunchName, message: string): void {
  notify(managers, 'launch-refused', request.creator, message);
  request.onRefused?.(message);
}

// Remove a leftover folder under `name`, if there is one. False once a failed removal has been
// posted as the launch's refusal. A launch that cannot clone keeps the leftover and goes on, so the
// caller's `create` fails with the same error it always has and nothing was lost for it.
function clearLeftover(managers: Managers, request: LocalLaunchName, name: string): boolean {
  if (!hasLeftoverWorkspace(name)) return true;
  if (managers.workspace.preflight() !== undefined) return true;
  const failure = removeLeftoverWorkspace(name);
  if (failure !== undefined) {
    refuse(managers, request, removalFailedRefusal(name, failure));
    return false;
  }
  notify(managers, 'launch-workspace-cleaned', request.creator, cleanedNotice(name));
  return true;
}
