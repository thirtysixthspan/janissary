<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* Only the active state is ever decoded positively for a keep-alive-state frame.
Severity: 4/10, Risk: 3/10
This misses *Covers boundaries* and *Rejects a wrong implementation*. In `src/remote/protocol.test.ts`, the fully-populated round-trip and the malformed rows cover `decodeKeepAliveState` in `src/remote/frame/decode-detect.ts` for the `active` state and for invalid ids and states, and `src/remote/pty-session.test.ts` decodes only `active` through a real channel; the `waiting`, `paused`, and `ended` frames in the dispatch, pending, and session-router cases are handed in as objects that bypass `decodeFrame`, and the detached-peer drop case never encodes one. The decoder's state check is an explicit four-literal condition, so dropping any one of `waiting`, `paused`, or `ended` from it passes every case today while refusing that state on the wire.
A remote harness reporting paused or ended would have those frames refused as malformed locally, leaving the local flag stuck at its previous state.
