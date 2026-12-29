import type { Managers } from '../managers.js';
import {
  TabPluginRejection,
  type TabPluginActivation,
  type TabPluginDeclaration,
  type TabPluginServerCapabilities,
} from './api/index.js';
import { createPluginContext, type PluginInvocationOptions } from './context.js';
import type { PluginFailureOrigin } from './failure.js';
import { guardPluginCall } from './guard.js';
import type { DeferredPluginCall } from './launch/tab/index.js';
import { withRunAllocationAsync } from './run-allocation.js';
import type { PluginRemoteResources } from './remote/resources.js';

// What one guarded host-to-plugin call produced. `rejected` is the plugin answering a bad request
// and staying enabled; `failed` is the plugin itself breaking and crossing the failure boundary.
export type PluginCallOutcome<Result> =
  | { status: 'ok'; value: Result }
  | { status: 'rejected'; reason: string }
  | { status: 'failed'; error: unknown };

// Runs every queued `openClaimedFiles` target through the host's ordinary `open` pipeline, pinned to
// this plugin's own opener so a declared command can never route a file to somebody else's opener.
// Sequential, so a multi-file glob keeps the sorted order `expandGlob` produced.
async function runOpenRequests(
  managers: Managers,
  declaration: TabPluginDeclaration,
  origin: PluginFailureOrigin,
  targets: readonly string[],
): Promise<void> {
  for (const target of targets) {
    await withRunAllocationAsync(managers, origin.runId, async (registerTab) => {
      if (origin.runId) {
        await managers.openFile.runAs(
          `open ${target}`, origin.command, origin.label, declaration.id, origin.runId, registerTab,
          { invocationId: origin.invocationId },
        );
      } else {
        await managers.openFile.runAs(
          `open ${target}`, origin.command, origin.label, declaration.id, undefined, undefined,
          { invocationId: origin.invocationId },
        );
      }
    });
  }
}

export async function invokePlugin<Result>(
  managers: Managers,
  declaration: TabPluginDeclaration,
  activation: TabPluginActivation,
  origin: PluginFailureOrigin,
  isEnabled: () => boolean,
  timeoutMs: number,
  call: (capabilities: TabPluginServerCapabilities) => Result | Promise<Result>,
  options: PluginInvocationOptions & { remoteResources: PluginRemoteResources },
): Promise<PluginCallOutcome<Result>> {
  // How a failure in a later call is turned into this plugin being disabled is carried by
  // `options.disable`; absent, no capability that runs a handler after this call returns is available.
  const { disable } = options;
  const openRequests: string[] = [];
  const deferred: DeferredPluginCall | undefined = disable && {
    invoke: (later, laterAnswering) => invokePlugin(
      managers, declaration, activation, origin, isEnabled, timeoutMs, later,
      { ...options, answeringLabel: laterAnswering },
    ),
    disable: (error) => { disable(error, origin); },
  };

  let value: Result;
  try {
    // The capabilities are built inside the guarded call because the ones that do host work on the
    // plugin's behalf exempt that work from this deadline, and so need the deadline itself.
    value = await guardPluginCall((deadline) => call(createPluginContext(
      managers, declaration, activation, origin, isEnabled,
      { ...options, openRequests, deadline, deferred },
    )), timeoutMs);
  } catch (error) {
    if (error instanceof TabPluginRejection) return { status: 'rejected', reason: error.message };
    return { status: 'failed', error };
  }

  // Deliberately outside the guarded call: the host owns glob expansion and per-file dispatch, so
  // that work must not count against the plugin's own budget or be attributed to it on timeout.
  if (isEnabled()) await runOpenRequests(managers, declaration, origin, openRequests);
  return { status: 'ok', value };
}
