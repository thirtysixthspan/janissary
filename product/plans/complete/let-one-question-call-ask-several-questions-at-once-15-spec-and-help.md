# Describe the batch in the spec and help pages

**Complexity: 2/10** — ~45 documentation lines, 3 existing files, 2 requirements (p=4.03)

## Goal

The behavior spec and in-app help must describe what the command and tool now do, or contributors and users will be misled by stale text. This documentation-only subplan updates the functional spec, the `question` help page, and the command table. Source plan: `./product/plans/complete/let-one-question-call-ask-several-questions-at-once.md`. It depends on every earlier subplan because it describes the finished behavior, and it lands last.

## Requirements

40. `product/specs/agent-questions.md` and `help/question.md` describe the batch command, the MCP `questions` array, the step panel, and the answer format (feature text: "spec").
41. `help/commands.md` lists a `question batch` row after `question pick` reading `` `question batch --id <id> --header <text> <kind> "<question>" ... [--id <id> ...]` opens a step-by-step panel for several questions and returns one JSON object keyed by id `` (user answer: "Usage + effect").

## Design decisions

- Update the spec as a behavior spec, not a design essay: state the exact command grammar, the shared usage line, the MCP item fields and `Invalid question batch.` refusal, the one-step-at-a-time panel with its focus and draft lifetime, the compact JSON object answer keyed by caller ids, and the one-notification-per-batch rule. Use the spec's existing `[[name]]` cross-references where they already appear.
- Update `help/question.md` with the batch usage line, a short use case, an example, the MCP field list, and the new refusal text, keeping the page's existing task-first structure and verbatim error strings.
- The command table in `help/commands.md` is alphabetized by command name, with `src/commands.test.ts` checking the order. The source plan words Requirement 41 as "after `question pick`", but the alphabetical rule places `question batch` after `question approve` and before `question choose`. Follow the alphabetized rule so the check stays green; the wording conflict is carried into the report as an item only the human can settle.
- No new user-documentation page is created. Any gap in `documentation/user-documentation/` is a follow-up candidate, not a requirement of this plan, per `ai/guidelines/improve-plan.md`.

## Preserved behavior

None found. Every existing single-question statement in the spec and help pages stays accurate; this subplan adds batch statements beside them.

## Assumptions

1. The behavior spec is authoritative for contributor-facing detail: `ai/guidelines/architecture-principles.md` §10 "A behavior change updates its `product/specs/` file in the same change".
2. The spec describes exact messages rather than paraphrasing them: `ai/guidelines/developer-documentation.md` "State the exact error and usage messages, verbatim".
3. The in-app command table is alphabetized and checked by a test: `ai/guidelines/documentation.md` "The **Commands** table in `help/commands.md` is kept in alphabetical order by command name" and `src/commands.test.ts` reads it from `help commands`.
4. The help page currently documents four forms and the MCP refusal texts: `help/question.md` lists `kind must be "ask", "approve", "choose", or "pick".` among its exact refusals.
5. Help pages are the source for generated command reference pages; generated copies are never edited: `ai/guidelines/documentation.md` "edit that source page, never a generated copy under `documentation/`".

## Existing functionality

1. The functional spec for agent questions: `product/specs/agent-questions.md` with its command grammar and exact usage block near line 18.
2. The in-app `question` help page: `help/question.md` with its Usage, Use cases, Examples, and MCP tool sections.
3. The in-app command table: `help/commands.md:105` `| `question pick` |` and the surrounding question rows.
4. The test that checks table order: `src/commands.test.ts`.

## Implementation steps

1. In `product/specs/agent-questions.md`, add the batch grammar, the appended usage line, the MCP `questions` item fields and refusal, the step panel's one-at-a-time flow with Back/Next/Submit, focus and draft lifetime, the compact JSON object answer keyed by ids, and the one-notification-per-batch rule. Keep the exact strings verbatim and leave the single-question sections accurate. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `help/question.md`, add the batch usage line, a use case, an example, the MCP field list, and the `Invalid question batch.` refusal. In `help/commands.md`, insert the `question batch` row in alphabetical position per the decision above. Build command: `$janissary/scripts/run.mjs check-diff`; the command-table order test must pass.
3. In `product/specs/mcp-server.md`, revise the paragraph describing what the MCP layer validates so it says `kind` and `question` are optional when `questions` is supplied and that `questions` is a list of flat items. Added by orchestrator override: a declined review finding assigned this stale-contract correction to this subplan, and the file is not otherwise named in the plan. No other schema-shape sentence or refusal text changes. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. None found. This subplan changes documentation text only; the panel it describes is built in earlier subplans.

## Tests

- No new tests are introduced for documentation. `src/commands.test.ts` keeps passing and proves the command table remains alphabetized with the new row.
- The spec and help page text is pinned by reading, not by a test; do not add documentation tests.

## Out of scope

1. User documentation pages under `documentation/user-documentation/`; a gap there is a follow-up candidate reported to the human, not a requirement of this subplan.
2. Any production code, RPC, command, panel, or MCP change.
3. Generated command reference copies under `documentation/`.

## Verification

1. `$janissary/scripts/run.mjs check-diff`.
2. Reading-based check: read `product/specs/agent-questions.md`, `help/question.md`, and the question rows of `help/commands.md`. Confirm each states the exact batch usage line, the flat MCP item fields, `Invalid question batch.`, one step at a time, the `Question <n> of <total>` hint, the JSON object keyed by ids, and one notification per batch. A reader should find the command table still alphabetized and no single-question statement contradicted.
