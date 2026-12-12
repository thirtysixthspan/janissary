# feat(agent-lint): require object config for duplicate-block-across-files and spell out defaults in root config

**Complexity: 2/10** — ~5 added production lines in 1 file, 5 requirements, 6 scenarios (p=4.24)

## Goal

Stop accepting a bare severity for `duplicate-block-across-files` in a configuration file: a rule that accepts options must be configured with an object (`severity` plus any of its options), never with only a severity string. The named work item reads: "do not accept only severity in the config. force use of an object. update the config in the project root with default parameter values for duplicate-block-across-files". A bare `"warn"` entry hides the rule's five parameters behind code defaults; forcing the object form makes the parameters the one place they are tuned, and spelling the defaults out in the repository-root `agent-lint.config.json` shows them at their current values with behaviour unchanged. This supersedes round 2's requirement that the string form keep its meaning for every rule, for this one rule only.

## Requirements

1. A severity string (`"error"`, `"warn"`, or `"off"`) as the config entry for a rule that accepts options — today only `duplicate-block-across-files` — is a config error naming the rule and stating that it must be configured as an object, through both `loadConfig` and the CLI (exit 2, no findings).
2. The object form keeps its current meaning for that rule: `severity` is required, any subset of its five options may be given, and an omitted option takes its existing default (3, 30, 10, 0.55, 0.35); an object with only `severity` therefore still loads and runs at the defaults, and `{"severity": "off"}` still disables the rule.
3. The string form is unchanged for every rule that accepts no options, including its invalid-severity message for a value that is not `error`, `warn`, or `off`; for an options-accepting rule an invalid bare value still reports the invalid-severity message, not the object-required message.
4. The repository-root `agent-lint.config.json` configures `duplicate-block-across-files` as an object with `severity: "warn"` and all five parameters at their default values, so the root run's behaviour is unchanged; every other root entry keeps its current form and value.
5. No-config runs are unchanged: built-in default severities still run `duplicate-block-across-files` at `warn` with the options at their defaults, because forcing the object form applies to configuration files only.

## Design decisions

- Reject the bare string in the configuration loader for any rule declaring the existing options-validation hook (`validateOptions`), rather than naming `duplicate-block-across-files` in the loader. The loader already branches on that hook to validate options, so "accepts options" has one owner; the duplicate-block rule is the only such rule today, and a future options-bearing rule inherits the object requirement without loader changes.
- Validate the bare value as a severity first, then reject a valid bare severity for an options-bearing rule. An invalid value keeps the existing `invalid severity for rule "<id>": <value>` message, and only a well-formed severity string produces the new object-required message, so error diagnosis does not change for typos.
- Word the new message in the loader's existing config-error style as `rule "<id>" must be configured as an object with a "severity" key, not a bare severity`, naming the rule so a configuration with several entries identifies the offender.
- Keep every option optional inside the object, with the existing defaults in the rule and clustering code. The work item forces the object form and asks for defaults spelled out in the root config; it does not require all five keys in every configuration, and the fixture and partial-object tests rely on defaults for omitted keys.
- Change no defaults, severities, option validation, or the no-config default-severity path. The root config's object carries exactly the values the code already defaults to, so the change is visible configuration, not behaviour.

## Preserved behavior

1. The string form keeps its meaning for rules without options, including `"off"` never running and an absent rule id never running. Regression never allowed: a string-form entry for another rule suddenly rejected. Pinning tests: `agent-lint/src/config.test.ts` "returns stub-rule at %s unchanged and never calls check" and the invalid-severity cases, which keep passing unmodified.
2. Object-form validation is unchanged: unknown options, out-of-range option values, and the effective related-threshold check report the same `invalid option for rule "<id>": <detail>` messages. Regression never allowed: an option error masked by the new bare-string rejection. Pinning tests: the `validateOptions` cases in `agent-lint/src/rules/duplicate-block-across-files/duplicate-block-rule.test.ts` and the hook cases in `agent-lint/src/config.test.ts`, unchanged.
3. Clustering, thresholds, message wording, and the NDJSON output shape are unchanged at a given configuration. Regression never allowed: a findings change smuggled in by a config-format change. Pinning test: the fixture cases in `agent-lint/src/rules/duplicate-block-across-files/duplicate-block-rule.test.ts`, whose fixture configuration already uses the object form and keeps passing unmodified.
4. No-config `--file` runs still apply built-in default severities. Regression never allowed: the duplicate-block rule dropping out of, or changing severity in, a no-config run. Pinning test: `agent-lint/src/run-cli.test.ts` "gives every registered rule a default severity".

## Assumptions

1. `parseRuleSetting` at `agent-lint/src/config.ts:86` accepts an object entry (`isRecord(value)`) and otherwise treats the value as a bare severity at `agent-lint/src/config.ts:95`, returning `{ severity: value, options: {} }`, and `validateRuleOptions` at `agent-lint/src/config.ts:71` is the existing branch on `rule.validateOptions`.
2. `duplicate-block-across-files` is the only rule with `validateOptions`, at `agent-lint/src/rules/duplicate-block-across-files/duplicate-block-rule.ts:131`, accepting exactly `minimum_files`, `minimum_words`, `minimum_shared_trigrams`, `merge_threshold`, and `related_threshold` at line 98.
3. The only configuration files in the repository naming the rule are the root `agent-lint.config.json`, which uses the bare string `"warn"`, and the fixture `agent-lint/test-fixtures/duplicate-block-across-files/agent-lint.config.json:3`, which already uses the object form with `minimum_files: 2`.
4. Built-in defaults bypass the config loader: `defaultRuleSeverities` at `agent-lint/src/rule-registry.ts:30` maps the rule to `'warn'` and `enabledByDefault` in `agent-lint/src/run-cli.ts` builds enabled rules from it, so requirement 5 needs no code change.
5. `agent-lint` is its own package whose tests the root diff check does not select (rounds 1–4 precedent), so verification runs the package's own test, typecheck, and lint commands beside `$janissary/scripts/run.mjs check-diff`.

## Existing functionality

1. Configuration validation in `loadConfig` (`agent-lint/src/config.ts:123`) already rejects unknown rule ids and invalid severities with `ConfigError`; the object-required rejection reuses that path in `parseRuleSetting` and `validateRules`.
2. The per-rule options hook (`agent-lint/src/rule.ts:21` `validateOptions?: (options: RuleOptions) => string | undefined`) already marks exactly the rules that accept options, and `validateRuleOptions` branches on its presence.
3. The stub-rule harness in `agent-lint/src/config.test.ts` already builds a rule with a `validateOptions` hook (the "preserves options accepted by the rule hook" case), so the bare-string rejection is testable at the loader layer without the real registry.
4. The fixture CLI layer in `agent-lint/src/rules/duplicate-block-across-files/duplicate-block-rule.test.ts` runs the real registry through `runCli`, so a CLI-level bare-string case exercises the exit-2 config-error path end to end.

## Implementation steps

1. In `agent-lint/src/config.ts` `parseRuleSetting`, after the bare value passes the existing severity check, reject it when the rule declares `validateOptions`, with the message from the design decisions. Observable example: `{"duplicate-block-across-files": "warn"}` is a config error naming the rule, while `{"duplicate-block-across-files": {"severity": "warn"}}` loads at the defaults and `{"duplicate-instruction": "warn"}` still loads. After this step run `$janissary/scripts/run.mjs check-diff`, `npm --prefix agent-lint run test`, and `npm --prefix agent-lint run typecheck`, fixing failures before proceeding — the root-config-independent suites should stay green except the new cases added next.
2. Update the repository-root `agent-lint.config.json`: the `duplicate-block-across-files` entry becomes an object with `severity: "warn"`, `minimum_files: 3`, `minimum_words: 30`, `minimum_shared_trigrams: 10`, `merge_threshold: 0.55`, and `related_threshold: 0.35`; no other entry changes. In `agent-lint/README.md`, update the example configuration to the same object form, the configuration bullet's account of the string and object forms, and the root-config description at the top so none of them still describe the rule's root entry as a bare `"warn"`. Update `product/specs/agent-lint.md` Configuration section likewise: an options-accepting rule (the duplicate-blocks rule) must be given as an object and a bare severity string for it is a config error. After this step run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`, expecting exit 0 with warn-only findings and the root duplicate-block cluster still reported at the defaults.

## Tests

- `agent-lint/src/config.test.ts` — a stub rule with a `validateOptions` hook rejects each bare severity (`error`, `warn`, `off`) with the exact object-required message; the same stub rejects a bare invalid value with the existing invalid-severity message; the same stub loads an object with only `severity` (empty options, requirement 2); the hookless stub's bare-string and severity-only-object cases keep passing (requirement 3, preserved behavior 1).
- `agent-lint/src/rules/duplicate-block-across-files/duplicate-block-rule.test.ts` — through the real CLI path, a configuration giving the rule a bare `"warn"` string exits 2 with the config error naming the rule and no findings output (requirement 1); the existing fixture object-form cases keep passing (preserved behavior 2 and 3).

## Out of scope

- Requiring any particular option key inside the object, or all five keys: omitted options keep their code defaults (design decision 4).
- Forcing the object form for rules that accept no options; their string form and severity-only object remain valid and equivalent.
- Changing the built-in default severities, the no-config path, option names, bounds, defaults, or any clustering behaviour.
- Editing `documentation/user-documentation/`, `documentation/developer-documentation/`, or any `help/` page; no help page describes agent-lint configuration.

## Verification

After each implementation step run `$janissary/scripts/run.mjs check-diff`, `npm --prefix agent-lint run test`, `npm --prefix agent-lint run typecheck`, and `npm --prefix agent-lint run lint`, fixing failures before moving on; never `npm run check`. Finally, run `npm run lint:agents` against the updated root configuration and confirm exit 0, warn-only findings, and a `duplicate-block-across-files` warning still reported at the spelled-out defaults, and confirm a scratch configuration with a bare `"duplicate-block-across-files": "warn"` exits 2 with the object-required config error while the same scratch configuration with the object form runs.
