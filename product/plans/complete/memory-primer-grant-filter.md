# Filter the memory primer by the role's grants

**Complexity: 3/10** — ~30 added production lines, 1 file, 6 requirements, 6 scenarios (p=4.74)

## Goal

The memory primer attached to the ACP memory tool lists all six syntax lines and all six fenced examples whatever the role grants, unlike the file and web entries that build their primers from the granted commands. The default `ask` role grants only `memory search`, `memory get`, and `memory list`, so its model is taught to run `memory record`, `memory update`, and `memory remove`. Each refused write comes back as a tool result that consumes one of the configured steps. The primer must show only the forms the role may run.

## Requirements

1. The syntax lines in the primer are only those of the memory forms present in the allowed commands.
2. The fenced `janissary` examples in the primer are only those of the memory forms present in the allowed commands.
3. The sentence that names the forms the agent may use names only the granted forms.
4. The shared guidance about quoting, the bare `--`, the single fenced block, and `memory open` being for the human stays whatever the grant.
5. The id wording stays grant-aware: it points to `memory list` only when that command is granted.
6. `MEMORY_PRIMER` stays exported and equals the builder over every memory command.

## Design decisions

- `memoryPrimer(allowed)` in `src/memory/command.ts` already composes the primer around a private `memoryIdPrimer(allowed)`; this change makes its syntax lines, form names, and examples come from a single ordered table of the six forms, filtered by `allowed`, so a new form is one table row. This mirrors how `filePrimer(allowed)` filters by grant.
- Forms appear in vocabulary order whatever the order of the grant, so the primer is stable.
- `src/acp/tool-table.ts` already calls `memoryPrimer(allowed)` for the memory entry, so it needs no edit.

## Preserved behavior

1. The full-grant primer keeps one fenced `janissary` example for each of the six forms and none for `memory open`. It must not drop an example or offer `memory open`. Pinned by `shows one fenced janissary example for each of the six forms and none for open` in `src/memory/command.test.ts`.
2. The id wording changes with whether `memory list` is granted. It must not name `JANISSARY_MEMORY`. Pinned by `says the id comes from the prompt when memory list is not granted` in `src/memory/command.test.ts`.
3. The memory entry is built only when the role grants a memory command. Pinned by `builds no memory entry when no memory command is granted` in `src/acp/tool-table.test.ts`.

## Assumptions

1. The ACP tool table already passes the allowed commands to the memory entry. Anchor: `src/acp/tool-table.ts:121` `primer: memoryPrimer(allowed)`.
2. The default `ask` role grants only `memory search`, `memory get`, and `memory list`. Anchor: `src/plugins/roles/shared.ts:32` `'memory record'` in the native vocabulary and the existing `ask` grant.

## Existing functionality

1. Grant-aware primer builder to follow. Anchor: `src/acp/file-primer.ts:48` `export function filePrimer(allowed: readonly string[])`.
2. Grant-aware id sentence. Anchor: `src/memory/command.ts` `function memoryIdPrimer(allowed: readonly string[])`.
3. Fenced example helper. Anchor: `src/acp/command-example.ts:1` `export function commandExample(command: string)`.

## Implementation steps

1. In `src/memory/command.ts` add an ordered `MEMORY_FORMS` table holding each form's name, syntax line, and example. Derive `ALL_MEMORY_COMMANDS` from it. Add a private helper that names the granted forms with correct "and" wording. In `memoryPrimer(allowed)` filter the table by `allowed` and build the form names, syntax lines, and examples from the result. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Update `product/specs/acp.md` and `product/specs/agent-memory.md` to say the primer lists only the granted forms and that the allow-list line still names what the role may run.

## User interface

None. The change is to agent-facing prompt text.

## Tests

1. Requirements 1 to 3: `src/memory/command.test.ts` pins a read-only grant (`search`, `get`, `list`), a single-command grant, a two-command grant, and vocabulary ordering.
2. Requirements 4 and 5: the same tests pin the shared guidance and the id wording for a grant with and without `memory list`.
3. Requirement 6: `src/memory/command.test.ts` pins `MEMORY_PRIMER` equal to the builder over all six commands.
4. Requirements 1 and 2 through the table: `src/acp/tool-table.test.ts` pins the read-only memory entry, keeps the full-grant primer, and uses the builder for the full-grant assertion in the table order test.

## Out of scope

- The MCP `memory` tool and the harness instructions.
- The predicates that match and gate memory command lines.
- The native memory rows inventory and policy tests.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `src/memory/command.ts` and confirm the syntax lines and examples come from the filtered table, and read `product/specs/acp.md` and confirm it no longer says the primer is unfiltered. A failure shows as a primer for a `memory search` grant that still contains `memory record`.
