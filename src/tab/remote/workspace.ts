import type { Managers } from '../../managers.js';

// The remote workspace a label's terminal confines to. A projected child's own run clone is its
// remote workspace, ahead of the entry workspace its caller owns — the same precedence the origin
// workspace answers.
export function remoteWorkspaceOf(managers: Managers, label: string): { dir: string; offline: boolean } | undefined {
  const dir = managers.remote?.projectedChildOf?.(label)?.directory
    ?? managers.remote?.workspaceOf?.(label);
  if (dir === undefined) return undefined;
  const tab = managers.tab.byLabel(label);
  return { dir, offline: tab?.offline ?? false };
}
