# Correct the Memory flag descriptions to name both states

**Complexity: 3/10** — 8 requirements and 4 pinned scenarios across 2 production files, with only ~4 added comment lines (p=4.54).

## Goal

The metadata-row spec and two code comments still describe the Memory flag as a single green state fixed for the tab's whole life. The server now projects two states: `memory` for a ready local store or a harness with no retained local id, and `memoryAbsent` for a local store whose file has not been created or has gone away. A reader following those descriptions would treat the absent state as a deviation and drop it, leaving a fresh local harness with no way to show that its store does not exist yet. This change corrects the three descriptions only.

## Requirements

1. The spec's Metadata-row paragraph that begins "The memory flag has one state" describes `memory` for a ready local store or a harness with no retained local id.
2. That paragraph describes `memoryAbsent` for a local store whose file has not been created or has gone away.
3. That paragraph states that the id is never on the wire.
4. The `tabFlagDisplay` header comment that calls `memory` "lit for the tab's whole life" no longer contradicts the absent state.
5. "leave the `memory` entry itself unchanged, because adding a display entry for the absent state is a separate change" — the display table gains no `memoryAbsent` key.
6. The comment above the `memory` field is clarified so "never the id itself" does not imply the tab holds no id beside the new `memoryStoreId` field.
7. "Do not change any flag projection or client rendering here."
8. "the existing flag-projection cases in `src/tab/view.test.ts` must keep passing unchanged."

## Design decisions

- Description-only repair: the behavior, wire contract, and client rendering stay exactly as shipped.
- The spec is the source of truth, so its wording is anchored to `memoryFlag` in `src/tab/view.ts` and to the readiness subscription in `src/controller/events.ts`, not to the old one-state prose.
- The absent state's display entry belongs to a later subplan. `tabFlagDisplay.memory` stays byte-for-byte and no `memoryAbsent` entry is added here.
- "never the id itself" describes the `memory` launch decision, not an absence of id fields on the tab; `memoryStoreId` and `memoryReady` sit beside it and are named in the comment so the two claims do not read as a contradiction.
- No pull request description correction is called for: the work item names only the spec and the two comments.

## Preserved behavior

1. The server keeps projecting `memory` for a harness with no retained local id and for a ready local store, and `memoryAbsent` for a local store that is not ready. It must not project a single fixed state. The representative test is `lists 'memoryAbsent' for a local store that is not ready, directly after mcp` in `src/tab/view.test.ts`.
2. The store id and readiness stay server-side. They must not appear on the wire as fields or inside a serialized view. The representative test is `never puts the store id or readiness on the wire` in `src/tab/view.test.ts`.

## Assumptions

1. `src/tab/view.ts:248-255` — `memoryFlag` returns `['memory']` while `tab.memoryStoreId === undefined` or `tab.memoryReady` is true, and `['memoryAbsent']` otherwise; the comment there already names both states.
2. `src/tab/types.ts:447-451` — `memory?: boolean` is the launch decision, with `memoryStoreId?: string` and `memoryReady?: boolean` alongside it on the same tab.
3. `web/src/shared/tab/flag-display.ts:33` — `memory: { icon: memoryIcon, label: 'Memory', className: 'tab-flag--active' }` is the only memory entry, and no `memoryAbsent` entry exists yet.
4. `product/specs/tabs.md:222` — the Metadata-row paragraph opens with "The memory flag has one state."
5. `src/controller/events.ts:27-32` — the `memory` / `store-ready` subscription matches a store id to a tab, sets `memoryReady`, and emits a dirty state.

## Existing functionality

1. `memoryFlag` in `src/tab/view.ts:251` — the projection the rewritten spec paragraph describes.
2. `tabFlagDisplay` in `web/src/shared/tab/flag-display.ts:17` — the display table whose header comment needs correcting.
3. `Tab.memory`, `Tab.memoryStoreId`, and `Tab.memoryReady` in `src/tab/types.ts:449-451` — the fields whose shared comment needs clarifying.
4. The memory flag cases in `src/tab/view.test.ts:454-522` — the existing projection tests that must keep passing untouched.

## Implementation steps

1. In `product/specs/tabs.md`, rewrite the Metadata-row paragraph that opens "The memory flag has one state" so it names the two states `memory` and `memoryAbsent` as projected by `memoryFlag`, gives the condition for each, and states that the id is never on the wire. Keep the surrounding sentences about the flag's position, tooltip, remote launches, and attach rebuilds as they are; they still hold for a remote tab, which carries no local id. Do not add a description of a `memoryAbsent` icon or tooltip, since no such display entry ships yet. Build command: `npm --silent run check:diff -- --quiet`.
2. In `web/src/shared/tab/flag-display.ts`, correct the header comment's memory clause so it no longer calls `memory` "lit for the tab's whole life" and instead points at the two projected states. Leave the `memory` entry on line 33 and every other comment and entry unchanged. Build command: `npm --silent run check:diff -- --quiet`.
3. In `src/tab/types.ts`, rewrite only the comment above the `memory` field so "never the id itself" reads as a statement about the launch decision rather than a denial that the tab carries an id; name `memoryStoreId` and `memoryReady` as the fields beside it. Leave the field declarations untouched. Build command: `npm --silent run check:diff -- --quiet`.
4. Leave `src/tab/view.ts`, `src/controller/events.ts`, and `src/tab/view.test.ts` untouched, and add no test file. Build command: `npm --silent run check:diff -- --quiet`.

## UI design

None found. No UI surface is added, changed, or restyled: the metadata row, the Memory icon, and its tooltip render exactly as shipped, and this change edits only a spec paragraph and two comments.

## Tests

No new tests. This is a description-only change to a spec paragraph and two code comments; there is no behavior to cover with a regression case. The existing memory flag cases in `src/tab/view.test.ts` pin the projection that the prose now describes and must keep passing unchanged. Verification is by reading the three edited places against `memoryFlag` and by `npm --silent run check:diff -- --quiet`.

## Out of scope

- No change to flag projection, the wire contract, or client rendering.
- No `memoryAbsent` display entry, icon, or tooltip; that is a separate change owned by a later subplan.
- No change to `src/tab/view.ts`, `src/controller/events.ts`, or `src/tab/view.test.ts`, and no new test files.
- No pull request title or description edit, and no help page edit.
- No user or developer documentation edit; user and developer documentation is owned by `update-documentation.md`.
- No change to any other entry in `product/backlog/pull-request.md`.

## Verification

Run `npm --silent run check:diff -- --quiet` and confirm it is green. Read the rewritten paragraph in `product/specs/tabs.md` against `memoryFlag` in `src/tab/view.ts` and the `memory` / `store-ready` subscription in `src/controller/events.ts`: both states and the wire boundary must be stated, and no icon or tooltip for the absent state may be claimed. Read the corrected comment in `web/src/shared/tab/flag-display.ts` and confirm `tabFlagDisplay.memory` is otherwise byte-for-byte unchanged with no `memoryAbsent` key. Read the comment above `memory` in `src/tab/types.ts` and confirm it no longer suggests the tab carries no id. An incomplete edit shows up as a lingering "one state" or "whole life" claim, or as a changed flag entry or projection.
