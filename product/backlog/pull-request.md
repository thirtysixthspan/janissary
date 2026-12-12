<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request






* Handle a placeholder marker containing a code span so its reported text is the marker as written.

Existing Issue: The rule scans the code-masked copy of the file and slices reported bracketed or template markers from that copy, so a marker containing an inline code span is reported with spaces where the span was instead of the marker as written, although its position is correct. Severity: 3/10

Existing Risk: 3/10 - A maintainer reading only the lint output cannot tell which insertion or template variable the violation names and must reopen the line to recover it, slowing the fix for a marker the rule correctly located.

Proposal Risk: 1/10 - Slicing the message from the original text at the masked offsets keeps detection unchanged, and any regression would show as a wrong message in the new direct test rather than a missed or extra violation.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2524 "report placeholder markers containing code spans as written". In agent-lint/src/rules/placeholder-marker.ts, keep scanning the masked text from maskCode and computing positions from it as today, because masking preserves offsets and newlines and closers inside code spans must stay invisible when the outer end is found, but slice the emitted marker text from the original file text between the detected start and end offsets instead of from the masked copy, for bracketed and template markers and, for consistency, the word forms whose detected letters are unmasked either way. In agent-lint/src/rules/placeholder-marker.test.ts add direct checks that "[INSERT `name`]" and "{{`name`}}" are reported verbatim at column 1 and that "[INSERT `]` name]" is reported whole, pinning both that the closing bracket inside the span does not end the marker and that the message carries the span as written, while the existing fixture expectations through the registry in the same test file must pass unchanged. No change to agent-lint/src/markdown/mask-code.ts is needed, and product/specs/agent-lint.md and agent-lint/README.md already describe the marker as written, so the implementing task should verify with the agent-lint package test, typecheck, and lint runs rather than change the documented contract.
