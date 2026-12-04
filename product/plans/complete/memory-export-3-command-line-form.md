# Add the memory export command form

**Complexity: 5/10** — ~22 added lines across 5 production files, 6 requirements, 15 scenarios (p=5.45).

## Goal

Let a person or agent retrieve complete records from the command bar with `memory export`, using the same query language and single implementation as the MCP action. Depends on `memory-export-2-checked-export-action.md`, which supplies the checked action. The canonical source is `./product/plans/complete/memory-export.md`.

## Requirements

1. Add "a memory export command so callers can retrieve complete records in one request."
2. `memory export <store-id> "build-memory" uses the existing memory query syntax.`
3. "Use the same -- separator as search" before a query that begins with two hyphens.
4. Show `memory export <memory-id> [[--] "<query>"]` in the command usage.
5. "A bare -- is followed by exactly one query argument."
6. Both entry points return "Identical compact JSON."

## Design decisions

- Add `export` to `MemoryFormAction` and to the `OPTIONS`, `POSITIONALS`, and `LITERAL_TAIL` tables in `src/memory/command-args.ts` in the same subplan. Give it no options, one query positional, and the same literal-tail terminator behavior as `search`, so a bare `--` reads exactly one following token as text and no option may follow it. A missing id, unknown option, extra query argument, or terminal `--` returns `MEMORY_USAGE`.
- Add an `export` entry to `AGENT_MEMORY_FORMS` in `src/memory/forms.ts` with the syntax `memory export <memory-id> [[--] "<query>"]` and a filtered example using `"build-memory"`. The usage text and primer derive from that table, so no second copy of the syntax line is written. Leave `PEOPLE_MEMORY_FORMS` holding only `open`; because `MEMORY_USAGE` puts people forms last, the export line appears before `memory open`.
- Update `RUN_ACTIONS` and `ParsedMemoryCommand` in `src/memory/command.ts` and `PrintedForm`/`outputFor` in `src/commands/memory.ts` in this subplan, plus a dispatch sample. No additive three-step transition is needed: every consumer of the widened union is edited here.
- Add the canonical label to `COMMAND_FORMS` in `src/commands/forms.ts` so the builtin inventory row includes the form; the native row and grants are a later subplan's work.
- Put the new row in alphabetical position in `help/commands.md`, as required by the help table rule, and add the syntax, use-case, and example lines to `help/memory.md`. Update the usage-line counts in `src/memory/command.test.ts` and `src/memory/forms.test.ts` together with the new form. Extend the eight-form builtin list in `src/commands/memory.test.ts:201` and `src/application-commands.test.ts:92` in this subplan, since both assert the exact `COMMAND_FORMS.memory.forms` array. Because `MEMORY_PRIMER` now includes export while `NATIVE_ACP_COMMANDS` does not yet, also change the six-command equality assertion in `src/acp/tool-table.test.ts:1136` to compare the tool primer against `memoryPrimer` of those same six commands. The grants subplan restores the `MEMORY_PRIMER` equality once export is in the vocabulary.

## Preserved behavior

None found. This subplan adds a new command form; the search and get behaviors it reuses are pinned in the earlier subplans.

## Assumptions

1. `src/memory/command-args.ts:13` defines `OPTIONS: Record<MemoryFormAction, readonly string[]>` and `src/memory/command-args.ts:31` defines `LITERAL_TAIL: ReadonlySet<MemoryFormAction>` with `['record', 'search']`.
2. `src/memory/command.ts:13` builds `MEMORY_USAGE = memoryUsage([...AGENT_MEMORY_FORMS, ...PEOPLE_MEMORY_FORMS])` and `src/memory/command.ts:15` defines `RUN_ACTIONS`.
3. `src/memory/command.ts:35` defines `isMemoryCommandLine` with the five agent run actions; the native-grant change belongs to a later subplan.
4. `src/memory/forms.ts:12` defines `AGENT_MEMORY_FORMS` with seven-line usage today, and `src/memory/forms.ts:40` defines `memoryUsage`.
5. `src/commands/memory.ts:19` calls `runMemoryAction(request).text`, so the typed form and the MCP action already share one implementation.
6. `ai/guidelines/documentation.md:87` requires the `help/commands.md` table to stay alphabetized and checks it through `help commands`.
7. `src/commands.test.ts:63` requires every command sample to be claimed by its command's `match`, and `src/commands.test.ts:321` requires a help page for each command-table row.
8. `src/acp/tool-table.test.ts:1136` names six memory commands and line 1138 compares the built primer with `MEMORY_PRIMER`, which gains a seventh syntax line from `AGENT_MEMORY_FORMS` in this subplan.
9. `src/commands/memory.test.ts:201` and `src/application-commands.test.ts:92` assert the exact `COMMAND_FORMS.memory.forms` array, currently seven forms.

## Existing functionality

1. `src/memory/command-args.ts:62` (`readToken`) already implements the bare `--` literal tail; export reuses it.
2. `src/memory/command.ts:29` (`parseMemoryCommand`) already splits tokens and applies `MEMORY_USAGE`.
3. `src/commands/memory.ts:14` (`outputFor`) already turns a checked request into printed text.
4. `src/memory/forms.ts:40` (`memoryUsage`) already builds aligned usage lines from the form table.
5. `src/memory/command.ts:67` (`memoryPrimer`) already builds one fenced example per granted form; an export-only grant is handled in a later subplan with the ACP grants.

## Implementation steps

1. Add export to the argument grammar in `src/memory/command-args.ts`, with no options, one positional query, and the `--` literal tail. Add a `buildExport` request builder and its branch in `buildRun` so the parser returns `{ memory, action: 'export', query? }`. Reject extra arguments and a trailing bare `--` through the existing `readForm` positional count. Build with `$janissary/scripts/run.mjs check-diff`.
2. Add the form to `AGENT_MEMORY_FORMS` in `src/memory/forms.ts` and wire the action into `RUN_ACTIONS` and `ParsedMemoryCommand` in `src/memory/command.ts`. Checkpoint: the eight-line usage text shows `memory export <memory-id> [[--] "<query>"]` before `memory open`. Build with `$janissary/scripts/run.mjs check-diff`.
3. Wire the parsed form through `src/commands/memory.ts` and add the `memory export` sample; add the builtin form to `src/commands/forms.ts`. Build with `$janissary/scripts/run.mjs check-diff`.
4. Add the row to `help/commands.md` in alphabetical order and the syntax, use case, and filtered example to `help/memory.md`. Update `src/memory/command.test.ts`, `src/memory/forms.test.ts`, and `src/commands/memory.test.ts` for the new form, the separator, bad argument counts, an invalid option, the eight-line usage text, the eight-form registration array, and identical compact JSON with the shared action. Also extend the builtin forms array in `src/application-commands.test.ts:92` and update `src/acp/tool-table.test.ts:1136` so its full-grant primer assertion stays green without a native export grant yet. Build with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The command prints ordinary output in the invoking tab's transcript through `appendCommandOutput` in `src/commands/memory.ts:36`; an agent line gets the same text back. Show one compact JSON array, `[]` for an empty export, and the existing validation text for malformed input.
2. The command bar uses the existing Enter behavior, focus, scrolling, wrapping, and copying. No new picker, overlay, or button is added.
3. Show the canonical label `memory export` in the usage text and in `help/commands.md`.

## Tests

- `src/memory/command.test.ts`: parses whole-store and filtered export; a query starting with `--` after a bare terminator; missing id; unknown option; more than one query argument; a terminal bare `--`; case-insensitive action; eight-line `MEMORY_USAGE` with the new syntax line; and `isMemoryCommandLine` unchanged until the grants subplan.
- `src/memory/forms.test.ts`: usage and primer syntax lines derive from the new `AGENT_MEMORY_FORMS` entry.
- `src/commands/memory.test.ts`: dispatch and transcript output for both export forms match `runMemoryAction` exactly (identical compact JSON).
- `src/commands.test.ts` and `src/plugins/documentation.test.ts`: the alphabetized `help/commands.md` table and the new help row remain valid.
- `src/commands/memory.test.ts` and `src/application-commands.test.ts`: the builtin memory form list has eight entries with `memory export` before `memory open`.
- `src/acp/tool-table.test.ts`: the six-command primer assertion stays green until `memory export` joins the native vocabulary.

## Out of scope

No ACP grant or `NATIVE_ACP_COMMANDS` entry, no primer content rule, no `memoryInputSchema` or `MEMORY_DESCRIPTION` change, and no spec updates beyond the help row. No direct-to-file export or Memory-indicator control.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch Janissary instance, record a note with the title `build-memory` and another without it, then run `memory export <memory-id> -- "--no-verify note"` followed by `memory export <memory-id> "build-memory"`. The first prints a compact array in ID order; the second prints only the matching record with `"content":"full note body"`. A missing id, an extra query argument, or a terminal `--` prints the eight-line usage text.
