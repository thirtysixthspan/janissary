<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The plan's test for listing the author with the most commits first was never written.

Severity: 4/10, Risk: 4/10

The Tests section of `product/plans/complete/file-authors-script.md` names three tests for `scripts/author-summary.test.mjs`. Two of them exist. The third, "lists the author with the most commits first", is missing, so nothing in the file checks the order of the authors that `summarizeAuthors` in `scripts/author-summary.mjs` returns.

The order could change or be wrong from the start, and the suite would still pass.


* The pull request description claims the file-authors script follows a file across renames, but the script reads only the history of the current path.

Severity: 7/10, Risk: 6/10

The description's "What" section says "The script follows a file across renames, so a moved file keeps its earlier authors." The only history read is the `execSync` call in `scripts/file-authors.mjs`, which runs `git log`, an optional `--since`, `--format="%as %an"`, and `-- "<file>"`. It passes no `--follow`, and nothing else in the script looks up an earlier path, so commits made under an old name are never passed to `summarizeAuthors` in `scripts/author-summary.mjs`. Neither the plan, `product/plans/complete/file-authors-script.md`, nor the new section of `product/specs/script-runner.md` mentions renames, and the plan's `Out of scope` list doesn't defer them. Moves are common in this repository: `src/client-connection.ts` became `src/client/connection.ts`, and `src/search-matches.ts` became `src/search/matches.ts`. `scripts/author-summary.test.mjs` covers only the grouping of supplied log lines, and no test covers the `git log` command or a renamed file.

Someone who checks a moved file gets a list that silently leaves out everyone who worked on it before the move, and may see only the person who moved it. Because the description says earlier authors are kept, they have no reason to doubt the list and ask the wrong person. A reviewer relying on the description would approve a feature that isn't there.


* The pull request description never mentions that the file-authors script rejects a since option that has no date, with its own error message instead of the usage line.

Severity: 2/10, Risk: 2/10

`parseSince` in `scripts/file-authors.mjs` returns the error `--since needs a date` when `--since` is the last argument, when the value after it starts with `-`, or when `--since=` is empty. The script then prints `file-authors: --since needs a date` to stderr and exits 1, without the usage line. The description covers the option only with "`--since <date>` limits the count to recent work", and its one failure example is "A call without a path prints the usage line and exits 1". `scripts/author-summary.test.mjs` tests only `summarizeAuthors`, so no test covers argument parsing or this message.

A reviewer who reads the description learns of one failure mode and won't know to check the second. A call such as `file-authors --since` has no path, yet it prints a different message from the one the description gives for a call without a path. The untested message could later change or break without anyone noticing that it was intended.


* The author summary sorts authors by name alone, so the author with the most commits is not listed first.

Severity: 7/10, Risk: 6/10

Requirement 2 of `product/plans/complete/file-authors-script.md` says "The author with the most commits comes first. Authors with the same count are listed by name." `summarizeAuthors` in `scripts/author-summary.mjs` returns `[...authors.values()].toSorted((a, b) => a.name.localeCompare(b.name))`, which never compares `commits`. Its only production caller, `scripts/file-authors.mjs`, prints the authors in the order it receives them and takes the date in its first output line from `summary[0]`, so nothing corrects the order later. The new section of `product/specs/script-runner.md` also says the script "puts the author with the most commits first". `scripts/author-summary.test.mjs` never checks the order, and in its sample log the busiest author, Ada Marsh, also comes first alphabetically. The plan's own check against `README.md` does not expose the defect either, because that file's history has a single author name.

Someone who reads the first line as the person to ask is sent to whoever comes first in the alphabet, perhaps a one-time contributor. The output looks plausible, so the mistake is easy to miss, and the spec tells readers to trust the order.


* The script prints a heading line before the authors that neither the plan nor the script runner spec mentions.

Severity: 2/10, Risk: 2/10

Requirement 1 of `product/plans/complete/file-authors-script.md` says "`file-authors <path>` prints one line per author", and the plan's second verification step runs the script on `README.md` and expects "one line per author, with the most frequent author first". `scripts/file-authors.mjs` first prints `${file}: ${summary.length} author(s), first listed last committed on ${summary[0].last}`, then one indented line per author. The new section "Listing a file's authors" in `product/specs/script-runner.md` repeats the plan's wording and leaves the heading out, so the spec does not describe the script's actual output. `scripts/author-summary.test.mjs` covers only the grouping function, and no test covers the printed output.

Someone who follows the plan's verification sees an extra line they were not told to expect. A script that relies on the spec and counts or parses the output as one line per author would treat the heading as an author.


* Calling the script with only a bare since flag prints a different error instead of the promised usage line.

Severity: 2/10, Risk: 2/10

Requirement 4 of `product/plans/complete/file-authors-script.md` says "A call without exactly one path prints `Usage: file-authors [--since <date>] <path>` to stderr and exits 1", and `product/specs/script-runner.md` says the same. In `scripts/file-authors.mjs`, `parseSince` returns the error `--since needs a date` when the flag has no value, and the check after it prints `file-authors: --since needs a date` instead of `USAGE` whenever an error is set. `file-authors --since` and `file-authors --since=` both contain no path, yet neither prints the usage line. Both still write to stderr and exit 1. No test covers argument parsing in `scripts/file-authors.mjs`.

The person making this mistake gets a message that never mentions the missing path or shows the full call, so they may need a second failed attempt to learn it. The plan and spec will also stay wrong about this case for anyone who tests against them.


* The file-authors script crashes with a TypeError when no commit matches the path or the date limit.

Severity: 6/10, Risk: 6/10

`scripts/file-authors.mjs` passes the `git log` lines to `summarizeAuthors` and then prints a heading that reads `summary[0].last` with no check that the summary has an entry. `git log -- <path>` exits successfully with no output when the path is mistyped, untracked, or newly added but uncommitted, and when `--since` excludes every commit. `summarizeAuthors` in `scripts/author-summary.mjs` then returns an empty array, so `summary[0]` is `undefined` and reading `.last` throws. An unrecognized option such as `--help` ends the same way, because `parseSince` keeps it as the path. The spec section "Listing a file's authors" in `product/specs/script-runner.md` doesn't say what an empty result prints. `scripts/author-summary.test.mjs` tests only a non-empty log, and no test runs `scripts/file-authors.mjs`.

A typo in the path or a quiet period on a file gives the user a Node stack trace instead of an answer. They can't tell a wrong path from a file with no recent commits, and a caller sees a failure where the correct answer is "no authors".


* The file-authors script passes the since date to git unchecked, so an invalid date is accepted and a plain date cuts off partway through the day.

Severity: 4/10, Risk: 4/10

`parseSince` in `scripts/file-authors.mjs` rejects only a missing value, an empty value, or a separate value that starts with `-`. Anything else goes straight to `git log --since`. Git doesn't reject text it can't parse: `git rev-parse --since=garbage` resolves to the current time, which excludes all past commits and leads to the empty-result crash in the same script. Git also fills in the current time of day for a date without one. `git rev-parse --since=2026-12-01` resolved to December 1 at the hour, minute, and second the command ran, not to a day boundary. The spec, `product/specs/script-runner.md`, says `--since <date>` "counts only commits made after that date". No test covers `parseSince` or the date limit.

The same command can give different counts in the morning and the evening, because commits from the named day drop out as the day goes on. A mistyped date is treated as a valid limit that matches nothing, so even once the crash is fixed the user would be told a file has no recent authors.


* The file-authors script does not handle a failed git command and prints a raw Node stack trace.

Severity: 3/10, Risk: 3/10

`scripts/file-authors.mjs` calls `execSync` for `git log` at the top level with no error handling. The call throws when the working directory isn't in a git repository, the path lies outside the repository, the branch has no commits yet, git isn't installed, or the output exceeds the default `execSync` buffer. The uncaught error prints a stack trace and the error object, after git's own message if there is one. The script's `--since` error, in contrast, prints one line prefixed with `file-authors:`. `product/specs/script-runner.md` says runner scripts load from the installation but act on the working directory, so running one outside a repository is a reachable case. No test runs `scripts/file-authors.mjs`.

The exit status is still nonzero, so callers notice the failure, but the cause is buried in internal details. Someone who passes a path from another checkout is likely to read the output as a bug in the script.


* The file-authors script filters commits by committer date but prints author dates, so a limited run can show a date before the limit.

Severity: 2/10, Risk: 2/10

`scripts/file-authors.mjs` limits history with `git log --since`, which compares committer dates, and prints `%as`, which is the author date. `summarizeAuthors` in `scripts/author-summary.mjs` reports the latest of those author dates. The two differ after a rebase, an amend, or a cherry-pick. This repository's history has such commits: `d51269123` was authored on 2026-11-20 and committed on 2026-11-21, and `e1d57cc57` was authored on 2026-10-11 and committed on 2026-10-12. Neither the plan, `product/plans/complete/file-authors-script.md`, nor the section in `product/specs/script-runner.md` says which date is meant. The tests in `scripts/author-summary.test.mjs` use prepared lines with a single date, so none covers a commit whose two dates differ.

An author can be listed under `--since` with a latest commit date earlier than the limit, which looks like a broken filter. Old work that was recently rebased also counts as recent, which can point the user to someone who hasn't touched the file for some time.


* The file-authors script copies the existing base-ref option parser instead of sharing one parser for an option that takes a value.

Severity: 5/10, Risk: 4/10

`parseSince` in `scripts/file-authors.mjs` is a line-for-line copy of `parseBaseRef` in `scripts/base-ref.mjs`. Both use the same loop, the same `--flag=value` and `--flag value` branches, the same empty-value and leading-dash checks, and the same `rest` and `error` result shape. Only the flag name, the result key, and the message (`--since needs a date` against `--base needs a git ref`) differ. `parseBaseRef` is exported, and both `scripts/check-diff.mjs` and `scripts/lint-files.mjs` import it, so sharing option parsing between scripts is already the practice here. No helper takes the flag name and message as parameters, and the diff adds a second private copy rather than that helper. `scripts/base-ref.test.mjs` covers both argument forms, the absent flag, and the missing value for `parseBaseRef`. No test covers the copy.

A fix to how one parser treats a repeated flag, an empty value, or a value starting with a dash will not reach the other, so maintenance scripts will drift apart in how they read the same style of option. The next script with a valued option has two copies to imitate and is likely to add a third.


* The file-authors script's argument parsing, usage error path, and history read arrive with no test.

Severity: 5/10, Risk: 4/10

`scripts/file-authors.mjs` parses `--since` in both its forms, rejects a missing date, rejects any call without exactly one path, exits 1 on those errors, and builds the `git log` call from the result. The only test file the diff adds, `scripts/author-summary.test.mjs`, calls `summarizeAuthors` from `scripts/author-summary.mjs` and never reaches this script. `parseSince` is not exported, and the script parses `process.argv`, runs git, and prints at the top level, so a test cannot import its parser without running the whole script. Other scripts show both ways of covering this logic: `scripts/base-ref.test.mjs` tests an extracted parser directly, and `scripts/lint-files.test.mjs` and `scripts/pr-commit-research.test.mjs` run a script as a child process. `scripts/git-fixture.mjs` already supplies scratch repositories for tests. `ai/guidelines/testing-practices.md` asks for tests of "the normal case, relevant boundaries, and error paths". The Tests section of `product/plans/complete/file-authors-script.md` names no test for requirement 3 (`--since`) or requirement 4 (the usage line and exit status), so this gap is separate from the missing ordering test the plan does name.

A change could drop the date filter, accept two paths, or exit 0 on a usage error, and the suite would still pass. Replacing the copied parser or the shell command later would also have no test to show that the script's behavior held.


* The file-authors script puts its path argument and its since date into a shell command string, so shell syntax in either value is executed.

Severity: 8/10, Risk: 8/10

`scripts/file-authors.mjs` builds its git call as one string, `git log ${range}--format="%as %an" -- "${file}"`, and passes it to `execSync`, which runs it through a shell. `file` is the positional argument and `range` holds the `--since` value. Both come straight from `process.argv`. `parseSince` only rejects an empty date in the `--since=` form, and a missing date or one that starts with `-` in the two-argument form. The only check on the path is that there is exactly one. The double quotes around each value don't stop `$(...)` or backtick substitution, and a double quote inside a value ends the quoting. A path such as `docs/$(command).md`, single-quoted correctly by the caller, therefore still runs `command`. `scripts/run.mjs` doesn't add a shell of its own: it forwards arguments unchanged through `execFileSync` with an argument array, so the injection arises in this script. It is the only use of `execSync` under `scripts/`. The existing git reader the plan cites, `fromGit` in `scripts/changed-files.mjs`, uses `execFileSync` with an argument array and has no such hole, and `scripts/pr-commit-research.mjs` and `scripts/release.mjs` do the same. `.claude/settings.json` allows `Bash(./scripts/run.mjs *)`, and `.codex/rules/default.rules` has a rule for the same runner, so agents call these scripts under a standing command rule. The security lint rules cover only `src/` and `web/src/`, so lint doesn't flag the call. `scripts/author-summary.test.mjs` tests only `summarizeAuthors`, and no test runs `scripts/file-authors.mjs` or passes it a value with shell metacharacters.

Git allows file names that contain `$(...)`, backticks, and quotes, so a contributor can commit a file whose name is a command. Anyone, or any agent, that asks who wrote that file then runs the command with their own privileges, even after quoting the name properly. Because the runner is already allowed for agents, the injected command can run without the permission prompt it would otherwise face, which exposes local credentials and the working tree. The script also becomes a precedent for shell-string git calls that later scripts may copy.


* The test for counting each author's commits checks only how many authors come back, never any commit count.

Severity: 6/10, Risk: 4/10

This misses *Tests what its title claims* and *Asserts the specific result*. In `scripts/author-summary.test.mjs`, the test "counts the commits each author made" calls `summarizeAuthors` from `scripts/author-summary.mjs` with four log lines, three by Ada Marsh and one by Ben Okoro. Its only assertion is that the result has length 2. Requirement 1 in `product/plans/complete/file-authors-script.md` promises "one line per author, with the author's commit count, name, and latest commit date", so the fixture should give 3 commits for Ada Marsh and 1 for Ben Okoro. The test reads neither the `commits` nor the `name` field. The only other test in the file doesn't read them either, and no other test uses `summarizeAuthors`.

Someone could delete the `author.commits += 1` line, or start the count at 1 so that every total is one too high, and the suite would still pass. The script would then print wrong counts and could point a reader to the wrong person to ask.


* The test for keeping each author's latest commit date checks only that the first author's date is defined.

Severity: 6/10, Risk: 4/10

This misses *Asserts the specific result* and *Rejects a wrong implementation*. In `scripts/author-summary.test.mjs`, the test "keeps the latest commit date for each author" takes the first entry that `summarizeAuthors` in `scripts/author-summary.mjs` returns and asserts that its `last` field is defined. Requirement 1 in `product/plans/complete/file-authors-script.md` promises each author's "latest commit date", which for this fixture is 2026-11-30 for Ada Marsh and 2026-11-12 for Ben Okoro. The test checks neither date and never looks at the second author. The fixture also lists each author's newest commit first, so the assignment behind `if (last > author.last)` that replaces an older date never runs. Even an exact date assertion on this fixture would pass without that branch. No other test covers the date.

Reversing the comparison so that the function keeps the oldest date, or deleting it, would still pass. The script prints author dates (`%as`), which can be out of order in the log after a rebase or cherry-pick, so a lost comparison would show a stale date for someone who worked on the file recently.
