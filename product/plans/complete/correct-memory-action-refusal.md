# Correct the unknown-action refusal to list all six actions

**Complexity: 1/10** — One production string literal and two test expectations change; no new units (p=2.921).

## Goal

Make the checked-request validator's unknown-action refusal name every action the validator and dispatcher actually accept. An agent that hits the refusal uses it to discover the valid action set, so a message that silently drops `remove` steers callers away from a still-supported action.

## Requirements

1. The unknown-action refusal reads `action must be "record", "search", "get", "update", "remove", or "export".`, naming every entry of `ACTIONS` in its declared order and including both `remove` and `export`.
2. The two existing test expectations for that refusal assert the corrected text and change no other assertion.

## Design decisions

- Edit the single `ACTION_ERROR` constant in place rather than introducing a new helper or deriving the text from `ACTIONS` at runtime; the surrounding refusal constants are fixed literals and a derived string would be a larger behavioral change than the defect calls for.
- Keep the wording style of the neighboring refusal constants: each action quoted, comma-separated, with `or` before the final entry and a trailing period.
- Change only the refusal text. `ACTIONS`, `buildRequest`, `runMemoryAction`, and the MCP schema enum stay byte-for-byte unchanged so the accepted action set is identical before and after.
- Do not touch a functional spec or help page: the canonical plan already records this exact refusal text as the promised behavior, so the spec contract is already correct and only the implementation text was stale.

## Preserved behavior

1. All six actions remain accepted. `src/memory/validate.test.ts` exercises "carries only the id for get and remove" and "carries an optional export query and no id"; both must keep passing unchanged.
2. Validation order and the other refusal texts stay the same. `src/memory/validate.test.ts` exercises "checks the store id before the action" and the content, update-fields, limit, and record-number refusals; all must keep passing unchanged.
3. Valid calls still reach the MCP executor unchanged. `src/mcp/handler-schema.test.ts` exercises "forwards a valid call to the executor under the memory name"; it must keep passing.

## Assumptions

1. `src/memory/validate.ts:22` defines `const ACTION_ERROR = 'action must be "record", "search", "get", "update", or "export".';` as the sole source of the refusal text.
2. `src/memory/validate.ts:30` defines `const ACTIONS = ['record', 'search', 'get', 'update', 'remove', 'export'] as const;` — the authoritative accepted-action list.
3. `src/memory/validate.ts:153` returns `{ error: ACTION_ERROR }` when `asAction` finds no match, so editing the constant fixes every unknown-action path.
4. `product/plans/complete/memory-export.md:39` promises the exact text `action must be "record", "search", "get", "update", "remove", or "export".`, confirming this is a real defect and not an out-of-scope change.

## Existing functionality

1. `src/memory/validate.ts:22` `ACTION_ERROR` — the refusal literal to update in place.
2. `src/memory/validate.test.ts:5` `ACTION_TEXT` — the shared expectation constant used by the unknown-action `it.each`; update its literal.
3. `src/mcp/handler-schema.test.ts:81` the `a non-string action` case — the inline expectation text; update only its `text` field.

## Implementation steps

**Single checkpoint.** In `src/memory/validate.ts`, change the `ACTION_ERROR` literal from the five-action text to `action must be "record", "search", "get", "update", "remove", or "export".`, inserting `remove` before `export` to match the order of `ACTIONS`. Do not change `ACTIONS`, `buildRequest`, `asAction`, `runMemoryAction`, or any MCP schema enum. Expected observable refusal: an `action: 'list'` call against a valid store id returns exactly `{ error: 'action must be "record", "search", "get", "update", "remove", or "export".' }`.

Build check after the step: `npm --silent run check:diff -- --quiet` (the quiet form of the `$janissary/scripts/run.mjs check-diff` entry point).

## Tests

- `src/memory/validate.test.ts`: change only the `ACTION_TEXT` constant at line 5 to the six-action text. The existing `validateMemoryArgs action` `it.each` then covers the unknown-action and non-string-action refusal scenarios (requirements 1 and 2). These corrected assertions are the regression guard: the old `ACTION_ERROR` value omitted `remove`, so the updated `ACTION_TEXT` would fail against the pre-fix constant. No other assertion changes.
- `src/mcp/handler-schema.test.ts`: change only the `text` field of the `a non-string action` case at line 81 to the six-action text, covering the refusal as surfaced through the real MCP input schema (requirements 1 and 2). No other case changes.
- No new test files and no new test cases; the two existing assertions are corrected to pin the promised text.
- Run `npm --silent run check:diff -- --quiet` after the edits; all tests must pass.

## Out of scope

- Changing the accepted action set, validation order, dispatch behavior, or the MCP schema enum.
- Adding a runtime-derived refusal string or a new refusal helper.
- Functional spec edits: the canonical plan already states the exact promised text.
- Help, user documentation, and developer documentation edits: no command, flag, or key binding changes.
- Any PR description correction; the work item names none.

## Verification

Run `npm --silent run check:diff -- --quiet` and confirm lint, typecheck, and the server tests are green. Search the repository for the old five-action refusal string and confirm no source, test, spec, or help file quotes a stale copy. Manually confirm that a `memory` call with an unknown action returns the exact six-action text and that calls with `remove` and `export` are still accepted and dispatched as before.
