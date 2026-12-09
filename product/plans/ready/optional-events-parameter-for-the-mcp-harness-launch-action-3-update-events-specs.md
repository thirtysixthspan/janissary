# Document the launch events opt-out in the harness and MCP specs

**Complexity: 1/10** — docs only, 1 requirement (p=2.07)

Source plan: `./product/plans/complete/optional-events-parameter-for-the-mcp-harness-launch-action.md`. Earlier subplans: `optional-events-parameter-for-the-mcp-harness-launch-action-1-accept-and-admit-events.md` and `optional-events-parameter-for-the-mcp-harness-launch-action-2-silence-opted-out-runs.md`.

## Goal

Bring `product/specs/harness.md` and `product/specs/mcp-server.md` into line with the `events` launch field delivered by the two earlier subplans. This subplan changes no application behavior and no code; it records the field, its default, its retry rule, and the fact that caller-routed questions and read actions are unaffected.

## Requirements

1. `product/specs/harness.md` and `product/specs/mcp-server.md` describe the `events` field, its default of `true`, the rule that an explicit `true` matches an omitted one for a retry while `false` does not, that a supplied value must be a boolean, and that caller-routed questions are unaffected (source requirement 17).

## Design decisions

- Update the two specs that already own the behavior: the "Delegated run events" and "Delegated launch admission and retries" sections in `product/specs/harness.md`, and "The `harness` tool" section in `product/specs/mcp-server.md`. A behavior change reaches its spec in the same change, per `ai/guidelines/architecture-principles.md` §10.
- Keep the settled strings verbatim where the source plan quotes them: the description text in requirement 15 of the source plan and the launch line in requirement 16 of the source plan. Quote them in the spec rather than paraphrasing.
- Describe observable behavior only. Name the implementation owner where it disambiguates behavior, as the other sections already do, but do not turn the spec into a code walkthrough.
- Cross-reference with `[[harness]]` and `[[mcp-server]]` where the same rule is already described, following `ai/guidelines/developer-documentation.md`. Do not duplicate the full event queue or retry explanations. List `events` only as a field `launch` reads; `list` and every run-addressed action keep reading no `events` field, and a wrong-type value stays a malformed `invalid_request` that creates no run and no retry entry, as `product/specs/harness.md:491` already explains for other fields.
- State the default as observable behavior, not as a JSON Schema `default` annotation, and keep the quoted tool line exactly as settled. The spec must not suggest that `list` or `status` receives an injected `events: true` value.
- Name no page under `documentation/user-documentation/` or `documentation/developer-documentation/` as a requirement. A user-facing documentation gap is a separate follow-up, not part of this plan.

## Preserved behavior

None found

## Assumptions

1. `product/specs/harness.md:549` is the "Delegated run events" section, whose first paragraph at `:551` enumerates started, blocked, resumed, progress, and terminal events and whose later paragraphs describe the shared write queue at `:557`.
2. `product/specs/harness.md:483` is "Delegated launch admission and retries"; `:485` states the invalid-launch refusal and no-retry-entry rule and `:487` states the request-key retry rule.
3. `product/specs/mcp-server.md:63` is "The `harness` tool"; the paragraph at `:65` lists the fields `launch` reads and the descriptions it advertises.
4. The source plan's requirement 17 at `./product/plans/complete/optional-events-parameter-for-the-mcp-harness-launch-action.md:27` and implementation step 3 at `:81` state exactly what each spec must gain.

## Existing functionality

1. `product/specs/harness.md:479` already describes caller-routed questions joining the caller's run-event write queue, which is the stream an opted-out run must leave intact.
2. `product/specs/harness.md:485`–`:487` already describes invalid-launch refusal and retry identity, so the `events` rules extend existing text rather than introducing a new section.
3. `product/specs/mcp-server.md:65` already enumerates the optional launch fields and their schema descriptions, so `events` belongs in that sentence and description list.

## Implementation steps

1. In `product/specs/harness.md`, extend "Delegated run events" to say that a launch with `events: false` records and delivers none of the listed events for that run, while caller-routed questions, `status`, `list`, `result`, and the run resource are unchanged and a nested launch follows only its own field. Extend "Delegated launch admission and retries" to say that a supplied `events` must be a boolean and that an explicit `true` matches an omitted one for a retry while `false` does not, with the invalid launch still creating no run and no retry entry. Build: `$janissary/scripts/run.mjs check-diff`. This step leaves the tree green on its own commit.
2. In `product/specs/mcp-server.md`, add `events` to the list of fields `launch` reads in "The `harness` tool" and to the schema descriptions there, stating the default and quoting the exact description text and launch line from the source plan. Cross-reference `[[harness]]` for the retry and caller-question rules instead of restating them. Build: `$janissary/scripts/run.mjs check-diff`. This step leaves the tree green on its own commit.

## Tests

This subplan changes no code and adds no automated test. Verify it by reading the two edited sections against requirements 1 to 16 of the source plan and confirming that each of field, default, boolean-only validation, retry equivalence, caller-question behavior, and unchanged read shapes is stated in the right spec. Run `$janissary/scripts/run.mjs check-diff` after each step; with documentation-only changes it must be green.

## Out of scope

- Any source, test, config, or other spec file.
- User and developer documentation pages under `documentation/`.
- Changing the behavior the specs describe, the tool schema, the admission rules, or the event pipeline, all owned by the two earlier subplans.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after each implementation step. Then read `product/specs/harness.md` sections "Delegated run events" and "Delegated launch admission and retries" and `product/specs/mcp-server.md` section "The `harness` tool": confirm each names `events`, states the `true` default, quotes the settled description and tool line exactly, states the boolean-only refusal and retry rule, and says caller-routed questions and the read actions are unchanged. An incomplete edit shows up as a spec that still lists only `context`, `model`, `effort`, `memoryId`, `timeoutMs`, and `requestId` as launch fields, or as a section that describes event silencing without the caller-question or nested-launch exceptions.
