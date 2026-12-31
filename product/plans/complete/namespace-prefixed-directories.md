# Group prefixed directories and files into one namespace
**Complexity: 2/10** — 5 requirements and 11 manual scenarios (p=3.758)

## Goal

Let the namespacing task move related sibling directories alongside files. A group such as `widget-panel/`, `widget-tools/` and `widget-runner.ts` should land under `widget/` in one run.

## Requirements

1. Discover and select “prefix-* directories” in the same parent as matching files, including groups made entirely of directories.
2. Move each selected directory intact, dropping the prefix only from its name. Keep nested files, tests and assets together.
3. Resolve imports across moved directories, flat files and stationary callers. Preserve paths within a moved directory.
4. Apply the existing size, cohesion, collision and safety checks to the combined group. Stop on a blocked named group.
5. Preserve “prefix-* files” support, including colocated tests and a related bare entry. Verify a file-only example manually.

## Design decisions

- Count each source-bearing directory once alongside non-test source files. The parent and prefix identify the group, so nested files cannot inflate its size.
- Expand each directory move into a mapping for its descendants before rewriting paths. Resolve relative imports from the new importer to the new target so depth changes work in either direction.
- Check destination roots before moving anything. A directory with the same destination as an existing directory would otherwise nest inside it.

## Preserved behavior

None found

## Assumptions

1. `src/tasks.ts:102` describes “Executable task prompts”. The task itself defines the move.
2. `ai/tasks/hygiene/improve-namespacing.md:29` exempts named groups from the size threshold.

## Existing functionality

1. Reuse the parent and prefix survey at `ai/tasks/hygiene/improve-namespacing.md:85` (“Survey both trees recursively”).
2. Extend the inventory at `ai/tasks/hygiene/improve-namespacing.md:132` (“Write the move inventory”) and the existing compiler loop at line 219.

## Implementation steps

1. Update `ai/tasks/hygiene/improve-namespacing.md` from selection through reporting. Show how a directory moves as a unit and how to resolve imports from its descendants. Run `$janissary/scripts/run.mjs check-diff`.
2. Describe the workflow in `product/specs/task-picker.md` and check the task against the examples below. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The task report lists directory moves alongside source and test counts. A blocked named request identifies the conflicting paths before any move.

## Tests

Review the executable prompt and spec manually. The repository excludes automated tests of task text.

1. For requirements 1 and 2, trace a directory-only group and a mixed group with nested tests and assets. Verify each directory counts once.
2. For requirement 3, trace imports within a directory, across moved siblings, into the group and out to an unchanged dependency.
3. For requirement 4, check a named pair, an unnamed pair, a colliding target and an unrelated sibling.
4. For requirement 5, trace a file-only move with a test and a bare entry.

## Out of scope

Application code, research tasks, and actual namespace moves in this checkout.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Trace `src/widget-panel/view.ts` importing `../widget-tools.js` through the inventory. The new path from `src/widget/panel/view.ts` to `src/widget/tools.ts` is `../tools.js`. An extra parent level would resolve outside the namespace. Check that the task and spec agree on selection, collisions and reporting.
