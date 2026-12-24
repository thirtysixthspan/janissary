# Read only the needed part of files under review

**Complexity: 1/10** — no production code, 5 requirements, instruction and spec text only (p=2.84)

## Goal

Eight reviewers judge the same pull request, and the shared rules give each of them one way to open a file at a commit: print all of it. A one-line change in a long file is then read whole eight times, and again at each later request. The issue asks that "pull request review sub agents should try to avoid reading entire files when not necessary." The review must stay as careful as it is now.

## Requirements

1. A reviewer reads every changed file's full diff, and reads the code around a change by line range or search rather than printing the file ("avoid reading entire files").
2. A reviewer still reads a whole file when its judgment needs one ("when not necessary").
3. A reviewer never returns or drops a finding on a hunk or search hit alone. It widens the range until the surrounding code settles the question.
4. A reviewer doesn't open an added file again after its diff, which already shows every line.
5. Every changed file is still judged at the new head on each service request.

## Design decisions

- The rule goes in “Read by SHA” in the review's `shared.md`. Every reviewer reads that section, and `task.md` already sends the review itself there for its own reading, so no task file repeats it.
- Ranges come from `git blame -s -L`, because `git show` can't print part of a file, the rules forbid piping its output into a filter, and the working tree may not be at the diff's head. `git diff -U<lines>` and `git grep -C <lines>` cover the other two cases.
- The rule covers files under review and the code around them. Task files, guidelines, and the plans that hold promises are named as exceptions, so they are still read in full.
- There is no line limit or read budget, because either would push a reviewer to stop before a finding is verified.

## Preserved behavior

None found. The playbooks have no automated tests, by the testing practices. The Verification section covers the rules that must survive.

## Assumptions

1. Reviewers read committed objects only: `ai/tasks/feature/review-pull-request/shared.md:74`, "Read committed objects, never the working tree".
2. The review itself reads with the same commands: `ai/tasks/feature/review-pull-request/task.md:129`, "with the commands in the “Read by SHA” section".
3. Output filters are forbidden: `ai/shared/agents.md`, "no piping into `tail`/`head`".

## Existing functionality

1. The per-status reading list, `ai/tasks/feature/review-pull-request/shared.md:84`, "the whole file is the change, so read all of it", is reworded in place.
2. The list of allowed read-only commands, `ai/tasks/feature/review-pull-request/shared.md:9`, "Use only read-only commands", gains `git blame`.

## Implementation steps

In `ai/tasks/feature/review-pull-request/shared.md`, extend “Read by SHA” with the range commands, the rule, and when a whole file is needed, and reword its added and modified entries. Allow `git blame` under “Read only”, and in the allowed commands of `ai/tasks/feature/review-pull-request/task.md`, because the review reads with the same section. Then reconcile two passages in the same file that read as whole-file reads: item 4 of “Work as a service reviewer” and drop rule 4. Then have `ai/tasks/feature/review-pull-request/test-quality.md` name the parts of a spec it needs, while it still reads the plans whole. Last, update `product/specs/pull-request-review.md`. The build command for each step is `$janissary/scripts/run.mjs check-diff`.

## Tests

None. This changes only playbooks and a spec, and the testing practices rule out automated coverage of the `ai/` tree. The documents are verified by reading them.

## Out of scope

- How rules are read and kept across requests, which an earlier change settled.
- Splitting files among reviewers, or having one reviewer trust another's reading.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Run each command the section gives against a real commit and confirm it prints only the part asked for. Then read the review's files together and confirm that every changed file and line is still judged, that no passage still tells a reviewer to print a whole file without a reason, and that rules, guidelines, and plans are still read in full. A leftover instruction to open a whole added or modified file would show the edit is incomplete.
