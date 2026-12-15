# Code guidelines

## File size

Keep JavaScript and TypeScript files at or under **200 lines of code**, excluding blank lines and comments. Tests and files under `scripts/` are exempt. The [ESLint `max-lines` rule](../../eslint.config.mjs) enforces the limit and names the patterns it exempts. Raw line count is an early warning.

If a file exceeds the limit, extract a cohesive piece into a new, focused module and import it back. Extraction is the required remedy. Compacting code, removing comments, and deleting spacing are forbidden ways to meet the limit.

## Modularization

Give each file one responsibility. Group related logic by feature in small, focused modules. Follow [Imports and barrel files](imports-and-barrel-files.md) when moving a symbol.

## Linting Rules

Before writing code, review [`eslint.config.mjs`](../../eslint.config.mjs) to understand the linting rules that apply. Write code on the first pass that conforms to these rules to avoid rework.

