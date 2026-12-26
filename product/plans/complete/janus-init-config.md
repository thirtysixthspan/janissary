# janus init installs a default config.json and asks before overwriting

**Complexity: 5/10** — ~75 added lines, 2 files, 8 requirements, 9 scenarios (p=5.44)

## Goal

A project set up with `janus init` has no `.janissary/config.json` until the app first launches, so the user cannot review or change settings before that launch. Init should write the file with the system defaults. When the file already exists, init should ask before replacing it, because the file may hold hand-made settings. The scope is the init command, its spec, and the public pages that describe it.

## Requirements

1. When `.janissary/config.json` does not exist, `janus init` creates it without asking. ("should install .janissary/config.json with system defaults unless one exists")
2. The installed file has the same content as the one the first launch creates. ("with system defaults")
3. When the file exists, `janus init` asks whether to overwrite it. ("if one exists, it should ask if it is okay to overwrite")
4. Answering `y` or `yes`, in any letter case, replaces the file with the defaults.
5. Any other answer, including an empty one or the end of input, leaves the file byte for byte as it was.
6. When standard input is not a terminal, init does not ask and leaves an existing file as it was.
7. Init reports whether it installed, overwrote, or kept the file.
8. The question comes before init writes anything, so cancelling with `Ctrl+C` leaves the project unchanged.

## Design decisions

- The default content comes from one function in `src/config.ts` that `loadConfig` also uses, so an initialized project and a launched one cannot start with different settings.
- The question defaults to no, because yes discards the user's settings.
- With no terminal, keeping the file is the only answer that neither hangs a script nor loses data (Assumption 1).
- The prompt leaves the terminal in its normal line mode, so `Ctrl+C` ends the process as it does for any command.
- The init flow and its report move from `src/main.ts` into a module under `src/project/`, because boot dispatches and the feature owns its behavior.
- `config.json` stays ignored by the `.gitignore` rules init installs. Committing it is not part of this request.

## Preserved behavior

1. The first launch must still create a default `config.json` when none exists. Pinned by `creates a default config.json when none exists` in `src/config.test.ts`.
2. A second `janus init` must not overwrite a user's `launcher.json`. Pinned by `seeds launcher defaults once and preserves a launcher file on later init` in `src/project/init.test.ts`.

## Assumptions

1. `bin/janus.mjs:35` `const foregroundCommands = new Set(['stop', 'init', 'remote-serve'])` runs init with inherited standard streams, so a question reaches the user's terminal and a piped run is visible as such.

## Existing functionality

1. `src/config.ts` `export function loadConfig` writes the default file when it is missing and holds the serialization to share.
2. `src/project/init.ts` `export function scaffoldProject` does the rest of the scaffold and returns the directories to report.
3. `src/atomic-write.ts` `export function atomicWriteFile` replaces a file without leaving a partial one.

## Implementation steps

In `src/config.ts`, export `defaultConfigContent()`, which returns the serialized defaults without the `notifications` key, and have `loadConfig` write its result. Run `$janissary/scripts/run.mjs check-diff`.

Add `src/project/confirm.ts` with `confirm(question, terminal)`, which asks one yes-or-no question on the given input and output streams and resolves to a boolean. It resolves to false without asking when the input is not a terminal. Run `$janissary/scripts/run.mjs check-diff`.

Add `src/project/init-command.ts` with `runInit(projectDir, terminal)`. It settles the config question, calls `scaffoldProject`, writes the config when it is missing or approved, and prints the report. `src/main.ts` awaits it in place of its inline init code. Run `$janissary/scripts/run.mjs check-diff`.

Update `product/specs/cli.md`, `product/specs/application-config.md`, and the setup, configuration, and startup pages in `documentation/user-documentation/`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The question reads `.janissary/config.json already exists. Overwrite it with the default settings? [y/N] ` and takes one line of input.
2. The report gains one final line: `Installed .janissary/config.json with the default settings.`, `Overwrote .janissary/config.json with the default settings.`, or `Kept the existing .janissary/config.json.`

## Tests

`src/project/init-command.test.ts` runs the real command against a scratch directory with in-memory streams:

- No file: it is created without a question, matches what `loadConfig` writes in a fresh directory, and is reported as installed (requirements 1, 2, 7).
- `y` and `YES`: the question appears and the file is replaced and reported (requirements 3, 4, 7).
- `n`, an empty line, `yep`, and end of input: the file is unchanged and reported as kept (requirements 5, 7).
- Input that is not a terminal and holds `y`: no question, and the file is unchanged (requirement 6).
- While the question is open, nothing has been scaffolded (requirement 8).

## Out of scope

- Merging defaults into an existing file. Launch already fills in the keys it needs.
- Installing `notifications.json` or `known-models.json`, and offering to commit the init files.
- A flag that answers the question in advance.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run `janus init` in a scratch directory from a terminal, edit `.janissary/config.json`, and run it again. Answering with Enter keeps the edit and prints `Kept the existing .janissary/config.json.` Answering `y` restores the defaults. A lost edit after Enter, or a missing question, is a failure.
