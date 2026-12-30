# Keep NUL bytes out of Git ignore queries
**Complexity: 1/10** — 3 added lines in 1 production file for 2 requirements (p=3.36)

## Goal

Keep one malformed Markdown path from causing an unrelated finding for a gitignored script.

## Requirements

1. Prevent a “NUL in a Markdown path” from splitting a candidate into separate Git queries. Report the missing path as written.
2. Preserve ignore filtering for “every pending reference in that file” when a neighboring path contains a NUL.

## Design decisions

- Skip candidates containing a NUL in the shared checker before resolving their bases. This keeps the written reference available for the diagnostic and prevents normalization from hiding an invalid segment.
- Keep Git's NUL separators between valid paths so filenames with spaces still work.

## Preserved behavior

1. A valid ignored script between two missing scripts stays silent. The test “skips a gitignored path and reports the missing paths around it” guards against losing the exemption or dropping either finding.
2. Task references retain the same exemption. “does not report a gitignored absent path” guards against reporting an ignored task.

## Assumptions

1. Git uses NUL as the record separator in agent-lint/src/fs/missing-references.ts:104, where the arguments include `-z` and `--stdin`.

## Existing functionality

1. Reuse the candidate loop in agent-lint/src/fs/missing-references.ts:141, `reference.candidates`, to exclude invalid paths.
2. Reuse the empty batch check in agent-lint/src/fs/missing-references.ts:165, `relativePaths.length > 0`, to avoid calling Git when every candidate is invalid.

## Implementation steps

1. In `pendingReport` in `agent-lint/src/fs/missing-references.ts`, skip NUL-bearing candidates before trying bases. A malformed script alone yields one missing-script finding. Run `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.
2. Add the regression in `agent-lint/src/rules/missing-script-reference/rule.test.ts` and describe the shared rule in `product/specs/agent-lint.md`. Run `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet` after each change.

## UI design

1. The CLI prints the usual missing-script message at the malformed path's first character. A neighboring ignored path produces no output.

## Tests

- In `agent-lint/src/rules/missing-script-reference/rule.test.ts`, check a script containing a NUL before an absolute-looking suffix alongside an ignored script. Assert the sole finding includes the entire original path and its position.

## Out of scope

Runner scanning, module imports and other review entries.

## Verification

### Read-only review

Read the evidence without running commands or changing files in the review checkout.

In `agent-lint/src/fs/missing-references.ts`, `pendingReport` skips NUL-bearing candidates before `gitIgnoredPaths` joins the remaining paths with NUL separators. The NUL test in `agent-lint/src/rules/missing-script-reference/rule.test.ts` expects only `missing/a\0/outside.sh` at line 1, column 1. The fixture’s `.gitignore` covers `ignored/b.mjs`. Both reference rules call the shared checker, as described in `product/specs/agent-lint.md`.

### Testing in a trusted disposable checkout

Run checks only in a separate, trusted disposable checkout with dependencies prepared. Keep the review checkout read-only. Keep all scratch files and temporary edits in the disposable checkout and discard it after testing, including if interrupted.

Run the diff check with `$janissary/scripts/run.mjs check-diff`, the agent-lint tests, typecheck and lint. Compare the regression with the original checker in a disposable copy. The extra finding for `ignored/b.mjs` should disappear while the NUL path remains. Read the shared spec against both reference rules.
