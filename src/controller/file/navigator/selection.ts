import { selectionActionFor } from '../../../file/navigator/selection/action.js';
import type { Managers } from '../../../managers.js';
import type { FileSelectionAction } from '../../../protocol.js';

function matchSelectionAction(managers: Managers, label: string, paths: string[]) {
  const tab = managers.tab.byLabel(label);
  if (!tab || tab.files?.remote) return null;
  const root = managers.fileNavigator.rootOf(label);
  if (root === undefined) return null;
  const match = selectionActionFor(managers.plugins.declarations, root, paths);
  return match && { label, match };
}

export function fileNavigatorSelectionAction(
  managers: Managers, label: string, paths: string[],
): FileSelectionAction | null {
  const resolved = matchSelectionAction(managers, label, paths);
  return resolved ? { label: resolved.match.label, action: resolved.match.action } : null;
}

export function runFileNavigatorSelectionAction(
  managers: Managers, label: string, paths: string[], action: string,
): void {
  const resolved = matchSelectionAction(managers, label, paths);
  if (!resolved) return;
  void managers.plugins.runSelectionAction(
    resolved.match.plugin, action, resolved.match.paths,
    { label: resolved.label, command: resolved.match.label },
  );
}
