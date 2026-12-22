# Remove the AI attribution line from the tts pull request description

**Complexity: 1/10** — no production lines or files, 4 requirements, 0 test scenarios (p=2.71)

## Goal

The description of pull request #2674 ends with a "Generated with Claude Code" line, which the repository's own rules forbid in pull request text. Removing it keeps the attribution out of any merge commit message or release note built from the description, and leaves every other part of the description as its author wrote it.

## Requirements

1. The pull request description no longer contains the final "Generated with Claude Code" line, from the review finding "Remove the AI attribution line from the end of the pull request description, which the build playbook's no-attribution rule forbids."
2. No blank line is left dangling at the end of the description where the attribution line was, from the proposal "delete only the final 'Generated with Claude Code' line and the blank line before it".
3. Every other section of the description (What, Known limitations, Behavior examples, Screenshots, How to verify) stays byte-for-byte unchanged, from the proposal "leaving every other section ... byte-for-byte unchanged".
4. The pull request title is unchanged, from the task rule "Changing the PR title or unrelated description text" being forbidden.

## Design decisions

- Change the description with `gh pr edit --body-file`, starting from the body that `gh pr view --json body` returns, because the work item is a description correction and the task allows `gh pr edit --body-file` only for that (see Assumption 3).
- Cut the body at the end of the last How to verify step and drop everything after it, so the edit removes only the attribution line and the blank line before it (see Assumption 4).
- Apply the description edit after the plan commit is pushed, as the task's publication step requires.

## Preserved behavior

None found

## Assumptions

1. `ai/tasks/feature/build-a-complex-feature.md:25` forbids the line: "Do not add AI authorship notes, generated-by lines, or co-author trailers to plans, code, commits, or pull request text."
2. `ai/shared/agents.md:7` names the exact line as forbidden: "no “Generated with Claude Code” (or similar) lines or badges".
3. `ai/tasks/feature/work-pull-request-issue.md:25` limits description edits: "use `gh pr edit --body-file` only for description corrections named by the entry or the named work item".
4. The current body's last section is `### How to verify`, whose last step ends "Expect `TTS: no provider configured.`.", followed by one blank line and the line "🤖 Generated with [Claude Code](https://claude.com/claude-code)".

## Existing functionality

1. `ai/tasks/feature/work-pull-request-issue.md:148` gives the description-correction procedure: read the body, write the full revised body to `./temp/pr-body.md`, and apply it with "gh pr edit <reference> --body-file ./temp/pr-body.md".

## Implementation steps

1. Read the live body with `gh pr view <PR URL> --json body` and write it to `./temp/pr-body.md` with the trailing blank line and "🤖 Generated with [Claude Code](https://claude.com/claude-code)" line removed, so the body ends at "Expect `TTS: no provider configured.`.". Compare the two bodies to confirm the removed text is the only difference. The build command is `$janissary/scripts/run.mjs check-diff`; no source file changes.
2. After the push, apply it with `gh pr edit <PR URL> --body-file ./temp/pr-body.md`.

## Tests

This is a documentation-only change to pull request text with no code changes, so it adds no tests. Verify it by reading the description back.

## Out of scope

- The other six entries in `product/backlog/pull-request.md`, including the one that anchors description claims to code and tests.
- The pull request title and every other section of the description.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run `gh pr view <PR URL> --json body` and confirm the body ends with the last How to verify step, contains no "Generated with" text, and differs from the original only by the removed attribution line and the blank line before it. A remaining "Claude Code" line, a trailing blank line, or any other changed line shows the edit is incomplete.
