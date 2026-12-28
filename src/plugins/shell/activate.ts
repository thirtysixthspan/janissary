import {
  defineIntents,
  noFileOpener,
  type TabPluginActivation,
  type TabPluginHostState,
  type TabPluginIntentEntry,
  type TabPluginServerCapabilities,
} from '../api/index.js';
import {
  isEmptyShellIntent, isShellCommandState, isShellCompleteRequest, isShellCwd, isShellDispatch, isShellTerminalStatusRequest,
  isShellPayload, isShellQueuedCommandRequest,
  type ShellCommandState, type ShellCompleteRequest, type ShellPayload, type ShellQueuedCommand, type ShellQueuedLine,
} from './shared.js';
import { openShellTab } from './open-tab.js';
import { launchShellTab } from './launch-tab.js';
import { spawnShell } from './spawn-shell.js';
import { parseShellArgument } from './parse-argument.js';
import { restartTerminalIntent } from './restart-terminal.js';

let invocationCounter = 0;

// One tab per `shell` command, always. The instance key is minted per invocation rather than derived from the
// directory, so two `shell` commands in the same place are two tabs — a shell is stateful, and refocusing the
// first would take the foreground program and the cwd away from the second.
function nextInstanceKey(): string {
  invocationCounter += 1;
  return `shell-${invocationCounter}`;
}

export function activate(): TabPluginActivation {
  return {
    isPayload: isShellPayload,
    openSibling: (capabilities) => {
      const origin = capabilities.originTab();
      if (!origin) return;
      if (origin.remote) {
        launchShellTab(capabilities, nextInstanceKey(), { name: '', workspace: false, offline: false }, origin.root);
      } else {
        openShellTab(capabilities, nextInstanceKey());
      }
    },
    opener: noFileOpener('shell'),
    reattach: (record, capabilities) => {
      const instanceKey = nextInstanceKey();
      capabilities.launchTab(instanceKey, {
        name: record.label,
        remote: { adopt: {
          ptyId: record.ptyId, cwd: record.cwd, workspaceDir: record.workspace,
          offline: record.offline, host: record.host,
        } },
      }, (resources, start) => ({
        title: 'shell',
        payload: spawnShell(resources, {
          instanceKey, cwd: start.cwd, root: record.workspace,
          workspace: { dir: record.workspace, offline: record.offline },
          hookNonce: record.nonce, host: record.host, prompted: true,
        }),
      }), () => {});
    },
    command: (argument, capabilities) => {
      const origin = capabilities.originTab();
      if (!origin) return;
      const parsed = parseShellArgument(argument);
      if ('error' in parsed) return capabilities.rejectRequest(parsed.error);
      if (origin.remote && parsed.remote !== undefined) {
        capabilities.rejectRequest('Cannot launch a remote shell from a remote tab.');
      }
      const launched = launchShellTab(capabilities, nextInstanceKey(), parsed, origin.root);
      if (launched?.fallbackReason) {
        capabilities.note(`Shell "${launched.label}" has no workspace: ${launched.fallbackReason}.`);
      }
    },
    // The rows the metadata row's status windows render, merged into the payload with `updateTab` —
    // which leaves the tab's label, position, group and instance key alone, so a push never disturbs
    // the tab it is describing. Slices the declaration did not name arrive empty and are written back
    // empty, so a declaration that narrows its claim is not quietly fed the slice it declined.
    hostState: (state: TabPluginHostState, capabilities: TabPluginServerCapabilities) => {
      const current = state.tabPayload;
      // A payload this plugin cannot read is a payload it did not produce, so there is nothing to
      // merge into and nothing to say. The tab reports its own broken payload the moment its intent is
      // answered, which is the same split `rejectRequest` and `reportFailure` already draw.
      if (!isShellPayload(current)) return;
      capabilities.updateTab(state.instanceKey, () => ({
        payload: {
          ...current,
          connections: state.connections as ShellPayload['connections'],
          schedule: state.schedule as ShellPayload['schedule'],
        },
      }));
    },
    // The three routes the client sends. `dispatch` and `complete` exist because the primitives behind
    // them are server capabilities — `dispatchLineWithOutput` and `completeLineAsync` — and a plugin's only
    // channel to the server is an intent, so each capability needs exactly one wire route of its own.
    // One route rather than a resolve-then-decide pair for `dispatch`, so the application's command
    // table is consulted once, in the one place that owns it.
    intent: defineIntents<
      ShellPayload,
      {
        'terminal-status': TabPluginIntentEntry<ShellPayload, { ptyId: string }>;
        'exited-early': TabPluginIntentEntry<ShellPayload, undefined>;
        'restart-terminal': TabPluginIntentEntry<ShellPayload, { ptyId: string }>;
        sibling: TabPluginIntentEntry<ShellPayload, undefined>;
        'command-state': TabPluginIntentEntry<ShellPayload, ShellCommandState>;
        cwd: TabPluginIntentEntry<ShellPayload, string>;
        dispatch: TabPluginIntentEntry<ShellPayload, string>;
        remember: TabPluginIntentEntry<ShellPayload, string>;
        complete: TabPluginIntentEntry<ShellPayload, ShellCompleteRequest>;
        queue: TabPluginIntentEntry<ShellPayload, string>;
        dequeue: TabPluginIntentEntry<ShellPayload, undefined>;
        'dequeue-command': TabPluginIntentEntry<ShellPayload, undefined>;
        'dispatch-command': TabPluginIntentEntry<ShellPayload, { receipt: string; discard?: true }>;
      }
    >('shell', isShellPayload, {
      // Asked once for the attachment's captured PTY id. The server echoes its current generation so
      // a delayed response cannot close a replacement terminal.
      'terminal-status': {
        payload: isShellTerminalStatusRequest,
        run: (tabPayload, _payload, capabilities) => ({
          ptyId: tabPayload.ptyId ?? '',
          running: _payload.ptyId !== tabPayload.ptyId || capabilities.terminalRunning(_payload.ptyId),
        }),
      },
      'exited-early': {
        payload: isEmptyShellIntent,
        run: (tabPayload, _payload, capabilities) => {
          if (!tabPayload.host || tabPayload.prompted) return { reported: false };
          const label = capabilities.originTab()?.label ?? tabPayload.instanceKey;
          capabilities.notifyUser(
            `Failed to start "${label}" on ${tabPayload.host}: zsh exited before its first prompt.`,
            { tab: tabPayload.instanceKey },
          );
          return { reported: true };
        },
      },
      'restart-terminal': restartTerminalIntent,
      // ➕ and `Cmd+T`: another shell beside this one, in the same place. A shell still waiting for its
      // clone has no place yet, so it opens nothing.
      sibling: {
        payload: isEmptyShellIntent,
        run: (tabPayload, _payload, capabilities) => {
          if (tabPayload.provisioning) return { opened: false };
          const origin = capabilities.originTab();
          if (origin?.remote) {
            const launched = launchShellTab(
              capabilities, nextInstanceKey(), { name: '', workspace: false, offline: false }, origin.root,
            );
            return { opened: launched !== undefined };
          }
          openShellTab(capabilities, nextInstanceKey());
          return { opened: true };
        },
      },
      'command-state': {
        payload: isShellCommandState,
        run: (tabPayload, state, capabilities) => {
          if (state.running) capabilities.setUnread(tabPayload.instanceKey, false);
          else if (tabPayload.commandRunning) capabilities.setUnread(tabPayload.instanceKey, true);
          capabilities.setBusy(tabPayload.instanceKey, state.running);
          capabilities.updateTab(tabPayload.instanceKey, () => ({
            payload: { ...tabPayload, commandRunning: state.running },
          }));
          return { updated: true };
        },
      },
      cwd: {
        payload: isShellCwd,
        run: (tabPayload, cwd, capabilities) => {
          capabilities.recordCwd(cwd);
          capabilities.updateTab(tabPayload.instanceKey, () => ({
            payload: { ...tabPayload, cwd, ...(tabPayload.host && { prompted: true }) },
          }));
          return { updated: true };
        },
      },
      dispatch: {
        payload: isShellDispatch,
        run: (_tabPayload, line, capabilities) => capabilities.dispatchLineWithOutput(line),
      },
      // A line the bar recorded in its own history — whichever route it took — enters the global
      // history too, as a line submitted in a plugin tab's bar does.
      remember: {
        payload: isShellDispatch,
        run: (_tabPayload, line, capabilities) => {
          capabilities.recordGlobalHistory(line);
          return { recorded: true };
        },
      },
      complete: {
        payload: isShellCompleteRequest,
        run: (_tabPayload, request, capabilities) =>
          capabilities.completeLineAsync(request.line, request.cursor),
      },
      // A line the bar submitted while zsh was busy, and the next one to run once it is not. The
      // client decides when to drain, because only it hears zsh return to its prompt.
      queue: {
        payload: isShellDispatch,
        run: (_tabPayload, line, capabilities) => {
          capabilities.queueLine(line);
          return { queued: true };
        },
      },
      dequeue: {
        payload: isEmptyShellIntent,
        run: (_tabPayload, _payload, capabilities): ShellQueuedLine => ({ line: capabilities.nextQueuedLine() }),
      },
      'dequeue-command': {
        payload: isEmptyShellIntent,
        run: (_tabPayload, _payload, capabilities): ShellQueuedCommand => capabilities.nextQueuedCommand(),
      },
      'dispatch-command': {
        payload: isShellQueuedCommandRequest,
        run: (_tabPayload, request, capabilities) => capabilities.dispatchQueuedCommand(
          request.receipt,
          request.discard ? { discard: true } : undefined,
        ),
      },
    }),
  };
}
