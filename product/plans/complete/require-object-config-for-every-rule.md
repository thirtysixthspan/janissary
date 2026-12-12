# feat(agent-lint): require object config for every rule

**Complexity: 2/10** — ~3 added production lines in 1 file, 5 requirements, 7 scenarios (p=4.21)

## Goal

No rule entry in a configuration file may be a bare severity string: every rule must be configured as an object with a `severity` key (plus any options the rule accepts). The correction to the preceding change reads: "none of the rules should accept a bare severity string". The previous plan (`require-object-config-for-duplicate-block-rule.md`, commit e5bf6fc8) deliberately kept the string form for rules without options; this plan supersedes that scope, removes the string form everywhere, and updates every configuration in the repository — the root config, the test fixtures, and the inline test configurations — to the object form at unchanged severities.

## Requirements

1. A bare severity string (`"error"`, `"warn"`, or `"off"`) as any rule's config entry is a config error of the form `rule "<id>" must be configured as an object with a "severity" key, not a bare severity`, through both `loadConfig` and the CLI (exit 2, no findings), for rules with and without options alike.
2. The object form is the only form: `severity` is required and valid, any subset of a rule's accepted options may be given with existing defaults for the rest, an object with only `severity` loads with empty options, and `{"severity": "off"}` disables a rule.
3. Values that are not a valid severity keep the existing invalid-severity message (`invalid severity for rule "<id>": <value>`) whether bare or inside an object, and an unknown rule id is still reported before the entry's form or severity is examined.
4. Every configuration shipped in the repository uses the object form at its current severities: the root `agent-lint.config.json` (all ten rules as objects, `duplicate-block-across-files` keeping its five spelled-out defaults), every fixture under `agent-lint/test-fixtures/`, and every inline test configuration; the root run's findings are unchanged.
5. No-config runs are unchanged: built-in default severities still apply when no configuration file is read, because the object requirement applies to configuration files only.

## Design decisions

- Drop the options-hook condition added in the preceding change so the loader rejects every valid bare severity unconditionally, after the existing severity-validity check. One rule-independent code path replaces the per-rule branch, and the message from the preceding change is reused verbatim for every rule.
- Keep the severity-validity check first, so a bare `"nope"` or `42` still reports the invalid-severity message and only a well-formed severity string reports the object-required message; the unknown-id check in `validateRules` still runs before either.
- Convert all shipped and test configurations mechanically to `{ "severity": <previous string> }`, preserving option keys where present (`minimum_files: 2` in the duplicate-block fixture, the five defaults in the root config). No severity, option, or default value changes anywhere.
- Update the spec and README to describe the object as the only entry form, deleting every claim that a severity string or a severity-only object is equivalent to a string form. The built-in default severities in code are not configuration input and stay as severity strings internally.

## Preserved behavior

1. Object-form validation is unchanged: unknown options and out-of-range option values report the same `invalid option for rule "<id>": <detail>` messages, and a missing or invalid object `severity` reports the existing invalid-severity message. Regression never allowed: an option error masked by the bare-string rejection. Pinning tests: the hook and option cases in `agent-lint/src/config.test.ts` and `agent-lint/src/rules/duplicate-block-across-files/duplicate-block-rule.test.ts`, whose assertions keep passing (inputs already in object form).
2. Unknown rule ids are still reported before severity or form errors for the same entry, and files/ignores validation is unchanged. Regression never allowed: a bare string for an unknown id producing the object-required message. Pinning tests: `agent-lint/src/config.test.ts` "checks the unknown id before the severity for the same entry" and the files/ignores cases.
3. No-config `--file` runs still apply built-in default severities, and clustering, thresholds, message wording, and NDJSON shape are unchanged at the same configurations. Regression never allowed: a findings or severity change in a no-config run. Pinning tests: `agent-lint/src/run-cli.test.ts` "gives every registered rule a default severity" and the renamed-clustering and fixture suites, unmodified in expectation.

## Assumptions

1. `parseRuleSetting` at `agent-lint/src/config.ts:86` currently throws the object-required message only when `rule.validateOptions !== undefined` at `agent-lint/src/config.ts:98`, after the severity-validity check at line 95; removing that condition makes the rejection unconditional.
2. Bare-string entries exist today in the root `agent-lint.config.json` (nine rules; `duplicate-block-across-files` is already an object), in fixture configurations under `agent-lint/test-fixtures/` (`broken-relative-link`, `duplicate-instruction`, `empty-link-destination`, `filler-phrase`, `generic-instruction`, `placeholder-marker`, `unclosed-code-fence`, and the `engine/cli/` set), in `agent-lint/src/config.test.ts` (the parametrized severity cases and two valid-config cases), and in inline CLI configurations in `agent-lint/src/rules/hardcoded-secret/hardcoded-secret-rule.test.ts:147` and `agent-lint/src/rules/invisible-unicode.test.ts:225`.
3. The unknown-id fixture `agent-lint/test-fixtures/engine/cli/unknown.json` uses a bare string but is rejected on its unknown id before form checks; converting it to object form keeps its test meaning and keeps every shipped configuration in the one valid form.
4. `defaultRuleSeverities` at `agent-lint/src/rule-registry.ts:30` feeds no-config runs without passing through `loadConfig`, so requirement 5 needs no code change.
5. `agent-lint` is its own package whose tests the root diff check does not select (rounds 1–4 precedent), so verification runs the package's own test, typecheck, and lint commands beside `$janissary/scripts/run.mjs check-diff`.

## Existing functionality

1. Configuration validation in `loadConfig` (`agent-lint/src/config.ts:123`) already rejects unknown rule ids and invalid severities with `ConfigError`; the unconditional bare-string rejection reuses `parseRuleSetting` there.
2. The object-required message and its tests from the preceding change (`agent-lint/src/config.ts:98`, the parametrized bare-severity cases in `agent-lint/src/config.test.ts`, and the CLI exit-2 case in `agent-lint/src/rules/duplicate-block-across-files/duplicate-block-rule.test.ts`) already pin the message for an options-bearing rule; this plan extends the same cases to a hookless stub.
3. The fixture CLI layer in `agent-lint/src/run-cli.test.ts` runs the real registry against `agent-lint/test-fixtures/engine/cli/` configurations, so converting those fixtures exercises the object form end to end with no new harness.

## Implementation steps

1. In `agent-lint/src/config.ts` remove the `validateOptions` condition so every valid bare severity throws the object-required message. Update every test-side configuration to the object form so the suite stays green: in `agent-lint/src/config.test.ts` convert the parametrized severity, validated-config, and extra-key cases to object entries and add the hookless bare-severity rejection cases under Tests; convert the inline configurations in `hardcoded-secret-rule.test.ts` and `invisible-unicode.test.ts`; convert every fixture configuration under `agent-lint/test-fixtures/` (including `engine/cli/unknown.json`) to `{ "severity": ... }`, preserving existing option keys. Observable example: `{"stub-rule": "warn"}` is a config error naming the rule, while `{"stub-rule": {"severity": "warn"}}` loads with empty options. After this step run `$janissary/scripts/run.mjs check-diff`, `npm --prefix agent-lint run test`, and `npm --prefix agent-lint run typecheck`, fixing failures before proceeding.
2. Update the repository-root `agent-lint.config.json` so all ten rules are objects (the nine severity-only entries become `{ "severity": ... }`; `duplicate-block-across-files` keeps its object with the five defaults). Update `agent-lint/README.md` (root-config description, example configuration, and the `rules` bullet: the object is the only form, a bare severity string for any rule is the named config error, and the string-form equivalence sentences are deleted) and `product/specs/agent-lint.md` Configuration section likewise. After this step run `$janissary/scripts/run.mjs check-diff`, `npm --prefix agent-lint run lint`, and `npm run lint:agents`, expecting exit 0 with warn-only findings unchanged.

## Tests

- `agent-lint/src/config.test.ts` — a hookless stub rejects each bare severity (`error`, `warn`, `off`) with the exact object-required message (requirement 1, now for a rule without options); the options-hook stub's bare cases from the preceding change keep passing; a bare invalid value still reports the invalid-severity message (requirement 3); object entries at each severity, with only `severity`, and with the extra top-level key load exactly as before (requirement 2); the converted valid-config cases keep their normalized expectations (preserved behavior 1 and 2).
- `agent-lint/src/rules/duplicate-block-across-files/duplicate-block-rule.test.ts` — the CLI exit-2 bare-severity case from the preceding change keeps passing through the real registry (requirement 1); all fixture cases keep passing on the converted fixture configurations (requirement 4, preserved behavior 3).
- `agent-lint/src/run-cli.test.ts` and the rule suites using `agent-lint/test-fixtures/` — every converted fixture loads and produces its previous findings, including the `off`, `warn`, unknown-id, and ignores engine configurations (requirements 2–4); the default-severities case is unmodified (requirement 5, preserved behavior 3).

## Out of scope

- Changing any severity, option name, bound, default, or built-in default severity, or the no-config path.
- Accepting the string form anywhere, including for `"off"` entries or unknown rule ids' fixtures beyond the conversion in step 1.
- Editing `documentation/user-documentation/`, `documentation/developer-documentation/`, or any `help/` page; no help page describes agent-lint configuration.
- Revisiting the preceding plan file; it stays as the record of its own change, superseded in scope by this plan's Goal.

## Verification

After each implementation step run `$janissary/scripts/run.mjs check-diff`, `npm --prefix agent-lint run test`, `npm --prefix agent-lint run typecheck`, and `npm --prefix agent-lint run lint`, fixing failures before moving on; never `npm run check`. Finally run `npm run lint:agents` and confirm exit 0 with warn-only findings identical in kind to the preceding change, and confirm a scratch configuration with a bare severity for a no-options rule (for example `duplicate-instruction`) exits 2 with the object-required message while its object form runs.
