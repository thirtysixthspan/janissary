# Share OpenCode transcript polling across database layouts
**Complexity: 6/10** — About 165 added lines, two existing production files, and nine checked scenarios (p=5.75).

## Goal

Make session selection, subagent discovery, and cursor advancement consistent across OpenCode database layouts by giving the transcript source one polling implementation.

## Requirements

1. “Extract the shared SQLite polling cursor and subagent-discovery scaffold” into one polling owner.
2. Keep the “single public `TranscriptSource`” and select the matching schema when its database opens.
3. Preserve the `(time_created, id)` cursor when a child session appears after a prior poll.
4. Recognize an OpenCode database that appears after the first poll while the source is still waiting to resolve.

## Design decisions

- Keep the public source's constructor and data-home selection. An internal poller owns the read-only connection, the selected layout, the known session tree, and the shared cursor.
- Give the poller a layout selector for its opened connection. Layouts supply constant table names, additional message columns, and a decoder for a single message. The poller owns source labels for decoded blocks.
- Choose the layout after a database can be opened. The previous initial probe completed even when the file was still missing, so it could miss a v2 database arriving later (Assumption 1).
- Advance the cursor before decoding a row, preserving the skip behavior for v2 bookkeeping turns (Assumption 2).

## Preserved behavior

1. Session resolution selects a session for the tab's working directory and spawn time. It must never import old or foreign sessions. The test `resolves the session by directory and spawn time, skipping earlier and foreign sessions` pins this.
2. A tool result stored in a flat part row keeps its rendered wording. It must never drop output stored in the flat JSON state field. The test `renders a tool part from its JSON state column` pins this.
3. A role in the v1 data column keeps its rendered speaker. It must never be treated as an assistant role just because there is no flat role column. The test `resolves the session and reads messages whose role lives in the data JSON` pins this.
4. A v2 turn with separate part rows uses their ordinal order. It must never also emit its inline content. The test `prefers session_part rows over inline content in ordinal order` pins this.
5. An unrecognized schema stays unresolved and yields no text. It must never throw into the caller. The test `yields nothing rather than throwing when the schema is not the expected one` pins this.
6. Nested subagent turns retain their source labels. They must never be rendered as the root's own turns. The test `includes grandchild turns through a nested subagent chain in the v2 schema` pins this.

## Assumptions

1. An early poll can run without a database, as shown by `src/harness/transcript/opencode.ts:67` constructing a read-only `DatabaseSync` inside a try block.
2. Cursor advancement includes rows with ignored message types. In `src/harness/transcript/opencode-v2.ts:90`, `this.position` is updated before the type check.

## Existing functionality

1. `src/harness/transcript/opencode-db.ts:18` provides bounded child discovery in `discoverDescendants`.
2. `src/harness/transcript/normalize.ts:90` renders parts through `normalizeOpencodePart`.
3. `src/harness/transcript/render.ts:51` adds a subagent source label with `withSource`.

## Implementation steps

1. Add `src/harness/transcript/opencode-poll.ts` to manage the database lifecycle, layout selection, root resolution, descendant discovery, cursor advancement, and source labels. In `src/harness/transcript/opencode.ts`, keep the public constructor and add the first-generation layout probe and decoder. In `src/harness/transcript/opencode-v2.ts`, keep the v2 layout probe and decoder. Keep the existing normalized block format. Run `$janissary/scripts/run.mjs check-diff`.
2. Add one shared test scenario for all three schema fixtures in `src/harness/transcript/opencode.test.ts`. Run `$janissary/scripts/run.mjs check-diff`.
3. Update the OpenCode transcript behavior in `product/specs/harness-recording.md`. Check the existing transcript help and public documentation for a statement that changes. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Opening a transcript shows newly recorded turns in order with subagent labels, including when OpenCode creates its database during startup.

## Tests

1. In `src/harness/transcript/opencode.test.ts`, run the same case for v1 flat, v1 data columns, and v2. Begin polling with no database. Create the store and verify the first turn resolves. Insert a child and additional rows sharing the last turn's timestamp. Verify their id order, labels, and empty subsequent poll (requirements 2–4).
2. Keep the existing OpenCode source fixture assertions passing (all preserved behaviors).

## Out of scope

Database schema migration, changes to transcript formatting, and error reporting.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Start `harness opencode as transcript-smoke` with a fresh data location. Complete a turn, then run `harness transcript transcript-smoke` from the command tab. The editor should show the completed turn. After an additional turn, verify the transcript has both turns exactly once in order. If the session starts a child, confirm the child's entries show its subagent label in the same transcript.
