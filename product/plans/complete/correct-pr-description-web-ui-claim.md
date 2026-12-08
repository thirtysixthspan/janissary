# docs(pr): correct the pull request description's web UI change claim

**Complexity: 1/10** — description-only correction, 0 production lines and files, 2 requirements (p=2.35)

## Goal

The "What" section of pull request 2438's description says "The web UI change is limited to the projected tab's focus behavior", but the pull request changes no web production code: the only `web/` files in its diff are `web/src/harness/HarnessTabLayer.test.tsx` and an unrelated `act()` fix in `web/src/plugins/shell/ShellTab.test.tsx`. A reviewer reading the claim looks for a client change that does not exist. Replacing the sentence makes the description agree with the diff and points the reviewer at the existing client code the background child relies on and the test that pins it.

## Requirements

1. The sentence "The web UI change is limited to the projected tab's focus behavior." is replaced with one stating that no web production code changes, per the entry: "Replace that sentence in the PR body with one stating that no web production code changes".
2. The replacement says a background child relies on the existing non-current tab handling in `web/src/harness/HarnessTabLayer.tsx`, pinned by the background-child case in `web/src/harness/HarnessTabLayer.test.tsx`, per the entry's Proposal.

## Design decisions

- Only the one sentence in the "What" section's server-side paragraph changes; every other paragraph of the body, and the title, stay exactly as written, as `work-pull-request-issue.md` requires.
- The correction is applied with `gh pr edit --body-file` after the branch commit is pushed, so the description never describes work not yet on the branch.
- The replacement names no counts of commits, files, or lines.

## Preserved behavior

1. A background child stays hidden, inert, and unfocused until a normal tab switch focuses its terminal; a regression would let a newly launched child steal focus. Pinned by `keeps a background child hidden, inert, and unfocused until a normal tab switch focuses its terminal` in `web/src/harness/HarnessTabLayer.test.tsx`. No code changes here, so it keeps passing.

## Assumptions

1. `git diff --name-only origin/master...HEAD -- web/` lists only `web/src/harness/HarnessTabLayer.test.tsx` and `web/src/plugins/shell/ShellTab.test.tsx`.
2. `web/src/harness/HarnessTabLayer.tsx:38` `const isActive = isVisible && t.label === current?.label;` and `:50` `inert={!isVisible}` are the existing non-current tab handling that keeps a background child inactive, inert, and hidden.
3. `web/src/harness/HarnessTabLayer.test.tsx` `describe('HarnessTabLayer background child', ...)` holds the background-child case added on this branch.

## Existing functionality

1. `HarnessTabLayer` in `web/src/harness/HarnessTabLayer.tsx` already renders a non-current harness tab with `display: none`, `inert`, and `active={false}`; the corrected sentence names it.

## Implementation steps

1. After this plan and the backlog removal are committed and pushed, read the current body with `gh pr view <reference> --json body`, replace the single sentence named in Requirement 1 with the corrected sentence, write the full body to `./temp/pr-body.md`, and apply it with `gh pr edit <reference> --body-file ./temp/pr-body.md`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Description-only change with no code changes; no tests are added. Verify by reading the updated body against `git diff --name-only origin/master...HEAD -- web/`.

## Out of scope

Any change to web or server code, the pull request title, other description paragraphs, and anything under `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run `git diff --name-only origin/master...HEAD -- web/` and confirm only test files are listed, and read the pull request body: the "What" section must no longer claim a web UI change and must name `HarnessTabLayer.tsx` and its background-child test. A remaining "web UI change" sentence shows the edit is incomplete.
