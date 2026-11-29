# Correct pick verification commands in the pull request description

**Complexity: 1/10** — no production lines added and no production files edited; 9 stated requirements (two command rewrites plus seven preservation constraints) carry the score with 0 test scenarios and 0 new units (p=3.20).

## Goal

Pull request #2273's "How to verify" steps 8 and 13 tell a reader to run `question pick` with `--max` and `--default` after the options. The implemented grammar rejects those forms, so a reader following the published steps sees the shared usage text instead of a panel and cannot exercise the over-cap or tab-switch behavior those steps are written to demonstrate. Put the flags before the first option so both steps reach the behavior they describe.

## Requirements

1. Step 8's command reads `question pick "Q" --max 1 a b` rather than `question pick "Q" a b --max 1`.
2. Step 13's command reads `question pick "Q" --default a a b` rather than `question pick "Q" a b --default a`.
3. Every anchor cited in step 8 stays exactly as written.
4. Every anchor cited in step 13 stays exactly as written.
5. The expected result of step 8 stays exactly as written.
6. The expected result of step 13 stays exactly as written.
7. Every other paragraph of the pull request body stays byte-for-byte as the author wrote it.
8. The pull request title stays untouched.
9. Only the resolved entry is removed from `./product/backlog/pull-request.md`; the second entry stays byte-for-byte unchanged.

## Design decisions

1. **The fix is a live-artifact correction, not a code change.** The grammar is correct and already tested; only the reader-facing instructions are wrong. No source, test, spec, or help file needs editing, and the plan says so rather than inventing a code change to justify the work.
2. **The body is rewritten wholesale from a file, after the push.** `gh pr edit` replaces the entire body, and multi-line markdown breaks in an inline `--body` string, so the full revised body is written to `./temp/pr-body.md` and applied with `--body-file`. Applying it after a successful push means the description never claims work that is not on the branch.
3. **Preservation is the editor's job.** Only the two command strings named by the resolved entry change; the surrounding sentences, anchors, expected results, and all other paragraphs are carried across unchanged.
4. **The workflow artifacts are still committed.** The finished plan under `./product/plans/complete/` and the removed backlog entry give the PR a real change to ship, so the `pr-check-changes` guard fires normally.

## Preserved behavior

None found — no application behavior is added, removed, or changed, and no existing test pins the pull request description. Requirements 3 through 8 carry the prose-preservation constraints instead.

## Assumptions

1. `src/question-command.ts:96-112` — the leading-flag loop `for (; index < tokens.length; index++)` consumes `--max` and `--default` only until the first non-flag token.
2. `src/question-command.ts:67` — `if (token.startsWith('--')) return undefined;` makes a flag after the first option return `QUESTION_USAGE` and open no panel.
3. `product/backlog/pull-request.md:5-13` — the resolved entry's `Proposal` names exactly the two substitutions and requires the anchors and expected results to remain unchanged.
4. `ai/tasks/work-pull-request-issue.md:148-154` — Step 5.5 prescribes applying the correction after the push with `gh pr edit 2273 --body-file ./temp/pr-body.md` and leaving every other paragraph intact.

## Existing functionality

1. `scripts/pr-create-pr.sh:28` — the repo already passes `--body-file "$BODY_FILE"` to `gh` for multi-line markdown, which is the same route Step 5.5 uses.
2. `src/question-command.test.ts:169-170` — the table `rejects malformed pick command: %s` pins that a flag after an option is rejected.
3. `src/question-command.test.ts:134-141` — `accepts a cap above the option count` pins that `--max 1 a b` is the well-formed spelling for the over-cap case.

## Implementation steps

1. Read the live body with `gh pr view 2273 --json body` and check the two target lines against `src/question-command.ts:90-118`; confirm no other paragraph mentions a malformed pick command. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Move this plan from `./product/plans/ready/` to `./product/plans/complete/` with plain `mv`, and remove only the resolved entry's lead bullet through its `Proposal` paragraph from `./product/backlog/pull-request.md`, leaving the leading comment, heading, and second entry byte-for-byte intact. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Commit the plan and backlog removal as one Conventional Commit and push to `feat/question-pick-multi-select`. After the push succeeds, write the full revised body to `./temp/pr-body.md` with exactly the two substitutions from Requirements 1 and 2, and apply it with `gh pr edit 2273 --body-file ./temp/pr-body.md`. Do not touch the title. Build command: `$janissary/scripts/run.mjs check-diff`.
4. Confirm the pull request is still `OPEN` and its `headRefOid` matches local `HEAD`. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

1. None — no application screen, control, key binding, or style changes. The edited artifact is the pull request body rendered on GitHub, outside the product's UI tree.

## Tests

No automated tests. The change introduces no code and changes no application behavior; the two corrected commands exercise parsing paths already pinned by `src/question-command.test.ts` and the panel behaviors already pinned by the rendering tests named in the existing steps. Tests of prose are not introduced.

## Out of scope

- Source, test, spec, help, or user/developer documentation changes.
- Changing the pull request title or any description paragraph other than the two named commands.
- Editing or removing the second backlog entry.
- Merging or closing the pull request, or pushing to any other branch.

## Verification

`$janissary/scripts/run.mjs check-diff` — expected to pass with no lint, typecheck, or test regression.

Manual, reading-based: run `gh pr view 2273 --json body` and compare the live body with the pre-edit body. Confirm the only two differences are `question pick "Q" a b --max 1` becoming `question pick "Q" --max 1 a b` in step 8 and `question pick "Q" a b --default a` becoming `question pick "Q" --default a a b` in step 13; that both steps keep their anchors and expected results; that every other paragraph and the title are unchanged; and that `./temp/pr-body.md` appears in no commit. A third difference, a changed anchor, or a missing flag reorder shows the edit was not applied correctly.
