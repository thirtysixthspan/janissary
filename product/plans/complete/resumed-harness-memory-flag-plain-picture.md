# Render a resumed harness's Memory flag as a plain lit picture

**Complexity: 4/10** — ~18 added lines across 5 production files, 6 requirements and 5 scenarios (p=5.02); the server-to-view signal and the client wiring drive the number.

## Goal

A harness resumed without a retained store id still gets the green `memory` flag, but its metadata row currently draws a native `Open memory store` button whose label-only intent the server refuses to act on. Give the server-owned view an explicit fact about whether this tab owns a store and let the client draw the flag from that fact, so the row shows a lit picture rather than a control that cannot work.

## Requirements

1. “Add an explicit openable signal to the server-owned view in `src/tab/view.ts` and `src/tab/view-operations.ts` that is set only when the tab carries a store id.” A tab with no `memoryStoreId` carries no positive openability signal.
2. “Have `web/src/harness/HarnessTab.tsx` pass that signal to `harnessTabIntents` in place of `flags?.includes('memory')`.” The flag list keeps describing availability; only the server's store fact decides whether an open callback exists.
3. “Keep `web/src/shared/MemoryFlag.tsx` unchanged: a `memory` flag with no callback already renders the inert, accessible picture the spec promises.” The unchanged component chooses the span with accessible name `Memory` when no callback is supplied.
4. “`openMemoryFor` in `src/controller/memory.ts` still no-ops for a label with no retained store.” No RPC, validator, or controller change is made.
5. “Add an integration case to `web/src/harness/HarnessTab.test.tsx` that renders a tab with `flags={['memory']}` and no openable signal, asserts the flag is an `img` named `Memory` with no `Open memory store` button, and verifies a double-click sends no intent.”
6. “Leave the existing local and remote button cases and the `HarnessTabMeta` gesture cases untouched.” Those cases must keep passing without edits to their assertions.
7. Do not edit `product/specs/tabs.md`: it already says “A resumed harness, which carries no retained local store id, keeps the plain lit Memory picture.”

## Design decisions

- Put the signal on the harness payload of `TabView`, beside the recording facts the row already reads, rather than adding a new flag string. The flag keeps meaning availability; openability is a separate fact owned by the tab record.
- Let the managed view builder supply the fact from `tab.memoryStoreId` through a new optional `BuildTabViewContext` field, so the pure projection in `view.ts` cannot claim openability on its own and both the full snapshot and the single-tab update go through the same code.
- Preserve the direct-render behavior of `HarnessTab` tests by keeping the signal on the harness view they build: the shared `makeHarness()` fixture supplies it, and the new integration case withholds it. No call site outside `HarnessTabLayer` needs a new prop.
- Rename the sixth `harnessTabIntents` argument to `memoryOpenable`. The helper keeps sending one label-only `openMemoryFor` intent when it is set and supplies nothing when it is not.
- Leave `MemoryFlag`, `HarnessTabMeta`, the RPC contract, and `openMemoryFor` untouched. The bug is the client's choice of fact, not the renderer or the handler.

## Preserved behavior

1. A local harness whose server view says its store is openable still shows the native button and sends one label-only intent on a double-click, with no error surface. Keep `web/src/harness/HarnessTab.test.tsx`, “sends a label-only openMemoryFor intent from the memory flag of a local harness”, passing unchanged.
2. A remote harness with a live store still shows the same button and sends the same label-only intent. Keep `web/src/harness/HarnessTab.test.tsx`, “sends a label-only openMemoryFor intent from the memory flag of a remote harness with a live store”, passing unchanged.
3. The metadata row's own gesture contract still holds when a callback is supplied: double-click, Enter, Space and detail-0 clicks send one action, single click only focuses, and absent/disconnected states stay inert. Keep `web/src/harness/HarnessTabMeta.test.tsx`, “sends one open action on a pointer double-click”, passing unchanged.
4. The wire flag sequence and the store id's secrecy stay exactly as before. Keep `src/tab/view.test.ts`, “never puts the store id or readiness on the wire”, passing unchanged.

## Assumptions

1. `src/tab/view.ts:257` `memoryFlag` lights `memory` for a tab with no retained local id, so the flag alone cannot distinguish an openable store from a resumed harness.
2. `src/controller/memory.ts:23` `if (tab?.memoryStoreId === undefined) return;` already makes a label-only intent harmless on a resumed harness; the remaining defect is the misleading control.
3. `web/src/shared/MemoryFlag.tsx:14` draws the `role="img"` span named `Memory` whenever the flag is `memory` and `onOpen` is absent, which is the desired resumed-harness picture.
4. `web/src/harness/HarnessTab.tsx:57` currently supplies the callback from `flags?.includes('memory') === true`; that is the only place the wrong fact enters `harnessTabIntents`.
5. `web/src/harness/HarnessTabLayer.tsx:58` hands the whole `t.harness` payload to `HarnessTab`, so a field on that payload reaches the row without a new layer-to-component prop.
6. `product/specs/tabs.md:242` already promises the plain lit picture for a resumed harness, so this repair brings the code in line with the spec instead of changing it.

## Existing functionality

1. `src/tab/view.ts` `buildTabView` projects the tab's harness payload, including the mirrored recording facts, for every snapshot.
2. `src/tab/view-operations.ts` `buildManagedTabView` is the single builder behind both `managerView` and `managerTabView`.
3. `web/src/harness/harness-tab-intents.ts` `harnessTabIntents` already omits `onOpenMemory` when its final argument is absent or false, and sends `{ method: 'openMemoryFor', params: { label } }` when set.
4. `web/src/shared/MemoryFlag.tsx` `MemoryFlag` already renders the accessible lit picture or the native button from the flag plus optional callback.
5. `web/src/harness/HarnessTab.test.tsx` `makeHarness()` builds the harness view used by every case in that file, so a new optional field can be supplied there without touching any case.

## Implementation steps

1. Add an optional boolean `memoryOpenable` to `HarnessView` in `src/tab/types.ts`, documented as set only while the tab retains a store. Add an optional `memoryOpenable` to `BuildTabViewContext` in `src/tab/view.ts`, gather it beside `recordingFields`, and spread it onto the harness payload only when the context supplies it. Build with `npm --silent run check:diff -- --quiet`.
2. In `src/tab/view-operations.ts` `buildManagedTabView`, pass `memoryOpenable: tab.memoryStoreId !== undefined` into `buildTabView`'s context so the field is true only for a tab carrying a store and false otherwise. Build with `npm --silent run check:diff -- --quiet`.
3. Rename the final `harnessTabIntents` parameter from `memory` to `memoryOpenable` in `web/src/harness/harness-tab-intents.ts` and update its `onOpenMemory` comment to name the server-owned store fact. Build with `npm --silent run check:diff -- --quiet`.
4. In `web/src/harness/HarnessTab.tsx`, replace `flags?.includes('memory') === true` with `harness.memoryOpenable === true` as that final argument, leaving the flag list alone for every other row decision. Build with `npm --silent run check:diff -- --quiet`.
5. Set `memoryOpenable: true` in the `makeHarness()` fixture in `web/src/harness/HarnessTab.test.tsx`, preserving every existing case verbatim. Build with `npm --silent run check:diff -- --quiet`.

## UI design

1. The Memory flag keeps its place directly after MCP, its green brain glyph, and its `Memory` accessible name and tooltip for a harness launched with memory.
2. A harness whose view carries the store fact keeps the flat green native `Open memory store` button and all its pointer and keyboard gestures.
3. A harness whose view carries no such fact shows the same lit glyph as a non-focusable `img`, with no button, no tab stop, and no intent on a double-click. It stays lit because the harness was launched with memory; it is simply not actionable.

## Tests

1. `web/src/harness/HarnessTab.test.tsx`: add the integration case from requirement 5, rendering `flags={['memory']}` with a harness view that carries no `memoryOpenable` fact. Assert the `img` named `Memory`, no button named `Open memory store`, no `openMemoryFor` send after a double-click, and that the green `tab-flag--active` treatment is retained.
2. The existing local and remote button cases in that file, the `memoryAbsent`/`memoryDisconnected` cases, and every `HarnessTabMeta` gesture case stay unchanged and keep passing.
3. `src/tab/view.test.ts` and `web/src/harness/harness-tab-intents.test.ts` keep their existing memory flag and intent cases passing unchanged.

## Out of scope

Changing `web/src/shared/MemoryFlag.tsx`, `web/src/harness/HarnessTabMeta.tsx`, `src/controller/memory.ts`, the core RPC contract, or the flag vocabulary.

Giving a resumed harness a way to open its store, changing what a resumed harness retains server-side, or touching the remote store lifecycle.

Editing `product/specs/tabs.md` or any page under `documentation/`, and changing help pages: no command, flag, or key binding changes.

## Verification

Run `npm --silent run check:diff -- --quiet`. In a running app, launch a fresh local harness with memory, record a note so the store is created, and confirm the green Memory icon is a button that opens the SQL tab on a double-click. Then resume the app with that harness restored but no retained store id and confirm the row still shows the green brain, now as a plain picture named `Memory` with no `Open memory store` button and no tab or notification after a double-click. A button that opens nothing, or a picture that lost its green, fails the check.
