<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No record case makes browser.close reject, so the swallowed-close-error branch in the finally block is never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers error and empty cases*: the `finally` block in `recordTake` (`scripts/demo-video/recorder.mjs`) awaits `session.close()` and then `session.browser?.close?.()` inside a try/catch that deliberately swallows errors because the connection can already be gone. In `scripts/demo-video/recorder.test.mjs` the fake opener's `browser.close` always resolves (recording the call), and the changed cases pin only that it runs after `session.close` on the happy path (exact method sequence) and on the driver-failure path (ordering assertion); no case makes it throw or reject, whose promised results are the successful take still returned and the original driver failure still thrown with its take written. Removing the try/catch passes every case.
When the browser connection is already gone at cleanup - the case the catch exists for - a rejecting `browser.close` would escape the finally and replace the returned take or the real recording failure with a cleanup error, hiding both the result and the cause.


* No release case lists an asset without a numeric apiUrl suffix, so the assetId fallback to the listed id is never discriminated.
Severity: 2/10, Risk: 1/10
This misses *Covers boundaries*: `assetId` in `scripts/demo-video/release.mjs` extracts the numeric id from the trailing `/assets/<digits>` of an asset's `apiUrl` when present and otherwise falls back to the asset's listed `id`. In `scripts/demo-video/release.test.mjs` every listing from the fake gh now carries both `id: RA_fake<n>` and a numeric-suffixed `apiUrl`, so all rename and rollback cases exercise only the extraction branch (and would fail if the RA_ id were sent to the API); no case omits `apiUrl` or gives it a non-numeric ending, whose promised result is the listed id used in the rename endpoint. Returning the regex match unconditionally passes every case.
A listing without a usable apiUrl would send rename requests to `.../assets/undefined`, failing every asset swap with a not-found error instead of using the id the listing did provide.

