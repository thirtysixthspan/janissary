# Correct the memory spec's Command section on where options may sit

**Complexity: 1/10** — one sentence of spec prose, no production code, no scenarios (p=2.71)

## Goal

The Command section of the agent memory spec says `record` and `search` take their content or query "as the last word". The option reader accepts `--title`, `--ref`, and `--limit` before or after the content or query, and its tests pin that order, so the spec describes a stricter grammar than the one that ships. A reader who writes the options after the content assumes the line will be refused, and a later change that enforces the spec's wording could reject lines the parser tests deliberately accept. The goal is to make the sentence match the parser.

## Requirements

1. The Command section's first paragraph in `product/specs/agent-memory.md` no longer says the content or query is the last word.
2. The paragraph says the content or query is the one word that is not an option or an option's value.
3. The paragraph says options may come before or after the content or query.
4. The paragraph says a bare `--` makes the single word after it the content or query, even when it starts with two hyphens, and that no option may follow the bare `--`.

## Design decisions

- The reworded sentence keeps the existing mention that `--title`, `--ref`, and `--limit` take a value, so the paragraph still names the options.
- The fourth requirement adds the limit that no option follows a bare `--`, because the reader treats everything after `--` as the content, and `memory record <id> -- "a" --title T` is refused by the parser tests. Saying only that options may follow the content would be wrong for the terminator form.
- The usage text and primer keep their options-first forms, which are a convention and not a rule, so no code or usage text changes.

## Preserved behavior

1. The option reader collects options and one positional in any order and refuses a second positional. It must not start refusing a record whose `--ref` and `--title` follow the content. Pinned by the existing test in `src/memory/command.test.ts` that parses `memory record <id> "x" --ref a --title T --ref b`.
2. A bare `--` makes the next word literal content and refuses a trailing option. It must not accept `memory record <id> -- "a" --title T`. Pinned by the existing refusal table in `src/memory/command.test.ts`.
3. The `memory` runner forms and their usage text are unchanged. They must not move the options. Pinned by the existing tests in `src/commands/memory.test.ts`.

## Assumptions

1. The reader treats every token that is not an option or an option's value as a positional: `src/memory/command-args.ts:66` `read.positionals.push(token)`.
2. A bare `--` on a record or search makes everything after it positional, and the form is refused unless that leaves exactly one word: `src/memory/command-args.ts:56` `read.positionals.push(...tail)` and `src/memory/command-args.ts:138` `read.positionals.length !== POSITIONALS[action]`.

## Existing functionality

1. The option reader that fixes the grammar the spec must describe: `src/memory/command-args.ts:70` `readOptions`.
2. The command tests that pin options after the content and the refused trailing option: `src/memory/command.test.ts:29`, `src/memory/command.test.ts:100`.

## Implementation steps

Reword the first paragraph of the Command section in `product/specs/agent-memory.md`, replacing the clause that says `record` and `search` take their content or query as the last word with wording that meets the four requirements, and leave the rest of the paragraph and the file unchanged. Remove the resolved entry from `product/backlog/pull-request.md`, restoring its comment-and-heading skeleton. No help page describes the `memory` command, so none changes. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. The change is spec prose.

## Tests

The plan changes no application behavior and introduces no code, so no tests are added. `src/memory/command.test.ts` and `src/commands/memory.test.ts` already pin the grammar and must keep passing untouched.

## Out of scope

- Any change to `src/memory/command-args.ts`, `src/memory/command.ts`, or the usage text.
- Later subplans that deliver `memory list`, `memory open`, the ACP vocabulary, and the agent guidance and spec.
- User and developer documentation under `documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the Command section of `product/specs/agent-memory.md` beside `src/memory/command-args.ts` and the refusal and acceptance lists in `src/memory/command.test.ts`: the section should say options may come before or after the content or query, that the content or query is the one word that is not an option or a value, and that a bare `--` makes the single word after it the content with no option allowed after it. Any remaining "last word" claim, or wording that implies an option may follow the bare `--`, shows the change was not made correctly.
