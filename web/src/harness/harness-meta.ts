import type { HarnessView } from '@shared/protocol';
import { keepAliveLabel } from './keep-alive-label';

type DisplayedWorkspace = { name: string; remainder: string };

export function workspaceFromDisplay(cwdDisplay: string | undefined): DisplayedWorkspace | undefined {
  if (cwdDisplay === undefined || !cwdDisplay.startsWith('$workspace/')) return undefined;
  const rest = cwdDisplay.slice('$workspace/'.length);
  const slash = rest.indexOf('/');
  const name = slash === -1 ? rest : rest.slice(0, slash);
  if (!name) return undefined;
  return { name, remainder: slash === -1 ? '' : rest.slice(slash + 1) };
}

export function modelLastSegment(model: string): string {
  return model.slice(model.lastIndexOf('/') + 1);
}

export function hasWorkspace(flags: string[] | undefined): boolean {
  return flags?.some((flag) => flag === 'workspaced' || flag === 'provisioning') ?? false;
}

export function flagLabel(
  flag: string,
  defaultLabel: string,
  workspace: DisplayedWorkspace | undefined,
  keepAlive: HarnessView['keepAlive'],
): string {
  if (flag === 'workspaced' && workspace !== undefined) return `Workspace: ${workspace.name}`;
  if ((flag === 'keepAlive' || flag === 'keepAliveActive') && keepAlive !== undefined) return keepAliveLabel(keepAlive);
  return defaultLabel;
}
