# docs: correct the params schema pull request description

**Complexity: 1/10** — description only: no added lines or edited files, 5 requirements (p=2.84)

## Goal

Make the description of the Zod params schema pull request match the code, so that a reviewer can check each claim and verification step against what it cites.

## Requirements

1. The description says which named types became aliases, that the four plugin request types are deleted, and that the plugin contracts keep their own copies of `AcpRef`. (Review finding: "overstates which named types became aliases".)
2. The list of lint-guarded places includes `src/tab/file-navigator-view.ts`. (Review finding: "leaves the file navigator view module out".)
3. The tab-drag step cites the code that sends `reorderTabTo`. (Review finding: "cites an unrelated line".)
4. The detail and duplicate steps cite the code and tests that produce their expected results. (Review finding: "does not show the expected results".)
5. The description mentions the longer wait in the remote serve test. (Review finding: "never mentions the remote serve test timeout change".)

## Design decisions

- Correct only the named paragraphs and citations, and leave the rest of the description and the title as they are.
- The change is to the pull request description, so no source, test, spec or help file changes.

## Preserved behavior

None found

## Assumptions

1. The drag sends the request from `onReorder={(from, to) => client.send({` at `web/src/CenterActionArea.tsx:62`.
2. A copy into the source's own directory is renamed by `renamed.set(source.abs, nextFreeName(` at `src/file/navigator/paste.ts:64`.

## Existing functionality

1. `maps root slot reorder endpoints` at `web/src/CenterActionArea.test.tsx:283` pins the indices the drag sends.
2. `produces a -2 duplicate and leaves the original` at `src/file/navigator/paste.test.ts:40` pins the duplicate's name.

## Implementation steps

Publish this plan and drain the backlog entry, then apply the five corrections to the pull request description. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

No test is added, because only the description changes.

## Out of scope

Any code change, and any other part of the description.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the description beside each cited line and test. A citation that doesn't show its claim means the edit is incomplete.
