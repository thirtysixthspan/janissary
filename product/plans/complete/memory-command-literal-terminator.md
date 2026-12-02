# Let the memory command take a content or query that starts with two hyphens

**Complexity: 4/10** — ~14 added production lines, 2 files edited, 7 requirements, 9 test scenarios (p=4.97)

## Goal

The memory command reads every token that starts with `--` as an option once the tokenizer has stripped the quotes, so `memory record <id> "--no-verify skips the hooks"` is refused with the usage text and nothing marks the text as literal. Agents that record or search notes about command-line flags get an opaque usage error for a correctly quoted command. This change gives `record` and `search` a bare `--` terminator, as the question command's `--option` gives a label a literal escape, so the content or query can start with two hyphens.

## Requirements

1. `memory record <id> -- "<text>"` records `<text>` as the content when the text starts with `--`.
2. `memory search <id> -- "<text>"` searches for `<text>` as the query when the text starts with `--`.
3. A terminator with no word after it is refused with the usage text, whether or not a positional came before it.
4. A second positional after the terminator, including a second `--`, is refused with the usage text, and a positional before the terminator together with one after it is refused with the usage text.
5. The terminator is read only by `record` and `search`; in `get`, `update`, `remove`, `list`, and `open` a bare `--` is an unknown option and returns the usage text.
6. An unknown option, before or after the terminator, still returns the usage text, and an option placed after the terminator is read as a positional, so it makes a second positional and is refused.
7. `MEMORY_USAGE` and `MEMORY_PRIMER` show `[--]` in the record and search syntax lines, and the primer explains the escape in one sentence, while the usage text stays seven lines and the primer keeps six fenced examples.

## Design decisions

- A bare `--` terminator, after which every remaining token is a positional, rather than a `--text` option. It is the familiar shell convention, it adds one token to the grammar, and it leaves the one-positional rule in `readForm` to refuse extras, so record content and search query behave identically.
- The terminator is declared in the `record` and `search` entries of the option table, so the actions whose positional is an id never accept it.
- A value-taking option reads the next token whatever its text, as before, so `--title --` takes `--` as the title and a later `--` is still the terminator.
- `quotedWords` is not changed, because it is shared with the question command and a bare `--` needs no quote information.
- The usage text stays seven lines by editing the two existing lines, so the output subplan 18 prints verbatim and the seven-line text subplans 19 and 21 describe remain accurate. The primer gains one sentence and no example, so it keeps six fenced examples.

## Preserved behavior

1. A value-taking option reads the next token whatever its text. It must not make the terminator or another option end early. Pinned by `src/memory/command.test.ts` "takes the next token as an option value whatever its text".
2. The store id is read as the first token and never as an option. It must not be treated as a terminator. Pinned by "never reads the store id as an option and does not check its shape".
3. An unknown option returns the usage text. Pinned by "returns the usage text for %s" with `memory record <id> --color red "x"`.
4. The primer shows six fenced examples and none for `open`. Pinned by "shows one fenced janissary example for each of the six forms and none for open".
5. The question command's tokenizer output is unchanged. Pinned by the existing tests in `src/question-command.test.ts`.

## Assumptions

1. The parser reads options in one loop: `src/memory/command-args.ts` `function readOptions(tokens: string[], allowed: readonly string[]): Read | undefined {`.
2. The per-action option table is `src/memory/command-args.ts` `const OPTIONS: Record<MemoryFormAction, readonly string[]> = {`.
3. The one-positional rule is enforced by `src/memory/command-args.ts` `read.positionals.length !== POSITIONALS[action]`.
4. The tokenizer drops quote information: `src/command/quoted-words.ts` `tokens.push(match[1]?.replaceAll(`.

## Existing functionality

1. The question command's literal escape: `src/shared/question-single.ts` `if (flag === '--option') {`, tested in `src/question-command.test.ts` "takes a literal label after --option even when it looks like a flag".
2. The usage and primer constants: `src/memory/command.ts` `export const MEMORY_USAGE = [` and `export const MEMORY_PRIMER = [`.

## Implementation steps

Each step's build command is `$janissary/scripts/run.mjs check-diff`.

1. In `src/memory/command-args.ts`, add `--` to the `record` and `search` entries of `OPTIONS`, add a `TERMINATOR` constant, and add a small helper that appends the tokens after the terminator as positionals and reports whether there was at least one. In `readOptions`, handle a token equal to the terminator, when the action allows it, before option handling: read the rest through the helper, refuse when it is empty, and stop reading.
2. In `src/memory/command.ts`, add `[--]` before the content in the record usage and primer lines and before the query in the search lines, and add one sentence to the primer telling the agent to write a bare `--` before a content or query that starts with two hyphens. Add no example block.
3. Update `src/memory/command.test.ts` as listed under Tests.

## User interface

1. The only visible change is the usage text and the agent primer, which show `[--]` before the content and the query.

## Tests

In `src/memory/command.test.ts`:

- Record content that starts with `--` after the terminator (Requirement 1).
- Search query that starts with `--`, with an option before the terminator (Requirement 2).
- Options before the terminator and a plain word after it (Requirements 1 and 6).
- An option value that is `--` followed by a real terminator (Design decisions).
- Refusals: a terminator with nothing after it, with or without an earlier positional; a second terminator or word after it; an option after it; a positional on both sides; the terminator in `get`, `update`, `open`, and `list`; and an unknown option on either side (Requirements 3 to 6).
- The pinned seven-line usage text with the new lines, and the primer syntax and explanation (Requirement 7).

## Out of scope

- Any change to `quotedWords` or the question command.
- The command runner, `list` and `open`, the ACP vocabulary, and agent guidance, which are subplans 18 to 21.
- A `--text` style option.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes.
2. Concrete check: call `parseMemoryCommand('memory record <uuid> -- "--no-verify skips the hooks"')` and expect `{ memory, action: 'record', content: '--no-verify skips the hooks' }`, and the same line without `--` returns `{ error: MEMORY_USAGE }`. A failure looks like the usage text for the first line.
