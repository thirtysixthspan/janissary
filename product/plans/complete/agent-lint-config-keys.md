# docs(agent-lint): document required config keys and unlisted-rule semantics

**Complexity: 2/10** — documentation only, 0 production lines or files, 8 requirements, 5 scenarios (p=3.79); the handoff waived any complexity-7 stop, and the computed rating is below it in any case.

## Goal

The Configuration section of `agent-lint/README.md` marks `files` required and `ignores` optional but never says `rules` is required, that `files` must be non-empty, that an empty `rules` object is valid and runs no rule, or that a rule absent from `rules` never runs, so a minimal hand-written config can silently lint nothing and still exit 0. Amend the Configuration bullets to state the required keys, the non-empty requirement, the empty-`rules` and absent-rule semantics, and that unknown top-level keys are ignored, documenting the behavior the existing tests already pin without changing any code.

## Requirements

1. The `files` bullet states that `files` is required and must be a non-empty list of strings; a missing, empty, non-list, or non-string-element `files` value is a config error.
2. The `ignores` bullet keeps stating that `ignores` is optional and that an absent `ignores` means no files are removed.
3. The `rules` bullet states that `rules` is required and must be an object mapping rule ids to severities; a missing or non-object `rules` value is a config error.
4. The Configuration section states that an empty `rules` object is valid and runs no rule, so such a run lints the matched files with nothing checked and exits 0 when nothing else goes wrong.
5. The Configuration section states that a rule id absent from `rules` does not run, even when the rule exists in this release; only ids listed in `rules` with severity `"error"` or `"warn"` run, and `"off"` never runs. An id listed in `rules` that this release does not know remains a config error, as the standard-error example already shows.
6. The Configuration section states that unknown top-level keys in the config file are ignored.
7. No behavior changes: `agent-lint/src/config.ts` and `agent-lint/src/run-cli.ts` are untouched, and the pinned cases for missing and empty `files`, missing and empty `rules`, unknown rule ids, and the ignored extra key keep passing exactly as `agent-lint/src/config.test.ts` pins them.
8. `product/specs/agent-lint.md` gains a short Configuration statement of the same behavior in prose: the required keys, the non-empty `files` list, the valid empty `rules` object running nothing, the unlisted rule never running, and unknown top-level keys being ignored.

## Design decisions

- Amend the existing Configuration bullets in `agent-lint/README.md` in place rather than adding a separate subsection, so the required/optional markers, the empty-`rules` consequence, and the absent-rule consequence sit beside the key they describe.
- State `files` as required and non-empty in its own bullet, since the current bullet says required but not non-empty, and name the config-error consequence only as far as the section already frames config errors.
- Put the empty-object and absent-rule semantics in the `rules` bullet, adjacent to the existing `"error"`/`"warn"`/`"off"` sentences, so a reader writing a partial `rules` object sees that unlisted rules do not run by default before copying the example.
- State that unknown top-level keys are ignored as its own short sentence in the Configuration section, because the loader never reads keys other than `files`, `ignores`, and `rules`.
- Do not change `agent-lint/src/config.ts` or `agent-lint/src/run-cli.ts`: making an empty `rules` object an error, or running unlisted rules by default, would change long-pinned behavior and is outside the resolved entry.
- Update `product/specs/agent-lint.md` with the configuration behavior in prose, since no existing spec section states which keys are required or what an unlisted rule does.

## Preserved behavior

1. Missing `files` is a config error. Pinned by "reports files missing" in `agent-lint/src/config.test.ts`.
2. Empty `files` is a config error. Pinned by "reports files empty" in `agent-lint/src/config.test.ts`.
3. Missing `rules` is a config error. Pinned by "reports rules missing" in `agent-lint/src/config.test.ts`.
4. An empty `rules` object is accepted. Pinned by "accepts an empty rules object" in `agent-lint/src/config.test.ts`.
5. An unknown rule id is a config error. Pinned by "reports an unknown rule id" in `agent-lint/src/config.test.ts`.
6. An unrelated extra top-level key is ignored. Pinned by "ignores an unrelated extra top-level key" in `agent-lint/src/config.test.ts`.
7. An empty enabled list reads every file but invokes no rule. Pinned by "reads every file but invokes no rule when the enabled list is empty" in `agent-lint/src/lint.test.ts`.

## Assumptions

1. `agent-lint/src/config.ts:45` "`files === undefined || files.length === 0`" rejects missing and empty `files` with one error, so `files` is required and must be non-empty.
2. `agent-lint/src/config.ts:52` "`if (!Object.hasOwn(record, 'ignores'))`" returns an empty list when `ignores` is absent, so `ignores` stays optional.
3. `agent-lint/src/config.ts:64` "`if (!isRecord(rules))`" rejects a missing or non-object `rules` value, so `rules` is required.
4. `agent-lint/src/config.ts:68` "`Object.entries(rules)`" iterates only listed entries, so an empty `rules` object validates to an empty mapping and an absent rule id never enters the validated config.
5. `agent-lint/src/run-cli.ts:57` "`for (const [id, severity] of Object.entries(config.rules))`" builds the enabled list only from listed ids, so an absent rule does not run and an empty `rules` object enables nothing.
6. `agent-lint/src/config.ts:96` "`const files = validateFiles(parsed);`" and the following lines are the only top-level keys read, so unknown top-level keys are ignored.

## Existing functionality

1. `agent-lint/README.md:59` "`files` is required." in the Configuration bullets already marks `files` required; the bullet is extended with the non-empty requirement rather than rewritten.
2. `agent-lint/README.md:61` "`rules` maps a rule id to `"error"`, `"warn"`, or `"off"`." already states the severity mapping and that only `"error"` and `"warn"` run; the bullet gains the required, empty-object, and absent-rule statements.
3. `agent-lint/src/config.test.ts:120` "`accepts an empty rules object`" already pins the empty-`rules` acceptance the text states; reused unchanged.
4. `agent-lint/src/config.test.ts:169` "`ignores an unrelated extra top-level key`" already pins the ignored-unknown-key behavior the text states; reused unchanged.
5. `agent-lint/src/lint.test.ts:84` "`reads every file but invokes no rule when the enabled list is empty`" already pins the run-nothing consequence of an empty enabled list the text states; reused unchanged.

## Implementation steps

1. Amend the Configuration bullets of `agent-lint/README.md` per requirements 1 to 6: `files` required and non-empty, `ignores` optional, `rules` required as an object mapping rule ids to severities with an empty object valid and running no rule, a rule absent from `rules` not running, and unknown top-level keys ignored. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet`.
2. Add the Configuration statement to `product/specs/agent-lint.md` per requirement 8. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet`.
3. Confirm `agent-lint/src/config.ts` and `agent-lint/src/run-cli.ts` are unchanged and their pinned tests still pass. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet` and `npm --prefix agent-lint run test`.

## UI design

1. **README Configuration section.** The three key bullets gain the required and non-empty markers and the empty-`rules`, absent-rule, and unknown-key statements in place; the section keeps its place after "The `--config` argument" and before "Output format", and introduces no new interactive states.

## Tests

Documentation-only change: no automated tests are added, because `agent-lint/src/config.ts` and `agent-lint/src/run-cli.ts` do not change and their existing tests already pin missing and empty `files`, missing and empty `rules`, unknown rule ids, and the ignored extra key. Verify by reading each added statement against those pinned cases in `agent-lint/src/config.test.ts` and the empty-enabled-list case in `agent-lint/src/lint.test.ts`; a statement the pinned cases contradict is the failure this reading catches.

## Out of scope

- Any change to `agent-lint/src/config.ts`, `agent-lint/src/run-cli.ts`, or the config validation and exit-code behavior they implement.
- Making an empty `rules` object, or an absent rule id, an error or a warning.
- Any change under `documentation/user-documentation/` or `documentation/developer-documentation/`, and any help page: no command, flag, or key binding changes, and the package README is not in either tree.
- The other entries remaining in `product/backlog/pull-request.md`.
- The pull request title or description, which the resolved entry does not ask to correct.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes after each step, and `npm --silent run check:diff -- --quiet` passes before publication. Never run `npm run check`.
2. Read every added statement beside its pinned case: missing and empty `files` in `agent-lint/src/config.test.ts:71` and `agent-lint/src/config.test.ts:75`, missing `rules` at `agent-lint/src/config.test.ts:106`, empty `rules` at `agent-lint/src/config.test.ts:120`, unknown rule id at `agent-lint/src/config.test.ts:125`, ignored extra key at `agent-lint/src/config.test.ts:169`, and the empty enabled list at `agent-lint/src/lint.test.ts:84`. A statement matching none of its cases, or contradicting one, shows the edit is incomplete.
3. From a clean `agent-lint/` install and build, run a scratch config with a non-empty `files` list and an empty `rules` object from a scratch directory inside the project: it writes no violation lines and exits 0, as the new text predicts. An exit other than 0, or any violation line, shows the text is wrong.
4. `npm --prefix agent-lint run test` passes with `config.ts` and `run-cli.ts` untouched, including the missing/empty `files`, missing/empty `rules`, unknown-id, and extra-key cases named under Preserved behavior.
