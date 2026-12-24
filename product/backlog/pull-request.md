<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The keep-alive state list is duplicated as string literals in the new frame decoder instead of being derived from the shared state definition.
Severity: 2/10, Risk: 2/10
decodeKeepAliveState in src/remote/frame/decode-detect.ts validates the frame's state by comparing against the four literals waiting, active, paused, and ended inline, while that same list is the KeepAliveState union type in src/harness/keep-alive-setting.ts with no runtime list attached to it. The neighboring vocabularies single-source the list instead: EFFORT_LEVELS in src/harness/effort-levels.ts is an as-const tuple the EffortLevel type derives from, and CHILD_TERMINAL_STATUSES in src/remote/frame/decode-child.ts does the same for its decoder's includes check. src/remote/protocol.test.ts pins the decoder's malformed rows (unknown, missing, and non-string state) and the channel tests pin delivery, but nothing ties the decoder's literals to the union, so they can drift apart without a compile error.
A fifth keep-alive state added to the union, the module, and the exhaustive label record still gets refused as malformed by this decoder until someone remembers the inline list, so the far side's reports in that state never reach the near side.


* Only the active state is ever decoded positively for a keep-alive-state frame.
Severity: 4/10, Risk: 3/10
This misses *Covers boundaries* and *Rejects a wrong implementation*. In `src/remote/protocol.test.ts`, the fully-populated round-trip and the malformed rows cover `decodeKeepAliveState` in `src/remote/frame/decode-detect.ts` for the `active` state and for invalid ids and states, and `src/remote/pty-session.test.ts` decodes only `active` through a real channel; the `waiting`, `paused`, and `ended` frames in the dispatch, pending, and session-router cases are handed in as objects that bypass `decodeFrame`, and the detached-peer drop case never encodes one. The decoder's state check is an explicit four-literal condition, so dropping any one of `waiting`, `paused`, or `ended` from it passes every case today while refusing that state on the wire.
A remote harness reporting paused or ended would have those frames refused as malformed locally, leaving the local flag stuck at its previous state.
