# Guard the install bin/ that heads every spawn's PATH

**Complexity: 2/10** — one comment line in 1 production file, 5 requirements, 2 test scenarios (p=3.70)

## Goal

`withInstallBin` puts the installation's whole `bin/` directory first on the PATH of every spawn, confined or not, local or remote. Nothing checks what that directory holds, so an executable later committed there under a common command's name, such as `bin/git`, would silently take over that command in every shell tab, harness, and agent Janissary starts. This change pins the directory's executables to the package's declared `bin` entries with a test, and records the rule beside the code and in the sandbox spec, without changing `withInstallBin`.

## Requirements

1. A test fails when the install's `bin/` holds a file with any executable mode bit that is not the target of a declared `package.json` `bin` entry ("asserts that every file with any executable mode bit is the target of a declared `bin` entry").
2. The non-executable helpers `bin/read-log-since.mjs` and `bin/server-log.mjs` stay allowed ("the non-executable `read-log-since.mjs` and `server-log.mjs` are allowed").
3. A test fails when a declared `bin` entry's name is one of `git`, `node`, `npm`, `npx`, `sh`, `bash`, `zsh`, `env`, `ls`, `python3` ("no declared entry's name collides with a short list of common system commands").
4. The comment on `withInstallBin` says the install's `bin/` must hold only the package's own declared executables because it shadows every later PATH entry.
5. The PATH paragraph of `product/specs/sandbox.md` says the same.

## Design decisions

- Put both checks in `src/sandbox/environment.test.ts` beside `puts the install bin/ first on PATH, keeping the rest in order without repeating it`, as the entry proposes, because that is the test that pins the PATH behavior the guard protects.
- Read `package.json` and list `bin/` from `janissaryRoot()`, the same root `withInstallBin` joins, so the test checks the directory that actually goes on PATH (see Assumption 1).
- Compare resolved paths of declared targets against resolved paths of executable files, so `./bin/janus.mjs` and `bin/janus.mjs` spellings agree.
- Leave `withInstallBin` unchanged: putting the whole directory on PATH is a settled decision of this PR.

## Preserved behavior

1. Every spawn's PATH starts with the install `bin/` and keeps the rest in order without repeating it; a regression would drop or duplicate the entry. Pinned by `puts the install bin/ first on PATH, keeping the rest in order without repeating it` in `src/sandbox/environment.test.ts`.

## Assumptions

1. `src/sandbox/environment.ts:138` builds the PATH entry as `path.join(janissaryRoot(), 'bin')`.
2. `package.json:5` declares `"bin": { "janus": "./bin/janus.mjs", "serve-web": "./bin/serve-web" }`.
3. `git ls-files -s bin` records `bin/janus.mjs` and `bin/serve-web` as `100755` and `bin/read-log-since.mjs` and `bin/server-log.mjs` as `100644`.

## Existing functionality

1. `janissaryRoot` in `src/janissary-root.ts`, already imported by `src/sandbox/environment.test.ts:6`, gives the install root.

## Implementation steps

1. Add a `describe('install bin/')` block to `src/sandbox/environment.test.ts` with the two cases in Tests, reading `package.json` and `bin/` with `node:fs`. Build with `$janissary/scripts/run.mjs check-diff`.
2. Extend the comment above `DEFAULT_PATH`/`withInstallBin` in `src/sandbox/environment.ts` with one sentence stating the rule. Build with `$janissary/scripts/run.mjs check-diff`.
3. Add one sentence to the PATH paragraph of `product/specs/sandbox.md` stating the rule. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

In `src/sandbox/environment.test.ts`:

- `holds no executable in the install bin/ that is not a declared package bin entry` — covers Requirements 1 and 2: lists `bin/`, keeps files with any of `0o111` set, and expects every one to resolve to a declared target; the two non-executable helpers are skipped by the mode check.
- `declares no package bin entry under a common system command's name` — covers Requirement 3.

Requirements 4 and 5 are documentation and are verified by reading.

## Out of scope

Changing `withInstallBin` to put only the declared entries on PATH, and any check on files added under `bin/` subdirectories.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then `chmod +x bin/server-log.mjs`, rerun `npx vitest run src/sandbox/environment.test.ts`, and confirm the new test fails naming `bin/server-log.mjs`; restore the mode with `chmod -x bin/server-log.mjs` and confirm it passes.
