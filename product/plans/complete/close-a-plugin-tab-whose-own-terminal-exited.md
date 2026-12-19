# Close a plugin tab whose own terminal exited, not only a shell tab

**Complexity: 3/10** — ~12 added lines across 2 production files, 5 requirements, 6 test scenarios (p=4.61)

## Goal

The web server tab promises that when its server exits on its own, its tab closes as an exited shell tab does.
The serve client asks for that close with `close({ terminalExited: ptyId })`, but the host's terminal-exit close path only recognizes a shell tab's terminal, so the server tab stays open with a dead terminal and a URL nothing serves.
This change makes the host accept a verified terminal-exit close from any plugin tab whose payload names the exited terminal as its own, keeping every refusal the shell path already has.

## Requirements

1. A plugin tab whose validated payload names `terminalExited` as its `ptyId`, and whose terminal no longer runs, closes when the client reports that terminal exited. ("When the server process exits on its own … the tab closes, as an exited shell tab does." — plan requirement 20 of `add-the-serve-web-path-command.md`)
2. A plugin tab whose own terminal still runs for it is not closed by a terminal-exit report naming that terminal. (Proposal: "one whose terminal still runs is not")
3. A terminal-exit report naming a terminal id other than the one the tab's payload names, such as another tab's terminal, does not close the tab. (Proposal: "one naming another tab's terminal id is not")
4. A plugin tab whose payload the plugin's own guard refuses, or whose payload has no string `ptyId`, is not closed by a terminal-exit report. (Proposal Risk: "the ownership and still-running checks must keep refusing")
5. Through the real serve plugin, the real tab manager and the real close adapter, a server tab whose terminal exited is closed by the mount-time `terminal-status` answer followed by the client's terminal-exit close, and posts its one stop notice. (Reviewer note: "every serve test mocks `close`, so add a test that exercises the real close adapter path")

## Design decisions

- Read the tab's terminal from its plugin payload, validated by that plugin's own `isPayload` guard and narrowed to a string `ptyId` field, rather than from the PTY registry: once a terminal exits its registry entry is gone, so the registry cannot say whom an exited terminal belonged to (see Assumption 3).
- Put the reader, `pluginTabPtyId`, in `src/tab/plugin-terminals.ts` beside `ownsTerminal`, because it answers the same question for a plugin tab generally; `shellTabPtyId` stays shell-specific for its other callers.
- Use `pluginTabPtyId` for every plugin tab in `closeTab`, the shell included: for a shell payload it returns the same `ptyId` `shellTabPtyId` does, since the shell plugin's guard is `isShellPayload` (Assumption 4), so the shell path keeps one rule rather than two.
- Keep the `tab.runtime?.closing` and `tab.view !== 'plugin'` guards, the `managers.pty.isRunningFor(terminalExited, [label])` refusal, and the `tab.systemShell` branch exactly as they are.

## Preserved behavior

1. An exited ordinary shell tab still closes directly through `managers.tab.closeTab`, never through `userCloseTab`; pinned by `tab adapter focus › accepts an exited shell generation and closes an ordinary shell directly` in `src/controller/tab-adapter.test.ts`.
2. A stale, still-running, or already-closing shell exit report still closes nothing; pinned by `tab adapter focus › ignores stale, live, and closing shell exit reports` in `src/controller/tab-adapter.test.ts`.
3. A close with no terminal-exit reason still goes through `userCloseTab`; pinned by `tab adapter focus › routes user close requests by label through userCloseTab` in `src/controller/tab-adapter.test.ts`.
4. A server found dead on mount is reported once; pinned by `serve intents › answers terminal-status and reports a server found dead on mount once` in `src/plugins/serve/activate.test.ts`.

## Assumptions

1. `src/controller/tab-adapter.ts:47` refuses the close with `if (shellTabPtyId(tab, managers) !== terminalExited || managers.pty.isRunningFor(terminalExited, [label])) return;`.
2. `src/shell/shell-tab-terminal.ts:9` returns nothing for any other plugin: `if (tab?.plugin?.id !== SHELL_PLUGIN_ID) return;`.
3. `src/pseudoterminal-manager.ts:73` answers ownership from the live registry only: `return entry !== undefined && labels.includes(entry.tabLabel);`.
4. `src/plugins/shell/activate.ts:32` validates shell payloads with `isPayload: isShellPayload`, and `src/plugins/host.ts:88` delegates `isPayload(id, payload)` to that plugin's activation.
5. `src/plugins/serve/shared.ts:10` gives the serve payload a `ptyId: string`, which `startServer` in `src/plugins/serve/command.ts` fills from `resources.spawnTerminal`.
6. `web/src/plugins/serve/useServeTerminal.ts:23` and `:81` call `capabilities.close({ terminalExited: ptyId })` on exit and on a dead mount-time status, which `web/src/App.tsx:167` sends as `closeTab` with `terminalExited`.

## Existing functionality

1. `ownsTerminal` in `src/tab/plugin-terminals.ts:20` is the existing generic plugin-terminal question; the new reader sits beside it.
2. `TabPluginHost.isPayload` in `src/plugins/host.ts:88` validates a payload by its plugin's own guard.
3. `src/plugins/terminal-refusal.test.ts` and `src/plugins/close-own-tab.test.ts` build a real `TabManager` and `TabPluginHost` with stand-in PTY and release managers; the integration test follows that fixture style.

## Implementation steps

1. Add `pluginTabPtyId(tab, plugins)` to `src/tab/plugin-terminals.ts`: for a plugin-view tab with a plugin record, it returns the payload's `ptyId` when the plugin's `isPayload` accepts the payload and the payload is an object whose `ptyId` is a string, and nothing otherwise. In `src/controller/tab-adapter.ts`, replace the `shellTabPtyId` call in `closeTab` with it and drop the now unused import. Build: `$janissary/scripts/run.mjs check-diff`.
2. Add the adapter tests and the serve integration test named under Tests. Build: `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/tab-plugins.md` so the `close()` sentence states which terminal-exit reports close a tab. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/controller/tab-adapter.test.ts`, new cases with a serve-shaped plugin tab (plugin id `serve`, payload with `ptyId`): closed when its payload terminal is no longer running (Requirement 1); not closed while that terminal still runs for it (Requirement 2); not closed for a report naming another tab's terminal id (Requirement 3); not closed when the plugin guard refuses the payload (Requirement 4).
- `src/plugins/serve/close-on-exit.test.ts`, new: a real `TabManager`, a real `TabPluginHost` loading the real serve manifest and activation, and a stand-in PTY registry that records ownership by label as the real one does. `serve web site` from a shell tab opens a server tab; once its terminal exits, `terminal-status` answers not running and posts `Web server "serve" stopped.`, and the real `createTabControllerAdapter(managers).closeTab('serve', ptyId)` removes the tab (Requirement 5). While its terminal runs, the same close leaves the tab open (Requirement 2).

## Out of scope

- `shellTabPtyId` and its callers in `src/system-shell.ts` and `src/launch-shell.ts`.
- The serve client's close calls, which are already correct.
- Describing the change in the pull request description: no test name it cites changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.
Then, in a scratch instance, run `serve web --port 1` from a shell tab: python cannot bind a privileged port and exits, so the `serve` tab closes and `Web server "serve" stopped.` appears in the notifications feed. Before this change the tab stays open after the notice, still showing its URL buttons.
