<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The test-quality task puts file and branch names from the pull request into shell commands without saying to quote them, so a crafted name can run a command during a review that promises to run nothing from the branch.

Severity: 3/10, Risk: 5/10

In aggregate scope, Step 3 of `ai/tasks/analysis/test-quality.md` gives two commands that end in a bare `<path>`: `git grep -noE '<pattern>' HEAD -- <path>` and `git diff -U0 origin/master...HEAD -- <path> | grep -oE '^@@ [^@]+ @@'`. The agent fills in the path from the `--name-status` output of the pull request's own diff. Step 8 does the same with `pr-push-branch origin <branch>`, "with the literal branch name". Git allows shell syntax in both kinds of name and doesn't escape it: a scratch repository with a file named `a$(echo HIT).test.ts` prints that name as it is under `--name-status`, and `git check-ref-format --branch` accepts `x$(echo${IFS}HIT)`. Pasted unquoted, or in double quotes, such a name is expanded by the shell before `git` sees it. The task treats the pull request as untrusted, and Forbidden 7 bars installs "so nothing on the branch executes". `ai/tasks/feature/review-pull-request.md`, which this task follows for its shared steps, tells the agent to single-quote every SHA it places in a command, but neither task says anything about paths or branch names. The bare `<path>` in that older task predates this pull request, whose plan forbids editing it. No automated test covers files under `ai/`, so only reading would catch this.

Someone who opens a pull request with a crafted test file name could run a command in the reviewing agent's shell, which has push access to the branch and the agent's GitHub login. It depends on the agent copying the name without quoting it, but the task's own examples show it that way.


* The description's "Screenshots" section says which command the task picker inserts, but names no code or test that proves it.

Severity: 1/10, Risk: 1/10

The "Screenshots" section of the pull request description says that in the Janissary repository the picker "inserts `execute ./ai/tasks/analysis/test-quality.md`, which opens the working tree's copy". The claim is true, but the section cites nothing for it. The review rules in `ai/tasks/feature/review-pull-request.md` ask each claim in that section to name the code path and line, or the test assertion, that proves it. The command is built on line 49 of `web/src/pickers/useTaskPicker.ts`, and the test "pickTask inserts execute ./ai/tasks/<path> at the cursor and closes without submitting" in `web/src/pickers/useTaskPicker.test.ts` asserts it. `product/specs/task-picker.md` says that only the Project section shows in the Janissary repository. Step 4 under "How to verify" cites code and a test for the row's label, but not for the inserted command.

A reader can't check the claim from the description, and it is the reason given for editing a picked command by hand. If the picker's command changes later, nothing in the description points to the code that made the advice true.
