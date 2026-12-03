# Exclude the omitted IANA special-purpose IPv6 ranges from the MCP public-fetch guard

**Complexity: 3/10** — ~10 added production lines in 1 file, 6 requirements, 6 test scenarios (p=4.48).

## Goal

The MCP `web` fetch guard is meant to refuse destinations drawn from the IANA special-purpose registries, including ranges that can route to private networks. Its shared IPv6 exclusion table currently omits several of those ranges, so a NAT64 literal such as `[64:ff9b::7f00:1]` is treated as a public destination and a guarded fetch can connect through the translation to loopback or an internal host. This fix completes the table against the IANA IPv6 Special-Purpose Address Registry and pins the result with tests so the gap cannot reopen silently.

## Requirements

1. "Add the missing subnets to `IPV6_SUBNETS` in `src/web/fetch/public-addresses.ts`: `64:ff9b::/96` ..., `2001:2::/48`, `2001:1::1/128`, `2001:1::2/128`, and `2001:1::3/128`, and ... `100:0:0:1::/64`, `2001:3::/32`, `2001:4:112::/48`, `2001:30::/28`, and `2620:4f:8000::/48`" — every enumerated prefix is excluded by the shared guard.
2. "leave the existing entries and the shared `isExcludedAddress` behavior intact so both guards keep one derivation" — the destination check and the connection lookup keep reading the same single table.
3. "asserting that `64:ff9b::7f00:1` and `64:ff9b::a00:1` are excluded and that `2001:2::1` is excluded" — each named literal is reported as excluded.
4. "a case proving a URL whose host is such a literal is refused before any request is issued" — a fetch of that URL fails with the policy refusal and no request or resolver call happens.
5. "The existing public-destination, transport, and registry suites, including the accepted public IPv6 and IPv4-mapped cases, must keep passing untouched" — no test in those suites is weakened or rewritten.
6. "if a registry-derived assertion does not exist yet, add one so future IANA additions cannot silently widen the guard again" — a single assertion derives its cases from a checked-in enumeration of the IANA IPv6 special-purpose blocks the table excludes.

## Design decisions

- Extend the existing `IPV6_SUBNETS` table in place; do not build a second table, policy function, or alternate destination check. The feature plan already chose "Use the IANA special-purpose registries to define excluded address ranges" (`product/plans/complete/expose-the-web-search-and-web-fetch-commands-over-janissary-mcp-so-that-harnesses-may-use-that-functionality.md:44`).
- Add the ten omitted prefixes exactly as listed in the work item, keeping the existing entries byte-for-byte; ordering in the table is not meaningful to `BlockList`.
- Keep `isExcludedAddress` as the only derivation: both `isPublicFetchDestination` and `guardedLookup` already call it, so no change to either consumer is needed.
- Express the registry-derived assertion as a data-driven list of representative addresses, one per IANA IPv6 special-purpose block covered by the table, asserted through `isExcludedAddress`. The list is a checked-in mirror of the registry, so a future IANA addition is added to the list first and the assertion then fails until the table follows; no network access is needed at test time.
- No spec or help edit is needed: the existing functional specs already state the guard admits only public addresses and the source plan already records the IANA-registry decision. This is a correction of the policy table, not a change in user-visible behavior.

## Preserved behavior

1. Globally reachable IPv6 literals remain accepted, with no new refusal for them, because `isExcludedAddress('2606:4700::1111')` still returns false; pinned by `src/web/fetch/public-addresses.test.ts` in the test `accepts a globally reachable IPv6 address`.
2. Globally reachable IPv4-mapped literals remain accepted, with no new refusal for them, because `isExcludedAddress('::ffff:93.184.216.34')` still returns false; pinned by `src/web/fetch/public-addresses.test.ts` in the test `accepts a globally reachable IPv4-mapped IPv6 literal`.
3. Hostname answers that are all public remain fetchable, with no new resolver or request refusal, because `isPublicFetchDestination` still accepts them; pinned by `src/web/fetch/public-destination.test.ts` in the test `accepts a hostname whose answers are all public`.
4. The ordinary typed local provider keeps reaching loopback, LAN, and link-local hosts, with no address checks added to it, because this fix touches only the MCP endpoint's shared exclusion table; pinned by `product/specs/web-fetch.md:41`, "public, loopback, LAN, and link-local alike, typed or agent, with no address checks before connecting or on redirects".

## Assumptions

1. The IANA IPv6 Special-Purpose Address Registry is the authority for the omitted ranges; the work item quotes ten prefixes missing from the table (`product/backlog/pull-request.md`, "Add the missing subnets to `IPV6_SUBNETS` ... `64:ff9b::/96`").
2. Node's `BlockList` accepts these network/prefix pairs the same way it accepts the existing ones; `src/web/fetch/public-addresses.ts:40` already reads `for (const [network, prefix] of IPV6_SUBNETS) EXCLUDED.addSubnet(network, prefix, 'ipv6')`.
3. A literal host is checked before resolution; `src/web/fetch/public-destination.ts:26` reads `if (isIP(host) !== 0) return !isExcludedAddress(host)`.
4. The connection lookup revalidates every answer; `src/web/fetch/public-transport.ts:51` reads `answers.some((answer) => isExcludedAddress(answer))`.
5. No documentation tree is in scope; this is a policy-table correction consistent with the source plan's IANA decision and was recorded as a security finding on the pull request, not a documentation request.

## Existing functionality

1. `src/web/fetch/public-addresses.ts:23` — `const IPV6_SUBNETS` is the single table of excluded IPv6 prefixes; the fix extends it.
2. `src/web/fetch/public-addresses.ts:49` — `export function isExcludedAddress` is the one derivation both guards call; the fix reuses it unchanged.
3. `src/web/fetch/public-destination.ts:26` — the literal-host branch `if (isIP(host) !== 0) return !isExcludedAddress(host)` already refuses bracketed literals before resolution; the fix needs no new check.
4. `src/web/fetch/public-transport.ts:103` — the guard `if (!(await isPublicFetchDestination(value, resolve)))` already throws `PUBLIC_FETCH_REFUSAL` before opening a request; the fix needs no transport change.
5. `src/web/fetch/public-addresses.test.ts` — the `EXCLUDED_IPV6` array and its `it.each` pattern are the convention the new assertions follow.

## Implementation steps

1. In `src/web/fetch/public-addresses.ts`, insert the ten omitted `[network, prefix]` pairs into `IPV6_SUBNETS`, leaving every existing entry and the `EXCLUDED` construction untouched. Do not add a new module, export, or second policy function. Build command: `npm --silent run check:diff -- --quiet`.
2. Extend `src/web/fetch/public-addresses.test.ts`: add `64:ff9b::7f00:1`, `64:ff9b::a00:1`, and `2001:2::1` to the excluded-address coverage, and add a registry-derived data set of representative addresses for every IANA IPv6 special-purpose block the table excludes with a short comment recording that the set mirrors the registry and must be extended when IANA allocates a new block. Assert the whole set through `isExcludedAddress`. Build command: `npm --silent run check:diff -- --quiet`.
3. Extend `src/web/fetch/public-destination.test.ts` or `src/web/fetch/public-transport.test.ts` with one case that calls the guard on a URL whose host is a covered literal (for example `http://[64:ff9b::7f00:1]/`), asserts the policy refusal, and asserts that no resolver call and no request were made. Build command: `npm --silent run check:diff -- --quiet`.
4. Verify that the public-destination, transport, registry, and address suites are otherwise untouched and still pass, including the accepted public IPv6 and IPv4-mapped cases. Build command: `npm --silent run check:diff -- --quiet`.

## UI design

None. The fix changes a server-side address table and its tests; no user interface surface is added or modified.

## Tests

1. `src/web/fetch/public-addresses.test.ts` — the three work-item literals are excluded (requirement 3), and the registry-derived set of representative special-purpose addresses is excluded (requirement 6).
2. `src/web/fetch/public-destination.test.ts` or `src/web/fetch/public-transport.test.ts` — a URL with a covered literal host is refused with no resolver call and no request (requirement 4).
3. Existing `src/web/fetch/public-destination.test.ts`, `public-transport.test.ts`, and `public-registry.test.ts` cases stay passing unchanged, including accepted public IPv6 and IPv4-mapped addresses (requirement 5); the single shared `isExcludedAddress` derivation stays intact (requirement 2).

## Out of scope

No second destination policy, no new exported API, no change to the ordinary typed local provider's reachable hosts, no edit to any ordinary remote web operation, no change to the MCP tool contract or description, no spec or help text change, and no documentation-tree edit.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (equivalently `npm --silent run check:diff -- --quiet`) and confirm lint, typecheck, and tests are green.

Manual check: read `src/web/fetch/public-addresses.ts` and confirm `IPV6_SUBNETS` contains all ten omitted prefixes alongside the original entries with `isExcludedAddress` unchanged. Then, from the project root, run

```
npx vitest run src/web/fetch/public-addresses.test.ts src/web/fetch/public-destination.test.ts src/web/fetch/public-transport.test.ts
```

Read the case names in the output: the three work-item literals and every registry-derived address must be reported as excluded, the URL literal case must be reported as refused before any request, and the accepted public IPv6 and IPv4-mapped cases must still pass. A failure in any of those cases, or a change to the existing destination, transport, or registry suites, means the fix did not land correctly.
