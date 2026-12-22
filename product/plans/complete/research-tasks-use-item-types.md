# Convert the remaining backlog tasks to item types

**Complexity: 5/10** — ~130 added lines across 12 playbook and guideline files, 8 requirements, no new units (p=5.29)

## Goal

Seven tasks still cite the "Queue entries", "Single-bullet entries", and "Prose entries" sections that `ai/guidelines/backlog.md` no longer has, and six of them write entries in a layout of their own. Convert them to the guideline's item types with nothing added, so every backlog entry an agent writes has one of four shapes.

## Requirements

Each requirement comes from the user's request to convert the seven remaining tasks the same way as the first five, which "should be updated to use the backlog types closest to their custom types and remove any customization".

1. `find-feature-ideas.md` and `find-feature-gaps.md` write Change Items.
2. `find-packages-to-update.md`, `find-namespaces.md`, and `find-complex-code.md` write Change Items.
3. `find-user-documentation-gaps.md` writes Work Items and can still recognize its own entries on a later run.
4. `research-a-product-question.md` reads Question Items, and uses and removes the context paragraph together with its question.
5. No task cites a section the guideline lacks, and none defines its own template or extra scores.
6. Tasks that remove or move an entry handle all of its paragraphs: `resolve-technical-debt.md` and `update-documentation.md`.
7. The refiling step in `work-pull-request-issue.md` writes a Work Item to the documentation backlog.
8. The guideline and specs describe the result.

## Design decisions

- **The backlog headers decide the type.** `features.md` and `technical-debt.md` accept Change Items, `documentation.md` Work Items, and `research.md` Question Items.
- **The area ID moves into the description.** `find-user-documentation-gaps.md` needs a stable ID to recognize its entries. A description that opens "Document `<area-id>`:" carries one without adding a field. The 1–10 gap score still decides what qualifies, and it stays in the run's ledger and report.
- **The severity ceiling for sensitive targets becomes a `Risk` floor.** The package and complexity tasks capped sensitive entries at medium severity so that nobody took one as a quick win. A `Risk` of 4 or more says the same thing with the type's own score.
- **The playbook sentence stays.** `resolve-technical-debt.md` routes on it, and it fits at the end of a change plan.
- **No script change.** `scripts/pr-commit-research.mjs` verifies the approved file contents by hash and does not count removed lines, so removing a whole research entry already passes.

## Preserved behavior

1. The guarded research commit still publishes the exact report and backlog contents it was given. It must never accept other changes. Pinned by "commits and publishes the exact report and backlog together" in `scripts/pr-commit-research.test.mjs`.

## Assumptions

1. The accepted types are set by each backlog's header, for example `product/backlog/features.md:3`, "Accepts Change Items."
2. A feature's description already includes the lines beneath its bullet: `ai/tasks/feature/plan-a-new-feature.md:41`, "The description body includes any following lines".
3. Existing entries are never migrated: `ai/guidelines/backlog.md:14`, "Never migrate an existing entry."

## Existing functionality

1. The scales to cite: `ai/shared/specs.md:5`, `## Risk scale`, and `ai/shared/specs.md:17`, `## Complexity scale`.
2. The wording to match: `ai/tasks/research/find-technical-debt.md:80`, "Write each finding as a Change Item, with exactly the fields that type names and nothing added."

## Implementation steps

1. Convert the entry-writing step of the six writing tasks, along with their dedupe, self-check, and report steps.
2. Define an entry as the question plus its context in `research-a-product-question.md`, and remove it whole.
3. Update `resolve-technical-debt.md`, `update-documentation.md`, and `work-pull-request-issue.md`.
4. In `ai/guidelines/backlog.md`, drop the short-form sentence and the statement that tasks own their templates. In `ai/shared/specs.md`, make the top complexity band fit features as well as debt.
5. Update `product/specs/agent-guidance.md` and `product/specs/task-picker.md`.
6. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so there are no new or changed tests. Verify the documents by reading them.

## Out of scope

- Rewriting entries already in a backlog.
- Changing `scripts/pr-commit-research.mjs`.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`, then `npm run lint:agents`, and confirm there is no error-severity finding.
2. For every "follow the “…” section" citation of `ai/guidelines/backlog.md` and `ai/shared/specs.md`, confirm the section exists. A missing section shows the edit is incomplete.
3. Read each worked example against its type's template in `ai/guidelines/backlog.md` and confirm that the fields and their order match.
