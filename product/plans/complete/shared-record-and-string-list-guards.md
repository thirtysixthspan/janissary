# Use the shared record and string-list guards in server modules that still carry their own copies
**Complexity: 5/10** — ~25 added lines, 20 production files, 6 requirements (p=5.58)

## Goal

Remove the private copies of the record guard and the string-array guard from the server modules named in `product/backlog/technical-debt.md`, so a correction to what counts as a record or a string list is made once in `src/value-guards.ts`. The backlog item is a pure deduplication: the copies are identical today, so no accepted or refused shape changes.

## Requirements

1. `src/native-commands/decode.ts`, `src/mcp/roles-resource.ts`, `src/sandbox/role-adapter-reads.ts` and `src/remote/serve-delegation-roles.ts` delete their private `isRecord` and import the shared one from `src/value-guards.ts`.
2. The function named `isObject` in `src/models/providers/anthropic.ts`, `src/models/providers/codex.ts` and `src/remote/frame/decode/sql.ts` (named `src/remote/frame/decode-sql.ts` in the backlog, since reorganised under `src/remote/frame/decode/`) is deleted, its call sites call the shared `isRecord`, and no caller-visible signature changes: in `sql.ts` the shared guard narrows to `Record<string, unknown>`, which is the existing `WireRecord` alias.
3. `src/plugins/models/activate.ts` imports `isRecord` from `../api.js` instead of defining its own.
4. `src/value-guards.ts` gains `isStringArray(value: unknown): value is string[]`, accepting an array whose every entry is a string (including the empty array) and rejecting non-arrays and arrays with a non-string entry.
5. The string-array copies in `src/memory/validate.ts`, `src/agent/names.ts` (named `isStringList` there), `src/client-params/guards.ts`, `src/remote/frame/decode/acp-run.ts`, `src/remote/frame/decode/agent.ts` (named `stringArray` there, and named `src/remote/frame/decode-agent.ts` in the backlog) and `src/remote/filesystem/argument-checks.ts` (exported there as `stringArray`) are replaced by the shared `isStringArray`. Importers of the two exported copies are updated to import `isStringArray` from `src/value-guards.ts` directly; neither `src/client-params/guards.ts` nor `src/remote/filesystem/argument-checks.ts` re-exports it.
6. The copies in `src/plugins/*/shared.ts` and the two worker files under `src/file-grep/` stay exactly as they are.

## Design decisions

- The shared guard lives in `src/value-guards.ts` beside `isRecord`, because that module already owns the record guard every decoder opens with and is already imported by several of the modules being changed.
- `src/plugins/models/activate.ts` imports `isRecord` from `../api.js` rather than from `../value-guards.js`, because `src/plugins/api.ts` already re-exports `isRecord` for the server side and plugin-boundary rules keep activations on that route.
- The `isStringArray` in `src/client-params/guards.ts` returns a plain `boolean` today; the shared guard is a narrowing predicate, which is assignable where a plain boolean predicate is used in that module's callers, so no caller logic changes. This is the one place the change can surface a type mismatch, so it is checked by the type check rather than assumed away.
- No re-export is left behind for the removed `isStringArray` (in `src/client-params/guards.ts`) or `stringArray` (in `src/remote/filesystem/argument-checks.ts`); their importers move to `src/value-guards.ts` in the same change, following the rule that a moved symbol's importers are updated and no forwarding re-export remains. The pre-existing `isRecord` re-export in `src/client-params/guards.ts` is not part of this item and stays.

## Preserved behavior

1. A record check still accepts a plain object and rejects `null`, arrays and scalars, so no decoder starts accepting an array or refusing an object it handled before. Regression guarded by `accepts a plain object` in `src/value-guards.test.ts`.
2. Command-settings decoding still returns `undefined` for a non-object top level and flags malformed entries. Regression guarded by `returns undefined for non-object top-level values` in `src/native-commands/decode.test.ts`.
3. The roles listing still throws `Roles listing is malformed.` for text outside the listing shape. Regression guarded by `throws Roles listing is malformed for text outside the listing shape` in `src/mcp/roles-resource.test.ts`.
4. Anthropic and Codex model decoding still reject malformed pages and entries. Regression guarded by `fails malformed pages, non-advancing cursors, and duplicate ids without partial records` in `src/models/providers/anthropic.test.ts` and `rejects malformed responses, listed entries, and duplicate listed ids` in `src/models/providers/codex.test.ts`.
5. The models plugin activation still maps topic groups into tab rows and updates the singleton tab from a topic delivery. Regression guarded by `reloads before reading and maps topic groups into tab rows` in `src/plugins/models/activate.test.ts`.
6. Memory argument validation still carries only the given fields and refuses an update with blank fields. Regression guarded by `carries only the given update fields` in `src/memory/validate.test.ts`.
7. Agent-name overrides still fall back to the bundled list when the override file is invalid. Regression guarded by `falls back to the bundled list and warns on stderr when the override file is invalid JSON` in `src/agent/names.test.ts`.
8. ACP run snapshots still rebuild core and agent snapshots with declared fields only. Regression guarded by `rebuilds core snapshots and rows with declared fields only` in `src/remote/frame/decode/acp-run.test.ts`.

## Assumptions

1. `src/value-guards.ts:11` — `export function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }` is the body every private copy duplicates verbatim.
2. `src/plugins/api.ts:478` — `export { isModelPair, isRecord, isEmptyIntent, isRefreshIntent, isIdIntent } from '../value-guards.js';` already publishes `isRecord` on the route `src/plugins/models/activate.ts` may use.
3. `src/client-params/guards.ts:30` — `export function isStringArray(value: unknown): boolean` is the plain-boolean copy; its only importers are `src/client-params/core.ts` and `src/client-params/file-navigator.ts`, both using it as a boolean check on a field.
4. `src/remote/filesystem/argument-checks.ts:16` — `export function stringArray(value: unknown): value is string[]` is imported only by `src/remote/filesystem/move-operations.ts`, `src/remote/filesystem/change-set-operation.ts` and `src/remote/filesystem/operations.ts`.
5. `src/sandbox/role-adapter-reads.ts:15` has no colocated test; its import is checked by the type check and the sandbox suites, per the backlog item.
6. The backlog's `src/remote/frame/decode-sql.ts`, `src/remote/frame/decode-acp-run.ts` and `src/remote/frame/decode-agent.ts` are the files now at `src/remote/frame/decode/sql.ts`, `src/remote/frame/decode/acp-run.ts` and `src/remote/frame/decode/agent.ts`, each still carrying the copy the item names (`isObject` at `sql.ts:19`, `isStringArray` at `acp-run.ts:73`, `stringArray` at `agent.ts:4`).

## Existing functionality

1. `src/value-guards.ts:11` — `isRecord` is the shared record guard; new callers import it from there and the module's other guards (`isModelPair`, `isEmptyIntent`) already build on it.
2. `src/plugins/api.ts:478` — the `isRecord` re-export is the sanctioned route for server-side plugin activations that cannot import across the plugin boundary directly.
3. `src/client-params/guards.ts:10` — `export { isRecord } from '../value-guards.js';` is the existing pattern by which that module's importers reach the shared record guard; the string-array guard deliberately does not follow it, per Requirement 5.

## Implementation steps

Each step runs `npm --silent run check:diff -- --quiet` (the `$janissary/scripts/run.mjs check-diff` gate) before the next begins.

1. Add `isStringArray` to `src/value-guards.ts` beside `isRecord`, with the same body the copies carry today, and add its cases to `src/value-guards.test.ts`: accepts a list of strings and the empty list; rejects a non-array, a list containing a non-string, and `null`.
2. Replace the record copies: delete the private `isRecord` in `src/native-commands/decode.ts`, `src/mcp/roles-resource.ts`, `src/sandbox/role-adapter-reads.ts` and `src/remote/serve-delegation-roles.ts` and import the shared one with the correct relative NodeNext `.js` specifier for each depth. Delete `isObject` in `src/models/providers/anthropic.ts`, `src/models/providers/codex.ts` and `src/remote/frame/decode/sql.ts`, renaming their call sites to `isRecord` and importing it likewise. In `src/plugins/models/activate.ts`, delete the private copy and add `isRecord` to the existing `../api.js` import.
3. Replace the string-array copies: delete the private guard in `src/memory/validate.ts`, `src/agent/names.ts`, `src/remote/frame/decode/acp-run.ts` and `src/remote/frame/decode/agent.ts` and import `isStringArray`, renaming the `isStringList` and `stringArray` call sites to it. Delete the exported `isStringArray` from `src/client-params/guards.ts` and the exported `stringArray` from `src/remote/filesystem/argument-checks.ts`; in the latter, `requireStringArray` calls the shared guard. Update the importers — `src/client-params/core.ts` and `src/client-params/file-navigator.ts` (from `src/value-guards.ts`, not `src/client-params/guards.ts`), and `src/remote/filesystem/move-operations.ts`, `src/remote/filesystem/change-set-operation.ts` and `src/remote/filesystem/operations.ts` (from `src/value-guards.ts`, renaming `stringArray` to `isStringArray`) — leaving no re-export behind.
4. Confirm nothing else changed: the copies under `src/plugins/*/shared.ts` and `src/file-grep/filter-worker.ts` and `src/file-grep/filter-worker-entry.ts` are untouched, and no colocated decoder test was edited.

## Tests

1. In `src/value-guards.test.ts`, add a `describe('isStringArray', ...)` block: accepts `['first', 'second']` and `[]`; rejects `'text'`, `42`, `null`, `['first', 42]` and `[null]`. This pins Requirement 4's boundary cases (empty list accepted, mixed list refused) that the callers' own suites exercise only indirectly.
2. The colocated decoder suites named under Preserved behavior — `src/native-commands/decode.test.ts`, `src/mcp/roles-resource.test.ts`, `src/models/providers/anthropic.test.ts`, `src/models/providers/codex.test.ts`, `src/plugins/models/activate.test.ts`, `src/memory/validate.test.ts`, `src/agent/names.test.ts`, `src/remote/frame/decode/acp-run.test.ts`, plus the client-params suites (`src/client-params/core.test.ts`, `src/client-params/file-navigator.test.ts`), the remote filesystem operation suites and `src/remote/serve-delegation-roles.test.ts` — pass unedited, proving Requirements 1–3 and 5 preserve every accepted and refused shape.
3. `src/sandbox/role-adapter-reads.ts` has no colocated test, so its new import is verified by the type check inside `check:diff` and by the sandbox suites `check:diff` selects for that path.

## Out of scope

- The copies in `src/plugins/*/shared.ts`, which `ai/guidelines/plugins-tabs.md` requires to import nothing.
- The two worker files under `src/file-grep/` (`filter-worker.ts`, `filter-worker-entry.ts`), which carry their own copies for the worker entry points.
- Other string-list helpers that are not the copies named in Requirement 5, such as the one in `src/mcp/question-tool.ts` whose signature takes an already-checked array, and the ones in plugin payload modules.
- Any behavior or spec change: no user-visible behavior changes, so no spec file is updated.

## Verification

Run `npm --silent run check:diff -- --quiet` after each implementation step and confirm it is clean. Manual check: grep `src/` for the deleted private definitions (`function isRecord`, `function isObject`, `function isStringArray`, `function isStringList`, `function stringArray`) and confirm the only remaining matches are the shared definitions in `src/value-guards.ts`, the untouched `src/plugins/*/shared.ts` copies, the two `src/file-grep/` worker copies, and helpers outside this item's named list; a remaining match in a file named in Requirements 1, 2 or 5 shows the edit is incomplete.
