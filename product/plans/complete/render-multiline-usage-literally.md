# Render every line of a multi-line usage reply literally

**Complexity: 3/10** — ~6 added lines in 1 production file, 5 requirements and 8 test scenarios, no new modules (p=4.37).

## Goal

Show the complete shared usage text, including the `question pick` grammar line and every angle-bracket placeholder, in the issuing terminal when a human types a malformed `question` command on a shell tab's command line. The server already returns the right four-line string; the client mangles it into HTML before it reaches the terminal.

## Requirements

1. A multi-line reply whose first line contains `Usage: ` and whose later lines are indented continuation lines has its unescaped `<` and `>` escaped on **every** line before Markdown parsing, from the text "escape angle brackets and bracket/link syntax on every line of a usage block".
2. All four lines of `QUESTION_USAGE` reach the terminal verbatim, so "Each prints the full shared usage text including the `question pick` line and opens no panel" holds for the visible text as well as the server string.
3. The literal line `question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...` survives rendering with its `<question>`, `<n>`, `<label>`, and `<text>` placeholders visible, from the regression assertion named in the entry's Proposal.
4. The bracketed option fragments `[<option>]`, `[--default <label>]`, and `[--description <text>]` stay as literal text and do not become links or disappear.
5. A single-line usage reply, a usage reply with a leading newline or a prefix before `Usage: `, and a non-usage Markdown reply keep their current rendering, because the entry says the fix stays scoped to the usage path.

## Design decisions

- The defect is in `literalUsage` (Assumption 2): its regex matches only one line, so `QUESTION_USAGE` takes the ordinary Markdown path and marked/DOMPurify read `<question>`, `<n>`, `<label>`, and `<text>` as HTML, dropping whole spans of text and with them the `question pick` line. Extend that same function to recognize a multi-line usage block instead of adding a second renderer.
- Detect the block as a first line containing `Usage: ` followed by zero or more continuation lines that begin with whitespace; escape unescaped `<` and `>` from `Usage: ` onward across all of them. This preserves the existing prefix handling and the `(?<!\\)` guard that avoids double-escaping placeholders already escaped by another producer (Assumption 5).
- Bracket syntax needs no extra escaping. A scratch run of the real `marked` + `DOMPurify` pipeline with all angle brackets escaped produced all four lines intact, including every `[...]` fragment, so adding bracket escaping would be unnecessary churn.
- `insertMarkdownBlock` already renders whatever `renderMarkdown` returns into the top-layer decoration (Assumption 3). Fixing `renderMarkdown` therefore fixes the issuing terminal without touching the block writer, the xterm marker math, or the server.
- `QUESTION_USAGE` and the parser stay unchanged (Assumption 1): the server-side string is correct and only the client display is broken.

## Preserved behavior

1. Single-line usage replies render their placeholders as visible text and must not start dropping them as HTML; `web/src/shared/transcript/markdown.test.ts` "renders a single-line usage reply with its placeholders literal".
2. A usage reply with a leading newline renders its placeholder literally and must not change the surrounding whitespace handling; `web/src/shared/transcript/markdown.test.ts` "renders a usage reply with a leading newline with its placeholders literal".
3. A prefixed usage reply keeps its prefix and literal placeholder and must not escape the prefix or drop the placeholder; `web/src/shared/transcript/markdown.test.ts` "renders a prefixed usage reply with its placeholders literal".
4. Raw HTML outside a usage reply stays HTML and must not be turned into literal text; `web/src/shared/transcript/markdown.test.ts` "leaves raw HTML outside a usage reply alone".
5. A single-line Markdown reply still renders as Markdown and must not be forced onto the literal path; `web/src/shared/transcript/markdown.test.ts` "leaves a single-line Markdown reply on the Markdown path".
6. A usage error written by the shell block writer still shows its placeholders and must not lose them in the decoration; `web/src/plugins/shell/markdown-block.test.ts` "draws the placeholders of a usage error as visible text".

## Assumptions

1. `src/question-command.ts:8` defines `export const QUESTION_USAGE = [...].join('\n')` with four lines, the last being the `question pick` grammar; it is already correct and is not edited.
2. `web/src/shared/transcript/markdown.ts:7` uses `/^(\s*)([^\n]*Usage: [^\n]*)(\s*)$/`, which cannot match a four-line reply, so `literalUsage` returns the text untouched.
3. `web/src/plugins/shell/markdown-block.ts:57` calls `renderMarkdown(markdown)` and writes the resulting HTML into an xterm top-layer decoration; it does no escaping of its own.
4. `web/tsconfig.json:14` maps `@shared/*` to `../src/*`, so a web test can import the real `QUESTION_USAGE` rather than retyping it.
5. The existing escape step at `web/src/shared/transcript/markdown.ts:12` uses `(?<!\\)[<>]` so already-escaped brackets are left alone; that guard is reused.
6. A scratch run of `marked.parse` with `{ gfm: true, breaks: true, async: false }` followed by `DOMPurify.sanitize` on `QUESTION_USAGE` with every `<`/`>` escaped kept all four lines and all `[...]` fragments intact.

## Existing functionality

1. `web/src/shared/transcript/markdown.ts:17` exports `renderMarkdown`, the single entry point the shell uses to turn a reply into sanitized HTML.
2. `web/src/shared/transcript/markdown.ts:6` defines `literalUsage`, the hook that already protects single-line usage text from the sanitizer.
3. `web/src/plugins/shell/markdown-block.ts:54` defines `insertMarkdownBlock`, which places that HTML into the issuing tab's terminal decoration.
4. `src/question-command.ts:8` exports `QUESTION_USAGE`, the four-line string the command returns for every malformed question command.
5. `web/src/shared/transcript/markdown.test.ts:12` provides `withRealParse`, which points the module-level `marked` mock at the real parser so the sanitize pipeline can be exercised in tests.
6. `web/src/plugins/shell/markdown-block.test.ts:28` provides `fakeTerminal`, used to drive a rendered reply through the block writer in tests.

## Implementation steps

Land one checkpoint. Its build command, and the check that proves it green, is `$janissary/scripts/run.mjs check-diff`.

**Checkpoint — make `literalUsage` span a whole usage block.** In `web/src/shared/transcript/markdown.ts`, replace the single-line regex in `literalUsage` with line-based detection: split the reply on `\n`, find the line containing `Usage: `, require every earlier line to be blank and every later line to be blank or indented, then apply the existing angle-bracket escape from `Usage: ` on that line and across every continuation line before rejoining. A single regex with nested quantifiers is rejected by the `security/detect-unsafe-regex` lint rule, so the line scan is the safe equivalent. Keep the `(?<!\\)` guard unchanged, keep the function pure, and update its comment to say a usage reply may span lines. `renderMarkdown` and `insertMarkdownBlock` keep their current signatures and call sites, so no contract changes anywhere. The file stays well under the 200-line `max-lines` cap. No new module, no wire type, no CSS.

## UI design

1. The only surface that changes is the issuing shell tab's terminal reply decoration: a malformed `question pick` shows four readable lines instead of a truncated, placeholder-stripped fragment.
2. The four lines keep the spacing of `QUESTION_USAGE` (seven leading spaces on the continuation lines) and the reply stays in the same top-layer decoration with the same row reservation and positioning.
3. No question panel opens for a malformed command; panel behavior, focus, and keyboard navigation are untouched.

## Tests

- `web/src/shared/transcript/markdown.test.ts` (requirement 3): import `QUESTION_USAGE` from `@shared/question-command`, render it with `renderMarkdown`, read it through a DOM host's `textContent`, and assert the full literal `question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...` line is present alongside the other three usage lines and their angle-bracket placeholders. Follow the existing `withRealParse` + DOM host pattern.
- `web/src/plugins/shell/markdown-block.test.ts` (requirement 2): obtain the error for a malformed pick command from `parseQuestionCommand('question pick "Q" --foo a')`, pass it through `insertMarkdownBlock` with `fakeTerminal`, render the decoration, and assert its `textContent` contains that pick line. Mirror the existing "draws the placeholders of a usage error as visible text" case.
- Keep every existing test in both files passing unchanged; requirements 4 and 5 are pinned by the preserved-behavior entries and the existing single-line usage and Markdown tests.

## Out of scope

- Changing `QUESTION_USAGE`, `QUESTION_PRIMER`, or any parser behavior in `src/question-command.ts`.
- Changing `insertMarkdownBlock`, xterm decoration placement, or the `reserveRow` logic in `web/src/plugins/shell/markdown-block.ts`.
- Adding bracket/link escaping, a new renderer, or a new configuration flag.
- Editing user or developer documentation, help pages, or any spec beyond the one accurate statement noted in Verification.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the affected `client` tests pass.

Then, in a running app: type `question pick "Q" --foo a` on a shell tab's command line. No panel opens, and the terminal shows all four usage lines with every `<...>` placeholder visible, ending with `question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...`. The same should hold for `question pick "Q" --max 2 --max 3 a b`. A failure looks like the old output: `Usage: question ask ""` plus `question approve ""` and a truncated `question choose` line, with the pick line missing.
