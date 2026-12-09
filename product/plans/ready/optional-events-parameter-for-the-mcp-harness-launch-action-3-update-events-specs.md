# Describe the events launch field in the harness and MCP specs

**Complexity: 1/10** — docs-only, 3 requirements and no production files (p=2.81)

## Goal

Bring the functional specs in line with the delivered behavior: an optional boolean `events` on the `harness` tool's `launch` action, defaulting to `true`, with `false` silencing that run's lifecycle events while leaving caller-routed questions and every read action unchanged. This is a documentation-only work unit with no production code change. The source plan is `./product/plans/complete/optional-events-parameter-for-the-mcp-harness-launch-action.md`. This subplan depends on `optional-events-parameter-for-the-mcp-harness-launch-action-2-silence-opted-out-runs.md`, which delivers the behavior these sections describe.

## Requirements

1. `product/specs/harness.md` describes, under "Delegated run events", that a launch with `events: false` records and delivers none of the started, blocked, resumed, progress, or terminal events for that run, while caller-routed questions, `status`, `list`, `result`, and the run resource are unchanged, and a nested launch follows only its own field. Source: `ai/guidelines/architecture-principles.md` §10 and source plan requirement 17 and implementation step 3.
2. `product/specs/harness.md` describes, under "Delegated launch admission and retries", that a supplied `events` must be a boolean and that an explicit `true` matches an omitted one for a retry while `false` does not. Source: same sections of the source plan.
3. `product/specs/mcp-server.md` adds `events` to the list of fields `launch` reads and to the schema descriptions in "The `harness` tool" paragraph, including the exact field description and the default stated there. Source: same sections of the source plan.

## Design decisions

- Edit only existing spec sections and keep their prose style. Each behavior statement in the source plan already has an owner section, so no new spec file or section is introduced. See Assumptions 1, 2, and 3.
- Quote the tool description line and the field description verbatim in the spec, as the spec style requires, so a reader can predict the advertised text without opening the schema. See Assumption 4.
- Verify by reading the sections against requirements 1 to 16 of the source plan. This work unit adds no automated tests because it changes no application behavior. See Assumption 5.
- Do not create or edit a page under `documentation/user-documentation/` or `documentation/developer-documentation/`; those are owned by a separate documentation workflow. A user-facing gap is a report item, not a plan requirement here.

## Preserved behavior

None found.

## Assumptions

1. `product/specs/harness.md:549` `### Delegated run events` is the section that defines started, blocked, resumed, progress, and terminal prompts and their shared caller write queue.
2. `product/specs/harness.md:483` `### Delegated launch admission and retries` is the section that states invalid launches create no run and that a matching retry returns the original receipt while a changed one is `request_conflict`.
3. `product/specs/mcp-server.md:63` `### The \`harness\` tool` is the section whose prose at line 65 lists the fields `launch` reads and the schema descriptions.
4. `ai/guidelines/developer-documentation.md:7` "Write each `product/specs/` file so a contributor can predict exactly what the app does for an input, including errors and edge cases, without reading code" is the precision bar these edits must meet.
5. `ai/guidelines/architecture-principles.md:43` "## 10. Specs and docs are source of truth — and they evolve with the code" requires the spec change to land with the behavior; because this is the final work unit of the feature, it is the same pull request series, immediately after the behavior lands.
6. `ai/guidelines/testing-practices.md:31` names reading-based verification for a documentation-only change, so no new automated test belongs in this work unit.

## Existing functionality

None found.

## Implementation steps

1. In `product/specs/harness.md`, add a paragraph to "Delegated run events" immediately after the paragraph that defines the five event kinds, stating the per-run `events: false` opt-out and naming all five suppressed kinds. In that same paragraph state that caller-routed questions still write to the caller's terminal, that `status`, `list`, `result`, and the run resource keep their shapes, and that a nested launch reads only its own field. Keep the existing ordered-queue, progress-replacement, gone-terminal, and terminal-event paragraphs as they are. Build: `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/harness.md`, add to "Delegated launch admission and retries" immediately after the paragraph about invalid launches a statement that a supplied `events` must be a boolean and an invalid one is refused with `invalid_request` before a run exists. Add to the following retry paragraph that an explicit `true` matches an omitted field for a retry while `false` is a `request_conflict`. Keep the existing no-retry-entry rule for invalid launches. Build: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/mcp-server.md`, insert `events` into the field list in "The `harness` tool" immediately after `requestId`. Add a schema description with the exact text `For launch, whether the run writes started, blocked, resumed, progress, and terminal event prompts into your terminal. Defaults to true; pass false when you will read the outcome with result or status.` In the sentence about the tool description's launch line, quote `launch starts a child from harness, command, and optional context, model, effort, memoryId, timeoutMs, requestId, and events.` Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

This work unit changes no code, so it adds no automated tests. Verify it by reading `product/specs/harness.md` sections "Delegated run events" and "Delegated launch admission and retries" and `product/specs/mcp-server.md` section "The `harness` tool" against requirements 1 to 16 of `./product/plans/complete/optional-events-parameter-for-the-mcp-harness-launch-action.md`: the field's acceptance and default, the silenced event kinds, the unchanged read and question surfaces, the nested-launch rule, the non-boolean refusal, the retry equivalence rule, the exact field description, and the exact tool description launch line.

## Out of scope

- Any production code, test, configuration, or schema change.
- User and developer documentation pages under `documentation/`.
- New behavior, new scope, or a change to how the field works.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after each implementation step.

Reading-based check: read the three edited sections against the requirements named in Tests. Confirm no statement contradicts the delivered behavior, that the field description and tool description launch line match the pinned text character for character, and that the sections still describe the caller question queue and retry rules that were already there. An incomplete edit shows up as a missing `events` field in the field list, no default stated, no retry equivalence rule, or no statement that caller questions are unaffected.
