<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Reword the agent-guidance spec's justification for placing the memory rule only in the guide so it describes the shipped behavior rather than the change that introduced it.

Existing Issue: The Shared agent memory subsection of the agent-guidance spec says only the guide carries the rule because the served instructions and the tool description are fixed wording "that this change leaves as written", which is change-relative narration in a spec that must describe standing behavior, gives no durable reason, and becomes meaningless once the change has merged. Severity: 2/10

Existing Risk: 2/10 - A reader of the spec after merge cannot tell why the rule is absent from the served text or whether that is intended, so a later contributor may either treat the gap as a bug or assume it is protected elsewhere.

Proposal Risk: 1/10 - Only spec prose changes, so the only way it goes wrong is a rewrite that again states a reason the code does not bear out, which a reader would see by comparing it with the served strings.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "reword the agent-guidance spec's reason the memory data rule lives only in the guide". In product/specs/agent-guidance.md, replace the sentence beginning "Only the guide carries this rule" in the Shared agent memory subsection with a present-tense statement of where the rule is and is not stated, for example that the served MCP instructions and the `memory` tool description do not repeat it and that agents who do not read the guide are therefore not told it, along with the real reason if one exists. If the first entry in this file is implemented, this sentence is instead rewritten to say all three places carry the rule, so do that entry first and skip this one when it has made the sentence obsolete. The existing scripts/agent-guidance.test.mjs case pins the guide text and must keep passing untouched.
