<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* In a project with no testing practices of its own, the test-quality review takes Janissary's test naming for the project's, so it can miss every test and report that there were none to judge.

Severity: 4/10, Risk: 4/10

Step 1 of `ai/tasks/analysis/test-quality.md` reads `ai/guidelines/testing-practices.md` "for how the project names and places its tests". The preamble says that when `master` has no copy of a guideline, the run reads "the installation's at `$janissary/<path>`". The installation's copy describes Janissary: Vitest, with `.test.ts`, `.test.tsx`, and `.test.mjs` files. Step 3 then picks out "the files whose names match the project's test naming", gives those same three suffixes as its only examples, and defines a test case as "one `it` or `test` block". A pull request whose tests are in `rename.spec.ts` or `test_rename.py` matches none of that, so the list is empty and the run stops at "no tests to judge". The task is meant for other projects too: `package.json` ships `ai/`, the task picker offers it there as a Janissary task, and item 8 under "Forbidden" applies "whichever test runner the project uses". Step 1 already sees this problem for the lint configuration, where it says "don't read the installation's, which describes another project", but it has no such rule for the testing practices. Neither the task nor the "Test-quality review" section of `product/specs/pull-request-review.md` says how to find the test naming of a project that has no such guideline. No automated test covers this, because `ai/guidelines/testing-practices.md` forbids tests of `ai/` files.

A pull request full of weak tests gets a report saying it has none, and the author has no reason to look again. The spec keeps that report apart from a clean review so that it can be trusted, and here it would be false.


* In the Janissary repository, the task picker starts the test-quality review from the working tree's copy, which is the start the task tells people to avoid.

Severity: 3/10, Risk: 3/10

`ai/tasks/analysis/test-quality.md` says "Start from the installed copy" and gives its invocation with the `$janissary` path. It warns that a `./ai/` path opens the working tree's copy, "which is the pull request's own whenever its branch is checked out". `product/specs/pull-request-review.md` says the review "is meant to be started from the installed copy of the task". The picker does the opposite for a project task: `pickTask` in `web/src/pickers/useTaskPicker.ts` inserts `execute ./ai/tasks/<path>` for one, and the `$janissary` form only for a Janissary task. `product/specs/task-picker.md` says that running inside the Janissary repository "shows only the Project section", so there the picker can only insert the `./ai/` form. Step 4 under "How to verify" in the pull request description sends the reader to that same Project row. The description says the picker "lists the new task without a code change" and doesn't mention which command it inserts. The task, the spec, and the description never say that a picked command has to be changed to the `$janissary` path. `product/plans/complete/test-quality-installed-copy-limit.md` puts changing how the picker lists tasks out of scope, but not telling people about this. The test "pickTask inserts execute ./ai/tasks/<path> at the cursor and closes without submitting" in `web/src/pickers/useTaskPicker.test.ts` pins the picker's behavior, which is correct for tasks in general.

A maintainer who picks the task in a tab that has a pull request's branch checked out runs that branch's copy of the task. If the branch removed the switch to `master`, the run follows rules the pull request wrote, with push access, and its clean report looks like any other.


* The test-quality task reads the tests before the requirements, although its plan, its spec, and the pull request description all say the requirements come first.

Severity: 3/10, Risk: 3/10

Requirement 14 of `product/plans/complete/test-standards-and-quality-review.md` says that in aggregate scope the task "reads the requirements first (plan, specs, and description), then the tests". The "Test-quality review" section of `product/specs/pull-request-review.md` says an aggregate review "reads the plan, the specs, and the description first, then the tests", and the pull request description says "the task reads the requirements, then the tests". In `ai/tasks/analysis/test-quality.md`, item 2 of Step 3 says to "read the diff of each of those files alone", meaning every changed test file. The plan, specs, and description are read afterwards, in Step 4. By then the agent has seen the expected values in every new test, and all the assertions of a new test file. The plan's implementation steps do put listing the test cases before reading the requirements, and Step 4 needs that list to choose the specs. But listing needs only each case's file, title, and added or changed mark, and nothing in Step 3 limits the reading to that or warns against weighing the assertions yet. Step 4 gives the reason for the order only for the implementation: "A reader who has seen the code tends to accept whatever it does as the expected result." No automated test covers this, because `ai/guidelines/testing-practices.md` forbids tests of `ai/` files.

An agent that has already read a wrong expected value can read the requirement as agreeing with it. That is the mistake the order is there to prevent, and *Expected value from the requirement* is the standard most likely to suffer. The spec also describes an order that a run doesn't follow.


* The worked example in the test-quality task gives a risk of 4 to a weakness that would let a rename overwrite the user's file, which the shared risk scale rates 8 or higher.

Severity: 2/10, Risk: 3/10

Step 7 of `ai/tasks/analysis/test-quality.md` says to score `Risk` on the "Risk scale" in `ai/shared/specs.md`. That scale gives 8–10 to a failure that is "Likely, or catastrophic when it happens: data loss, silent corruption", and limits 4–7 to consequences that are "recoverable and contained to one area". The worked example under the same step scores "Severity: 5/10, Risk: 4/10". Its risks paragraph then says that someone could delete the name check, the test would still pass, "and a rename would then overwrite the user's other file". That is data loss, and nothing in the example says the file can be recovered. The severity fits the task's own scale, because a plausible bug would slip through and the test can still fail. Only the risk score disagrees with its scale. No automated test covers this, because `ai/guidelines/testing-practices.md` forbids tests of `ai/` files.

Agents copy a worked example more readily than they apply a table. Findings about tests that guard user data would be scored too low, and whoever orders the backlog by score would work them after findings that matter less.
