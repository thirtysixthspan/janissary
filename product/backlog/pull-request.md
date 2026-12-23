<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The plan's test for listing the author with the most commits first was never written.

Severity: 4/10, Risk: 4/10

The Tests section of `product/plans/complete/file-authors-script.md` names three tests for `scripts/author-summary.test.mjs`. Two of them exist. The third, "lists the author with the most commits first", is missing, so nothing in the file checks the order of the authors that `summarizeAuthors` in `scripts/author-summary.mjs` returns.

The order could change or be wrong from the start, and the suite would still pass.


* The pull request description claims the file-authors script follows a file across renames, but the script loses every author who worked on the file only before it was renamed.

Severity: 7/10, Risk: 6/10

The description's "What" section says "The script follows a file across renames, so a moved file keeps its earlier authors." The only history read is the `execSync` call in `scripts/file-authors.mjs`, which runs `git log` limited to the given path without `--follow`, so git stops at the commit that gave the file its current name. Nothing else in the script or in `summarizeAuthors` in `scripts/author-summary.mjs` looks up an earlier path. Renames are common in this repository: `src/search-matches.ts` moved to `src/search/matches.ts`, for example. The plan `product/plans/complete/file-authors-script.md` neither promises rename support nor lists it as out of scope, and the new section of `product/specs/script-runner.md` doesn't mention it. `scripts/author-summary.test.mjs` tests the grouping on prepared log lines, and no test covers a renamed file.

For a moved file, the script can name the person who did the move as the main or only author and leave out the people who wrote the code. The output gives no hint that history was cut off, so a reader who trusts the description asks the wrong person.


* The pull request description never mentions that the file-authors script rejects a since option without a date, with an error of its own instead of the usage line.

Severity: 2/10, Risk: 2/10

The description says only that "`--since <date>` limits the count to recent work", and its one failure example is a call without a path, which prints the usage line. `parseSince` in `scripts/file-authors.mjs` adds a second failure. When `--since` is the last argument, is followed by a value starting with `-`, or is written as `--since=` with nothing after it, the script prints `file-authors: --since needs a date` to stderr and exits 1. No test covers `parseSince` or either error path, because `scripts/author-summary.test.mjs` imports only `summarizeAuthors`.

A reviewer working from the description doesn't know this branch exists, so its message and its precedence over the usage line can ship unexamined. The effect is small, because the call still fails visibly with a non-zero status.


* The author summary sorts authors by name only, so the author with the most commits isn't listed first.

Severity: 8/10, Risk: 7/10

Requirement 2 of `product/plans/complete/file-authors-script.md` says "The author with the most commits comes first. Authors with the same count are listed by name." `summarizeAuthors` in `scripts/author-summary.mjs` returns the authors through `toSorted((a, b) => a.name.localeCompare(b.name))`, which never compares `commits`. `scripts/file-authors.mjs` prints that array in the order it receives it, so nothing later corrects the order. The "Listing a file's authors" section of `product/specs/script-runner.md` also says the script "puts the author with the most commits first", which is false for this code. The two tests in `scripts/author-summary.test.mjs` don't check order, and in their shared `LOG` fixture Ada Marsh is first both by name and by count, so the fixture couldn't expose the fault.

The script exists to tell someone who to ask about a file. On any file with several authors it can put a one-commit contributor at the top, and a reader who trusts the spec asks the wrong person.


* The test named for counting each author's commits checks only how many authors are returned, never a commit count.

Severity: 6/10, Risk: 5/10

The Tests section of `product/plans/complete/file-authors-script.md` names "counts the commits each author made" as cover for requirement 1, which promises "one line per author, with the author's commit count, name, and latest commit date". The test with that name in `scripts/author-summary.test.mjs` asserts only `expect(summarizeAuthors(LOG)).toHaveLength(2)`, so it misses *Tests what its title claims* and *Asserts the specific result* in `ai/guidelines/test-standards.md`. It never reads the `commits` field that `summarizeAuthors` in `scripts/author-summary.mjs` builds, although the fixture gives Ada Marsh three commits and Ben Okoro one. The file's other test reads only `last`, so no test checks a count or a name.

Someone could delete the line that increments `commits`, start the count at 1, or drop the field, and the suite would still pass. The script would then print wrong counts under a test name that says they are checked.


* The test named for keeping each author's latest commit date checks only that the first author has some date.

Severity: 6/10, Risk: 5/10

The Tests section of `product/plans/complete/file-authors-script.md` names "keeps the latest commit date for each author" as cover for requirement 1. The test with that name in `scripts/author-summary.test.mjs` takes the first author and asserts `expect(first.last).toBeDefined()`, so it misses *Asserts the specific result* and *Rejects a wrong implementation* in `ai/guidelines/test-standards.md`. For this log the latest dates are 2026-11-30 for Ada Marsh and 2026-11-12 for Ben Okoro, but any date passes and the second author is never checked. `summarizeAuthors` in `scripts/author-summary.mjs` keeps the later date through the comparison `last > author.last`. The `LOG` fixture lists each author's newest commit first, so that comparison never has to replace a date, and an exact assertion on this fixture alone would still pass with it deleted. No other test checks a date.

The comparison could be reversed or removed and the suite would still pass, so the script could report an old date as an author's latest and make an active author look long gone.


* The file-authors script prints a heading line that neither the plan nor the script runner spec describes.

Severity: 2/10, Risk: 2/10

Requirement 1 of `product/plans/complete/file-authors-script.md` says "`file-authors <path>` prints one line per author, with the author's commit count, name, and latest commit date", and its second verification step expects "one line per author" from `./scripts/run.mjs file-authors README.md`. Before the author lines, `scripts/file-authors.mjs` prints an extra line holding the path, the number of authors, and the text "first listed last committed on" with a date. The "Listing a file's authors" section of `product/specs/script-runner.md` repeats the one-line-per-author wording and doesn't mention the heading. No test covers the script's output.

Someone who follows the spec and counts or parses the output lines gets one more than the number of authors, and a later change can alter or drop the heading with no record of whether it was intended.


* A file-authors call that ends in a bare since option with no path prints a different error instead of the promised usage line.

Severity: 2/10, Risk: 2/10

Requirement 4 of `product/plans/complete/file-authors-script.md` says "A call without exactly one path prints `Usage: file-authors [--since <date>] <path>` to stderr and exits 1", and the "Listing a file's authors" section of `product/specs/script-runner.md` says the same. In `scripts/file-authors.mjs`, `parseSince` returns the error `--since needs a date` when the option has no value, and the check after it prints that error in place of `USAGE`. So `file-authors --since` and `file-authors --since=`, which hold no path at all, print `file-authors: --since needs a date` with no usage line. The exit status is still 1. No test covers argument parsing, and neither the plan nor the spec mentions this second message.

The spec misstates what the command prints, and a caller who gets the option wrong never sees the form the command expects.


* The file-authors script crashes with a TypeError when no commit matches the path or the since date.

Severity: 6/10, Risk: 6/10

`scripts/file-authors.mjs` runs `git log` for the path, passes the lines to `summarizeAuthors` in `scripts/author-summary.mjs`, and then prints a heading that reads `summary[0].last` without checking that the summary has an entry. For a path with no history, `git log` prints nothing and exits 0, so nothing earlier stops the run. `summarizeAuthors([])` returns an empty array, and `summary[0].last` throws. This happens for a mistyped path, a new file not yet committed, an unrecognized option given alone such as `--help`, which `parseSince` treats as the path, and a valid file with no commits after the `--since` date. `scripts/author-summary.test.mjs` only passes a populated log to `summarizeAuthors`, and no test covers the script or an empty history.

"No commits since that date" is an ordinary answer for a quiet file, yet the user gets a Node stack trace about reading `last` of undefined. They can't tell a mistyped path from a file with no recent work, and will likely take the script to be broken.


* The file-authors script reports a failed git command as an uncaught exception with a stack trace.

Severity: 4/10, Risk: 3/10

`scripts/file-authors.mjs` calls `execSync` for `git log` with no error handling. `git log` exits 128 for a path outside the repository, and it also fails when the working directory isn't a repository or the repository has no commits. `execSync` then throws, so Node prints an uncaught error, with its stack and the child-process fields, after git's own `fatal:` line. The script's argument errors, by contrast, print one line and exit 1. `product/specs/script-runner.md` says scripts load from the installation but act on the working directory, so running outside a suitable repository is a reachable case. No test covers `scripts/file-authors.mjs`.

The one useful line from git is buried in a stack dump that looks like a bug in the script. An agent or person running it from the wrong directory may debug the script instead of correcting the path or directory.


* The file-authors script gives a date-only since value the current time of day, so it drops part of that day's commits.

Severity: 3/10, Risk: 4/10

`parseSince` in `scripts/file-authors.mjs` returns the date as typed, and the script passes it to `git log --since`. Git fills in a missing time with the current time of day: `git rev-parse --since=2026-12-01`, run at 09:19:56 local time, gave the timestamp for 09:19:56 on December 1, not midnight. The usage line asks for `<date>`, so a plain date is the expected input, and `product/specs/script-runner.md` says only that the option counts commits made after that date. Neither the script nor the spec mentions a time of day. No test covers `--since`.

The same command on an unchanged repository can report different counts in the morning and the evening, and commits from the boundary day come and go. Someone comparing two runs would see authors or counts change for no visible reason.


* The file-authors script accepts a since value that isn't a date and silently treats it as the current time.

Severity: 3/10, Risk: 3/10

`parseSince` in `scripts/file-authors.mjs` rejects only a missing or empty value, or a separate value that starts with a dash. Any other text goes to `git log --since`. Git's date parser doesn't reject unknown text: `git log --since='notadate' --format='%as' -- 'README.md'` printed no commits and exited 0, although the file has history. A mistyped date therefore filters out all existing commits, and the script reports no date error. At present the run then ends in the crash on an empty summary, but handling the empty summary alone would turn a bad date into a believable "no commits" answer. No test covers argument parsing or an invalid date.

A typo in the date reads as evidence that nobody has worked on the file recently. The user has no cue that the filter was wrong and may stop looking for the person to ask.


* The file-authors script copies the existing base-ref option parser line for line to parse its since option, instead of sharing one parser for an option that takes a value.

Severity: 4/10, Risk: 3/10

`parseSince` in `scripts/file-authors.mjs` repeats the body of `parseBaseRef` in `scripts/base-ref.mjs`. Both have the same index loop, the same `--flag=value` branch with an empty-value check, the same `--flag value` branch that rejects a missing value or one starting with `-`, the same `rest` array, and the same returned shape of value, `rest`, and `error`. Only the flag name, the value's property name, and the error text differ. `parseBaseRef` is exported, is already imported by `scripts/lint-files.mjs` and `scripts/check-diff.mjs`, and has its own tests in `scripts/base-ref.test.mjs`. Its flag name is hard-coded, so no parser that takes the flag as a parameter exists to share. The "Existing functionality" section of `product/plans/complete/file-authors-script.md` lists only `fromGit` and doesn't mention this parser.

A fix to how option values are read, such as handling a repeated flag or a value that starts with a dash, has to be made in two places, and the copy is easy to miss. The next script with a valued option has two precedents for copying the loop and none for sharing it.


* The file-authors script's argument parsing and usage-error path arrive with no test, in a module whose parser can't be imported on its own.

Severity: 5/10, Risk: 4/10

`parseSince` in `scripts/file-authors.mjs` handles two spellings of `--since`, the missing-value errors, and the collection of the remaining arguments. The top-level code then chooses between the usage line and a `--since` error, and exits 1. No test covers any of this: `scripts/author-summary.test.mjs` is the only test file the change adds, and it calls only `summarizeAuthors` from `scripts/author-summary.mjs`. `parseSince` isn't exported, and importing its module parses `process.argv` and can exit the process, so a test can't call the parser directly without moving it. `scripts/base-ref.test.mjs` covers the equivalent `parseBaseRef` branch by branch. `ai/guidelines/testing-practices.md` asks for "the normal case, relevant boundaries, and error paths", and `ai/guidelines/architecture-principles.md` asks for a pure parser kept apart from the code that runs effects. The plan names no test for its requirements 3 and 4, which cover `--since` and the usage error.

A change to the parser can swallow the path as a date, accept a missing value, or exit 0 on bad usage while the suite stays green. The spec section in `product/specs/script-runner.md` promises the `--since` filter, the usage line, and the exit status, and nothing would show when the script stops keeping those promises.


* The file-authors script builds its git log command as a shell string from the raw path and since value, so shell syntax in either argument is executed.

Severity: 8/10, Risk: 8/10

`scripts/file-authors.mjs` takes `file` and `since` from `process.argv` and interpolates both into the string it passes to `execSync`, which runs it through a shell. The double quotes around each value don't stop `$(...)` or backticks from being expanded, and a `"` inside the value ends the quoting. A file named `$(some-command).md` therefore runs `some-command` when its path is passed, even if the caller quoted the path correctly in their own shell. The `--` before the path only stops git from reading it as an option, and `parseSince` never looks at shell syntax. `scripts/run.mjs` passes arguments on through `execFileSync` with an argument array, so the hostile text reaches this script intact. This is the only use of `execSync` under `scripts/`. The other scripts there that run git, such as `scripts/changed-files.mjs`, `scripts/pr-commit-research.mjs`, and `scripts/release.mjs`, call `execFileSync` with an argument array and no shell. The plan `product/plans/complete/file-authors-script.md` names `fromGit` in `scripts/changed-files.mjs` as the existing way to read git history, but that function is private to its module, and the new script neither shares it nor follows its shape. No test runs `scripts/file-authors.mjs` or passes a path or date containing shell syntax.

Git permits file names that contain shell syntax, so a contributor's branch or a cloned repository can carry a file whose name runs a command as whoever looks up its authors, with that person's or agent's access to files and credentials. Agents are especially exposed: `.claude/settings.json` pre-approves `Bash(./scripts/run.mjs *)` and `Bash($janissary/scripts/run.mjs *)`, so the injected command can run under an approval meant only for the repository's trusted scripts. A later script that copies this one would spread the pattern.
