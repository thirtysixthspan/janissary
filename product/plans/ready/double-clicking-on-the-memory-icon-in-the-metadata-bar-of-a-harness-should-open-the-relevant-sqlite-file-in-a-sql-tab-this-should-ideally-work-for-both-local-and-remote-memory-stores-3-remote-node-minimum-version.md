# Refuse an old Node runtime before remote provisioning

**Complexity: 5/10** — ~40 added production lines across 4 files, 6 requirements and 13 scenarios, with the handshake refusal field and the launch-refused gate driving the count (p=5.45).

## Goal

Make a remote Janissary host prove it runs Node 24.10.0 or newer before it provisions a workspace or spawns a process, and tell the person launching the harness which version was found and which one is required. The local selector stays on the Node 24 line.

Source plan: `./product/plans/complete/double-clicking-on-the-memory-icon-in-the-metadata-bar-of-a-harness-should-open-the-relevant-sqlite-file-in-a-sql-tab-this-should-ideally-work-for-both-local-and-remote-memory-stores.md` (the unchanged canonical record of the whole feature).

## Requirements

1. “Require Node 24.10.0 for all remote sessions.” A `janus remote-serve` process running an older Node must refuse at entry, before it settles a project root, offers a clone, or spawns a process.
2. “minimum version, not a pin.” Node 24.10.0 and every newer version, including versions outside the 24 line, proceed through the unchanged startup path.
3. “minimum version, not a pin.” `.nvmrc` keeps its single version selector `24` and carries a comment naming the 24.10.0 remote minimum.
4. “Show found and required versions.” The refusal reads exactly `Remote Node.js is <version>. Update it to 24.10.0 or later.` with the installed version in place of `<version>`.
5. “The placeholder tab shows the error” from `product/specs/remote-server.md:135` — the Node refusal reaches the launching tab's placeholder as `provisionError` through `parseHandshake`'s `{ error }` result.
6. “the launching tab receives a `launch-refused` notification with the same message” from `product/specs/remote-server.md:136` — the Node refusal posts that notification with the exact same text; a protocol-version mismatch keeps its own message and stays unchanged.

## Design decisions

- Check the installed version at the top of `runRemoteServer` (`src/remote/serve-start.ts:32`), before raw mode at line 34, `new RemoteServer(pathArgument)` at line 35, `wireShutdown` at line 36, and `server.listen()` at line 37. There is no workspace or process to clean up if the check comes first. (Assumptions 1–2)
- Keep the comparison in a small pure helper in a module beside `serve-start.ts`, using `process.versions.node` as the installed version by default. Make that read injectable the way `wireShutdown` takes an injectable `on` registrar at `src/remote/serve-start.ts:17-20`, so the guard is testable without stubbing a global. A minimum comparison is not string equality: 24.10.1 and 25 must pass. (Assumption 7)
- On refusal, write one handshake line through `process.stdout.write` — the same surface `RemoteServer.listen()` uses at `src/remote/serve.ts:65` — carrying the refusal text, and return. No `RemoteServer` is constructed on that path. (Assumptions 2–3)
- Carry the refusal as one optional `refusal` field on `RemoteHandshake` at `src/remote/protocol.ts:291`, written by `encodeHandshake` at line 361; `parseHandshake` at line 367 checks the version first and then returns `{ error: refusal }`. This is the one protocol-version move for the whole feature: bump `REMOTE_PROTOCOL_VERSION` from 49 to 50 here, and do not bump again when later subplans add frames under this version. Update the literal test and the changelog note together, since `src/remote/protocol.test.ts:1386-1394` pins both. (Assumptions 3–4 and 8)
- Reuse `RemoteChannel.fail` at `src/remote/channel/index.ts:246` for the placeholder: it already forwards a handshake `{ error }` to `onError`, which `src/harness/remote-launch.ts:88-93` turns into `provisionError`; no second placeholder path is needed. The `launch-refused` notification at `src/remote/entry-factory.ts:159-165` is gated on the protocol-version message prefix, so broaden that one condition to accept the Node refusal too instead of adding a second `notify` call. (Assumptions 5–6)
- Document the floor in a comment in `.nvmrc` rather than pinning it; nvm reads one selector and ignores comments. (Assumption 9)
- Keep the check on the far side. The local machine's Node version says nothing about the host that will actually provision and run the harness.

## Preserved behavior

1. A handshake that matches the protocol version still attaches and provisions. Reject any change that refuses a matching handshake or diverts it into the Node refusal. Keep `src/remote/channel/index.test.ts`, “flips to attached, reports the handshake, and stops echoing to the terminal”, passing.
2. A protocol-version mismatch still fails the handshake, names both versions, and posts `launch-refused` with that message. Reject any change that removes that branch or lets the Node refusal mask it. Keep `src/remote/manager.test.ts`, “notifies when a remote launch rejects a mismatched protocol version”, passing.
3. A fresh `janus remote-serve` with an acceptable Node still writes its handshake immediately, with a session id and no root. Reject delaying it behind a clone offer or settling a root first. Keep `src/remote/serve-start.test.ts`, “announces the handshake at once, carrying a session and no root”, passing.

## Assumptions

1. `src/remote/serve-start.ts:32` defines `runRemoteServer` (`export function runRemoteServer(pathArgument: string | undefined): void`), called from `src/main.ts:52` only for the `remote-serve` subcommand (`if (args.remoteServe) { runRemoteServer(args.remoteServePath); return; }`).
2. `src/remote/serve-start.ts:35-37` holds `const server = new RemoteServer(pathArgument);`, `wireShutdown(server);`, and `server.listen();`, so a guard at entry runs ahead of all three.
3. `src/remote/protocol.ts:367` defines `parseHandshake` (`export function parseHandshake(line: string): RemoteHandshake | { error: string }`), whose `{ error }` branch reaches `this.fail(handshake.error)` at `src/remote/channel/index.ts:208`.
4. `src/remote/protocol.ts:285` pins `export const REMOTE_PROTOCOL_VERSION = 49;`, and `product/specs/remote-server.md:134-135` says “The two janissary installations speak different protocol versions” and posts that mismatch as the refusal for a contract change.
5. `src/remote/channel/index.ts:246` defines `private fail(message: string): void`, which calls `this.handlers.onError(message)`; `src/harness/remote-launch.ts:88-93` rejects `ready` from that callback, so the refusal lands in `provisionError`.
6. `src/remote/entry-factory.ts:161-162` gates the notification on `message.startsWith('Remote janissary speaks protocol version ')` before calling `notify(managers, 'launch-refused', label, message)`, so a differently worded refusal posts no notification today.
7. `src/remote/serve-start.ts:17-20` defines `wireShutdown` with an injectable `on` callback defaulting to `process.on`, the existing pattern for testing process coupling without global stubs.
8. `src/remote/protocol.test.ts:1386-1394` pins `expect(REMOTE_PROTOCOL_VERSION).toBe(49)` and `expect(history).toContain(\`Version ${REMOTE_PROTOCOL_VERSION}\`)` before the constant.
9. `.nvmrc:1` contains `24`, the single selector this change must preserve.
10. `src/remote/serve-start.test.ts:3` imports `parseHandshake` and `REMOTE_PROTOCOL_VERSION` from `./protocol.js`, and its case at line 106 (“announces the handshake at once, carrying a session and no root”) parses the real handshake, so tests can assert the refusal through the codec.

## Existing functionality

1. `src/remote/serve-start.ts:32` exports `runRemoteServer`, the far-side process entry point.
2. `src/remote/serve-start.ts:17-20` `wireShutdown` takes an injectable callback with a `process.on` default, the pattern for a testable installed-version read.
3. `src/remote/serve.ts:65` writes the handshake with `encodeHandshake(this.sessionId)` through `process.stdout.write`, the surface a refusal must also use.
4. `src/remote/protocol.ts:361` exports `encodeHandshake`, which writes the version line the local side reads.
5. `src/remote/protocol.ts:367` exports `parseHandshake`, whose `{ error }` result is the handshake refusal.
6. `src/remote/protocol.ts:285` exports `REMOTE_PROTOCOL_VERSION`, the exact-handshake gate.
7. `src/remote/channel/index.ts:246` `RemoteChannel.fail` routes a handshake error to `onError`.
8. `src/harness/remote-launch.ts:88-93` `onFailed` rejects `ready`, which `failHarnessSpawn` at line 147 shows as `provisionError`.
9. `src/remote/entry-factory.ts:162` `notify(managers, 'launch-refused', label, message)` posts the launch-refused notification.
10. `src/remote/serve-start.test.ts:106` asserts the real handshake through `parseHandshake`.
11. `src/remote/protocol.test.ts:1386-1394` pins the version literal and the changelog note.
12. `product/specs/remote-server.md:134-136` records that a handshake refusal shows in the placeholder and posts `launch-refused`.

## Implementation steps

1. Add a pure Node-version helper module beside `src/remote/serve-start.ts` — `src/remote/node-version.ts` — that takes an installed version string and returns the exact refusal text when it is below the 24.10.0 floor and nothing when it satisfies the floor. Keep it independent of the process. Give `runRemoteServer` an injectable installed-version reader that defaults to `process.versions.node`, following the `wireShutdown` injectable-default at `src/remote/serve-start.ts:17-20`. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.
2. Guard at the top of `runRemoteServer`, before raw mode, construction, signal wiring, and `listen()`: on an older installed version, write one handshake line through `process.stdout.write` carrying the helper's refusal text and return, with no root settlement, clone offer, or process spawn. On a passing version, continue through the unchanged startup path. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.
3. Extend `src/remote/protocol.ts`: add the optional `refusal` field to `RemoteHandshake` at line 291, let `encodeHandshake` at line 361 write it, and have `parseHandshake` at line 367 check the version first and return `{ error: refusal }` when the field is present. Bump `REMOTE_PROTOCOL_VERSION` from 49 to 50 once here, and add a `Version 50` note above the constant recording that the refusal and the later memory-store frames share this one bump; that note keeps the changelog case at `src/remote/protocol.test.ts:1390-1394` green. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.
4. Broaden the gate at `src/remote/entry-factory.ts:161` so the Node refusal posts `launch-refused` through the same `notify` call as the protocol mismatch, leaving the mismatch text unchanged. Add the 24.10.0 comment to `.nvmrc` without touching the `24` selector, and update `product/specs/remote-server.md` with the floor, the exact refusal text, the one version bump, and the fact that no workspace is provisioned before the check. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.
5. Extend `src/remote/serve-start.test.ts` with an older release, the exact minimum, a newer patch, and a newer major, injecting the version rather than stubbing a global, and assert the older case writes the refusal handshake with no provisioning or spawn; add a case that reads `.nvmrc` through `readFileSync(new URL('../../.nvmrc', import.meta.url))` and asserts the selector and the comment. Add `src/remote/node-version.test.ts` for the floor boundary and the exact wording. Extend `src/remote/protocol.test.ts` for the refusal field through the real codec and move the pinned literal from 49 to 50; extend `src/remote/manager.test.ts` for the Node refusal's `launch-refused` notification. Keep the three named tests in `Preserved behavior` unchanged. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.

## User interface

1. This subplan adds no metadata control. The user-visible surface is the launching harness tab's placeholder and its `launch-refused` notification when the far host runs an older Node.
2. The placeholder shows `Remote Node.js is <version>. Update it to 24.10.0 or later.` verbatim, attributed to the remote host the way other handshake refusals are, with no half-built workspace left behind.
3. On a passing version there is no new text and the launch proceeds exactly as before.

## Tests

1. Requirements 1 and 4: `src/remote/serve-start.test.ts` covers a version below 24.10.0, exactly 24.10.0, a newer patch (24.10.1), and a newer major (25.0.0); the older case asserts the exact refusal text and that no root settlement, clone offer, or spawn was attempted.
2. Requirement 4: `src/remote/node-version.test.ts` asserts that the pure helper reports the floor boundary and formats the refusal from the installed version.
3. Requirement 5: `src/remote/protocol.test.ts` asserts a handshake carrying `refusal` parses to `{ error: <text> }` through `parseHandshake`; `src/remote/serve-start.test.ts` asserts the older-version guard writes that handshake line and nothing else.
4. Requirement 6: `src/remote/manager.test.ts` asserts a Node refusal posts `launch-refused` with the exact refusal text, while “notifies when a remote launch rejects a mismatched protocol version” stays unchanged.
5. Requirement 3: `src/remote/serve-start.test.ts` reads `.nvmrc` through `readFileSync(new URL('../../.nvmrc', import.meta.url))` and asserts the selector is `24` and the comment names 24.10.0. No test asserts the wording of an `ai/` document.
6. Preserved behaviors 1–3: `src/remote/channel/index.test.ts`, `src/remote/manager.test.ts`, and `src/remote/serve-start.test.ts` keep the three named tests unchanged; `src/remote/protocol.test.ts` carries the literal at 50 and its changelog case still passes with the `Version 50` note.

## Out of scope

- Remote memory-store frames, readiness, SQL execution, artifact transfer, and timeouts; later subplans add those under this protocol version.
- Installing or upgrading Node on the remote host; this subplan only refuses and reports.
- Changing the local Node selector away from `24`, or adding a local Node gate.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read `src/remote/serve-start.ts`, `src/remote/node-version.ts`, `src/remote/protocol.ts`, `src/remote/channel/index.ts`, `src/remote/entry-factory.ts`, `.nvmrc` and `product/specs/remote-server.md`; confirm the guard precedes construction and raw mode, the refusal is carried through `parseHandshake`'s `{ error }` result into both the placeholder and the `launch-refused` notification, the version moved exactly once, and the selector is unchanged. Against a configured host whose `janus remote-serve` runs Node below 24.10.0, run `harness codex as memory-old on <host>` and confirm the placeholder shows both versions, a `launch-refused` notification carries the same text, and the host neither clones a workspace nor spawns a process; repeat with Node 24.10.0 or newer and confirm the launch proceeds. Do not add `--no-workspace` to that command: `on <host>` forces a workspaced remote launch at `src/harness/command-parse.ts:108-119` (`const workspace = remote !== undefined || !noWorkspace;`), so the flag is a no-op there. A refusal that appears only after a clone, a missing `launch-refused` notification, or a pinned `.nvmrc` fails the check.
