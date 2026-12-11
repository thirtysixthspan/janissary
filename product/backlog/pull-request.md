<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Stop link destination parsing from skipping over a blank line as if it were the single line break a multi-line link allows.

Existing Issue: The destination parser skips any run of whitespace, including blank lines, after an inline opening parenthesis, between a destination and its title or closing parenthesis, after a title, and after a reference-definition colon, so shaped text separated by a blank line yields a destination that no rendered link or definition contains. Severity: 3/10

Existing Risk: 3/10 - Prose that happens to place an opening bracket or reference colon before a paragraph break and a lone word after it can be reported as a broken link that does not exist in the rendered document.

Proposal Risk: 1/10 - The change is confined to whitespace already being skipped at destination positions, and the existing single-newline tests pin the multi-line forms that must keep working.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2522 "stop destination parsing at blank lines". In agent-lint/src/markdown/link-destinations.ts, replace the unbounded whitespace skips in parseInlineDestination and parseReferenceDestination with a skip that follows spaces, tabs, carriage returns and at most one line ending and fails, so the candidate yields no destination, when a blank line (a second line ending with only spaces or tabs between) would be crossed. Add tests in agent-lint/src/markdown/link-destinations.test.ts for a blank line after the opening parenthesis, between the destination and a following title, after a title, and after a reference colon, each yielding no destination, while keeping the existing tests that allow one newline after the opening parenthesis and after a reference colon passing untouched.


* Add a test pinning the case-exact path check's outside-the-config-directory guard, since no test currently covers a path that escapes the directory being walked.

Existing Issue: checkExactPath returns missing for a resolved path outside its config directory without touching the filesystem, but the colocated suite only exercises paths inside the walked tree, so deleting or weakening that guard would leave every current test passing. Severity: 3/10

Existing Risk: 3/10 - A later refactor of the containment check could silently start reporting found or a case hint for paths outside the config directory, and nothing in the suite would notice before the consuming rule shipped the regression.

Proposal Risk: 1/10 - The work adds tests only and asserts the guard's current result, so the remaining risk is a fixture that leaks a temporary sibling file rather than changed behavior.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2522 "pin the outside-config-directory guard in checkExactPath tests". In agent-lint/src/fs/exact-path.test.ts, extend the existing temporary-tree fixture with cases asserting checkExactPath returns missing for the config directory's parent itself and for an existing file in a sibling location reached only by a parent segment (creating that sibling file inside the test and removing it again, whether the assertion passes or fails), without disturbing the existing inside-tree, case-mismatch and intermediate-file cases. Leave agent-lint/src/fs/exact-path.ts unchanged unless a new case exposes a defect in the guard, in which case fix the guard to the asserted missing result and keep the rest of the walk untouched.






