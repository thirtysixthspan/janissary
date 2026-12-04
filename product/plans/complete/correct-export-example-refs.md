# Correct the memory export description examples to seed their references

**Complexity: 1/10** — docs-only: 0 production lines or files edited, 4 acceptance requirements and 0 test scenarios (p=2.713)

## Goal

The pull request description's Whole-store export transcript and the How to verify Setup paragraph seed the first record without a `--ref` flag, yet the exported array shows that record with `refs` of `["src/a.ts"]`. The cited test seeds the same record with `--ref src/a.ts`, and the code takes references only from the `refs` request field. A reader reproducing the transcript would see export appear to invent references. This change corrects the two seed commands so the published examples follow from their commands and from the already-correct implementation and tests. It is a pull request description correction: no application behavior changes.

## Requirements

1. The first `memory record` command in the Whole-store export transcript must include `--ref src/a.ts`, from the Proposal: "add `--ref src/a.ts` to the first `memory record` seeding command in the Whole-store export transcript".
2. The first seed command in the How to verify Setup paragraph must include `--ref src/a.ts`, from the Proposal: "and to the Setup paragraph of How to verify".
3. The corrected seeds must make the first record's `refs` of `["src/a.ts"]` follow from the commands shown in the whole-store, filtered-export, and MCP examples, from the Proposal: "so the shown `refs` value follows from the seed exactly as it does in `src/commands/memory.test.ts`; the filtered-export and MCP examples use that same seeded store and then match too".
4. Every other paragraph of the description, the PR title, and every repository file other than the plan and the resolved backlog entry must stay byte-for-byte unchanged, from the Proposal: "Re-read every transcript after editing so each expected field follows from the commands shown" and the task's rule to correct only the named paragraphs.

## Design decisions

- Add the flag rather than deleting the shown references: the expected arrays, the cited test, and the implementation all agree on `["src/a.ts"]`, so the seed is the inconsistent side.
- Change exactly the two seed commands named by the work item: the Whole-store export transcript's first `memory record` line and the Setup paragraph's first `memory record` line.
- Keep the second seed (`memory record <store-id> "another note"`) unchanged; its empty `refs` array already follows from a flagless record.
- Leave the filtered-export and MCP expected arrays untouched; they read the same store seeded by the corrected first command.
- Treat this as a documentation-only correction: no automated test is added, because `src/commands/memory.test.ts` and `src/memory/actions.test.ts` already pin the real field order and reference handling.
- Apply the description only after the plan and backlog commit is pushed, using `gh pr edit --body-file`, as the work task requires.
- Remove the resolved entry from `product/backlog/pull-request.md`, restore the empty master skeleton, and move the plan from `draft/` through `ready/` to `complete/`; these are bookkeeping writes, not code changes.

## Preserved behavior

1. Whole-store export must keep returning one compact JSON array of full records in ascending ID order with `id`, `title`, `content`, `refs`, `created`, and `updated` in that order; the regression would be a description that implies references are inferred or fields are reordered. Representative test: `it('prints identical compact JSON for whole-store and filtered export')` at `src/commands/memory.test.ts:76`.
2. A record seeded without `--ref` must keep exporting an empty `refs` array and filtered export must keep returning the same record as whole-store export; the regression would be changing the code or the second seed to fit a false example. Representative test: `it('answers a whole-store export in ascending id order with the same fields as get')` at `src/memory/actions.test.ts:319`.

## Assumptions

1. `src/commands/memory.test.ts:77` — ``printed(`memory record ${STORE} --title build-memory --ref src/a.ts "full note body"`)`` is the seed the description's transcript cites.
2. `src/commands/memory.test.ts:83` — ``expect(records[0]).toMatchObject({ id: 1, title: 'build-memory', content: 'full note body', refs: ['src/a.ts'] })`` pins the first record's exported fields.
3. `src/memory/actions.ts:35` — `const refs = request.refs ?? [];` means a flagless `memory record` stores no references and nothing infers them from content.
4. `src/memory/records.ts:50` — `const ALL_RECORDS_SQL = 'SELECT id, title, content, refs, created, updated FROM records ORDER BY id ASC';` pins the exported field set and order.
5. The current PR body at `https://github.com/thirtysixthspan/janissary/pull/2311` contains the Whole-store export transcript and the Setup paragraph whose first seed lacks `--ref src/a.ts`.

## Existing functionality

1. `src/commands/memory.test.ts:76` (`prints identical compact JSON for whole-store and filtered export`) already demonstrates the exact seed-to-export relationship the description should show; reuse it as the wording and behavior anchor instead of editing code.
2. `src/memory/actions.ts:31` (`recordMemory`) and `src/memory/records.ts:50` (`ALL_RECORDS_SQL`) already implement reference storage and full-field export, so no implementation change is needed.
3. `gh pr view <reference> --json body` and `gh pr edit <reference> --body-file` already provide the read-and-replace path for a live description correction, as directed by `ai/tasks/feature/work-pull-request-issue.md` Step 8 sub-step 5.

## Implementation steps

1. Read the full current body of PR 2311 and save it unchanged to `./temp/pr-body.md`. Observable result: the saved file is the exact current body, with the Whole-store transcript's first seed still flagless. Confirm with `$janissary/scripts/run.mjs check-diff` (quiet form: `npm --silent run check:diff -- --quiet`) that no repository file changed.
2. In `./temp/pr-body.md`, add `--ref src/a.ts` to the first `memory record` command in the Whole-store export transcript, between `--title build-memory` and `"full note body"`, and to the first seed command in the Setup paragraph of How to verify. Change no other character, including the second seed, all expected arrays, anchors, headings, and closing paragraph. Observable result: both seed lines now read `memory record 3f2a9c1e-7b4d-4e8a-9f10-2c5d6e7f8a9b --title build-memory --ref src/a.ts "full note body"`. Confirm with `$janissary/scripts/run.mjs check-diff` (quiet form: `npm --silent run check:diff -- --quiet`) that lint, typecheck, and tests stay green and no source file changed.
3. Re-read the whole revised body and check every transcript: the whole-store array's first `refs` follows from the corrected seed, the second record's empty `refs` follows from its flagless seed, the filtered-export and MCP arrays show the same first record, and every other command's expected output still follows from its command. Confirm with `$janissary/scripts/run.mjs check-diff` (quiet form: `npm --silent run check:diff -- --quiet`) that the working tree still holds only plan and backlog bookkeeping.
4. Move the plan from `./product/plans/draft/` to `./product/plans/ready/`, then, after the description correction is published, to `./product/plans/complete/`; remove the resolved entry from `./product/backlog/pull-request.md` and restore the exact comment-and-heading skeleton. Commit and push the bookkeeping with `pr-commit`, then apply the correction with `gh pr edit https://github.com/thirtysixthspan/janissary/pull/2311 --body-file ./temp/pr-body.md`. Confirm with `$janissary/scripts/run.mjs check-diff` (quiet form: `npm --silent run check:diff -- --quiet`) that the tree is clean apart from the expected bookkeeping before the commit.

## Tests

Documentation-only plan; no new automated tests. The behavior shown by the examples is already pinned by `it('prints identical compact JSON for whole-store and filtered export')` at `src/commands/memory.test.ts:76` (requirements 1–3, preserved behaviors 1 and 2) and by the whole-store export assertions in `src/memory/actions.test.ts:319` (requirements 2 and 3). Verify by reading the saved body against the cited test rather than adding coverage. Run `npm --silent run check:diff -- --quiet` after each step; the existing tests must keep passing unchanged.

## Out of scope

No change to `src/`, any test, any spec, any help page, or any file under `documentation/user-documentation/` or `documentation/developer-documentation/`. No change to `src/memory/actions.ts`, `src/memory/records.ts`, the expected arrays, the second seed, the PR title, or any other description paragraph. No merge, close, replacement, force-push, history rewrite, or `npm run check`. The backlog entry's alternative of dropping `refs` from the expected arrays is rejected because the tests and code pin `["src/a.ts"]` for a seed with `--ref src/a.ts`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (quiet form: `npm --silent run check:diff -- --quiet`) and require it to be green. Read `./temp/pr-body.md` in full after editing and compare it against `gh pr view https://github.com/thirtysixthspan/janissary/pull/2311 --json body`: the only differences must be the two added `--ref src/a.ts` flags. Confirm the Whole-store export transcript, the filtered-export transcript, the MCP transcript, and the Setup paragraph each show a first record with `refs` of `["src/a.ts"]` and a second with `[]` where applicable, and that all other paragraphs, the title, and the repository's source and tests are untouched. After publication, confirm the PR is still open and its `headRefOid` matches the pushed commit.
