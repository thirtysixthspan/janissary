# Index directory server identities and covering URLs

**Complexity: 5/10** — ~165 added lines, 9 requirements and 27 test scenarios (p=5.61)

## Goal

Give host consumers a single index for server identity, covering paths and display URLs.

Canonical source: `product/plans/complete/serve-command.md`.

Dependencies: None.

## Requirements

1. Match exact duplicate starts without changing owner (10, “Reply with the existing URL”).
2. Find the deepest serving ancestor and encode a trailing-slash directory URL (11, “Reuse the parent's server”).
3. Permit a distinct parent grant over a currently served child (12, “the inner server keeps running”).
4. Return the existing URL and port when fixed-port reuse conflicts (17, “already served on port”).
5. Find the deepest covering server for a file in its own host scope (20, “uses the server of the deepest one”).
6. Derive the display name from the root directory or URL segment (23, “File name in strip, URL in header”).
7. Resolve exact path stops app-wide, leaving a covering ancestor live when the requested directory lacks its own entry (25–26, “Any tab's servers, app-wide” and “Exact match, or by URL”).
8. Resolve root and descendant URLs by loopback server address (27, “Any URL under the server”).
9. Keep remote coverage specific to the existing connection, including when two sessions have the same path or host name (40, “over that same remote connection”).

Source requirements: 10–12, 17, 20, 23, 25–27, 40. The manager, page routing and remote integration remain the callers of these rules.

## Design decisions

- Key records by immutable server ID. Each record carries its canonical grant directory, published loopback port and root URL, scope, owner label and incarnation, and the handle readers the manager uses for status and last activity. Display host names and tab labels are presentation values. Use one scope for all local tabs and one opaque host-owned scope per existing remote channel, stable through that channel's automatic transport replacement (assumptions 1–2).
- Compare canonical local paths with the local path API and remote paths supplied by the host with POSIX semantics. A covering query includes the root itself and chooses the deepest containing directory within the requested scope. Use relative path segments to compare depth and reject sibling prefixes. An exact match or covering ancestor yields a reusable record. Starting a new parent yields a new-bind decision. Compute the requested target URL from the record plus individually encoded relative segments, with a trailing slash for directory targets. Report a mismatching requested port with the existing record and target URL before attempting a bind.
- A path stop first uses the invocation scope's exact match. If there is no current-scope match, choose the earliest registered remaining exact match across scopes on the supplied absolute path, independently of activity sorting. The caller supplies the resolved path and normalizes it using the matching scope's rules. A descendant alone never matches. A stop by immutable ID or by URL can target any one row directly, including a row whose remote transport is down.
- A URL match requires HTTP, a parsed loopback host of `127.0.0.1`, the record's explicit published port, and no user information. Use the port alone to identify the matching record once those address checks pass. Path, query and fragment do not narrow stop lookup. For the page name ignore query and fragment. Use the grant's basename at `/`, falling back to its full root spelling if it has no basename. A nested directory or file uses its last nonempty path segment, decoded once. An invalid percent escape leaves the existing page-title fallback in effect (assumption 3).

## Preserved behavior

None found

## Assumptions

1. `src/tab/runtime.ts:15` `tabIncarnation` identifies a tab independently of its reusable label.
2. `src/remote/manager.ts:201` `entryOf` can return the same entry for several labels. `src/remote/channel/index.ts:117` `replaceTransport` replaces its underlying transport without replacing the channel instance.
3. `src/openers/web-target.ts:17` `new URL(raw)` already normalizes page URLs before deriving their displayed domain.

## Existing functionality

1. `src/path-containment.ts:16` `containedAbsolute` handles local path boundaries.
2. `src/file-navigator/remote-cwd.ts:33` `path.posix.relative` expresses the matching segment boundary for remote paths.

## Implementation steps

1. Add `src/directory-server/records.ts` for the internal record, scope, owner and start-match outcome contracts. Add `src/directory-server/registry-paths.ts` for relative paths, URL generation and URL title/address parsing. Follow the existing local containment predicate and remote POSIX convention. For example, the directory `/work/reports/a #1` uses suffix `a%20%231/` under its registered parent. Run `$janissary/scripts/run.mjs check-diff` for this checkpoint.
2. Add `DirectoryServerRegistry` in `src/directory-server/registry.ts` with explicit registration and removal by ID, lookup by ID, `findExact` for the exact-stop query, `findCovering` for the scoped deepest query, `findByUrl`, `servedFileName`, and `list` in registration order. Keep current status and activity attached to the record owners. The registry's read-only snapshot exposes records to its host consumers without allowing writes through the list. The manager owns filesystem IO, start serialization, subscriptions and snapshot projection into the later plugin contract. The three new production files and their tests form the whole checkpoint. No existing entry point imports these modules in this checkpoint. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/directory-server/registry.test.ts` covers exact duplicate and preserved owner, nested reuse, new parent alongside child, matching and conflicting fixed ports, deepest file match, sibling-prefix rejection, shared channel scope, and distinct channel scopes with identical display host and directory (requirements 1–5 and 9).
- In the same file verify a path stop selects the caller scope first, a unique cross-scope exact path, deterministic precedence among other matching scopes, a covered child with no exact server, root and descendant URL match, and refusal of absent ports or foreign origins. Remove a row and verify both its ID and URL cease to match. Verify list reads preserve insertion order independently of last activity (requirements 7–8).
- `src/directory-server/registry-paths.test.ts` covers per-segment encoding, directory slash and file slash absence, root display name, decoded nested file and directory names, query and fragment exclusion, and malformed escape (requirements 2, 5–6 and 8).

## Out of scope

Filesystem resolution and physical containment, listener startup, remote I/O, and command and UI output belong to their respective later callers. This checkpoint provides shared lookup rules without introducing any ingress.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read `registry.ts` and `registry-paths.ts` against the fixtures. With grants at `/work/a` and `/work/a/sub`, trace a file beneath `sub` to the child's URL and an exact stop of `/work/a` to the parent alone. Trace `/work/ab` to no path match, then follow the child's URL with a query and fragment to its server and verify the address is the only part used for a URL stop. Finally, trace a second channel with the same display host and canonical directory and verify that its file lookup is isolated while its unique URL remains eligible for app-wide stop.
