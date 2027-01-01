# technical-debt

<!-- Accepts Change Items. Format: ai/guidelines/backlog.md -->

## ready

## development

* Share the compact local clock and date format between schedules and notifications.
Complexity: 3/10, Risk: 2/10
Add pure clock and dated clock formatters to `src/datetime.ts`. Have `fmtTime` and `fmtNextRun` in `src/schedule/display.ts` delegate to them, keeping the existing signatures for schedule helpers, views, commands and resume notices. Use the same formatters in `formatTimestamp` and `provenanceTimestamp` in `src/notifications/format.ts`, keeping the local calendar-day comparison there. Preserve the lowercase month names used by `src/schedule/parsing.ts` and `src/schedule/helpers.ts` for schedule input and descriptions. `src/notifications/format.test.ts` covers noon, midnight and prior dates. `src/schedule/helpers.test.ts` and `src/schedule/index.test.ts` cover schedule descriptions. Add a dated next-run assertion in `src/schedule/views.test.ts` because its current assertions cover ordering and paused rows.
The two features each own the same hour conversion, minute padding and month display rules. Schedule display derives its month label from parser vocabulary while notifications keep a separate list. A change to accepted month names can alter a resume notice while the timestamp beside it still uses the old spelling.
A formatting mistake could affect both surfaces. The calendar-day decision still belongs to notifications, so a separate regression there could hide a previous day's date.


* Decode optional shell markers once for remote spawn and session-state frames.
Complexity: 3/10, Risk: 3/10
Add `decodeShellMarker` to `src/remote/frame/decode/shared.ts` using `isRecord` and `isShellMarkerNonce` from `src/value-guards.ts`. Follow `decodeKeepAliveSetting` with an absent value, a false sentinel for malformed input and a fresh object containing only the validated nonce. Use it in `decodeSpawn` and `ptyOnlyFieldsValid` in `src/remote/frame/decode/lifecycle.ts` and `decodeProcessState` in `src/remote/frame/decode/sessions.ts`. Drop the duplicate extraction and string assertions. Keep the PTY restriction local to spawn. `src/remote/protocol.test.ts` covers successful round trips and invalid nonce strings for both frames. Add cases there for malformed containers, surplus fields and a pipe spawn with a valid marker.
The scalar guard checks the nonce but each decoder separately checks the container and asserts the result back to a string. A change to the marker shape would require two matching edits and could let a shell start with metadata that fails on reattachment.
Confusing a missing marker with an invalid one could silently lose shell tracking or reject an older peer. A shared decoder still leaves the caller responsible for mode restrictions and for rejecting the whole malformed process list.

## deferred


## declined
