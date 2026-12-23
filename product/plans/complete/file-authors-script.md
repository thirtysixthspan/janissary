# Add a script that lists the authors of a file

**Complexity: 3/10** — 5 requirements, 3 test scenarios, ~60 added lines across 3 new files

## Goal

Someone about to change an unfamiliar file wants to know who to ask. Today that takes a `git log` command and some counting by hand. A maintenance script answers it in one step.

## Requirements

1. `file-authors <path>` prints one line per author, with the author's commit count, name, and latest commit date.
2. The author with the most commits comes first. Authors with the same count are listed by name.
3. `--since <date>` counts only commits made after that date.
4. A call without exactly one path prints `Usage: file-authors [--since <date>] <path>` to stderr and exits 1.
5. `product/specs/script-runner.md` describes the script.

## Design decisions

- **The grouping is a pure function.** `summarizeAuthors` in `scripts/author-summary.mjs` takes the log lines and returns the authors, so it's tested without a repository.
- **The script reads history with `git log`.** It adds no dependency.

## Preserved behavior

None found

## Assumptions

1. The runner finds a new script by its file name: `product/specs/script-runner.md` "The runner tries `<name>.mjs`, then `<name>.sh`, then `<name>` exactly".

## Existing functionality

1. Scripts that read git history through a child process: `scripts/changed-files.mjs` `fromGit`.

## Implementation steps

1. Add `summarizeAuthors` and its tests. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add `scripts/file-authors.mjs`, which parses the arguments, reads the log, and prints the summary. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Describe the script in `product/specs/script-runner.md`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

In `scripts/author-summary.test.mjs`:

- "counts the commits each author made" (requirement 1)
- "keeps the latest commit date for each author" (requirement 1)
- "lists the author with the most commits first" (requirement 2)

## Out of scope

- Grouping one person's several names or email addresses.
- Listing the authors of a directory's files one file at a time.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Run `./scripts/run.mjs file-authors README.md`. Expect one line per author, with the most frequent author first.
