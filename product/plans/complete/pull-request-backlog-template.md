# Create a shared pull request backlog template

**Complexity: 2/10** — ~25 added markdown lines across 5 instruction files, 3 requirements, no tests or production code (p=4.05)

## Goal

The empty `product/backlog/pull-request.md` skeleton is reproduced byte for byte in four task files, so changing its comment means editing five places and hoping they stay identical. Move the skeleton into one shared instruction file under `ai/shared/` and have every task that reproduces it reference that file, so the template has a single owner.

## Requirements

1. `ai/shared/pull-request-backlog-template.md` holds the exact empty-file skeleton: the leading comment, one blank line, and the `# pull-request` heading, matching `product/backlog/pull-request.md` byte for byte.
2. `ai/tasks/feature/work-pull-request-issue.md`, `ai/tasks/feature/update-pull-request.md`, `ai/tasks/feature/review-pull-request.md`, and `ai/tasks/feature/test-pull-request.md` no longer inline the skeleton; each points at the shared file's section instead.
3. Every reference resolves: the named path exists and the named section heading exists in it.

## Design decisions

- **One section per template.** The file follows the `ai/shared/` house style: a `#` title, the scope sentence the other shared modules carry, then `## The empty file skeleton` holding the block verbatim.
- **Every copy goes, not just one.** The four tasks reproduce the same bytes, so replacing a single copy would leave the duplication this work exists to remove. Each occurrence is replaced, and the plan records that wider reading of the named work item.
- **Repo-relative reference, not a markdown link.** Tasks use ``Read `ai/shared/pull-request-backlog-template.md` in full and follow the “The empty file skeleton” section at this point.``, matching how `ai/shared/agents.md`, `plans.md`, `documentation.md`, and `specs.md` are already cited. A relative link would shift base with the referencing file's depth.
- **`product/backlog/pull-request.md` stays the source of truth.** It is not edited; the shared template is checked against it.

## Preserved behavior

1. **The drained backlog state is unchanged.** When `product/backlog/pull-request.md` empties, the comment and heading left behind are the same bytes as before this change. No automated test pins this, and `ai/guidelines/testing-practices.md` forbids adding one for the `ai/` tree; verify by diffing the shared block against the backlog file.
2. **The typeless-section rule stays stated.** `review-pull-request.md`'s explanation of why the pull-request backlog has no `##` status sections remains in that task, including its reference to the master skeleton.
3. **Every other instruction in the four tasks is untouched.** Only the skeleton blocks and the sentences that point at them change.

## Assumptions

- `product/backlog/pull-request.md:1` is the canonical skeleton comment: `<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. ... -->`, followed by the heading on line 3.
- `ai/tasks/feature/work-pull-request-issue.md:132` introduces its copy with `The empty skeleton is:`, the one place the block is presented as a template rather than embedded in a step.
- The four inlined comments are byte-identical on master: `grep -n "This file is for maintaining work items" ai/` matches the same string in each task.

## Existing functionality

1. `ai/shared/agents.md:3` already establishes the shared-instruction pattern with `Guidance extracted from duplicated blocks. Read it in full at the point of reference and apply the section named there in the calling task’s context.` Reuse that sentence and the reference phrasing.
2. `ai/tasks/feature/work-pull-request-issue.md:129` already describes the drained state in prose (`rewrite the file to the exact master skeleton, retaining the leading comment and # pull-request heading`), so only the block below it moves.

## Implementation steps

1. Create `ai/shared/pull-request-backlog-template.md` with the title `# Pull request backlog template`, the shared-module scope sentence, and `## The empty file skeleton` holding the comment and heading from `product/backlog/pull-request.md` in a `markdown` fence.
2. In `ai/tasks/feature/work-pull-request-issue.md`, replace `The empty skeleton is:` and its block with the shared reference sentence.
3. In `ai/tasks/feature/update-pull-request.md`, keep the sentence that names the master skeleton and its byte-for-byte requirement, drop the block, and append the shared reference sentence.
4. In `ai/tasks/feature/review-pull-request.md`, replace the skeleton block with the shared reference sentence, and reword the later `the comment and heading above` to point at the shared template instead.
5. In `ai/tasks/feature/test-pull-request.md`, replace the skeleton block with the shared reference sentence.
6. Add a short `### Shared instruction templates` subsection to `product/specs/agent-guidance.md` stating that a template reproduced by several tasks lives once under `ai/shared/` and is cited by section.
7. Re-read each edited file and confirm every reference names an existing path and section.

## Tests

Documentation-only change with no code: there are no new or changed tests. Per [Testing practices](../../ai/guidelines/testing-practices.md), the `ai/` tree is verified by reading the affected files and following their references, not by automated assertions.

## Out of scope

- Extracting the pull-request entry format or the severity and risk scales that `review-pull-request.md` and `test-pull-request.md` also share.
- Editing `product/backlog/pull-request.md`, any backlog entry, or the user documentation that describes the drained state.
- Adding an agent-lint rule for the skeleton.

## Verification

No repository build, lint, or test tooling runs in this session, so `$janissary/scripts/run.mjs check-diff` is not used. Manual verification:

1. Run `grep -rn "This file is for maintaining work items" ai/` and confirm the only match is `ai/shared/pull-request-backlog-template.md`.
2. Diff the fenced block in the shared file against lines 1–3 of `product/backlog/pull-request.md` and confirm they are identical.
3. Read each of the four edited tasks and confirm its reference names `ai/shared/pull-request-backlog-template.md` and a heading that exists in it.
