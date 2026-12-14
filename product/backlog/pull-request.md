<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle a gitignored referenced path with a non-ASCII or backslash name, which the ignore skip currently reports as missing.

Existing Issue: gitIgnoredPaths compares raw candidate paths against the stdout lines of git check-ignore --stdin, but git C-style quotes output paths containing non-ASCII or backslash characters, so an ignored candidate whose name needs quoting never matches the returned set and its would-be report survives as a false missing-reference error. Severity: 3/10

Existing Risk: 3/10 - A Markdown file that references a gitignored scratch file with a non-ASCII name gets a false not-found error that no ignore rule can silence, except renaming the file or the reference.

Proposal Risk: 1/10 - With NUL-terminated check-ignore input and output the comparison is exact for every candidate, leaving only the residual risk that an old git binary lacks the mode, which the lint's existing git dependency already assumes.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2540 "gitignore skip misses quoted non-ASCII candidate paths". In agent-lint/src/rules/missing-task-reference/rule.ts, change gitIgnoredPaths to pass -z alongside --stdin to git check-ignore, join the deduplicated candidates with NUL characters (with a trailing NUL) instead of newlines as its standard input, and split stdout on NUL while filtering empty entries instead of splitting on newline; keep the fixed argument list, no shell, and candidates on stdin only, so the injection posture is unchanged and the exit-status handling stays as it is. Add a fixture token in agent-lint/src/rules/missing-task-reference/fixtures/main.md naming a missing file under the existing ignored/ fixture directory with a non-ASCII segment, and a test in agent-lint/src/rules/missing-task-reference/rule.test.ts expecting no violation at that line; the existing gitignore cases (absent ignored path, token-case ignored path, missing paths around an ignored path, and the outside-worktree path) must keep passing untouched. Verify with the agent-lint package's own test, typecheck, and lint commands.
