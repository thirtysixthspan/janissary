<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No release case lists an asset without a numeric apiUrl suffix, so the assetId fallback to the listed id is never discriminated.
Severity: 2/10, Risk: 1/10
This misses *Covers boundaries*: `assetId` in `scripts/demo-video/release.mjs` extracts the numeric id from the trailing `/assets/<digits>` of an asset's `apiUrl` when present and otherwise falls back to the asset's listed `id`. In `scripts/demo-video/release.test.mjs` every listing from the fake gh now carries both `id: RA_fake<n>` and a numeric-suffixed `apiUrl`, so all rename and rollback cases exercise only the extraction branch (and would fail if the RA_ id were sent to the API); no case omits `apiUrl` or gives it a non-numeric ending, whose promised result is the listed id used in the rename endpoint. Returning the regex match unconditionally passes every case.
A listing without a usable apiUrl would send rename requests to `.../assets/undefined`, failing every asset swap with a not-found error instead of using the id the listing did provide.

