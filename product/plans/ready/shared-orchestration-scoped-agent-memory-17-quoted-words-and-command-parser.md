# Share the question command's tokenizer and add a pure parser for the memory command

**Complexity: 6/10** — ~175 added lines, 1 edited file, 17 requirements, ~43 test scenarios (p=6.49)

## Goal

This is subplan 17 of 21 for the shared orchestration-scoped agent memory feature in `./product/plans/complete/shared-orchestration-scoped-agent-memory.md`. The `memory` command has to split its input into words exactly as the `question` command does, quotes and the `\"` and `\\` escapes included. This subplan moves the question command's tokenizer into a shared module without changing a single token, pins the escape cases that no test covers today, and adds the pure parser for the seven `memory` forms with the seven-line usage text. Nothing calls the parser yet. The commands that run its results come in subplans 18 and 19.

## Requirements

1. The private `words` function in `src/question-command.ts` moves unchanged into `src/command/quoted-words.ts` as the exported `quotedWords`, and `parseQuestionCommand` imports it back from there. Source requirement 64 and the settled answer "Share question's tokenizer".
2. `src/question-command.test.ts` gains the case `question ask "say \"hi\" and \\ bye"`, which parses to the question `say "hi" and \ bye`. The case passes before the move and after it. Source requirement 64.
3. `src/question-command.test.ts` gains the case `question ask "unclosed`, which returns `QUESTION_USAGE`. The case passes before the move and after it. Source requirement 64. The existing row `question approve "unterminated Yes No` pins only the approve form.
4. `parseMemoryCommand(input)` is a pure function in `src/memory/command.ts` that tokenizes with `quotedWords` and performs no I/O. It returns exactly one of four results: a run result for `record`, `search`, `get`, `update`, or `remove`; a list result for `memory list`, with `action` set to `list`; an open result for `memory open`, with `action` set to `open` and the store id in `memory`; or `{ error }` carrying the usage text. Each run result carries its action word in `action`. Source design decisions on the command grammar and source requirement 43.
5. The first token after the action word is the store id, and it is never read as an option. Options may follow it in any order. The settled answer is "Store id is a required first argument."
6. After the store id, `record` takes one positional (the content), `search` takes one (the query), and `get`, `update`, and `remove` each take one (the record number). `list` takes no argument, and `open` takes only the store id. Source grammar bullet.
7. A record number is a run of ASCII digits, and zero is allowed. It is passed as a number. A negative number, a fraction, or any other text makes the command malformed. Source grammar bullet, "a non-digit record number."
8. Each form accepts only the options its grammar line lists. `record` takes `--title` and `--ref`. `search` takes `--limit`. `update` takes `--title`, `--content`, `--ref`, and `--no-refs`. `get`, `remove`, `list`, and `open` take none. Any other option makes the command malformed. Source grammar bullet.
9. `--title`, `--content`, `--limit`, and `--no-refs` may each appear once, and a second copy makes the command malformed. `--ref` may repeat. This follows the refusal of a repeated `--max` in `src/shared/question-single.ts`.
10. Any malformed command returns the usage text verbatim, as the seven-line `MEMORY_USAGE` string. A command is malformed when its first word is not `memory`, its action word is unknown, it has an unknown or repeated option, a flag has no value, it has a missing or extra positional, its record number is not digits, it has `--no-refs` together with any `--ref`, it has an argument after `memory list`, or it has an unclosed quote. Source requirement 43. The text is exactly this, with no trailing spaces:

   ```
   Usage: memory record <memory-id> [--title <title>] [--ref <ref>]... "<content>"
          memory search <memory-id> [--limit <n>] "<query>"
          memory get <memory-id> <n>
          memory update <memory-id> <n> [--title <title>] [--content <text>] [--ref <ref>]... [--no-refs]
          memory remove <memory-id> <n>
          memory list
          memory open <memory-id>
   ```

11. `--title ""` gives a title that is present and empty, so the parsed argument carries the title as the empty string. Source grammar bullet, "a given, empty title."
12. A present but blank content is not malformed. The content `""` after `record`, and `--content ""` on `update`, pass through unchanged, and the validator returns `content must not be empty.`. Source requirement 29.
13. An `update` with no field option is a valid parse, and the validator returns `update needs title, content, or refs.`. Source requirement 31.
14. `--limit` takes its value as a number when the value is a run of digits, and otherwise passes `NaN`, so the validator returns `limit must be a whole number from 1 to 50.`. Source requirement 32 and the grammar bullet.
15. `--no-refs` on `update` sets the references to an empty list, matching MCP's `refs: []`. Source grammar bullet.
16. `isMemoryCommandLine(line)` returns true when the line's first word is `memory` and its second word is `record`, `search`, `get`, `update`, `remove`, or `list`, whatever the rest of the line says. It returns false for `memory open` and for any other second word. Source requirement 50, line-level half.
17. `MEMORY_PRIMER` is a list of lines with one fenced `janissary` example for each of the six forms that have a vocabulary entry. No fenced block names `memory open`. Subplan 20 shows this text to agents.

## Design decisions

- The move is one step, and nothing else in the question command changes. The escape cases land first as their own edit and run against the unmoved tokenizer, so the move is proven unchanged by tests that already pass before it (Requirements 2 and 3).
- The parser tokenizes exactly as `question` does (Assumption 1). Double and single quotes both group a word. `\"` and `\\` are unescaped inside double quotes. `""` yields an empty token. An unclosed quote or stray text yields no tokens at all. Two consequences the implementer must keep in mind. A bare apostrophe in unquoted text is an unclosed quote, so content with an apostrophe has to be wrapped in double quotes. And `src/command/quoted-token.ts` is a different reader that the parser does not use (Assumption 9).
- The first word `memory`, the action words, and the option names match case-insensitively, as `question` matches its first word and its flags (Assumptions 4 and 6).
- A token that begins with `--` is an option. A known option takes its value from the next token whatever that token's text, so `--title --content` gives the title `--content`. This is how `question` reads `--default` (Assumption 7). An option that is unknown for the form is malformed (Requirements 8 and 10).
- The store id is the token after the action word, whatever its text. The parser does not check its shape. The validator refuses a bad store id with the store-id text, and `memory open` checks it in subplan 19.
- Empty tokens are positionals. A `""` content, query, or reference is passed through and never dropped, because the validator and the runner decide what an empty value means (Requirements 12 and 13).
- A record number is passed as `Number` of its digits. A digit run too large for a safe integer is still passed this way, so the runner's not-found text shows the number as JavaScript writes it. The parser only passes non-negative whole numbers, so the command never reaches the validator's id refusal. That refusal text is reachable only over MCP (subplan 5, Requirement 8).
- The usage refusal is `{ error: MEMORY_USAGE }`, the same shape `parseQuestionCommand` returns (Assumption 5).
- A run result carries the argument object that `validateMemoryArgs` in `src/memory/validate.ts` takes (subplan 5), with the MCP field names. `record` carries `memory`, `action`, and `content`, plus `title` and `refs` when given. `search` carries `memory`, `action`, and `query`, plus `limit` when `--limit` was given, as a number or `NaN`. `get` and `remove` carry `memory`, `action`, and `id`. `update` carries `memory`, `action`, and `id`, plus `title`, `content`, and `refs` only when they were given. `refs` is given when `--ref` or `--no-refs` appears, and `--no-refs` gives the empty list. Subplan 18 passes this object through the validator unchanged.
- The parser never checks blank text, the store-id shape, or the limit range. Those belong to the validator, so there is one set of approved texts.
- The module split is decided here. `src/memory/command-args.ts` reads the positionals and options of one form against that form's option list. `src/memory/command.ts` holds `MEMORY_USAGE`, `parseMemoryCommand`, `isMemoryCommandLine`, and `MEMORY_PRIMER`. `MEMORY_PRIMER` stays in `command.ts` because subplan 20 imports it from there, and the barrel rule forbids a re-export (`ai/guidelines/imports-and-barrel-files.md`). If the args file would pass 200 lines, the fix is to extract a further group of readers into a new module, not to compact the code (`ai/guidelines/code-guidelines.md`).
- `isMemoryCommandLine` follows `isQuestionCommandLine`: it is case-insensitive and anchored at the line start (Assumption 2). The ACP recognizer and primer live in the same module as the parser, as the question ones do (source Existing functionality 26).
- `MEMORY_PRIMER` is built the way `QUESTION_PRIMER` is built (Assumption 3). It is a list of lines joined with newlines. A lead paragraph names the six forms, says the store id is the `JANISSARY_MEMORY` value the harness was given, and says `memory open` is not offered to agents. Then one `commandExample` block per form. Each example writes the store id as the placeholder `<memory-id>`.
- Dependencies. This subplan imports nothing from subplans 1 to 16. Its new files create `src/memory/` when subplan 1 has not already created it (Assumption 11). The new modules import only `../command/quoted-words.js` and `../acp/command-example.js`, both pure. Subplans 18 and 20 import from it, and subplan 19 reads its open and list results through subplan 18.

## Preserved behavior

1. `parseQuestionCommand` still splits quoted labels with spaces into single tokens after its tokenizer moves to `src/command/quoted-words.ts`. Negative assertion: no token boundary, quote rule, or escape rule changes. Pinned by `src/question-command.test.ts` "parses approval options and preserves labels containing spaces".
2. `parseQuestionCommand` still returns `QUESTION_USAGE` for every malformed command in its refusal table. Negative assertion: no malformed `question` command parses to a question. Pinned by `src/question-command.test.ts` "rejects malformed command: %s".

## Assumptions

1. The question tokenizer is a private function: `src/question-command.ts:12` `function words(input: string): string[] | undefined {`, called once at `src/question-command.ts:25` `const tokens = words(input.trim());`.
2. The question recognizer is case-insensitive and anchored at the line start: `src/question-command.ts:32` `return /^question\s+(ask|approve|choose|pick|batch)\b/i.test(line);`.
3. The question primer builds its examples through a helper that wraps one command in a fenced `janissary` block: `src/question-command.ts:70` `commandExample('question ask "Is the build green?"'),`, with `src/acp/command-example.ts:1` `export function commandExample(command: string): string {`.
4. The question parser matches its first word case-insensitively: `src/question-command.ts:26` `if (!tokens || tokens[0]?.toLowerCase() !== 'question') return { error: QUESTION_USAGE };`.
5. The question parser refuses by returning an error value: `src/question-command.ts:24` `export function parseQuestionCommand(input: string): ParsedQuestionCommand | { error: string } {`.
6. Question flags are matched case-insensitively: `src/shared/question-single.ts:34` `function questionFlag(token: string | undefined): string | undefined {`, which lowercases the token at line 36.
7. A value flag takes the next token as its value, whatever the token's text: `src/shared/question-single.ts:95` `defaultOption = tokens[index + 1];`.
8. An unknown dash token is refused: `src/shared/question-single.ts:83` `if (token.startsWith('--')) return undefined;`. A repeated single-value flag is refused too: `src/shared/question-single.ts:115` `if (max !== undefined) return { error: QUESTION_USAGE };`.
9. `src/command/quoted-token.ts:3` `export function isFullyQuoted(value: string): boolean {` belongs to a separate quoting reader, and `src/question-command.ts` imports neither that reader nor any other tokenizer (its imports are at lines 1 to 8).
10. The architecture rule for parsers is `ai/guidelines/architecture-principles.md:31` `## 4. Parse pure, execute effectful — and never blur the seam`.
11. The `src/memory/` directory does not exist yet, and subplan 1 creates it: `shared-orchestration-scoped-agent-memory-1-memory-directory-and-state-registry.md:73` "Add `src/memory/directory.ts`".

## Existing functionality

1. The tokenizer to move: `src/question-command.ts:12` `function words(input: string): string[] | undefined {`.
2. The parser shape to copy for refusals: `src/question-command.ts:24` `export function parseQuestionCommand(input: string): ParsedQuestionCommand | { error: string } {`.
3. The recognizer and primer pattern: `src/question-command.ts:31` `export function isQuestionCommandLine(line: string): boolean {` and `src/question-command.ts:55` `export const QUESTION_PRIMER = [`.
4. The flag-matching model for the memory reader: `src/shared/question-single.ts:34` `function questionFlag(token: string | undefined): string | undefined {`.
5. The fenced-example helper: `src/acp/command-example.ts:1` `export function commandExample(command: string): string {`.
6. The primer test pattern: the `describe('QUESTION_PRIMER')` block in `src/question-command.test.ts`, whose test "teaches the labelled block rule and keeps the no-trailing-command rule" counts the fenced `janissary` lines.
7. The parse-pure rule: `ai/guidelines/architecture-principles.md:31` `## 4. Parse pure, execute effectful — and never blur the seam`.

## Implementation steps

Every step names `$janissary/scripts/run.mjs check-diff` as its build command and as the check that proves the tree green at that step.

1. Add the two cases of Requirements 2 and 3 to the `parseQuestionCommand` block in `src/question-command.test.ts`. Run `$janissary/scripts/run.mjs check-diff`. Both cases pass on the unmoved tokenizer, which shows they pin current behavior.
2. Create `src/command/quoted-words.ts` with the exported `quotedWords`, whose body is the body of `words` unchanged. In `src/question-command.ts`, delete `words`, import `quotedWords` from `./command/quoted-words.js`, and call it where `words` was called at line 25. Run `$janissary/scripts/run.mjs check-diff`. The cases from step 1 and the preserved tests pass unchanged.
3. Create `src/memory/command-args.ts`. It has one option table per form, taken from Requirement 8, and reads the store id, the positionals, and the options of a form against that table. It returns the argument object of Design decisions or nothing when the input is malformed. Create `src/memory/command.ts` with `MEMORY_USAGE`, `parseMemoryCommand`, `isMemoryCommandLine`, and `MEMORY_PRIMER`. Run `$janissary/scripts/run.mjs check-diff`. Nothing calls the new modules yet, so the rest of the tree is unchanged.
4. Create `src/memory/command.test.ts` as listed under Tests. Run `$janissary/scripts/run.mjs check-diff`.

The file list is `src/command/quoted-words.ts`, `src/question-command.ts`, `src/question-command.test.ts`, `src/memory/command-args.ts`, `src/memory/command.ts`, and `src/memory/command.test.ts`. The question module's behavior is unchanged, and every file lies inside this subplan's scope.

## UI design

None. The usage text is printed by the command in subplan 18.

## Tests

- `src/question-command.test.ts`, in the `parseQuestionCommand` block:
  - `question ask "say \"hi\" and \\ bye"` parses to the question `say "hi" and \ bye` (Requirement 2).
  - `question ask "unclosed` returns `QUESTION_USAGE` (Requirement 3).
  - The existing case "parses approval options and preserves labels containing spaces" passes unchanged (Preserved behavior 1).
  - The existing `it.each` "rejects malformed command: %s" passes unchanged (Preserved behavior 2).
- `src/memory/command.test.ts`, pure, with no temporary directory:
  - Each of the seven forms parses to its result: the run result for `record`, `search`, `get`, `update`, and `remove`, the list result for `list`, and the open result for `open` (Requirements 4 and 6).
  - Options after the store id in any order give the same argument object (Requirements 5 and 8).
  - `memory open ABC` returns an open result carrying `ABC` unchanged, which pins that the parser does not check the id (Requirement 5).
  - `\"` inside quoted content unescapes as it does for `question` (Requirement 4).
  - `--title ""` gives a title key whose value is the empty string (Requirement 11).
  - Each malformed case returns `{ error: MEMORY_USAGE }`, and `MEMORY_USAGE` equals the seven-line text of Requirement 10 verbatim (Requirement 10). The cases are: no action word, `memory bogus`, an unknown flag such as `--color`, a flag with no value at the end of the line, `record` with no content, an extra positional, `get` with `-1`, `1.5`, and `abc`, `--no-refs` with `--ref`, `memory list x`, an unclosed quote, a first word that is not `memory`, and empty input.
  - `memory get <id> 1 --title x` and `memory record <id> --limit 5 "x"` each return usage, because the option is outside the form's list (Requirement 8).
  - A second `--title` and a second `--no-refs` each return usage, while two `--ref` options are valid (Requirement 9).
  - `memory get <id> 0` passes the number 0 (Requirement 7).
  - The content `""` on `record`, and `--content ""` on `update`, pass through as the empty string and are not refused by the parser (Requirement 12).
  - `memory update <id> 3` is a valid parse with no field key (Requirement 13).
  - `--limit 5` gives 5, `--limit 0` gives 0, and `--limit abc`, `--limit 1.5`, and `--limit -1` each give `NaN` (Requirement 14).
  - `--no-refs` on `update` gives `refs` as an empty list (Requirement 15).
  - `isMemoryCommandLine` is true for `memory record`, `memory search`, `memory get`, `memory update`, `memory remove`, and `MEMORY LIST`, and false for `memory open <id>` and `memory bogus` (Requirement 16).
  - `MEMORY_PRIMER` has six fenced `janissary` lines, one for each of the six forms, and no fenced block names `memory open` (Requirement 17). The test follows the `QUESTION_PRIMER` test named in Existing functionality 6.

## Out of scope

- Running any parsed request, printing its result, and the `sql file` dispatch for `memory open` (subplans 18 and 19).
- The validator's checks and approved texts (subplan 5), and every store access (subplans 3, 4, 6, and 7).
- The ACP vocabulary entries, the tool table's entry, and the default grants (subplan 20).
- Any change to the question command's behavior beyond its import of `quotedWords`.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes at this subplan's commit.
2. Reading check. Open `src/command/quoted-words.ts` and compare its body with the old `words` body in `git show HEAD:src/question-command.ts`. They must match except for the name. Open `src/memory/command.ts` and `src/memory/command-args.ts` and confirm that their only imports are `../command/quoted-words.js` and `../acp/command-example.js`, with no `node:` module, no store module, and no file helper. A failure looks like a changed quote rule, or an import that reads the filesystem.
3. Concrete end-to-end check. In a Janissary tab, type `question ask "say \"hi\" and \\ bye"`. The question panel should show the question `say "hi" and \ bye`. A failure looks like the usage text, which means the quoted text was read as unclosed, or a panel that shows the backslashes or splits the question at its spaces.
