<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Check the width of generated views in the reference-set size test, which today bounds only their height and bytes.

Existing Issue: The `keeps every committed image within the size limits` test asserts width, height, and byte size for each close-up but only height and byte size for each generated view, so an image wider than 1024 pixels passes the check its own name promises to make. Severity: 3/10

Existing Risk: 3/10 - An oversized generated view is committed and later consumed by the reference-profile work with nothing ever flagging its width, so the one guard meant to keep reference images small silently does nothing for half its inputs.

Proposal Risk: 1/10 - The added assertion is a deterministic one-line check against a header already read, and if the width cap is intentionally not meant for views the test fails at once and the intent gets documented instead.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "enforce the width limit on generated views in the reference-set size test". In scripts/demo-janus.test.mjs, the generated-view loop of the `keeps every committed image within the size limits` test reads each view's PNG header and asserts `header.height` and `header.bytes`, while the close-up loop below asserts `header.width`, `header.height`, and `header.bytes`; add `expect(header.width).toBeLessThanOrEqual(1024);` beside the height assertion so both classes of committed image enforce the same 1024-pixel cap in each dimension. If the width cap is deliberately view-exempt, keep the loop as it is and add a comment stating the height-only limit so the asymmetry reads as a decision instead of an omission. Verify by running the server Vitest project's scripts/demo-janus.test.mjs; it stays green in yusuf-fallback mode, where both loops are empty, and the new assertion only gains teeth once a generated-mode manifest exists.
