# Tell coding agents how to use shared memory in AGENTS.md and finish the agent-memory spec

**Complexity: 2/10** — documentation only: 0 production lines, 0 production files, 18 requirements, 0 test scenarios (p=3.62)

## Goal

This is subplan 21 of 21 for the shared orchestration-scoped agent memory feature in `./product/plans/complete/shared-orchestration-scoped-agent-memory.md`. The tool and its instructions tell an agent what memory is, but coding agents read `AGENTS.md` before they start, and this repository's guidance for them has to say when to search memory, when to record, and when to check a memory before trusting it. This subplan adds that section to `AGENTS.md`, mirrors it in the agent-guidance spec, and completes `product/specs/agent-memory.md`. Subplans 2 to 7, 9, 15, 16, and 19 and later repairs wrote its earlier sections. This subplan restructures them into one document and adds the scope and boundary statements a reader who was not in the planning needs. It also aligns the agent-access wording of `help/memory.md` with that spec, because a review finding declined to this subplan asked for it.

This is a documentation-only subplan. It changes no code and adds no test.

## Requirements

1. `AGENTS.md` has a `## Shared agent memory` section placed directly after `## Asking the user questions` and before `## Running scripts` (`AGENTS.md:198` and `AGENTS.md:215` today). Source requirement 41 and its design decision "Tool description + a short AGENTS.md section".
2. The section tells an agent to pass the value of `JANISSARY_MEMORY` as the `memory` argument of the `memory` tool on every call.
3. The section tells an agent to search memory before exploring the repository.
4. The section tells an agent to record a reusable discovery as it learns it. Source requirement 41.
5. The section tells an agent to check a memory's references before relying on it. Source requirement 41.
6. The section names `update` as the action that corrects a memory whose references have changed, as the approved instructions text does.
7. The section names the five actions, `search`, `get`, `record`, `update`, and `remove`, briefly, and says that each has a `memory` command of the same name.
8. The section applies its rules when `JANISSARY_MEMORY` is set. When the variable is not set, the section says not to use `memory`. It never says that `memory` is required.
9. The section points to `product/specs/agent-memory.md` for the full rules, and it repeats no failure text.
10. The section is short and has the voice and form of "Asking the user questions": a lead sentence, a bullet list of when to act, and a closing pointer.
11. `product/specs/agent-guidance.md` gets a `### Shared agent memory` subsection after its `### Asking the user questions` subsection (`product/specs/agent-guidance.md:11`). It states the same rules in spec form and names `[[agent-memory]]` as the owner of the detail. Source Existing functionality 23.
12. `product/specs/agent-memory.md` is complete and reads as one document. Its sections are Overview, Scope of a run, Store, Tool, Command, Remote, Retention, and Out of scope, in that order. Subplans 2 to 7 wrote the query language, Store, request checks, record actions, and the search action, subplan 9 wrote Tool, and subplans 19, 15, and 16 wrote Command, Remote, and Retention. Repairs have amended them since. The earlier top-level sections Search queries, Request checks, Record actions, and Search action now live as subsections of Tool, because they describe what the tool and command do. No behavior statement is dropped, and a sentence that cross-refers to a moved section is reworded to the new place. A sentence that contradicts the current code is corrected.
13. The Overview states the goal from the source plan in one paragraph: agents and subagents share one store per harness tab, and the store reduces repeated exploration, repeated reasoning, repeated tool calls, and context consumption. It quotes no more than the feature's own objective sentence, and it ends by naming the sections that follow.
14. The Scope of a run section states six decisions from the source plan. One harness tab is one orchestration run. Native subagents inherit the environment and reach the same store. A context reset keeps the store. A new launch never reuses an id. No command or tool starts or resets a run. A store is not carried into a later run automatically.
15. The Command section states who can run the six vocabulary forms: ACP agents under the default `ask` grants (`memory search`, `memory get`, `memory list`) and `tell` grants (all six), roles saved before the vocabulary keep the grants they list, and `memory open` is for people only. It links `[[roles]]` and `[[acp]]` for the counts rather than repeating them. Source requirements 50 to 52. Subplan 19 does not write this, and subplan 20 enforces it.
16. The Out of scope section lists the boundaries from the source plan: embedding models, vector databases, and extra inference calls; an originating agent identifier on records; file-hash staleness detection and any `stale` flag; automatic semantic invalidation; carrying a run's memories into a later run automatically; reaching a remote host's store from a local command; `memory delete`, `memory export`, and record counts in `memory list`; record size limits; and granting `memory` to shipped agent-run skill sidecars.
18. `help/memory.md` says that `ask` and `tell` run the memory commands as their role grants them, pointing to `help roles`, and keeps its note that `memory open` is for people. This closes a review finding declined to this subplan, and it changes no behavior.
17. No section of the spec links to a file that does not exist after this subplan. The `[[agent-memory]]` links from `product/specs/mcp-server.md` and `product/specs/remote-server.md` resolve to this file.

## Design decisions

- The AGENTS.md section follows the existing "Asking the user questions" pattern: a short lead, a bullet list of when to use the thing, and a pointer to the spec. An agent reading the section should learn the rule in one read.
- The spec is the owner of the detail. AGENTS.md says when, and the spec says what. The MCP failure texts live in the spec's Tool section. The usage text and the `memory open` refusals live in its Command section. Neither file repeats the other's texts.
- `CLAUDE.md` stays a one-line `@AGENTS.md` reference, as `AGENTS.md` requires, so no change to `CLAUDE.md` is made (Assumption 3).
- This subplan documents subplans 1 to 20, so every one of them must land first for the described behavior to exist. The spec sections it completes come from subplans 3, 9, 15, 16, and 19. It also relies on the approved instructions text that subplan 9 defines (Existing functionality 9), and on subplan 20, whose vocabulary and default grants the Command section describes.
- The spec's section order is Overview, Scope of a run, Store, Tool, Command, Remote, Retention, Out of scope. Subplan 16 puts Retention at the end of the file after any Remote section, and this subplan puts Out of scope after that, so the order is decided here.
- Subplans 3 and 9 both say "create" for `product/specs/agent-memory.md`. Subplan 3 lands first and creates the file with the one title. Subplan 9's Tool section is added to that file, and this subplan writes no second title.
- ACP access is stated in the Command section. An agent reading the spec should not need subplan 20 to learn which commands it can run.

## Preserved behavior

1. `CLAUDE.md` is exactly `@AGENTS.md` followed by one newline. The negative assertion is that `CLAUDE.md` gains no second line and no other text. Pinned by `scripts/agent-guidance.test.mjs` "keeps Claude Code on the canonical instructions".
2. The "Asking the user questions" section of `AGENTS.md` keeps its heading, its `question` tool wording, its `JANISSARY_TAB` tab label, and its fallback bullets. The negative assertion is that the new section is not inserted inside that section, does not reword it, and does not move it below "Running scripts". Pinned by `scripts/agent-guidance.test.mjs` "directs agents to the Janissary question tool with a fallback".
3. `AGENTS.md` keeps the `# Repository Guide for Coding Agents` heading, the `$janissary/scripts/run.mjs check-diff` command, the `scripts/**/*.test.mjs` line, and the `.codex/` and `.claude/` line. The negative assertion is that the new section removes or renames none of them. Pinned by `scripts/agent-guidance.test.mjs` "documents the reviewed project map and verification workflow".

## Assumptions

1. The question section ends at `AGENTS.md:213` (its "A `Question cancelled.` result" paragraph), and `AGENTS.md:215` `## Running scripts` follows it, so the new section goes between them.
2. `product/specs/agent-guidance.md:11` `### Asking the user questions` is the file's last subsection (the file is 13 lines), so the new subsection is appended after it.
3. `CLAUDE.md:1` `@AGENTS.md` is its whole content with a trailing newline, as `scripts/agent-guidance.test.mjs:13` `expect(readProjectFile('CLAUDE.md')).toBe('@AGENTS.md\n');` asserts.
4. `product/specs/agent-memory.md` does not exist yet, and subplan 3 creates it: `shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md:69` "Add `product/specs/agent-memory.md` with the title `# Agent memory`". This subplan assumes subplan 3 has landed.
5. `[[name]]` cross-references point at `product/specs/<name>.md`: `ai/guidelines/developer-documentation.md:16` "Cross-reference with `[[name]]` where `name` matches another spec's filename (minus `.md`)".
6. The approved instructions text is `MCP_INSTRUCTIONS` in `src/mcp/instructions.ts`, which subplan 9 creates: `shared-orchestration-scoped-agent-memory-9-mcp-memory-tool.md:81` "Add `src/mcp/instructions.ts`, exporting `MCP_INSTRUCTIONS`".
7. `check-diff` runs scripts tests only when a file under `scripts/` changed: `scripts/diff-checks.mjs:38` `const touchesScripts = files.some((f) => f.startsWith('scripts/'));`. This subplan changes no `scripts/` file.

## Existing functionality

1. The section pattern to copy: `AGENTS.md:198` `## Asking the user questions`, with its lead, its bullet list, and its fallback paragraph.
2. The spec subsection pattern: `product/specs/agent-guidance.md:11` `### Asking the user questions`, one paragraph that states the rule and its fallback.
3. The Store section, from subplan 3: `shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md:25` "a `## Store` section".
4. The Tool section, from subplan 9: `shared-orchestration-scoped-agent-memory-9-mcp-memory-tool.md:87` "a title and a 'Tool' section that lists the five actions with their fields and every failure text".
5. The Command section, from subplan 19: `shared-orchestration-scoped-agent-memory-19-memory-list-and-open.md:27` "a `## Command` section that lists the seven forms".
6. The Remote section, from subplan 15: `shared-orchestration-scoped-agent-memory-15-far-side-memory-store.md:83` "Add a '## Remote' section".
7. The Retention section, from subplan 16: `shared-orchestration-scoped-agent-memory-16-far-side-launch-sweeps.md:77` "The Retention section goes at the end of `agent-memory.md`".
8. The spec style: `ai/guidelines/developer-documentation.md:9` "Specs describe behavior precisely": state exact error texts verbatim, name the implementation where it helps, and cover edge cases in their own section.
9. The approved instructions text: `shared-orchestration-scoped-agent-memory-9-mcp-memory-tool.md:81` `MCP_INSTRUCTIONS`. The AGENTS.md section must not contradict it.

## Implementation steps

Each step's build command, and the check that proves it green, is `$janissary/scripts/run.mjs check-diff`. No code changes, so the tree stays green as long as no Markdown change breaks a test.

1. **AGENTS.md section.** Insert `## Shared agent memory` after line 213 of `AGENTS.md` and before `## Running scripts`. Open with one lead sentence that says that when `JANISSARY_MEMORY` is set in the environment, it names the store shared by every agent in the harness session. Then give a bullet list, one bullet per rule: pass the value of `JANISSARY_MEMORY` as the `memory` argument on every call; search memory before exploring the repository; record each reusable discovery as you learn it, naming the files in `refs` as `path` or `path#symbol`; check a memory's references before relying on it, and correct a stale one with action `update`. Then one sentence names the five actions, says each has a `memory` command of the same name, and says that when `JANISSARY_MEMORY` is not set, `memory` is not used. Close with one pointer sentence that names `product/specs/agent-memory.md` for the forms, failure texts, and boundaries. Use no em dashes, per `ai/guidelines/human-writing-guidelines.md:43`.
2. **Agent-guidance spec.** Append `### Shared agent memory` to `product/specs/agent-guidance.md` after its last paragraph (line 13). Write one paragraph in the shape of the questions subsection: the canonical guide tells agents to search memory before they explore the repository, to record reusable discoveries, and to check references before they rely on a memory, and it applies those rules only when `JANISSARY_MEMORY` is set. Name `[[agent-memory]]` as the owner of the forms and failure texts.
3. **Agent-memory spec.** Complete `product/specs/agent-memory.md` (it exists and already holds Search queries, Store, Request checks, Record actions, Search action, Tool, Command, Remote, and Retention), in this order of work. First move Search queries, Request checks, Record actions, and Search action under Tool as `###` subsections, and reword the cross-references that say "above" or "under Search queries". The introductory paragraph says later sections add the store, tool, and command, so rewrite it as the Overview's second paragraph. Insert `## Overview` under the title. Its first paragraph is the goal paragraph from Requirement 13. Its second paragraph is subplan 3's introductory paragraph, kept as written. Its last sentence names the sections that follow. Add `## Scope of a run` between Overview and Store, with the six decisions from Requirement 14 in prose. Keep Store and the Tool text as written apart from that move. Add to the Command section a `### Who can run the forms` subsection that states ACP access from Requirement 15, and fold into it the existing paragraph on `memory open`, `memory list`, and the primer. Keep the rest of the Command text as written. Keep Remote (subplan 15) and Retention (subplan 16) as written, and move Retention after Remote if the file has them in another order. Add `## Out of scope` at the end, with the nine boundaries from Requirement 16. Then check each section against the code as the ready subplans describe it. The Tool section lists the five actions with their fields and every failure text from subplans 5, 6, and 7, verbatim. The Command section gives the seven-line usage text from subplan 17 verbatim. The Remote section says the far side mints a store id only when the spawn frame carries both `mcp` and `memory`, and that memory calls are never relayed. The Retention section says the sweep deletes `.sqlite`, `-wal`, and `-shm` files older than `logRetentionInDays` at local launch and when `remote-serve` settles its root. Fix only a sentence that contradicts one of these, and leave the rest of each section as written. Use no em dashes in new prose.
4. **Memory help page.** Edit `help/memory.md`: say in its lead and use cases that `ask` and `tell` run the memory commands as their role grants them (see `help roles`), and keep the note that `memory open` is for people. The page is named here because the declined review finding asked for it. It is a command help page, not a documentation-site file.
5. **Link check.** Run `grep -n "\[\[" product/specs/agent-memory.md product/specs/agent-guidance.md` and confirm each `[[name]]` target is a file `product/specs/<name>.md` that exists. Check the two `[[agent-memory]]` links in `product/specs/mcp-server.md` and `product/specs/remote-server.md` the same way. This is a grep, not a test.

## UI design

None. The documentation has no user-visible surface in the product.

## Tests

No test. Requirement 41 and the spec requirements change documentation only, and the source plan says this gets no test. `help/memory.md` is read by `src/commands.test.ts` through `help commands`, and the wording change leaves the Commands table alone. The existing `scripts/agent-guidance.test.mjs` keeps running unchanged, and Preserved behavior names the three tests it pins. The reading-based checks under Verification are the only checks this subplan adds.

## Out of scope

- Changing `CLAUDE.md`, which remains a one-line reference.
- Any page under `documentation/user-documentation/` or `documentation/developer-documentation/`. The documentation rules and `update-documentation` own those pages, so this subplan adds none. The gap is an open follow-up, not part of this plan.
- Any behavior change, any new command, or any new section about a feature the source plan does not ship.
- `product/specs/roles.md`, `product/specs/acp.md`, `product/specs/application-commands.md`, `help/ask.md`, `help/tell.md`, and `help/roles.md`. They already state the grants, and the spec links to them instead of repeating them.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes. Because no code and no `scripts/` file changes, `check-diff` runs no test (Assumption 7), so also run `npm run test:server -- scripts/agent-guidance.test.mjs`, which pins the `AGENTS.md` text that the new section must not disturb.
2. Reading check, `AGENTS.md`: open the file and confirm that `## Shared agent memory` sits between `## Asking the user questions` and `## Running scripts`, that it names `JANISSARY_MEMORY` and the `memory` argument, and that it points to `product/specs/agent-memory.md`. Confirm it contains none of the failure texts (`Invalid memory`, `must not be empty`, `needs title`). A failure looks like a section in the wrong place, a missing variable name, or a failure text copied from the spec.
3. Reading check, `product/specs/agent-memory.md`: confirm it has eight `##` headings in the order Overview, Scope of a run, Store, Tool, Command, Remote, Retention, Out of scope, that Out of scope lists the nine boundaries in Requirement 16, and that Command states the ACP access from Requirement 15. A failure looks like a missing or misordered heading, a boundary missing from Out of scope, or a `[[name]]` link whose target file does not exist.
4. Reading consistency check: compare the `AGENTS.md` section with the Tool section and with `MCP_INSTRUCTIONS` in `src/mcp/instructions.ts`. The action names must be `search`, `get`, `record`, `update`, and `remove`, the field must be `memory`, and the reference form must be `path` or `path#symbol` in all three. The `agent-guidance.md` subsection must state the same four rules. A failure looks like an action or field name that differs between files, or a rule that appears in only one of them.
