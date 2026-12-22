# Add backlog item types and per-file type headers

**Complexity: 4/10** — ~100 added lines across 14 existing markdown files, 7 requirements, no new units (p=5.21)

## Goal

`ai/guidelines/backlog.md` describes layout flavors but never names what kind of item each backlog holds, so a reader has to infer from the writing task whether a file takes a question, a problem, a change, or a unit of work. Add the four item types (Question, Problem, Change, Work) with their minimum templates and the backlog each belongs to, state the human/agent field rule, and give every backlog file a header that names its accepted types and points at the guideline.

## Requirements

1. `ai/guidelines/backlog.md` describes four item types: Question Item (`research.md`), Problem Item (`bugs.md`, `issues.md`, `pull-request.md`), Change Item (`features.md`, `issues.md`, `technical-debt.md`, `pull-request.md`), and Work Item (`chores.md`, `pull-request.md`, `documentation.md`).
2. Each type carries the exact minimum template from the work item: one summary bullet, then its scores and paragraphs.
3. The guideline states that a human-written item may be only the summary bullet, while an agent-written item must carry every field its type names.
4. The existing layout sections stay valid: they become the detailed forms of the types (the five-part structured entry is a Problem or Change Item, the scored queue bullet is a Work or Question Item), and every task reference to them still resolves.
5. Each file under `product/backlog/` leads with a comment naming the types it accepts and referring to `ai/guidelines/backlog.md` for the format.
6. `product/backlog/pull-request.md` keeps exactly one leading comment and the heading, with the accepted types folded into that comment; every task that reproduces the skeleton byte for byte carries the same comment.
7. `product/specs/agent-guidance.md` describes the item-type taxonomy in its existing backlog subsection.

## Design decisions

- **Types classify, layouts carry.** The item types say what an entry is about and the minimum fields it owes; the existing layout sections say how a task writes it. This avoids rewriting the five structured-entry tasks, whose templates, scales, and worked examples are task-owned.
- **The header is an HTML comment.** It stays invisible to readers and cannot be mistaken for an entry, and it survives the append-only tasks unchanged. `pull-request.md` already leads with a comment, so its types join that comment rather than adding a second.
- **The header sits after the `# name` heading in ordinary files.** Only `pull-request.md` puts its comment above the heading, because its whole master state is that comment plus the heading.
- **The scaffold in `src/project/init.ts` is not changed.** A freshly scaffolded project has an empty `ai/guidelines/`, so a seeded header pointing at `ai/guidelines/backlog.md` would be a dangling reference. The header belongs to this repository's backlogs, where the guideline exists.

## Preserved behavior

1. **No backlog entry changes.** Only the leading header comment is added; every bullet, heading, and section stays byte for byte as it was. No test pins the files; verify with `git diff` that each file's only added lines are the header.
2. **The pull-request skeleton invariant stays.** `work-pull-request-issue.md`, `update-pull-request.md`, `review-pull-request.md`, and `test-pull-request.md` must all reproduce the same leading comment, and the file on master still holds only that comment and the heading.
3. **Every task's guideline citation resolves.** The section names `Structured entries`, `Single-bullet entries`, `Prose entries`, and `Queue entries` stay as they are.

## Assumptions

- `product/backlog/pull-request.md` is the only backlog file whose leading content is rewritten by tasks, so it is the only one whose header must be mirrored elsewhere.
- Existing entries in `product/backlog/technical-debt.md` already follow the five-part layout, and `product/backlog/issues.md` holds a single human-written one-line item, so both illustrate the human/agent field rule as written.
- Markdown comments are ignored by every reader of the backlog files, including `research-a-product-question.md`'s bullet selection.

## Existing functionality

1. `ai/guidelines/backlog.md` already has `Common rules` and one section per layout; the item types extend it rather than replacing it.
2. `product/specs/agent-guidance.md` already has a `Backlog entries` subsection from the previous consolidation, which now gains the type names.
3. `product/backlog/pull-request.md` already leads with a comment that the skeleton-restoring tasks quote; the type sentence is appended inside it.

## Implementation steps

1. Edit `ai/guidelines/backlog.md`: update the intro, add `## Item types` with the four subsections and the human/agent rule, and reword the layout sections from "flavor" to "layout" while mapping them to the types.
2. Add the leading type comment to `product/backlog/bugs.md`, `chores.md`, `documentation.md`, `features.md`, `issues.md`, `research.md`, and `technical-debt.md`.
3. Append the accepted types to the leading comment in `product/backlog/pull-request.md`, then carry the identical comment into `ai/tasks/feature/review-pull-request.md`, `test-pull-request.md`, `work-pull-request-issue.md`, and `update-pull-request.md`.
4. Update the `Backlog entries` subsection in `product/specs/agent-guidance.md`.
5. Re-read every edited file and confirm each header names only types the guideline defines and each task reference still resolves.

## Tests

Documentation-only plan with no code changes: there are no new or changed tests. Verify the documents by reading them, per [Testing practices](../../ai/guidelines/testing-practices.md).

## Out of scope

- Changing any existing backlog entry or migrating it to a type template.
- Changing the scaffolds in `src/project/init.ts` and their spec, because a user project has no `ai/guidelines/backlog.md` of its own.
- Rewriting the writing tasks' templates to the type templates; the layout sections remain their documented forms.

## Verification

No repository build, lint, or test tooling runs in this session, so `$janissary/scripts/run.mjs check-diff` is not used. Manual verification:

1. Read `ai/guidelines/backlog.md` and confirm all four types, their backlogs, their templates, and the human/agent rule are present.
2. Run `grep -n "Accepts" product/backlog/*.md` and confirm each file names only types the guideline defines and lists the file's own types.
3. Diff the leading comment in `product/backlog/pull-request.md` against each of the four tasks that reproduce it and confirm they are identical.
4. Run `git diff -- product/backlog` and confirm only header lines were added.
