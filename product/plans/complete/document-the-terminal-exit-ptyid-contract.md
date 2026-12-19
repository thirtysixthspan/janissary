# Document the top-level `ptyId` payload contract behind the terminal-exit close

**Complexity: 3/10** — 8 requirements, 5 test scenarios, ~4 added comment lines across 2 files (p=4.61)

## Goal

The host's terminal-exit close finds the terminal a plugin tab owns by reading a top-level string `ptyId` from that tab's own payload, but neither the published client `close()` comment nor the server terminal comments say so, and the reader has no test of its own. A plugin that stores its terminal id under another name, or nested, would call `close({ terminalExited })` and its tab would silently stay open with a dead terminal. This change states the contract where plugin authors read it and pins the reader beside its module, with no behavior change.

## Requirements

1. The comment above `close(reason?: { terminalExited: string }): void;` in the published client API states that the host honours `terminalExited` only when the tab's own payload carries that terminal's id as a top-level string `ptyId` and the terminal no longer runs for the tab ("Add a sentence to the comment above `close(...)` in `web/src/plugins/api.ts`").
2. The comment above `TabPluginTerminal` in the server API states that a payload that wants the client's terminal-exit close must keep the returned `ptyId` at its top level under that name ("Add a matching sentence to the comment above `TabPluginTerminal` in `src/plugins/api.ts`").
3. `pluginTabPtyId` returns the id for a plugin-view tab whose payload the plugin's guard accepts and whose top-level `ptyId` is a string.
4. `pluginTabPtyId` returns nothing for a tab whose view is not `plugin`.
5. `pluginTabPtyId` returns nothing for a payload the plugin's guard refuses, even when it carries a string `ptyId`.
6. `pluginTabPtyId` returns nothing for an accepted payload with no `ptyId`.
7. `pluginTabPtyId` returns nothing for an accepted payload whose `ptyId` is not a string, including one nested deeper than the top level.
8. The tab-plugins spec's terminal-exit sentence names the top-level `ptyId` field the host reads.

## Design decisions

- Comments only in `src/plugins/api.ts`, because it already sits at the 200-code-line limit and `max-lines` skips comments ([Assumption 3](#assumptions)).
- Test `pluginTabPtyId` with a stub `{ isPayload }` rather than a real `TabPluginHost`, matching how the colocated tests stub `terminalIdFor` and `provisioning`.
- No behavior change; the reader and `closeTab` stay as they are.

## Preserved behavior

1. A plugin tab other than a shell closes once the terminal its payload names has exited; it must never stay open after a verified exit. Pinned by `closes a plugin tab other than a shell once the terminal its payload names has exited` in `src/controller/tab-adapter.test.ts`.
2. A plugin tab stays open while the terminal its payload names still runs for it; a premature close must never occur. Pinned by `keeps a plugin tab open while the terminal its payload names still runs for it` in `src/controller/tab-adapter.test.ts`.
3. A web server tab whose server exits is closed by the client's terminal-exit close. Pinned by `is reported on mount and then closed by the client's terminal-exit close` in `src/plugins/serve/close-on-exit.test.ts`.

## Assumptions

1. `src/tab/plugin-terminals.ts:32` — `pluginTabPtyId` reads `'ptyId' in payload && typeof payload.ptyId === 'string'` after `plugins.isPayload(tab.plugin.id, payload)`.
2. `src/controller/tab-adapter.ts:47` — `closeTab` compares `pluginTabPtyId(tab, managers.plugins) !== terminalExited` and checks `managers.pty.isRunningFor(terminalExited, [label])`.
3. `src/plugins/api.ts:138` — `export type TabPluginTerminal = { ptyId: string; ... }`; the file's code lines sit at the `max-lines` limit.
4. `web/src/plugins/api.ts:266` — `close(reason?: { terminalExited: string }): void;`.

## Existing functionality

1. `src/tab/plugin-terminals.test.ts:13` — the `pty` stub factory and `describe('ownsTerminal')` show the stub style the new `describe('pluginTabPtyId')` block follows.
2. `src/tab/types.ts:130` — `PluginTabRecord` gives the `plugin` record shape the test fixtures build.

## Implementation steps

1. Add the sentence to the `close()` comment in `web/src/plugins/api.ts` and the sentence to the `TabPluginTerminal` comment in `src/plugins/api.ts`. Build: `$janissary/scripts/run.mjs check-diff`.
2. Add `describe('pluginTabPtyId')` to `src/tab/plugin-terminals.test.ts` covering Requirements 3–7. Build: `$janissary/scripts/run.mjs check-diff`.
3. Update the terminal-exit sentence in `product/specs/tab-plugins.md` to name the top-level `ptyId` field.

## Tests

`src/tab/plugin-terminals.test.ts`, new `describe('pluginTabPtyId')`:

- returns the id for an accepted payload with a string top-level `ptyId` (Requirement 3);
- returns nothing for a non-plugin view (Requirement 4);
- returns nothing when the guard refuses the payload (Requirement 5);
- returns nothing for an accepted payload with no `ptyId` (Requirement 6);
- returns nothing for a non-string or nested `ptyId` (Requirement 7).

Requirements 1, 2 and 8 are comment and spec text, verified by reading.

## Out of scope

- Changing how the host locates a plugin tab's terminal, for example from the PTY registry.
- Editing `documentation/developer-documentation/tab-plugins.md`; user and developer documentation is owned by `update-documentation.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read the `close()` comment in `web/src/plugins/api.ts`, the `TabPluginTerminal` comment in `src/plugins/api.ts`, and the terminal-exit sentence in `product/specs/tab-plugins.md`, and confirm all three name a top-level string `ptyId` in the tab's own payload; a comment that omits "top-level" or the field name shows the edit is incomplete.
