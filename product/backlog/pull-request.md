<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No openSession case passes an empty or non-string ready selector, so the selector validation before connecting is never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers error and empty cases*: `resolveReady` in `scripts/e2e/session.mjs` accepts a selector readiness only when `ready.selector` is a non-empty string, throwing a TypeError before `openSession` connects, while a load readiness must be exactly `load`. In `scripts/e2e/session.test.mjs` the invalid-ready `it.each` rows pin both-targets and neither-target (exactly-one message), an unknown load state, and zero and negative timeouts, each asserting no connect or new-context calls, and the valid selector cases use `.ready-marker` and the default `.tabstrip`; no row passes `selector: ''` or a non-string selector, whose promised result is the selector TypeError with no connect calls. Deleting the selector check passes every case, with the failure surfacing only later inside the browser wait.
An empty selector from caller logic would connect, open a context and page and navigate before failing with the browser library's own error, leaking the opened session instead of failing fast before connecting with the pinned message.

