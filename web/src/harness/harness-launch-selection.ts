import type { HarnessLaunchView } from '@shared/protocol';
import { checkKeepAliveSetting, readKeepAliveMinutes } from '@shared/harness/keep-alive-setting';
import type { HarnessLaunchFields } from './harness-launch-command';

// Whether `name` accepts auto-approve (`-y`), read from the catalog the server delivers so the
// dialog only ever builds a command the command parser will accept.
export function autoApproveSupported(view: HarnessLaunchView, name: string): boolean {
  return view.autoApprove.includes(name);
}

// Whether `name` accepts auto-resume (`--auto-resume`), read from the same delivered catalog.
export function autoResumeSupported(view: HarnessLaunchView, name: string): boolean {
  return view.autoResume.includes(name);
}

// Whether an effort can be chosen: an opencode effort is a variant of a named model, so it needs one
// selected first; the server refuses an opencode effort without a model.
export function effortSupported(name: string, model: string): boolean {
  return name !== 'opencode' || model.trim() !== '';
}

export function initialFields(view: HarnessLaunchView): HarnessLaunchFields {
  const name = view.names[0] ?? 'claude';
  return {
    name, role: '', label: '', workspace: true, offline: false, browser: true, mcp: true, memory: true,
    autoApprove: autoApproveSupported(view, name), autoResume: autoResumeSupported(view, name),
    keepAlive: '', keepAliveLimit: '', model: '', effort: '',
  };
}

export function modelValid(view: HarnessLaunchView, name: string, model: string): boolean {
  const text = model.trim();
  return text === '' || (view.models[name] ?? []).includes(text);
}

// Whether a role can be launched from the delivered list: empty is `(none)`, anything else must be
// one of the delivered stored spellings.
export function roleValid(view: HarnessLaunchView, role: string): boolean {
  return role === '' || view.launchableRoleNames.includes(role);
}

export function keepAliveValid(keepAlive: string, keepAliveLimit: string): boolean {
  const interval = keepAlive.trim();
  const limit = keepAliveLimit.trim();
  const minutes = interval === '' ? undefined : readKeepAliveMinutes(interval);
  const limitMinutes = limit === '' ? undefined : readKeepAliveMinutes(limit);
  if ((interval !== '' && minutes === undefined) || (limit !== '' && limitMinutes === undefined)) return false;
  return checkKeepAliveSetting(minutes, limitMinutes) === undefined;
}

// The per-harness auto-approve/auto-resume forcing for the retained harness name: cleared when the
// harness does not support it, restored when a harness change lands on one that does. Skipped while
// a role is chosen, where both are walk-wide preferences instead.
function applyPerHarnessAutoRules(
  next: HarnessLaunchFields,
  previous: HarnessLaunchFields,
  patch: Partial<HarnessLaunchFields>,
  view: HarnessLaunchView,
): void {
  if (!autoApproveSupported(view, next.name)) next.autoApprove = false;
  else if (patch.name !== undefined && !autoApproveSupported(view, previous.name)) next.autoApprove = true;
  if (!autoResumeSupported(view, next.name)) next.autoResume = false;
  else if (patch.name !== undefined && !autoResumeSupported(view, previous.name)) next.autoResume = true;
}

export function nextFields(
  previous: HarnessLaunchFields,
  patch: Partial<HarnessLaunchFields>,
  view: HarnessLaunchView,
): HarnessLaunchFields {
  const next = { ...previous, ...patch };
  if (patch.role !== undefined && patch.role !== '' && !roleValid(view, patch.role)) next.role = '';
  const enteringRole = previous.role === '' && next.role !== '';
  if (enteringRole) {
    next.model = '';
    next.effort = '';
    next.autoApprove = true;
    next.autoResume = true;
  }
  if (next.keepAlive.trim() === '') next.keepAliveLimit = '';
  if (patch.name !== undefined && !modelValid(view, next.name, next.model)) next.model = '';
  if (next.role === '') applyPerHarnessAutoRules(next, previous, patch, view);
  if (next.offline) next.mcp = false;
  else if (patch.offline !== undefined && previous.offline) next.mcp = true;
  if (!next.mcp) next.memory = false;
  else if (!previous.mcp) next.memory = true;
  if (!effortSupported(next.name, next.model)) next.effort = '';
  return next;
}
