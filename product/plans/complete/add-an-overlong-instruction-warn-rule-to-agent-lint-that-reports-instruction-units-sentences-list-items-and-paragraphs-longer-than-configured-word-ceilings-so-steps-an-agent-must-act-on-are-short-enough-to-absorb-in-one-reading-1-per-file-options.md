# Overlong instruction 1 — thread configured rule options into per-file checks

**Complexity: 2/10** — 2 production lines across 2 files with 3 requirements and 2 scenarios (p=3.67).

Source plan: `./product/plans/complete/add-an-overlong-instruction-warn-rule-to-agent-lint-that-reports-instruction-units-sentences-list-items-and-paragraphs-longer-than-configured-word-ceilings-so-steps-an-agent-must-act-on-are-short-enough-to-absorb-in-one-reading.md`. Depends on: none.

## Goal

Let a per-file rule read its configured options. Today `Rule.check` receives only the file and the report callback, while `lintFiles` already holds each enabled rule's `options` record for the whole-run hook. Threading that record into the per-file call is the contract extension the `overlong-instruction` rule needs to read its three thresholds without becoming a `checkAll` rule, which would print its findings after every file instead of as each file is linted. Existing rules ignore the new argument, so their output is unchanged.

## Requirements

1. `Rule.check` in `agent-lint/src/rule.ts` gains an optional third parameter of type `RuleOptions` beside the existing `file` and `report` parameters. A rule that declares only two parameters still satisfies the type, so every existing rule compiles unchanged.
2. `lintFiles` in `agent-lint/src/lint.ts` passes the enabled entry's `options` record to `rule.check` in the per-file loop, the same record it already passes to `checkAll`. No runner change is needed because `EnabledRule` already carries it.
3. `agent-lint/src/lint.test.ts` gains a case proving a per-file stub receives the exact options object from its enabled entry, by identity, mirroring the existing whole-run options case. An entry constructed with no options passes `undefined`.

## Design decisions

- Widen the existing `check` member rather than add a second hook such as `checkWithOptions`: there is one call site and one shape for rules to learn, and `checkAll` already models the optional-options parameter.
- Pass `options` through the per-file loop's destructuring and keep the `report` closure unchanged, so the printed NDJSON line is built exactly as it is today.
- Forward `options` as-is instead of defaulting it to `{}`: the runner always supplies an object (Assumption 5), and a hand-constructed entry that omits it stays `undefined`, which the new test can distinguish from an empty object.
- Put the new test in `agent-lint/src/lint.test.ts` beside "hands the enabled rule options record to the whole-run hook", with a stub that records what it receives and an assertion on identity with the configured object, not just deep equality.
- No production rule consumes the parameter here. `overlong-instruction` is the first consumer, delivered by a later subplan, so this change is behavior-neutral on its own.

## Preserved behavior

1. Every per-file rule keeps reporting from the per-file loop with unchanged messages, positions, and severity handling after `lintFiles` starts passing options to `check`. It must never gain, lose, or reorder a finding. Pinned by `agent-lint/src/rules/filler-phrase/rule.test.ts` and `agent-lint/src/rules/duplicate-instruction/rule.test.ts` in full.
2. Per-file findings still print as each file is linted, before the next file is read, and whole-run findings still print after the per-file loop. The new argument must never move a finding across that boundary. Pinned by `agent-lint/src/lint.test.ts` "writes each file violations before reading the next file, in rule order" and "writes whole-run findings after every per-file write, in enabled-hook order".
3. Config validation keeps rejecting a bare severity string, an unknown rule id, and an option a rule does not accept, with the same messages. Pinned by `agent-lint/src/config.test.ts` "reports an option for a rule without an options hook as unknown" and "preserves options accepted by the rule hook and wraps its error detail".

## Assumptions

1. A per-file `check` receives no options today; only `checkAll` receives the configured options — `agent-lint/src/rule.ts:19` "`check: (file: LintFile, report: Report) => void;`" and `agent-lint/src/lint.ts:67` "`rule.check(file, report);`".
2. Enabled-rule entries already carry their configured options through the runner — `agent-lint/src/lint.ts:4` "`export interface EnabledRule {`" with `agent-lint/src/lint.ts:7` "`options?: RuleOptions;`".
3. `lintFiles` already destructures `options` for the whole-run loop — `agent-lint/src/lint.ts:70` "`for (const { rule, severity, options } of enabled) {`".
4. Non-test agent-lint sources are held to 200 non-blank, non-comment lines — `agent-lint/eslint.config.mjs:9` "`'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]`" (the same anchor the `missing-task-reference` plan records), and `lint.ts` is at 77.
5. The runner always attaches an options record to every enabled entry, so `lintFiles` never needs a fallback default: configured rules push `setting.options`, and default-enabled rules push an empty object — `agent-lint/src/run-cli.ts:75` "`enabled.push({ rule, severity: setting.severity, options: setting.options });`" and `agent-lint/src/run-cli.ts:86` "`options: {},`".

## Existing functionality

1. The enabled-rule record carrying severity and optional options, already used by the whole-run hook — `agent-lint/src/lint.ts:4` "`export interface EnabledRule {`".
2. The whole-run options precedent and its test, which the new per-file case mirrors — `agent-lint/src/lint.ts:76` "`checkAll(collected, report, options);`" and `agent-lint/src/lint.test.ts` "hands the enabled rule options record to the whole-run hook".

## Implementation steps

Install agent-lint's own dependencies first when they are absent: audit with `$janissary/scripts/run.mjs check-malicious-package --audit ./agent-lint/package-lock.json`, then `npm ci --prefix agent-lint --ignore-scripts`. Root `check-diff` does not cover `agent-lint/`, so every step's build command is `$janissary/scripts/run.mjs check-diff` plus `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green.

1. Widen `Rule.check` in `agent-lint/src/rule.ts` with the optional options parameter. Build as above; the package typecheck proves every existing rule still satisfies the interface.
2. Destructure `options` in the per-file loop in `agent-lint/src/lint.ts` and pass it to `rule.check`. Build as above; the existing lint suite proves the printed lines are unchanged.
3. Add the per-file options case to `agent-lint/src/lint.test.ts`. Build as above.

## Tests

- `agent-lint/src/lint.test.ts`: a per-file stub records the third argument; the enabled entry's options object is passed by identity, and an entry with no options passes `undefined`. Covers requirement 3.
- Existing `agent-lint/src/rules/filler-phrase/rule.test.ts`, `agent-lint/src/rules/duplicate-instruction/rule.test.ts`, `agent-lint/src/lint.test.ts`, and `agent-lint/src/config.test.ts` stay green unchanged, covering preserved behavior 1–3.

## Out of scope

- Any rule that reads the options. `overlong-instruction` is delivered later.
- Changing how options are parsed or validated in `agent-lint/src/config.ts`.
- Changing the whole-run hook or the NDJSON shape.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green. Read `agent-lint/src/rule.ts`, `agent-lint/src/lint.ts`, and the new case in `agent-lint/src/lint.test.ts` and confirm the only production change is the widened parameter and its forwarding; a changed message or a reordered write in the lint suite would show the threading altered behavior.
