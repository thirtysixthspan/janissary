<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The plan's test for listing the author with the most commits first was never written.

Severity: 4/10, Risk: 4/10

The Tests section of `product/plans/complete/file-authors-script.md` names three tests for `scripts/author-summary.test.mjs`. Two of them exist. The third, "lists the author with the most commits first", is missing, so nothing in the file checks the order of the authors that `summarizeAuthors` in `scripts/author-summary.mjs` returns.

The order could change or be wrong from the start, and the suite would still pass.
