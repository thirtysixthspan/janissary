# research-a-product-question

**Complexity: 2/10** — 22 workflow requirements and zero production-code changes or automated test scenarios (p=3.79).

## Goal

Add `research-a-product-question` so a user can turn a direct or queued product question into a Markdown report grounded in online and repository research. Keep the supporting evidence and implementation alternatives together for later product decisions (`product/backlog/features.md:7`, “research document”).

## Requirements

1. When the invocation includes a product question, research that question (selected “Support direct and queued runs”).
2. When the invocation supplies no question, research the first top-level question under `## ready` in `product/backlog/research.md` (selected “Support direct and queued runs” and “Report an empty queue”).
3. Save successful research as one Markdown report per question under `product/research/` (selected “One Markdown report per question”).
4. Use the research backlog for ready, development, deferred, and declined questions. Completed research lives in its report (user answer “there should be no complete backlog”).
5. After the report is saved for a queued question, remove its entry from the backlog so it is no longer pending (user answer “there should be no complete backlog”).
6. After a successful direct run, remove at most one exact match. Take the first match in `ready`, or the first match in `development` when `ready` has none (selected “Remove the first exact match”).
7. A direct run leaves entries under `deferred` and `declined` intact (selected “Consume an exact ready or development match”).
8. Ground the report in both online research and relevant research in the current repository (selected “Use the five-section report” for the development proposal).
9. Restate the question in `Question` (selected “Use the five-section report”).
10. Summarize the answer in one to three paragraphs in `High-level answer` (user selection “one-to-three-paragraph summary”).
11. In `Research`, give each major aspect its own subsection. Describe the aspect, explain its relevance, present differing viewpoints where found, and conclude what the evidence supports (user selection “Each research aspect covers relevance, viewpoints, and a conclusion”).
12. In `Proposals`, compare multiple implementation alternatives. Give the value, implementation complexity, pros, cons, and risks of each (user selection “Each proposal lists value, complexity, pros, cons, and risks”).
13. Put references at the end under `References`, with a one-sentence description and a web or repository code link for each source (user selection “Put described web and code links in References”).
14. If the task cannot gather enough reliable evidence to answer the question, explain the evidence gap in the conversation, save no report, and leave the backlog entry available for retry (selected “Stop and report what is missing”).
15. With a blank invocation and an empty or missing ready queue, stop and show `No ready research questions in product/backlog/research.md. Pass a question or add one under ready.` (selected “Report an empty queue”).
16. Rerunning exactly the same question refreshes its existing report after successful research (selected “Refresh the existing report”).
17. If a refresh fails, keep the existing report and any associated backlog entry (selected “Refresh the existing report”).
18. Run the workflow with `execute ./ai/tasks/research-a-product-question.md [question]` (selected `ai/tasks/research-a-product-question.md`).
19. Use a readable title-based report filename. When a different question already owns that filename, use the first free numbered suffix starting with `-2` (selected “Use a title with a numeric suffix on collision”).
20. Run the research task on `master` without executing the workspace-preparation playbook (user answer “task should run on master, no workspace prep steps required”).
21. After a successful research run with changes, quick-commit the report and any backlog edit together and push the commit to `master` (selected “Quick-commit every successful research run”).
22. Check the working tree before quick-commit. If staging everything would include unrelated edits, leave the research output and unrelated work in place and report why publication stopped (user selection “after checking that no unrelated edits would be staged”).

## Design decisions

- Group transient research notes by aspect of the question. Record what each source contributes and where evidence agrees, conflicts, or leaves a gap before drafting conclusions. [Monash University](https://www.monash.edu/student-academic-success/excel-at-writing/how-to-write/literature-review/the-process-of-writing-a-literature-review), [University of Sheffield](https://sheffield.ac.uk/study-skills/writing/critical/literature-review), [Texas A&M University–San Antonio](https://libguides.tamusa.edu/lit_review_support/organization), [James Madison University](https://guides.lib.jmu.edu/reu/organize), [Tulane University](https://libguides.tulane.edu/c.php?g=1514806&p=11372655), [Scribbr](https://www.scribbr.com/working-with-sources/synthesizing-sources/).
- Use Markdown links relative to the report for repository evidence. Display the project-relative path and relevant line or symbol in each reference (selected “Use project-relative code links throughout”).
- Resolve the backlog and report directory in the current project whether the playbook is a Project task or supplied by Janissary. See [Assumption 3](#assumptions).
- Use the report's `Question` section to identify a previous report before allocating a filename. Compare question text after trimming surrounding whitespace, with case and punctuation significant. Treat an empty top-level bullet as no question.
- Read external pages beyond snippets and treat them as evidence. Follow the read-only research precedent in Existing functionality for gathering evidence before making any report or backlog edits.

## Preserved behavior

The user selected zero explicit preservation safeguards for the existing task picker.

## Assumptions

1. The picker discovers Markdown playbooks under `ai/tasks/` (`src/tasks.ts:36`, `listOne`, and `src/tasks.ts:13`, `dirent.name.endsWith('.md')`).
2. The chores backlog supplies the four-heading format (`product/backlog/chores.md:3`, `## ready`, `product/backlog/chores.md:5`, `## development`, `product/backlog/chores.md:7`, `## deferred`, and `product/backlog/chores.md:9`, `## declined`).
3. Product artifacts resolve in the current project (`ai/shared/agents.md:17`, “Project `./product/` directory”).

## Existing functionality

1. `ai/tasks/feature/research-a-feature.md:39` (`Review the project before any web research`) establishes how a task can ground external searches in related specs and code.
2. `ai/tasks/feature/research-a-feature.md:33` (`No workspace preparation`) shows how a research playbook can run in the current checkout independently of app setup.
3. `src/mcp/web-tool.ts:48` (`action`) exposes `search` and `fetch` through the available Janissary MCP tool. Use the harness's available web tools without adding a provider or tool registration.
4. `ai/tasks/feature/plan-a-new-feature.md:39` (`Pick a feature from the ready backlog`) and `ai/tasks/feature/plan-a-new-feature.md:224` (`remove the selected bullet`) provide a precedent for first-entry selection and targeted removal.
5. `ai/tasks/workspace/quick-commit.md:26` (`Stage everything and commit`) owns the commit and push flow. Follow the review pattern used in `ai/tasks/research/find-bugs.md:183` (`git status --short --untracked-files=all` and `git diff HEAD`) to establish that every change to be staged belongs to this research run.

## Implementation steps

1. Land the playbook, empty `product/backlog/research.md`, and a “Researching a product question” subsection next to “Researching a feature” in `product/specs/task-picker.md` together. Use `# research` and the four backlog headings from Requirement 4. In `ai/tasks/research-a-product-question.md`, check the current branch, select the question, review the repository, research on the web, synthesize, save the report, and then update the backlog. Stop before reading the backlog if the branch is outside `master` and report the current branch. Create `product/research/` at the first successful save. Before replacing a report or removing an entry, check that the target still matches what the task read. A failed report save leaves the entry intact. If the entry changes or its edit fails after the save, keep the report and identify the backlog issue in the conversation. Limit the removal to the selected entry. Compare the working tree and index before and after the run to ensure quick-commit would stage only this run's changes, including when another edit affects the same file. Then run quick-commit and report its actual outcome. When the run produces no file changes, report the existing report path and skip quick-commit. Run `$janissary/scripts/run.mjs check-diff` as the build and verification command.

## UI design

1. The root playbook appears as `research-a-product-question` in the existing picker. Use the established placement, focus, and input behavior (`product/specs/task-picker.md:158`, `Openers`, and `product/specs/task-picker.md:169`, `Picker behavior`).
2. Use the existing harness conversation for progress and results. On success show `Research report: <path>` with a project-relative path, followed by the backlog outcome when the task selected or matched an entry (selected “Report path and backlog outcome”). Follow the existing quick-commit report format for publication (`ai/tasks/workspace/quick-commit.md:68`, `Step 4 — Report`). The report uses the Markdown sections in Requirements 9–13.

## Tests

The implementation changes Markdown only. Review the playbook, backlog, and spec together and exercise the workflow manually. The automated suite does not assert playbook content.

## Out of scope

Follow-up entries in the features backlog, separate context notes on queued questions, and commit-pinned repository links are outside the selected scope (user selected no additional backlog options and “Use project-relative code links throughout”).

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. Read `ai/tasks/research-a-product-question.md`, `product/backlog/research.md`, and the new subsection in `product/specs/task-picker.md`. Verify that the invocation, four backlog headings, reference format, and report-before-removal order agree.
2. In a scratch project on `master` with relevant code and access to web research, run `execute ./ai/tasks/research-a-product-question.md How should this project show queued research?`. Expect five report sections, working code and web links in `References`, and `Research report: <path>` in the conversation.
3. Seed `ready` with questions A then B, `development` with a second B, and `deferred` and `declined` with sentinel entries. Run without a question and expect only A to be removed after its report is saved. Pass B directly and expect only the `ready` B to be removed. Run directly with B again and expect its report to refresh and the `development` B to be removed.
4. With a missing or empty ready queue, run with no argument and verify the exact empty-queue message. With an existing report and an evidence failure, verify that the old report and matching entry are intact. Run on a different branch and verify that it stops before writing. Try distinct questions with the same derived filename and verify separate files. Change a matching backlog entry before removal and verify that the task preserves the edited entry and reports the outcome.
5. In the scratch project with a disposable Git remote, verify that a successful run on `master` publishes one commit containing its report and any backlog removal. Repeat with an unrelated staged edit and verify that publication stops and the staged edit survives untouched. Confirm that a failed push is reported as such.
