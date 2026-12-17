# Execute local serve commands through the host capabilities

**Complexity: 6/10** — ~147 added lines, 15 distinct behaviors and 25 test scenarios for the command executor (p=5.86)

## Goal

Implement the local serve workflow behind an independently tested plugin executor.

Canonical source: `product/plans/complete/serve-command.md`.

Dependencies: `serve-command-5-parse-serve-command.md`, `serve-command-6-expose-directory-server-capabilities.md`.

## Requirements

1. Print `Serving <absolute dir> at <url>` after the host starts a new listener, including a new parent grant that leaves an existing child grant live (1, 12, 45, “The command should return a URL”).
2. Print `<dir> is already served at <url>` on exact reuse and `<dir> is served by <ancestor> at <url>` on ancestor reuse, leaving the original owner and listener in place (10–11, 45, “Reply with the existing URL” and “Reuse the parent's server”).
3. Open the file URL after successfully starting or reusing a listener for a regular file. Print that file URL in the settled start or reuse line (13, “Serve its parent and open the file”).
4. Pass relative and expanded path spellings through to the host for resolution in the issuing tab. Print `serve: <path>: no such file or directory` on a missing target (14, “as `open` does”).
5. Print `serve: port <n> is already in use` on a fixed bind collision (16, “Refuse both, start nothing”).
6. Print `<dir> is already served at <url> (already served on port <m>)` when the requested fixed port differs from the covering listener's port (17).
7. Print `serve: invalid port <n>` for a port the parser refuses and make no host call (18).
8. Print `Stopped serving <dir>.` when an exact path stop succeeds, including when a different tab owns the server. Print `serve: <path>: not being served` for a missing exact match, including a covered subdirectory (25–26, 45, “Exact match, or by URL”).
9. Print `Stopped serving <dir>.` for a root or descendant URL stop. Print `serve: <url>: no server at that address` on a URL miss (27, 45, “Any URL under the server”).
10. Print every stopped directory, one per line, or `No servers running.` for empty stop-all results (28, 45, “Name them”).
11. Print one `<dir>  <url>  <host>  <tab>` line per running server or `No servers running.` for an empty list (30, “serve list”).
12. Print `Usage: serve <path> [--port <n>] | serve stop <path|url|all> | serve list` for bare or malformed input in the issuing transcript without making a host call (45, “Set A as proposed”).

Source requirements: 1, 10, 11, 12, 13, 14, 16, 17, 18, 25, 26, 27, 28, 30, 45. The source plan is authoritative for quoted acceptance wording.

## Design decisions

- Use the parser's stripped argument and parsed discriminants. Pass its path value before expansion and any fixed port to `startDirectoryServer`. The manager owns the working-directory lookup, `~/` and `$root/` expansion and canonicalization. The executor converts only the parsed stop path, URL or all alternative to the public stop target and calls `stopDirectoryServer` once. It calls `listDirectoryServers` once for list and keeps the snapshot order.
- Use the canonical row directory for the absolute directory in a start success and for a successful stop. Use the parsed target spelling for reuse, conflict and miss diagnostics. Use the existing row directory for `<ancestor>` and the returned target URL for displayed file and nested URLs. The row URL stays the listener's root URL. A conflict returns immediately after the settled diagnostic, including for a file argument.
- Write the response with the host's `note` capability. For list and stop all, join entries with one newline in the host-provided order and omit a trailing newline. The same transcript note serves typed and captured invocations. An unavailable operation caused by stale invocation returns without a note or an opener. A local operational failure with a host-supplied reason has `serve: <path>: <reason>` for start or `Could not stop serving <dir>: <reason>.` for stop. Preserve the existing row on a failed stop. At this checkpoint the local manager emits no remote-only outcomes. Explicitly handle provisioning, outside-workspace, disconnected, and remote stop failure as unavailable until the later remote command integration installs their canonical wording.
- After a file start or reuse, write the serve note first, then await `dispatchLineWithOutput` with the ordinary `open <url>` command. Use the encoded URL returned by the host as the complete argument and leave the child command's own response with the child command. A disabled open leaves the listener and its serve reply in place. A directory start, parser error, miss, port refusal or unavailable result dispatches no opener.

## Preserved behavior

1. Ordinary plugin dispatch still runs in the invocation's source tab when no other tab answers it. The file-open follow-up must never target the current focus simply because it changed. `src/plugins/shell-capabilities.test.ts` pins the captured dispatch to its origin in “runs a line in the invoking tab when no tab is answering it”.

## Assumptions

1. `src/plugins/sibling.ts:17` `activation.command` receives the argument after the first token, with the lowered invoked name supplied separately. The later registration passes this stripped argument here for the `serve` route.
2. `src/plugins/context.ts:124` `appendForInvocation` ties a plugin note to the invocation captured by the host.
3. `src/command/manager.ts:117` `resolveDispatch` enforces the host command policy before an application command runs, including a nested `open`.

## Existing functionality

1. `src/plugins/line-capabilities.ts:79` `dispatchLineWithOutput` uses ordinary command dispatch and exempts the host wait from the plugin deadline.
2. `src/plugins/invoke.ts:35` `declaration.id` pins `openClaimedFiles` to the calling opener. Dispatching ordinary `open` selects the page opener for a returned HTTP URL.

## Implementation steps

1. Add `src/plugins/servers/command.ts` exporting asynchronous `runServeCommand(argument, capabilities)`. Consume `parseServeArgument` from `parse.ts` and the public plugin API through NodeNext `.js` imports. Keep capability execution and formatting in this module, with separate start and stop result formatting functions. Type the executor against only `startDirectoryServer`, `stopDirectoryServer`, `listDirectoryServers`, `note`, and `dispatchLineWithOutput`. Expected typed refusals remain transcript outcomes, and unexpected exceptions continue through the existing plugin failure boundary once the alias is registered. Add `src/plugins/servers/command.test.ts` with the same narrow capability surface. These two files are the full checkpoint and build independently of the future manifest and browser entry. Run `$janissary/scripts/run.mjs check-diff` for this checkpoint.

## UI design

1. The command bar displays the settled messages in the issuing tab. A quoted path with spaces is echoed without its syntactic quotes in diagnostics. `serve reports/coverage` against a running parent `reports` prints `reports/coverage is served by /Users/me/proj/reports at http://127.0.0.1:53817/coverage/`. An exact `serve stop reports/coverage` immediately afterward prints `serve: reports/coverage: not being served`, leaving the parent running. The visible command bar and shortcut routing arrive with registration.

## Tests

- In `src/plugins/servers/command.test.ts`, assert verbatim transcript output and host calls for a new directory, a new parent, exact and ancestor reuse, a new file and reused file with encoded URL, a typed missing path, an occupied port, a different existing fixed port, and an invalid port (requirements 1–7). Assert the file note precedes the sole ordinary open and that a disabled child open neither stops the listener nor changes the serve note.
- In the same file exercise an exact path stop from the command seam, a missing path under a running ancestor, root and descendant URL stops, a missing URL, and populated and empty stop all and list replies (requirements 8–11). Assert the output has the exact separators and punctuation and that stop all supplies one result line per successful stop without another manager call. Verify a typed local failure prints its reason without triggering an opener or interrupting other stop-all results.
- Exercise bare and malformed input, stale operation results, and the no-dispatch paths. Verify that the execution seam uses the parser's error without dispatching or touching the registry (requirements 7 and 12). Run the representative ordinary dispatch test listed above. The registration plan tests that typed and captured `serve` take this same executor and that a disabled `serve` reaches neither the executor nor the manager.

## Out of scope

Command registration, servers-tab intents and notifications, remote result presentation, and page opener routing land with their later consumers.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read the recorder assertions in `src/plugins/servers/command.test.ts` against the canonical transcript examples, including an occupied fixed port and the ancestor-reuse then exact-child-stop sequence above. For a successful file, the recorder must show the file URL in the serve note, then one ordinary open with the identical encoded URL. A listener-root URL, a second reply for the nested command, or a manager call after a parser refusal fails this check. The executor is exercised through its capability fixture until the alias is registered.
