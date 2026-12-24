<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No test drives a remote launch's keep-alive setting through tab-spawn onto the spawn frame.
Severity: 6/10, Risk: 4/10
This misses *Rejects a wrong implementation* and *Asserts the specific result*. In `src/remote/pty-session.test.ts`, "sends the keep-alive setting on the spawn frame when given" passes `keepAlive` straight into `createRemotePtySession` options, and in `src/harness/tab-spawn.test.ts`, "carries the setting at waiting for a remote launch through the same open" drives `run('harness claude on devbox ... --keep-alive 5 --keep-alive-limit 20')` but asserts only the tab view's `keepAlive`. The link between them—`HarnessTabSpawn.finishSpawn` in `src/harness/tab-spawn.ts` spreading `keepAlive` into the `registerRemotePty` options—is asserted nowhere, even though neighboring remote-launch cases in the same file assert `registerRemotePty` call options field by field; deleting that spread would lose the setting on every remote spawn frame while every case today still passes.
Remote launches would silently never raise keep-alive on the far side despite the local tab showing the setting and flag, so remote harnesses would idle-expire exactly as if the flags had not been given.


* The session-state decoder's bare keep-alive setting is never positively round-tripped.
Severity: 4/10, Risk: 3/10
This misses *Covers boundaries* and *Rejects a wrong implementation*. In `src/remote/protocol.test.ts`, the spawn decoder pins a bare setting ("round-trips a spawn frame carrying a keep-alive setting with no limit") and the child-created decoder pins one through the fully-populated frame, but for `session-state-result` the only positive case is "round-trips a process carrying the keep-alive setting" with a limit, and the bare entry in "refuses the whole answer when one entry carries a malformed keep-alive setting" is indistinguishable from a rejection of that bare entry itself, since the asserted malformed-frame error is the same either way. Each decoder file carries its own `decodeKeepAliveSetting` copy in `src/remote/frame/decode-sessions.ts`, so a copy that wrongly required `limitMinutes` would refuse every bare-setting process in session-state answers while passing all cases today.
Attaching to a remote session whose processes were launched with a minutes-only keep-alive setting would refuse the whole session-state answer, breaking attach for the common bare-setting shape.
