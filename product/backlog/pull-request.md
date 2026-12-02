<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Align the agent-facing memory primer and line matcher with the spec and help, which say `memory list` is for people, not agents.

Existing Issue: `MEMORY_PRIMER` tells agents to use the forms record, search, get, update, remove, and list and ends with a `memory list` example, and `isMemoryCommandLine` accepts `list`, while `product/specs/agent-memory.md` and `help/memory.md` (which says "Like `memory list`, this form is for you and is not offered to agents") now say `memory list` is for people only. Severity: 4/10

Existing Risk: 4/10 - Agents are instructed to run a form that the spec says they do not get, and whichever side is later brought in line, the other keeps misleading the next reader or the next agent, and the test that pins six `janissary` blocks in the primer keeps the contradiction in place.

Proposal Risk: 2/10 - Removing the form from agent-facing text could drop a use an agent had, such as finding its own store, but the primer already hands agents their store id through `JANISSARY_MEMORY`, so little is lost; the remaining risk is a wording slip in the primer that the colocated primer test would not catch.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "remove memory list from the agent-facing primer and line matcher". In `src/memory/command.ts`, drop `list` from the sentence naming the forms in `MEMORY_PRIMER`, remove its `  memory list` syntax line and its `commandExample('memory list')` example, and say in the primer, beside the existing `memory open` sentence, that `memory list` is for the human too; remove `list` from the alternation in `isMemoryCommandLine`. Update `src/memory/command.test.ts`, whose `MEMORY_PRIMER` block asserts six `janissary` blocks and the `isMemoryCommandLine` cases, to expect five blocks and to treat `memory list` as not an agent line, and leave the `memory open` assertion in place. Leave `MEMORY_USAGE` and the command's `list` and `open` parsing untouched, because people still use them. If the previous entry's refusal of agent-sent `list` is also being worked, do the two in one pass so the primer, the matcher, the command guard, `product/specs/agent-memory.md`, and `help/memory.md` all say the same thing.
