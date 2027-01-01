# Share shell marker decoding across remote frames
**Complexity: 5/10** — ~18 added lines, 3 files, 15 test scenarios (p=5.40)

## Goal

Use one rule for the optional shell marker when a remote shell starts and when the host reports it during reattachment. Both paths need the same validated nonce to track the shell.

## Requirements

1. Test “malformed containers” in both frames. Reject null, arrays and objects missing the nonce with the error for the affected frame.
2. Test “surplus fields” in both frames. Retain only the nonce in the decoded marker.
3. Test “a pipe spawn with a valid marker”. Refuse the spawn with the usual malformed-frame error.

## Design decisions

- Follow the optional keep-alive decoder's three outcomes. Return undefined for absence, false for malformed input and a fresh marker for valid input.
- Keep the mode check in the spawn decoder. The session-state decoder reads an inventory and validates the marker independently of the reported mode.

## Preserved behavior

1. A valid marker and working directory survive a spawn round trip. The test “round-trips a shell spawn with a nonce and working directory” in `src/remote/protocol.test.ts` guards against losing either.
2. The test “round-trips an answer describing a harness and an agent shell” guards against dropping the shell marker or adding one to an unrelated process.
3. The test “rejects a shell spawn with an invalid nonce” guards against accepting a malformed string.
4. The test “refuses a process with an invalid shell nonce by name” guards against treating a bad marker as absent.
5. The test “refuses the whole answer when one entry among several is malformed” guards against silently shortening the process list.

## Assumptions

1. `src/remote/protocol-frames.ts:337` declares optional `shell` metadata with a string nonce.
2. `src/remote/frame/decode/lifecycle.ts:87` restricts the marker, launch override and environment to a “PTY session only”.

## Existing functionality

1. `src/value-guards.ts:11` provides `isRecord` for rejecting arrays and null.
2. `src/value-guards.ts:29` provides `isShellMarkerNonce` for the 32 lowercase hexadecimal characters.
3. `src/remote/frame/decode/shared.ts:29` provides `decodeKeepAliveSetting` as the optional record pattern.

## Implementation steps

1. Add `decodeShellMarker` in `src/remote/frame/decode/shared.ts` with the `RemoteProcessState` shell field as its result type alongside the invalid sentinel. Use it in `decodeSpawn` in `src/remote/frame/decode/lifecycle.ts` and `decodeProcessState` in `src/remote/frame/decode/sessions.ts`. Reject false at both call sites. Keep `ptyOnlyFieldsValid` responsible for mode alone. Remove duplicate extraction and nonce assertions. Run `$janissary/scripts/run.mjs check-diff`.
2. Add the protocol cases and clarify the marker requirement in `product/specs/remote-server.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- In `src/remote/protocol.test.ts`, send null, an array and an empty object through each decoder. Assert the exact error for each frame and include a valid sibling in the process list for requirement 1.
- In the same file, send an extra marker property through each decoder and compare the whole result for requirement 2. Send a valid marker on a pipe spawn for requirement 3.
- Retain the round trips, invalid nonce cases and whole-list rejection tests above.

## Out of scope

Marker generation, remote launch options and changes to the protocol version.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run `node --import tsx --input-type=module -e "import { decodeFrame } from './src/remote/protocol.ts'; const process = { id: 'a', program: 'zsh', mode: 'pty', shell: { nonce: 'a'.repeat(32) } }; console.log(decodeFrame(JSON.stringify({ type: 'session-state-result', processes: [process] }))); console.log(decodeFrame(JSON.stringify({ type: 'spawn', command: 'zsh', cols: 80, rows: 24, ...process, mode: 'pipe' })))"`. The inventory must contain the marker and the spawn must return `Malformed remote frame "spawn".`. A missing marker or an accepted pipe spawn indicates a regression.
