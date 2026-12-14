# docs(agent-lint): add the missing npm-scripts caught-outcome clause to the README opening summary

**Complexity: 1/10** — documentation-only wording change, 0 production lines or files, 2 requirements, 1 verification scenario (p=2.61)

## Goal

Restore the one-to-one parallel structure of the opening paragraph in `agent-lint/README.md`, which the missing-package-script rule broke when its addition updated the paragraph's first enumeration of what the linter reports without updating the second enumeration of what is caught. A reader who relies on the opening summary alone should learn that instruction files naming an undefined npm script are caught at lint time, in the same position in the second enumeration that the corresponding item occupies in the first.

## Requirements

1. The second enumeration in the opening paragraph of `agent-lint/README.md` gains a clause for instructions naming npm scripts that `package.json` does not define, immediately after its existing clause for instructions naming files that do not exist — backlog entry: "Add the missing caught-outcome clause for npm scripts to the README opening summary's second enumeration."
2. The inserted clause mirrors the wording already added to the first enumeration for this rule and the pattern of the clause it follows, so that both enumerations carry twelve items in the same order.

## Design decisions

- Insert `instructions naming npm scripts that package.json does not define` directly after `instructions naming files that do not exist` in the second enumeration, because that is the item's position in the first enumeration and the two enumerations have previously maintained one-to-one correspondence in order.
- Mirror the first enumeration's condition (`that package.json does not define`) rather than inventing a shorter outcome phrase, because the first enumeration is the settled wording for exactly this outcome on the same line.
- Edit only the opening paragraph of `agent-lint/README.md` and leave every count and rule list elsewhere in that file and in `product/specs/agent-lint.md` unchanged, because those already state twelve rules and eight error rules correctly and the backlog proposal scopes the repair to the opening summary.

## Preserved behavior

1. The missing-package-script rule keeps reporting exactly what it reports today; this documentation-only change must never alter its messages, positions, or report set. Pinned by `agent-lint/src/rules/missing-package-script/rule.test.ts` "reports a missing run target once at the name column with the seven NDJSON fields", which must keep passing untouched.

## Assumptions

1. The first enumeration already carries the npm-scripts item in third position — `agent-lint/README.md:3` "npm scripts named in instruction files that package.json does not define".
2. The second enumeration's insertion anchor is its second item — `agent-lint/README.md:3` "instructions naming files that do not exist", the clause immediately before "swallowing fences".
3. The functional spec already describes the caught behavior, so no spec text changes — `product/specs/agent-lint.md:47` "### Missing package scripts".

## Existing functionality

1. The opening paragraph's first enumeration at `agent-lint/README.md:3` "npm scripts named in instruction files that package.json does not define" supplies both the wording for the condition and the position the new clause must occupy in the second enumeration.
2. The "Missing package scripts" section at `product/specs/agent-lint.md:47` "### Missing package scripts" already settles the behavior the summary clause describes, so the repair reuses it rather than restating behavior in the spec.

## Implementation steps

Edit only the opening paragraph of `agent-lint/README.md`: in its second enumeration, immediately after the clause for instructions naming files that do not exist, insert a parallel clause for instructions naming npm scripts that `package.json` does not define, mirroring the wording already in the first enumeration. Leave the first enumeration, every count and rule list elsewhere in `agent-lint/README.md` and `product/specs/agent-lint.md`, and all code and tests unchanged. After this step, run `$janissary/scripts/run.mjs check-diff` and `npm --silent run check:diff -- --quiet`.

## Tests

This is a documentation-only plan with no code changes, so no new tests are written and no existing test is edited. No existing agent-lint test covers the README opening paragraph; the missing-package-script rule tests must keep passing untouched, verified through the diff check. The change is verified by reading the paragraph and confirming both enumerations carry twelve parallel items in the same order.

## Out of scope

- The first enumeration of the opening paragraph, and every count and rule list elsewhere in `agent-lint/README.md` or `product/specs/agent-lint.md`.
- All code and tests, including the missing-package-script rule and its tests.
- The user and developer documentation trees under `documentation/`, which are owned by `update-documentation.md`.
- Any correction to the pull request description, which the resolved entry does not require.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and `npm --silent run check:diff -- --quiet`. Then read the opening paragraph of `agent-lint/README.md` and confirm that its first and second enumerations each carry twelve parallel items in the same order, with the npm-scripts item third in both. The edit is incomplete if the second enumeration gains the clause in any other position, if its wording drops the `package.json` condition, or if any other text in the file changes.
