# Correct the harness spec's stale disconnected-memory claim

**Complexity: 1/10** — 0 production files and 0 added lines; 5 prose requirements and 0 test scenarios (p=2.84).

## Goal

The Memory store id section of the harness spec says a remote harness shows the muted, inert
`Connect to the harness to open its memory store.` state while detached or when the transport is
lost, and then immediately says no server in this version emits that state. The server does project
it, and the client draws it, so the paragraph contradicts itself about the very state this branch
adds. Remove the stale sentence and fix the capital that now follows a semicolon, leaving the rest
of the paragraph and every other artifact untouched.

## Requirements

1. "remove the sentence `No server in this version emits the disconnected state.` from the Memory store id section": the sentence is absent from that paragraph after the edit.
2. "fix the capitalised `A resumed harness` that now follows a semicolon in the same paragraph": that clause reads `a resumed harness, which has no retained local store id, keeps the plain Memory flag.`
3. "Leave the local-harness wording and the new remote-state sentences intact": every other sentence of the paragraph, including the local store lifecycle and the detached/transport-lost, absent and ready remote states, stays byte-for-byte.
4. "no code, client behavior, or tooltip changes": no source, test, CSS, tooltip or flag-display table is edited.
5. "the flag projection covered by `src/tab/view.test.ts` and `web/src/harness/HarnessTab.test.tsx` must keep passing untouched": those suites are unchanged and still pass.

## Design decisions

- Edit only `product/specs/harness.md`: the work item names one sentence and one capital in one prose paragraph (Requirement 1 and 2).
- Delete the stale sentence outright rather than rewording it: the projection it denies exists in `memoryFlag` and is pinned by the server test, so no qualifying phrase is left to keep (Assumption 1 and 3).
- Lowercase the `A` after the semicolon, since the clause is a continuation of the preceding sentence (Requirement 2).
- Leave the client's flag-display comment alone: it was already corrected by an earlier repair and is not part of this work item (Requirement 4).
- No help page changes: the edit changes no command, flag or key binding (Assumption 5).

## Preserved behavior

1. The server continues to project `memoryDisconnected` for a remote harness whose link is down, together with `memory` and `memoryAbsent` for the attached cases. It must not stop emitting the flag or change the other two states. Pinned by `projects the three remote memory states from the owning channel` in `src/tab/view.test.ts`.
2. The client continues to draw the disconnected flag as a muted, inert control with the exact tooltip and no open-memory intent. It must not become pressable or change its label. Pinned by `sends no open-memory intent from a remote harness whose flag is %s` in `web/src/harness/HarnessTab.test.tsx`.
3. The rest of the Memory store id paragraph keeps its account of local store creation, readiness, absence and resume. It must not gain or lose any sentence beyond the two named changes. Pinned by reading `product/specs/harness.md` (no automated test reads prose in `product/`).

## Assumptions

1. `src/tab/view.ts:257-264` defines `memoryFlag`, whose remote branch returns `['memoryDisconnected']` at `:260` when `remoteConnectedOf(tab.label)` is false; the spec sentence is therefore stale.
2. `product/specs/harness.md:454` contains both the sentence `No server in this version emits the disconnected state.` and the clause `A resumed harness, which has no retained local store id, keeps the plain Memory flag.` in the `### Memory store id` section.
3. `src/tab/view.test.ts:513-526` asserts the three remote projections, including `expect(flags(false)).toEqual(['workspaced', 'mcp', 'memoryDisconnected'])` at `:522`.
4. `web/src/shared/tab/flag-display.ts:10` already describes the disconnected display as projected by a remote harness while detached; that comment is out of scope and must not be edited.
5. `help/commands.md`, `help/keys.md` and the harness help page describe no command, flag or binding named by this edit; no help exists for the memory flag states.

## Existing functionality

1. The server's memory flag projection — `src/tab/view.ts:257` `memoryFlag(tab, remoteConnectedOf?)`, with the remote branch at `:259-262`.
2. The server regression test — `src/tab/view.test.ts:513` `projects the three remote memory states from the owning channel`.
3. The client's inert-flag test — `web/src/harness/HarnessTab.test.tsx:433` `sends no open-memory intent from a remote harness whose flag is %s`.
4. The shared flag display table — `web/src/shared/tab/flag-display.ts:37-38` `memoryAbsent` and `memoryDisconnected` labels; reused unchanged.
5. The functional spec section — `product/specs/harness.md:452-454` `### Memory store id` paragraph.

## Implementation steps

1. In `product/specs/harness.md`, delete the sentence `No server in this version emits the disconnected state.` from the `### Memory store id` paragraph, leaving the surrounding sentences and their spacing intact. Build command: `npm --silent run check:diff -- --quiet`.
2. In the same paragraph, lowercase the `A` in `A resumed harness` so the clause reads `a resumed harness, which has no retained local store id, keeps the plain Memory flag.`. Make no other character change. Build command: `npm --silent run check:diff -- --quiet`.
3. Read the whole paragraph back and confirm the local-harness wording, the disconnected/absent/ready remote-state sentences and the button and SQL-tab sentences are unchanged. Build command: `npm --silent run check:diff -- --quiet`.
4. Run `npm --silent run check:diff -- --quiet` until every applicable lint, typecheck and test is green; a spec-only change may have no applicable checks.

## UI design

1. No user interface surface changes: this is a prose correction to a functional spec.
2. The metadata row keeps its existing flags, tooltips, focus behavior and states exactly as they are.

## Tests

1. None new: the change is prose in `product/specs/harness.md`, and testing practices exclude `ai/` prose and require no automated test of `product/` wording.
2. Preserved behavior / `npm --silent run check:diff -- --quiet` runs the related `src/tab/view.test.ts` and `web/src/harness/HarnessTab.test.tsx` suites where applicable and confirms they still pass with no test edit.
3. Documentation-only verification: read `product/specs/harness.md:454` and confirm the two named edits are present and no other sentence changed.

## Out of scope

- `web/src/shared/tab/flag-display.ts` and its already-corrected comment.
- All code, CSS, tooltips, tests and the client's flag rendering.
- The other backlog entry about gating the remote-memory capability.
- Help pages, and user and developer documentation under `documentation/user-documentation/` or `documentation/developer-documentation/`.
- Any change to the pull request's description: the work item names no description correction.

## Verification

1. `npm --silent run check:diff -- --quiet` passes, or reports no applicable checks for the spec-only diff.
2. Manual: read the `### Memory store id` paragraph in `product/specs/harness.md`. The stale sentence is gone, the resumed-harness clause begins with a lowercase `a` after its semicolon, the local-harness wording and the remote-state sentences still describe the detached/transport-lost inert state, the not-created-yet state and the green Open memory store button, and no other line differs. A remaining claim that no server emits the disconnected state, or a changed tooltip or code file in the diff, means the edit is incomplete.
