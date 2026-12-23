# Write backlog entries with no blank lines inside

**Complexity: 2/10** — ~6 added lines, 11 edited agent files, 3 requirements (p=4.05)

## Goal

"backlog items should have no spaces between lines in a single bullet." The backlog guideline asks for one blank line between an entry's parts, and the worked examples in the tasks show it that way.

## Requirements

1. An agent writes an entry's bullet, scores, and paragraphs on consecutive lines, with no blank line between them.
2. Two blank lines still separate one entry from the next.
3. Every worked example of an entry under `ai/` shows this layout.

## Design decisions

- **The rule is also stated under "Item types".** Most tasks that write entries send the reader to that section alone, and its templates already have no blank lines.
- **The gap between entries doesn't change.** The request covers the lines inside one bullet.
- **Recorded entries aren't reformatted.** The guideline's "Never migrate an existing entry" rule still applies.

## Preserved behavior

- **Entries in the old layout are still read whole.** Negative assertion: no task ends an entry at a blank line. Tasks take an entry from its bullet through its last paragraph, up to the next bullet or heading. It's checked by reading, because `ai/` files have no automated tests.

## Assumptions

1. No code parses the layout of an entry: `src/project/init.ts` only creates the files, and `scripts/pr-commit-research.mjs` compares whole files.

## Existing functionality

1. The layout rule: "Common rules" and "Item types" in `ai/guidelines/backlog.md`.
2. Its restatements: "Writing a finding" in `ai/tasks/analysis/shared.md`, and `product/specs/agent-guidance.md`.

## Implementation steps

1. Change the rule in the guideline and in `shared.md`, and remove the blank lines inside the 11 worked entries in the analysis, feature, and research tasks. Update `product/specs/agent-guidance.md`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- Entries already recorded, such as the ones in `product/backlog/technical-debt.md`.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`, which must report no errors.
2. Search `ai/` for a score line with a blank line above or below it. There must be no hits.
