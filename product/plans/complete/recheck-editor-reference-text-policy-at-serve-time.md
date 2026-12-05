# Recheck the text policy when serving a registered editor reference

**Complexity: 3/10** — 5 requirements and 6 scenarios around ~12 added lines in one production file (p=4.41).

## Goal

The MCP open and edit tools classify a target before registering its editor reference, but the file can change before the editor fetches it. The `/open/<id>` route then streams whatever the registered path holds now, so a reference that no longer meets the editor text policy is still answered with 200. Recheck the shared policy at serve time so the editor gets an HTTP failure instead of bytes that are invalid UTF-8, hold NUL, are not a regular file, or exceed the editor ceiling.

## Requirements

1. A registered text reference whose target still satisfies the shared editor text policy is served exactly as before, with its status, headers, body and byte ranges unchanged.
2. A registered text reference whose target no longer satisfies that policy is refused at serve time with an HTTP error and a refusal body, not a successful document.
3. The refusal reuses `classifyTextFile` from `src/mcp/file-target.ts`, so invalid UTF-8, NUL bytes, a non-regular file and an over-ceiling size all refuse through the one rule the resolver already uses.
4. A target that disappears before the fetch still answers 404 from the route's existing stat guard rather than a policy refusal.
5. Binary registered references (video and image) keep their range-serving behavior and are not subjected to the text policy.

## Design decisions

- Gate the recheck on the `text/` prefix of the content type the caller supplies. The editor opener's plain-text extensions already go out as `text/plain; charset=utf-8` from `src/serve-static.ts`, while video and image references carry `video/*` and `image/*`, so no new registry field or caller flag is needed. See assumption 1.
- Run the recheck after the route's `stat` succeeds. A file removed between registration and fetch then still takes the existing 404 path. See assumption 2.
- Answer a policy refusal with 403 and the shared reason as the body. The editor only needs a non-success response to report a load failure, and the reason keeps that failure legible.
- Leave `classifyTextFile`'s unit coverage where it is; the route test exercises the same policy through `serveOpenFile` instead of calling the classifier directly.

## Preserved behavior

1. Range serving of a video reference — `answers a satisfiable Range with 206, Content-Range, and just that slice` in `src/open/route.test.ts` keeps passing; a non-`text/` content type must never enter the policy branch.
2. A missing registered file — `answers 404 when the registered file no longer exists` in `src/open/route.test.ts` keeps passing; the stat guard stays ahead of the recheck.
3. The token and allow-list gate — `refuses an /open/ request with no token, and 404s an unregistered id with one` in `src/index.test.ts` keeps passing; the recheck lives inside the already-authorized route.
4. Extension-derived content type — `keeps the extension-derived type for a file that is not an image, whatever its bytes` in `src/index.test.ts` keeps its content-type assertion; a text-typed file whose bytes are not text now also gets a non-success status while retaining that header.

## Assumptions

1. `src/serve-static.ts:30-35` maps the editor opener's plain-text extensions to `text/plain; charset=utf-8`.
2. `src/open/route.ts:35-42` stats the target first and answers 404 when it is gone.
3. `src/mcp/file-target.ts:26` exports `classifyTextFile(filePath)`, returning `{ ok: true, path, newFile }` or `{ ok: false, reason }`.
4. `src/file-write/bounded-read.ts:15` `readBoundedEditorFile` catches filesystem errors, so `classifyTextFile` returns a refusal rather than throwing for an unreadable path.

## Existing functionality

1. `src/mcp/file-target.ts:26` `classifyTextFile` — the shared text, NUL and 16 MiB editor policy the resolver already applies before registration.
2. `src/open/route.ts:32` `serveOpenFile` — the authenticated registered-file serve path with its stat, range and streaming behavior.
3. `src/serve-static.ts:59` `/open/<id>` — the session-token check, registered-file allow-list and content-type derivation.
4. `src/mcp/file-target.test.ts:60` `classifyTextFile` — existing unit coverage of the policy that stays untouched.

## Implementation steps

1. Import `classifyTextFile` into `src/open/route.ts` and, once the existing `stat` succeeds, recheck the policy when `headers['content-type']` starts with `text/`; answer 403 with the shared reason when it fails. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Leave `src/serve-static.ts` as it is: it already supplies the text content type that selects the branch and keeps the token and allow-list checks intact. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Replace the direct `classifyTextFile` assertions in the registered editor reference policy block of `src/open/route.test.ts` with `serveOpenFile` calls driven through the existing `fetchRange` and `fakeResponse` harness, asserting the 200 response and body before the target becomes invalid UTF-8 and the refusal after. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. None. The editor receives a non-success HTTP response and already has a load-failure surface; no tab chrome changes.

## Tests

- `src/open/route.test.ts` — the registered editor reference policy block drives `serveOpenFile` through `fetchRange`: a valid text target answers 200 with its body, and the same registered target rewritten with invalid UTF-8 answers 403 with `Not a text file`. Covers requirements 1–3.
- `src/open/route.test.ts` — the existing range cases and missing-file case stay unchanged, covering requirements 4–5.
- `src/index.test.ts` — the token, allow-list and content-type cases stay passing, covering the preserved gate.

## Out of scope

- Changing how references are registered or adding a policy flag to the registry.
- Applying the text policy to binary video and image references.
- Editing user or developer documentation: `product/specs/open.md` already promises an HTTP error when a registered reference is no longer readable.
- Changing `classifyTextFile` or its unit coverage.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read `src/open/route.ts` beside `src/serve-static.ts:59` and confirm the recheck sits after the 404 stat guard and before any body is written, that only `text/` content types enter it, and that a refusal carries the shared reason. Confirm the registered editor reference policy test would fail without the guard: with no recheck the invalid-UTF-8 case answers 200 with the bad bytes instead of 403.
