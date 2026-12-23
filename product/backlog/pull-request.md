<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The worked example in the test-quality task gives a risk of 4 to a weakness that would let a rename overwrite the user's file, which the shared risk scale rates 8 or higher.

Severity: 2/10, Risk: 3/10

Step 7 of `ai/tasks/analysis/test-quality.md` says to score `Risk` on the "Risk scale" in `ai/shared/specs.md`. That scale gives 8–10 to a failure that is "Likely, or catastrophic when it happens: data loss, silent corruption", and limits 4–7 to consequences that are "recoverable and contained to one area". The worked example under the same step scores "Severity: 5/10, Risk: 4/10". Its risks paragraph then says that someone could delete the name check, the test would still pass, "and a rename would then overwrite the user's other file". That is data loss, and nothing in the example says the file can be recovered. The severity fits the task's own scale, because a plausible bug would slip through and the test can still fail. Only the risk score disagrees with its scale. No automated test covers this, because `ai/guidelines/testing-practices.md` forbids tests of `ai/` files.

Agents copy a worked example more readily than they apply a table. Findings about tests that guard user data would be scored too low, and whoever orders the backlog by score would work them after findings that matter less.
