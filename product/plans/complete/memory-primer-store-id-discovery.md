# Tell ask and tell agents how to find a memory store id

**Complexity: 3/10** — ~25 added production lines, 2 files, 5 requirements, 5 scenarios (p=4.71)

## Goal

The memory primer attached to the ACP memory tool says the store id is the `JANISSARY_MEMORY` value "this harness was given". A core ask or tell session has no shell and no harness environment, so the agent cannot read that variable and every example it is shown carries a `<memory-id>` it cannot fill. The primer must instead say how to find an id, using only what the role is allowed to run.

## Requirements

1. The primer no longer names `JANISSARY_MEMORY`.
2. When the role grants `memory list`, the primer says the id is a lowercase UUID shown by `memory list`.
3. When the role grants `memory list`, the primer says the output is one line per local store, newest first, as `<created date and time>  <uuid>`, and that the agent uses the id the task or the user names and the newest store only when told to.
4. When the role does not grant `memory list`, the primer says the id comes from the task or the user and that the agent cannot list the stores.
5. The id wording is built from the allowed commands in its own helper, so a later grant-aware primer can extend it.

## Design decisions

- A private `memoryIdPrimer(allowed)` in `src/memory/command.ts` returns the id sentence and `memoryPrimer(allowed)` composes the whole primer around it, mirroring how `filePrimer(allowed)` reads its argument.
- `MEMORY_PRIMER` stays exported as `memoryPrimer` over all six memory commands, so existing importers keep working.
- The six syntax lines and six examples stay unfiltered here; filtering them by grant is a separate backlog entry.
- The MCP `memory` tool and the harness instructions keep `JANISSARY_MEMORY`, because harness agents do see that variable.

## Preserved behavior

1. The primer keeps six fenced `janissary` examples and none for `memory open`, and never offers `memory open` to agents. It must not drop an example. Pinned by `shows one fenced janissary example for each of the six forms and none for open` in `src/memory/command.test.ts`.
2. The memory entry is built only when the role grants a memory command, and `memory open` and `memory bogus` are owned by no tool. Pinned by `builds no memory entry when no memory command is granted` in `src/acp/tool-table.test.ts`.

## Assumptions

1. The ACP tool table already computes the allowed commands for each entry. Anchor: `src/acp/tool-table.ts:50` `const allowed = NATIVE_ACP_COMMANDS.filter(`.
2. `memory list` prints `<created date and time>  <store id>`, newest first. Anchor: `product/specs/agent-memory.md:88` "newest first, in the form".

## Existing functionality

1. Grant-aware primer builder to follow. Anchor: `src/acp/file-primer.ts:48` `export function filePrimer(allowed: readonly string[])`.
2. The memory entry's primer slot. Anchor: `src/acp/tool-table.ts:121` `primer: memoryPrimer(allowed)`.

## Implementation steps

1. In `src/memory/command.ts` replace the `MEMORY_PRIMER` constant with `memoryPrimer(allowed)` and a private `memoryIdPrimer(allowed)`, and export `MEMORY_PRIMER` as the full-grant result. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `src/acp/tool-table.ts` pass `memoryPrimer(allowed)` for the memory entry.
3. Update `product/specs/acp.md` and `product/specs/agent-memory.md` to describe the id wording.

## User interface

None. The change is to agent-facing prompt text.

## Tests

1. Requirements 1 to 3: `src/memory/command.test.ts` pins the `memory list` wording and the absence of `JANISSARY_MEMORY` in the full-grant primer.
2. Requirement 4: `src/memory/command.test.ts` and `src/acp/tool-table.test.ts` pin the prompt-supplied wording for a role granted `memory search` without `memory list`.
3. Requirements 2 and 5: `src/acp/tool-table.test.ts` pins that the table entry for a `memory search` plus `memory list` grant uses the `memory list` wording, and that existing primer-equality assertions use the builder for the granted set.

## Out of scope

- Filtering the syntax lines and examples by grant.
- The MCP `memory` tool and the harness instructions.
- Changing what `memory list` prints or tying a store to a session.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `product/specs/acp.md` and `product/specs/agent-memory.md` and confirm neither says the id is read from `JANISSARY_MEMORY` for core sessions, and that `src/memory/command.ts` builds the id sentence from `allowed`. A failure shows as the primer for a `memory search` grant still advising `memory list`, or any core primer naming `JANISSARY_MEMORY`.
