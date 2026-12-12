# docs(agent-lint): fix the stand-alone run instructions that fail without a shipped config

**Complexity: 2/10** — documentation only, 0 production lines or files, 6 requirements, 3 scenarios (p=3.46); the handoff waived any complexity-7 stop, and the computed rating is below it in any case.

## Goal

The "Use it stand-alone" section of `agent-lint/README.md` presents a bare `node dist/cli.js` run inside the package directory as the normal path and calls the `--config` form optional, but no `agent-lint.config.json` ships in that directory, so the bare run exits 2 with a config cannot-read error in a fresh checkout before any file is linted. Rewrite that section so the documented sequence works as written: it states where the bare form looks for its config, why it fails inside the package directory in this repository, and the condition under which `--config` may be omitted.

## Requirements

1. The "Use it stand-alone" section states that the bare `node dist/cli.js` form reads `agent-lint.config.json` from the current working directory, that the `agent-lint/` package directory ships no such file, and that the bare run from inside `agent-lint/` in this repository therefore fails with a config error and exit code 2 before any file is linted.
2. The section gives a working form for running from inside `agent-lint/` in this repository: after `npm ci` and `npm run build`, `node dist/cli.js --config ../agent-lint.config.json` passes the repository-root config one level up, and on the current tree that form writes no violation lines and exits 0.
3. The claim that the last command is optional is replaced with its condition: `--config` may be omitted only when the current working directory contains an `agent-lint.config.json`, such as the repository-root run shown in the preceding section or a config the reader places in their working directory; otherwise `--config <path>` is required, resolved against the current working directory.
4. The preceding "Run it in this repository" section remains the documented working path from the repository root (`npm ci --prefix agent-lint`, then `npm run lint:agents`), and the rewritten stand-alone text does not contradict it.
5. No behavior changes: `agent-lint/src/run-cli.ts` and `agent-lint/src/cli.ts` are untouched, so the default-config lookup, the `--config` resolution against the working directory, and exit 2 on a missing config keep passing exactly as their existing tests pin them.
6. `product/specs/agent-lint.md` gains a short statement of the config lookup behavior: with no argument the configuration is read from `agent-lint.config.json` in the current working directory, `--config` names another file resolved against the current working directory, and a missing configuration is a config error.

## Design decisions

- Rewrite only the "Use it stand-alone" section of `agent-lint/README.md`: reorder its command block so the working `--config` form is the runnable line for this repository, and state the bare form's lookup, the missing shipped file, and the predicted exit 2 beside it, rather than presenting the bare form first as the normal path.
- Keep the concrete example (`--config ../agent-lint.config.json` from inside `agent-lint/`) because it is runnable verbatim in this repository and names the repository-root config the preceding section already describes; keep the generic `<path>` form described for a reader's own config.
- State optionality as a condition on the working directory containing `agent-lint.config.json`, so the text stays correct both from the repository root and for a stand-alone reader who supplies their own config.
- Do not change `agent-lint/src/run-cli.ts` or `agent-lint/src/cli.ts`: shipping a default config inside the package directory would change which files a bare run lints and is outside the resolved entry.
- Update `product/specs/agent-lint.md` with the lookup behavior in prose, since no existing spec section covers how the configuration file is found.

## Preserved behavior

1. With no argument, the working-directory `agent-lint.config.json` is used. Pinned by "uses the working directory default config with no argument" in `agent-lint/src/run-cli.test.ts`.
2. A relative `--config` resolves against the working directory, and reported files stay relative to the config file's directory. Pinned by "resolves a relative --config against the working directory and reports files relative to its directory".
3. A missing config file is a cannot-read config error. Pinned by "reports a missing config file with its path as supplied and ENOENT" in `agent-lint/src/config.test.ts`, which the CLI surfaces as exit 2.
4. Argument errors such as `--config` without a value exit 2 with the bad argument named. Pinned by the "exits 2 with a config error naming the bad argument" cases in `agent-lint/src/run-cli.test.ts`.

## Assumptions

1. `agent-lint/src/run-cli.ts:53` "`parseConfigPath(args) ?? 'agent-lint.config.json'`" resolves the default against the working directory passed to `runCli`, so the bare form looks in the current working directory.
2. `agent-lint/src/run-cli.ts:53` "`path.resolve(workingDirectory, ...)`" resolves a `--config` value against the same working directory.
3. `agent-lint/README.md:18` "`Inside `agent-lint/`:`" places the documented bare run inside the package directory, where no `agent-lint.config.json` ships.
4. `agent-lint/src/config.ts:85` "`cannot read config file`" is the `ConfigError` raised for a missing config, which `runCli` reports with exit 2.
5. The repository-root `agent-lint.config.json` exists and lints `ai/**/*.md` and `AGENTS.md` cleanly on the current tree, as the README's opening section already states.

## Existing functionality

1. `agent-lint/src/run-cli.ts:53` "`path.resolve(workingDirectory, parseConfigPath(args) ?? 'agent-lint.config.json')`" already owns the default lookup and `--config` resolution the rewritten text describes; reused unchanged.
2. `agent-lint/src/config.ts:85` "`cannot read config file`" already owns the missing-config error the text predicts for the bare run inside `agent-lint/`; reused unchanged.
3. `agent-lint/README.md:38` "`With no argument, the linter reads `agent-lint.config.json` in the current working directory.`" in the `--config` section already states the lookup correctly, so the stand-alone section is aligned with it rather than restated inconsistently.
4. The repository-root `agent-lint.config.json` and the `lint:agents` script already provide the working root-level run the stand-alone section points back to.

## Implementation steps

1. Rewrite the "Use it stand-alone" section of `agent-lint/README.md` per requirements 1 to 4: install and build, then the documented `--config ../agent-lint.config.json` working form for this repository, the bare form's working-directory lookup and its predicted exit 2 inside `agent-lint/` because the package ships no config file, and the condition under which `--config` is optional. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet`.
2. Add the config lookup statement to `product/specs/agent-lint.md` per requirement 6. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet`.
3. Confirm `agent-lint/src/run-cli.ts` and `agent-lint/src/cli.ts` are unchanged and their pinned tests still pass. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet` and `npm --prefix agent-lint run test`.

## UI design

1. **README stand-alone section.** The section's command block changes from the bare-then-optional sequence to install, build, then the working `--config` form, with the bare form and its failure explained in the text that follows. The section keeps its place after "Run it in this repository" and before "The `--config` argument", and introduces no new interactive states.

## Tests

Documentation-only change: no automated tests are added, because `agent-lint/src/run-cli.ts` and `agent-lint/src/cli.ts` do not change and their existing tests already pin the lookup and exit-2 behavior. Verify by reading the rewritten section against `runCli` and following its sequence manually per the Verification section; a documented command that fails, or a claim the code contradicts, is the failure this reading catches.

## Out of scope

- Any change to `agent-lint/src/run-cli.ts`, `agent-lint/src/cli.ts`, the default-config lookup, or the exit-2-on-missing-config behavior.
- Shipping an `agent-lint.config.json` inside the `agent-lint/` package directory.
- Any change under `documentation/user-documentation/` or `documentation/developer-documentation/`, and any help page: no command, flag, or key binding changes.
- The other entries remaining in `product/backlog/pull-request.md`.
- The pull request title or description, which the resolved entry does not ask to correct.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes after each step, and `npm --silent run check:diff -- --quiet` passes before publication. Never run `npm run check`.
2. From a clean `agent-lint/` install and build, follow the rewritten sequence: `node dist/cli.js --config ../agent-lint.config.json` from inside `agent-lint/` writes no violation lines and exits 0 on the current tree, while the bare `node dist/cli.js` from inside `agent-lint/` exits 2 with the config cannot-read error the text predicts. A working form that errors, or a bare-form failure the text does not predict, shows the rewrite is incomplete.
3. Read the rewritten section beside `agent-lint/src/run-cli.ts:53` and the `--config` section of the README: the default lookup, the `--config` resolution against the working directory, and the optionality condition match, and the preceding repository-root section still works as described.
4. `npm --prefix agent-lint run test` passes with `run-cli` and `config` untouched, including the default-config, relative-`--config`, and missing-config cases named under Preserved behavior.
