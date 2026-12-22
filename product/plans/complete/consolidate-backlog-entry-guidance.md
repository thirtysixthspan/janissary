# Consolidate backlog entry guidance into one guideline

**Complexity: 5/10** — ~150 added lines across 18 existing markdown files, 9 requirements, one new guideline (p=5.57)

## Goal

`ai/shared/specs.md` carries a "Backlog entry format" section that describes the shared shape of structured backlog entries, but each task that writes entries restates the same rules inline and the remaining layouts under `product/backlog/` (single-bullet findings, prose ideas, scored queues) have no shared owner at all. Move that guidance into a new binding guideline, `ai/guidelines/backlog.md`, broaden it to cover every entry flavor in use, and have every task that writes backlog items point at the guideline instead of restating the layout.

## Requirements

1. Create `ai/guidelines/backlog.md` as the single owner of the shared layout rules for entries under `product/backlog/`.
2. The guideline covers the flavors used across the AI tasks: structured scored entries (with `Existing Debt`, `Existing Bug`, or `Existing Issue` as the first label), single-bullet entries ending in a bold severity word, free-form prose idea bullets, scored and plain queue bullets, and older entries that predate these shapes.
3. Remove the "Backlog entry format" section from `ai/shared/specs.md`; the sections about `Proposal Risk` and the two risk scores stay there.
4. Move the "Separate backlog entries with two blank lines" section from `ai/shared/documentation.md` into the guideline's common layout rules, since it describes entry layout rather than documentation writing.
5. Update every task that writes backlog entries to read `ai/guidelines/backlog.md` and follow the matching flavor section: `find-bugs.md`, `find-technical-debt.md`, `find-react-organization-debt.md`, `review-pull-request.md`, `test-pull-request.md`, `find-complex-code.md`, `find-namespaces.md`, `find-packages-to-update.md`, `find-feature-ideas.md`, `find-feature-gaps.md`, `find-user-documentation-gaps.md`, and `research-a-product-question.md`.
6. Update the two tasks that describe the structured shape while reading it, `fix-a-bug.md` and `work-pull-request-issue.md`, to name the guideline rather than restating the five parts.
7. Rewrite the cross-task "this format is copied in ..." notes that become false once the shape lives in one guideline, keeping each task's deliberate differences (first label, severity scale, `Proposal` content) explained.
8. Add the guideline to the table in `AGENTS.md` and describe the consolidated backlog-entry guidance in `product/specs/agent-guidance.md`.
9. Tasks keep their own templates, severity and risk scales, worked examples, and per-part rules; only the shared layout moves.

## Design decisions

- **One guideline, several flavors.** The structured entry is only one shape in `product/backlog/`. A guideline that covered only it would leave the other writers unowned, so the file enumerates each flavor in its own section and each task points at the section it writes.
- **Section names are quotable.** The guideline uses the level-two headings `Common rules`, `Structured entries`, `Single-bullet entries`, `Prose entries`, `Queue entries`, and `Entries already in a file`, so tasks can say "follow the 'Structured entries' section" the way they already quote shared sections.
- **The guideline owns shape, not judgment.** Severity scales, risk scales, per-part content rules, trigger sentences, and worked examples stay in the tasks that use them. The guideline states the five parts, the label variants, the blank-line and boundary rules, and the append-only and no-migration rules.
- **Existing entries are never migrated.** Every flavor section says an older entry is read as written, matching the current tasks' repeated "the new format applies to what you add" rule.
- **`ai/shared/documentation.md` loses its backlog section.** Keeping the two-blank-lines rule in two places would recreate the duplication this change removes; the guideline's `Common rules` section carries it.

## Preserved behavior

1. **Every backlog file keeps its current content and section structure.** No entry in `product/backlog/*.md` is edited, reordered, or migrated. No test pins these files, so verification is reading `git status` and confirming no backlog file changed.
2. **Every task keeps its own template, scales, worked examples, and trigger sentences.** `find-technical-debt.md`'s debt severity scale, `review-pull-request.md`'s issue severity scale, and the exact `Resolve by running ...` sentences must survive the edits. No test pins them; verification is reading each edited step against the original.
3. **The `Proposal Risk` and two-risk-scores guidance stays in `ai/shared/specs.md`.** Tasks that cite those sections keep their citations unchanged.

## Assumptions

- `ai/shared/specs.md:13` is the only occurrence of the "Backlog entry format" heading, cited by `ai/tasks/research/find-technical-debt.md` and `ai/tasks/research/find-react-organization-debt.md`. `ai/tasks/feature/review-pull-request.md` cites only the file's risk sections, which stay.
- `ai/shared/documentation.md:9` is the only occurrence of the "Separate backlog entries with two blank lines" heading, cited by `find-bugs.md:127`, `find-technical-debt.md:96`, and `find-react-organization-debt.md:165`.
- The guideline directory ships with each task run, so a relative reference from `ai/tasks/...` to `ai/guidelines/backlog.md` is always resolvable.
- No automated test reads `ai/guidelines/` or `ai/shared/`, so this is a documentation-only change verified by reading.

## Existing functionality

1. `AGENTS.md` already has a guideline table with a "Read when" trigger per row; the new guideline is added there rather than in a separate index.
2. `ai/guidelines/product-management.md` already owns plan storage and names the backlog files under `product/backlog/`; the new guideline references it instead of repeating that list (the list is repeated once today in the new guideline's intro, which is acceptable as a pointer).
3. `product/specs/agent-guidance.md` already collects what the repository's agent guidance covers, so a new subsection there describes the backlog guideline.
4. The `ai/shared/*.md` files are extraction targets referenced by tasks; removing a section leaves the other sections and their citations working.

## Implementation steps

1. Write `ai/guidelines/backlog.md` with the common rules and one section per flavor, as described above.
2. Edit `ai/shared/specs.md` to remove the "Backlog entry format" section, and `ai/shared/documentation.md` to remove the "Separate backlog entries with two blank lines" section.
3. Edit the five structured-entry tasks (`find-bugs.md`, `find-technical-debt.md`, `find-react-organization-debt.md`, `review-pull-request.md`, `test-pull-request.md`): replace the shared format prose and the two-blank-lines citations with a reference to the guideline's "Structured entries" section, and rewrite the copy notes.
4. Edit the single-bullet writers (`find-complex-code.md`, `find-namespaces.md`, `find-packages-to-update.md`), the prose writers (`find-feature-ideas.md`, `find-feature-gaps.md`), and the queue writers (`find-user-documentation-gaps.md`, `research-a-product-question.md`) to reference their flavor section at the point where they write entries.
5. Edit `fix-a-bug.md` and `work-pull-request-issue.md` to name the guideline when they describe entry shapes.
6. Add the guideline row to `AGENTS.md`.
7. Add a "Backlog entries" subsection to `product/specs/agent-guidance.md`.
8. Re-read every edited file start to finish and confirm each guideline citation names an existing section and each task's own rules are intact.

## Tests

Documentation-only plan with no code changes: there are no new or changed tests. Verify the documents by reading them, as [Testing practices](../../ai/guidelines/testing-practices.md) asks for a documentation-only plan.

## Out of scope

- Changing any backlog entry, backlog file, or the formats themselves.
- Consolidating the severity or risk scales into the guideline.
- Editing user or developer documentation, since no user-visible behavior changes.

## Verification

No repository build, lint, or test tooling runs in this session, so `$janissary/scripts/run.mjs check-diff` is not used. Manual verification:

1. Read `ai/guidelines/backlog.md` and confirm every heading cited by a task exists.
2. Read each edited task around its write step and confirm its template, scale, trigger sentence, and worked example are unchanged.
3. Confirm no task still cites the removed `ai/shared/specs.md` backlog section or the removed `ai/shared/documentation.md` section.
4. Run `git status` and confirm no `product/backlog/*.md` file changed.
