# Correct the disconnected Memory flag comment in the tab flag table

**Complexity: 1/10** — one comment clause in one production file, five requirements, no new test scenarios or units (p=3.38).

## Goal

The header comment above `tabFlagDisplay` says the server projects `memoryDisconnected` as a muted, inert state. Both functional specs say the opposite: the client draws the disconnected display, but no server emits that state in this version. A reader who trusts the comment would treat the disconnected path as live and skip the remote lifecycle work that would have to emit it, leaving the reserved state unreachable. This change corrects the comment only.

## Requirements

1. "rewrite the header comment's clause about `memoryAbsent` and `memoryDisconnected`" so it no longer says "the server also projects" both states.
2. "say the client reserves the muted, inert disconnected display for a state no server emits yet".
3. "matching the wording in `product/specs/tabs.md`" — the comment must agree that the client draws the disconnected icon though no server emits it yet.
4. "matching the wording in `product/specs/harness.md`" — the comment must agree that no server in this version emits the disconnected state.
5. "Keep the `tabFlagDisplay` entries and `web/src/shared/MemoryFlag.tsx` unchanged" and "No behavior changes".

## Design decisions

- Comment-only repair: the display table, the flag component, the server projection, and every test stay byte-for-byte unchanged.
- The corrected clause describes a client-reserved display for an unemitted state; it does not promise a server flag that does not exist.
- No spec edit is needed: `product/specs/tabs.md` and `product/specs/harness.md` already state the correct fact, and the repair aligns the comment with them.
- No help page describes this comment, so no help update applies.
- No pull request description correction is called for: the work item names only the source comment.

## Preserved behavior

1. Both unavailable Memory states keep rendering as muted, inert spans with their exact tooltips and no tab stop. It must not become a live flag, a button, or gain a different tooltip. The representative test is `draws %s as a muted, inert span with its exact tooltip` in `web/src/harness/HarnessTabMeta.test.tsx`.
2. The server keeps projecting `memory` for a ready local store or a harness with no retained local id, and `memoryAbsent` while a local store is not ready. It must not begin projecting `memoryDisconnected`. The representative test is `lists 'memoryAbsent' for a local store that is not ready, directly after mcp` in `src/tab/view.test.ts`.
3. Every `tabFlagDisplay` entry and `MemoryFlag` keep their current icon, label, class, pressable flag, and rendering. No entry may be added, removed, or reworded, and no behavior may change. The representative test from item 1 pins the two unavailable entries' rendered output.

## Assumptions

1. `web/src/shared/tab/flag-display.ts:9` — the comment claims "the server also projects `memoryAbsent` and `memoryDisconnected` for the muted, inert states".
2. `src/tab/view.ts:251-255` — `memoryFlag` returns `[]`, `['memory']`, or `['memoryAbsent']`; it never returns `['memoryDisconnected']`.
3. `product/specs/tabs.md:237-239` — "The client also draws a muted, inert icon ... for a disconnected store, though no server emits that state yet."
4. `product/specs/harness.md:454` — "No server in this version emits the disconnected state."
5. `web/src/shared/tab/flag-display.ts:36-37` — `memoryAbsent` and `memoryDisconnected` are display entries with their current tooltips, separate from the comment above them.
6. `web/src/harness/HarnessTabMeta.test.tsx:307-310` — `draws %s as a muted, inert span with its exact tooltip` pins both unavailable states.

## Existing functionality

1. `tabFlagDisplay` in `web/src/shared/tab/flag-display.ts:18` — the display table whose entries supply glyph, accessible name, tooltip, and treatment.
2. `MemoryFlag` in `web/src/shared/MemoryFlag.tsx:7` — the component that renders the muted, inert span for the two unavailable states.
3. `memoryFlag` in `src/tab/view.ts:251` — the server projection that proves the disconnected state is not emitted.
4. The metadata-row paragraphs in `product/specs/tabs.md:223` and `product/specs/harness.md:454` — the wording the corrected comment must match.

## Implementation steps

1. In `web/src/shared/tab/flag-display.ts`, edit only the header comment's clause that begins "`memoryOpen` is the lit button" and includes the sentence about `memoryAbsent` and `memoryDisconnected`. Replace the server-projection claim with a statement that the client reserves the muted, inert disconnected display for a state no server emits yet, while leaving the surrounding description of `memoryAbsent` and every other comment line unchanged. Do not touch lines 18-40. Build command: `npm --silent run check:diff -- --quiet`.
2. Read the edited comment against the Memory paragraphs in `product/specs/tabs.md` and `product/specs/harness.md`, and read `git diff` to confirm the only source change is those comment lines: no `tabFlagDisplay` entry, `MemoryFlag` code, server code, spec, help page, or test changed. Build command: `npm --silent run check:diff -- --quiet`.

## UI design

None found. No user-visible surface changes: the metadata row, the Memory icon, its tooltip, and its focus behavior render exactly as shipped. Only one source comment changes.

## Tests

No new tests. This is a comment-only repair with no application behavior to cover. The existing parameterized test `draws %s as a muted, inert span with its exact tooltip` in `web/src/harness/HarnessTabMeta.test.tsx` pins both unavailable states' inert rendering and exact tooltips, and must keep passing unchanged. Verification is by reading the two specs against the edited comment and by `npm --silent run check:diff -- --quiet`.

## Out of scope

- No change to any `tabFlagDisplay` entry or to `web/src/shared/MemoryFlag.tsx`.
- No change to server flag projection, no new flag emission, and no change to the remote lifecycle plan.
- No new test and no change to any existing test.
- No spec or help page edit; both specs already carry the correct wording.
- No user or developer documentation edit; user and developer documentation is owned by `update-documentation.md`.
- No pull request title or description edit, and no change to any other entry in `product/backlog/pull-request.md`.

## Verification

Run `npm --silent run check:diff -- --quiet` and confirm it is green. Read the edited comment in `web/src/shared/tab/flag-display.ts` against `product/specs/tabs.md:237-239` and `product/specs/harness.md:454`: the comment must say the client reserves the muted, inert disconnected display for a state no server emits yet, with no claim that the server projects it. Read the diff and confirm the only source edit is the comment clause, with every `tabFlagDisplay` entry, `web/src/shared/MemoryFlag.tsx`, and every test untouched. An incomplete edit shows up as a lingering server-projection claim, a changed flag entry, or a modified test.
