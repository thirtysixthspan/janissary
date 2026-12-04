# Make the harness Memory flag a double-click control

**Complexity: 6/10** — ~75 added lines across 4 client files, 17 requirements, 18 scenarios and 1 new component (p=6.35); the detail-0 activation contract and three display states drive it.

## Goal

Turn the existing Memory metadata flag into an accessible control that opens the local harness's own SQL memory tab. A pointer double-click or the native button's keyboard and assistive activation sends one label-only intent; a single pointer click only moves focus. The control renders the availability flags that `double-clicking-on-the-memory-icon-in-the-metadata-bar-of-a-harness-should-open-the-relevant-sqlite-file-in-a-sql-tab-this-should-ideally-work-for-both-local-and-remote-memory-stores-1-local-store-readiness-and-open-intent.md` projects, so the icon cannot look actionable when there is nothing to open. Remote and resumed harnesses keep today's lit, non-pressable picture here; their availability and intent arrive in later subplans.

Source plan: `./product/plans/complete/double-clicking-on-the-memory-icon-in-the-metadata-bar-of-a-harness-should-open-the-relevant-sqlite-file-in-a-sql-tab-this-should-ideally-work-for-both-local-and-remote-memory-stores.md` (the unchanged canonical record of the whole feature).

## Requirements

1. “double clicking on the memory icon in the metadata bar of a harness should open the relevant sqlite file in a sql tab.” One pointer double-click on the icon sends exactly one label-only `openMemoryFor` intent for that harness.
2. “Focus the icon” on a single pointer click. A single pointer click only focuses the icon, with no open intent.
3. “Use a named native button for activation.” When the server projects `memory` and this subplan supplies an open callback, the icon is a native button.
4. The enabled icon's accessible name is `Open memory store`.
5. The enabled icon's tooltip is `Open memory store`.
6. Enter sends one open action through that callback.
7. Space sends one open action through that callback.
8. Assistive activation sends one open action through that callback.
9. The enabled button participates in the normal Tab order.
10. “Show a disabled Memory icon” when the server projects `memoryAbsent`: the icon is muted and inert, with accessible name and tooltip `Memory store has not been created yet.`
11. “Disable the icon while disconnected.” When the server projects `memoryDisconnected`, the icon is muted and inert, with accessible name and tooltip `Connect to the harness to open its memory store.`
12. “Reuse the Recording control.” The icon keeps the brain glyph and the flags-row wrapping from `tabFlagDisplay`.
13. The icon stays immediately after the MCP flag.
14. The enabled icon carries the flat green treatment from `tab-flag--active`.
15. An unavailable icon carries the muted treatment without `tab-flag--active`.
16. “Use existing SQL feedback.” Opening creates no local modal or error surface.
17. A failed open reaches Notifications through the existing server path with the existing error text.

## Design decisions

- `RecordingFlag` at `web/src/shared/RecordingFlag.tsx:26` is the state-split precedent: one piece of state selects an inert `<span` at line 30 or a `<button` at line 36. Its live state opens on a single `onClick` at line 41, so this control mirrors the split only and adds its own gesture contract. (Assumptions 1–2)
- The state comes from the flags `memory`, `memoryAbsent` and `memoryDisconnected` projected by `memoryFlag` at `src/tab/view.ts:251`; `memoryDisconnected` gets a client entry here but is not emitted until `double-clicking-on-the-memory-icon-in-the-metadata-bar-of-a-harness-should-open-the-relevant-sqlite-file-in-a-sql-tab-this-should-ideally-work-for-both-local-and-remote-memory-stores-5-remote-memory-tab-lifecycle.md`, so no running app in this subplan shows a disconnected icon. (Assumption 3)
- Leave `tabFlagDisplay.memory` at `web/src/shared/tab/flag-display.ts:33` unchanged for the remote and resumed lit picture, and add `memoryOpen` (label `Open memory store`, class `tab-flag--active`), `memoryAbsent` and `memoryDisconnected` entries beside it, so one display entry supplies glyph, accessible name, tooltip and treatment for each state. No new entry is marked `pressable`: the host control chooses its own element from the open callback, so another row cannot draw a Memory button with no handler. (Assumption 8)
- Use one native-button `onClick` that sends the open action only when `event.detail === 0` — keyboard and assistive activation arrive as a detail-0 click — and React's `onDoubleClick` for the pointer gesture; a single pointer click has `event.detail >= 1` and is left to the browser to focus the button. Add no `onKeyDown`: the native button already turns Enter and Space into detail-0 clicks, and a key handler would send a second intent. `web/src/plugins/shell/press-focus.ts:26` shows the row's `event.detail` convention and `web/src/shared/status-windows/StatusWindowButton.tsx:21` shows both handlers on one button. (Assumptions 6–7)
- Send the intent added by `double-clicking-on-the-memory-icon-in-the-metadata-bar-of-a-harness-should-open-the-relevant-sqlite-file-in-a-sql-tab-this-should-ideally-work-for-both-local-and-remote-memory-stores-1-local-store-readiness-and-open-intent.md` beside `openRecordingFor` at `src/protocol/core-rpc.ts:75`; this subplan lands after that one and changes no wire type. (Assumption 4)
- Gate the callback in `harnessTabIntents` on an explicit `localMemory` boolean supplied by `HarnessTab` from `remote === undefined` and a projected `memory` flag, so a remote, resumed or no-memory harness never sends an intent for a store it does not own. (Assumptions 5 and 9)
- Put the control in a new module beside `RecordingFlag` rather than growing `HarnessTabMeta.tsx`, which already counts 164 lines against the 200-line `max-lines` rule, and render it at the flag's existing index so MCP ordering cannot change. (Assumption 1)

## Preserved behavior

1. The memory flag still follows MCP immediately in the metadata row, and a harness with no memory flag still shows none. Reject a control that moves the flag, changes its order, or appears for a harness without memory. Keep `web/src/harness/HarnessTabMeta.test.tsx`, “draws the memory flag after the MCP flag in document order”, passing.
2. The recording flag in the same row is still the single-click native control that opens the session recording. Reject a change that replaces, relabels, or reorders `RecordingFlag`. Keep `web/src/harness/HarnessTabMeta.test.tsx`, “renders the recording flag as a pressable button once the tab has a recording”, passing.
3. A remote or resumed tab still shows the lit `memory` picture, not a control. Reject a pressable icon for a harness with no local open callback. Keep `web/src/harness/HarnessTabMeta.test.tsx`, “renders the memory flag as a lit brain icon that is a picture, not a control”, passing.

## Assumptions

1. `web/src/harness/HarnessTabMeta.tsx:73` renders `<RecordingFlag onOpen={onOpenRecording} off={recordingOff} />` immediately before the `flags` map at line 74.
2. `web/src/shared/RecordingFlag.tsx:28` splits on `if (!onOpen || off)` into the inert `<span` at line 30 and the `<button` at line 36, and `web/src/shared/RecordingFlag.tsx:41` opens on a single `onClick`.
3. `src/tab/view.ts:251` defines `memoryFlag` and `src/tab/view.ts:212` includes it in `tabFlags`; the preceding subplan rewrites it to emit `memory` or `memoryAbsent` and never `memoryDisconnected`.
4. `src/protocol/core-rpc.ts:75` declares the label-only `openRecordingFor`; the preceding subplan adds `openMemoryFor` beside it with the same `{ params: { label } }` shape.
5. `web/src/harness/harness-tab-intents.ts:51` sends `client.send({ method: 'openRecordingFor', params: { label } })`, so a label-only intent belongs in this module.
6. `web/src/plugins/shell/press-focus.ts:26` uses `event.detail > 1` to separate a repeated pointer press from the first one.
7. `web/src/shared/status-windows/StatusWindowButton.tsx:21` puts `onClick` and `onDoubleClick` on one native button.
8. `web/src/shared/tab/flag-display.ts:33` defines `memory` with `icon: memoryIcon`, label `Memory` and `className: 'tab-flag--active'`.
9. `web/src/harness/HarnessTab.tsx:81` uses `remote === undefined` to decide whether the tab has a remote session, so a local harness is one with no `remote` view.
10. `product/specs/tabs.md:224` says “It is a picture, not a button” about the memory flag, a claim this subplan narrows to remote and resumed tabs.

## Existing functionality

1. `web/src/shared/RecordingFlag.tsx:26` defines the inert-span/live-button split for a flags-row control.
2. `web/src/shared/tab/flag-display.ts:33` defines the `memory` glyph, label and lit class.
3. `web/src/harness/harness-tab-intents.ts:51` sends the label-only `openRecordingFor` intent.
4. `web/src/harness/HarnessTab.tsx:69` forwards `intents.onOpenFileNavigator` into the row rendered at line 61.
5. `web/src/harness/HarnessTabMeta.tsx:66` holds the `.tab-flags` row, maps `flags` at line 74 and draws the recording control at line 73.
6. `web/src/plugins/shell/press-focus.ts:26` supplies the existing `event.detail` pointer-repeat convention.
7. `web/src/plugins/sql/SqlConsole.tsx:98` sets `autoFocus={active}` on the opened SQL tab's console.
8. `src/plugins/sql/open-tab.ts:23` defines `openDatabase`, which focuses an existing tab with its payload at line 40.

## Implementation steps

1. Add `web/src/shared/MemoryFlag.tsx` beside `web/src/shared/RecordingFlag.tsx`, taking one flag state (`'memory'`, `'memoryAbsent'`, `'memoryDisconnected'` or undefined) and one optional open callback. Render nothing when the state is undefined; render today's plain `tabFlagDisplay.memory` span when the state is `memory` with no callback; render the named button when the state is `memory` with a callback; render the inert span from the matching unavailable entry otherwise. Add the `memoryOpen`, `memoryAbsent` and `memoryDisconnected` entries at `web/src/shared/tab/flag-display.ts:33`, leaving `memory` untouched, and keep web imports extensionless. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.

2. Add optional `onOpenMemory?: () => void` to `AgentTabIntents` and an optional `localMemory?: boolean` argument to `harnessTabIntents` at `web/src/harness/harness-tab-intents.ts:35`; set `onOpenMemory` only when `localMemory` is true, sending `{ method: 'openMemoryFor', params: { label } }` with no other payload. Leave `onOpenRecording` unchanged and extend `web/src/harness/harness-tab-intents.test.ts` with the sent and not-sent cases. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.

3. In `web/src/harness/HarnessTab.tsx`, pass `remote === undefined && flags?.includes('memory') === true` as `localMemory` to `harnessTabIntents` at line 55 and forward `intents.onOpenMemory` to `HarnessTabMeta` at line 61. In `web/src/harness/HarnessTabMeta.tsx`, add one optional `onOpenMemory` prop, import `MemoryFlag`, and replace the generic span in the flag map at lines 74–82 for the three memory flags with `MemoryFlag` fed by the same `flag` and `onOpenMemory`; keep that element at the same index so it stays after MCP, and leave every other flag's span alone. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.

4. Extend `web/src/harness/HarnessTabMeta.test.tsx` for one intent on double-click, no intent on a single click, detail-0 Enter/Space/assistive activation, one intent per double-click, the accessible name and tooltip, Tab-order presence, both unavailable tooltips, inert spans with no tab stop, the retained glyph and row classes, and the unchanged MCP order. Extend `web/src/harness/HarnessTab.test.tsx` for the label-only intent through the real wiring and for no intent on a remote harness. Update the memory flag section of `product/specs/tabs.md` at line 222 and the Memory store id section of `product/specs/harness.md` with the control's states, tooltips and activation, keeping the picture claim for remote and resumed tabs. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.

## User interface

1. The Memory icon sits directly after the MCP icon in the flags row, with the same wrapping and glyph it has today; a harness with no memory flag still shows none.
2. Enabled state: a native `button` named and tooltipped `Open memory store`, drawn with the flat green treatment. A single pointer click only focuses it; a pointer double-click sends one open action; Enter, Space, and assistive activation each send one open action. No key handler is added to the control.
3. Absent state: a muted, inert span named and tooltipped `Memory store has not been created yet.`, with no tab stop.
4. Disconnected state: a muted, inert span named and tooltipped `Connect to the harness to open its memory store.`, with no tab stop; no server in this subplan emits the flag.
5. Remote and resumed tabs show today's lit `memory` picture, not a control.
6. On success the existing SQL tab opens or focuses in the centre strip and its console claims focus through `autoFocus={active}` at `web/src/plugins/sql/SqlConsole.tsx:98`; the control adds no key handling, so Escape keeps its current behavior in whichever surface has focus.
7. While the first page loads the SQL tab shows `Loading…` from `web/src/plugins/sql/grid-view.ts:53`; a failed open reaches Notifications from the server path with no local modal or error surface.

## Tests

1. Requirements 1–9, 13 and 14, and preserved behaviors 1 and 3: `web/src/harness/HarnessTabMeta.test.tsx` covers one intent on double-click, none on single click, detail-0 Enter/Space/assistive activation, the accessible name and tooltip, Tab-order presence, the retained glyph and classes, the green treatment, and the flag's position after MCP; its “draws the memory flag after the MCP flag in document order” and “renders the memory flag as a lit brain icon that is a picture, not a control” tests still pass. `src/tab/view.test.ts` still passes “lists 'memory' directly after 'mcp' for a harness tab launched with memory”.
2. Requirements 10–12 and 15: the same component test covers both inert states, their exact tooltip strings, absence from the tab order, the retained brain glyph and row classes, and the muted treatment.
3. Requirements 1, 16 and 17 end to end, and the remote half of preserved behavior 3: `web/src/harness/HarnessTab.test.tsx` asserts the client sends `openMemoryFor` with the harness label and no extra payload for a local harness with a store, sends nothing for a remote harness, and creates no local error surface; `web/src/harness/harness-tab-intents.test.ts` asserts the label-only send and no send without `localMemory`.
4. Preserved behavior 2: `web/src/harness/HarnessTabMeta.test.tsx` must still pass “renders the recording flag as a pressable button once the tab has a recording”.

## Out of scope

- Remote store readiness, remote disconnection, remote SQL execution, and emitting `memoryDisconnected`; those land in later subplans, and this one only supplies the client's disconnected rendering.
- The server's store identity, availability event, open controller and `openMemoryFor` RPC, delivered by `double-clicking-on-the-memory-icon-in-the-metadata-bar-of-a-harness-should-open-the-relevant-sqlite-file-in-a-sql-tab-this-should-ideally-work-for-both-local-and-remote-memory-stores-1-local-store-readiness-and-open-intent.md`.
- Changing the server's SQL opener or notification text, and changing `tabFlagDisplay.memory` for remote or resumed tabs.
- Store ID copy control, harness context-menu entry, remote support for the typed `memory open` command, and remote snapshots or local copies.
- New keyboard chords beyond native button activation.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read `web/src/shared/MemoryFlag.tsx`, `web/src/shared/tab/flag-display.ts`, `web/src/harness/harness-tab-intents.ts`, `web/src/harness/HarnessTab.tsx` and `web/src/harness/HarnessTabMeta.tsx`; confirm one state selects glyph, label, tooltip and pressability, that `tabFlagDisplay.memory` still supplies the remote picture, and that the only `openMemoryFor` send is the detail-0 or double-click path carrying just the harness label. In a running app, launch `harness codex as memory-local --no-workspace` with default MCP and memory settings: the icon is muted with `Memory store has not been created yet.` After the harness records a note with the memory MCP tool using `JANISSARY_MEMORY`, the icon turns green; a single click only focuses it, a double-click opens exactly one SQL tab with the note in `records`, reopening focuses that same tab, and Enter on the focused icon opens once. The icon must not be tabbable while unavailable, and a remote or resumed harness must still show the unchanged lit picture. A second tab, a click that opens on the first press, a wrong tooltip, a focusable disabled icon, or a changed remote flag fails the check.
