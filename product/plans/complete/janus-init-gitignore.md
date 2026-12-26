# janus init installs or extends .gitignore

**Complexity: 4/10** — ~30 added lines, 2 files, 7 requirements (p=5.10)

## Goal

`janus init` creates `.janissary/`, a directory that goes on to hold access tokens, logs, workspaces, and other per-run state, but it leaves the project's `.gitignore` alone. A user who runs `git add -A` after setup can commit a token. Init should write a `.gitignore` that keeps that state out of commits, or add the missing rules to the one the project already has. The scope is the init command, its spec, and the public pages that describe it.

## Requirements

1. In a directory with no `.gitignore`, `janus init` creates one. ("janus init should install .gitignore in the repo")
2. In a directory with a `.gitignore` that does not cover `.janissary/`, `janus init` adds its rules at the end and leaves every existing byte unchanged. ("or add to an existing one")
3. When the existing file does not end in a newline, its last rule stays on its own line and keeps working.
4. The installed rules make git ignore everything in `.janissary/`, including tokens and nested directories.
5. The installed rules leave `.janissary/launcher.json` committable.
6. A `.gitignore` that already ignores the whole `.janissary/` directory is left byte for byte as it was, including on a second `janus init`.
7. `janus init` reports that `.gitignore` keeps `.janissary/` state out of commits.

## Design decisions

- The rules are `.janissary/*` followed by `!.janissary/launcher.json`. The setup guide tells users to commit only `launcher.json` from that folder (Assumption 1). A plain `.janissary/` rule would stop git from descending into the directory, so the exception could never apply.
- A file counts as covering the directory when one of its lines is `.janissary` or `.janissary/`, with or without a leading slash, or `.janissary/*`, with or without a leading slash. A narrower line, such as `.janissary/github-token`, does not count.
- A user who ignores the whole directory, or who removes the `launcher.json` exception, made a choice, so init does not add the exception back.
- Init matches lines of text and does not ask git, because it also runs in directories that are not repositories yet (Assumption 2).
- The rules are written from constants in the source. npm leaves `.gitignore` files out of published packages, so a template file could go missing.
- The rules cover only Janissary's own directory. Entries such as `node_modules/` depend on the project and are not init's to choose.

## Preserved behavior

1. A second `janus init` must not overwrite a user's backlog file. Pinned by `is idempotent: running twice does not overwrite existing backlog file content` in `src/project/init.test.ts`.
2. A second `janus init` must not overwrite a user's `launcher.json`. Pinned by `seeds launcher defaults once and preserves a launcher file on later init` in `src/project/init.test.ts`.

## Assumptions

1. `documentation/user-documentation/workflows/creating-a-new-project.md:65` settles what is committable: "from that folder commit only `launcher.json`".
2. `documentation/user-documentation/workflows/creating-a-new-project.md:52` says init "doesn't run `git init` for you", so the target may not be a repository.

## Existing functionality

1. `src/project/init.ts:61` `export function scaffoldProject(projectDir: string)` writes every init file and is where the new step is called.
2. `src/main.ts:66` `if (args.init)` prints the init report.
3. `src/schedule/system/local-exclude.ts:47` `export function ensureSystemScheduleExcluded` honors existing ignore rules, so it adds nothing to `.git/info/exclude` once these rules are present. It needs no change.

## Implementation steps

Add `src/project/gitignore.ts` with one exported function, `installGitignore(projectDir)`. It reads the project's `.gitignore`, treating a missing file as empty, and returns early when a line already covers the directory. Otherwise it appends a short comment and the two rules, first closing an unterminated last line and leaving a blank line after existing content. Run `$janissary/scripts/run.mjs check-diff`.

Call it from `scaffoldProject` in `src/project/init.ts` and update that function's comment. Add a line to the init report in `src/main.ts`: `.gitignore keeps .janissary/ state out of commits.` Run `$janissary/scripts/run.mjs check-diff`.

Update `product/specs/cli.md` under "Scaffolding a new project", and `documentation/user-documentation/workflows/creating-a-new-project.md` where it describes the token step, the init output, the list of what init does, and what to commit. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The terminal output of `janus init` gains one final line, `.gitignore keeps .janissary/ state out of commits.` It is the same whether the file was created, extended, or already sufficient, because it is true in all three cases.

## Tests

`src/project/gitignore.test.ts` runs real git in a scratch repository, so the rules are judged by what git does with them:

- No `.gitignore`: a token, a nested log, and a workspace file are ignored, and `launcher.json` is not (requirements 1, 4, 5).
- An existing file without a final newline: the original text is an unchanged prefix, its last rule still applies, and the token is ignored (requirements 2, 3).
- A file with only `.janissary/github-token`: the rest of the directory becomes ignored (requirement 2).
- Each accepted whole-directory form, including one with Windows line endings: the file is unchanged (requirement 6).

`src/project/init.test.ts`: `scaffoldProject` installs the file, and a second run leaves it unchanged (requirements 1, 6).

The report line is checked by hand under Verification (requirement 7).

## Out of scope

- Installing `config.json` or `known-models.json`, and offering to commit the init files. Each is its own backlog entry.
- Removing files from git that a project already tracks under `.janissary/`.
- Editing `.gitignore` outside `janus init`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run `janus init` on a scratch git repository whose `.gitignore` holds `node_modules/`, create `.janissary/github-token`, and run `git status --short --untracked-files=all`. The output lists `.janissary/launcher.json` and does not list the token. Run `janus init` again and confirm `.gitignore` did not change. A listed token or a duplicated block is a failure.
