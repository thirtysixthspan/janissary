import { suffixCandidates } from '../launch-name/check.js';
import type { RemoteNameRetry } from '../launch-name/fail-remote.js';
import { resolveLocalLaunchName } from '../launch-name/local.js';
import type { CommandInvocationContext } from '../commands/types.js';
import type { Managers } from '../managers.js';
import type { Tab } from '../tab/types.js';
import { delegatedHarnessLabel } from './delegation/child-label.js';
import type { HarnessLaunch } from './command-parse.js';
import type { BackgroundLaunch } from './spawn-options.js';

export type OpenRetry = { creator: Tab; cwd: string; tried: readonly string[]; systemSchedule?: true; baseLabel?: string };

export type OpenLabel =
  | { label: string; nameRetry: RemoteNameRetry | undefined }
  | { refused: string };

// The launch's tab label from the local name check, and for an `on <address>` launch how a host's
// own name refusal relaunches under the next free name. A refusal is returned as its text, after
// being reported to the background run. The relaunch itself is the manager's `open`, handed in
// because only the manager can reopen the launch under the next tried labels.
export function resolveLaunchLabel(
  managers: Managers,
  launch: HarnessLaunch,
  creator: Tab,
  fallbackCwd: string,
  invocation: CommandInvocationContext | undefined,
  retry: OpenRetry | undefined,
  background: BackgroundLaunch | undefined,
  relaunchOpen: (retry: OpenRetry) => void,
): OpenLabel {
  const { name, workspace, label: label_, remote } = launch;
  const report = background?.report;
  const explicit = label_ !== undefined;
  const tried = retry?.tried ?? [];
  const systemSchedule = invocation?.systemSchedule !== undefined || retry?.systemSchedule === true;
  const defaultLabel = background !== undefined && invocation !== undefined
    ? delegatedHarnessLabel(invocation.runId)
    : name;
  const baseLabel = retry?.baseLabel ?? label_ ?? defaultLabel;
  let refused: string | undefined;
  const label = resolveLocalLaunchName(managers, {
    creator: creator.label,
    name: baseLabel,
    explicit: systemSchedule ? false : explicit,
    workspace: workspace && !remote,
    skip: tried,
    ...(systemSchedule && { candidates: suffixCandidates(baseLabel) }),
    suffixOnClash: systemSchedule || background !== undefined,
    onRefused: (message: string) => { refused = message; report?.({ type: 'refused', message }); },
  });
  if (label === undefined) return { refused: refused ?? 'The launch was refused.' };
  const nameRetry: RemoteNameRetry | undefined = remote && {
    creator: creator.label, explicit: systemSchedule ? false : explicit, tried: [...tried, label],
    ...(systemSchedule && { systemSchedule: true as const, baseLabel }),
    relaunch: (next: readonly string[]) => {
      relaunchOpen({
        creator, cwd: fallbackCwd, tried: next,
        ...(systemSchedule && { systemSchedule: true as const, baseLabel }),
      });
    },
  };
  return { label, nameRetry };
}
