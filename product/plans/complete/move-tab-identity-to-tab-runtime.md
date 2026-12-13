# Move tabIdentityOf to the tab runtime module

**Complexity: 3/10** — ~10 added production lines, 4 files, 3 requirements, 5 scenarios (p=4.43)

## Goal

Move tab identity calculation into the tab runtime module so core tab operations no longer import the view projection module. The sibling reorder made `src/tab/operations.ts` and `src/tab/arrange.ts` import `tabIdentityOf` from `src/tab/view.ts`, pulling the projection graph into core tab logic for a pure hash of the tab incarnation owned by `src/tab/runtime.ts`. This is a behavior-preserving relocation only.

## Requirements

1. “Move tabIdentityOf from the view module to the tab runtime module” — `tabIdentityOf`, its `incarnationIdentity` helper, and the `node:crypto` `createHash` import they use live in `src/tab/runtime.ts` beside `tabIncarnation`, and `src/tab/view.ts` no longer defines them or imports `createHash` for them.
2. “the identity remains the sha256 hex of tabIncarnation(tab)” — every identity value is byte-for-byte what it was before the move: a tab’s own identity and a child’s `parentIdentity` keep the same digest, and `parentIdentity` is still omitted for a root tab.
3. “Update the direct imports” with “no re-export or barrel” — `src/tab/operations.ts`, `src/tab/arrange.ts`, and `src/tab/operations.test.ts` import `tabIdentityOf` directly from `./runtime.js`, `src/tab/view.ts` imports what it still needs directly from `./runtime.js`, and no file re-exports `tabIdentityOf` from `view.ts`.

## Design decisions

- Move both functions verbatim into `src/tab/runtime.ts` beside `tabIncarnation`, which already owns incarnation access per `ai/guidelines/architecture-principles.md` section 2, and extend its existing `node:crypto` import with `createHash` rather than adding a second import line.
- Export `incarnationIdentity` from `src/tab/runtime.ts` as well as `tabIdentityOf`: verifying the proposal against the code found a use the proposal did not name, `parentIdentity: incarnationIdentity(tab.parentIncarnation)` in `src/tab/view.ts:150`, where only the incarnation string is available and no `Tab` exists to pass to `tabIdentityOf`. Exporting the one helper keeps a single digest implementation; duplicating the hash in `view.ts` would leave two copies to drift.
- Update every importer in the same change with direct `.js` imports from the defining file, per `ai/guidelines/imports-and-barrel-files.md`, and leave no forwarding re-export in `view.ts`.
- Change no behavior, wire type, or test expectation: the same digest over the same incarnation, so the existing view, operations, and arrange tests pin the move.

## Preserved behavior

1. A tab’s published identity is the stable SHA-256 hex digest of its incarnation even when the tab had no incarnation yet, and it must never change value because of this relocation. Pinned by `src/tab/view.test.ts` → “publishes a stable own identity even when the tab had no incarnation yet”, which recomputes the expected digest independently with `createHash('sha256').update(tabIncarnation(tab)).digest('hex')`.
2. A child view’s `parentIdentity` equals its parent’s own `tabIdentity`, the routing label is unchanged, and a root view omits `parentIdentity`; none of these may change when the helper moves. Pinned by `src/tab/view.test.ts` → “publishes the parent identity matching the parent own identity, keeping the routing label” and “omits the parent identity for a root tab”.
3. Sibling reorder through the operations and arrange paths keeps resolving tabs by the same identities and landing the same sibling order. Pinned by the `reorderTabToSibling` cases in `src/tab/operations.test.ts` and the child-move cases in `src/tab/arrange.test.ts`, which keep passing with only the `tabIdentityOf` import path changed.

## Assumptions

1. `src/tab/view.ts:32` defines `function incarnationIdentity(incarnation: string): string` returning `createHash('sha256').update(incarnation).digest('hex')`, and `src/tab/view.ts:36` defines `export function tabIdentityOf(tab: Tab): string` as `incarnationIdentity(tabIncarnation(tab))` — the two functions that move.
2. `src/tab/view.ts:1` is `import { createHash } from 'node:crypto';` and `src/tab/view.ts:150` is `parentIdentity: incarnationIdentity(tab.parentIncarnation)`, so `view.ts` still needs the helper after the move while `createHash` and the direct `tabIncarnation` import at `src/tab/view.ts:3` become unused there.
3. `src/tab/runtime.ts:15` defines `export function tabIncarnation(tab: Tab): string`, the incarnation owner the identity lands beside, and `src/tab/runtime.ts:1` already imports `randomUUID` from `node:crypto`.
4. `src/tab/operations.ts:19`, `src/tab/arrange.ts:15`, and `src/tab/operations.test.ts:9` are the only `tabIdentityOf` import sites outside `view.ts` itself, each reading `import { tabIdentityOf } from './view.js';`.
5. `src/tab/view.ts:149` sets `tabIdentity: tabIdentityOf(tab)` in the `TabViewBase` construction, the use that makes `view.ts` import `tabIdentityOf` from runtime after the move.

## Existing functionality

1. `src/tab/runtime.ts:15` — `tabIncarnation` already mints and returns the incarnation the identity digest derives from; `tabIdentityOf` lands beside it reusing it unchanged.
2. `src/tab/view.test.ts:75` — the existing expectation `createHash('sha256').update(tabIncarnation(tab)).digest('hex')` independently pins the digest value, so no new test is needed to prove the moved function returns the same identity.

## Implementation steps

1. Move the calculation into `src/tab/runtime.ts`: add `createHash` to its `node:crypto` import, add `incarnationIdentity` and `tabIdentityOf` beside `tabIncarnation` with bodies unchanged, then update `src/tab/view.ts` to import `tabIdentityOf` and `incarnationIdentity` from `./runtime.js` for its `TabViewBase` construction, deleting its local definitions, its `createHash` import, and its now-unused direct `tabIncarnation` import. Verify with `$janissary/scripts/run.mjs check-diff`.
2. Point the core operations at the new home: change the `tabIdentityOf` import in `src/tab/operations.ts` and `src/tab/arrange.ts` from `./view.js` to `./runtime.js`, and the import in `src/tab/operations.test.ts` likewise, so no production file outside the view projection imports the identity from `view.ts` and no re-export remains. Verify with `$janissary/scripts/run.mjs check-diff`.

## Tests

- No new tests: this move changes no behavior, and the preserved-behavior entries name the existing tests that pin every value at risk. `src/tab/view.test.ts` keeps pinning the own-identity digest, the matching `parentIdentity`, and the root omission; `src/tab/operations.test.ts` and `src/tab/arrange.test.ts` keep passing with only the `tabIdentityOf` import path changed in the former. Run `npm --silent run check:diff -- --quiet` after the test import change, per Step 4 of the work task.

## Out of scope

- The second pull-request backlog entry, a real `TabManager` test for the string form of `reorderTabTo`, which stays in `product/backlog/pull-request.md` untouched for a later run.
- Any change to identity values, wire types in `src/protocol/tab.ts`, sibling-reorder behavior, or user-visible behavior; accordingly no spec or help text changes, since the specs describe behavior this move does not alter.
- Any re-export, barrel, or forwarding shim in `src/tab/view.ts`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after each step. Then confirm with a plain `grep -F -e tabIdentityOf` over `src/tab/` that `operations.ts`, `arrange.ts`, and `operations.test.ts` import it only from `./runtime.js` and that `view.ts` defines neither function; the visible failure this guards against is an import error or a changed digest surfacing in the `view.test.ts` identity cases, where a child’s `parentIdentity` would stop matching its parent’s `tabIdentity`.
