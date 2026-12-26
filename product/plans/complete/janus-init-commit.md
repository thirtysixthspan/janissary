# janus init offers to commit the files it created

**Complexity: 6/10** — ~95 added lines, 3 files, 9 requirements, 11 scenarios (p=5.75)

## Goal

`janus init` leaves about twenty new files for the user to find, stage, and commit by hand. Init should ask whether to commit them and do it when the user agrees. The commit must hold init's own files only, because init also runs in repositories where other work is in progress. The scope is the init command, its spec, and the setup page.

## Requirements

1. After writing its files, `janus init` lists the init files that git sees as uncommitted and asks whether to commit them. ("should ask if the init files should be committed to the repo")
2. Answering `y` or `yes` commits the listed files in one commit and reports it.
3. Any other answer, or the end of input, commits nothing and stages nothing.
4. The commit leaves out every file init does not own, including files the user had already staged, which stay staged.
5. The commit leaves out a tracked init file that had uncommitted changes before init ran.
6. Init does not ask when it has nothing to commit, which covers a directory outside any git repository and init files that are already committed.
7. Init does not ask when standard input is not a terminal or has already ended.
8. When git refuses the commit, init reports git's reason and leaves nothing staged.
9. Init files that an earlier run left uncommitted are offered again.

## Design decisions

- The question comes after the files are written, so it can name exactly the files git would commit. Interrupting it leaves the files in place and uncommitted.
- The question about `config.json` still comes before any write.
- The default answer is no, as it is for the other init question.
- Git decides what is uncommitted, so ignored files such as `config.json` never appear in the list.
- Init commits and does not push. Pushing reaches a shared remote, and the request does not ask for it.
- Init does not run `git init`. The setup page already tells the user that (Assumption 1).
- The set of init files is an explicit list, not a scan of the target directories, so a user's own files under `.claude/` or `product/` cannot be committed by accident.

## Preserved behavior

1. An interrupted overwrite question must not leave a half-scaffolded project. Pinned by `writes nothing until the question is answered` in `src/project/init-command.test.ts`.
2. A run without a terminal must not overwrite `config.json`. Pinned by `keeps an existing config without asking when the input is not a terminal` in `src/project/init-command.test.ts`.

## Assumptions

1. `documentation/user-documentation/workflows/creating-a-new-project.md:54` says init "doesn't run `git init` for you".
2. `src/git/status.ts` `export async function changedPaths` resolves to an empty map outside a repository, so "no repository" and "nothing to commit" are one case.

## Existing functionality

1. `src/project/confirm.ts` `export function confirm` asks a yes-or-no question that defaults to no.
2. `src/git/status.ts` `export async function changedPaths` lists uncommitted paths relative to a directory, including below a repository root.
3. `src/git/run.ts` `export function runGit` runs one git command.
4. `src/git/commit.ts` `export async function commitRoot` is not reusable here. It commits everything staged, and it pushes.

## Implementation steps

In `src/project/init.ts`, export `initFilePaths()`, the project-relative path of every file init can write. In `src/project/confirm.ts`, answer no without asking when the input has already ended, since a second question would otherwise wait forever. Run `$janissary/scripts/run.mjs check-diff`.

Add `src/project/init-commit.ts` with `editedInitFiles(projectDir)`, which returns the tracked init files that already have uncommitted changes, and `offerInitCommit(projectDir, edited, terminal)`, which lists the remaining uncommitted init files, asks, commits those paths only, and reports the result. A failed commit unstages the same paths. Run `$janissary/scripts/run.mjs check-diff`.

In `src/project/init-command.ts`, take the snapshot before scaffolding and make the offer after the report. Run `$janissary/scripts/run.mjs check-diff`.

Update `product/specs/cli.md` and `documentation/user-documentation/workflows/creating-a-new-project.md`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. After the report, init prints `Not committed yet:`, one indented path per line, and `Commit these files to git? [y/N] `.
2. The result is one line: `Committed the init files.`, `Left the init files uncommitted.`, or `Could not commit the init files: ` followed by git's message.

## Tests

`src/project/init-commit.test.ts` runs the real command in a scratch git repository with in-memory streams:

- `y` in a new repository: one commit holds every init file and the working tree is clean (requirements 1, 2).
- `n` and end of input: no commit and nothing staged (requirement 3).
- A file the user staged earlier stays staged and out of the commit (requirement 4).
- A tracked backlog file edited before init is neither listed nor committed (requirement 5).
- Init files already committed, and input that is not a terminal: no question (requirements 6, 7).
- Input that ended at the overwrite question: init finishes without a second question (requirement 7).
- A rejecting pre-commit hook: its message is reported and nothing is staged (requirement 8).
- A second run after `n` offers the files again (requirement 9).
- A project below the repository root: the commit holds that project's files (requirement 2).

## Out of scope

- Pushing the commit, creating a branch for it, or running `git init`.
- Committing files init does not own, and a flag that answers the question in advance.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run `janus init` from a terminal in a new git repository and answer `y`. `git log --stat` shows one commit with the init files, and `git status` is clean. Run init again and confirm it does not ask. A second question, or a leftover file in `git status`, is a failure.
