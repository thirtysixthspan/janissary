<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Qualify the description's claim that Next moves focus to the next step's first control.

Existing Issue: The description says Next moves focus to the next step's first control, but the focus rule moves it to Next when the next choose or pick step already has an answer selected. Severity: 2/10

Existing Risk: 3/10 - A reviewer checking the typed example expects focus on the first option of the next step and finds it on Next, so the example looks unverified.

Proposal Risk: 1/10 - A sentence naming both cases matches the focus rule the tests pin.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "qualify the description's focus claim after Next by step kind and answer state". In the description's paragraph on the custom-answer example, rewrite the focus sentence so it says Next moves focus to the next step's first control, or to Next when that step already has an answer, and name the batch form's focus rule and the test module that pins it by path. Make no code change.
