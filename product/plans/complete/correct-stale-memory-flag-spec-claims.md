# Finish correcting the stale always-lit Memory flag claims in the tab spec

**Complexity: 1/10** — five documentation requirements across two spec paragraphs, with no production edits, tests, or new units (p=2.84).

## Goal

The two-state repair rewrote the Memory paragraph of the metadata-row spec but left two always-lit claims behind. The flag-summary paragraph still calls Memory "lit for the tab's whole life", and the rewritten paragraph still ends its lit-state sentence with "it then stays for the tab's whole life". Both contradict the absent state a fresh local store projects. A reader who believes the flag is fixed at launch will treat a missing store's absent state as a deviation and may drop it, undoing the behavior the repair was meant to document. This change corrects only those two descriptions.

## Requirements

1. "update the flag-summary paragraph that begins 'Today there are seven possible flags' so the Memory entry no longer says it is 'lit for the tab's whole life'".
2. "instead states that it is lit for a ready local store or a harness with no retained local id".
3. "with a fresh local store showing no lit flag until readiness".
4. "qualify or remove the clause 'it then stays for the tab's whole life'" in the paragraph that begins "The memory flag has two states".
5. "no always-lit claim for the Memory flag should remain anywhere in the spec".
6. "Keep both edits description-only" and "add no new test".

## Design decisions

- Description-only repair: the server projection, readiness subscription, and client display table stay byte-for-byte unchanged.
- The two paragraphs are anchored to `memoryFlag` in `src/tab/view.ts`: a tab without memory contributes no flag, a harness with no retained local id contributes `memory`, and a local store contributes `memoryAbsent` until readiness publishes `memory`.
- The absent state has no display entry yet, so the prose says the row shows no Memory icon until readiness; it claims no absent icon or tooltip.
- The "whole life" phrases for the recording, auto-permitting, and MCP flags stay as they are. They describe flags whose states genuinely persist, and only the Memory claims are in scope.
- No pull request description correction is called for: the work item names only spec paragraphs.

## Preserved behavior

1. The server keeps projecting `memory` for a harness with no retained local id and for a ready local store, and `memoryAbsent` for a local store that is not ready. It must not project one fixed state. The representative test is `lists 'memoryAbsent' for a local store that is not ready, directly after mcp` in `src/tab/view.test.ts`.
2. The store id and readiness stay server-side and must not appear on the wire as fields or inside a serialized view. The representative test is `never puts the store id or readiness on the wire` in `src/tab/view.test.ts`.
3. A harness launched without memory contributes no Memory flag at all. The representative test is `lists no memory flag for a harness tab with MCP but no memory` in `src/tab/view.test.ts`.

## Assumptions

1. `src/tab/view.ts:251-255` — `memoryFlag` returns `[]` when `!tab.memory`, `['memory']` when `tab.memoryStoreId === undefined`, and `['memory']` or `['memoryAbsent']` by `tab.memoryReady` otherwise.
2. `src/controller/events.ts:27-32` — the `memory` / `store-ready` subscription matches a store id to its tab, sets `memoryReady`, and emits a dirty state.
3. `web/src/shared/tab/flag-display.ts:34` — `memory: { icon: memoryIcon, label: 'Memory', className: 'tab-flag--active' }` is the only memory display entry; there is no `memoryAbsent` key.
4. `product/specs/tabs.md:162` — the flag-summary paragraph opens "Today there are seven possible flags"; `product/specs/tabs.md:222` — the metadata paragraph opens "The memory flag has two states".
5. `src/tab/view.test.ts:454-522` — the existing memory flag cases cover both states and need no change.

## Existing functionality

1. `memoryFlag` in `src/tab/view.ts:251` — the projection both rewritten paragraphs describe.
2. The `memory` / `store-ready` subscription in `src/controller/events.ts:27` — the mechanism that moves a local store from absent to ready.
3. `tabFlagDisplay` in `web/src/shared/tab/flag-display.ts:18` — the display table whose `memory` entry stays unchanged.
4. The memory flag cases in `src/tab/view.test.ts:454` — existing coverage that pins the projection while the prose changes.

## Implementation steps

1. In `product/specs/tabs.md`, rewrite only the Memory clause of the flag-summary paragraph that opens "Today there are seven possible flags": replace "lit for the tab's whole life" with the two lit conditions and the fresh-store absence. Leave every other flag entry, the icon order, and the tooltip sentence in that paragraph unchanged. Build command: `npm --silent run check:diff -- --quiet`.
2. In `product/specs/tabs.md`, rewrite only the sentence in the paragraph that opens "The memory flag has two states" that ends "it then stays for the tab's whole life": qualify or remove that clause so it does not contradict the following sentence about a store whose file has gone away. Leave the rest of that paragraph, including the wire-boundary and remote sentences, unchanged. Build command: `npm --silent run check:diff -- --quiet`.
3. Read both paragraphs against `memoryFlag` and search the whole spec for any remaining always-lit claim about Memory, including alternate phrasings. Leave `src/tab/view.ts`, `src/controller/events.ts`, `web/src/shared/tab/flag-display.ts`, and every test file untouched, and add no test. Build command: `npm --silent run check:diff -- --quiet`.

## UI design

None found. No UI surface is added, changed, or restyled: the metadata row, the Memory icon, and its tooltip render exactly as shipped. Only two spec paragraphs change.

## Tests

No new tests. This is a description-only change to two spec paragraphs, so there is no application behavior to cover with a regression case. The existing memory flag cases in `src/tab/view.test.ts` pin both projected states and must keep passing unchanged. Verification is by reading the two paragraphs against `memoryFlag` and by `npm --silent run check:diff -- --quiet`.

## Out of scope

- No change to `src/tab/view.ts`, `src/controller/events.ts`, `web/src/shared/tab/flag-display.ts`, or any test, and no new test file.
- No `memoryAbsent` display entry, icon, or tooltip.
- No change to the recording, auto-permitting, or MCP flag descriptions, or to any other spec file.
- No help page edit and no pull request title or description edit.
- No user or developer documentation edit; user and developer documentation is owned by `update-documentation.md`.
- No change to any other entry in `product/backlog/pull-request.md`.

## Verification

Run `npm --silent run check:diff -- --quiet` and confirm it is green. Read the two edited paragraphs in `product/specs/tabs.md` against `memoryFlag` in `src/tab/view.ts` and the `memory` / `store-ready` subscription in `src/controller/events.ts`: the flag summary must name the ready and no-retained-id conditions plus a fresh store's absence, and the metadata paragraph must not claim the lit state lasts for life. Search the spec for "whole life" and related always-lit phrasings and confirm every remaining one belongs to the recording, auto-permitting, or MCP flag. An incomplete edit shows up as a lingering always-lit Memory claim, a changed projection or display entry, or a new or modified test.
