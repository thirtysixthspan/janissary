# Check every declared command form against its command's own matcher

**Complexity: 2/10** — 0 added production lines across 0 edited production files carrying 8 requirements and 7 scenarios (p=3.89)

## Goal

`COMMAND_FORMS` in `src/commands/forms.ts` restates each core command's name, forms, aliases and parents that the command's own `match()` and `samples` in `src/commands/<name>.ts` already encode, and the inventory in `src/application-commands.ts` is built from `COMMAND_FORMS`, so the parity suite's central case — every declared form resolves to a row carrying it — proves the shadow table agrees with itself rather than with dispatch. A form added or renamed in `COMMAND_FORMS` that `match()` no longer accepts (or the reverse) would ship a command-bar row that resolves to the wrong command or none, and the drift would hide exactly where the builder carries one-off special cases such as the `search` owner override and the `file list` to `file ls` alias. Extend `src/application-commands.parity.test.ts` with a dispatch probe that executes the real matchers over every declared form, so drift and shadowing become failing tests, and pin the builder's two special cases with regression cases in the same suite.

## Requirements

1. For each `[key, declaration]` in `COMMAND_FORMS` and each declared form, the probe resolves the owning core command and asserts `owner.match(form)` is true, feeding the form verbatim with no skipping branch.
2. The probe asserts no earlier core command in registry order also matches the form, so a shadowing matcher is caught as well as a refusing one; equivalently, the first-fit dispatch winner for the form is its owner.
3. The probe covers only `COMMAND_FORMS` declarations against `coreCommands`; the synthetic `help` row and the plugin and native rows stay out of the probe, as today.
4. Any drift the probe exposes is fixed in the same change, in `src/commands/forms.ts` or in the owning command's `match`/`samples`, and no other production behavior changes.
5. A regression case pins that `search transcript …` resolves to the builtin `search` row ahead of any plugin `search` claim, while a non-transcript `search …` line still resolves to the plugin row.
6. A regression case pins that `file ls` (with and without trailing argument text) resolves to the `file list` native row, which carries `file ls` as an alias and has no row of its own.
7. `product/specs/application-commands.md` states that every declared built-in form is accepted by its own command's matcher and is not claimed by an earlier command, so a form the matcher refuses fails the build rather than shipping as a settings row that resolves nowhere.
8. `src/application-commands.test.ts` and `src/commands.test.ts` keep passing unchanged apart from any drift fixes under Requirement 4.

## Design decisions

- Resolve the owner by the declaration key first, falling back to `declaration.parent ?? declaration.name` only when no core command carries the key. The backlog proposal names the entry `declaration.parent ?? name`, but reconnaissance shows that misidentifies the two reset commands: `ask-reset` and `tell-reset` are distinct registry entries (named `ask-reset`/`tell-reset`) whose declarations carry `parent: 'ask'`/`parent: 'tell'`, and the parent-named entries (`ask`, `tell`) have broader matchers (`/^ask\b/`) that also accept `ask reset`. The real dispatch owner of `ask reset` is the earlier key-named entry with the narrower `/^ask\s+reset\b/` matcher — which is precisely why the registry orders the reset entries first. Key-first resolution matches dispatch for every declaration (each key is already asserted to name a live core command), and the parent fallback keeps the proposal's route for a hypothetical declaration whose key is not itself a registry name.
- Model the probe on `findPriorityConflicts` in `src/commands/priority.ts` — first-fit walk in registry order — but write it as an explicit loop over declarations with failure messages naming the key, form and owner, rather than constructing synthetic commands with `samples` replaced by forms. The explicit loop keeps the refusal and shadowing failures separately diagnosable, which is the distinction the backlog item exists to check.
- Feed every declared form verbatim, including the literal boundary form `unmonitor --all`. Reconnaissance of `src/commands/forms.ts` found no placeholder or ellipsis forms (no `<…>` text anywhere in the table), so there is nothing to expand and nothing to skip; if a future form gains placeholder text, the probe failing on it verbatim is the intended signal to state its expansion explicitly.
- Add the two special-case regressions to the parity suite rather than `src/application-commands.test.ts`, which Requirement 8 holds unchanged. The probe deliberately excludes plugin and native rows, so the parity suite is where the excluded rows' boundary spellings are pinned beside the probe that excludes them; the existing cases in `src/application-commands.test.ts` keep pinning the same resolutions from the inventory side.
- Expect no drift fixes. A reconnaissance probe over all declared forms under the key-first owner model found every form accepted by its owner with no earlier matcher claiming it; Requirement 4 remains as the contingency the implementation step checks against the real probe's result.

## Preserved behavior

1. Every declared form still resolves through `resolveApplicationCommand` to a row carrying that form. The regression to avoid is the probe replacing, rather than extending, that guarantee. Representative test: `resolves every declared form to a row that carries it` in `src/application-commands.parity.test.ts`.
2. `search transcript fox` resolves to the builtin `search` row and `search query` to the plugin `search` row. The regression to avoid is transcript search being claimed by the plugin, or ordinary search being claimed by the builtin. Representative test: `resolves the search owner before selecting its longest fixed form` in `src/application-commands.test.ts`.
3. `file ls` and `file ls notes.md` resolve to the `file list` native row, and no row is named `file ls`. The regression to avoid is the alias gaining its own settings row or ceasing to resolve. Representative test: `gives each new file subcommand its own native row under the file parent` in `src/application-commands.test.ts`.
4. Every declared sample still routes to the command declaring it under first-fit dispatch. The regression to avoid is the forms probe masking a samples shadowing regression. Representative test: `routes every declared sample to the command that declares it` in `src/commands.test.ts`.
5. The `ask reset` and `tell reset` forms keep sharing their parent command's name on distinct rows, ahead of the broader `ask`/`tell` matchers. The regression to avoid is a reset form resolving to the prompt command or its row being dropped. Representative test: `keeps name and form pairs unique while retaining the intentional canonical duplicates` and `selects the fixed form that carries the canonical policy key` in `src/application-commands.test.ts`.

## Assumptions

1. `COMMAND_FORMS` is declared at `src/commands/forms.ts:3` with the reset entries at lines 5 and 33 (`'ask-reset': { name: 'ask', forms: ['ask reset'], parent: 'ask' }`), `search` at line 29 (`forms: ['search transcript'], parent: 'search'`), and `roles` at line 27 (`forms: ['roles list'], parent: 'roles'`); no form in the table contains placeholder text.
2. `coreCommands` is ordered at `src/commands/index.ts:49`, with `askReset`/`tellReset` at lines 52–53 ahead of `ask`/`tell` at lines 55–56, and the comment at lines 66–67 states the order is dispatch priority. The reset entries are named `ask-reset` (`src/commands/ask-reset.ts:7`, matcher `/^ask\s+reset\b/i` at line 10) and `tell-reset` likewise, distinct from `ask` and `tell`.
3. The command contract at `src/commands/types.ts:26` gives each entry `name`, `match` and `samples`, and `findCommand` at `src/commands/index.ts:113` resolves by name-plus-match with a name-only fallback, so executing `match` directly is the dispatch behavior under test.
4. The parity suite's central case at `src/application-commands.parity.test.ts:23` asserts only that each declared form resolves to an inventory row carrying it, and its stale-key case at line 18 asserts every `COMMAND_FORMS` key already names a live core command.
5. The builder special cases live at `src/application-commands.ts:75` (the builtin `search` owner override ahead of the plugin `search` claim) and `src/application-commands.ts:51` (the `file list` row's `file ls` alias).
6. `findPriorityConflicts` at `src/commands/priority.ts:15` models `resolveCommand`'s first-fit walk over `samples` and is exercised by `src/commands.test.ts:58`; the forms probe mirrors that walk over declared forms instead of samples.

## Existing functionality

1. `coreCommands` in `src/commands/index.ts:49` is the registry-ordered list the probe slices for the no-earlier-matcher assertion; no new registry access is needed.
2. `findPriorityConflicts` in `src/commands/priority.ts:15` is the first-fit model the probe follows — first matching entry wins, `winner === owner` is the pass condition — applied to declared forms rather than samples.
3. `resolveApplicationCommand` in `src/application-commands.ts:71` is the resolution the search and `file ls` regression cases exercise, including its owner override at line 75.
4. The existing parity cases in `src/application-commands.parity.test.ts` (declaration coverage, stale keys, row resolution, declared parents) stay in place; the probe extends the suite rather than replacing any case.

## Implementation steps

1. Extend `src/application-commands.parity.test.ts` with the dispatch probe: for each `[key, declaration]` and each form, resolve the owner key-first with the `parent ?? name` fallback, assert `owner.match(form)` with a message naming key and form, and assert no core command before the owner's registry index matches the form. Build with `$janissary/scripts/run.mjs check-diff`.
2. If the probe exposes drift, fix it in `src/commands/forms.ts` or the owning command's `match`/`samples` in the same change, keeping the fix to the smallest correction that makes the declared form and the matcher agree; if it exposes none (as reconnaissance predicts), make no production change. Build with `$janissary/scripts/run.mjs check-diff`.
3. Add the `search transcript` and `file ls` regression cases to `src/application-commands.parity.test.ts` beside the probe. Build with `$janissary/scripts/run.mjs check-diff`.
4. Add the Requirement 7 sentence to the Native command settings subsection of `product/specs/application-commands.md`. No `help/` page, command flag or key binding changes, so no help or user-documentation update is needed. Build with `$janissary/scripts/run.mjs check-diff`.
5. Have the resolving task promote this plan from `ready/` to `complete/` and remove the resolved item from `product/backlog/technical-debt.md`. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/application-commands.parity.test.ts` (new probe case): every declared form in `COMMAND_FORMS` is accepted by its key-resolved owner and matched by no earlier core command, including the literal `unmonitor --all` boundary form fed verbatim. Requirements 1, 2 and 3. Against a drifted table or matcher this fails naming the key and form; against the current tree reconnaissance found no drift.
- `src/application-commands.parity.test.ts` (new search case): `search transcript fox` resolves to `{ kind: 'builtin', name: 'search' }` carrying the `search transcript` form, and `search query` still resolves to the plugin `search` row. Requirement 5.
- `src/application-commands.parity.test.ts` (new alias case): `file ls` and `file ls notes.md` resolve to the `file list` native row, that row carries `aliases: ['file ls']` under parent `file`, and no row is named `file ls`. Requirement 6.
- `src/application-commands.test.ts` and `src/commands.test.ts` pass unchanged apart from any Requirement 4 drift fix, pinning inventory resolution, the builder special cases from the inventory side, and samples routing. Requirement 8 and Preserved behavior 2–5.

## Out of scope

- Deriving or generating `COMMAND_FORMS` from the registry, matchers or samples, or deleting the shadow table; this change checks the table against dispatch, it does not remove it.
- Probing plugin command claims, native ACP rows or the synthetic `help` row against their matchers; only the two builder boundaries those rows share with builtins (Requirements 5 and 6) are pinned.
- Probing declaration `aliases` (such as `close`'s `exit`) as forms; alias spelling against `match()` remains covered by the samples walk in `src/commands.test.ts`.
- Any change to registry order, `builtinRows`, `resolveApplicationCommand` ranking, or the `search` owner override logic in `src/application-commands.ts`.
- Help pages and user documentation, which describe no behavior this change alters.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it is clean. Then run the parity suite directly with `npx vitest run src/application-commands.parity.test.ts --project server` and confirm every case passes, including the probe over all declared forms; a failure names the declaration key and form whose owner refused it or whose earlier matcher claimed it, which is the visible drift signal. Confirm from the diff that no production file changed beyond any Requirement 4 drift fix, and that `src/application-commands.test.ts` and `src/commands.test.ts` are untouched apart from such a fix.
