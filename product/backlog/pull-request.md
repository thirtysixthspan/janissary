<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request


* Pin the provision frame's catalog wiring with a test assertion, closing the technical-debt gap in the new handshake path.

Existing Issue: No test asserts that the opening provision frame sent on a handshake carries the models snapshot, even though the builder and codec tests cover the catalog in isolation and the harness tests assert the origin and depth fields sent on that same frame. Severity: 3/10

Existing Risk: 4/10 - A later edit to the handshake wiring that drops or replaces the snapshot would pass every current suite, and once the far side applies the provision catalog a remote launch would silently provision with a missing or wrong model list.

Proposal Risk: 2/10 - The assertion pins the catalog on the provision frame this harness drives, but a future caller that builds a provision frame by another path would still need its own assertion for a regression there to be caught.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2493 "pin the provision frame's catalog wiring with a test assertion". In src/remote/manager.test.ts, beside the existing provision origin and depth tests in the remote-root settling describe block, add a case that drives the root harness handshake and parses the sent frame the way the attach tests in the same file parse theirs, expecting the provision frame's catalog to equal the root harness's fixed snapshot value, so the assertion proves the entry factory passes its managers snapshot through rather than merely proving the builder adds a catalog it was handed. Keep production code unchanged unless the new assertion exposes a defect, in which case fix that defect in the same pass; the builder coverage in src/remote/opening-frame.test.ts, the round-trip and malformed catalog cases in src/remote/protocol.test.ts, the exact attach-frame assertions in src/remote/manager.test.ts, and the handshake fixtures in src/remote/attach.test.ts and src/sessions/harness-roundtrip.test.ts must keep passing untouched.






