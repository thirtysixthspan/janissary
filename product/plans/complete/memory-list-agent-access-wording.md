# Correct the spec and help wording on who may run `memory list`
**Complexity: 1/10** — no production code, 4 requirements, wording changes in one spec and one help page (p=2.71)

## Goal

The pull request records one finding: the agent-facing memory primer and line matcher offer `memory list` to agents, while `product/specs/agent-memory.md` and `help/memory.md` say `memory list` is for people only. The entry proposes removing `memory list` from the primer and matcher. That proposal contradicts the approved feature requirements, so the repair goes the other way: the spec and help text are the wrong side, and they are corrected to match the primer and the requirements. Only `memory open` is human-only. `memory list` is a command that agents may run where a role grants it.

## Requirements

1. The spec says `memory open` is for people only and is not offered to agents (source requirement 50, "`memory open` stays human-only").
2. The spec says `memory list` is a command and not a tool action, and that over MCP `list` is refused as an unknown action (existing behavior, kept).
3. The spec says an agent may run `memory list` only where a role grants it (source requirements 51 and 52: the default `ask` role grants `memory search`, `memory get` and `memory list`; `tell` grants all six).
4. The help page says `memory open` is not offered to agents and says an agent may run `memory list` only where a role grants it, so it no longer claims `memory list` is not offered to agents.

## Design decisions

- The written proposal is not followed. The approved requirements in `product/plans/complete/shared-orchestration-scoped-agent-memory.md` (50 to 52) are authoritative, and they put `memory list` in the native ACP vocabulary and in the default `ask` and `tell` grants. Removing it from the primer and matcher would contradict them, so the wrong text is corrected instead (Assumption 1).
- `src/memory/command.ts` stays untouched: `MEMORY_PRIMER` already names `memory list` and says only `memory open` is for the human (Assumption 2).
- No agent-gating code is added. Subplan 20 delivers the vocabulary and grants, and subplan 21 finishes the spec's Command section. This repair states only what is already settled and does not implement or pre-empt either subplan.

## Preserved behavior

1. The primer continues to teach `memory list` and to call `memory open` human-only; it must not drop `memory list` or offer `memory open`. Pinned by the `MEMORY_PRIMER` block in `src/memory/command.test.ts`.
2. `isMemoryCommandLine` continues to accept `memory list` and to reject `memory open`; it must not change in either direction. Pinned by the `rejects %s` case at `src/memory/command.test.ts:220`.

## Assumptions

1. The approved requirements say `memory list` joins the native ACP vocabulary and is granted to `ask` and `tell`: `product/plans/ready/shared-orchestration-scoped-agent-memory-20-acp-memory-vocabulary-and-grants.md:11`, "`memory list`, in that order", and `:15`, "`ask` role grants `memory search`, `memory get`, and `memory list`".
2. The primer names the six forms and exempts only `memory open`: `src/memory/command.ts:48`, "the forms record, search, get, update, remove, and list", and `:50`, "`memory open` is for the human and is not offered to agents".

## Existing functionality

1. The spec's Command section carries the sentence to correct: `product/specs/agent-memory.md:86`, "`memory list` and `memory open` are for people and are not tool actions".
2. The help page's Use cases carry the sentence to correct: `help/memory.md:27`, "Like `memory list`, this form is for you and is not offered to agents".

## Implementation steps

Edit `product/specs/agent-memory.md` so the sentence at the head of the Command section's access paragraph reads that `memory open` is for people only and is not offered to agents, and that `memory list` is a command and not a tool action, refused over MCP as an unknown action, which an agent may run only where a role grants it. Edit `help/memory.md` so the `memory open` use case says it is not offered to agents, and the `memory list` use case says agents may run it only where a role grants it. Make no other change. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. The change is to wording in a spec and a help page.

## Tests

The plan changes no application behavior and introduces no code, so no tests are added. The existing primer and matcher tests in `src/memory/command.test.ts` keep passing (Preserved behavior 1 and 2). The help test suite runs because a help page changes.

## Out of scope

Removing `memory list` from the primer or matcher, refusing agent-sent `list` in the command, the vocabulary and grants (subplan 20), and the rest of the spec's Command section (subplan 21). User and developer documentation is untouched.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Reading check: open `product/specs/agent-memory.md` and `help/memory.md` and confirm neither says `memory list` is for people only or not offered to agents, both say `memory open` is for people only, and both say an agent may run `memory list` only where a role grants it. Open `src/memory/command.ts` and confirm the primer still lists `memory list` and `memory open` is the only form it calls human-only. A failure looks like a leftover "`memory list` ... for people" claim in either file.
