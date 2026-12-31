# Git

Guidance extracted from duplicated blocks. Read it in full at the point of reference and apply the section named there in the calling task’s context.

## Recognize the pull request from context

**Otherwise, recognize the pull request from context.** Run `gh pr view --json state,number,headRefName,url` with no argument — it resolves the pull request for the branch currently checked out. If that finds nothing, run `gh pr list --state open --json number,title,headRefName,url` and take the pull request only when **exactly one** is open. With zero or more than one, report the candidates and stop.

## Leave change-set statistics out of the description

**Leave change-set statistics out of the description.** This is a guideline, not a hard rule. Don't state how many commits, files, or lines the pull request changes, don't cite commit SHAs, and don't list the changed files or restate anything else a reader can read straight off the change set. GitHub already shows all of it beside the description, and a copy in the prose goes stale with the next push.

## Single-quote every value from the pull request

**Single-quote every value that comes from the pull request.** A file path, a branch name, a commit message, or a name copied from the diff can hold shell syntax such as `$(...)`, and git prints it as it is. When you put such a value in a command, put the whole argument that holds it in single quotes, never in double quotes and never bare. Write each single quote inside the value as `'\''`, so the value can't end the quoting. The rule covers paths, branch names, search patterns, SHAs, pull request titles, the text of your commit message, and the target and arguments you were given. It applies to every command in the calling task, including any that a cited section shows bare or in double quotes.

## Retry a rejected push

If the push is rejected because the remote branch advanced, run `git pull --rebase origin '<branch>'`, resolve any conflicts preserving both sides, and retry the push. Repeat at most **3 times**. Never resolve a rejection with a force-push.

## Read `OWNER_REPO BRANCH GH_URL` from the output

This prints a single space-separated line: `OWNER_REPO BRANCH GH_URL`. Read those three values from the output — each Bash command runs in its own fresh shell with no state persisted from the previous one, so substitute the actual literal values you read into each subsequent command rather than referencing shell variables — then push:
