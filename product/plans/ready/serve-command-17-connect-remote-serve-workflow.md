# Connect remote serve, stop and open to the existing session

**Complexity: 6/10** — ~112 added lines, 10 requirements and 22 test scenarios (p=6.18)

## Goal

Expose remote serving through the same command, page and servers-tab surfaces as local serving.

Canonical source: `product/plans/complete/serve-command.md`.

Dependencies: `serve-command-7-execute-local-serve.md`, `serve-command-8-publish-local-serve-command.md`, `serve-command-10-route-served-pages.md`, `serve-command-11-operate-servers-list.md`, `serve-command-16-manage-remote-directory-servers.md`.

## Requirements

1. Translate remote start and refusal outcomes into the settled transcript messages (34–36, 38–39, 45).
2. Open covered remote files inline and externally on the same connection (19, 40).
3. Surface a disconnected refusal or a failed unconfirmed stop in command and tab views. A connection drop during the stop keeps the same row and URL, and serving resumes after reconnect (41–42, 44, 47, 51).
4. Order stop-all success lines before disconnection refusals (43, 45).
5. Prove remote start, open, recovery, stop and cleanup together (source verification 5).

Source requirements: 19, 34, 35, 36, 38, 39, 40, 41, 42, 43, 44, 45, 47, 51. The source plan is authoritative for quoted acceptance wording.

## Design decisions

- Instantiate the existing `RemoteDirectoryService` at app construction and inject it into the directory manager. Keep command routing in `runServeCommand` and render already-declared typed results at the transcript or notification boundary. For stop all, collect all results, then write success lines, disconnection refusals, and other failures in that order. Keep the relative order within each group. A failed stop retains its row and produces one failure line. The user can retry explicitly after reconnect. A successful stop result removes the row and produces one success line. Subsequent release retries are silent.
- Use `servedRemoteUrl(originLabel, parsed.target)` on a remote origin with a path-shaped page target. Try it before local expansion or stat. For a miss or unavailable workspace, continue through today's opener without emitting a serve-specific refusal. An existing absolute or relative URL follows ordinary web dispatch. A missing path inside a remote grant reaches the server's 404. Use checkpoint 10's page title and external dispatch for every returned loopback URL.

## Preserved behavior

1. A remote candidate with no matching grant retains the old web opener behavior, so a bare address stays a web page. `src/open/page-target.test.ts`, “passes a bare address with no matching file through verbatim”, and a new remote-origin integration case pin the shared fallback.

## Assumptions

1. `src/remote/manager.ts:209` `release` can leave a shared channel running.

## Existing functionality

1. `src/file-navigator/remote-cwd.ts:7` `remoteCwd` implements remote expansion and readiness wording.
2. `src/remote/manager.ts:201` `entryOf` identifies the shared entry.
3. `src/open/file-command.ts:71` `resolvePageTarget` is the existing local and web fallback. The remote lookup precedes it without changing its caller contract.

## Implementation steps

1. Wire the production `RemoteDirectoryService` in `src/controller/create-managers.ts` using the optional injection seam from checkpoint 16. Add remote outcome formatting in `src/plugins/servers/command.ts` and `src/plugins/servers/activate.ts`. Update `src/open/file-command.ts` with the remote lookup using the unexpanded parsed target. This activation commit needs no new capability, payload or protocol variants. Update `product/specs/serve.md`, `product/specs/servers-tab.md`, `product/specs/open.md`, `product/specs/embedded-web-page.md`, `help/serve.md` and `help/servers.md`. Run `$janissary/scripts/run.mjs check-diff` for this checkpoint.

## UI design

1. A remote start prints `Serving <path> on <host> at <url>` using the row directory and the target URL, including the file suffix for `serve <file>`, which opens that URL once. Reuse and fixed-port conflicts keep the settled local-style exact and ancestor wording. Report `The remote workspace is not ready yet.` for provisioning and `"<path>" is outside the remote workspace <workspace>.` for a denied grant. The issuing tab receives `serve: <dir> on <host> cannot be stopped while its connection is down` on refusal and `Could not stop serving <path> on <host>: <reason>.` for a failed stop. A single transcript stop uses `Stopped serving <dir>.`. A remote success in stop all or a row notification uses `Stopped serving <path> on <host>.`. Stop all prints `No servers running.` when its snapshot is empty. One host's failure leaves other reachable stops free to finish. During a pending stop or link loss the row remains with Stop disabled. Reconnect updates connectivity in place.

## Tests

Add transcript cases to `src/plugins/servers/command.test.ts` for remote directory and file starts, reuse, fixed-port conflict and occupancy, provisioning and outside-workspace messages, stop by path and URL while down, failed stop, and exact mixed stop-all ordering. Extend `src/plugins/servers/activate.test.ts` to prove a lost stop result produces the exact failure notification once, the row remains and becomes operable on reconnect, and a later explicit stop succeeds with one notification. Cover release retry without a second notification. Extend `src/open/file-command.test.ts` for same-entry inline and external routing, grant misses on another entry, unmatched bare URL and missing remote path beneath a grant. Prove the production construction seam in `src/controller/create-managers.test.ts`. Keep the checkpoint 16 remote-manager lifecycle and partial rollback tests passing.

## Out of scope

Cross-session path routing and preserving servers across app restart or explicit session restore remain outside the feature.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch remote shell serve a workspace page, open it inline and externally, interrupt and restore its SSH transport, then stop all. Confirm the same URL, 502 during the break, a refused stop while down, working range and relative assets after reconnect, and the exact mixed stop-all transcript. Start again, close the owner, and confirm silent row removal plus local tunnel and far listener teardown. Verify a still-open page cannot reload after its server stops.
