# Name the shared test tooling changes in the video embeds pull request description

**Complexity: 1/10** — 0 production lines, 0 production files, 3 requirements (p=2.56)

## Goal

The "What" section of pull request 2823's description says "Only the documentation site changes." The pull request also changes the diff-scoped check runner and the server test project, which every contributor uses. Correct the sentence and name both changes, so a reviewer knows to look at them.

## Requirements

1. The description no longer says that only the documentation site changes. From the entry: "The second sentence is true and the first is not."
2. The description says that the diff-scoped check now selects the server tests for a changed path under `documentation/.vitepress/`. From the entry: "The description mentions neither change anywhere."
3. The description says that the `server` test project now loads the Vue plugin, and that every server and script test runs through that project. From the entry: "The description mentions neither change anywhere."

## Design decisions

- Replace the one wrong sentence and add one paragraph to "What" for the two tooling changes. Keep the sentence about the server and web UI, because it is true.
- Name the function, the configuration file and the test, as the rest of the description does.
- Say that the check selects the server tests, not that it runs every related test. The other recorded entry covers a test that the selection misses.
- Change no code, test or spec. The behavior is as intended, and `product/specs/testing.md` already describes the selection.

## Preserved behavior

None found

## Assumptions

1. The wider selection is in `selectChecks` at `scripts/diff-checks.mjs:54`: `f.startsWith('documentation/.vitepress/')`.
2. The plugin is loaded for the `server` project at `vitest.config.ts:13`: `plugins: [vue()]`.
3. The pull request changes nothing under `src/` or `web/`, so "The application's server and web UI are untouched." stays.

## Existing functionality

1. `scripts/diff-checks.test.mjs:46` covers the selection: "selects the server tests for the documentation site's own code, but not for its pages".
2. `product/specs/testing.md:73` describes it: "the documentation site's code in `documentation/.vitepress/`".

## Implementation steps

1. Remove the resolved entry from `product/backlog/pull-request.md` and leave the other entry unchanged. Run `$janissary/scripts/run.mjs check-diff`.
2. After the push, replace the wrong sentence in the live description's "What" section and add the paragraph on the test tooling. Run `$janissary/scripts/run.mjs check-diff` before the push, since the description is not a file on the branch.

## Tests

This is a documentation-only change with no code changes, so it adds no tests. Run the existing `scripts/diff-checks.test.mjs`, which the description cites, and verify the new sentences by reading them.

## Out of scope

- The other entry in `product/backlog/pull-request.md`, including its corrections to other parts of the description.
- The description's title and every other sentence.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then compare the live description with its earlier text and read it beside `scripts/diff-checks.mjs` and `vitest.config.ts`. Only the "What" section may differ. A remaining claim that only the documentation site changes, or a tooling change left unnamed, shows the edit is incomplete.
