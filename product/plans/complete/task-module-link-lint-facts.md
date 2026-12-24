# Link the task modules guideline to the agent lint's own documentation

**Complexity: 1/10** — ~1 added line, 1 edited file, 4 requirements (p=3.16)

## Goal

The task modules guideline lists what the agent lint reads and skips. Those facts belong to the lint's configuration and README, and the copy already leaves some out. An author who trusts the list may leave a stale path behind after a move. This fix replaces the list with the point an author needs and a link to each owner.

## Requirements

1. The guideline no longer lists what the lint reads and skips (backlog entry: "keeps its own copy of what the agent lint reads and skips").
2. The guideline says a clean lint misses stale references, bare names and files outside its scope among them, and that the repository search is what finds them (backlog entry: "An author who takes the list as complete may trust the lint for a reference it never reports").
3. The guideline links to the owners of the lint's facts (backlog entry: "The guideline links to neither").
4. The guideline keeps its advice about the old file on `master` and in the installation, and about launching by the old path until the merge (current guideline: "launch a task that reads itself from `master`, as the review does, by its old path").

## Design decisions

- **Merge the two lint bullets.** Both say a clean lint isn't proof that a move is complete, so one bullet makes the point once and the section gets shorter.
- **Name two gaps as examples.** Bare names and files outside the lint's scope are the two an author is most likely to meet in a move. The README has the rest. See [Assumptions](#assumptions) 1 and 2.
- **Link the configuration as well as the README section.** The README section covers what the rule skips, and only the configuration holds this repository's file list. See [Assumptions](#assumptions) 1 and 2.
- **Leave the script path clause as it is.** It is already one short clause, and it tells the author what to do.

## Preserved behavior

None found

## Assumptions

1. The configuration owns the file list: `agent-lint.config.json:2` `"files": ["ai/**/*.md", "AGENTS.md"]`.
2. The README owns what the rule reports and ignores: `agent-lint/README.md:169` `missing-task-reference`, and `agent-lint/README.md:185` `A bare filename with no`.
3. The agent lint checks that a link's file exists but not its fragment, so the anchor needs a check by hand: `agent-lint/README.md:155` `the fragment itself is not validated`.

## Existing functionality

1. The advice to search the whole repository, which stays as it is: `ai/guidelines/task-modules.md:33` `Search the whole repository for the old path`.
2. The two bullets to merge: `ai/guidelines/task-modules.md:34` `Don't count on the agent lint` and `ai/guidelines/task-modules.md:35` `A working old name or a clean agent lint`.

## Implementation steps

1. **Merge the two bullets** in the section “Moving or renaming a task, module, or part” of `ai/guidelines/task-modules.md`, as the design decisions describe and following `ai/guidelines/human-writing-guidelines.md`. Build command: `$janissary/scripts/run.mjs check-diff`. Run `npm run lint:agents` as well.

## Tests

None. This is a documentation-only change with no code, and files under `ai/` get no automated tests. It is checked by reading.

## Out of scope

- The other entry in the pull request backlog, about `ai/guidelines/running-scripts.md`.
- Any change to the agent lint, its configuration, or its README.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Neither may report an error or a new warning.
2. Follow both links in the merged bullet. The README link must land on the `missing-task-reference` heading. A link that opens the top of the file means the anchor is wrong.
3. Compare the file with its earlier version. It must be shorter and must still hold the advice in requirement 4.
