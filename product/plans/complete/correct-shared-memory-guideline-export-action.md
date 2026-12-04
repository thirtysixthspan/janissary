# Correct the shared-memory guideline's action list to include export

**Complexity: 1/10** — documentation-only guideline edit, no production files, behavioral requirements, test scenarios, or new units (p=1.578)

## Goal

`ai/guidelines/shared-memory.md` is the canonical guidance an agent reads before using shared memory. It still claims the `memory` tool has five actions and omits `export`, while the tool schema, command forms, and functional spec all advertise six. An agent following it has no cue that whole-record export exists and keeps reading memory through partial search hits or one-id-at-a-time gets. The goal is to make the guideline match the shipped contract without touching the tool, the command, or any test.

## Requirements

1. The action-list sentence "names all six actions, search, get, record, update, remove, and export" and no longer says five, per the Proposal.
2. The sentence says "each has a `memory` command of the same name" for all six actions, per the Proposal.
3. A short line notes that "export returns complete records as compact JSON, optionally with the search query syntax", per the Proposal.
4. "Do not change the tool, command, or any test", per the Proposal.

## Design decisions

- Edit only the action-list paragraph in `ai/guidelines/shared-memory.md`; it is the single sentence that carries the stale five-action claim.
- Keep the existing three bullets and the link to `product/specs/agent-memory.md`, which already describes all six actions, so the guideline continues to point readers at the full contract.
- Phrase the export note from the tool contract: whole records as compact JSON, with the shared query field using the search syntax when a filter is given.
- Add no automated test: testing practices forbid automated coverage of files under `ai/`, and no behavior changes.

## Preserved behavior

1. The `memory` tool keeps advertising six actions with the shared `query` field; the `advertises the six actions first in the action anyOf` case in `src/mcp/tools.test.ts` pins this and must keep passing untouched. The regression to avoid is a guideline that still implies a five-action tool.
2. `validateMemoryArgs` keeps accepting an optional export query and no id; the `carries an optional export query and no id` case in `src/memory/validate.test.ts` pins this and must keep passing untouched. The regression to avoid is any change to validation while "fixing" documentation.

## Assumptions

1. `src/memory/tool.ts:8` — `z.enum(['record', 'search', 'get', 'update', 'remove', 'export'])` is the settled six-action set.
2. `src/memory/tool.ts:45` — `export answers a compact JSON array of whole records; omit query to export the whole store, or use the search query syntax to export only the matches` is the settled export wording.
3. `src/memory/forms.ts:24` — the `export` form in `AGENT_MEMORY_FORMS` carries the `memory export <memory-id> [[--] "<query>"]` syntax.
4. `product/specs/agent-memory.md:33` — `export takes an optional query and answers a compact JSON array of whole records` already documents the behavior, so no spec edit is needed.

## Existing functionality

1. `ai/guidelines/shared-memory.md:9` — the action-list sentence and its link to the agent-memory spec are the text to extend; the paragraph is the only location of the stale claim.
2. `product/specs/agent-memory.md:66` — the `### Export action` section is the source for the note's wording and needs no change.

## Implementation steps

1. Replace the action-list sentence in `ai/guidelines/shared-memory.md` with one that says the six actions are `search`, `get`, `record`, `update`, `remove`, and `export`, and that each has a `memory` command of the same name. Add the short export note — complete records as compact JSON, optionally with the search query syntax — to the same paragraph before the existing spec link. Observable result: the guideline lists six actions and explains export while the three bullets and the link stay verbatim. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Read the edited file back to confirm the six names in order, the matching-command claim, the export note, and the unchanged bullets and link, then run the diff check. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only change: no behavior changes, and testing practices forbid automated coverage of files under `ai/`. No new tests are written. `src/mcp/tools.test.ts` and `src/memory/validate.test.ts` stay untouched and must keep passing.

## Out of scope

- No change to the tool schema, validator, command forms, or any test.
- No change to `product/specs/agent-memory.md` or any other spec, which already describes six actions and export.
- No help page, user documentation, or developer documentation edits.

## Verification

- Run `npm --silent run check:diff -- --quiet` and require it green before publication.
- Read `ai/guidelines/shared-memory.md` and confirm the sentence names six actions in the order `search`, `get`, `record`, `update`, `remove`, `export`, states each has a same-named `memory` command, and carries the compact-JSON/query-syntax export note; confirm the three bullets and the agent-memory link are unchanged.
- Confirm the source-controlled document diff touches only `ai/guidelines/shared-memory.md`, alongside the plan and backlog bookkeeping.
