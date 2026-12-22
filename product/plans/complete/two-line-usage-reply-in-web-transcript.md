# Render a two-line usage reply with both lines and their placeholders literal in the web transcript

**Complexity: 2/10** — ~3 added lines in 1 file, 3 requirements, 3 scenarios (p=3.67)

## Goal

Bare `tts`, and any `tts <word>` that is neither `text` nor `file`, answers two unindented `Usage:` lines, but the web transcript shows only `Usage: tts text`. The transcript's literal-usage escape fires only when every line after the first `Usage:` line is blank or indented, so this reply falls through to Markdown, and the sanitizer drops everything from the first `<text>` placeholder on. Bare `web` answers the same two-line shape and is mangled the same way. Widening the escape to accept a later line that itself starts with `Usage: ` makes the web transcript show both full usage lines, as the server sends them and as `help tts` promises, without moving any other reply off the Markdown path.

## Requirements

1. The web transcript renders `TTS_USAGE` with both lines visible, `Usage: tts text <text> …` and `Usage: tts file <path> …`, each with its `<text>`, `<path>`, `<name>`, and `<id>` placeholders as literal text. From the entry: "renders `TTS_USAGE` … and asserts both `Usage: tts text <text> …` and `Usage: tts file <path> …` appear with `<text>`, `<path>`, `<name>`, and `<id>` as text".
2. The web transcript renders the joined `WEB_USAGE` reply with both the `web search` and `web fetch` usage lines visible and their placeholders literal. From the entry: "one for the joined `WEB_USAGE` shape from `src/web/command-line.ts`".
3. A reply whose first line is a `Usage:` line and whose later unindented line does not start with `Usage: ` stays on the Markdown path. From the entry: "one that a second unindented line not starting with `Usage: ` still leaves the reply on the Markdown path".

## Design decisions

- Change only the continuation test in `literalUsage`: a line after the first `Usage:` line qualifies when it is empty, starts with a space or tab, or starts with `Usage: `. The entry's Proposal names exactly this widening.
- Keep the escaping loop as it is. A later line is escaped from its start, which for a line beginning `Usage: ` is the same as escaping from its `Usage: ` onward, so no second escaping rule is needed.
- A later line must start with `Usage: `, not merely contain it, so a prose line that mentions a usage mid-sentence keeps a multi-line Markdown reply on the Markdown path ([Assumption 1](#assumptions)).
- Update the comment above `literalUsage` to name the stacked `Usage:` lines shape alongside the indented `question` continuation, keeping it at three lines so later line numbers do not shift.

## Preserved behavior

1. A single-line usage reply keeps its placeholders literal; the regression would be `FILE_READ_USAGE` losing a placeholder. Pinned by "renders a single-line usage reply with its placeholders literal".
2. The indented multi-line `question` usage keeps every continuation line and placeholder; the regression would be a dropped `question pick` line. Pinned by "renders the full multi-line question usage with its pick line and placeholders literal".
3. A usage reply after a prefix keeps the prefix untouched and its placeholders literal; the regression would be `[on ]` in `shell --bogus`. Pinned by "renders a prefixed usage reply with its placeholders literal".
4. A leading newline before a usage reply is tolerated; the regression would be `<message>` dropped after a capture's leading newline. Pinned by "renders a usage reply with a leading newline with its placeholders literal".
5. Ordinary single-line Markdown still renders as Markdown; the regression would be bold or links shown as raw syntax. Pinned by "leaves a single-line Markdown reply on the Markdown path".
6. Raw HTML outside a usage reply is left to the sanitizer; the regression would be legitimate inline HTML escaped to text. Pinned by "leaves raw HTML outside a usage reply alone".
7. An unescaped placeholder sent straight to the sanitizer still drops its text, which is the reason the escape exists. Pinned by "renders a bare angle-bracket placeholder as raw HTML, dropping its text".

## Assumptions

1. Today a later line must be empty or indented: `web/src/shared/transcript/markdown.ts:11` `if (lines.slice(usageAt + 1).some((line) => line !== '' && !/^[ \t]/.test(line))) return text;`.
2. The escaping loop escapes every later line from column 0: `web/src/shared/transcript/markdown.ts:14` `const from = index === usageAt ? line.indexOf('Usage: ') : 0;`.
3. `TTS_USAGE` joins two unindented `Usage:` lines: `src/tts/command.ts:27` `` export const TTS_USAGE = `${TTS_TEXT_USAGE}\n${TTS_FILE_USAGE}`; ``.
4. `WEB_USAGE` has the same shape: `src/web/command-line.ts:13` `` export const WEB_USAGE = `${WEB_SEARCH_USAGE}\n${WEB_FETCH_USAGE}`; ``.
5. The client vitest project resolves runtime `@shared/*` imports to `src/`: `vitest.config.ts:73` `resolve: { alias: { '@shared': fileURLToPath(new URL('src', import.meta.url)) } }`, and both usage modules import only pure siblings (`src/tts/command.ts:1` `flagValue`, `src/web/search/command.ts:1` `positiveInteger`).

## Existing functionality

1. `literalUsage` already escapes a multi-line usage reply's continuation lines: `web/src/shared/transcript/markdown.ts:7` `function literalUsage(text: string): string`. The fix widens its gate and reuses its loop.
2. The renderer tests already render a real usage constant through the real `marked` pipeline: `web/src/shared/transcript/markdown.test.ts` "renders the full multi-line question usage with its pick line and placeholders literal" with `withRealParse` and `QUESTION_USAGE`. The new cases follow that shape.

## Implementation steps

1. In `web/src/shared/transcript/markdown.ts`, widen the continuation test in `literalUsage` so a later line that starts with `Usage: ` also qualifies, and reword the comment above the function to mention stacked `Usage:` lines such as `tts` and `web`, keeping it three lines. Build: `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/shared/transcript/markdown.test.ts`, add the three cases from Tests beside the multi-line question usage case, importing `TTS_USAGE` from `@shared/tts/command` and `WEB_USAGE` from `@shared/web/command-line`. Build: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/application-commands.md`, update the usage-rendering paragraph so it says a reply whose later lines are blank, indented continuations, or further `Usage: ` lines keeps its placeholders literal, and that any other multi-line reply renders as Markdown.

Observable result: bare `tts` in a web shell tab shows

```
Usage: tts text <text> [--provider <name>] [--model <id>] [--voice-name <name> | --voice-id <id>] [--format wav|mp3] [--output <path>] [--play]
Usage: tts file <path> [--provider <name>] [--model <id>] [--voice-name <name> | --voice-id <id>] [--format wav|mp3] [--output <path>] [--play]
```

instead of `Usage: tts text`.

## Tests

All in `web/src/shared/transcript/markdown.test.ts` (vitest project `client`):

1. "renders the two-line tts usage with both lines and their placeholders literal" renders `TTS_USAGE` and asserts the visible text contains both full usage lines with `<text>`, `<path>`, `<name>`, and `<id>` (Requirement 1). Against the old gate the text stops at `Usage: tts text `.
2. "renders the joined web usage with both lines and their placeholders literal" renders `WEB_USAGE` and asserts the visible text contains `WEB_SEARCH_USAGE`'s and `WEB_FETCH_USAGE`'s lines in full (Requirement 2).
3. "leaves a usage line followed by an unindented prose line on the Markdown path" renders `Usage: demo <arg>` followed by a `**Bold** follow-up.` line and asserts the HTML has a `<strong` element (Requirement 3).

## Out of scope

- Changing `TTS_USAGE` or `WEB_USAGE` on the server; the strings are correct.
- Recapturing `product/screenshots/2674/tts-command-output.png`; the caller forbids it, so the pull request caption says the image predates the fix.
- Treating a later line that contains `Usage: ` mid-line as command text.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; the three new cases and every Preserved behavior test must pass. Manual check: in a web shell tab, type bare `tts`; expect both usage lines above in full with every `<…>` placeholder visible. A visible failure is a reply that ends at `Usage: tts text` or loses `<path>`. Type bare `web` and expect both the `web search` and `web fetch` lines in full.
