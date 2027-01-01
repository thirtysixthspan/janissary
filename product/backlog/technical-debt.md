# technical-debt

<!-- Accepts Change Items. Format: ai/guidelines/backlog.md -->

## ready

## development

* Decode optional shell markers once for remote spawn and session-state frames.
Complexity: 3/10, Risk: 3/10
Add `decodeShellMarker` to `src/remote/frame/decode/shared.ts` using `isRecord` and `isShellMarkerNonce` from `src/value-guards.ts`. Follow `decodeKeepAliveSetting` with an absent value, a false sentinel for malformed input and a fresh object containing only the validated nonce. Use it in `decodeSpawn` and `ptyOnlyFieldsValid` in `src/remote/frame/decode/lifecycle.ts` and `decodeProcessState` in `src/remote/frame/decode/sessions.ts`. Drop the duplicate extraction and string assertions. Keep the PTY restriction local to spawn. `src/remote/protocol.test.ts` covers successful round trips and invalid nonce strings for both frames. Add cases there for malformed containers, surplus fields and a pipe spawn with a valid marker.
The scalar guard checks the nonce but each decoder separately checks the container and asserts the result back to a string. A change to the marker shape would require two matching edits and could let a shell start with metadata that fails on reattachment.
Confusing a missing marker with an invalid one could silently lose shell tracking or reject an older peer. A shared decoder still leaves the caller responsible for mode restrictions and for rejecting the whole malformed process list.

## deferred


## declined
