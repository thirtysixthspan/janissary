# docs(agent-lint): document agent-lint usage and rules in its README

**Complexity: 2/10** — documentation only, 10 requirements, 1 scenario, no production lines (p=3.52)

## Goal

Write `agent-lint/README.md` from `./product/plans/complete/agent-lint.md`, covering source requirement 35 ("add a readme that explain how to use the linter and enumerates and explains the available rules"), so a reader who finds the self-contained package can install, build and run it without reading its source. This subplan depends on agent-lint-6-repository-wiring.md, because the README documents the root `npm run lint:agents` command and the root config that wiring delivers, and it enumerates the rule exactly as agent-lint-5-broken-relative-link-rule.md implements it. Every behavior the README states is taken from the landed deliverables of agent-lint-1-scaffold-package.md, agent-lint-2-config-and-files.md, agent-lint-3-engine-cli.md, agent-lint-5-broken-relative-link-rule.md and agent-lint-6-repository-wiring.md; this subplan defines no new behavior.

## Requirements

1. The README opens with one sentence on what agent-lint does and why to run it, then the smallest working example, verbatim, from the repository root: `npm ci --prefix agent-lint`, then `npm run lint:agents`, expecting no output and exit code 0. It then documents the standalone path for the package used on its own — `npm ci` and `npm run build` inside `agent-lint/`, then `node dist/cli.js` with the optional `--config` argument — and the package's own scripts `build`, `typecheck`, `test` and `lint`, one line each (source requirements 1 and 35).
2. The README documents the `--config` argument: the only option; its default is `agent-lint.config.json` in the current working directory; `--config <path>` reads that file instead; `--config` without a path, any other flag, and any positional argument are config errors whose `message` names the bad argument. The `files` and `ignores` globs, destinations starting with `/`, and every reported `file` path resolve against the config file's directory (source requirements 3, 4 and 35).
3. The README documents every `agent-lint.config.json` key: `files`, a required list of glob patterns naming the files to lint, with a file matched by more than one pattern linted once and results in sorted order; `ignores`, an optional list of glob patterns whose matches are removed; and `rules`, mapping a rule id to `"error"`, `"warn"` or `"off"`, where only `"error"` and `"warn"` run the rule, `"off"` never runs it, and each violation carries its rule's configured severity (source requirements 5, 7 and 35).
4. The README documents the stdout format: each violation is written as it is found, before the next file is read, as one NDJSON JSON object per line with exactly the fields `ruleId`, `explanation`, `file`, `line`, `column`, `severity` and `message` in that order, where `file` is relative to the config file's directory with `/` separators and `line` and `column` are 1-based, pointing at the opening `[` of the link, image or reference definition; nothing else is written to stdout — no summary line, no array brackets, no banner. It shows one example violation line verbatim (source requirements 11, 12, 13 and 35).
5. The README documents the stderr format: a config error or internal failure is one JSON object on one line with the fields `error` (`"config"` or `"internal"`) and `message`, with one example; and when a matched file cannot be read, an `internal` error naming the file and the system error code is written, no further files are linted, and violations already written stay written (source requirements 14, 15 and 35).
6. The README documents the exit codes: 0 when no error-severity violation was found, including warnings-only runs; 1 when at least one error-severity violation was found; 2 on a config error or internal failure (source requirements 16 and 35).
7. The README lists every available rule — exactly one in this release, `broken-relative-link` — with its id and its explanation copied verbatim from the rule module `agent-lint/src/rules/broken-relative-link.ts`, where the settled explanation text is exactly `A relative Markdown link must point at a file or directory that exists.` (source requirements 18, 19 and 35).
8. For `broken-relative-link`, the README's does-report list states: an inline link, image or `[label]: destination` reference definition whose relative destination names no existing file or directory is a violation; a destination that exists as a directory, with or without a trailing slash, is valid; letter case is checked exactly on every platform, including case-insensitive filesystems; a leading `/` resolves from the config file's directory and any other relative destination resolves against the containing file's directory; a `?query` or `#fragment` is stripped before the existence check and the fragment itself is not validated; a percent-encoded destination is checked as its decoded path, falling back to the raw path when decoding fails; and the two message shapes verbatim — `Link target not found: <target>` for a missing destination, with `<target>` exactly as written, and `Link target not found: <target> (case differs from <on-disk>)` for a case-only mismatch, with each mismatched segment rewritten in the case found on disk (source requirements 4, 18, 20, 21, 24, 25 and 26).
9. For `broken-relative-link`, the README's does-not-report list states: destinations with a URI scheme of 2–32 characters starting with a letter (such as `https:` or `mailto:`), destinations starting with `//`, and destinations starting with `#` — including the `[//]: #` comment idiom — are never reported; a destination containing a `<...>`, `{{...}}` or `${...}` placeholder is never reported; links inside fenced code blocks and inline code spans are never reported, while a link whose text is a code span is still checked, links inside indented code blocks and HTML blocks are still checked, and paths in prose or backticks are not checked (source requirements 22, 23 and 24).
10. The README lists the sources for the `broken-relative-link` rule from its catalogue entry, reproducing that entry's `Sources` list grouped by tool with every URL verbatim (source requirement 35; Existing functionality 1 below).

## Design decisions

- The rule's explanation in the README is copied verbatim from the landed rule module delivered by agent-lint-5-broken-relative-link-rule.md, so the documentation cannot drift from the emitted `explanation` field. The landed module is the authority: requirement 7 pins the expected text from source requirement 19 so drift is caught by string comparison, and Verification compares the README against the module, not against this plan.
- The README opens with the smallest working example (install, build, run from the repository root) before any reference detail, matching `ai/guidelines/developer-documentation.md:17` "Show verbatim install and run commands in the smallest working example before design discussion". After the example its sections run in this order: standalone use and the package's own scripts, `--config`, configuration keys, output format, exit codes, rules, sources.
- The rule sources in the README are the catalogue entry's `Sources` list reproduced as grouped by tool with URLs verbatim, not a paraphrase and not the design sources cited in the source plan's design decisions, so a reader can check each source against `research/lint-rules.md`.

## Preserved behavior

None found. This subplan adds documentation only and changes no behavior.

## Assumptions

1. The rule catalogue entry is the source for the README's rule sources: `research/lint-rules.md:149` "`### Broken relative link target`".

## Existing functionality

1. `research/lint-rules.md:149` "`### Broken relative link target`" is the catalogue entry for the rule, and its `Sources` list at `research/lint-rules.md:153` "`- **Sources:**`" is reproduced in the README per requirement 10.
2. `ai/guidelines/developer-documentation.md:17` "Show verbatim install and run commands in the smallest working example before design discussion" is the house guidance for the README's opening structure in requirement 1 and the second design decision.
3. The landed deliverables are the authorities the README documents: the rule module `agent-lint/src/rules/broken-relative-link.ts` and its tests from agent-lint-5-broken-relative-link-rule.md for requirements 7 to 9, the engine and CLI behavior from agent-lint-3-engine-cli.md and agent-lint-2-config-and-files.md for requirements 2 to 6, and the package scripts from agent-lint-1-scaffold-package.md plus the root scripts and root `agent-lint.config.json` from agent-lint-6-repository-wiring.md for requirements 1 to 3.

## Implementation steps

1. Write `agent-lint/README.md` with the opening sentence, the smallest example, and the standalone, `--config`, configuration, output and exit-code sections covering requirements 1 to 6, taking every command, default, field and code from the landed package and root wiring named in Existing functionality 3. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add the rule and sources sections covering requirements 7 to 10, copying the rule explanation verbatim from `agent-lint/src/rules/broken-relative-link.ts` and the `Sources` list verbatim from `research/lint-rules.md:153`. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **README.** The README itself is the only surface this subplan adds. Its section order is decided above: opening sentence and smallest example first, then standalone use, `--config`, configuration keys, output format, exit codes, rules and sources, with the does-report and does-not-report lists in requirements 8 and 9 as the rule section's two parts. It has no interactive states; the one example violation line in requirement 4 and the one example error line in requirement 5 are shown as observable output transcripts.

## Tests

Documentation-only change: no automated tests are added. Verify by reading the README against the rule module, the landed engine and wiring, and the catalogue entry, per the Verification section; a missing or wrong claim in any of requirements 1 to 10 is the failure this reading catches.

## Out of scope

- Any change to the linter's behavior, config format or root wiring.
- Every catalogue rule other than `broken-relative-link`; fragment or anchor validation; paths in prose or backticks.
- Enumerating every config-error message: the README documents the config keys, the `--config` argument errors, the stderr shape and the exit codes, not each message string.
- User or developer documentation pages under `documentation/` and the testing spec update, which agent-lint-6-repository-wiring.md owns; this README lives inside the package only.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes after each step.
2. Read `agent-lint/README.md` beside `agent-lint/src/rules/broken-relative-link.ts` and `agent-lint/src/rules/broken-relative-link.test.ts`: the explanation matches the module verbatim; every does-report and does-not-report claim in requirements 8 and 9 matches the module and its tests, including both message shapes; the sources match `research/lint-rules.md:153` grouped by tool with every URL. An omitted skip kind, a paraphrased explanation or message, or a missing or altered source URL shows the edit is incomplete.
3. Read the README's `--config`, configuration, output and exit-code sections beside the landed engine from agent-lint-3-engine-cli.md and agent-lint-2-config-and-files.md and the package and root `package.json` scripts and root `agent-lint.config.json` from agent-lint-1-scaffold-package.md and agent-lint-6-repository-wiring.md: every command is verbatim, the default config path, every key, every output field with its meaning, the streaming and unreadable-file behavior, and every exit code match. A key, field or exit code missing from the README, or a command differing from the scripts, shows the edit is incomplete.
4. Follow the README's smallest example from a clean state (`npm ci --prefix agent-lint`, then `npm run lint:agents` from the root): it prints nothing and exits 0. Any stdout line, any stderr line, or a nonzero exit shows the example as documented does not work.
