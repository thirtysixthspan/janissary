# fix(agent-lint): skip a list of file extensions in the script check

**Complexity: 3/10** — ~8 added lines, 1 file, 5 requirements, ~12 test scenarios (p=4.58)

## Goal

Stop `missing-script-reference` from reporting text that only lists file extensions. "Filter to files with .mjs/.sh extensions" gives `Script not found: .mjs/.sh`, because the slash makes the list look like a path. The rule checks exactly these two extensions by default, so the phrase is the natural way to describe what it covers, and the finding blocks the lint.

## Requirements

1. A run made only of extensions reports nothing in plain text, in a code span, in a fence, and at the end of quoted text, whatever the order of the extensions. Entry text: "The text names no script".
2. An extension the rule doesn't check can stand in the list before a checked one, as in `.js/.mjs`. Entry text: "a run made only of extensions".
3. A list that ends in a configured extension reports nothing, including one with two parts such as `.d.ts`. Spec text: "A path is checked when it ends in one of the configured extensions".
4. A path with any part that isn't an extension is still reported, as in `missing/.sh`, `./.sh`, `.config/x.sh`, and `.config/.setup.sh`. Rule's plan: "A path ending in a checked extension that names no existing regular file".
5. A missing path on the same line as a list is still reported at its own column. Spec text: "reported once per occurrence, in text order, at its first character".

## Design decisions

- The check lives in the rule and not in the shared path extractor, because the Markdown rules use the extractor too and their behavior must not change.
- A list is a token whose last part is exactly a checked extension and whose other parts each have the shape the `extensions` option accepts. The exact match on the last part keeps a hidden script such as `.config/.setup.sh` checked.
- The check runs on the token before the reading of quoted or escaped spaces, so a list that ends a quoted phrase is skipped like any other.
- A hidden folder followed by a bare extension, such as `.config/.sh`, looks the same as a list and is skipped. A script with no name before its extension isn't a realistic loss.

## Preserved behavior

1. Every missing path in prose is reported. A named script must never be dropped with the lists. Pinned by "exits 1 and reports missing paths in prose with the seven NDJSON fields" in `agent-lint/src/rules/missing-script-reference/rule.test.ts`.
2. A path with several endings, such as `a/x.sh.mjs`, is reported in full. It must never be read as a list. Pinned by "reports the full missing reference for two default endings" in the same file.
3. A script path inside quoted text is read on its own when another script path comes before it. Pinned by "reports only the last word of quotes that start with a script" in the same file.

## Assumptions

1. A token always ends in a checked extension and holds a `/`: `agent-lint/src/markdown/referenced-paths.ts:98`, `!token.includes('/')`.
2. All path tokens of the rule pass through one function: `agent-lint/src/rules/missing-script-reference/rule.ts:99`, `function pathReference`.

## Existing functionality

1. The shape of an extension: `agent-lint/src/rules/missing-script-reference/rule.ts:20`, `function isExtension`. Reuse it for the parts before the last one.

## Implementation steps

Every step uses `$janissary/scripts/run.mjs check-diff` as its build command. The root checks exclude agent-lint, so each step also runs the package's own `test`, `typecheck` and `lint` scripts.

1. **Skip the lists.** In `rule.ts`, add a predicate that takes a token and the checked extensions, and return no reference from `pathReference` when it holds. The tests land in the same step.
2. **Update the docs.** Describe the behavior in `product/specs/agent-lint.md` and `agent-lint/README.md`.

## Tests

`agent-lint/src/rules/missing-script-reference/rule.test.ts`:

- A list in plain text, at the end of a sentence, in a span, in reverse order in a fence, and at the end of a quoted phrase reports nothing (1).
- A list that starts with an unchecked extension reports nothing (2).
- With `.ts` and `.d.ts` configured, `.ts/.d.ts` reports nothing and a missing path on the next line is reported (3).
- `missing/.sh`, `./.sh`, `.config/x.sh` and `.config/.setup.sh` are each reported (4).
- A missing path after a list on one line is the only finding (5).

## Out of scope

- A name with alternative endings, such as `check-diff.mjs/.sh`.
- The other entries in the pull request backlog.

## Verification

- Run `$janissary/scripts/run.mjs check-diff`, then the agent-lint package's `test`, `typecheck` and `lint` scripts.
- Run `npm run lint:agents` from the repository root. It prints no findings and exits 0.
- Write "Filter to files with .mjs/.sh extensions, not missing/.sh." to `ai/script-check.md` and run `node agent-lint/dist/cli.js --file ai/script-check.md --rule missing-script-reference`. Only `missing/.sh` is reported. A finding for `.mjs/.sh`, or silence, means the fix is wrong. Delete the file afterwards.
