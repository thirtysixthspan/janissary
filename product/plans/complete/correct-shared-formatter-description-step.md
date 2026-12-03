# Correct the shared-formatter verification step in the pull request description

**Complexity: 1/10** — no production files, lines or new units; 5 description-only requirements and no test scenarios (p=2.84).

## Goal

The pull request asks a reviewer to reject a quiet status-line formatter for doing exactly what it is designed to do: the old check forbids `scripts/check-diff.mjs` from defining the `✓`, `✗` and `- skipped` strings locally, although its detailed `summaryLine` deliberately keeps them. This fix replaces that check in the pull request description's **How to verify** section with a reading-based check that separates the shared quiet formatter from the detailed summary, so a reviewer can confirm both contracts without reporting a false regression. No code or behavior changes.

## Requirements

1. "A wrong step from a plan's Verification section is also corrected in the description's **How to verify**: `work-pull-request-issue.md` can edit the description but not another plan's text, and a completed plan is a historical record." — the corrected step lands in the description's **How to verify**, and the completed plan stays untouched.
2. "The quiet status-line wording has a single definition site in `scripts/check-process.mjs`, which `scripts/quiet-npm.mjs` and `scripts/check-diff.mjs` both re-export" — the step confirms that neither quiet formatter defines the `✓`, `✗` or `- skipped` strings locally and that both re-export `quietStatusLine` from `scripts/check-process.mjs`.
3. "`summaryLine` in `scripts/check-diff.mjs` stays a separate formatter: the detailed report is a different surface with different wording." — the step says `summaryLine` deliberately keeps the detailed `✓`, `✗` and `- skipped` wording, still ends with `result.display`, and keeps the cause colon before the rerun command.
4. "The detailed output shown to people and CI is unchanged." — the step names `scripts/check-diff.mjs`'s `summaryLine` and `product/specs/testing.md`'s detailed-output statement as the sources of the true value.
5. "Correct only paragraphs the resolved work item names, preserving everything else exactly." — every other character of the description and the entire title stay byte-for-byte unchanged.

## Design decisions

- The completed plan is a historical record, so its Verification section is not edited (test-pull-request.md's Step 9 rule quoted in requirement 1).
- A description-only correction changes no application behavior and adds no code, so the check is reading-based rather than an end-to-end app check (plan-template.md's Verification rule).
- The corrected step is one numbered item appended to the existing **How to verify** list; the surrounding paragraphs, including the note that no browser is needed, stay as the author wrote them.
- The step pins the true value to code and spec that a reader can open: `summaryLine` in `scripts/check-diff.mjs` and the detailed-output statement in `product/specs/testing.md`.
- `gh pr edit` replaces the whole body, so the description is written from the current body through `./temp/pr-body.md` with only the named step added; the edit happens after the commit and push, as work-pull-request-issue.md's Step 8.5 requires.

## Preserved behavior

1. The detailed diff failure summary still names the cause and rerun command after a colon; it must not pick up the quiet ` · log:` suffix or lose `result.display`. Pinned by `prints the failure block and summary for a failing check without a retained log path` in `scripts/check-diff.test.mjs`.
2. The standalone quiet alias still returns the documented strings through its existing export name; it must not gain a local formatter in place of the shared one. Pinned by `uses the runner cause and log path wording without inventing error text` in `scripts/quiet-npm.test.mjs`.

## Assumptions

1. `ai/tasks/feature/test-pull-request.md:169` — "`work-pull-request-issue.md` can edit the description but not another plan's text" — fixes the correction's destination.
2. `product/plans/complete/share-quiet-check-status-line-formatter.md:83` — "confirm neither defines the `✓`, `✗` or `- skipped` strings locally" — is the wrong step being replaced.
3. `scripts/check-process.mjs:27` — "`export function quietStatusLine(result)`" — is the single definition site of the quiet wording.
4. `scripts/check-diff.mjs:42` — "`function summaryLine(result)`" — is the detailed formatter whose ending and cause colon must survive.
5. `product/specs/testing.md:39` — "The detailed output shown to people and CI is unchanged." — is the spec's authoritative statement about detailed output.
6. `ai/tasks/feature/work-pull-request-issue.md:148` — "`gh pr edit <reference> --body-file ./temp/pr-body.md`" — is the required publication mechanism.

## Existing functionality

1. `scripts/check-process.mjs:27` — `export function quietStatusLine(result)` — already defines the shared status-line strings.
2. `scripts/quiet-npm.mjs:20` — `export function statusLine(result)` — already re-exports the shared formatter for standalone quiet calls.
3. `scripts/check-diff.mjs:20` — `export function quietStatusLine(result)` — already re-exports the shared formatter for quiet diff calls.
4. `scripts/check-diff.mjs:42` — `function summaryLine(result)` — already formats detailed lines with a cause colon and `result.display`.
5. `product/specs/testing.md:39` — "The detailed output shown to people and CI is unchanged." — already states the detailed-output contract the corrected step cites.

## Implementation steps

1. Read the current body with `gh pr view <recorded PR URL> --json body --jq .body` and write it byte-for-byte to `./temp/pr-body.md`. Append one numbered item after step 17 of **How to verify**, before the closing note that none of the steps needs a browser. The item tells the reader to read `scripts/check-process.mjs`, `scripts/quiet-npm.mjs`, `scripts/check-diff.mjs` and `product/specs/testing.md`, and to expect the `✓`, `✗` and `- skipped` strings only in `quietStatusLine` in `scripts/check-process.mjs`; `statusLine` in `scripts/quiet-npm.mjs` and `quietStatusLine` in `scripts/check-diff.mjs` are one-line re-exports with no local definitions. It then expects `summaryLine` in `scripts/check-diff.mjs` to keep the detailed `✓`, `✗` and `- skipped` wording, end with `result.display` and keep the cause colon, and cites `product/specs/testing.md`'s detailed-output statement as the source of that value. A quiet alias defining those strings locally, or a `summaryLine` missing `result.display` or the cause colon, is a failure of the check. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Keep the plan file, the backlog entry removal and the commit in the repository change; do not edit the description until the commit is pushed, per work-pull-request-issue.md Step 8.5. Apply the body file with `gh pr edit <recorded PR URL> --body-file ./temp/pr-body.md` after the push, then confirm the title is unchanged and the PR is still open. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

1. The **How to verify** section in the pull request description gains one reading-based numbered item; no other text on the page changes.
2. The item's expected result distinguishes the shared quiet status line from the detailed summary line a reader sees in a non-quiet `check:diff` run.

## Tests

No new tests. This plan adds no code, changes no application behavior and edits no spec, so inventing a test would be out of place. The existing assertions in `scripts/quiet-npm.test.mjs` and `scripts/check-diff.test.mjs` keep pinning the quiet alias strings and the detailed summary behavior, respectively, and no documentation test is introduced.

## Out of scope

- Production code, scripts, tests, specs, help pages, and user or developer documentation.
- Edits to `product/plans/complete/share-quiet-check-status-line-formatter.md` or any other completed plan.
- Changes to the pull request title, other description paragraphs, or change-set statistics in the corrected step.
- New commands, flags, output wording, or a second formatter implementation.

## Verification

`$janissary/scripts/run.mjs check-diff` must pass with no lint, typecheck or test regressions. Then read `scripts/check-process.mjs` at `quietStatusLine`, `scripts/quiet-npm.mjs` at `statusLine`, `scripts/check-diff.mjs` at `quietStatusLine` and `summaryLine`, and `product/specs/testing.md` at its statement that detailed output is unchanged. The reader should find the `✓`, `✗` and `- skipped` strings defined only in the shared formatter, both quiet aliases returning it in one line, `summaryLine` still ending in `result.display` with a cause colon, and the spec confirming the detailed report is unchanged. A local formatter in either quiet alias, a `summaryLine` that has lost `result.display` or the cause colon, or a corrected step absent from the pull request's **How to verify** section shows the change was not made correctly.
