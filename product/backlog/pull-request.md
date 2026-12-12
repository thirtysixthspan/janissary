<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Close the technical-debt gap of an untested isListItemLine predicate in the shared line-normalization module.

Existing Issue: agent-lint/src/markdown/line-normalization.ts adds the exported isListItemLine predicate with no caller and no colocated test, so its distinguishing case of a list marker after blockquote markers versus blockquoted prose is exercised by no test even though the moved helpers are covered through agent-lint/src/rules/duplicate-instruction.test.ts. Severity: 3/10

Existing Risk: 3/10 - A later change to stripBlockquoteMarkers or stripListMarker, or a wrong assumption when a future caller first relies on the predicate, misclassifies blockquoted list and prose lines silently because no test names the intended distinction and duplicate-instruction's tests never call it.

Proposal Risk: 1/10 - Direct tests pin the predicate's current space-after-marker semantics, but they also lock in its narrow start-of-line behavior, so recognizing indented or otherwise broader list items would still need a deliberate semantics change.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2531 "add a colocated test pinning isListItemLine semantics in line-normalization". Create agent-lint/src/markdown/line-normalization.test.ts following the colocated pattern in agent-lint/src/markdown/mask-code.test.ts, importing isListItemLine from './line-normalization.js' and asserting true for '- ', '* ', and '+ ' bullet lines, '1. ', '12) ', and nine-digit ordered markers followed by a space, and '> - ' and '>>1. ' blockquoted list lines; asserting false for empty and plain-prose lines, blockquoted prose, a list marker after a leading space, a ten-digit ordered marker, '-foo' and '1.foo' with no space after the marker, and '1.5 ' decimal text. Leave production code and agent-lint/src/rules/duplicate-instruction.test.ts unchanged unless a new assertion contradicts the stripListMarker and stripBlockquoteMarkers behavior in agent-lint/src/markdown/line-normalization.ts, in which case fix only that module; verify with npm --prefix agent-lint run test and npm --prefix agent-lint run typecheck in that later task.
