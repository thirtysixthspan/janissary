# Canonicalize directory URLs before serving their index pages
**Complexity: 3/10** — Two production files, three requirements, and seven test scenarios (p=4.44)

## Goal

Give browsers a slash-terminated URL for a directory index so relative assets load from that directory.

## Requirements

1. Redirect a slashless URL only after opening a regular directory index, as required by “Canonicalize directory URLs before serving their index pages.”
2. Build a same-origin redirect from validated segments and preserve the query, as required by the review proposal.
3. Return 404 with no redirect when an index is missing or denied, as required by the repair brief.

## Design decisions

- Use 308 Permanent Redirect so browsers resolve relative links at the canonical URL and retain the request method.
- Keep filesystem lookup on decoded segments and encode those same validated segments for the redirect URL.
- Have both open paths identify a directory index in their accepted result. Close the accepted handle through the existing cleanup path after sending the redirect.

## Preserved behavior

1. The root and slash-terminated directory URLs still serve HTML directly. The existing “serves the index of %s” test guards against a redirect loop or a missing response.
2. Regular file URLs still serve their bytes directly. The existing “serves %s with the correct type and exact bytes” test guards against redirecting an ordinary file.
3. Native denials remain final. The existing “keeps %s from a native request final” test guards against a retry through the compatibility checks.

## Assumptions

1. `src/directory-server/request-path.ts:12` exports `parseDirectoryRequestPath`, which already validates decoded segments before they reach filesystem lookup.
2. `src/directory-server/request.ts:54` closes the accepted file in `finally`.

## Existing functionality

1. `src/directory-server/request-path.ts:44` resolves regular files and indexes through `resolveFile` for the compatibility path.
2. `src/directory-server/request-path.ts:73` resolves the same resource types through `openUnderGrant` for native confinement.

## Implementation steps

1. Extend the parsed target in `request-path.ts` with the relative filesystem path and the slash-terminated redirect destination for a slashless URL. Carry an index marker through both accepted open results. In `request.ts`, send a 308 with the destination before streaming when a slashless request opened an index. Run `$janissary/scripts/run.mjs check-diff`.
2. Add regression tests and update the Directory HTTP requests section of `product/specs/serve.md`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The browser follows a local redirect such as `/nested?view=1` to `/nested/?view=1` and displays the directory's existing index. A stylesheet referenced as `style.css` loads from `/nested/style.css`.

## Tests

Add cases in `src/directory-server/request.test.ts` using synthetic temporary directories. Check a redirect with an encoded segment, repeated leading slash, and query, and check the index and its relative asset after following the redirect. Cover direct index-file access and existing slash-terminated requests. Check missing and denied slashless indexes on both open paths and verify handle cleanup after a successful redirect.

## Out of scope

Other recorded review findings and the canonical feature plan.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Send a slashless request with a query to the real HTTP handler on a scratch loopback port. Expect a same-origin 308 with the query and one trailing slash, then a 200 for the index and its relative asset. A direct 200 for the slashless request or a stylesheet request under the parent directory reproduces the bug.
