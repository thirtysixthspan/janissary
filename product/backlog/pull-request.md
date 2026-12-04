<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the checked-request validator's unknown-action refusal, which omits the still-supported remove action.

Existing Issue: The unknown-action refusal text now reads `action must be "record", "search", "get", "update", or "export".` while the validator's action list and the dispatcher still accept `remove`, so the message no longer names every valid action. Severity: 5/10

Existing Risk: 4/10 - An agent that hits the refusal and relies on it to discover the accepted actions will leave remove out of its calls, and the two tests asserting the wrong text pin the mistake in place.

Proposal Risk: 1/10 - The work touches one refusal string and its two test expectations, with no change to validation or dispatch behavior, so the accepted action set stays exactly as it is today.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2311 "correct the unknown-action refusal text to list all six accepted actions". In src/memory/validate.ts, change ACTION_ERROR so it names every entry in ACTIONS, including both remove and export, keeping the wording in the same style as the surrounding refusal constants. Update the ACTION_TEXT expectation in src/memory/validate.test.ts and the non-string-action case in src/mcp/handler-schema.test.ts to the corrected text, changing no assertion beyond that text. Do not change ACTIONS, buildRequest, runMemoryAction, or any MCP schema enum; the set of accepted actions must come out of this work unchanged. Check the two tests again after the edit and search the repository for the old refusal string so no other consumer quotes a stale copy; no existing test pins a different refusal path for an unknown action, so that search is the only guard against a leftover.
