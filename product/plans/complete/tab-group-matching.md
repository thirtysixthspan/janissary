# Share existing tab group matching
**Complexity: 3/10** — ~23 added lines, 1 existing file, 14 scenarios (p=4.73)

## Goal

Give agent selection and tab placement one rule for finding the first matching group.

## Requirements

1. “First-match lookup” uses the first case-insensitive name match, including its ID, spelling and color.
2. “Leading zeros” select the numeric ID even if a group has the same text as its name.
3. “Invalid IDs” return no match for zero or an unsafe number.
4. “Separate invalid selector and creation policies” keep empty lookup distinct from direct creation with an empty name.

## Design decisions

- Parse digit strings with `positiveInteger` and return names as strings. Reserve undefined for invalid IDs.
- Share the search and projection. Keep the missing-group policy in each caller.

## Preserved behavior

1. “inherits the creator group when no selector is given” in `src/tab/groups.test.ts` protects default placement.
2. “finds a group by ID and creates an unknown numeric group with a generated name” protects numeric creation.
3. “creates a new named group with the next available ID” protects allocation.
4. “rejects zero and unsafe numeric IDs” protects the creation error.
5. “rejects invalid group %s before creating headed or headless runs” in `src/commands/agent.test.ts` prevents starting an invalid run.
6. “parses a group name or ID alongside the existing clauses” in `src/harness/command-parse.test.ts` protects harness syntax.
7. “returns exact usage for malformed input %s” in `src/commands/parse/tab.test.ts` protects zero rejection.

## Assumptions

1. `src/tab/groups.ts:33` distinguishes “selector === undefined” from a supplied string.

## Existing functionality

1. `src/positive-integer.ts:1` provides “positiveInteger” for safe decimal IDs.
2. `src/tab/groups.ts:9` provides “tabGroupName” for generated and explicit names.

## Implementation steps

1. In `src/tab/groups.ts` share selector parsing and matching across `isValidGroupSelector`, `findExistingTabGroup` and `resolveTabGroup`. Preserve the existing return types. Check with `$janissary/scripts/run.mjs check-diff`.
2. Add the lookup cases below and run `$janissary/scripts/run.mjs check-diff`.
3. Clarify numeric selectors in `product/specs/tabs.md` and run `$janissary/scripts/run.mjs check-diff`.

## Tests

In `src/tab/groups.test.ts` check both lookup paths for duplicate names and padded IDs (1–2), then check zero, unsafe IDs and empty selectors (3–4). Run the preserved tests and `src/positive-integer.test.ts`.

## Out of scope

Group allocation, placement and changes to command grammar.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Resolve `004` against a tab in group 4 named Review. Both functions should return Review with its existing color. A new group or missing result indicates a regression.
