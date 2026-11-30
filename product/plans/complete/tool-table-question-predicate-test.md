# Make the tool-table question predicate test exercise the production predicate

**Complexity: 2/10** — no production lines or files change, so the score comes from six requirements and five test scenarios in a single test file (p=3.61)

## Goal

The test "recognizes a question batch line in the command-line predicate" in `src/acp/tool-table.test.ts` never reaches the production code it names. The file replaces `../question-command.js` with a mock whose `isQuestionCommandLine` carries its own `question ask` and `question batch` branches, so the test asserts that branch. If `isQuestionCommandLine` in `src/question-command.ts` dropped the batch form, this test would stay green and a batch typed in a tool block could stop being recognized with no failing test in this file. This plan points the question entry of the tool table at the real predicate, so the test fails when the production predicate is wrong.

## Requirements

1. The question entry's `isCommandLine` in the tool table is the production `isQuestionCommandLine` from `src/question-command.ts`, not a mock branch. The entry says "assert the batch line through the production isQuestionCommandLine from src/question-command.ts."
2. A `question batch` line with its arguments, `question batch --id env --header Env choose "Deploy where?" staging prod`, is recognized as a command line by the question entry.
3. A bare `question batch` line with no arguments is recognized as a command line by the question entry.
4. Prose that does not start with a question command word, `Batches are useful.`, is not recognized as a command line by the question entry.
5. A word that only begins with the batch form, `question batches are useful`, is not recognized as a command line by the question entry.
6. Dropping the batch form from the production predicate in `src/question-command.ts` makes the batch test fail. The entry says "the test would fail on that regression."

## Design decisions

- Keep the test and rewrite it, instead of deleting it. The entry allows deletion when `src/question-command.test.ts` already asserts the same line, but that file tests the predicate directly and not the question entry's wiring in the tool table, which is what this test pins.
- Replace the mock's predicate with the real module through `importOriginal`, the partial-mock pattern `src/file-glob/walk.test.ts` already uses for `node:fs/promises`. The file keeps one stub, `QUESTION_PRIMER` set to the literal `'question primer text'`, because several tests in the file assert that literal. This follows from Assumption 2 and Assumption 3.
- Change only the mock factory and the one test. No other test in the file moves, so the rest of the file keeps its current assertions.

## Preserved behavior

1. The question entry still recognizes a `question ask` line in a reply and does not drop it as absent. Negative assertion: a reply whose only command line is `question ask x` must not come back as `absent`. Pinned by the test "returns the command line a tool recognizes" in `src/acp/tool-table.test.ts`.
2. Prose with no command line yields no command. Negative assertion: `here is the final answer` must not be extracted as a batch. Pinned by the test "returns null when no line is a command" in `src/acp/tool-table.test.ts`.
3. A question block inside a batch whose other blocks are owned must not be kept as a partial batch. Negative assertion: a batch with one unowned `question ask y` block must not come back as a batch of the owned blocks. Pinned by the test "turns the whole reply into a mistake when one block in a batch is unowned" in `src/acp/tool-table.test.ts`.

## Assumptions

1. The mock to replace is at `src/acp/tool-table.test.ts:7`, `vi.mock('../question-command.js', () => ({ isQuestionCommandLine: vi.fn((line: string) => line.startsWith('question ask') || line.startsWith('question batch')), ... }))`, so the table's question entry in tests runs the mock predicate and not the real one.
2. The production question entry is `src/acp/tool-table.ts:65`, `isCommandLine: (line) => isQuestionCommandLine(line)`, which imports from `'../question-command.js'` at `src/acp/tool-table.ts:2`. Replacing the mock therefore changes what the table's question entry runs.
3. Other tests in `src/acp/tool-table.test.ts` assert the literal `'question primer text'`, for example in the test "keeps the existing table order and appends the canonical allow-list" at `src/acp/tool-table.test.ts:42`, so the stub of `QUESTION_PRIMER` must stay.
4. The production predicate is `/^question\s+(ask|approve|choose|pick|batch)\b/i` at `src/question-command.ts:41`, `return /^question\s+(ask|approve|choose|pick|batch)\b/i.test(line);`. It accepts a bare `question batch`, accepts uppercase input through the `i` flag, and rejects `question batches` because `\b` does not match between `batch` and `e`.

## Existing functionality

1. Partial module mock with the real module spread in: `src/file-glob/walk.test.ts:9-12`, `vi.mock('node:fs/promises', async (importOriginal) => { const actual = await importOriginal<typeof FileSystemPromises>(); return { ...actual, readdir: vi.fn(actual.readdir) }; });`, with `import type * as FileSystemPromises from 'node:fs/promises';` at line 4.
2. The production predicate itself: `src/question-command.ts:40-42`, `export function isQuestionCommandLine(line: string): boolean`, which the table entry and `extractQuestionCommand` at `src/question-command.ts:44-46` both use.
3. The table's own question entry and its `match` on `nativeCommandTool(command) === 'question'`: `src/acp/tool-table.ts:61-68`.

## Implementation steps

1. In `src/acp/tool-table.test.ts`, replace the factory of `vi.mock('../question-command.js', ...)` at lines 7-10 with an async factory that calls `importOriginal<typeof QuestionCommand>()` and returns the spread of the actual module with `QUESTION_PRIMER: 'question primer text'`. Add `import type * as QuestionCommand from '../question-command.js';` beside the existing imports, following the `walk.test.ts` pattern. Drop the `isQuestionCommandLine` mock entry, so the predicate is the real one. This is a test file change, so `$janissary/scripts/run.mjs check-diff` is the build command for this step.
2. Rewrite the test at `src/acp/tool-table.test.ts:426-432`. Rename it to "recognizes a question batch line through the production command-line predicate" and keep the `tools.find` lookup by the `'question primer text'` primer. Assert the batch line with arguments, the bare `question batch` line, and the two negative cases from Requirements 4 and 5, using the table entry's `isCommandLine`. Keep the `Batches are useful.` negative case. Run `$janissary/scripts/run.mjs check-diff` after the step.
3. Detection check, run once and reverted. Temporarily remove `|batch` from the regex in `src/question-command.ts:41`, run `npx vitest run --project server src/acp/tool-table.test.ts`, and confirm the renamed batch test fails on its first batch assertion. Restore the regex, confirm `git diff -- src/question-command.ts` is empty, and run `$janissary/scripts/run.mjs check-diff` again.

## User interface

None. The change affects only the test code of the ACP tool table and makes no visible change.

## Tests

- `src/acp/tool-table.test.ts`, the renamed test at the `toolExtractor` describe block, covering Requirements 1 to 5 through the table's question entry. The four cases are the batch line with arguments, the bare batch line, `Batches are useful.`, and `question batches are useful`.
- The detection run in Implementation step 3 covers Requirement 6. It is performed by hand and not kept as a test, because a test that breaks the production predicate on purpose would be a permanent fixture of a broken state.
- The three preserved-behavior tests named above must keep passing unchanged.

## Out of scope

- Any change to `src/question-command.ts`, including its predicate, which stays as it is.
- Any change to `src/question-command.test.ts`.
- Deleting the batch test or moving it to the module's own test file.
- Other tests in `src/acp/tool-table.test.ts` and the other two backlog entries of this pull request, which are separate work.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.

Manual reading check: open `src/acp/tool-table.test.ts` lines 1-12 and confirm that the `../question-command.js` mock is an async factory calling `importOriginal`, that it sets `QUESTION_PRIMER` to `'question primer text'`, and that no `isQuestionCommandLine` mock entry remains. Then open the renamed test near line 426 and confirm it reads the question entry through `tools.find` and asserts the batch line with `toBe(true)`. A wrong state would show as a `vi.fn` or `line.startsWith` branch left in the factory.

Manual detection check: follow Implementation step 3. The renamed batch test must fail with the regex missing `batch`, and it must pass again after the regex is restored with `src/question-command.ts` unchanged in `git diff`.
