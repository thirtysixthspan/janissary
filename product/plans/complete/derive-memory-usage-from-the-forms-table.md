# Build the memory usage text and the agent primer's syntax lines from one table

**Complexity: 3/10** — ~45 added production lines in 1 edited file, 4 requirements, 5 scenarios (p=4.54)

## Goal

The seven-line memory usage text and the per-form syntax lines of the agent primer repeated the same command lines in two places of `src/memory/command.ts`, and only the usage text was pinned in full. A change to one form's syntax could leave the usage a person sees and the syntax an ask or tell agent is taught disagreeing, a failure only a live agent run would show. This plan makes one table the single source of each form's syntax.

## Requirements

1. The usage text is built from the same entries whose syntax the primer shows, with no syntax line written twice.
2. The `memory open` form is handled explicitly as the people-only seventh usage line and is never offered to agents, so the primer's forms, syntax lines, and examples stay the six agent forms.
3. The usage text stays byte for byte as it is: `Usage: ` on the first line and a seven-space indent on the other six.
4. A test asserts that every syntax line of the primer is a line of the usage text, so a future edit to one side fails the suite.

## Design decisions

- The ordered form table moves out of `src/memory/command.ts` into a new module `src/memory/forms.ts`, so the two exported constants that carry it sit beside a small `memoryUsage` builder and `command.ts` shrinks.
- Agent forms and the people-only form are separate typed tables, `AGENT_MEMORY_FORMS` (name, syntax, example) and `PEOPLE_MEMORY_FORMS` (name, syntax), so a form without an example cannot reach the primer and no flag has to be remembered at each use.
- `MEMORY_USAGE` is the agent forms followed by the people-only forms, which keeps `open` last as it is today.
- The sample lines in `src/commands/memory.ts` and the help page stay as they are, since they are examples rather than syntax.

## Preserved behavior

1. The usage text is exactly seven lines with the `[--]` forms and `memory open <memory-id>` last. It must not gain, lose, or reorder a line. Pinned by `spells the usage as the seven-line text` in `src/memory/command.test.ts`.
2. The primer shows only the granted forms, never `open`, in vocabulary order. It must not show an ungranted form. Pinned by `shows only the search, get, and list forms for a read-only grant` in `src/memory/command.test.ts`.
3. The `memory` command prints the usage text for a refused line. Pinned by the `MEMORY_USAGE` cases in `src/commands/memory.test.ts`.

## Assumptions

1. The primer takes its forms by filtering the table on the granted command names. Anchor: `src/memory/command.ts:88` `AGENT_MEMORY_FORMS.filter(`.
2. `MEMORY_USAGE` is imported by name from `src/memory/command.ts` and nowhere else changes. Anchor: `src/commands/memory.test.ts:8` `import { MEMORY_USAGE } from '../memory/command.js';`.

## Existing functionality

1. The ordered table with name, syntax, and example per form. Anchor: `src/memory/command.ts` `MEMORY_FORMS` before this change.
2. The exact-text usage assertion. Anchor: `src/memory/command.test.ts:177` `spells the usage as the seven-line text`.

## Implementation steps

Add `src/memory/forms.ts` holding the two typed tables and `memoryUsage`. In `src/memory/command.ts`, delete the local table, import the tables and `memoryUsage`, build `MEMORY_USAGE` from the agent forms followed by the people-only forms, and have `ALL_MEMORY_COMMANDS` and `memoryPrimer` read the agent table. Add `src/memory/forms.test.ts`. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. The usage and primer text are unchanged.

## Tests

`src/memory/forms.test.ts` covers requirements 1 to 4: the usage text equals the syntax of every form with `open` last, the lead and indent are applied to a short list, every syntax line of the full-grant primer is a line of the usage text with `open` the only extra, and a partial grant's syntax lines are also usage lines. The existing exact-text and primer cases run untouched.

## Out of scope

- Changing any wording of the usage text or the primer.
- The example lines in `src/commands/memory.ts` and the help page.
- Specs, help, and user or developer documentation, since no behavior changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manual check: in a test or scratch session print `MEMORY_USAGE` and `MEMORY_PRIMER` and confirm each primer syntax line, minus its two-space indent, appears in the usage text, and that `memory open` appears only in the usage text. A failure shows as a changed line in the pinned usage assertion or a missing line in the new test.
